"""
Extended integration tests for VidNotes AI Phase 3 backend endpoints.

Covers gaps in test_api.py:
  - Missing-source / YouTube-URL-resolution paths for /flashcards, /quiz, /chapter-material
  - Generic (non-ValueError) Gemini errors for /mindmap and /flashcards
  - ValueError Gemini errors for /quiz and /chapter-material
  - Rate-limit 429 detection from _handle_gemini_error
  - Language propagation to service calls (English, Hindi, Hinglish)
  - chapterTitle, startTime, numQuestions propagation
  - Visual-insights: invalid language, EnvironmentError, ValueError, generic error,
    malformed response, with-frames happy path
  - youtubeUrl as source for learning endpoints (all error branches)
  - HTTP status code and detail-message spot-checks
"""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock, call, patch

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.youtube_transcript import (
    InvalidYouTubeURLError,
    NoTranscriptFoundError,
    TranscriptSegment,
    TranscriptsDisabledError,
    VideoUnavailableError,
    YouTubeTranscriptError,
    YouTubeTranscriptResult,
)

client = TestClient(app)

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

def _transcript(text: str = "Hello world", start: float = 0.0) -> YouTubeTranscriptResult:
    return YouTubeTranscriptResult(
        video_id="testVideoId",
        title="Test Video",
        segments=[TranscriptSegment(start=start, duration=5.0, end=start + 5.0, text=text)],
    )

_VALID_MINDMAP = {
    "root": {
        "id": "root",
        "label": "Topic",
        "timestamp": 0,
        "summary": "Overview",
        "children": [],
    }
}
_VALID_FLASHCARDS = {
    "flashcards": [
        {"id": "fc-1", "question": "Q?", "answer": "A",
         "chapter": "Intro", "timestamp": 10},
    ]
}
_VALID_QUIZ = {
    "questions": [
        {"id": "q-1", "question": "Which?",
         "options": ["A", "B", "C", "D"],
         "correct_index": 0, "explanation": "Because A.", "timestamp": 5},
    ]
}
_VALID_CHAPTER = {
    "chapter_title": "Intro",
    "start_time": 0,
    "summary": "Chapter summary.",
    "key_concepts": ["C1"],
    "flashcards": [],
}
_VALID_VISUAL = {
    "available": True,
    "reason": None,
    "observations": [
        {"timestamp": 10, "visible_text": ["Hello"], "formulas": [],
         "diagram_description": ""},
    ],
}


# ===========================================================================
# 1. Missing source → 400 for all learning endpoints
# ===========================================================================

class TestMissingSource(unittest.TestCase):
    def test_flashcards_missing_source_400(self):
        resp = client.post("/api/learning/flashcards", json={"language": "english"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("detail", resp.json())

    def test_quiz_missing_source_400(self):
        resp = client.post("/api/learning/quiz", json={"language": "english"})
        self.assertEqual(resp.status_code, 400)

    def test_chapter_material_missing_source_400(self):
        resp = client.post(
            "/api/learning/chapter-material",
            json={"chapterTitle": "Intro", "language": "english"},
        )
        self.assertEqual(resp.status_code, 400)


# ===========================================================================
# 2. Generic Gemini errors → 502 for mindmap and flashcards
#    (quiz and chapter-material already tested in test_api.py)
# ===========================================================================

class TestGenericGeminiErrors(unittest.TestCase):
    def test_mindmap_runtime_error_502(self):
        with patch("backend.app.main.generate_mindmap",
                   side_effect=RuntimeError("upstream failure")):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)

    def test_flashcards_runtime_error_502(self):
        with patch("backend.app.main.generate_flashcards",
                   side_effect=RuntimeError("upstream failure")):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)


# ===========================================================================
# 3. ValueError → 502 for quiz and chapter-material
#    (mindmap and flashcards already tested in test_api.py)
# ===========================================================================

