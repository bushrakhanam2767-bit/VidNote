"""
library_chat.py
---------------
Library-wide AI Chat service for VidNotes AI Phase 5.

Answers single-video and cross-video questions grounded strictly in the user's
saved video notes, returning citations with video title, chapter, and timestamp.
"""

from __future__ import annotations

import json
import textwrap
from typing import Any

import google.generativeai as genai

from ..config import DEFAULT_GEMINI_MODEL
from .ai_notes import _get_api_key
from .video_chat import _lang_instruction, _parse_chat_json

_MAX_HISTORY_TURNS = 6
_MAX_CONTEXT_CHARS = 48_000


def _build_library_context(videos: list[dict[str, Any]], max_chars: int = _MAX_CONTEXT_CHARS) -> str:
    """Serialize saved video notes into a bounded, citation-friendly context block."""
    blocks: list[str] = []
    total = 0

    for video in videos:
        vid = str(video.get("video_id", "")).strip()
        title = str(video.get("title", "")).strip() or f"Video {vid}"
        summary = str(video.get("summary", "")).strip()
        chapters = video.get("chapters") or []
        notes = video.get("notes") or []

        lines = [f"=== VIDEO: {title} (id={vid}) ==="]
        if summary:
            lines.append(f"Summary: {summary}")
        if chapters:
            lines.append("Chapters:")
            for ch in chapters:
                if not isinstance(ch, dict):
                    continue
                ch_title = str(ch.get("title", "")).strip()
                ch_start = max(0, int(ch.get("start_time", 0) or 0))
                if ch_title:
                    lines.append(f"  - [{ch_start}s] {ch_title}")
        if notes:
            lines.append("Notes:")
            for note in notes:
                if not isinstance(note, dict):
                    continue
                text = str(note.get("text", "")).strip()
                if not text:
                    continue
                ts = max(0, int(note.get("time", 0) or 0))
                ch_label = str(note.get("chapter", "")).strip()
                prefix = f"[{ts}s | {ch_label}]" if ch_label else f"[{ts}s]"
                lines.append(f"  - {prefix} {text}")

        block = "\n".join(lines)
        if total + len(block) + 2 > max_chars:
            remaining = max_chars - total - 2
            if remaining > 120:
                blocks.append(block[:remaining])
            break
        blocks.append(block)
        total += len(block) + 2

    return "\n\n".join(blocks)


def _validate_library_response(
    data: Any,
    valid_videos: dict[str, str],
) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise ValueError(f"Expected a JSON object, got {type(data).__name__}.")

    answer = str(data.get("answer", "")).strip()
    if not answer:
        raise ValueError("Library chat response missing non-empty 'answer' field.")

    citations: list[dict[str, Any]] = []
    raw_citations = data.get("citations", [])
    if isinstance(raw_citations, list):
        for item in raw_citations:
            if not isinstance(item, dict):
                continue
            vid = str(item.get("video_id", "")).strip()
            # Only allow citations pointing to real videos in the user's library
            if vid not in valid_videos:
                continue
            raw_ts = item.get("timestamp", 0)
            ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
            citations.append(
                {
                    "video_id": vid,
                    "video_title": str(item.get("video_title") or valid_videos[vid]).strip(),
                    "chapter": str(item.get("chapter", "")).strip() or "General",
                    "timestamp": ts,
                    "excerpt": str(item.get("excerpt", "")).strip(),
                }
            )

    raw_conf = str(data.get("confidence", "medium")).strip().lower()
    confidence = raw_conf if raw_conf in {"high", "medium", "low"} else "medium"
    out_of_scope = bool(data.get("out_of_scope", False))
    found = bool(data.get("found_in_library", not out_of_scope))

    return {
        "answer": answer,
        "citations": citations,
        "found_in_library": found,
        "confidence": confidence,
        "out_of_scope": out_of_scope,
    }


def answer_library_question(
    videos: list[dict[str, Any]],
    question: str,
    history: list[dict[str, str]] | None = None,
    language: str = "english",
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Answer a question across one or more saved video notes.
    Never fabricates citations or answers absent from the provided library.
    """
    cleaned_question = (question or "").strip()
    if not cleaned_question:
        raise ValueError("question must be a non-empty string.")

    valid_videos = {
        str(v.get("video_id", "")).strip(): str(v.get("title", "")).strip()
        or f"Video {str(v.get('video_id', '')).strip()}"
        for v in (videos or [])
        if isinstance(v, dict) and str(v.get("video_id", "")).strip()
    }
    if not valid_videos:
        return {
            "answer": (
                "No saved video notes are available in your library yet. "
                "Generate notes for one or more videos first to ask library-wide questions."
            ),
            "citations": [],
            "found_in_library": False,
            "confidence": "low",
            "out_of_scope": True,
        }

    context = _build_library_context(videos)
    if not context.strip():
        return {
            "answer": "Your saved library notes are empty, so I cannot answer this question yet.",
            "citations": [],
            "found_in_library": False,
            "confidence": "low",
            "out_of_scope": True,
        }

    history_block = ""
    if history:
        recent = history[-_MAX_HISTORY_TURNS * 2 :]
        lines = [
            f"{str(t.get('role', 'user')).capitalize()}: {str(t.get('content', '')).strip()}"
            for t in recent
            if isinstance(t, dict)
            and str(t.get("role", "")) in {"user", "assistant"}
            and str(t.get("content", "")).strip()
        ]
        if lines:
            history_block = "--- CONVERSATION SO FAR ---\n" + "\n\n".join(lines) + "\n---\n\n"

    prompt = textwrap.dedent(f"""
        You are VidNotes AI's library-wide study assistant.
        Answer the user's question using ONLY the saved video notes below.
        Support both single-video and cross-video synthesis.
        {_lang_instruction(language)}

        STRICT RULES:
        1. Ground every claim strictly in the provided video notes.
        2. Never invent video titles, chapters, timestamps, or facts.
        3. If the answer is not present in the notes, set "found_in_library": false
           and "out_of_scope": true, and state clearly that the saved notes do not cover it.
        4. Include accurate citations using exact video id values from the notes.

        Return ONLY a single JSON object matching this exact schema:
        {{
          "answer": "<complete, well-structured answer>",
          "citations": [
            {{
              "video_id": "<exact id from VIDEO header>",
              "video_title": "<exact video title>",
              "chapter": "<chapter name or General>",
              "timestamp": <integer seconds>,
              "excerpt": "<short supporting excerpt>"
            }}
          ],
          "found_in_library": true | false,
          "confidence": "high" | "medium" | "low",
          "out_of_scope": true | false
        }}

        {history_block}LIBRARY NOTES:
        {context}

        QUESTION: {cleaned_question}
    """).strip()

    resolved_key = api_key.strip() if api_key and api_key.strip() else _get_api_key()
    genai.configure(api_key=resolved_key)
    model = genai.GenerativeModel(model_name)
    generation_config = genai.types.GenerationConfig(
        temperature=0.25,
        top_p=0.9,
        max_output_tokens=2048,
        response_mime_type="application/json",
    )

    response = model.generate_content(prompt, generation_config=generation_config)
    raw_text: str = response.text

    try:
        parsed = _parse_chat_json(raw_text)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(
            "Model returned an invalid JSON response for library chat. "
            f"Please try again. (Details: {exc})"
        ) from exc

    return _validate_library_response(parsed, valid_videos)
