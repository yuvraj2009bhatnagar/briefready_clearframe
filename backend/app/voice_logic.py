from __future__ import annotations

import re

from .analysis import VAGUE_TERMS
from .models import Brief, BriefItem, ChatTurn, VoicePatch, VoiceTurnResponse
from .verification import normalise, quote_is_verified, truncate

DEFER_PATTERN = re.compile(
    r"\b(don'?t know|do not know|not sure|no idea|decide later|decide that later|"
    r"skip|you decide|need to think|come back|leave it|defer)\b",
    re.I,
)
STOP_PATTERN = re.compile(
    r"\b(that'?s all|stop|end (?:the )?session|i'?m done|wrap up|goodbye|"
    r"finish (?:the )?session|we'?re done)\b",
    re.I,
)
AFFIRM_PATTERN = re.compile(
    r"^(yes|yeah|yep|correct|right|that'?s right|sure|okay|ok|exactly|that is right)\b",
    re.I,
)
NEGATIVE_PATTERN = re.compile(r"^(no|nope|wrong|not right|incorrect|that'?s wrong)\b", re.I)
VAGUE_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(term) for term, _ in VAGUE_TERMS) + r")\b",
    re.I,
)
CRITICAL_PATTERN = re.compile(
    r"(\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)?\b|"
    r"\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|"
    r"\b(?:next|this|last)\s+(?:week|month|friday|monday|tuesday|wednesday|thursday|saturday|sunday)\b|"
    r"\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b)",
    re.I,
)
READBACK_PATTERN = re.compile(r"just to confirm|did i hear|did i get that right", re.I)
PAGES_PATTERN = re.compile(r"\b(pages?|screens?)\b", re.I)
DATE_PATTERN = re.compile(
    r"\b(deadline|launch|by\s+(?:next\s+)?(?:week|month|monday|tuesday|wednesday|thursday|friday)|"
    r"next\s+(?:week|month)|january|february|march|april|may|june|july|august|september|october|november|december|"
    r"in\s+\d+\s+(?:days?|weeks?|months?))\b",
    re.I,
)
BUDGET_PATTERN = re.compile(r"(\$|\bbudget\b|\b\d[\d,]*\s?(?:dollars?|usd|rupees?|inr|euros?|eur|pounds?)\b)", re.I)
CONTENT_PATTERN = re.compile(r"\b(photos?|images?|content|copy|copywriting|text|assets?)\b", re.I)
ORDER_PATTERN = re.compile(r"\b(ordering|order online|payments?|checkout|buy online)\b", re.I)
DOMAIN_PATTERN = re.compile(r"\b(domain|hosting|server)\b", re.I)
AUDIENCE_PATTERN = re.compile(r"\b(audience|customers?|users?|visitors?)\b", re.I)
INTEGRATION_PATTERN = re.compile(r"\b(integrat\w*|connect to|api|instagram)\b", re.I)
STYLE_PATTERN = re.compile(r"\b(modern|style|design|look|clean|minimal|simple|theme|visual)\b", re.I)


def unresolved_items(brief: Brief) -> list[BriefItem]:
    items: list[BriefItem] = []
    for item in [*brief.unclear, *brief.missing]:
        if "deferred" in item.text.lower():
            continue
        items.append(item)
    return items


def question_for(item: BriefItem) -> str:
    label = item.text.lower()
    if "page" in label or "screen" in label:
        return "How many pages or screens do you need?"
    if "deadline" in label or "launch" in label or "timeline" in label:
        return "What date do you need this finished by?"
    if "budget" in label or "price" in label:
        return "What budget range should the work fit within?"
    if "photos" in label or "content" in label or "copy" in label or "asset" in label:
        return "Who will supply the photos and written content?"
    if "ordering" in label or "payment" in label:
        return "Do you need online ordering or payment?"
    if "domain" in label or "hosting" in label:
        return "Who will manage the domain and hosting?"
    if "audience" in label or "customer" in label or "user" in label:
        return "Who is the main audience for this?"
    if "integration" in label or "existing tools" in label:
        return "Which existing tools need to connect to it?"
    if item.quote:
        return f"What exactly do you mean by “{item.quote}”?"
    return "What should we decide about this?"


