"""FastAPI application entry point for VidNotes AI."""

from __future__ import annotations

import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .schemas import ProcessVideoRequest, ProcessVideoResponse
from .services.ai_notes import generate_notes
from .services.youtube_transcript import (
    InvalidYouTubeURLError,
    NoTranscriptFoundError,
    TranscriptSegment,
    TranscriptsDisabledError,
    VideoUnavailableError,
    YouTubeTranscriptError,
    get_transcript,
)

logger = logging.getLogger("vidnotes.api")
settings = get_settings()
logger.info("Configured Gemini model: %s", settings.gemini_model)

app = FastAPI(
    title="VidNotes AI Backend",
    version="0.2.0",
    description="YouTube transcript extraction and Gemini-powered study notes API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_LANGUAGE_MAP: dict[str, str] = {
    "english": "en",
    "hindi": "hi",
    "hinglish": "Hinglish (conversational Hindi in Roman script mixed with English terms)",
}

_STYLE_MAP: dict[str, str] = {
    "short": "concise",
    "detailed": "detailed",
    "exam": "academic",
    "step-by-step": "bullet",
}


def _format_timestamped_transcript(
    segments: list[TranscriptSegment],
    max_chars: int,
) -> str:
    lines: list[str] = []
    total_chars = 0
    for seg in segments:
        text = seg.text.replace("\n", " ").strip()
        if not text:
            continue
        mins = int(seg.start // 60)
        secs = int(seg.start % 60)
        line = f"[{mins:02d}:{secs:02d}] {text}"
        if total_chars + len(line) + 1 > max_chars:
            break
        lines.append(line)
        total_chars += len(line) + 1
    return "\n".join(lines)


@app.get("/health")
def health_check() -> dict[str, str]:
    current = get_settings()
    return {
        "status": "ok",
        "service": "vidnotes-ai-backend",
        "gemini_model": current.gemini_model,
    }


@app.post("/api/videos/process", response_model=ProcessVideoResponse)
def process_video(payload: ProcessVideoRequest) -> ProcessVideoResponse:
    try:
        transcript_result = get_transcript(payload.youtubeUrl)
    except InvalidYouTubeURLError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except VideoUnavailableError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (TranscriptsDisabledError, NoTranscriptFoundError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except YouTubeTranscriptError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    current_settings = get_settings()
    formatted_transcript = _format_timestamped_transcript(
        transcript_result.segments,
        max_chars=current_settings.max_transcript_chars,
    )
    if not formatted_transcript:
        raise HTTPException(
            status_code=422,
            detail="The video transcript is empty and cannot be summarized.",
        )

    mapped_language = _LANGUAGE_MAP.get(payload.language, "en")
    mapped_style = _STYLE_MAP.get(payload.noteStyle, "concise")

    try:
        ai_result = generate_notes(
            transcript=formatted_transcript,
            language=mapped_language,
            note_style=mapped_style,
            model_name=current_settings.gemini_model,
        )
    except EnvironmentError as exc:
        raise HTTPException(
            status_code=503,
            detail="AI service is not configured. Set GEMINI_API_KEY in backend/.env.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"AI returned an invalid response: {exc}",
        ) from exc
    except Exception as exc:
        message = str(exc)
        status_code = 429 if "429" in message or "quota" in message.lower() or "rate" in message.lower() else 502
        raise HTTPException(
            status_code=status_code,
            detail=f"Gemini AI processing failed: {message}",
        ) from exc

    return ProcessVideoResponse(
        video_id=transcript_result.video_id,
        video_title=transcript_result.title,
        language=payload.language,
        note_style=payload.noteStyle,
        summary=ai_result["summary"],
        chapters=ai_result["chapters"],
        key_points=ai_result["key_points"],
    )
