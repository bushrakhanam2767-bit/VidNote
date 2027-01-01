"""Focused tests for Phase 5 Claim Checking endpoint."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from backend.app.main import app

client = TestClient(app)


class ClaimCheckerTests(unittest.TestCase):
    def test_empty_claim_returns_422(self) -> None:
        resp = client.post("/api/claims/check", json={"claimText": ""})
        self.assertEqual(resp.status_code, 422)

    def test_valid_claim_check_returns_structured_response_without_fake_evidence(self) -> None:
        mock_resp = MagicMock()
        mock_resp.text = json.dumps(
            {
                "status": "Unverified",
                "explanation": "Requires live external source verification.",
                "confidence": "low",
                "evidence": [{"title": "Fake", "url": "https://fake.example", "domain": "fake.example"}],
            }
        )
        mock_model = MagicMock()
        mock_model.generate_content.return_value = mock_resp

        with (
            patch("backend.app.services.claim_checker.genai.GenerativeModel", return_value=mock_model),
            patch("backend.app.services.claim_checker.genai.configure") as mock_cfg,
        ):
            resp = client.post(
                "/api/claims/check",
                headers={"X-API-Key": "byok-claim-key-1234567890"},
                json={"claimText": "Earth orbits the Sun.", "language": "english"},
            )

        mock_cfg.assert_called_once_with(api_key="byok-claim-key-1234567890")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "Unverified")
        self.assertEqual(body["evidence"], [])


if __name__ == "__main__":
    unittest.main()
