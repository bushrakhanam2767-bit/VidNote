"""
test_video_chat.py
------------------
Comprehensive unit tests for Phase 4 "Chat with any Video" feature.

Coverage:
  Service layer (video_chat.py):
    - _lang_instruction: all three languages + fallback
    - _build_chat_prompt: history inclusion, truncation, empty history
    - _validate_chat_response: all fields, edge cases, normalisation
    - answer_video_question: input validation, history sanitisation,
      Gemini call path, JSON extraction, error propagation

  API layer (main.py POST /api/videos/chat):
    - Happy path: 200 with full response body
    - Transcript errors: 400 / 404 / 422 / 502
    - Empty transcript: 422
    - AI errors: 503 (EnvironmentError), 502 (ValueError / RuntimeError)
    - Rate-limit detection: 429
    - Language propagation: english / hindi / hinglish
    - History forwarding to service
    - Invalid request bodies: 422 from Pydantic
    - All existing Phase 1–3 endpoints still return 200/pass-through (smoke)

No real Gemini API calls are made; all external I/O is mocked.
"""

from __future__ import annotations

import json
import sys
import types
import unittest
from unittest.mock import MagicMock, call, patch

# ---------------------------------------------------------------------------
# Stub google.generativeai so the service module can be imported in isolation.
# GenerativeModel must be present on the stub so patch() can find the attribute.
# ---------------------------------------------------------------------------
_gai = types.ModuleType("google.generativeai")
_gai.configure = lambda **kw: None  # type: ignore[attr-defined]
_gai_types = types.ModuleType("google.generativeai.types")
_gai_types.GenerationConfig = dict  # type: ignore[attr-defined]
_gai.types = _gai_types  # type: ignore[attr-defined]
_gai.GenerativeModel = MagicMock  # type: ignore[attr-defined]  # placeholder; patched per-test
sys.modules.setdefault("google", types.ModuleType("google"))
sys.modules["google.generativeai"] = _gai
sys.modules["google.generativeai.types"] = _gai_types

# ---------------------------------------------------------------------------
# Now import the modules under test
# ---------------------------------------------------------------------------
import pathlib

_BACKEND_ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_BACKEND_ROOT))

from app.services.video_chat import (  # noqa: E402
    _build_chat_prompt,
    _lang_instruction,
    _validate_chat_response,
    answer_video_question,
)

