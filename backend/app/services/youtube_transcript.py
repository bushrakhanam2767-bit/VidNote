"""YouTube transcript extraction service for the VidNotes AI backend.

Provides a clean, importable interface for extracting captions/transcripts
from YouTube videos *without downloading any video files*.

Designed to be imported by a FastAPI backend, e.g.::

    from backend.app.services.youtube_transcript import get_transcript, InvalidYouTubeURLError

Dependencies
------------
    pip install youtube-transcript-api

Notes
-----
- Video IDs are extracted from URLs via regex (no network call).
- Transcripts are fetched through ``youtube-transcript-api``, which requests
  caption tracks from YouTube's timed-text endpoints. No video bytes are
  downloaded.
- Video titles are fetched via YouTube's lightweight oEmbed endpoint. If the
  title cannot be retrieved, it is reported as ``None`` (we never invent it).
- Transcript text is never synthesized or invented; if captions are disabled
  or unavailable, an appropriate exception is raised instead.
"""

from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import List, Optional

try:  # pragma: no cover - dependency may be absent in some environments
    from youtube_transcript_api import YouTubeTranscriptApi
except Exception:  # pragma: no cover
    YouTubeTranscriptApi = None  # type: ignore[assignment]

_TranscriptsDisabled = None
_NoTranscriptFound = None
_VideoUnavailable = None
for _mod_path in ("youtube_transcript_api._errors", "youtube_transcript_api"):
    try:
        _mod = __import__(_mod_path, fromlist=["*"])
    except Exception:
        continue
    if _TranscriptsDisabled is None:
        _TranscriptsDisabled = getattr(_mod, "TranscriptsDisabled", None)
    if _NoTranscriptFound is None:
        _NoTranscriptFound = getattr(_mod, "NoTranscriptFound", None)
    if _VideoUnavailable is None:
        _VideoUnavailable = getattr(_mod, "VideoUnavailable", None)



class YouTubeTranscriptError(Exception):
    """Base error for transcript extraction failures."""


class InvalidYouTubeURLError(YouTubeTranscriptError):
    """Raised when the supplied string is not a valid YouTube video URL."""


class VideoUnavailableError(YouTubeTranscriptError):
    """Raised when the YouTube video cannot be reached or does not exist."""


class TranscriptsDisabledError(YouTubeTranscriptError):
    """Raised when captions/transcripts are disabled for the video."""


class NoTranscriptFoundError(YouTubeTranscriptError):
    """Raised when no transcript is available for the video."""


_YOUTUBE_URL_RE = re.compile(
    r"""(?:https?://)?                       # optional scheme
        (?:
            (?:\w+\.)?youtube\.com           # www.youtube.com / youtube.com
            (?:
                /watch\?(?:[^#]*&)?v=([\w-]{11})  # watch?v=VIDEO_ID (exact v param)
                | /embed/([\w-]{11})         # /embed/VIDEO_ID
                | /v/([\w-]{11})             # /v/VIDEO_ID
                | /shorts/([\w-]{11})        # /shorts/VIDEO_ID
                | /live/([\w-]{11})          # /live/VIDEO_ID
            )
            | youtu\.be/([\w-]{11})          # youtu.be/VIDEO_ID
        )
    """,
    re.VERBOSE,
)


def extract_video_id(url: str) -> str:
    """Extract the 11-character YouTube video ID from a URL.

    Parameters
    ----------
    url:
        A YouTube video URL in any of the common formats.

    Returns
    -------
    str
        The extracted video ID.

    Raises
    ------
    InvalidYouTubeURLError
        If the URL is empty, not a string, or contains no recognizable video ID.
    """
    if not isinstance(url, str) or not url.strip():
        raise InvalidYouTubeURLError("YouTube URL must be a non-empty string.")

    match = _YOUTUBE_URL_RE.search(url.strip())
    if not match:
        raise InvalidYouTubeURLError(
            f"Could not extract a YouTube video ID from: {url!r}"
        )

    for group in match.groups():
        if group:
            return group

    raise InvalidYouTubeURLError(f"No video ID found in URL: {url!r}")


def _fetch_title(video_id: str) -> Optional[str]:
    """Fetch the video title via YouTube's oEmbed endpoint.

    This is a lightweight metadata request; no video file is downloaded.

    Returns ``None`` if the title cannot be determined (network failure,
    private video, etc.) rather than inventing a title.
    """
    oembed_url = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(
        f"https://www.youtube.com/watch?v={video_id}", safe=""
    )
    try:
        req = urllib.request.Request(
            oembed_url, headers={"User-Agent": "VidNotes-AI/1.0"}
        )
        with urllib.request.urlopen(req, timeout=10) as resp:  # noqa: S310
            if resp.status != 200:
                return None
            payload = json.loads(resp.read().decode("utf-8"))
            title = payload.get("title")
            return str(title) if title else None
    except Exception:
        return None


