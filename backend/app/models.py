from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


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
