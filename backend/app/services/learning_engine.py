"""
learning_engine.py
------------------
Gemini-powered learning material generation service for VidNotes AI Phase 3.

Generates four types of learning content from a video transcript and/or notes:
  1. Mind maps   – hierarchical concept tree with timestamps
  2. Flashcards  – Q&A pairs anchored to chapters and timestamps
  3. MCQ quizzes – 4-option questions with correct answer index and explanation
  4. Chapter material – per-chapter summary, key concepts and flashcards

Conventions (matching ai_notes.py and config.py):
  - API key read exclusively from GEMINI_API_KEY env var via _get_api_key()
  - Default model from config.DEFAULT_GEMINI_MODEL ("gemini-1.5-flash")
  - All Gemini calls through a shared _call_gemini_json() helper
  - Every public function validates its output before returning
  - Caller-facing errors: ValueError (bad input / bad AI response),
    EnvironmentError (missing key), Gemini SDK exceptions (API failures)
"""

from __future__ import annotations

import json
import textwrap
from typing import Any, Optional

import google.generativeai as genai

from ..config import DEFAULT_GEMINI_MODEL
from .ai_notes import _extract_json, _get_api_key, _resolve_api_key

# ---------------------------------------------------------------------------
# Shared Gemini caller
# ---------------------------------------------------------------------------

def _call_gemini_json(prompt: str, model_name: str, api_key: str | None = None) -> Any:
    """Configure the SDK, call the model, extract and parse the JSON response."""
    genai.configure(api_key=_resolve_api_key(api_key))
    model = genai.GenerativeModel(model_name)
    generation_config = genai.types.GenerationConfig(
        temperature=0.25,
        top_p=0.9,
        max_output_tokens=4096,
    )
    response = model.generate_content(prompt, generation_config=generation_config)
    raw_text: str = response.text  # raises if blocked or empty
    try:
        json_str = _extract_json(raw_text)
        return json.loads(json_str)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(
            f"Model returned invalid JSON: {exc}\n\nRaw response:\n{raw_text[:500]}"
        ) from exc


# ---------------------------------------------------------------------------
# Language instruction builder
# ---------------------------------------------------------------------------

def _lang_instruction(language: str) -> str:
    """Return a natural-language instruction for the target output language."""
    lang = language.strip().lower()
    if lang in {"en", "english"}:
        return "Write all output text in English."
    if lang in {"hi", "hindi"}:
        return "Write all output text in Hindi (Devanagari script)."
    if "hinglish" in lang:
        return (
            "Write all output text in Hinglish — conversational Hindi written in "
            "Roman script, freely mixing English technical terms where natural."
        )
    return f"Write all output text in the language identified by '{language}'."


# ---------------------------------------------------------------------------
# Duplicate-removal helpers
# ---------------------------------------------------------------------------

def _dedup_by_key(items: list[dict[str, Any]], key: str) -> list[dict[str, Any]]:
    """Remove items whose value at `key` is identical to an earlier item's."""
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for item in items:
        val = str(item.get(key, "")).strip().lower()
        if val and val not in seen:
            seen.add(val)
            out.append(item)
    return out


# ---------------------------------------------------------------------------
# 1. Mind map
# ---------------------------------------------------------------------------

# Public contract:
# {
#   "root": {
#     "id": str,
#     "label": str,
#     "timestamp": int,          # seconds
#     "summary": str,            # optional but included when present
#     "children": [ <node>, ... ]
#   }
# }

def _validate_node(node: Any, fallback_id: str) -> dict[str, Any]:
    """Recursively validate and clean a mind-map node."""
    if not isinstance(node, dict):
        raise ValueError("Mind map node must be a JSON object.")
    label = str(node.get("label", "")).strip()
    if not label:
        raise ValueError(f"Mind map node '{fallback_id}' has an empty label.")
    raw_ts = node.get("timestamp", 0)
    ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
    summary = str(node.get("summary", "")).strip()
    raw_children = node.get("children", [])
    children = [
        _validate_node(child, f"{fallback_id}-{i + 1}")
        for i, child in enumerate(raw_children)
        if isinstance(child, dict) and str(child.get("label", "")).strip()
    ]
    result: dict[str, Any] = {
        "id": str(node.get("id") or fallback_id),
        "label": label,
        "timestamp": ts,
        "children": children,
    }
    if summary:
        result["summary"] = summary
    return result