def _snippet_field(snippet, name: str, default):
    """Read a field from a transcript snippet, object- or dict-style."""
    value = getattr(snippet, name, None)
    if value is not None:
        return value
    if isinstance(snippet, dict):
        return snippet.get(name, default)
    return default


@dataclass(frozen=True)
class TranscriptSegment:
    """A single transcript segment with preserved timestamps."""

    start: float
    """Start time in seconds."""
    duration: float
    """Segment duration in seconds."""
    end: float
    """End time in seconds (start + duration)."""
    text: str
    """Transcript text for this segment."""


@dataclass(frozen=True)
class YouTubeTranscriptResult:
    """Result of a YouTube transcript extraction."""

    video_id: str
    title: Optional[str]
    segments: List[TranscriptSegment] = field(default_factory=list)
    language: Optional[str] = None
    language_code: Optional[str] = None


def _raise_classified(video_id: str, exc: Exception) -> None:
    """Re-raise a low-level exception as the appropriate domain error."""
    exc_type = type(exc)
    if _VideoUnavailable is not None and isinstance(exc, _VideoUnavailable):
        raise VideoUnavailableError(
            f"YouTube video {video_id} is unavailable."
        ) from exc
    if _TranscriptsDisabled is not None and isinstance(exc, _TranscriptsDisabled):
        raise TranscriptsDisabledError(
            f"Captions are disabled for video {video_id}."
        ) from exc
    if _NoTranscriptFound is not None and isinstance(exc, _NoTranscriptFound):
        raise NoTranscriptFoundError(
            f"No transcript found for video {video_id}."
        ) from exc
    raise YouTubeTranscriptError(
        f"Failed to process video {video_id}: {exc}"
    ) from exc


def get_transcript(url: str) -> YouTubeTranscriptResult:
    """Fetch transcript segments and metadata for a YouTube URL.

    Parameters
    ----------
    url:
        A YouTube video URL (any common format).

    Returns
    -------
    YouTubeTranscriptResult
        Video ID, title, and a list of transcript segments with original
        timestamps preserved.

    Raises
    ------
    InvalidYouTubeURLError
        If the URL is not a valid YouTube video URL.
    VideoUnavailableError
        If the video is unavailable.
    TranscriptsDisabledError
        If captions are disabled for the video.
    NoTranscriptFoundError
        If no transcript is available for the video.
    YouTubeTranscriptError
        For any other extraction failure (including a missing dependency).
    """
    video_id = extract_video_id(url)

    if YouTubeTranscriptApi is None:
        raise YouTubeTranscriptError(
            "youtube-transcript-api is not installed. "
            "Install it with: pip install youtube-transcript-api"
        )

    # List available caption tracks (supports both youtube-transcript-api v1.x and v0.6.x).
    try:
        if hasattr(YouTubeTranscriptApi, "list_transcripts"):
            transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)
        else:
            transcript_list = YouTubeTranscriptApi().list(video_id)
    except Exception as exc:
        _raise_classified(video_id, exc)

    # Prefer a manually created transcript, then an auto-generated one,
    # then fall back to the first available transcript in the list.
    try:
        available_tracks = list(transcript_list)
    except Exception as exc:
        _raise_classified(video_id, exc)

    transcript = (
        next((t for t in available_tracks if not getattr(t, "is_generated", True)), None)
        or next((t for t in available_tracks if getattr(t, "is_generated", False)), None)
        or (available_tracks[0] if available_tracks else None)
    )
    if transcript is None:
        raise NoTranscriptFoundError(f"No transcript available for video {video_id}.")

    # Fetch the actual caption snippets (timestamps preserved).
    try:
        fetched = transcript.fetch()
    except Exception as exc:
        _raise_classified(video_id, exc)

    segments = []
    for snippet in fetched:
        start = float(_snippet_field(snippet, "start", 0.0) or 0.0)
        duration = float(_snippet_field(snippet, "duration", 0.0) or 0.0)
        text = str(_snippet_field(snippet, "text", "") or "")
        segments.append(
            TranscriptSegment(
                start=start,
                duration=duration,
                end=start + duration,
                text=text,
            )
        )

    title = _fetch_title(video_id)

    return YouTubeTranscriptResult(
        video_id=video_id,
        title=title,
        segments=segments,
        language=getattr(transcript, "language", None),
        language_code=getattr(transcript, "language_code", None),
    )


__all__ = [
    "extract_video_id",
    "get_transcript",
    "YouTubeTranscriptResult",
    "TranscriptSegment",
    "YouTubeTranscriptError",
    "InvalidYouTubeURLError",
    "VideoUnavailableError",
    "TranscriptsDisabledError",
    "NoTranscriptFoundError",
]