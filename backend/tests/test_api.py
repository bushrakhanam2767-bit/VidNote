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


if __name__ == "__main__":
    unittest.main()
