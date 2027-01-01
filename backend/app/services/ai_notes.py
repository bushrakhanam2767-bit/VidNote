"""
ai_notes.py
-----------
Gemini-powered notes generation service.

Accepts a video transcript, target language, and note style, then returns a
structured JSON object with a summary, chapter breakdown, and important
timestamped points.

Environment variable required:
    GEMINI_API_KEY  –  your Google Gemini API key (never hardcode this)
"""

from __future__ import annotations

import json
import os
import re
import textwrap
from typing import Any

import google.generativeai as genai  # pip install google-generativeai

# ── Types (plain dicts matching the public contract) ─────────────────────────

Chapter = dict[str, Any]   # {title, start_time, summary}
KeyPoint = dict[str, Any]  # {text, timestamp}
NotesResult = dict[str, Any]  # {summary, chapters, key_points}

# ── Contract schema (used for validation) ────────────────────────────────────

_REQUIRED_TOP = {"summary", "chapters", "key_points"}
_CHAPTER_REQUIRED = {"title", "start_time", "summary"}
_KEY_POINT_REQUIRED = {"text", "timestamp"}

# ── Supported values (soft validation — model is not constrained to these) ───

SUPPORTED_LANGUAGES = {
    "en", "es", "fr", "de", "pt", "it", "zh", "ja", "ko", "ar", "hi", "ru",
}

NOTE_STYLES = {"concise", "detailed", "bullet", "academic"}


# ── Internal helpers ─────────────────────────────────────────────────────────

def _get_api_key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        raise EnvironmentError(
            "GEMINI_API_KEY environment variable is not set or is empty."
        )
    return key


def _resolve_api_key(override: str | None) -> str:
    """Return the caller-supplied key if non-empty, otherwise fall back to env."""
    if override and override.strip():
        return override.strip()
    return _get_api_key()


def _build_prompt(transcript: str, language: str, note_style: str) -> str:
    style_instructions = {
        "concise": "Keep descriptions short – one or two sentences each.",
        "detailed": "Write thorough, multi-sentence descriptions for every section.",
        "bullet": "Express summaries and key points as terse bullet fragments, not full sentences.",
        "academic": (
            "Use formal academic prose. Include precise terminology and "
            "reference specific moments in the transcript."
        ),
    }
    style_note = style_instructions.get(
        note_style,
        "Use clear, plain language appropriate for a general audience.",
    )
    lang_note = (
        f"Write all output text (summary, chapter titles, key points) in "
        f"the language with BCP-47 code '{language}'."
        if language != "en"
        else "Write all output text in English."
    )

    return textwrap.dedent(f"""
        You are an expert learning assistant. You will be given a video transcript.
        Your task is to analyse it and produce structured study notes.

        {lang_note}
        Style guideline: {style_note}

        Return ONLY a single JSON object — no markdown fences, no commentary, no
        extra keys. The object must conform exactly to this schema:

        {{
          "summary": "<overall summary of the entire video>",
          "chapters": [
            {{
              "title": "<short chapter title>",
              "start_time": <integer seconds from video start>,
              "summary": "<chapter summary>"
            }}
          ],
          "key_points": [
            {{
              "text": "<important point or insight>",
              "timestamp": <integer seconds where this point appears>
            }}
          ]
        }}

        Rules:
        - Identify natural chapter boundaries from the transcript.
        - Include at least one chapter and at least one key point.
        - start_time and timestamp must be non-negative integers (seconds).
        - Do not invent content that is not present in the transcript.
        - Do not include any field besides the three listed above.

        TRANSCRIPT:
        {transcript}
    """).strip()


def _extract_json(raw: str) -> str:
    """
    Strip markdown code fences if the model wrapped its response in them,
    then return the first JSON object found in the string.
    """
    # Remove ```json ... ``` or ``` ... ``` wrappers
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned.strip())

    # Find the outermost {...} block in case there is preamble text
    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not match:
        raise ValueError("No JSON object found in model response.")
    return match.group(0)


