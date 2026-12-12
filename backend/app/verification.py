from __future__ import annotations

import datetime
import re
from typing import Iterable

from .models import Brief, BriefItem, Deliverable, Question

_MONTH_MAP = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}
_MONTH_NAMES = "|".join(_MONTH_MAP.keys())
_MONTH_DAY_RE = re.compile(
    rf"\b(?P<month>{_MONTH_NAMES})\.?\s+(?P<day>\d{{1,2}})(?:st|nd|rd|th)?(?:\s*,?\s*(?P<year>\d{{4}}))?\b",
    re.I,
)
_DAY_MONTH_RE = re.compile(
    rf"\b(?P<day>\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?(?P<month>{_MONTH_NAMES})\.?(?:\s*,?\s*(?P<year>\d{{4}}))?\b",
    re.I,
)
_ISO_DATE_RE = re.compile(r"\b(?P<year>\d{4})[/-](?P<month>\d{1,2})[/-](?P<day>\d{1,2})\b")
_SLASH_DATE_RE = re.compile(r"\b(?P<a>\d{1,2})[/-](?P<b>\d{1,2})[/-](?P<year>\d{4})\b")
_TIME_RE = re.compile(
    r"\b(?P<hour>\d{1,2}):(?P<minute>\d{2})(?::(?P<second>\d{2}))?\s*(?P<ampm>a\.?m\.?|p\.?m\.?)?\b",
    re.I,
)

_MONTH_PATTERN = (
    r"jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?"
)

DEADLINE_PATTERN = re.compile(
    r"\b(?:by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"the end of (?:the )?(?:week|month)|next\s+(?:week|month)|"
    rf"\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{_MONTH_PATTERN})|"
    rf"(?:{_MONTH_PATTERN})\s+\d{{1,2}})|"
    rf"(?:{_MONTH_PATTERN})\s+\d{{4}}|"
    r"\d{4}-\d{2}-\d{2}|"
    r"(?:launch|finish|deliver|go live)\s+(?:on|by)\s+[^.!?\n]{2,40})\b",
    re.I,
)

BUDGET_PATTERN = re.compile(
    r"(\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)\b|"
    r"\bbudget\s+(?:of|is|around|about)?\s?[^.!?\n]{1,30})",
    re.I,
)

_CONCRETE_BUDGET_PATTERN = re.compile(
    r"\$\s?\d[\d,]*(?:\.\d+)?|"
    r"\b\d[\d,]*\s?(?:usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)\b",
    re.I,
)

_VAGUE_TIMELINE_RE = re.compile(
    r"\b(?:as soon as possible|asap|quickly|quick|soon|fast)\b",
    re.I,
)
_TIMELINE_CONTEXT_RE = re.compile(
    r"\b(?:timeline|deadline|date|launch|finish|deliver|schedule|turnaround|when|by)\b",
    re.I,
)
_VAGUE_BUDGET_RE = re.compile(
    r"\b(?:affordable|cheap|budget[- ]friendly|low[- ]cost|inexpensive)\b",
    re.I,
)
_BUDGET_CONTEXT_RE = re.compile(
    r"\b(?:budget|price|pricing|cost|spend)\b",
    re.I,
)
_MISSING_DEADLINE_RE = re.compile(
    r"\b(?:deadline|timeline|launch date|delivery date)\b",
    re.I,
)
_MISSING_BUDGET_RE = re.compile(r"\bbudget\b", re.I)


def _is_valid_date(year: int, month: int, day: int) -> bool:
    try:
        datetime.date(year, month, day)
        return True
    except ValueError:
        return False


