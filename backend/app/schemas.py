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


# ── Phase 3 Learning Schemas ─────────────────────────────────────────────────

class LearningSourceRequest(BaseModel):
    youtubeUrl: Optional[str] = None
    sourceText: Optional[str] = None
    language: NoteLanguage = Field(default="english")


class MindMapNodeResponse(BaseModel):
    id: str
    label: str
    timestamp: int = Field(default=0, ge=0)
    summary: Optional[str] = None
    children: list["MindMapNodeResponse"] = Field(default_factory=list)


MindMapNodeResponse.model_rebuild()


class MindMapResponse(BaseModel):
    root: MindMapNodeResponse


class FlashcardsRequest(LearningSourceRequest):
    chapterTitle: Optional[str] = None


class FlashcardItem(BaseModel):
    id: str
    question: str
    answer: str
    chapter: str
    timestamp: int = Field(default=0, ge=0)


class FlashcardsResponse(BaseModel):
    flashcards: list[FlashcardItem]


class QuizRequest(LearningSourceRequest):
    numQuestions: int = Field(default=5, ge=3, le=10)


class QuizQuestionItem(BaseModel):
    id: str
    question: str
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    explanation: str
    timestamp: int = Field(default=0, ge=0)


class QuizResponse(BaseModel):
    questions: list[QuizQuestionItem]


class ChapterMaterialRequest(LearningSourceRequest):
    chapterTitle: str = Field(..., min_length=1)
    startTime: int = Field(default=0, ge=0)


class ChapterMaterialResponse(BaseModel):
    chapter_title: str
    start_time: int = Field(default=0, ge=0)
    summary: str
    key_concepts: list[str]
    flashcards: list[FlashcardItem]


class VisualFrameInput(BaseModel):
    timestamp: int = Field(default=0, ge=0)
    imageDataUrl: str = Field(..., min_length=1)


class VisualInsightsRequest(BaseModel):
    language: NoteLanguage = Field(default="english")
    frames: list[VisualFrameInput] = Field(default_factory=list, max_length=4)


class VisualObservationItem(BaseModel):
    timestamp: int = Field(default=0, ge=0)
    visible_text: list[str] = Field(default_factory=list)
    formulas: list[str] = Field(default_factory=list)
    diagram_description: str = ""


class VisualInsightsResponse(BaseModel):
    available: bool
    reason: Optional[str] = None
    observations: list[VisualObservationItem] = Field(default_factory=list)


class AutoVisualInsightsRequest(BaseModel):
    youtubeUrl: Optional[str] = None
    language: NoteLanguage = Field(default="english")
    includeSlides: bool = True
    frames: list[VisualFrameInput] = Field(default_factory=list, max_length=8)


class AutoVisualInsightItem(BaseModel):
    timestamp: int = Field(default=0, ge=0)
    category: Literal["diagram", "chart", "graph", "flowchart", "slide", "formula", "other"] = "other"
    title: str
    explanation: str
    image_data_url: str
    visible_text: list[str] = Field(default_factory=list)
    formulas: list[str] = Field(default_factory=list)
    diagram_description: str = ""


class AutoVisualInsightsResponse(BaseModel):
    available: bool
    reason: Optional[str] = None
    total_frames_received: int = Field(default=0, ge=0)
    filtered_duplicates: int = Field(default=0, ge=0)
    insights: list[AutoVisualInsightItem] = Field(default_factory=list)


# ── Phase 4 Video Chat Schemas ───────────────────────────────────────────────

class ChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1)


class VideoChatRequest(BaseModel):
    youtubeUrl: str = Field(..., min_length=1, description="YouTube video URL")
    question: str = Field(..., min_length=1, max_length=2000, description="User question")
    language: NoteLanguage = Field(default="english")
    history: list[ChatHistoryItem] = Field(
        default_factory=list,
        max_length=20,
        description="Prior conversation turns for follow-up context",
    )


