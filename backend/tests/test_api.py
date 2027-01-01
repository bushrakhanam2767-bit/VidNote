"""Unit and API tests for VidNotes AI FastAPI backend."""

from __future__ import annotations

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.youtube_transcript import (
    InvalidYouTubeURLError,
    TranscriptSegment,
    TranscriptsDisabledError,
    YouTubeTranscriptResult,
)

client = TestClient(app)


class BackendApiTests(unittest.TestCase):
    def test_health_endpoint(self) -> None:
        resp = client.get("/health")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["service"], "vidnotes-ai-backend")
        self.assertTrue(body.get("gemini_model"))

    def test_invalid_youtube_url_returns_400(self) -> None:
        with patch(
            "backend.app.main.get_transcript",
            side_effect=InvalidYouTubeURLError("Invalid YouTube URL"),
        ):
            resp = client.post(
                "/api/videos/process",
                json={
                    "youtubeUrl": "https://example.com/not-youtube",
                    "language": "english",
                    "noteStyle": "short",
                },
            )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("detail", resp.json())

    def test_disabled_captions_returns_422(self) -> None:
        with patch(
            "backend.app.main.get_transcript",
            side_effect=TranscriptsDisabledError("Captions are disabled"),
        ):
            resp = client.post(
                "/api/videos/process",
                json={
                    "youtubeUrl": "https://www.youtube.com/watch?v=8pDqJVdNa44",
                    "language": "hinglish",
                    "noteStyle": "exam",
                },
            )
        self.assertEqual(resp.status_code, 422)

    def test_missing_gemini_key_returns_503(self) -> None:
        fake_transcript = YouTubeTranscriptResult(
            video_id="8pDqJVdNa44",
            title="Test Video",
            segments=[TranscriptSegment(start=0.0, duration=4.0, end=4.0, text="Hello world")],
        )
        with (
            patch("backend.app.main.get_transcript", return_value=fake_transcript),
            patch("backend.app.main.generate_notes", side_effect=EnvironmentError("GEMINI_API_KEY not set")),
        ):
            resp = client.post(
                "/api/videos/process",
                json={
                    "youtubeUrl": "https://www.youtube.com/watch?v=8pDqJVdNa44",
                    "language": "english",
                    "noteStyle": "detailed",
                },
            )
        self.assertEqual(resp.status_code, 503)

    def test_successful_process_video_mapping(self) -> None:
        fake_transcript = YouTubeTranscriptResult(
            video_id="8pDqJVdNa44",
            title="React Architecture",
            segments=[TranscriptSegment(start=12.0, duration=5.0, end=17.0, text="Intro segment")],
        )
        fake_ai = {
            "summary": "Overall summary.",
            "chapters": [{"title": "Intro", "start_time": 0, "summary": "Intro summary"}],
            "key_points": [{"text": "Key point 1", "timestamp": 12}],
        }
        with (
            patch("backend.app.main.get_transcript", return_value=fake_transcript),
            patch("backend.app.main.generate_notes", return_value=fake_ai),
        ):
            resp = client.post(
                "/api/videos/process",
                json={
                    "youtubeUrl": "https://www.youtube.com/watch?v=8pDqJVdNa44",
                    "language": "hindi",
                    "noteStyle": "step-by-step",
                },
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["video_id"], "8pDqJVdNa44")
        self.assertEqual(body["video_title"], "React Architecture")
        self.assertEqual(body["summary"], "Overall summary.")
        self.assertEqual(len(body["chapters"]), 1)
        self.assertEqual(len(body["key_points"]), 1)

    def test_learning_missing_source_returns_400(self) -> None:
        resp = client.post("/api/learning/mindmap", json={"language": "english"})
        self.assertEqual(resp.status_code, 400)

    def test_learning_mindmap_endpoint(self) -> None:
        fake_map = {
            "root": {
                "id": "root",
                "label": "React Architecture",
                "timestamp": 0,
                "summary": "Overview",
                "children": [
                    {
                        "id": "t1",
                        "label": "Server Components",
                        "timestamp": 30,
                        "children": [],
                    }
                ],
            }
        }
        with patch("backend.app.main.generate_mindmap", return_value=fake_map):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "[00:30] Server components", "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["root"]["label"], "React Architecture")

    def test_learning_flashcards_endpoint(self) -> None:
        fake_cards = {
            "flashcards": [
                {
                    "id": "fc-1",
                    "question": "What is RSC?",
                    "answer": "React Server Components",
                    "chapter": "Intro",
                    "timestamp": 15,
                }
            ]
        }
        with patch("backend.app.main.generate_flashcards", return_value=fake_cards):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "[00:15] RSC intro", "language": "hinglish"},
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.json()["flashcards"]), 1)

    def test_learning_quiz_endpoint(self) -> None:
        fake_quiz = {
            "questions": [
                {
                    "id": "q-1",
                    "question": "Which hook manages state?",
                    "options": ["useState", "useRef", "useMemo", "useId"],
                    "correct_index": 0,
                    "explanation": "useState manages component state.",
                    "timestamp": 42,
                }
            ]
        }
        with patch("backend.app.main.generate_quiz", return_value=fake_quiz):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "[00:42] useState hook", "language": "hindi", "numQuestions": 5},
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["questions"][0]["correct_index"], 0)

    def test_learning_chapter_material_endpoint(self) -> None:
        fake_ch = {
            "chapter_title": "Core concepts",
            "start_time": 60,
            "summary": "Core summary",
            "key_concepts": ["Concept A"],
            "flashcards": [],
        }
        with patch("backend.app.main.generate_chapter_material", return_value=fake_ch):
            resp = client.post(
                "/api/learning/chapter-material",
                json={
                    "sourceText": "[01:00] Core concepts",
                    "chapterTitle": "Core concepts",
                    "startTime": 60,
                    "language": "english",
                },
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["chapter_title"], "Core concepts")

    def test_visual_insights_without_frames_returns_unavailable(self) -> None:
        resp = client.post(
            "/api/learning/visual-insights",
            json={"language": "english", "frames": []},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertFalse(body["available"])
        self.assertEqual(body["observations"], [])

    # ── Invalid inputs ───────────────────────────────────────────────

    def test_learning_mindmap_invalid_language_422(self) -> None:
        resp = client.post(
            "/api/learning/mindmap",
            json={"sourceText": "some text", "language": "french"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_flashcards_invalid_language_422(self) -> None:
        resp = client.post(
            "/api/learning/flashcards",
            json={"sourceText": "some text", "language": "french"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_quiz_invalid_language_422(self) -> None:
        resp = client.post(
            "/api/learning/quiz",
            json={"sourceText": "some text", "language": "french"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_chapter_material_invalid_language_422(self) -> None:
        resp = client.post(
            "/api/learning/chapter-material",
            json={
                "sourceText": "some text",
                "chapterTitle": "Intro",
                "language": "french",
            },
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_quiz_num_questions_too_low_422(self) -> None:
        resp = client.post(
            "/api/learning/quiz",
            json={"sourceText": "some text", "language": "english", "numQuestions": 2},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_quiz_num_questions_too_high_422(self) -> None:
        resp = client.post(
            "/api/learning/quiz",
            json={"sourceText": "some text", "language": "english", "numQuestions": 11},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_chapter_material_missing_chapter_title_422(self) -> None:
        resp = client.post(
            "/api/learning/chapter-material",
            json={"sourceText": "some text", "language": "english"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_learning_chapter_material_empty_chapter_title_422(self) -> None:
        resp = client.post(
            "/api/learning/chapter-material",
            json={"sourceText": "some text", "chapterTitle": "", "language": "english"},
        )
        self.assertEqual(resp.status_code, 422)

    # ── Gemini errors ────────────────────────────────────────────────

    def test_learning_mindmap_gemini_env_error_503(self) -> None:
        with patch(
            "backend.app.main.generate_mindmap",
            side_effect=EnvironmentError("GEMINI_API_KEY not set"),
        ):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 503)
        self.assertIn("GEMINI_API_KEY", resp.json()["detail"])

    def test_learning_flashcards_gemini_env_error_503(self) -> None:
        with patch(
            "backend.app.main.generate_flashcards",
            side_effect=EnvironmentError("GEMINI_API_KEY not set"),
        ):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 503)

    def test_learning_quiz_gemini_env_error_503(self) -> None:
        with patch(
            "backend.app.main.generate_quiz",
            side_effect=EnvironmentError("GEMINI_API_KEY not set"),
        ):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 503)

    def test_learning_chapter_material_gemini_env_error_503(self) -> None:
        with patch(
            "backend.app.main.generate_chapter_material",
            side_effect=EnvironmentError("GEMINI_API_KEY not set"),
        ):
            resp = client.post(
                "/api/learning/chapter-material",
                json={
                    "sourceText": "some text",
                    "chapterTitle": "Intro",
                    "language": "english",
                },
            )
        self.assertEqual(resp.status_code, 503)

    def test_learning_mindmap_gemini_value_error_502(self) -> None:
        with patch(
            "backend.app.main.generate_mindmap",
            side_effect=ValueError("Model returned invalid JSON"),
        ):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)

    def test_learning_flashcards_gemini_value_error_502(self) -> None:
        with patch(
            "backend.app.main.generate_flashcards",
            side_effect=ValueError("Model returned invalid JSON"),
        ):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)

    def test_learning_quiz_gemini_generic_error_502(self) -> None:
        with patch(
            "backend.app.main.generate_quiz",
            side_effect=RuntimeError("upstream failure"),
        ):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 502)

    def test_learning_chapter_material_gemini_generic_error_502(self) -> None:
        with patch(
            "backend.app.main.generate_chapter_material",
            side_effect=RuntimeError("upstream failure"),
        ):
            resp = client.post(
                "/api/learning/chapter-material",
                json={
                    "sourceText": "some text",
                    "chapterTitle": "Intro",
                    "language": "english",
                },
            )
        self.assertEqual(resp.status_code, 502)

    # ── Response validation ──────────────────────────────────────────

    def test_learning_mindmap_malformed_ai_response_500(self) -> None:
        with patch(
            "backend.app.main.generate_mindmap",
            return_value={"root": {"label": "Missing id"}},
        ):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 500)

    def test_learning_flashcards_malformed_ai_response_500(self) -> None:
        with patch(
            "backend.app.main.generate_flashcards",
            return_value={"flashcards": [{"id": "fc-1"}]},
        ):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 500)

    def test_learning_quiz_malformed_ai_response_500(self) -> None:
        with patch(
            "backend.app.main.generate_quiz",
            return_value={"questions": [{"id": "q-1"}]},
        ):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "some text", "language": "english"},
            )
        self.assertEqual(resp.status_code, 500)

    def test_learning_chapter_material_malformed_ai_response_500(self) -> None:
        with patch(
            "backend.app.main.generate_chapter_material",
            return_value={"chapter_title": "Intro"},
        ):
            resp = client.post(
                "/api/learning/chapter-material",
                json={
                    "sourceText": "some text",
                    "chapterTitle": "Intro",
                    "language": "english",
                },
            )
        self.assertEqual(resp.status_code, 500)


if __name__ == "__main__":
    unittest.main()
