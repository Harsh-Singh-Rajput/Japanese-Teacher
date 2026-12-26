from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field

JlptLevel = Literal["N5", "N4", "N3", "N2", "N1"]
CulturalTrack = Literal["daily-life", "social-casual", "workplace-keigo", "business-fluency"]
RegisterKey = Literal["casual", "polite", "keigo"]
MasteryStatus = Literal["learning", "practiced", "mastered"]
NotebookCategory = Literal["vocabulary", "nuance", "grammar", "object", "jlpt"]
SpeechPace = Literal["slow", "natural", "native"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    displayName: str = Field(min_length=1, max_length=60)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class ProfilePatchRequest(BaseModel):
    displayName: Optional[str] = Field(default=None, min_length=1, max_length=60)
    jlptLevel: Optional[JlptLevel] = None
    track: Optional[CulturalTrack] = None
    politenessDefault: Optional[RegisterKey] = None
    showFurigana: Optional[bool] = None
    showRomaji: Optional[bool] = None
    onboardingComplete: Optional[bool] = None


class GenerateLessonRequest(BaseModel):
    topic: str = Field(min_length=3, max_length=160)
    jlptLevel: JlptLevel = "N5"
    track: CulturalTrack = "daily-life"
    politeness: RegisterKey = "polite"


class JlptSearchRequest(BaseModel):
    question: str = Field(min_length=4, max_length=300)
    jlptLevel: Literal["all", "N5", "N4", "N3", "N2", "N1"] = "all"
    region: str = Field(default="Global", max_length=80)


class NotebookCreateRequest(BaseModel):
    category: NotebookCategory
    japanese: str = Field(min_length=1, max_length=200)
    reading: str = Field(default="", max_length=200)
    romaji: str = Field(default="", max_length=240)
    meaning: str = Field(min_length=1, max_length=500)
    register: RegisterKey = "polite"
    culturalTip: str = Field(default="", max_length=800)
    objectSlug: Optional[str] = Field(default=None, max_length=60)
    sourceLabel: Optional[str] = Field(default=None, max_length=120)


class NotebookMasteryPatch(BaseModel):
    mastery: MasteryStatus


class VoiceTtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    pace: SpeechPace = "natural"
    voice: Literal["Kore", "Puck", "Zephyr", "Charon", "Fenrir"] = "Kore"


class TurnHistoryItem(BaseModel):
    role: Literal["user", "sensei"]
    japanese: str = Field(max_length=400)


class VoiceTurnRequest(BaseModel):
    audioBase64: Optional[str] = Field(default=None, max_length=10_000_000)
    mimeType: str = Field(default="audio/webm", max_length=80)
    textInput: Optional[str] = Field(default=None, max_length=500)
    scenarioRole: str = Field(min_length=1, max_length=500)
    scenarioTitle: str = Field(min_length=1, max_length=120)
    jlptLevel: JlptLevel = "N5"
    register: RegisterKey = "polite"
    pace: SpeechPace = "natural"
    history: List[TurnHistoryItem] = Field(default_factory=list, max_length=12)
