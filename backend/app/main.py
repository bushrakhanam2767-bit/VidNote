"""FastAPI application entry point for VidNotes AI."""

from __future__ import annotations

import logging

from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError

from .config import get_settings
from .schemas import (
    AutoVisualInsightsRequest,
    AutoVisualInsightsResponse,
    BYOKValidateRequest,
    BYOKValidateResponse,
    ChapterMaterialRequest,
    ChapterMaterialResponse,
    ClaimCheckRequest,
    ClaimCheckResponse,
    FlashcardsRequest,
    FlashcardsResponse,
    LearningSourceRequest,
    LibraryChatRequest,
    LibraryChatResponse,
    MindMapResponse,
    ProcessVideoRequest,
    ProcessVideoResponse,
    QuizRequest,
    QuizResponse,
    VideoChatRequest,
    VideoChatResponse,
    VisualInsightsRequest,
    VisualInsightsResponse,
    PlaylistProcessRequest,
    PlaylistProcessResponse,
    PlaylistVideoStatusItem,
    PlaylistChapterItem,
    PlaylistCourseNoteItem,
)
from .services.ai_notes import generate_notes
from .services.learning_engine import (
    generate_chapter_material,
    generate_flashcards,
    generate_mindmap,
    generate_quiz,
)
from .services.claim_checker import check_claim_with_gemini
from .services.library_chat import answer_library_question
from .services.video_chat import answer_video_question
from .services.visual_insights import analyze_auto_frames, analyze_permitted_frames
from .services.youtube_transcript import (
    InvalidYouTubeURLError,
    NoTranscriptFoundError,
    TranscriptSegment,
    TranscriptsDisabledError,
    VideoUnavailableError,
    YouTubeTranscriptError,
    _fetch_title,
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
    allow_headers=["*", "X-API-Key"],
)


def _extract_byok_key(x_api_key: str | None) -> str | None:
    """Return a non-empty caller-supplied API key, or None."""
    if x_api_key and x_api_key.strip():
        return x_api_key.strip()
    return None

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
def process_video(
    payload: ProcessVideoRequest,
    x_api_key: str | None = Header(default=None),
) -> ProcessVideoResponse:
    byok = _extract_byok_key(x_api_key)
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
            api_key=byok,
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


def _resolve_learning_source(payload: LearningSourceRequest, max_chars: int) -> str:
    if payload.sourceText and payload.sourceText.strip():
        return payload.sourceText.strip()[:max_chars]

    if payload.youtubeUrl and payload.youtubeUrl.strip():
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

        formatted = _format_timestamped_transcript(
            transcript_result.segments,
            max_chars=max_chars,
        )
        if not formatted:
            raise HTTPException(status_code=422, detail="The video transcript is empty.")
        return formatted

    raise HTTPException(
        status_code=400,
        detail="Provide either sourceText or a valid youtubeUrl.",
    )


def _handle_gemini_error(exc: Exception) -> HTTPException:
    if isinstance(exc, EnvironmentError):
        return HTTPException(
            status_code=503,
            detail="AI service is not configured. Set GEMINI_API_KEY in backend/.env.",
        )
    if isinstance(exc, ValueError):
        return HTTPException(
            status_code=502,
            detail=f"AI returned an invalid response: {exc}",
        )
    message = str(exc)
    status_code = (
        429
        if "429" in message or "quota" in message.lower() or "rate" in message.lower()
        else 502
    )
    return HTTPException(
        status_code=status_code,
        detail=f"Gemini AI processing failed: {message}",
    )


def _validate_ai_response(model_cls: type[BaseModel], result: object, label: str):
    if not isinstance(result, dict):
        logger.warning("Malformed %s AI response: expected dict, got %s", label, type(result).__name__)
        raise HTTPException(
            status_code=500,
            detail=f"AI returned a malformed {label} response.",
        )
    try:
        return model_cls(**result)
    except (ValidationError, TypeError) as exc:
        logger.warning("Malformed %s AI response: %s", label, exc)
        raise HTTPException(
            status_code=500,
            detail=f"AI returned a malformed {label} response.",
        ) from exc