def _summary(brief: Brief, history: list[ChatTurn]) -> str:
    open_items = unresolved_items(brief)
    resolved_count = sum(
        1
        for turn in history
        if turn.role == "assistant" and re.search(r"\bgot it\b|\bthat covers\b", turn.content, re.I)
    )
    if not open_items:
        return "That covers the main gaps. The brief is ready to review and copy."
    return (
        f"We can stop there. {resolved_count} item"
        f"{'' if resolved_count == 1 else 's'} moved forward and "
        f"{len(open_items)} still open. I've kept every remaining question in the brief."
    )


def _last_assistant(history: list[ChatTurn]) -> str:
    for turn in reversed(history):
        if turn.role == "assistant":
            return turn.content
    return ""


def _previous_user_utterance(history: list[ChatTurn], current: str) -> str:
    users = [turn.content for turn in history if turn.role == "user" and turn.content.strip()]
    if users and normalise(users[-1]) == normalise(current):
        users = users[:-1]
    return users[-1] if users else ""


def _item_from_last_question(brief: Brief, history: list[ChatTurn]) -> BriefItem | None:
    last = normalise(_last_assistant(history))
    if not last:
        return None
    for item in unresolved_items(brief):
        if normalise(question_for(item)) in last:
            return item
    return None


def _match_item(utterance: str, items: list[BriefItem], last_assistant: str) -> BriefItem | None:
    """Find the item the speaker is answering, without inventing an answer."""
    for item in items:
        if normalise(item.text) and normalise(item.text) in normalise(last_assistant):
            return item
    text = utterance.lower()
    checks: list[tuple[re.Pattern[str], str]] = [
        (PAGES_PATTERN, "page"),
        (BUDGET_PATTERN, "budget"),
        (ORDER_PATTERN, "ordering"),
        (DOMAIN_PATTERN, "domain"),
        (INTEGRATION_PATTERN, "integration"),
        (CONTENT_PATTERN, "content"),
        (AUDIENCE_PATTERN, "audience"),
        (DATE_PATTERN, "deadline"),
        (STYLE_PATTERN, "style"),
    ]
    for pattern, label in checks:
        if not pattern.search(text):
            continue
        for item in items:
            item_text = item.text.lower()
            if label == "page" and ("page" in item_text or "screen" in item_text):
                return item
            if label == "budget" and ("budget" in item_text or "price" in item_text):
                return item
            if label == "ordering" and ("ordering" in item_text or "payment" in item_text):
                return item
            if label == "domain" and ("domain" in item_text or "hosting" in item_text):
                return item
            if label == "integration" and ("integration" in item_text or "existing tools" in item_text):
                return item
            if label == "content" and any(word in item_text for word in ("photo", "content", "copy", "asset")):
                return item
            if label == "audience" and any(word in item_text for word in ("audience", "customer", "user")):
                return item
            if label == "deadline" and any(word in item_text for word in ("deadline", "launch", "timeline")):
                return item
            if label == "style" and item in items:
                if any(word in item_text for word in ("design", "style", "modern", "scope")):
                    return item
    return None


def _asked_questions(history: list[ChatTurn]) -> set[str]:
    asked: set[str] = set()
    for turn in history:
        if turn.role == "assistant":
            asked.add(normalise(turn.content))
    return asked


def _next_item(brief: Brief, target: BriefItem, history: list[ChatTurn]) -> BriefItem | None:
    asked = _asked_questions(history)
    for item in unresolved_items(brief):
        if item.id == target.id:
            continue
        if normalise(question_for(item)) in "\n".join(asked):
            continue
        return item
    return None