class TestValueErrorGeminiErrors(unittest.TestCase):
    def test_quiz_value_error_502(self):
        with patch("backend.app.main.generate_quiz",
                   side_effect=ValueError("Model returned invalid JSON")):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)
        self.assertIn("invalid", resp.json()["detail"].lower())

    def test_chapter_material_value_error_502(self):
        with patch("backend.app.main.generate_chapter_material",
                   side_effect=ValueError("Model returned invalid JSON")):
            resp = client.post(
                "/api/learning/chapter-material",
                json={"sourceText": "text", "chapterTitle": "Intro", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)


# ===========================================================================
# 4. Rate-limit 429 detection via _handle_gemini_error
# ===========================================================================

class TestRateLimitHandling(unittest.TestCase):
    _ENDPOINTS_AND_SERVICES = [
        ("/api/learning/mindmap",
         "backend.app.main.generate_mindmap",
         {"sourceText": "text", "language": "english"}),
        ("/api/learning/flashcards",
         "backend.app.main.generate_flashcards",
         {"sourceText": "text", "language": "english"}),
        ("/api/learning/quiz",
         "backend.app.main.generate_quiz",
         {"sourceText": "text", "language": "english"}),
        ("/api/learning/chapter-material",
         "backend.app.main.generate_chapter_material",
         {"sourceText": "text", "chapterTitle": "Intro", "language": "english"}),
    ]

    def test_quota_exceeded_message_returns_429(self):
        for endpoint, service, body in self._ENDPOINTS_AND_SERVICES:
            with self.subTest(endpoint=endpoint):
                with patch(service,
                           side_effect=RuntimeError("quota exceeded for this project")):
                    resp = client.post(endpoint, json=body)
                self.assertEqual(resp.status_code, 429,
                                 msg=f"{endpoint} quota error should be 429")

    def test_rate_limit_message_returns_429(self):
        for endpoint, service, body in self._ENDPOINTS_AND_SERVICES:
            with self.subTest(endpoint=endpoint):
                with patch(service,
                           side_effect=RuntimeError("rate limit hit: 429 Too Many Requests")):
                    resp = client.post(endpoint, json=body)
                self.assertEqual(resp.status_code, 429,
                                 msg=f"{endpoint} 429-in-message should be 429")

    def test_unrelated_error_not_429(self):
        with patch("backend.app.main.generate_mindmap",
                   side_effect=RuntimeError("some other network error")):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)


# ===========================================================================
# 5. Language propagation — service must be called with the right language
# ===========================================================================

class TestLanguagePropagation(unittest.TestCase):
    def test_mindmap_english_propagated(self):
        with patch("backend.app.main.generate_mindmap",
                   return_value=_VALID_MINDMAP) as mock_fn:
            client.post("/api/learning/mindmap",
                        json={"sourceText": "text", "language": "english"})
        mock_fn.assert_called_once()
        _, kwargs = mock_fn.call_args
        self.assertEqual(kwargs.get("language") or mock_fn.call_args[0][1], "english")

    def test_mindmap_hindi_propagated(self):
        with patch("backend.app.main.generate_mindmap",
                   return_value=_VALID_MINDMAP) as mock_fn:
            client.post("/api/learning/mindmap",
                        json={"sourceText": "text", "language": "hindi"})
        args, kwargs = mock_fn.call_args
        lang = kwargs.get("language", args[1] if len(args) > 1 else None)
        self.assertEqual(lang, "hindi")

    def test_mindmap_hinglish_propagated(self):
        with patch("backend.app.main.generate_mindmap",
                   return_value=_VALID_MINDMAP) as mock_fn:
            client.post("/api/learning/mindmap",
                        json={"sourceText": "text", "language": "hinglish"})
        args, kwargs = mock_fn.call_args
        lang = kwargs.get("language", args[1] if len(args) > 1 else None)
        self.assertEqual(lang, "hinglish")

    def test_flashcards_hindi_propagated(self):
        with patch("backend.app.main.generate_flashcards",
                   return_value=_VALID_FLASHCARDS) as mock_fn:
            client.post("/api/learning/flashcards",
                        json={"sourceText": "text", "language": "hindi"})
        args, kwargs = mock_fn.call_args
        lang = kwargs.get("language", args[1] if len(args) > 1 else None)
        self.assertEqual(lang, "hindi")

    def test_quiz_hinglish_propagated(self):
        with patch("backend.app.main.generate_quiz",
                   return_value=_VALID_QUIZ) as mock_fn:
            client.post("/api/learning/quiz",
                        json={"sourceText": "text", "language": "hinglish"})
        args, kwargs = mock_fn.call_args
        lang = kwargs.get("language", args[1] if len(args) > 1 else None)
        self.assertEqual(lang, "hinglish")

    def test_chapter_material_hindi_propagated(self):
        with patch("backend.app.main.generate_chapter_material",
                   return_value=_VALID_CHAPTER) as mock_fn:
            client.post(
                "/api/learning/chapter-material",
                json={"sourceText": "text", "chapterTitle": "Intro", "language": "hindi"},
            )
        args, kwargs = mock_fn.call_args
        lang = kwargs.get("language", args[3] if len(args) > 3 else None)
        self.assertEqual(lang, "hindi")


