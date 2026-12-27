"""Pydantic request and response schemas for VidNotes AI API."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

NoteLanguage = Literal["english", "hinglish", "hindi"]
NoteStyle = Literal["short", "detailed", "exam", "step-by-step"]


class ProcessVideoRequest(BaseModel):
    youtubeUrl: str = Field(..., min_length=1, description="YouTube video URL")
    language: NoteLanguage = Field(default="english")
    noteStyle: NoteStyle = Field(default="detailed")


class ChapterResponse(BaseModel):
    title: str
    start_time: int = Field(..., ge=0)
    summary: str


class KeyPointResponse(BaseModel):
    text: str
    timestamp: int = Field(..., ge=0)


class ProcessVideoResponse(BaseModel):
    video_id: str
    video_title: Optional[str] = None
    language: NoteLanguage
    note_style: NoteStyle
    summary: str
    chapters: list[ChapterResponse]
    key_points: list[KeyPointResponse]