def local_voice_turn(brief: Brief, history: list[ChatTurn], utterance: str) -> VoiceTurnResponse:
    text = re.sub(r"\s+", " ", utterance).strip()
    items = unresolved_items(brief)
    last_assistant = _last_assistant(history)
    target = _item_from_last_question(brief, history) or _match_item(text, items, last_assistant) or (items[0] if items else None)

    if STOP_PATTERN.search(text):
        return VoiceTurnResponse(reply=_summary(brief, history), patches=[], next_item_id=None, done=True)

    if not items or not target:
        return VoiceTurnResponse(
            reply="Everything important is resolved or deferred. The brief is ready to review.",
            patches=[],
            next_item_id=None,
            done=True,
        )

    if READBACK_PATTERN.search(last_assistant):
        if AFFIRM_PATTERN.search(text):
            prior = _previous_user_utterance(history, text)
            if prior:
                next_item = _next_item(brief, target, history)
                reply = "Got it. " + (question_for(next_item) if next_item else "That covers the open items.")
                return VoiceTurnResponse(
                    reply=reply,
                    patches=[
                        VoicePatch(
                            op="resolve",
                            item_id=target.id,
                            text=truncate(prior[:1].upper() + prior[1:], 120),
                            quote=truncate(prior, 300),
                        )
                    ],
                    next_item_id=next_item.id if next_item else None,
                    done=next_item is None,
                )
        if NEGATIVE_PATTERN.search(text):
            return VoiceTurnResponse(
                reply="Thanks for checking. What should I write instead?",
                patches=[],
                next_item_id=target.id,
                done=False,
            )

    if CRITICAL_PATTERN.search(text) and not DEFER_PATTERN.search(text):
        return VoiceTurnResponse(
            reply=f"Just to confirm, you said “{truncate(text, 120)}” for {target.text.lower()}. Is that right?",
            patches=[],
            next_item_id=target.id,
            done=False,
        )

    defer = bool(DEFER_PATTERN.search(text))
    vague = bool(VAGUE_PATTERN.search(text)) or len(re.findall(r"[A-Za-z0-9']+", text)) < 2

    if AFFIRM_PATTERN.search(text) and len(re.findall(r"[A-Za-z0-9']+", text)) <= 2:
        return VoiceTurnResponse(
            reply="I need the actual value in your own words so I can quote you exactly. What should it be?",
            patches=[],
            next_item_id=target.id,
            done=False,
        )

    if defer:
        text_value = f"{target.text} — deferred"
        op = "defer"
    elif vague:
        text_value = truncate(text, 120)
        op = "refine"
    else:
        text_value = truncate(text[:1].upper() + text[1:], 120)
        op = "resolve"

    patch = VoicePatch(op=op, item_id=target.id, text=text_value, quote=truncate(text, 300))
    next_item = _next_item(brief, target, history)
    remaining_after = [item for item in items if item.id != target.id]

    if op == "resolve":
        lead = "Got it. "
    elif op == "refine":
        lead = "That is still a little open. "
    else:
        lead = "Understood — I will leave that open. "

    if next_item:
        reply = f"{lead}{question_for(next_item)}"
        next_id = next_item.id
        done = False
    elif remaining_after:
        reply = f"{lead}{question_for(remaining_after[0])}"
        next_id = remaining_after[0].id
        done = False
    else:
        reply = f"{lead}That covers the open items. Review the brief and apply the change when you are ready."
        next_id = None
        done = True

    return VoiceTurnResponse(reply=reply, patches=[patch], next_item_id=next_id, done=done)


def verify_patches(
    patches: list[VoicePatch],
    corpus: str,
    brief: Brief,
) -> tuple[list[VoicePatch], bool]:
    ids = {item.id for item in [*brief.confirmed, *brief.unclear, *brief.missing]}
    valid: list[VoicePatch] = []
    rejected = False
    seen: set[str] = set()
    for patch in patches:
        if patch.item_id in seen:
            rejected = True
            continue
        if not quote_is_verified(patch.quote, corpus):
            rejected = True
            continue
        if patch.op != "add" and patch.item_id not in ids:
            rejected = True
            continue
        seen.add(patch.item_id)
        valid.append(
            VoicePatch(
                op=patch.op,
                item_id=patch.item_id,
                text=truncate(patch.text, 120),
                quote=truncate(patch.quote, 300),
            )
        )
    return valid, rejected


def build_corpus(brief: Brief, history: list[ChatTurn], utterance: str) -> str:
    parts = [item.quote for item in [*brief.confirmed, *brief.unclear] if item.quote]
    parts.extend(turn.content for turn in history if turn.role == "user")
    parts.append(utterance)
    return "\n".join(parts)