# FastAPI test client (uses the app from main.py which already has the route)
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.main import app  # noqa: E402
from backend.app.services.youtube_transcript import (  # noqa: E402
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
# Shared fixtures
# ---------------------------------------------------------------------------

def _transcript(
    text: str = "Hello world. This is a test video.",
    start: float = 0.0,
    video_id: str = "testVidId1",
) -> YouTubeTranscriptResult:
    return YouTubeTranscriptResult(
        video_id=video_id,
        title="Test Video",
        segments=[TranscriptSegment(start=start, duration=10.0, end=start + 10.0, text=text)],
    )


_VALID_SERVICE_RESPONSE = {
    "answer": "The video covers Python basics.",
    "timestamps": [{"seconds": 30, "label": "Introduction to Python"}],
    "confidence": "high",
    "out_of_scope": False,
}

_VALID_API_RESPONSE = {
    **_VALID_SERVICE_RESPONSE,
    "video_id": "testVidId1",
}

_BASE_REQUEST = {
    "youtubeUrl": "https://www.youtube.com/watch?v=testVidId1",
    "question": "What is this video about?",
    "language": "english",
}


# ===========================================================================
# 1. _lang_instruction
# ===========================================================================

class TestLangInstruction(unittest.TestCase):
    def test_english_variants(self):
        for lang in ("english", "en", "English", "EN"):
            with self.subTest(lang=lang):
                result = _lang_instruction(lang)
                self.assertIn("English", result)

    def test_hindi_variants(self):
        for lang in ("hindi", "hi", "Hindi"):
            with self.subTest(lang=lang):
                result = _lang_instruction(lang)
                self.assertIn("Hindi", result)

    def test_hinglish(self):
        result = _lang_instruction("hinglish")
        self.assertIn("Hinglish", result)

    def test_unknown_language_passthrough(self):
        result = _lang_instruction("fr")
        self.assertIn("fr", result)

    def test_returns_string(self):
        for lang in ("english", "hindi", "hinglish", "unknown"):
            with self.subTest(lang=lang):
                self.assertIsInstance(_lang_instruction(lang), str)


# ===========================================================================
# 2. _build_chat_prompt
# ===========================================================================

class TestBuildChatPrompt(unittest.TestCase):
    def _prompt(self, history=None, language="english"):
        return _build_chat_prompt(
            transcript="[00:00] Hello world",
            question="What is covered?",
            history=history or [],
            language=language,
        )

    def test_contains_transcript(self):
        p = self._prompt()
        self.assertIn("[00:00] Hello world", p)

    def test_contains_question(self):
        p = self._prompt()
        self.assertIn("What is covered?", p)

    def test_contains_json_schema_keys(self):
        p = self._prompt()
        self.assertIn('"answer"', p)
        self.assertIn('"timestamps"', p)
        self.assertIn('"confidence"', p)
        self.assertIn('"out_of_scope"', p)

    def test_no_history_block_when_empty(self):
        p = self._prompt(history=[])
        self.assertNotIn("CONVERSATION SO FAR", p)

    def test_history_block_present_when_provided(self):
        history = [
            {"role": "user", "content": "Tell me more"},
            {"role": "assistant", "content": "Sure, here is more"},
        ]
        p = self._prompt(history=history)
        self.assertIn("CONVERSATION SO FAR", p)
        self.assertIn("Tell me more", p)
        self.assertIn("Sure, here is more", p)

    def test_history_truncated_to_max_turns(self):
        # 10 turns (20 messages) → only last _MAX_HISTORY_TURNS * 2 = 12 kept
        history = [
            {"role": "user" if i % 2 == 0 else "assistant", "content": f"msg-{i}"}
            for i in range(20)
        ]
        p = self._prompt(history=history)
        # First messages (0-7) should NOT appear; last 12 (8-19) should
        self.assertNotIn("msg-0", p)
        self.assertIn("msg-19", p)

    def test_hindi_language_instruction_in_prompt(self):
        p = self._prompt(language="hindi")
        self.assertIn("Hindi", p)

    def test_hinglish_language_instruction_in_prompt(self):
        p = self._prompt(language="hinglish")
        self.assertIn("Hinglish", p)

    def test_english_language_instruction_in_prompt(self):
        p = self._prompt(language="english")
        self.assertIn("English", p)

    def test_history_turns_with_empty_content_skipped(self):
        history = [
            {"role": "user", "content": ""},
            {"role": "assistant", "content": "   "},
            {"role": "user", "content": "Real question"},
        ]
        p = self._prompt(history=history)
        # Only the real question should appear in the history block
        self.assertIn("Real question", p)

    def test_returns_non_empty_string(self):
        p = self._prompt()
        self.assertIsInstance(p, str)
        self.assertGreater(len(p), 100)


# ===========================================================================
# 3. _validate_chat_response
# ===========================================================================

class TestValidateChatResponse(unittest.TestCase):
    def _valid(self, **overrides):
        base = {
            "answer": "Here is the answer.",
            "timestamps": [{"seconds": 30, "label": "Key moment"}],
            "confidence": "high",
            "out_of_scope": False,
        }
        base.update(overrides)
        return base

    # --- answer field ---

    def test_valid_response_returns_correct_shape(self):
        result = _validate_chat_response(self._valid())
        self.assertEqual(result["answer"], "Here is the answer.")
        self.assertEqual(result["confidence"], "high")
        self.assertFalse(result["out_of_scope"])
        self.assertEqual(len(result["timestamps"]), 1)
        self.assertEqual(result["timestamps"][0]["seconds"], 30)

    def test_non_dict_raises_value_error(self):
        for bad in (None, [], "string", 42):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    _validate_chat_response(bad)

    def test_empty_answer_raises_value_error(self):
        with self.assertRaises(ValueError):
            _validate_chat_response(self._valid(answer=""))

    def test_whitespace_only_answer_raises_value_error(self):
        with self.assertRaises(ValueError):
            _validate_chat_response(self._valid(answer="   "))

    def test_answer_is_stripped(self):
        result = _validate_chat_response(self._valid(answer="  trimmed  "))
        self.assertEqual(result["answer"], "trimmed")

    # --- timestamps field ---

    def test_empty_timestamps_list_accepted(self):
        result = _validate_chat_response(self._valid(timestamps=[]))
        self.assertEqual(result["timestamps"], [])

    def test_missing_timestamps_defaults_to_empty(self):
        data = {"answer": "OK", "confidence": "high", "out_of_scope": False}
        result = _validate_chat_response(data)
        self.assertEqual(result["timestamps"], [])

    def test_negative_timestamp_seconds_clamped_to_zero(self):
        result = _validate_chat_response(
            self._valid(timestamps=[{"seconds": -10, "label": "Bad"}])
        )
        self.assertEqual(result["timestamps"][0]["seconds"], 0)

    def test_float_timestamp_seconds_converted_to_int(self):
        result = _validate_chat_response(
            self._valid(timestamps=[{"seconds": 45.9, "label": "Float"}])
        )
        self.assertEqual(result["timestamps"][0]["seconds"], 45)
        self.assertIsInstance(result["timestamps"][0]["seconds"], int)

    def test_non_dict_timestamp_entries_skipped(self):
        result = _validate_chat_response(
            self._valid(timestamps=["bad", {"seconds": 10, "label": "Good"}, 42])
        )
        self.assertEqual(len(result["timestamps"]), 1)
        self.assertEqual(result["timestamps"][0]["seconds"], 10)

    def test_missing_label_gets_fallback(self):
        result = _validate_chat_response(
            self._valid(timestamps=[{"seconds": 20}])
        )
        self.assertIn("20", result["timestamps"][0]["label"])

    def test_non_list_timestamps_treated_as_empty(self):
        result = _validate_chat_response(self._valid(timestamps="not-a-list"))
        self.assertEqual(result["timestamps"], [])

    # --- confidence field ---

    def test_confidence_high_accepted(self):
        result = _validate_chat_response(self._valid(confidence="high"))
        self.assertEqual(result["confidence"], "high")

    def test_confidence_medium_accepted(self):
        result = _validate_chat_response(self._valid(confidence="medium"))
        self.assertEqual(result["confidence"], "medium")

    def test_confidence_low_accepted(self):
        result = _validate_chat_response(self._valid(confidence="low"))
        self.assertEqual(result["confidence"], "low")

    def test_unknown_confidence_defaults_to_medium(self):
        result = _validate_chat_response(self._valid(confidence="very_high"))
        self.assertEqual(result["confidence"], "medium")

    def test_missing_confidence_defaults_to_medium(self):
        data = {"answer": "OK", "timestamps": [], "out_of_scope": False}
        result = _validate_chat_response(data)
        self.assertEqual(result["confidence"], "medium")

    def test_confidence_case_normalised_to_lower(self):
        result = _validate_chat_response(self._valid(confidence="HIGH"))
        self.assertEqual(result["confidence"], "high")

    # --- out_of_scope field ---

    def test_out_of_scope_true_preserved(self):
        result = _validate_chat_response(self._valid(out_of_scope=True))
        self.assertTrue(result["out_of_scope"])

    def test_out_of_scope_false_preserved(self):
        result = _validate_chat_response(self._valid(out_of_scope=False))
        self.assertFalse(result["out_of_scope"])

    def test_missing_out_of_scope_defaults_to_false(self):
        data = {"answer": "OK", "timestamps": [], "confidence": "high"}
        result = _validate_chat_response(data)
        self.assertFalse(result["out_of_scope"])

    def test_out_of_scope_truthy_int_coerced(self):
        result = _validate_chat_response(self._valid(out_of_scope=1))
        self.assertTrue(result["out_of_scope"])


# ===========================================================================
# 4. answer_video_question (service-layer, Gemini mocked)
# ===========================================================================

def _mock_gemini_response(payload: dict):
    """Return a context manager that makes the Gemini model return ``payload``.

    Patches GenerativeModel on the genai stub that video_chat.py imported, so
    the patch survives regardless of how the stub was wired at import time.
    """
    mock_response = MagicMock()
    mock_response.text = json.dumps(payload)
    mock_model = MagicMock()
    mock_model.generate_content.return_value = mock_response
    # Patch the name as it appears inside the service module
    return patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True)


