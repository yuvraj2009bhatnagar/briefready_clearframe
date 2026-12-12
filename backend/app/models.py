from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class BriefItem(BaseModel):
    id: str = Field(min_length=1, max_length=20)
    text: str = Field(min_length=1, max_length=240)
    quote: str = Field(default="", max_length=600)


class Deliverable(BaseModel):
    id: str = Field(min_length=1, max_length=20)
    text: str = Field(min_length=1, max_length=240)
    done: bool = False


class Question(BaseModel):
    id: str = Field(min_length=1, max_length=20)
    text: str = Field(min_length=1, max_length=300)
    about: str = Field(min_length=1, max_length=20)


class Brief(BaseModel):
    overview: str = Field(default="", max_length=600)
    confirmed: list[BriefItem] = Field(default_factory=list, max_length=40)
    unclear: list[BriefItem] = Field(default_factory=list, max_length=40)
    missing: list[BriefItem] = Field(default_factory=list, max_length=40)
    deliverables: list[Deliverable] = Field(default_factory=list, max_length=40)
    questions: list[Question] = Field(default_factory=list, max_length=80)

    @field_validator("overview")
    @classmethod
    def strip_overview(cls, value: str) -> str:
        return value.strip()

    @field_validator("confirmed", "unclear", "missing")
    @classmethod
    def strip_items(cls, items: list[BriefItem]) -> list[BriefItem]:
        return [item for item in items if item.text.strip()]


class GenerateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)

    @field_validator("text")
    @classmethod
    def text_must_have_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Enter a client request first.")
        return value.strip()


class ChatTurn(BaseModel):
    role: Literal["assistant", "user"]
    content: str = Field(min_length=1, max_length=2000)


class VoiceTurnRequest(BaseModel):
    brief: Brief
    history: list[ChatTurn] = Field(default_factory=list, max_length=10)
    utterance: str = Field(min_length=1, max_length=500)

    @field_validator("utterance")
    @classmethod
    def utterance_must_have_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Say or type an answer first.")
        return value.strip()


class VoicePatch(BaseModel):
    op: Literal["resolve", "refine", "defer", "add"]
    item_id: str = Field(min_length=1, max_length=20)
    text: str = Field(min_length=1, max_length=240)
    quote: str = Field(default="", max_length=600)


class VoiceTurnResponse(BaseModel):
    reply: str
    patches: list[VoicePatch] = Field(default_factory=list)
    next_item_id: str | None = None
    done: bool = False


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str | None = Field(default=None, max_length=20)

    @field_validator("text")
    @classmethod
    def text_must_have_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("There is nothing to speak.")
        return value.strip()


def _validate_email(value: str) -> str:
    clean = value.strip().lower()
    if not clean or len(clean) > 254 or not _EMAIL_RE.match(clean):
        raise ValueError("Enter a valid email address.")
    return clean


def _validate_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if len(value) > 128:
        raise ValueError("Password must be 128 characters or fewer.")
    return value


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Enter your name.")
        return clean

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return _validate_email(value)

    @field_validator("password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return _validate_password(value)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return _validate_email(value)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return _validate_email(value)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=8, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return _validate_password(value)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=8, max_length=2000)


class UpdateProfileRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Enter your name.")
        return clean


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return _validate_password(value)


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class SaveBriefRequest(BaseModel):
    original_text: str = Field(min_length=1, max_length=3000)
    brief: Brief
    voice_history: list[ChatTurn] = Field(default_factory=list, max_length=60)
    title: str | None = Field(default=None, max_length=140)


class UpdateBriefRequest(BaseModel):
    brief: Brief
    voice_history: list[ChatTurn] | None = Field(default=None, max_length=60)
    title: str | None = Field(default=None, max_length=140)


class OAuthExchangeRequest(BaseModel):
    access_token: str = Field(min_length=10, max_length=4000)
    refresh_token: str = Field(default="", max_length=4000)


class PdfExportRequest(BaseModel):
    original_text: str = Field(min_length=1, max_length=3000)
    brief: Brief
    title: str | None = Field(default=None, max_length=140)
