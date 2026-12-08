from __future__ import annotations

import re
from typing import Iterable

from .models import Brief, BriefItem, Deliverable, Question


def normalise(value: str) -> str:
    """Case- and whitespace-normalise text for deterministic quote checks."""
    return re.sub(r"\s+", " ", (value or "").strip()).casefold()


def quote_is_verified(quote: str, source: str) -> bool:
    quote_n = normalise(quote)
    return bool(quote_n) and quote_n in normalise(source)


def truncate(value: str, limit: int = 160) -> str:
    value = re.sub(r"\s+", " ", (value or "").strip())
    return value if len(value) <= limit else value[: limit - 1].rstrip() + "…"


def _dedupe(items: Iterable[BriefItem]) -> list[BriefItem]:
    seen: set[str] = set()
    result: list[BriefItem] = []
    for item in items:
        key = normalise(item.text)
        if not key or key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def _traceable_to_confirmed(text: str, confirmed: list[BriefItem]) -> bool:
    """Require at least one meaningful token from a Confirmed item."""
    stop = {
        "the", "and", "for", "with", "that", "this", "from", "into", "your",
        "our", "their", "will", "can", "should", "need", "needs", "wants",
        "project", "request", "client", "website", "site", "app", "application",
        "design", "build", "make", "create", "new",
    }
    words = {
        token for token in re.findall(r"[a-z0-9]+", normalise(text))
        if len(token) > 2 and token not in stop
    }
    if not words:
        return False
    confirmed_words = set()
    for item in confirmed:
        confirmed_words.update(
            token for token in re.findall(r"[a-z0-9]+", normalise(item.text))
            if len(token) > 2 and token not in stop
        )
    return bool(words & confirmed_words)


def clean_brief(brief: Brief, source: str) -> Brief:
    """Apply the PRD post-processing pipeline to any model response."""
    confirmed_candidates: list[BriefItem] = []
    unclear_candidates: list[BriefItem] = []
    missing_candidates: list[BriefItem] = []

    for item in brief.confirmed:
        if quote_is_verified(item.quote, source):
            confirmed_candidates.append(item)
        else:
            missing_candidates.append(BriefItem(id=item.id, text=item.text, quote=""))

    for item in brief.unclear:
        if quote_is_verified(item.quote, source):
            unclear_candidates.append(item)
        else:
            missing_candidates.append(BriefItem(id=item.id, text=item.text, quote=""))

    missing_candidates.extend(
        BriefItem(id=item.id, text=item.text, quote="") for item in brief.missing
    )

    confirmed_candidates = _dedupe(confirmed_candidates)
    unclear_candidates = _dedupe(unclear_candidates)
    missing_candidates = _dedupe(missing_candidates)

    confirmed: list[BriefItem] = []
    unclear: list[BriefItem] = []
    missing: list[BriefItem] = []
    id_map: dict[str, str] = {}

    for index, item in enumerate(confirmed_candidates, start=1):
        new_id = f"c{index}"
        id_map[item.id] = new_id
        confirmed.append(BriefItem(id=new_id, text=truncate(item.text, 120), quote=item.quote))
    for index, item in enumerate(unclear_candidates, start=1):
        new_id = f"u{index}"
        id_map[item.id] = new_id
        unclear.append(BriefItem(id=new_id, text=truncate(item.text, 120), quote=item.quote))
    for index, item in enumerate(missing_candidates, start=1):
        new_id = f"m{index}"
        id_map[item.id] = new_id
        missing.append(BriefItem(id=new_id, text=truncate(item.text, 120), quote=""))

    deliverables: list[Deliverable] = []
    seen_deliverables: set[str] = set()
    for item in brief.deliverables:
        if not _traceable_to_confirmed(item.text, confirmed):
            continue
        key = normalise(item.text)
        if not key or key in seen_deliverables:
            continue
        seen_deliverables.add(key)
        deliverables.append(
            Deliverable(
                id=f"d{len(deliverables) + 1}",
                text=truncate(item.text, 120),
                done=bool(item.done),
            )
        )

    valid_targets = {item.id for item in unclear} | {item.id for item in missing}
    questions_by_target: dict[str, Question] = {}
    for question in brief.questions:
        target = id_map.get(question.about, question.about)
        if target not in valid_targets or not normalise(question.text):
            continue
        questions_by_target.setdefault(
            target,
            Question(id="q0", text=truncate(question.text, 180), about=target),
        )

    labels = {
        item.id: item.text for item in [*unclear, *missing]
    }
    for target, label in labels.items():
        if target not in questions_by_target:
            questions_by_target[target] = Question(
                id="q0",
                text=fallback_question(label, target.startswith("u")),
                about=target,
            )

    questions = [
        Question(id=f"q{index}", text=item.text, about=item.about)
        for index, item in enumerate(questions_by_target.values(), start=1)
    ]

    overview = (brief.overview or "").strip()
    if not overview:
        overview = "A client request with no clearly stated scope yet."

    return Brief(
        overview=truncate(overview, 300),
        confirmed=confirmed,
        unclear=unclear,
        missing=missing,
        deliverables=deliverables,
        questions=questions,
    )


def fallback_question(text: str, is_unclear: bool) -> str:
    label = text.strip().rstrip(".").lower()
    if is_unclear:
        if "modern" in label or "design" in label or "style" in label:
            return "What does that design direction mean to you?"
        if "quick" in label or "asap" in label or "soon" in label or "deadline" in label:
            return "What date do you need this finished by?"
        if "budget" in label or "affordable" in label or "cheap" in label:
            return "What budget range should the work fit within?"
        return "Could you give a specific example of what you mean?"
    if any(word in label for word in ("page", "screen")):
        return "How many pages or screens do you need?"
    if any(word in label for word in ("deadline", "date", "launch", "timeline")):
        return "What date do you need this finished by?"
    if "budget" in label or "price" in label:
        return "What budget range should the work fit within?"
    if any(word in label for word in ("content", "photo", "image", "text copy")):
        return "Who will provide the photos and written content?"
    if any(word in label for word in ("ordering", "payment", "checkout")):
        return "Do you need online ordering or payment?"
    if "hosting" in label or "domain" in label:
        return "Who will manage the domain and hosting?"
    if "audience" in label:
        return "Who is the main audience for this project?"
    if "integration" in label:
        return "Which existing tools need to connect to it?"
    if "success" in label:
        return "How will you judge whether this project worked?"
    return f"What should we decide about {label}?"