class TestAnswerVideoQuestion(unittest.TestCase):
    _TRANSCRIPT = "[00:00] Python basics\n[01:30] Advanced topics"
    _VALID_PAYLOAD = {
        "answer": "This video covers Python.",
        "timestamps": [{"seconds": 0, "label": "Python basics"}],
        "confidence": "high",
        "out_of_scope": False,
    }

    # --- input validation ---

    def test_empty_transcript_raises(self):
        with self.assertRaises(ValueError, msg="empty transcript should raise"):
            answer_video_question("", "What is this?")

    def test_whitespace_transcript_raises(self):
        with self.assertRaises(ValueError):
            answer_video_question("   \n\t  ", "question")

    def test_too_short_transcript_raises(self):
        with self.assertRaises(ValueError):
            answer_video_question("Hi", "question")

    def test_empty_question_raises(self):
        with self.assertRaises(ValueError):
            answer_video_question(self._TRANSCRIPT, "")

    def test_whitespace_question_raises(self):
        with self.assertRaises(ValueError):
            answer_video_question(self._TRANSCRIPT, "   ")

    # --- happy path ---

    def test_valid_call_returns_correct_shape(self):
        with (
            patch("app.services.video_chat._get_api_key", return_value="fake-key"),
            _mock_gemini_response(self._VALID_PAYLOAD),
        ):
            result = answer_video_question(self._TRANSCRIPT, "What is covered?")
        self.assertEqual(result["answer"], "This video covers Python.")
        self.assertEqual(result["confidence"], "high")
        self.assertFalse(result["out_of_scope"])
        self.assertEqual(result["timestamps"][0]["seconds"], 0)

    def test_history_none_accepted(self):
        with (
            patch("app.services.video_chat._get_api_key", return_value="fake-key"),
            _mock_gemini_response(self._VALID_PAYLOAD),
        ):
            result = answer_video_question(self._TRANSCRIPT, "Q?", history=None)
        self.assertIn("answer", result)

    def test_history_empty_list_accepted(self):
        with (
            patch("app.services.video_chat._get_api_key", return_value="fake-key"),
            _mock_gemini_response(self._VALID_PAYLOAD),
        ):
            result = answer_video_question(self._TRANSCRIPT, "Q?", history=[])
        self.assertIn("answer", result)

    def test_history_sanitisation_removes_bad_turns(self):
        """Turns with wrong role or empty content must be silently dropped."""
        bad_history = [
            {"role": "admin", "content": "hack"},        # bad role
            {"role": "user", "content": ""},             # empty content
            {"role": "assistant", "content": "   "},     # whitespace content
            {"role": "user", "content": "Real question"},# valid
        ]
        captured_prompt = []

        def _fake_generate(prompt, **_kwargs):
            captured_prompt.append(prompt)
            mock_resp = MagicMock()
            mock_resp.text = json.dumps(self._VALID_PAYLOAD)
            return mock_resp

        mock_model = MagicMock()
        mock_model.generate_content.side_effect = _fake_generate

        with (
            patch("app.services.video_chat._get_api_key", return_value="fake-key"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            answer_video_question(self._TRANSCRIPT, "Q?", history=bad_history)

        prompt_text = captured_prompt[0]
        self.assertNotIn("hack", prompt_text)
        self.assertIn("Real question", prompt_text)

    # --- language propagation ---

    def test_hindi_language_in_prompt(self):
        captured = []
        def _capture(prompt, **_kw):
            captured.append(prompt)
            m = MagicMock()
            m.text = json.dumps(self._VALID_PAYLOAD)
            return m
        mock_model = MagicMock()
        mock_model.generate_content.side_effect = _capture
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            answer_video_question(self._TRANSCRIPT, "Q?", language="hindi")
        self.assertIn("Hindi", captured[0])

    def test_hinglish_language_in_prompt(self):
        captured = []
        def _capture(prompt, **_kw):
            captured.append(prompt)
            m = MagicMock()
            m.text = json.dumps(self._VALID_PAYLOAD)
            return m
        mock_model = MagicMock()
        mock_model.generate_content.side_effect = _capture
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            answer_video_question(self._TRANSCRIPT, "Q?", language="hinglish")
        self.assertIn("Hinglish", captured[0])

    # --- error propagation ---

    def test_missing_api_key_raises_environment_error(self):
        with patch(
            "app.services.video_chat._get_api_key",
            side_effect=EnvironmentError("GEMINI_API_KEY not set"),
        ):
            with self.assertRaises(EnvironmentError):
                answer_video_question(self._TRANSCRIPT, "Q?")

    def test_model_returns_non_json_raises_value_error(self):
        mock_resp = MagicMock()
        mock_resp.text = "This is plain text, not JSON."
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            with self.assertRaises(ValueError):
                answer_video_question(self._TRANSCRIPT, "Q?")

    def test_model_returns_json_with_raw_control_characters(self):
        raw_with_literal_newline = (
            '{\n'
            '  "answer": "Line one\n- Bullet two\twith tab",\n'
            '  "timestamps": [{"seconds": 15, "label": "Key moment"}],\n'
            '  "confidence": "high",\n'
            '  "out_of_scope": false\n'
            '}'
        )
        mock_resp = MagicMock()
        mock_resp.text = raw_with_literal_newline
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            result = answer_video_question(self._TRANSCRIPT, "Q?")
        self.assertIn("Line one", result["answer"])
        self.assertIn("Bullet two", result["answer"])
        self.assertEqual(result["timestamps"], [{"seconds": 15, "label": "Key moment"}])
        self.assertEqual(result["confidence"], "high")
        self.assertFalse(result["out_of_scope"])

    def test_model_returns_empty_answer_raises_value_error(self):
        bad_payload = {"answer": "", "timestamps": [], "confidence": "high", "out_of_scope": False}
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            _mock_gemini_response(bad_payload),
        ):
            with self.assertRaises(ValueError):
                answer_video_question(self._TRANSCRIPT, "Q?")

    def test_gemini_sdk_exception_propagates(self):
        mock_model = MagicMock()
        mock_model.generate_content.side_effect = RuntimeError("API rate limit")
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            with self.assertRaises(RuntimeError):
                answer_video_question(self._TRANSCRIPT, "Q?")

    def test_model_response_wrapped_in_markdown_fence_parsed(self):
        """Gemini sometimes wraps JSON in ```json ... ``` — must still parse."""
        payload = self._VALID_PAYLOAD
        mock_resp = MagicMock()
        mock_resp.text = f"```json\n{json.dumps(payload)}\n```"
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            patch("app.services.video_chat.genai.GenerativeModel", return_value=mock_model, create=True),
        ):
            result = answer_video_question(self._TRANSCRIPT, "Q?")
        self.assertEqual(result["answer"], payload["answer"])

    def test_out_of_scope_response_accepted(self):
        payload = {
            "answer": "This question is not covered in the video.",
            "timestamps": [],
            "confidence": "low",
            "out_of_scope": True,
        }
        with (
            patch("app.services.video_chat._get_api_key", return_value="k"),
            _mock_gemini_response(payload),
        ):
            result = answer_video_question(self._TRANSCRIPT, "What is the weather?")
        self.assertTrue(result["out_of_scope"])
        self.assertEqual(result["confidence"], "low")


