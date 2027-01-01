"""Focused unit & API tests for Visual Insights (manual + auto frame analysis)."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.visual_insights import analyze_auto_frames

client = TestClient(app)

_PNG_1 = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)
_PNG_2 = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


class VisualInsightsTests(unittest.TestCase):
    def test_auto_empty_frames_returns_unavailable(self) -> None:
        resp = client.post(
            "/api/learning/visual-insights/auto",
            json={"language": "english", "frames": []},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertFalse(body["available"])
        self.assertEqual(body["insights"], [])
        self.assertEqual(body["total_frames_received"], 0)

    def test_auto_deduplicates_and_returns_structured_diagram(self) -> None:
        mock_resp = MagicMock()
        mock_resp.text = json.dumps(
            {
                "insights": [
                    {
                        "frame_index": 0,
                        "timestamp": 42,
                        "category": "flowchart",
                        "title": "Request Lifecycle",
                        "explanation": "Shows client to API to DB flow.",
                        "visible_text": ["Client", "API", "DB"],
                        "formulas": [],
                        "diagram_description": "Three-box horizontal flowchart.",
                    }
                ]
            }
        )
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp

        with patch("backend.app.services.visual_insights.genai.GenerativeModel", return_value=mock_model):
            with patch("backend.app.services.visual_insights.genai.configure") as mock_cfg:
                result = analyze_auto_frames(
                    frames=[
                        {"timestamp": 42, "imageDataUrl": _PNG_1},
                        {"timestamp": 45, "imageDataUrl": _PNG_1},  # duplicate
                        {"timestamp": 90, "imageDataUrl": _PNG_2},
                    ],
                    language="english",
                    api_key="test-byok-key-1234567890",
                )

        mock_cfg.assert_called_once_with(api_key="test-byok-key-1234567890")
        self.assertTrue(result["available"])
        self.assertEqual(result["total_frames_received"], 3)
        self.assertEqual(result["filtered_duplicates"], 1)
        self.assertEqual(len(result["insights"]), 1)
        self.assertEqual(result["insights"][0]["category"], "flowchart")
        self.assertEqual(result["insights"][0]["image_data_url"], _PNG_1)
        self.assertEqual(result["insights"][0]["timestamp"], 42)

    def test_auto_invalid_data_url_returns_502(self) -> None:
        resp = client.post(
            "/api/learning/visual-insights/auto",
            json={
                "language": "english",
                "frames": [{"timestamp": 10, "imageDataUrl": "not-a-data-url"}],
            },
        )
        self.assertEqual(resp.status_code, 502)

    def test_manual_endpoint_preserved(self) -> None:
        resp = client.post(
            "/api/learning/visual-insights",
            json={"language": "english", "frames": []},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.json()["available"])

    def test_trim_letterbox_uses_image_new_and_rejects_black(self) -> None:
        try:
            from PIL import Image, ImageDraw
        except Exception:
            self.skipTest("Pillow is not installed in this environment")

        from backend.app.services.visual_insights import _trim_letterbox_and_check_quality

        black = Image.new("RGB", (100, 100), (0, 0, 0))
        self.assertIsNone(_trim_letterbox_and_check_quality(black))

        framed = Image.new("RGB", (120, 100), (0, 0, 0))
        draw = ImageDraw.Draw(framed)
        draw.rectangle((20, 15, 100, 85), fill=(255, 255, 255))
        draw.rectangle((35, 30, 85, 70), fill=(30, 80, 200))
        cleaned = _trim_letterbox_and_check_quality(framed)
        self.assertIsNotNone(cleaned)
        self.assertLess(cleaned.width, framed.width)
        self.assertLess(cleaned.height, framed.height)


if __name__ == "__main__":
    unittest.main()