# ===========================================================================
# 6. Parameter propagation — chapterTitle, startTime, numQuestions
# ===========================================================================

class TestParameterPropagation(unittest.TestCase):
    def test_flashcards_chapter_title_propagated(self):
        with patch("backend.app.main.generate_flashcards",
                   return_value=_VALID_FLASHCARDS) as mock_fn:
            client.post(
                "/api/learning/flashcards",
                json={"sourceText": "text", "language": "english",
                      "chapterTitle": "Deep Dive"},
            )
        args, kwargs = mock_fn.call_args
        chapter = kwargs.get("chapter_title", args[2] if len(args) > 2 else None)
        self.assertEqual(chapter, "Deep Dive")

    def test_chapter_material_start_time_propagated(self):
        with patch("backend.app.main.generate_chapter_material",
                   return_value=_VALID_CHAPTER) as mock_fn:
            client.post(
                "/api/learning/chapter-material",
                json={"sourceText": "text", "chapterTitle": "Intro",
                      "startTime": 120, "language": "english"},
            )
        args, kwargs = mock_fn.call_args
        st = kwargs.get("start_time", args[2] if len(args) > 2 else None)
        self.assertEqual(st, 120)

    def test_quiz_num_questions_propagated(self):
        with patch("backend.app.main.generate_quiz",
                   return_value=_VALID_QUIZ) as mock_fn:
            client.post(
                "/api/learning/quiz",
                json={"sourceText": "text", "language": "english", "numQuestions": 7},
            )
        args, kwargs = mock_fn.call_args
        nq = kwargs.get("num_questions", args[2] if len(args) > 2 else None)
        self.assertEqual(nq, 7)


# ===========================================================================
# 7. youtubeUrl as source for learning endpoints
# ===========================================================================

class TestYouTubeUrlAsSource(unittest.TestCase):
    def test_mindmap_uses_youtube_url_transcript(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()) as mock_tr,
            patch("backend.app.main.generate_mindmap", return_value=_VALID_MINDMAP),
        ):
            resp = client.post(
                "/api/learning/mindmap",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)
        mock_tr.assert_called_once()

    def test_learning_invalid_youtube_url_400(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=InvalidYouTubeURLError("Invalid URL")):
            resp = client.post(
                "/api/learning/flashcards",
                json={"youtubeUrl": "https://example.com/bad",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 400)

    def test_learning_video_unavailable_404(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=VideoUnavailableError("Video unavailable")):
            resp = client.post(
                "/api/learning/quiz",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 404)

    def test_learning_transcripts_disabled_422(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=TranscriptsDisabledError("Disabled")):
            resp = client.post(
                "/api/learning/mindmap",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 422)

    def test_learning_no_transcript_found_422(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=NoTranscriptFoundError("Not found")):
            resp = client.post(
                "/api/learning/chapter-material",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "chapterTitle": "Intro", "language": "english"},
            )
        self.assertEqual(resp.status_code, 422)

    def test_learning_youtube_transcript_error_502(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=YouTubeTranscriptError("Generic YT error")):
            resp = client.post(
                "/api/learning/mindmap",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)

    def test_learning_empty_transcript_from_url_422(self):
        empty = YouTubeTranscriptResult(
            video_id="testVideoId", title="Test", segments=[]
        )
        with patch("backend.app.main.get_transcript", return_value=empty):
            resp = client.post(
                "/api/learning/mindmap",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=testVideoId",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 422)


# ===========================================================================
# 8. Visual insights extended coverage
# ===========================================================================

class TestVisualInsightsExtended(unittest.TestCase):
    def test_invalid_language_422(self):
        resp = client.post(
            "/api/learning/visual-insights",
            json={"language": "french", "frames": []},
        )
        self.assertEqual(resp.status_code, 422)

    def test_env_error_returns_503(self):
        frame = {"timestamp": 0,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        with patch("backend.app.main.analyze_permitted_frames",
                   side_effect=EnvironmentError("GEMINI_API_KEY not set")):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "english", "frames": [frame]},
            )
        self.assertEqual(resp.status_code, 503)
        self.assertIn("GEMINI_API_KEY", resp.json()["detail"])

    def test_value_error_returns_502(self):
        frame = {"timestamp": 0,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        with patch("backend.app.main.analyze_permitted_frames",
                   side_effect=ValueError("Frame must be a valid base64 image data URL")):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "english", "frames": [frame]},
            )
        self.assertEqual(resp.status_code, 502)

    def test_generic_error_returns_502(self):
        frame = {"timestamp": 0,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        with patch("backend.app.main.analyze_permitted_frames",
                   side_effect=RuntimeError("vision model failure")):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "english", "frames": [frame]},
            )
        self.assertEqual(resp.status_code, 502)

    def test_malformed_response_returns_500(self):
        # Missing required 'available' field
        frame = {"timestamp": 0,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        with patch("backend.app.main.analyze_permitted_frames",
                   return_value={"observations": []}):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "english", "frames": [frame]},
            )
        self.assertEqual(resp.status_code, 500)

    def test_frames_capped_at_four_in_schema(self):
        # Sending 5 frames violates max_length=4 on the schema → 422
        frame = {"timestamp": 0,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        resp = client.post(
            "/api/learning/visual-insights",
            json={"language": "english", "frames": [frame] * 5},
        )
        self.assertEqual(resp.status_code, 422)

    def test_valid_frames_happy_path(self):
        frame = {"timestamp": 10,
                 "imageDataUrl": "data:image/png;base64,iVBORw0KGgo="}
        with patch("backend.app.main.analyze_permitted_frames",
                   return_value=_VALID_VISUAL):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "english", "frames": [frame]},
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["available"])
        self.assertEqual(len(body["observations"]), 1)
        self.assertEqual(body["observations"][0]["timestamp"], 10)

    def test_hindi_language_accepted(self):
        with patch("backend.app.main.analyze_permitted_frames",
                   return_value={"available": False, "reason": "No frames", "observations": []}):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "hindi", "frames": []},
            )
        self.assertEqual(resp.status_code, 200)

    def test_hinglish_language_accepted(self):
        with patch("backend.app.main.analyze_permitted_frames",
                   return_value={"available": False, "reason": "No frames", "observations": []}):
            resp = client.post(
                "/api/learning/visual-insights",
                json={"language": "hinglish", "frames": []},
            )
        self.assertEqual(resp.status_code, 200)


