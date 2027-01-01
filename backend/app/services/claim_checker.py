"""
claim_checker.py
----------------
Gemini-powered claim checking service for VidNotes AI Phase 5.

Uses existing Gemini + BYOK infrastructure. Never fabricates URLs, domains,
or external citations when no external evidence retrieval is available.
"""

from __future__ import annotations

import hashlib
import json
import textwrap
from typing import Any

import google.generativeai as genai

from ..config import DEFAULT_GEMINI_MODEL
from .ai_notes import _get_api_key
from .video_chat import _lang_instruction, _parse_chat_json

_VALID_STATUSES = {"Supported", "Contradicted", "Unverified", "Needs Context"}


def check_claim_with_gemini(
    claim_text: str,
    video_id: str | None = None,
    note_id: str | None = None,
    language: str = "english",
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    cleaned = (claim_text or "").strip()
    if not cleaned:
        raise ValueError("claimText must be a non-empty string.")

    claim_id = f"claim-{hashlib.sha256(cleaned.encode('utf-8')).hexdigest()[:10]}"

    prompt = textwrap.dedent(f"""
        You are a careful fact-checking assistant for VidNotes AI.
        Evaluate the following claim using ONLY established general knowledge.
        No live web search is connected, so NEVER invent or fabricate external URLs,
        article titles, or domains. Always return "evidence": [].
        If verifying the claim requires live data, recent events, or external sources,
        mark status as "Unverified" or "Needs Context".
        {_lang_instruction(language)}

        Return ONLY a single JSON object matching this exact schema:
        {{
          "status": "Supported" | "Contradicted" | "Unverified" | "Needs Context",
          "explanation": "<clear, balanced explanation>",
          "confidence": "high" | "medium" | "low",
          "evidence": []
        }}

        CLAIM: {cleaned}
    """).strip()

    resolved_key = api_key.strip() if api_key and api_key.strip() else _get_api_key()
    genai.configure(api_key=resolved_key)
    model = genai.GenerativeModel(model_name)
    response = model.generate_content(
        prompt,
        generation_config=genai.types.GenerationConfig(
            temperature=0.1,
            max_output_tokens=1024,
            response_mime_type="application/json",
        ),
    )

    raw_text: str = response.text
    try:
        parsed = _parse_chat_json(raw_text)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(f"Model returned invalid JSON for claim check: {exc}") from exc

    if not isinstance(parsed, dict):
        raise ValueError("Claim check response must be a JSON object.")

    raw_status = str(parsed.get("status", "Unverified")).strip()
    status = raw_status if raw_status in _VALID_STATUSES else "Unverified"
    explanation = str(parsed.get("explanation", "")).strip()
    if not explanation:
        raise ValueError("Claim check response missing non-empty 'explanation'.")
    raw_conf = str(parsed.get("confidence", "low")).strip().lower()
    confidence = raw_conf if raw_conf in {"high", "medium", "low"} else "low"

    return {
        "claimId": claim_id,
        "claimText": cleaned,
        "status": status,
        "explanation": explanation,
        "evidence": [],  # Never fabricate external URLs without live search
        "confidence": confidence,
    }