def _validate(data: Any) -> NotesResult:
    """Raise ValueError with a descriptive message if the structure is wrong."""
    if not isinstance(data, dict):
        raise ValueError(f"Expected a JSON object, got {type(data).__name__}.")

    missing_top = _REQUIRED_TOP - data.keys()
    if missing_top:
        raise ValueError(f"Response missing required keys: {missing_top}.")

    if not isinstance(data["summary"], str) or not data["summary"].strip():
        raise ValueError("'summary' must be a non-empty string.")

    chapters = data["chapters"]
    if not isinstance(chapters, list) or len(chapters) == 0:
        raise ValueError("'chapters' must be a non-empty list.")
    for i, ch in enumerate(chapters):
        missing = _CHAPTER_REQUIRED - ch.keys()
        if missing:
            raise ValueError(f"Chapter {i} missing keys: {missing}.")
        if not isinstance(ch["start_time"], (int, float)) or ch["start_time"] < 0:
            raise ValueError(f"Chapter {i} 'start_time' must be a non-negative number.")
        # Normalise to int
        ch["start_time"] = int(ch["start_time"])

    key_points = data["key_points"]
    if not isinstance(key_points, list) or len(key_points) == 0:
        raise ValueError("'key_points' must be a non-empty list.")
    for i, kp in enumerate(key_points):
        missing = _KEY_POINT_REQUIRED - kp.keys()
        if missing:
            raise ValueError(f"Key point {i} missing keys: {missing}.")
        if not isinstance(kp["timestamp"], (int, float)) or kp["timestamp"] < 0:
            raise ValueError(f"Key point {i} 'timestamp' must be a non-negative number.")
        # Normalise to int
        kp["timestamp"] = int(kp["timestamp"])

    # Return only the contracted keys so no extra fields leak through
    return {
        "summary": data["summary"].strip(),
        "chapters": [
            {
                "title": str(ch["title"]).strip(),
                "start_time": ch["start_time"],
                "summary": str(ch["summary"]).strip(),
            }
            for ch in chapters
        ],
        "key_points": [
            {
                "text": str(kp["text"]).strip(),
                "timestamp": kp["timestamp"],
            }
            for kp in key_points
        ],
    }


# ── Public API ────────────────────────────────────────────────────────────────

def generate_notes(
    transcript: str,
    language: str = "en",
    note_style: str = "concise",
    model_name: str = "gemini-3.5-flash-lite",
    api_key: str | None = None,
) -> NotesResult:
    """
    Generate structured study notes from a video transcript using Gemini.

    Parameters
    ----------
    transcript : str
        The raw transcript text from the video.  Must be non-empty.
    language : str
        BCP-47 language code for the output language (default: "en").
    note_style : str
        One of "concise" | "detailed" | "bullet" | "academic" (default: "concise").
    model_name : str
        Gemini model identifier to use (default: "gemini-3.5-flash-lite").
    api_key : str | None
        Optional caller-supplied API key (BYOK). Falls back to GEMINI_API_KEY env var.

    Returns
    -------
    NotesResult
        A dict matching the contract:
        {
            "summary": str,
            "chapters": [{"title": str, "start_time": int, "summary": str}],
            "key_points": [{"text": str, "timestamp": int}],
        }

    Raises
    ------
    EnvironmentError
        If no API key is available.
    ValueError
        If transcript is empty, or the model returns malformed / invalid JSON.
    google.generativeai.types.GenerateContentException (or subclasses)
        On API-level errors (rate limit, auth failure, etc.).
    """
    if not transcript or not transcript.strip():
        raise ValueError("transcript must be a non-empty string.")

    # Configure the SDK with the resolved key (BYOK takes priority)
    genai.configure(api_key=_resolve_api_key(api_key))

    model = genai.GenerativeModel(model_name)

    prompt = _build_prompt(
        transcript=transcript.strip(),
        language=language.strip().lower(),
        note_style=note_style.strip().lower(),
    )

    # Generation config: low temperature for factual, structured output
    generation_config = genai.types.GenerationConfig(
        temperature=0.2,
        top_p=0.9,
        max_output_tokens=4096,
    )

    response = model.generate_content(
        prompt,
        generation_config=generation_config,
    )

    raw_text: str = response.text  # raises if the response was blocked / empty

    try:
        json_str = _extract_json(raw_text)
        parsed = json.loads(json_str)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(
            f"Model returned invalid JSON: {exc}\n\nRaw response:\n{raw_text[:500]}"
        ) from exc

    return _validate(parsed)