# ===========================================================================
# 9. HTTP status code and detail-message spot-checks
# ===========================================================================

class TestDetailMessages(unittest.TestCase):
    def test_503_detail_mentions_api_key(self):
        for endpoint, service, body in [
            ("/api/learning/flashcards", "backend.app.main.generate_flashcards",
             {"sourceText": "t", "language": "english"}),
            ("/api/learning/quiz", "backend.app.main.generate_quiz",
             {"sourceText": "t", "language": "english"}),
            ("/api/learning/chapter-material", "backend.app.main.generate_chapter_material",
             {"sourceText": "t", "chapterTitle": "X", "language": "english"}),
        ]:
            with self.subTest(endpoint=endpoint):
                with patch(service, side_effect=EnvironmentError("GEMINI_API_KEY not set")):
                    resp = client.post(endpoint, json=body)
                self.assertEqual(resp.status_code, 503)
                self.assertIn("GEMINI_API_KEY", resp.json()["detail"])

    def test_502_detail_mentions_invalid_response(self):
        with patch("backend.app.main.generate_quiz",
                   side_effect=ValueError("Model returned invalid JSON: ...")):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)
        self.assertIn("invalid", resp.json()["detail"].lower())

    def test_500_detail_mentions_malformed(self):
        with patch("backend.app.main.generate_mindmap",
                   return_value={"root": {"label": "X"}}):  # missing id, children, timestamp
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 500)
        self.assertIn("malformed", resp.json()["detail"].lower())


# ===========================================================================
# 10. Quiz boundary values for correct_index
# ===========================================================================

class TestQuizBoundaryValues(unittest.TestCase):
    def _quiz_with_index(self, idx: int) -> dict:
        return {
            "questions": [{
                "id": "q-1",
                "question": "Q?",
                "options": ["A", "B", "C", "D"],
                "correct_index": idx,
                "explanation": "Because.",
                "timestamp": 0,
            }]
        }

    def test_correct_index_zero_accepted(self):
        with patch("backend.app.main.generate_quiz", return_value=self._quiz_with_index(0)):
            resp = client.post("/api/learning/quiz",
                               json={"sourceText": "text", "language": "english"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["questions"][0]["correct_index"], 0)

    def test_correct_index_three_accepted(self):
        with patch("backend.app.main.generate_quiz", return_value=self._quiz_with_index(3)):
            resp = client.post("/api/learning/quiz",
                               json={"sourceText": "text", "language": "english"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["questions"][0]["correct_index"], 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