def find_invalid_dates_and_times(text: str) -> list[str]:
    """Return verbatim substrings from text that represent invalid dates or times."""
    if not text:
        return []
    invalid: list[str] = []
    seen: set[str] = set()

    def record(raw: str) -> None:
        key = normalise(raw)
        if key and key not in seen:
            seen.add(key)
            invalid.append(raw.strip())

    for pattern in (_MONTH_DAY_RE, _DAY_MONTH_RE):
        for match in pattern.finditer(text):
            month = _MONTH_MAP[match.group("month").lower()]
            day = int(match.group("day"))
            year_str = match.group("year")
            year = int(year_str) if year_str else 2024
            if not _is_valid_date(year, month, day):
                record(match.group(0))

    for match in _ISO_DATE_RE.finditer(text):
        year, month, day = int(match.group("year")), int(match.group("month")), int(match.group("day"))
        if not _is_valid_date(year, month, day):
            record(match.group(0))

    for match in _SLASH_DATE_RE.finditer(text):
        a, b, year = int(match.group("a")), int(match.group("b")), int(match.group("year"))
        if not (_is_valid_date(year, a, b) or _is_valid_date(year, b, a)):
            record(match.group(0))

    for match in _TIME_RE.finditer(text):
        hour = int(match.group("hour"))
        minute = int(match.group("minute"))
        second = int(match.group("second")) if match.group("second") else 0
        ampm = match.group("ampm")
        if ampm:
            if not (1 <= hour <= 12 and 0 <= minute <= 59 and 0 <= second <= 59):
                record(match.group(0))
        else:
            if not (0 <= hour <= 23 and 0 <= minute <= 59 and 0 <= second <= 59):
                record(match.group(0))

    return invalid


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


def _is_vague_timeline(item: BriefItem) -> bool:
    combined = f"{item.text} {item.quote}"
    return bool(
        _VAGUE_TIMELINE_RE.search(combined)
        and _TIMELINE_CONTEXT_RE.search(combined)
    )


def _is_vague_budget(item: BriefItem) -> bool:
    combined = f"{item.text} {item.quote}"
    return bool(
        _VAGUE_BUDGET_RE.search(combined)
        and _BUDGET_CONTEXT_RE.search(combined)
    )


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
            bad = find_invalid_dates_and_times(item.quote) or find_invalid_dates_and_times(item.text)
            if bad:
                unclear_candidates.append(
                    BriefItem(
                        id=item.id,
                        text=f"Invalid date or time ({bad[0]}) — needs a valid date/time",
                        quote=item.quote,
                    )
                )
            else:
                confirmed_candidates.append(item)
        else:
            missing_candidates.append(BriefItem(id=item.id, text=item.text, quote=""))

    for item in brief.unclear:
        if quote_is_verified(item.quote, source):
            unclear_candidates.append(item)
        else:
            missing_candidates.append(BriefItem(id=item.id, text=item.text, quote=""))

    for bad_token in find_invalid_dates_and_times(source):
        already_flagged = any(
            normalise(bad_token) in normalise(item.quote)
            for item in unclear_candidates
        )
        if not already_flagged:
            unclear_candidates.append(
                BriefItem(
                    id=f"u_dt_{len(unclear_candidates) + 1}",
                    text=f"Invalid date or time ({bad_token}) — needs a valid date/time",
                    quote=bad_token,
                )
            )

    missing_candidates.extend(
        BriefItem(id=item.id, text=item.text, quote="") for item in brief.missing
    )

    confirmed_candidates = _dedupe(confirmed_candidates)
    unclear_candidates = _dedupe(unclear_candidates)
    missing_candidates = _dedupe(missing_candidates)

    # A concrete deadline or budget in Confirmed makes the matching vague
    # timeline/budget items and their redundant Missing entries obsolete.
    if any(
        DEADLINE_PATTERN.search(f"{item.text} {item.quote}")
        for item in confirmed_candidates
    ):
        unclear_candidates = [
            item for item in unclear_candidates if not _is_vague_timeline(item)
        ]
        missing_candidates = [
            item for item in missing_candidates
            if not _MISSING_DEADLINE_RE.search(item.text)
        ]
    if any(
        _CONCRETE_BUDGET_PATTERN.search(f"{item.text} {item.quote}")
        for item in confirmed_candidates
    ):
        unclear_candidates = [
            item for item in unclear_candidates if not _is_vague_budget(item)
        ]
        missing_candidates = [
            item for item in missing_candidates
            if not _MISSING_BUDGET_RE.search(item.text)
        ]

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
        target = id_map.get(question.about)
        if target is None or target not in valid_targets or not normalise(question.text):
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
        if "invalid date or time" in label:
            return "The date or time mentioned is invalid — what is the correct date and time?"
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