# ===========================================================================
# 5. API endpoint: POST /api/videos/chat
# ===========================================================================

class TestVideoChatEndpoint(unittest.TestCase):

    # --- happy path ---

    def test_happy_path_200(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=_VALID_SERVICE_RESPONSE),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["video_id"], "testVidId1")
        self.assertEqual(body["answer"], "The video covers Python basics.")
        self.assertEqual(body["confidence"], "high")
        self.assertFalse(body["out_of_scope"])
        self.assertEqual(len(body["timestamps"]), 1)
        self.assertEqual(body["timestamps"][0]["seconds"], 30)
        self.assertEqual(body["timestamps"][0]["label"], "Introduction to Python")

    def test_happy_path_hindi(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=_VALID_SERVICE_RESPONSE),
        ):
            resp = client.post("/api/videos/chat", json={**_BASE_REQUEST, "language": "hindi"})
        self.assertEqual(resp.status_code, 200)

    def test_happy_path_hinglish(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=_VALID_SERVICE_RESPONSE),
        ):
            resp = client.post("/api/videos/chat", json={**_BASE_REQUEST, "language": "hinglish"})
        self.assertEqual(resp.status_code, 200)

    def test_response_has_no_extra_fields(self):
        """VideoChatResponse must not expose internal service fields."""
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=_VALID_SERVICE_RESPONSE),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        body = resp.json()
        allowed = {"video_id", "answer", "timestamps", "confidence", "out_of_scope"}
        self.assertEqual(set(body.keys()), allowed)

    def test_empty_timestamps_in_response(self):
        service_resp = {**_VALID_SERVICE_RESPONSE, "timestamps": []}
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=service_resp),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["timestamps"], [])

    def test_out_of_scope_true_in_response(self):
        service_resp = {
            "answer": "Not in this video.",
            "timestamps": [],
            "confidence": "low",
            "out_of_scope": True,
        }
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question", return_value=service_resp),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["out_of_scope"])

    # --- transcript errors ---

    def test_invalid_youtube_url_400(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=InvalidYouTubeURLError("Invalid URL")):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 400)
        self.assertIn("detail", resp.json())

    def test_video_unavailable_404(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=VideoUnavailableError("Not found")):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 404)

    def test_transcripts_disabled_422(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=TranscriptsDisabledError("Disabled")):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 422)

    def test_no_transcript_found_422(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=NoTranscriptFoundError("Not found")):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 422)

    def test_generic_youtube_error_502(self):
        with patch("backend.app.main.get_transcript",
                   side_effect=YouTubeTranscriptError("Generic YT error")):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 502)

    def test_empty_transcript_segments_422(self):
        empty = YouTubeTranscriptResult(
            video_id="testVidId1", title="Empty", segments=[]
        )
        with patch("backend.app.main.get_transcript", return_value=empty):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 422)
        self.assertIn("empty", resp.json()["detail"].lower())

    # --- AI / Gemini errors ---

    def test_missing_api_key_503(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=EnvironmentError("GEMINI_API_KEY not set")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 503)
        self.assertIn("GEMINI_API_KEY", resp.json()["detail"])

    def test_malformed_ai_json_502(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=ValueError("Model returned invalid JSON")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 502)
        self.assertIn("invalid", resp.json()["detail"].lower())

    def test_generic_runtime_error_502(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=RuntimeError("upstream failure")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 502)

    def test_rate_limit_429_from_quota_message(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=RuntimeError("quota exceeded for this project")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 429)

    def test_rate_limit_429_from_429_in_message(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=RuntimeError("HTTP 429 Too Many Requests")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 429)

    def test_rate_limit_429_from_rate_in_message(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  side_effect=RuntimeError("rate limit exceeded")),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.status_code, 429)

    # --- request validation (Pydantic) ---

    def test_missing_youtube_url_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={"question": "What is covered?", "language": "english"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_missing_question_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={"youtubeUrl": "https://www.youtube.com/watch?v=abc", "language": "english"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_empty_question_string_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "question": ""},
        )
        self.assertEqual(resp.status_code, 422)

    def test_question_exceeding_max_length_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "question": "x" * 2001},
        )
        self.assertEqual(resp.status_code, 422)

    def test_invalid_language_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "language": "french"},
        )
        self.assertEqual(resp.status_code, 422)

    def test_history_exceeding_max_length_422(self):
        history = [{"role": "user", "content": f"q{i}"} for i in range(21)]
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "history": history},
        )
        self.assertEqual(resp.status_code, 422)

    def test_history_invalid_role_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "history": [{"role": "admin", "content": "hack"}]},
        )
        self.assertEqual(resp.status_code, 422)

    def test_history_empty_content_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "history": [{"role": "user", "content": ""}]},
        )
        self.assertEqual(resp.status_code, 422)

    def test_empty_url_string_422(self):
        resp = client.post(
            "/api/videos/chat",
            json={**_BASE_REQUEST, "youtubeUrl": ""},
        )
        self.assertEqual(resp.status_code, 422)

    # --- parameter propagation ---

    def test_language_propagated_to_service(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE) as mock_svc,
        ):
            client.post("/api/videos/chat", json={**_BASE_REQUEST, "language": "hindi"})
        _, kwargs = mock_svc.call_args
        self.assertEqual(kwargs["language"], "hindi")

    def test_question_propagated_to_service(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE) as mock_svc,
        ):
            client.post("/api/videos/chat",
                        json={**_BASE_REQUEST, "question": "Specific question here?"})
        _, kwargs = mock_svc.call_args
        self.assertEqual(kwargs["question"], "Specific question here?")

    def test_history_propagated_to_service(self):
        history = [
            {"role": "user", "content": "First question"},
            {"role": "assistant", "content": "First answer"},
        ]
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE) as mock_svc,
        ):
            client.post("/api/videos/chat",
                        json={**_BASE_REQUEST, "history": history})
        _, kwargs = mock_svc.call_args
        self.assertEqual(len(kwargs["history"]), 2)
        self.assertEqual(kwargs["history"][0]["role"], "user")
        self.assertEqual(kwargs["history"][0]["content"], "First question")

    def test_empty_history_propagated_as_empty_list(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE) as mock_svc,
        ):
            client.post("/api/videos/chat", json={**_BASE_REQUEST, "history": []})
        _, kwargs = mock_svc.call_args
        self.assertEqual(kwargs["history"], [])

    def test_model_name_from_settings_propagated(self):
        with (
            patch("backend.app.main.get_transcript", return_value=_transcript()),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE) as mock_svc,
        ):
            client.post("/api/videos/chat", json=_BASE_REQUEST)
        _, kwargs = mock_svc.call_args
        self.assertIn("model_name", kwargs)
        self.assertIsInstance(kwargs["model_name"], str)
        self.assertGreater(len(kwargs["model_name"]), 0)

    def test_video_id_in_response_matches_transcript(self):
        tr = _transcript(video_id="specificId99")
        with (
            patch("backend.app.main.get_transcript", return_value=tr),
            patch("backend.app.main.answer_video_question",
                  return_value=_VALID_SERVICE_RESPONSE),
        ):
            resp = client.post("/api/videos/chat", json=_BASE_REQUEST)
        self.assertEqual(resp.json()["video_id"], "specificId99")