class ChatTimestampRef(BaseModel):
    seconds: int = Field(..., ge=0, description="Timestamp in seconds")
    label: str = Field(..., min_length=1, description="Brief label for what happens at this moment")


class VideoChatResponse(BaseModel):
    video_id: str
    answer: str
    timestamps: list[ChatTimestampRef] = Field(default_factory=list)
    confidence: Literal["high", "medium", "low"] = "medium"
    out_of_scope: bool = False


# ── Phase 4 BYOK Schemas ─────────────────────────────────────────────────────

class BYOKValidateRequest(BaseModel):
    api_key: str = Field(..., min_length=1, description="API key to validate")
    provider: Literal["gemini"] = Field(default="gemini")


class BYOKValidateResponse(BaseModel):
    valid: bool
    provider: str
    model: str
    error: Optional[str] = None


# ── Phase 4 Playlist-to-Course Schemas ────────────────────────────────────────

class PlaylistProcessRequest(BaseModel):
    playlistUrl: str = Field(..., min_length=1, description="YouTube playlist URL")
    language: NoteLanguage = Field(default="english")


class PlaylistVideoStatusItem(BaseModel):
    video_id: str
    title: Optional[str] = None
    status: Literal["pending", "processing", "done", "failed"] = "pending"
    error: Optional[str] = None


class PlaylistChapterItem(BaseModel):
    id: str
    title: str
    start_time: int = Field(default=0, ge=0)
    summary: str = ""


class PlaylistCourseNoteItem(BaseModel):
    video_id: str
    title: str
    summary: str
    chapters: list[PlaylistChapterItem] = Field(default_factory=list)
    key_points: list[KeyPointResponse] = Field(default_factory=list)


class PlaylistProcessResponse(BaseModel):
    playlist_id: Optional[str] = None
    videos: list[PlaylistVideoStatusItem] = Field(default_factory=list)
    course_notes: list[PlaylistCourseNoteItem] = Field(default_factory=list)


# ── Phase 5: Library-wide AI Chat Schemas ────────────────────────────────────

class LibraryChapterInput(BaseModel):
    title: str
    start_time: int = Field(default=0, ge=0)


class LibraryNoteInput(BaseModel):
    time: int = Field(default=0, ge=0)
    chapter: str = ""
    text: str


class LibraryVideoInput(BaseModel):
    video_id: str = Field(..., min_length=1)
    title: str = ""
    summary: str = ""
    chapters: list[LibraryChapterInput] = Field(default_factory=list)
    notes: list[LibraryNoteInput] = Field(default_factory=list)


class LibraryChatRequest(BaseModel):
    question: str = Field(..., min_length=1)
    language: NoteLanguage = Field(default="english")
    videos: list[LibraryVideoInput] = Field(default_factory=list, max_length=50)
    history: list[ChatHistoryItem] = Field(default_factory=list)


class LibraryChatCitation(BaseModel):
    video_id: str
    video_title: str
    chapter: str = "General"
    timestamp: int = Field(default=0, ge=0)
    excerpt: str = ""


class LibraryChatResponse(BaseModel):
    answer: str
    citations: list[LibraryChatCitation] = Field(default_factory=list)
    found_in_library: bool = True
    confidence: Literal["high", "medium", "low"] = "medium"
    out_of_scope: bool = False


# ── Phase 5: Claim Checking Schemas ──────────────────────────────────────────

class ClaimEvidenceItem(BaseModel):
    title: str
    url: str
    domain: str
    excerpt: Optional[str] = None
    publishedAt: Optional[str] = None


class ClaimCheckRequest(BaseModel):
    claimText: str = Field(..., min_length=1)
    videoId: Optional[str] = None
    noteId: Optional[str] = None
    language: str = "english"


class ClaimCheckResponse(BaseModel):
    claimId: str
    claimText: str
    status: Literal["Supported", "Contradicted", "Unverified", "Needs Context"]
    explanation: str
    evidence: list[ClaimEvidenceItem] = Field(default_factory=list)
    confidence: Literal["high", "medium", "low"] = "low"
