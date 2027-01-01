"""
visual_insights.py
------------------
Privacy-conscious video frame understanding foundation for VidNotes AI.

- Never downloads video files.
- Never fabricates visual observations when frames are unavailable.
- Supports user-provided/permitted frame snapshots (base64 data URLs) and
  analyzes visible text, formulas, and diagrams using a vision-capable Gemini model.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import textwrap
import urllib.request
from typing import Any

import google.generativeai as genai

from .ai_notes import _extract_json, _resolve_api_key
from .youtube_transcript import extract_video_id

MAX_DECODED_FRAME_BYTES = 5 * 1024 * 1024  # 5 MB safety limit per frame

_DATA_URL_RE = re.compile(
    r"^data:(image/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$",
    re.IGNORECASE,
)


def _decode_frame(data_url: str) -> tuple[str, bytes]:
    match = _DATA_URL_RE.match(data_url.strip())
    if not match:
        raise ValueError("Frame must be a valid base64 image data URL (png, jpeg, or webp).")
    mime_type = match.group(1).lower()
    if mime_type == "image/jpg":
        mime_type = "image/jpeg"
    try:
        raw_bytes = base64.b64decode(match.group(2), validate=True)
    except Exception as exc:
        raise ValueError("Frame image data is not valid base64.") from exc
    if not raw_bytes:
        raise ValueError("Frame image data is empty.")
    if len(raw_bytes) > MAX_DECODED_FRAME_BYTES:
        raise ValueError("Frame image exceeds the 5 MB limit.")
    return mime_type, raw_bytes


_ALLOWED_CATEGORIES = {"diagram", "chart", "graph", "flowchart", "slide", "formula", "other"}
_USER_AGENT = "Mozilla/5.0 (VidNotes-AI/1.0)"


def _fetch_bytes(url: str, timeout: int = 10) -> bytes | None:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": _USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
            if getattr(resp, "status", 200) != 200:
                return None
            return resp.read()
    except Exception:
        return None


def _trim_letterbox_and_check_quality(img: Any) -> Any | None:
    """
    Trim solid black/dark letterbox borders and reject blank, dark, or
    extremely low-contrast frames. Returns cleaned PIL Image or None.
    """
    try:
        from PIL import Image, ImageChops, ImageStat
    except Exception:
        return img

    gray = img.convert("L")
    stat = ImageStat.Stat(gray)
    mean_lum = stat.mean[0]
    std_lum = stat.stddev[0]

    # Reject mostly black, mostly white/blank, or flat transition frames
    if mean_lum < 14 or mean_lum > 246 or std_lum < 12:
        return None

    # Trim dark letterbox borders cleanly (preserve diagram content)
    bg = Image.new(img.mode, img.size, (0, 0, 0))
    diff = ImageChops.difference(img, bg)
    # Threshold faint compression noise around black borders
    diff_gray = diff.convert("L").point(lambda p: 255 if p > 18 else 0)
    bbox = diff_gray.getbbox()
    if bbox:
        left, top, right, bottom = bbox
        # Only crop if it removes meaningful border padding (>2%)
        if (
            (right - left) >= img.width * 0.45
            and (bottom - top) >= img.height * 0.45
            and (left > img.width * 0.02 or top > img.height * 0.02 or img.width - right > img.width * 0.02 or img.height - bottom > img.height * 0.02)
        ):
            img = img.crop(bbox)
            gray = img.convert("L")
            stat = ImageStat.Stat(gray)
            if stat.mean[0] < 14 or stat.stddev[0] < 12:
                return None

    return img
def _parse_video_duration_seconds(html: str) -> int:
    match = re.search(r'"lengthSeconds"\s*:\s*"(\d+)"', html)
    return int(match.group(1)) if match else 0


def _extract_storyboard_frames(html: str, duration_s: int, max_frames: int) -> list[dict[str, Any]]:
    """
    Slice evenly spaced timestamped frames from YouTube's public storyboard
    spritesheet when Pillow is installed. Never downloads any video file.
    """
    try:
        from PIL import Image  # optional dependency
    except Exception:
        return []

    spec_match = re.search(r'"storyboardSpec"\s*:\s*"([^"]+)"', html)
    if not spec_match:
        spec_match = re.search(r'"playerStoryboardSpecRenderer"\s*:\s*\{"spec"\s*:\s*"([^"]+)"', html)
    if not spec_match:
        return []

    spec = spec_match.group(1).replace("\\u0026", "&").replace("\\/", "/")
    parts = spec.split("|")
    if len(parts) < 2:
        return []

    base_url = parts[0]
    # Pick the highest-resolution level available (last entry)
    level = parts[-1].split("#")
    if len(level) < 8:
        return []

    try:
        cols = int(level[3])
        rows = int(level[4])
        total_thumbs = int(level[2])
        interval_ms = int(level[5])
        name_tpl = level[6]
        sigh = level[7]
    except ValueError:
        return []

    if cols <= 0 or rows <= 0 or total_thumbs <= 0:
        return []

    per_sheet = cols * rows
    if interval_ms <= 0:
        interval_ms = int((duration_s * 1000) / max(1, total_thumbs)) if duration_s > 0 else 5000

    step = max(1, total_thumbs // max_frames)
    target_indices = [i for i in range(0, total_thumbs, step)][:max_frames]
    sheet_cache: dict[int, Any] = {}
    extracted: list[dict[str, Any]] = []

    for idx in target_indices:
        sheet_idx = idx // per_sheet
        cell_idx = idx % per_sheet
        if sheet_idx not in sheet_cache:
            sheet_url = (
                base_url.replace("$L", str(len(parts) - 2))
                .replace("$N", name_tpl.replace("$M", str(sheet_idx)))
            )
            if "sigh=" not in sheet_url:
                sep = "&" if "?" in sheet_url else "?"
                sheet_url = f"{sheet_url}{sep}sigh={sigh}"
            raw = _fetch_bytes(sheet_url, timeout=10)
            if not raw:
                sheet_cache[sheet_idx] = None
                continue
            try:
                sheet_cache[sheet_idx] = Image.open(io.BytesIO(raw)).convert("RGB")
            except Exception:
                sheet_cache[sheet_idx] = None
                continue

        img = sheet_cache[sheet_idx]
        if img is None:
            continue

        cell_w = img.width // cols
        cell_h = img.height // rows
        col = cell_idx % cols
        row = cell_idx // cols
        crop = img.crop((col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h))
        cleaned = _trim_letterbox_and_check_quality(crop)
        if cleaned is None:
            continue
        buf = io.BytesIO()
        cleaned.save(buf, format="JPEG", quality=90)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        ts = max(0, int((idx * interval_ms) / 1000))
        extracted.append({"timestamp": ts, "imageDataUrl": f"data:image/jpeg;base64,{b64}"})

    return extracted


def extract_youtube_preview_frames(youtube_url: str, max_frames: int = 8) -> list[dict[str, Any]]:
    """
    Extract real, publicly available representative frames with timestamps from
    a YouTube video using storyboard spritesheets (preferred) or public frame
    thumbnails (1.jpg, 2.jpg, 3.jpg, hqdefault.jpg). Never downloads video files.
    """
    video_id = extract_video_id(youtube_url)
    watch_raw = _fetch_bytes(f"https://www.youtube.com/watch?v={video_id}", timeout=10)
    html = watch_raw.decode("utf-8", errors="ignore") if watch_raw else ""
    duration_s = _parse_video_duration_seconds(html)

    if html:
        storyboard_frames = _extract_storyboard_frames(html, duration_s, max_frames=max_frames)
        if storyboard_frames:
            return storyboard_frames

    # Fallback: YouTube's public representative thumbnail frames at 25%, 50%, 75%
    candidates = [
        ("1.jpg", int(duration_s * 0.25) if duration_s > 0 else 0),
        ("2.jpg", int(duration_s * 0.50) if duration_s > 0 else 0),
        ("3.jpg", int(duration_s * 0.75) if duration_s > 0 else 0),
        ("hqdefault.jpg", 0),
    ]
    frames: list[dict[str, Any]] = []
    for filename, ts in candidates:
        raw = _fetch_bytes(f"https://i.ytimg.com/vi/{video_id}/{filename}", timeout=8)
        if not raw:
            continue
        try:
            from PIL import Image
            opened = Image.open(io.BytesIO(raw)).convert("RGB")
            cleaned = _trim_letterbox_and_check_quality(opened)
            if cleaned is None:
                continue
            buf = io.BytesIO()
            cleaned.save(buf, format="JPEG", quality=90)
            raw = buf.getvalue()
        except Exception:
            pass
        b64 = base64.b64encode(raw).decode("ascii")
        frames.append({"timestamp": max(0, ts), "imageDataUrl": f"data:image/jpeg;base64,{b64}"})
    return frames


def _deduplicate_frames(
    frames: list[dict[str, Any]],
    max_frames: int,
) -> tuple[list[dict[str, Any]], int]:
    """Validate, decode, and remove duplicate frames by SHA-256 hash."""
    unique: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()
    duplicates = 0

    for frame in frames:
        if len(unique) >= max_frames:
            break
        image_data = str(frame.get("imageDataUrl", "")).strip()
        raw_ts = frame.get("timestamp", 0)
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
        mime_type, img_bytes = _decode_frame(image_data)
        digest = hashlib.sha256(img_bytes).hexdigest()
        if digest in seen_hashes:
            duplicates += 1
            continue
        seen_hashes.add(digest)
        unique.append(
            {
                "timestamp": ts,
                "imageDataUrl": image_data,
                "mime_type": mime_type,
                "bytes": img_bytes,
            }
        )

    return unique, duplicates


def analyze_auto_frames(
    frames: list[dict[str, Any]],
    language: str = "english",
    model_name: str = "gemini-3.5-flash-lite",
    api_key: str | None = None,
    include_slides: bool = True,
    youtube_url: str | None = None,
) -> dict[str, Any]:
    """
    Analyze extracted video frames (either uploaded or automatically pulled from
    a YouTube video's public storyboard/thumbnails) to identify important diagrams,
    charts, graphs, flowcharts, formulas, and educational slides.
    """
    source_frames = list(frames or [])
    if not source_frames and youtube_url and youtube_url.strip():
        source_frames = extract_youtube_preview_frames(youtube_url.strip(), max_frames=8)

    if not source_frames:
        return {
            "available": False,
            "reason": (
                "Could not automatically extract frames from this YouTube video. "
                "Upload permitted frame snapshots manually instead."
            ),
            "total_frames_received": 0,
            "filtered_duplicates": 0,
            "insights": [],
        }

    unique_frames, duplicates = _deduplicate_frames(source_frames, max_frames=8)
    if not unique_frames:
        return {
            "available": False,
            "reason": "No valid unique frames remained after filtering.",
            "total_frames_received": len(source_frames),
            "filtered_duplicates": duplicates,
            "insights": [],
        }

    parts: list[Any] = []
    for idx, frame in enumerate(unique_frames):
        parts.append(f"Frame {idx} (timestamp: {frame['timestamp']}s):")
        parts.append({"mime_type": frame["mime_type"], "data": frame["bytes"]})

    focus = (
        "diagrams, charts, graphs, flowcharts, formulas, and key slides"
        if include_slides
        else "important diagrams, charts, graphs, flowcharts, and formulas"
    )

    prompt = textwrap.dedent(f"""
        You are a strict visual learning curator validating extracted video frames.
        Inspect EACH frame carefully and decide if it contains a COMPLETE, READABLE,
        meaningful {focus}.

        REJECT a frame (set "is_valid_visual": false or omit it) if it is ANY of:
        - Black, blank, fade-in/fade-out, or mostly solid background.
        - Talking head / presenter with no clear visual diagram or formula.
        - Partially visible, blurry, heavily cropped, or cut-off diagram/chart.
        - Plain text-only slide/bullets with no diagram, chart, graph, flowchart, or formula.
        - Redundant or nearly identical to a better frame already selected.

        Prioritize the most important core concepts shown clearly and completely.
        Never invent or fabricate diagrams, text, or formulas not visible in a frame.
        Output language: {language}.

        Return ONLY a single JSON object matching this exact schema:
        {{
          "insights": [
            {{
              "frame_index": <integer 0-based index matching Frame N>,
              "is_valid_visual": true,
              "quality_score": <integer 0 to 100>,
              "timestamp": <integer seconds matching that frame>,
              "category": "diagram" | "chart" | "graph" | "flowchart" | "slide" | "formula" | "other",
              "title": "<concise concept title>",
              "explanation": "<clear explanation of the diagram/formula and why it matters>",
              "visible_text": ["<exact visible labels or text>"],
              "formulas": ["<visible formula, if any>"],
              "diagram_description": "<concise structural description>"
            }}
          ]
        }}
    """).strip()

    genai.configure(api_key=_resolve_api_key(api_key))
    model = genai.GenerativeModel(model_name)
    response = model.generate_content(
        [prompt, *parts],
        generation_config=genai.types.GenerationConfig(
            temperature=0.1,
            max_output_tokens=3072,
            response_mime_type="application/json",
        ),
    )

    raw_text: str = response.text
    try:
        json_str = _extract_json(raw_text)
        try:
            parsed = json.loads(json_str)
        except json.JSONDecodeError:
            parsed = json.loads(json_str, strict=False)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(f"Vision model returned invalid JSON: {exc}") from exc

    raw_items = parsed.get("insights", []) if isinstance(parsed, dict) else []
    ranked_insights: list[tuple[int, dict[str, Any]]] = []
    for pos, item in enumerate(raw_items):
        if not isinstance(item, dict):
            continue
        if item.get("is_valid_visual") is False:
            continue
        raw_score = item.get("quality_score", 70)
        quality_score = int(raw_score) if isinstance(raw_score, (int, float)) else 70
        if quality_score < 60:
            continue

        raw_idx = item.get("frame_index", pos)
        frame_idx = (
            int(raw_idx)
            if isinstance(raw_idx, (int, float)) and 0 <= int(raw_idx) < len(unique_frames)
            else min(pos, len(unique_frames) - 1)
        )
        matched = unique_frames[frame_idx]
        raw_ts = item.get("timestamp", matched["timestamp"])
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else matched["timestamp"]
        raw_cat = str(item.get("category", "other")).strip().lower()
        category = raw_cat if raw_cat in _ALLOWED_CATEGORIES else "other"
        title = str(item.get("title", "")).strip() or f"{category.capitalize()} at {ts}s"
        explanation = str(item.get("explanation", "")).strip()
        diagram_desc = str(item.get("diagram_description", "")).strip()
        visible_text = [str(t).strip() for t in item.get("visible_text", []) if str(t).strip()]
        formulas = [str(f).strip() for f in item.get("formulas", []) if str(f).strip()]
        # Reject text-only frames with no diagram/chart/formula structure
        if category == "slide" and not (diagram_desc or formulas):
            continue
        if not (explanation or diagram_desc or visible_text or formulas):
            continue

        ranked_insights.append(
            (
                quality_score,
                {
                    "timestamp": ts,
                    "category": category,
                    "title": title,
                    "explanation": explanation or diagram_desc,
                    "image_data_url": matched["imageDataUrl"],
                    "visible_text": visible_text,
                    "formulas": formulas,
                    "diagram_description": diagram_desc,
                },
            )
        )

    ranked_insights.sort(key=lambda pair: pair[0], reverse=True)
    insights = [item for _, item in ranked_insights]

    if not insights:
        return {
            "available": False,
            "reason": (
                "No important diagrams, charts, graphs, or flowcharts were detected "
                "in the provided frame(s)."
            ),
            "total_frames_received": len(source_frames),
            "filtered_duplicates": duplicates,
            "insights": [],
        }

    return {
        "available": True,
        "reason": None,
        "total_frames_received": len(source_frames),
        "filtered_duplicates": duplicates,
        "insights": insights,
    }


def analyze_permitted_frames(
    frames: list[dict[str, Any]],
    language: str = "english",
    model_name: str = "gemini-3.5-flash-lite",
    api_key: str | None = None,
) -> dict[str, Any]:
    """
    Analyze up to 4 user-permitted video frame snapshots for visible text,
    formulas, and diagrams.

    Returns an honest unavailable response if no frames are provided.
    """
    if not frames:
        return {
            "available": False,
            "reason": (
                "No permitted video frames were provided. Capture or upload a video "
                "frame snapshot to extract visible slides, formulas, or diagrams."
            ),
            "observations": [],
        }

    limited_frames = frames[:4]
    parts: list[Any] = []
    timestamps: list[int] = []

    for idx, frame in enumerate(limited_frames):
        image_data = str(frame.get("imageDataUrl", "")).strip()
        raw_ts = frame.get("timestamp", 0)
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else 0
        mime_type, img_bytes = _decode_frame(image_data)
        timestamps.append(ts)
        parts.append(f"Frame {idx + 1} (timestamp: {ts}s):")
        parts.append({"mime_type": mime_type, "data": img_bytes})

    prompt = textwrap.dedent(f"""
        You are a visual study assistant inspecting permitted video frames.
        Extract ONLY what is genuinely visible in each frame. Never invent or guess
        content that is not clearly shown.
        Output language: {language}.

        Return ONLY a single JSON object matching this exact schema:
        {{
          "observations": [
            {{
              "timestamp": <integer seconds matching the frame>,
              "visible_text": ["<exact visible heading or bullet text>"],
              "formulas": ["<visible formula or equation, if any>"],
              "diagram_description": "<brief description of any visible chart/diagram, or empty string>"
            }}
          ]
        }}
    """).strip()

    genai.configure(api_key=_resolve_api_key(api_key))
    model = genai.GenerativeModel(model_name)
    response = model.generate_content(
        [prompt, *parts],
        generation_config=genai.types.GenerationConfig(
            temperature=0.1,
            max_output_tokens=2048,
        ),
    )

    raw_text: str = response.text
    try:
        parsed = json.loads(_extract_json(raw_text))
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(f"Vision model returned invalid JSON: {exc}") from exc

    raw_obs = parsed.get("observations", []) if isinstance(parsed, dict) else []
    observations: list[dict[str, Any]] = []
    for idx, obs in enumerate(raw_obs):
        if not isinstance(obs, dict):
            continue
        fallback_ts = timestamps[idx] if idx < len(timestamps) else 0
        raw_ts = obs.get("timestamp", fallback_ts)
        ts = max(0, int(raw_ts)) if isinstance(raw_ts, (int, float)) else fallback_ts
        observations.append(
            {
                "timestamp": ts,
                "visible_text": [
                    str(t).strip() for t in obs.get("visible_text", []) if str(t).strip()
                ],
                "formulas": [
                    str(f).strip() for f in obs.get("formulas", []) if str(f).strip()
                ],
                "diagram_description": str(obs.get("diagram_description", "")).strip(),
            }
        )

    if not observations:
        return {
            "available": False,
            "reason": (
                "No clear slides, diagrams, or formulas were detected in the provided frame(s)."
            ),
            "observations": [],
        }

    return {
        "available": True,
        "reason": None,
        "observations": observations,
    }