def generate_mindmap(
    source_text: str,
    language: str = "english",
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Build a hierarchical mind map from a transcript or combined notes text.

    Parameters
    ----------
    source_text : str
        Raw transcript or concatenated notes.  Must be non-empty.
    language : str
        Output language: "english", "hindi", or "hinglish".
    model_name : str
        Gemini model identifier.

    Returns
    -------
    dict
        { "root": { "id", "label", "timestamp", "summary"?, "children": [...] } }

    Raises
    ------
    ValueError
        Empty input or invalid AI response.
    EnvironmentError
        GEMINI_API_KEY not set.
    """
    if not source_text or not source_text.strip():
        raise ValueError("source_text must be a non-empty string.")

    prompt = textwrap.dedent(f"""
        You are an expert educational mind-map designer.
        Analyse the following video transcript and build a hierarchical mind map.
        {_lang_instruction(language)}

        Return ONLY a single JSON object — no markdown fences, no commentary.
        Schema:
        {{
          "root": {{
            "id": "root",
            "label": "<main topic title>",
            "timestamp": 0,
            "summary": "<one-sentence overview of the whole video>",
            "children": [
              {{
                "id": "t-1",
                "label": "<subtopic name>",
                "timestamp": <integer seconds where this subtopic begins>,
                "summary": "<one or two sentence explanation>",
                "children": [
                  {{
                    "id": "t-1-1",
                    "label": "<detail or concept>",
                    "timestamp": <integer seconds>,
                    "children": []
                  }}
                ]
              }}
            ]
          }}
        }}

        Rules:
        - Use only concepts explicitly present in the source text.
        - Provide 3 to 6 top-level subtopics.
        - Every timestamp must be a non-negative integer (seconds).
        - Do not invent facts not in the source.

        SOURCE:
        {source_text.strip()}
    """).strip()

    parsed = _call_gemini_json(prompt, model_name, api_key)
    if not isinstance(parsed, dict) or "root" not in parsed:
        raise ValueError("Mind map response missing 'root' object.")
    return {"root": _validate_node(parsed["root"], "root")}


# ---------------------------------------------------------------------------
# 2. Flashcards
# ---------------------------------------------------------------------------

# Public contract per flashcard:
# {
#   "id": str,
#   "question": str,
#   "answer": str,
#   "chapter": str,
#   "timestamp": int    # seconds
# }

def generate_flashcards(
    source_text: str,
    language: str = "english",
    chapter_title: Optional[str] = None,
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Generate active-recall flashcards from a transcript or chapter text.

    Parameters
    ----------
    source_text : str
        Raw transcript or chapter-specific text.
    language : str
        Output language: "english", "hindi", or "hinglish".
    chapter_title : str | None
        When set, the model focuses on that chapter and tags every card with it.
    model_name : str
        Gemini model identifier.

    Returns
    -------
    dict
        { "flashcards": [ {"id", "question", "answer", "chapter", "timestamp"} ] }
        Duplicate questions (case-insensitive) are removed before returning.

    Raises
    ------
    ValueError
        Empty input, no valid cards produced, or invalid AI response.
    EnvironmentError
        GEMINI_API_KEY not set.
    """
    if not source_text or not source_text.strip():
        raise ValueError("source_text must be a non-empty string.")

    scope = (
        f"Focus exclusively on the chapter/section titled '{chapter_title}'."
        if chapter_title
        else "Cover the main topics across the full source text."
    )

    prompt = textwrap.dedent(f"""
        You are an expert study coach creating active-recall flashcards.
        {_lang_instruction(language)}
        {scope}

        Return ONLY a single JSON object — no markdown fences, no commentary.
        Schema:
        {{
          "flashcards": [
            {{
              "id": "fc-1",
              "question": "<a clear, specific question>",
              "answer": "<a concise, accurate answer drawn from the source>",
              "chapter": "<chapter or section name>",
              "timestamp": <integer seconds where the concept appears>
            }}
          ]
        }}

        Rules:
        - Generate 5 to 10 unique, high-value flashcards.
        - Every question must be distinct.
        - Answers must be grounded strictly in the source; never invent facts.
        - timestamp must be a non-negative integer (seconds).

        SOURCE:
        {source_text.strip()}
    """).strip()

    parsed = _call_gemini_json(prompt, model_name, api_key)
    if not isinstance(parsed, dict) or not isinstance(parsed.get("flashcards"), list):
        raise ValueError("Flashcards response missing 'flashcards' list.")

    cards: list[dict[str, Any]] = []
    for idx, raw in enumerate(parsed["flashcards"]):
        if not isinstance(raw, dict):
            continue
        q = str(raw.get("question", "")).strip()
        a = str(raw.get("answer", "")).strip()
        if not q or not a:
            continue
        raw_ts = raw.get("timestamp", 0)
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
        cards.append({
            "id": str(raw.get("id") or f"fc-{idx + 1}"),
            "question": q,
            "answer": a,
            "chapter": str(raw.get("chapter") or chapter_title or "General").strip(),
            "timestamp": ts,
        })

    cards = _dedup_by_key(cards, "question")
    if not cards:
        raise ValueError("Model returned no valid flashcards.")
    return {"flashcards": cards}


# ---------------------------------------------------------------------------
# 3. MCQ quiz
# ---------------------------------------------------------------------------

# Public contract per question:
# {
#   "id": str,
#   "question": str,
#   "options": [str, str, str, str],   # exactly 4
#   "correct_index": int,              # 0–3
#   "explanation": str,
#   "timestamp": int                   # seconds
# }

def generate_quiz(
    source_text: str,
    language: str = "english",
    num_questions: int = 5,
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Generate a multiple-choice quiz from a transcript or notes text.

    Parameters
    ----------
    source_text : str
        Raw transcript or combined notes.
    language : str
        Output language: "english", "hindi", or "hinglish".
    num_questions : int
        Target number of questions (clamped to 3–10).
    model_name : str
        Gemini model identifier.

    Returns
    -------
    dict
        { "questions": [ {"id", "question", "options", "correct_index",
                           "explanation", "timestamp"} ] }
        Duplicate question stems are removed before returning.

    Raises
    ------
    ValueError
        Empty input, no valid questions produced, or invalid AI response.
    EnvironmentError
        GEMINI_API_KEY not set.
    """
    if not source_text or not source_text.strip():
        raise ValueError("source_text must be a non-empty string.")

    count = max(3, min(10, int(num_questions)))

    prompt = textwrap.dedent(f"""
        You are an expert educator creating a multiple-choice quiz.
        {_lang_instruction(language)}

        Return ONLY a single JSON object — no markdown fences, no commentary.
        Schema:
        {{
          "questions": [
            {{
              "id": "q-1",
              "question": "<a clear MCQ question stem>",
              "options": ["<option A>", "<option B>", "<option C>", "<option D>"],
              "correct_index": <integer 0 to 3>,
              "explanation": "<one or two sentences explaining why the answer is correct>",
              "timestamp": <integer seconds where the relevant content appears>
            }}
          ]
        }}

        Rules:
        - Generate exactly {count} questions, all grounded strictly in the source.
        - Every question must have exactly 4 distinct, non-empty options.
        - correct_index must be an integer from 0 to 3 and must point to the right answer.
        - Every question stem must be unique.
        - Do not invent facts not in the source.
        - timestamp must be a non-negative integer (seconds).

        SOURCE:
        {source_text.strip()}
    """).strip()

    parsed = _call_gemini_json(prompt, model_name, api_key)
    if not isinstance(parsed, dict) or not isinstance(parsed.get("questions"), list):
        raise ValueError("Quiz response missing 'questions' list.")

    questions: list[dict[str, Any]] = []
    for idx, raw in enumerate(parsed["questions"]):
        if not isinstance(raw, dict):
            continue
        q_text = str(raw.get("question", "")).strip()
        options = raw.get("options", [])
        if not q_text or not isinstance(options, list) or len(options) != 4:
            continue
        clean_opts = [str(o).strip() for o in options]
        if any(not o for o in clean_opts) or len(set(clean_opts)) != 4:
            continue  # skip if any option is empty or they are not all distinct
        correct_idx = raw.get("correct_index", 0)
        if not isinstance(correct_idx, int) or not (0 <= correct_idx <= 3):
            correct_idx = 0
        raw_ts = raw.get("timestamp", 0)
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
        explanation = str(raw.get("explanation", "")).strip() or "See the video at the referenced timestamp."
        questions.append({
            "id": str(raw.get("id") or f"q-{idx + 1}"),
            "question": q_text,
            "options": clean_opts,
            "correct_index": correct_idx,
            "explanation": explanation,
            "timestamp": ts,
        })

    questions = _dedup_by_key(questions, "question")
    if not questions:
        raise ValueError("Model returned no valid quiz questions.")
    return {"questions": questions}


# ---------------------------------------------------------------------------
# 4. Chapter-wise learning material
# ---------------------------------------------------------------------------

# Public contract:
# {
#   "chapter_title": str,
#   "start_time": int,
#   "summary": str,
#   "key_concepts": [str, ...],
#   "flashcards": [ {"id", "question", "answer", "chapter", "timestamp"} ]
# }

def generate_chapter_material(
    source_text: str,
    chapter_title: str,
    start_time: int = 0,
    language: str = "english",
    model_name: str = DEFAULT_GEMINI_MODEL,
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Generate a focused study pack for a single chapter.

    Parameters
    ----------
    source_text : str
        The transcript or notes text for this chapter (or the full transcript
        if chapter-level text is unavailable).
    chapter_title : str
        Display title of the chapter.
    start_time : int
        Chapter start position in seconds (used as the timestamp floor).
    language : str
        Output language: "english", "hindi", or "hinglish".
    model_name : str
        Gemini model identifier.

    Returns
    -------
    dict
        { "chapter_title", "start_time", "summary",
          "key_concepts": [str], "flashcards": [...] }

    Raises
    ------
    ValueError
        Empty input, missing summary in AI response, or invalid AI response.
    EnvironmentError
        GEMINI_API_KEY not set.
    """
    if not source_text or not source_text.strip():
        raise ValueError("source_text must be a non-empty string.")
    if not chapter_title or not chapter_title.strip():
        raise ValueError("chapter_title must be a non-empty string.")

    clamped_start = max(0, int(start_time))

    prompt = textwrap.dedent(f"""
        You are an expert study assistant. Focus on the chapter '{chapter_title.strip()}'
        which starts at {clamped_start} seconds in the video.
        {_lang_instruction(language)}

        Return ONLY a single JSON object — no markdown fences, no commentary.
        Schema:
        {{
          "chapter_title": "{chapter_title.strip()}",
          "start_time": {clamped_start},
          "summary": "<focused summary of this chapter only>",
          "key_concepts": ["<concept 1>", "<concept 2>", "<concept 3>"],
          "flashcards": [
            {{
              "id": "cfc-1",
              "question": "<question about this chapter>",
              "answer": "<answer drawn from this chapter>",
              "chapter": "{chapter_title.strip()}",
              "timestamp": <integer seconds, >= {clamped_start}>
            }}
          ]
        }}

        Rules:
        - summary must describe only this chapter's content.
        - key_concepts must list 3 to 5 distinct concepts from this chapter.
        - Generate 3 to 6 unique flashcard questions for this chapter.
        - All timestamps must be integers >= {clamped_start}.
        - Never invent content not present in the source.

        SOURCE:
        {source_text.strip()}
    """).strip()

    parsed = _call_gemini_json(prompt, model_name, api_key)
    if not isinstance(parsed, dict) or not str(parsed.get("summary", "")).strip():
        raise ValueError("Chapter material response missing 'summary'.")

    key_concepts = [
        str(c).strip()
        for c in parsed.get("key_concepts", [])
        if str(c).strip()
    ]

    flashcards: list[dict[str, Any]] = []
    for idx, rc in enumerate(parsed.get("flashcards", [])):
        if not isinstance(rc, dict):
            continue
        q = str(rc.get("question", "")).strip()
        a = str(rc.get("answer", "")).strip()
        if not q or not a:
            continue
        raw_ts = rc.get("timestamp", clamped_start)
        ts = max(clamped_start, int(raw_ts)) if isinstance(raw_ts, (int, float)) else clamped_start
        flashcards.append({
            "id": str(rc.get("id") or f"cfc-{idx + 1}"),
            "question": q,
            "answer": a,
            "chapter": chapter_title.strip(),
            "timestamp": ts,
        })

    flashcards = _dedup_by_key(flashcards, "question")

    return {
        "chapter_title": chapter_title.strip(),
        "start_time": clamped_start,
        "summary": str(parsed["summary"]).strip(),
        "key_concepts": key_concepts,
        "flashcards": flashcards,
    }
