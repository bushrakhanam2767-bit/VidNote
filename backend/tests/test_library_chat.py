"""Focused tests for Phase 5 Library-wide AI Chat."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.library_chat import answer_library_question

client = TestClient(app)

_SAMPLE_VIDEOS = [
    {
        "video_id": "vidA1234567",
        "title": "React Server Components",
        "summary": "Explains RSC vs Client Components.",
        "chapters": [{"title": "Boundaries", "start_time": 60}],
        "notes": [{"time": 75, "chapter": "Boundaries", "text": "Keep state in client leaves."}],
    },
    {
        "video_id": "vidB1234567",
        "title": "TypeScript Generics",
        "summary": "Covers generic constraints.",
        "chapters": [{"title": "Constraints", "start_time": 120}],
        "notes": [{"time": 140, "chapter": "Constraints", "text": "Use extends to narrow type params."}],
    },
]


class LibraryChatTests(unittest.TestCase):
    def test_empty_library_returns_honest_not_found(self) -> None:
        resp = client.post(
            "/api/library/chat",
            json={"question": "What is RSC?", "language": "english", "videos": []},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertFalse(body["found_in_library"])
        self.assertTrue(body["out_of_scope"])
        self.assertEqual(body["citations"], [])

    def test_empty_question_returns_422(self) -> None:
        resp = client.post(
            "/api/library/chat",
            json={"question": "", "language": "english", "videos": _SAMPLE_VIDEOS},
        )
        self.assertEqual(resp.status_code, 422)

    def test_cross_video_citations_and_byok(self) -> None:
        mock_resp = MagicMock()
        mock_resp.text = json.dumps(
            {
                "answer": "Combine RSC boundaries with TS constraints.",
                "citations": [
                    {
                        "video_id": "vidA1234567",
                        "video_title": "React Server Components",
                        "chapter": "Boundaries",
                        "timestamp": 75,
                        "excerpt": "Keep state in client leaves.",
                    },
                    {
                        "video_id": "hallucinated_id",
                        "video_title": "Fake Video",
                        "chapter": "None",
                        "timestamp": 10,
                        "excerpt": "Should be dropped",
                    },
                ],
                "found_in_library": True,
                "confidence": "high",
                "out_of_scope": False,
            }
        )
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp

        with (
            patch("backend.app.services.library_chat.genai.GenerativeModel", return_value=mock_model),
            patch("backend.app.services.library_chat.genai.configure") as mock_cfg,
        ):
            result = answer_library_question(
                videos=_SAMPLE_VIDEOS,
                question="How do I combine both topics?",
                language="hinglish",
                api_key="byok-test-key-1234567890",
            )

        mock_cfg.assert_called_once_with(api_key="byok-test-key-1234567890")
        self.assertTrue(result["found_in_library"])
        self.assertEqual(len(result["citations"]), 1)
        self.assertEqual(result["citations"][0]["video_id"], "vidA1234567")

    def test_endpoint_with_control_chars_in_answer(self) -> None:
        mock_resp = MagicMock()
        mock_resp.text = (
            '{\n'
            '  "answer": "Point 1\n- Point 2",\n'
            '  "citations": [],\n'
            '  "found_in_library": true,\n'
            '  "confidence": "medium",\n'
            '  "out_of_scope": false\n'
            '}'
        )
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp

        with (
            patch("backend.app.services.library_chat.genai.GenerativeModel", return_value=mock_model),
            patch("backend.app.services.library_chat._get_api_key", return_value="env-key"),
        ):
            resp = client.post(
                "/api/library/chat",
                json={
                    "question": "Summarize my notes",
                    "language": "hindi",
                    "videos": _SAMPLE_VIDEOS,
                },
            )

        self.assertEqual(resp.status_code, 200)
        self.assertIn("Point 1", resp.json()["answer"])


if __name__ == "__main__":
    unittest.main()