# ===========================================================================
# 6. Smoke tests: existing Phase 1–3 endpoints still function
# ===========================================================================

class TestExistingEndpointsUnbroken(unittest.TestCase):
    """Verify that adding Phase 4 did not break any prior routes."""

    def test_health_endpoint_still_ok(self):
        resp = client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")
        self.assertIn("gemini_model", resp.json())

    def test_process_video_still_accepts_post(self):
        from backend.app.services.youtube_transcript import (
            TranscriptSegment, YouTubeTranscriptResult,
        )
        fake_tr = YouTubeTranscriptResult(
            video_id="abc123",
            title="Smoke Test",
            segments=[TranscriptSegment(start=0.0, duration=5.0, end=5.0, text="Hello")],
        )
        fake_ai = {
            "summary": "Summary.",
            "chapters": [{"title": "Intro", "start_time": 0, "summary": "Intro sum."}],
            "key_points": [{"text": "Point", "timestamp": 0}],
        }
        with (
            patch("backend.app.main.get_transcript", return_value=fake_tr),
            patch("backend.app.main.generate_notes", return_value=fake_ai),
        ):
            resp = client.post(
                "/api/videos/process",
                json={"youtubeUrl": "https://www.youtube.com/watch?v=abc123",
                      "language": "english", "noteStyle": "detailed"},
            )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["video_id"], "abc123")

    def test_mindmap_endpoint_still_works(self):
        fake_map = {
            "root": {"id": "root", "label": "Topic", "timestamp": 0,
                     "summary": "Overview", "children": []}
        }
        with patch("backend.app.main.generate_mindmap", return_value=fake_map):
            resp = client.post(
                "/api/learning/mindmap",
                json={"sourceText": "some content", "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)

    def test_flashcards_endpoint_still_works(self):
        fake_cards = {
            "flashcards": [
                {"id": "fc-1", "question": "Q?", "answer": "A",
                 "chapter": "X", "timestamp": 0}
            ]
        }
        with patch("backend.app.main.generate_flashcards", return_value=fake_cards):
            resp = client.post(
                "/api/learning/flashcards",
                json={"sourceText": "content", "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)

    def test_quiz_endpoint_still_works(self):
        fake_quiz = {
            "questions": [{
                "id": "q-1", "question": "Q?",
                "options": ["A", "B", "C", "D"],
                "correct_index": 0, "explanation": "Because.", "timestamp": 0,
            }]
        }
        with patch("backend.app.main.generate_quiz", return_value=fake_quiz):
            resp = client.post(
                "/api/learning/quiz",
                json={"sourceText": "content", "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)

    def test_chapter_material_endpoint_still_works(self):
        fake_ch = {
            "chapter_title": "Intro", "start_time": 0, "summary": "Sum.",
            "key_concepts": ["C1"], "flashcards": [],
        }
        with patch("backend.app.main.generate_chapter_material", return_value=fake_ch):
            resp = client.post(
                "/api/learning/chapter-material",
                json={"sourceText": "content", "chapterTitle": "Intro",
                      "language": "english"},
            )
        self.assertEqual(resp.status_code, 200)

    def test_visual_insights_endpoint_still_works(self):
        resp = client.post(
            "/api/learning/visual-insights",
            json={"language": "english", "frames": []},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.json()["available"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