@app.post("/api/learning/mindmap", response_model=MindMapResponse)
def create_mindmap(
    payload: LearningSourceRequest,
    x_api_key: str | None = Header(default=None),
) -> MindMapResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    source = _resolve_learning_source(payload, current.max_transcript_chars)
    try:
        result = generate_mindmap(
            source_text=source,
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(MindMapResponse, result, "mind map")


@app.post("/api/learning/flashcards", response_model=FlashcardsResponse)
def create_flashcards(
    payload: FlashcardsRequest,
    x_api_key: str | None = Header(default=None),
) -> FlashcardsResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    source = _resolve_learning_source(payload, current.max_transcript_chars)
    try:
        result = generate_flashcards(
            source_text=source,
            language=payload.language,
            chapter_title=payload.chapterTitle,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(FlashcardsResponse, result, "flashcards")


@app.post("/api/learning/quiz", response_model=QuizResponse)
def create_quiz(
    payload: QuizRequest,
    x_api_key: str | None = Header(default=None),
) -> QuizResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    source = _resolve_learning_source(payload, current.max_transcript_chars)
    try:
        result = generate_quiz(
            source_text=source,
            language=payload.language,
            num_questions=payload.numQuestions,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(QuizResponse, result, "quiz")


@app.post("/api/learning/chapter-material", response_model=ChapterMaterialResponse)
def create_chapter_material(
    payload: ChapterMaterialRequest,
    x_api_key: str | None = Header(default=None),
) -> ChapterMaterialResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    source = _resolve_learning_source(payload, current.max_transcript_chars)
    try:
        result = generate_chapter_material(
            source_text=source,
            chapter_title=payload.chapterTitle,
            start_time=payload.startTime,
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(ChapterMaterialResponse, result, "chapter material")


@app.post("/api/learning/visual-insights", response_model=VisualInsightsResponse)
def create_visual_insights(
    payload: VisualInsightsRequest,
    x_api_key: str | None = Header(default=None),
) -> VisualInsightsResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    try:
        result = analyze_permitted_frames(
            frames=[frame.model_dump() for frame in payload.frames],
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(VisualInsightsResponse, result, "visual insights")


@app.post("/api/learning/visual-insights/auto", response_model=AutoVisualInsightsResponse)
def create_auto_visual_insights(
    payload: AutoVisualInsightsRequest,
    x_api_key: str | None = Header(default=None),
) -> AutoVisualInsightsResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    try:
        result = analyze_auto_frames(
            frames=[frame.model_dump() for frame in payload.frames],
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
            include_slides=payload.includeSlides,
            youtube_url=payload.youtubeUrl,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(AutoVisualInsightsResponse, result, "auto visual insights")


# ── Phase 4: Chat with any Video ─────────────────────────────────────────────

@app.post("/api/videos/chat", response_model=VideoChatResponse)
def chat_with_video(
    payload: VideoChatRequest,
    x_api_key: str | None = Header(default=None),
) -> VideoChatResponse:
    """Answer a question about a YouTube video using its transcript (stateless)."""
    byok = _extract_byok_key(x_api_key)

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
            detail="The video transcript is empty; cannot answer questions about it.",
        )

    history = [
        {"role": item.role, "content": item.content}
        for item in payload.history
    ]

    try:
        chat_result = answer_video_question(
            transcript=formatted_transcript,
            question=payload.question,
            history=history,
            language=payload.language,
            model_name=current_settings.gemini_model,
            api_key=byok,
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
        status_code = (
            429
            if "429" in message or "quota" in message.lower() or "rate" in message.lower()
            else 502
        )
        raise HTTPException(
            status_code=status_code,
            detail=f"Gemini AI processing failed: {message}",
        ) from exc

    return VideoChatResponse(
        video_id=transcript_result.video_id,
        answer=chat_result["answer"],
        timestamps=chat_result["timestamps"],
        confidence=chat_result["confidence"],
        out_of_scope=chat_result["out_of_scope"],
    )


# ── Phase 4 BYOK: validate an API key ────────────────────────────────────────

@app.post("/api/byok/validate", response_model=BYOKValidateResponse)
def validate_byok_key(payload: BYOKValidateRequest) -> BYOKValidateResponse:
    """
    Test-call a user-supplied Gemini API key with a minimal prompt.
    Returns valid=True and the model name on success.
    The key is NEVER logged or stored server-side.
    """
    import google.generativeai as genai  # local import avoids contaminating module-level state

    key = payload.api_key.strip()
    if not key:
        return BYOKValidateResponse(valid=False, provider="gemini", model="", error="API key is empty.")

    current = get_settings()
    model_name = current.gemini_model

    try:
        genai.configure(api_key=key)
        model = genai.GenerativeModel(model_name)
        response = model.generate_content(
            "Reply with the single word: OK",
            generation_config=genai.types.GenerationConfig(
                temperature=0.0,
                max_output_tokens=5,
            ),
        )
        # Confirm we got a text response (not empty / blocked)
        _ = response.text
    except Exception as exc:
        msg = str(exc)
        # Classify common auth errors without exposing the key
        if "API_KEY_INVALID" in msg or "api key not valid" in msg.lower() or "invalid" in msg.lower() and "key" in msg.lower():
            return BYOKValidateResponse(valid=False, provider="gemini", model=model_name, error="API key is invalid.")
        if "403" in msg or "permission" in msg.lower():
            return BYOKValidateResponse(valid=False, provider="gemini", model=model_name, error="API key does not have permission.")
        if "429" in msg or "quota" in msg.lower() or "rate" in msg.lower():
            # Key is likely valid but quota exhausted — treat as valid
            return BYOKValidateResponse(valid=True, provider="gemini", model=model_name, error="Key accepted but quota is currently exhausted.")
        return BYOKValidateResponse(valid=False, provider="gemini", model=model_name, error=f"Validation failed: {msg[:200]}")

    return BYOKValidateResponse(valid=True, provider="gemini", model=model_name)


# ── Phase 4: Playlist-to-Course ────────────────────────────────────────────────
import re as _re
import urllib.request as _urllib_request


def _validate_playlist_url(playlist_url: str) -> bool:
    """Validate that the URL looks like a YouTube playlist URL."""
    if not playlist_url or not playlist_url.strip():
        return False
    url = playlist_url.strip()
    return "youtube.com/playlist" in url or "list=" in url


def _extract_playlist_video_ids(playlist_url: str) -> list[str]:
    """Best-effort extraction of video IDs from a YouTube playlist page."""
    if not _validate_playlist_url(playlist_url):
        return []
    try:
        req = _urllib_request.Request(
            playlist_url, headers={"User-Agent": "Mozilla/5.0 (VidNotes-AI/1.0)"}
        )
        with _urllib_request.urlopen(req, timeout=20) as resp:  # noqa: S310
            html = resp.read().decode("utf-8", errors="ignore")
    except Exception:
        return []
    ids: list[str] = []
    seen: set[str] = set()
    # Primary: embedded JSON "videoId":"..."
    for m in _re.finditer(r'"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"', html):
        vid = m.group(1)
        if vid not in seen:
            seen.add(vid)
            ids.append(vid)
    # Secondary: playlistVideoRenderer videoId
    if not ids:
        for m in _re.finditer(r'"playlistVideoRenderer".*?"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"', html, _re.DOTALL):
            vid = m.group(1)
            if vid not in seen:
                seen.add(vid)
                ids.append(vid)
    # Fallback: watch?v= links
    if not ids:
        for m in _re.finditer(r"watch\?v=([A-Za-z0-9_-]{11})", html):
            vid = m.group(1)
            if vid not in seen:
                seen.add(vid)
                ids.append(vid)
    return ids[:50]


@app.post("/api/playlists/process", response_model=PlaylistProcessResponse)
def process_playlist(
    payload: PlaylistProcessRequest,
    x_api_key: str | None = Header(default=None),
) -> PlaylistProcessResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    video_ids = _extract_playlist_video_ids(payload.playlistUrl)
    if not video_ids:
        raise HTTPException(status_code=400, detail="Could not extract videos from playlist URL.")

    videos: list[PlaylistVideoStatusItem] = []
    course_notes: list[PlaylistCourseNoteItem] = []

    for vid in video_ids:
        url = f"https://www.youtube.com/watch?v={vid}"
        status_item = PlaylistVideoStatusItem(video_id=vid, title=None, status="processing")
        videos.append(status_item)
        try:
            transcript_result = get_transcript(url)
            formatted = _format_timestamped_transcript(
                transcript_result.segments,
                max_chars=current.max_transcript_chars,
            )
            if not formatted:
                raise ValueError("Empty transcript.")
            ai_result = generate_notes(
                transcript=formatted,
                language=_LANGUAGE_MAP.get(payload.language, "en"),
                note_style="detailed",
                model_name=current.gemini_model,
                api_key=byok,
            )
            title = transcript_result.title or f"Video {vid}"
            status_item.title = title
            status_item.status = "done"
            chapters = [
                PlaylistChapterItem(
                    id=f"ch-{i+1}",
                    title=ch.get("title", f"Chapter {i+1}"),
                    start_time=max(0, int(ch.get("start_time", 0))),
                    summary=str(ch.get("summary", "")).strip(),
                )
                for i, ch in enumerate(ai_result.get("chapters", []))
            ]
            key_points = [
                {
                    "text": str(kp.get("text", "")).strip(),
                    "timestamp": max(0, int(kp.get("timestamp", 0))),
                }
                for kp in ai_result.get("key_points", [])
                if str(kp.get("text", "")).strip()
            ]
            course_notes.append(
                PlaylistCourseNoteItem(
                    video_id=vid,
                    title=title,
                    summary=ai_result.get("summary", ""),
                    chapters=chapters,
                    key_points=key_points,
                )
            )
        except InvalidYouTubeURLError as exc:
            status_item.status = "failed"
            status_item.title = f"Invalid video ({vid})"
            status_item.error = f"Invalid URL: {exc}"
        except VideoUnavailableError:
            status_item.status = "failed"
            status_item.title = _fetch_title(vid) or f"Unavailable or private video ({vid})"
            status_item.error = "Video is unavailable or private."
        except TranscriptsDisabledError:
            status_item.status = "failed"
            status_item.title = _fetch_title(vid) or f"Video ({vid})"
            status_item.error = "Captions/transcripts are disabled for this video."
        except NoTranscriptFoundError:
            status_item.status = "failed"
            status_item.title = _fetch_title(vid) or f"Video ({vid})"
            status_item.error = "No transcript found for this video."
        except YouTubeTranscriptError as exc:
            status_item.status = "failed"
            status_item.title = _fetch_title(vid) or f"Video ({vid})"
            status_item.error = f"Transcript error: {exc}"
        except Exception as exc:
            status_item.status = "failed"
            status_item.title = _fetch_title(vid) or f"Video ({vid})"
            status_item.error = str(exc)

    return PlaylistProcessResponse(
        playlist_id=None,
        videos=videos,
        course_notes=course_notes,
    )


# ── Phase 5: Library-wide AI Chat ────────────────────────────────────────────

@app.post("/api/library/chat", response_model=LibraryChatResponse)
def chat_with_library(
    payload: LibraryChatRequest,
    x_api_key: str | None = Header(default=None),
) -> LibraryChatResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    try:
        result = answer_library_question(
            videos=[v.model_dump() for v in payload.videos],
            question=payload.question,
            history=[h.model_dump() for h in payload.history],
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(LibraryChatResponse, result, "library chat")


# ── Phase 5: Claim Checking ──────────────────────────────────────────────────

@app.post("/api/claims/check", response_model=ClaimCheckResponse)
def check_claim(
    payload: ClaimCheckRequest,
    x_api_key: str | None = Header(default=None),
) -> ClaimCheckResponse:
    byok = _extract_byok_key(x_api_key)
    current = get_settings()
    try:
        result = check_claim_with_gemini(
            claim_text=payload.claimText,
            video_id=payload.videoId,
            note_id=payload.noteId,
            language=payload.language,
            model_name=current.gemini_model,
            api_key=byok,
        )
    except Exception as exc:
        raise _handle_gemini_error(exc) from exc
    return _validate_ai_response(ClaimCheckResponse, result, "claim check")
