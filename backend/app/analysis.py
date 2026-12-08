from __future__ import annotations

import re
from dataclasses import dataclass

from .models import Brief, BriefItem, Deliverable, Question
from .verification import clean_brief, normalise, quote_is_verified, truncate


PROJECT_NOUNS = (
    "website", "web site", "mobile app", "web app", "application", "app",
    "landing page", "online store", "e-commerce store", "ecommerce store",
    "shopify store", "shop", "store", "logo", "brand identity", "brand",
    "dashboard", "booking system", "blog", "portfolio", "platform",
    "brochure", "packaging", "video", "campaign", "social media",
    "ui", "ux", "product design", "design project", "marketing site",
)

PROJECT_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(noun) for noun in sorted(PROJECT_NOUNS, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)

TYPE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("website", re.compile(r"\b(web ?site|web site|landing page|online store|e-?commerce store|shopify store|marketing site)\b", re.I)),
    ("app", re.compile(r"\b(mobile app|web app|application|app|dashboard|booking system|platform)\b", re.I)),
    ("brand", re.compile(r"\b(logo|brand identity|brand|packaging|brochure)\b", re.I)),
    ("marketing", re.compile(r"\b(campaign|social media|marketing|seo)\b", re.I)),
    ("design", re.compile(r"\b(design|ui|ux|product design|website design|graphic)\b", re.I)),
    ("video", re.compile(r"\b(video|animation|reel)\b", re.I)),
]

VAGUE_TERMS: list[tuple[str, str]] = [
    ("as soon as possible", "timeline"),
    ("user-friendly", "usability"),
    ("user friendly", "usability"),
    ("easy to use", "usability"),
    ("cutting-edge", "style"),
    ("cutting edge", "style"),
    ("state of the art", "style"),
    ("high quality", "quality"),
    ("world-class", "quality"),
    ("world class", "quality"),
    ("budget-friendly", "budget"),
    ("budget friendly", "budget"),
    ("professional", "quality"),
    ("beautiful", "style"),
    ("stunning", "style"),
    ("engaging", "goal"),
    ("seamless", "experience"),
    ("robust", "quality"),
    ("flexible", "scope"),
    ("scalable", "scale"),
    ("innovative", "style"),
    ("affordable", "budget"),
    ("minimal", "style"),
    ("modern", "style"),
    ("simple", "scope"),
    ("clean", "style"),
    ("nice", "quality"),
    ("creative", "style"),
    ("unique", "style"),
    ("quickly", "timeline"),
    ("quick", "timeline"),
    ("asap", "timeline"),
    ("soon", "timeline"),
    ("fast", "timeline"),
    ("cheap", "budget"),
    ("cool", "style"),
    ("great", "quality"),
    ("better", "quality"),
]

VAGUE_TEXT = {
    "style": "Design style described only as {word}",
    "scope": "Scope described only as {word}",
    "timeline": "Timeline described only as {word}",
    "quality": "Quality described only as {word}",
    "usability": "Usability described only as {word}",
    "budget": "Budget described only as {word}",
    "scale": "Expected scale described only as {word}",
    "goal": "Goal described only as {word}",
    "experience": "Experience described only as {word}",
}

FEATURE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bonline (ordering|orders?)\b", re.I), "Online ordering"),
    (re.compile(r"\b(e-?commerce|online store|online shop|checkout|payments?)\b", re.I), "Online payments"),
    (re.compile(r"\bcontact (us )?(form|page)\b", re.I), "Contact form"),
    (re.compile(r"\bbooking (system|form|page)?\b", re.I), "Booking flow"),
    (re.compile(r"\b(log ?in|sign ?up|user accounts?|accounts?)\b", re.I), "User accounts"),
    (re.compile(r"\b(content management system|cms)\b", re.I), "Content management"),
    (re.compile(r"\b(blog|news section)\b", re.I), "Blog section"),
    (re.compile(r"\b(gallery|photo gallery)\b", re.I), "Photo gallery"),
    (re.compile(r"\b(menu|product catalogue|product catalog)\b", re.I), "Product or menu listing"),
    (re.compile(r"\b(newsletter|email signup|mailing list)\b", re.I), "Newsletter signup"),
    (re.compile(r"\b(search|search bar)\b", re.I), "Site search"),
    (re.compile(r"\b(multi-?language|bilingual|translation)\b", re.I), "Multiple languages"),
    (re.compile(r"\b(seo|search engine optimisation|search engine optimization)\b", re.I), "SEO setup"),
    (re.compile(r"\b(analytics|tracking)\b", re.I), "Analytics setup"),
    (re.compile(r"\b(social media (integration|links?)|instagram feed)\b", re.I), "Social media integration"),
    (re.compile(r"\b(api|integration|integrate with|connect to)\b", re.I), "Third-party integration"),
    (re.compile(r"\b(admin panel|admin dashboard)\b", re.I), "Admin panel"),
    (re.compile(r"\b(reviews?|testimonials?)\b", re.I), "Reviews or testimonials"),
    (re.compile(r"\b(responsive|mobile[- ]friendly)\b", re.I), "Mobile-friendly layout"),
    (re.compile(r"\b(domain|hosting)\b", re.I), "Domain and hosting"),
    (re.compile(r"\b(maintenance|support plan)\b", re.I), "Ongoing maintenance"),
]

NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
}

COUNT_PATTERN = re.compile(
    r"\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+"
    r"(pages?|screens?|products?|items?|languages?|locations?|services?|sections?)\b",
    re.I,
)

DEADLINE_PATTERN = re.compile(
    r"\b(by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"the end of (?:the )?(?:week|month)|next\s+(?:week|month)|"
    r"\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)|"
    r"(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2})|"
    r"(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}|"
    r"\b\d{4}-\d{2}-\d{2}\b|"
    r"\b(?:launch|finish|deliver|go live)\s+(?:on|by)\s+[^.!?\n]{2,40})\b",
    re.I,
)

BUDGET_PATTERN = re.compile(
    r"(\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)\b|"
    r"\bbudget\s+(?:of|is|around|about)?\s?[^.!?\n]{1,30})",
    re.I,
)

PLATFORM_PATTERN = re.compile(r"\b(shopify|wordpress|wix|squarespace|webflow|react|next\.js|ios|android)\b", re.I)
BRAND_ASSET_PATTERN = re.compile(r"\b(logo files?|brand (?:guidelines|assets?)|photos?|images?|copy|content|product descriptions?|menu text)\b", re.I)
AUDIENCE_PATTERN = re.compile(r"\b(audience|target (?:customers?|users?)|customers?|users?|visitors?)\b", re.I)
ORDERING_PATTERN = re.compile(r"\b(online ordering|order online|checkout|payments?|buy online|e-?commerce)\b", re.I)
DOMAIN_PATTERN = re.compile(r"\b(domain|hosting|server)\b", re.I)
INTEGRATION_PATTERN = re.compile(r"\b(integrat(?:e|ion)|connect to|api|instagram feed)\b", re.I)


@dataclass
class Candidate:
    text: str
    quote: str


def _sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    return [part.strip() for part in parts if part.strip()]


def _add_candidate(bucket: list[Candidate], text: str, quote: str) -> None:
    quote = truncate(quote.strip(), 300)
    text = truncate(text.strip(), 110)
    if not quote or not text or not quote_is_verified(quote, quote):
        return
    if any(normalise(existing.quote) == normalise(quote) and normalise(existing.text) == normalise(text) for existing in bucket):
        return
    bucket.append(Candidate(text=text, quote=quote))


def _project_type(text: str) -> str:
    lowered = text.lower()
    for kind, pattern in TYPE_PATTERNS:
        if pattern.search(lowered):
            return kind
    return "general"


def _business_name(text: str) -> str:
    match = re.search(
        r"\bfor\s+(?:my|our|a|an|the)?\s*([a-z0-9][a-z0-9 &'-]{1,35}?)(?=[.,!?]|\s+(?:that|which|with|and|to)\b|$)",
        text,
        re.I,
    )
    if match:
        candidate = re.sub(r"\s+", " ", match.group(1)).strip()
        if candidate and not re.fullmatch(r"\d+", candidate):
            return candidate.lower()
    return ""


def _project_label(text: str, kind: str) -> str:
    business = _business_name(text)
    labels = {
        "website": "Website",
        "app": "App",
        "brand": "Brand project",
        "marketing": "Marketing project",
        "design": "Design project",
        "video": "Video project",
        "general": "Project",
    }
    label = labels.get(kind, "Project")
    if business and kind in ("website", "app", "brand"):
        return f"{business.capitalize()} {label.lower()}"
    return label


def _vague_matches(text: str) -> list[tuple[str, str]]:
    """Return non-overlapping (phrase, category) matches, longest first."""
    lowered = text.lower()
    occupied: list[tuple[int, int]] = []
    found: list[tuple[str, str]] = []
    for term, category in sorted(VAGUE_TERMS, key=lambda pair: len(pair[0]), reverse=True):
        pattern = re.compile(rf"(?<![a-z]){re.escape(term)}(?![a-z])", re.I)
        for match in pattern.finditer(lowered):
            start, end = match.span()
            if any(start < other_end and end > other_start for other_start, other_end in occupied):
                continue
            occupied.append((start, end))
            found.append((text[start:end], category))
    return found


def _question_for_vague(quote: str, category: str) -> str:
    term = quote.strip().lower()
    if term in {"asap", "as soon as possible", "quickly", "quick", "soon", "fast"} or category == "timeline":
        return "What date do you need this finished by?"
    if term in {"modern", "minimal", "clean", "beautiful", "stunning", "cool", "unique", "creative"} or category == "style":
        return f"What does “{quote}” mean to you? Can you share an example?"
    if term in {"simple"} or category == "scope":
        return "What should stay simple, and what must it still include?"
    if term in {"affordable", "cheap", "budget-friendly"} or category == "budget":
        return "What budget range are you working with?"
    if term in {"user-friendly", "user friendly", "easy to use"} or category == "usability":
        return "Who will use it, and what should feel easiest for them?"
    if term == "scalable" or category == "scale":
        return "How many users or products do you expect in the first year?"
    if term == "engaging" or category == "goal":
        return "What should people do after they see it?"
    return f"What specifically do you mean by “{quote}”?"


def _missing_items(text: str, kind: str, vague_categories: set[str]) -> list[str]:
    lower = text.lower()
    has_pages = bool(COUNT_PATTERN.search(lower)) or "one page" in lower or "single page" in lower
    has_deadline = bool(DEADLINE_PATTERN.search(text)) or "timeline" in vague_categories
    has_budget = bool(BUDGET_PATTERN.search(text)) or "budget" in vague_categories
    has_content = bool(BRAND_ASSET_PATTERN.search(text))
    has_domain = bool(DOMAIN_PATTERN.search(text))
    has_ordering = bool(ORDERING_PATTERN.search(text))
    has_integration = bool(INTEGRATION_PATTERN.search(text))
    has_audience = bool(AUDIENCE_PATTERN.search(text))

    missing: list[str] = []

    def add(label: str) -> None:
        if label not in missing:
            missing.append(label)

    if kind == "website":
        if not has_pages:
            add("Number of pages")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
        if not has_content:
            add("Who supplies photos and written content")
        if not has_domain:
            add("Domain and hosting ownership")
        if not has_ordering and any(word in lower for word in ("bakery", "restaurant", "cafe", "shop", "store", "e-commerce", "ecommerce")):
            add("Online ordering requirement")
        if not has_audience:
            add("Main audience or customer")
    elif kind == "app":
        add("Mobile platforms: iOS, Android or both")
        add("Core features and main user journey")
        if not has_integration:
            add("Integrations with existing tools")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
        add("User accounts and data storage")
        if not has_audience:
            add("Main audience or user")
    elif kind == "design":
        add("Deliverable formats and sizes")
        add("Number of concepts or revisions")
        if not has_content:
            add("Brand assets, fonts and source files")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
        if not has_audience:
            add("Target audience")
    elif kind == "brand":
        add("Number of logo or identity concepts")
        add("Where the brand will be used")
        add("Existing brand assets and references")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
    elif kind == "marketing":
        add("Marketing channels")
        if not has_audience:
            add("Target audience")
        if not has_budget:
            add("Budget range")
        if not has_deadline:
            add("Campaign timeline")
        add("Success metric")
    elif kind == "video":
        add("Video length and format")
        add("Script and storyboard ownership")
        add("Shooting or editing requirements")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
    else:
        add("Exact deliverables and scope")
        if not has_deadline:
            add("Deadline or launch date")
        if not has_budget:
            add("Budget range")
        add("Decision maker and approver")
        if not has_content:
            add("Who supplies content and assets")
        add("Success criteria")

    return missing[:6]


def _questions_for_missing(missing: list[str], start: int) -> list[tuple[str, str]]:
    mapping = [
        (("page", "screen"), "How many pages or screens do you need?"),
        (("deadline", "launch", "timeline"), "What date do you need this finished by?"),
        (("budget",), "What budget range should the work fit within?"),
        (("photos", "content", "copy", "asset"), "Who will supply the photos and written content?"),
        (("domain", "hosting"), "Who will manage the domain and hosting?"),
        (("ordering", "payment"), "Do you need online ordering or payment?"),
        (("audience", "customer", "user"), "Who is the main audience for this?"),
        (("platform", "ios", "android"), "Which devices or platforms must this work on?"),
        (("core feature", "journey"), "What are the three most important things a user must be able to do?"),
        (("integration", "existing tools"), "Which existing tools need to connect to it?"),
        (("account", "storage"), "Do users need accounts, and what data must be kept?"),
        (("format", "size"), "What formats and sizes do you need delivered?"),
        (("concept", "revision"), "How many concepts and revision rounds do you expect?"),
        (("channel",), "Which channels should the work cover?"),
        (("success", "metric"), "How will you judge whether this project worked?"),
        (("decision", "approver"), "Who gives final approval on the work?"),
        (("video length",), "How long should the video be, and where will it run?"),
        (("script", "storyboard"), "Who will provide the script or storyboard?"),
        (("shooting", "editing"), "What needs to be shot, and what can be edited from existing footage?"),
        (("scope", "deliverable"), "What exactly must be delivered for this to feel complete?"),
        (("where the brand", "used"), "Where will the brand identity need to work?"),
    ]
    result: list[tuple[str, str]] = []
    for index, label in enumerate(missing):
        item_id = f"m{start + index}"
        lower = label.lower()
        question = None
        for keys, text in mapping:
            if any(key in lower for key in keys):
                question = text
                break
        if not question:
            question = f"What should we decide about {lower}?"
        result.append((item_id, question))
    return result


def analyse_locally(text: str) -> Brief:
    """A deterministic analyst used when no LLM key is configured or the model is down."""
    stripped = re.sub(r"\s+", " ", text).strip()
    words = re.findall(r"[A-Za-z0-9']+", stripped)

    if len(words) < 3 or not PROJECT_PATTERN.search(stripped):
        return Brief(
            overview="This doesn't look like a project request. Try describing what you need built.",
            confirmed=[],
            unclear=[],
            missing=[],
            deliverables=[],
            questions=[],
        )

    kind = _project_type(stripped)
    label = _project_label(stripped, kind)
    sentences = _sentences(stripped)

    confirmed: list[Candidate] = []
    unclear: list[Candidate] = []
    missing: list[str] = []
    questions: list[Question] = []

    # Project-level deliverable, grounded in an exact quoted sentence.
    project_match = PROJECT_PATTERN.search(stripped)
    if project_match:
        sentence = next((s for s in sentences if project_match.group(0).lower() in s.lower()), stripped)
        bound = re.split(r"(?<=[.!?])", sentence)[0].strip()
        if bound:
            _add_candidate(confirmed, label, bound)

    for sentence in sentences:
        for match in COUNT_PATTERN.finditer(sentence):
            raw = match.group(0)
            _add_candidate(confirmed, raw[:1].upper() + raw[1:], raw)

        deadline = DEADLINE_PATTERN.search(sentence)
        if deadline:
            _add_candidate(confirmed, "Specific delivery date", deadline.group(0))

        budget = BUDGET_PATTERN.search(sentence)
        if budget:
            _add_candidate(confirmed, "Budget stated", budget.group(0))

        platform = PLATFORM_PATTERN.search(sentence)
        if platform:
            _add_candidate(confirmed, f"Built on {platform.group(0)}", platform.group(0))

        for pattern, label_text in FEATURE_PATTERNS:
            match = pattern.search(sentence)
            if match:
                _add_candidate(confirmed, label_text, match.group(0))

        for quote, category in _vague_matches(sentence):
            text_label = VAGUE_TEXT.get(category, "Vague requirement: {word}").format(word=quote.lower())
            _add_candidate(unclear, text_label, quote)

    unresolved_categories = {
        term_category
        for quote, term_category in _vague_matches(stripped)
    }
    missing = _missing_items(stripped, kind, unresolved_categories)

    # De-duplicate by normalised text and build final ids.
    def unique_candidates(items: list[Candidate]) -> list[BriefItem]:
        seen: set[str] = set()
        result: list[BriefItem] = []
        for item in items:
            key = normalise(item.text)
            if key in seen:
                continue
            seen.add(key)
            result.append(BriefItem(id="tmp", text=item.text, quote=item.quote))
        return result

    confirmed_items = unique_candidates(confirmed)
    unclear_items = unique_candidates(unclear)

    # Rebuild IDs deterministically.
    confirmed_clean = [BriefItem(id=f"c{i}", text=item.text, quote=item.quote) for i, item in enumerate(confirmed_items, 1)]
    unclear_clean = [BriefItem(id=f"u{i}", text=item.text, quote=item.quote) for i, item in enumerate(unclear_items, 1)]
    missing_clean = [BriefItem(id=f"m{i}", text=label, quote="") for i, label in enumerate(missing, 1)]

    # Map every unclear item to its own specific question.
    final_questions: list[Question] = []
    for item in unclear_clean:
        category = next(
            (category for term, category in VAGUE_TERMS if term in item.quote.lower()),
            "style",
        )
        final_questions.append(
            Question(id="q0", text=_question_for_vague(item.quote, category), about=item.id)
        )
    for item_id, question in _questions_for_missing(missing, 1):
        final_questions.append(Question(id="q0", text=question, about=item_id))

    # Deliverables are only ever confirmed item text.
    deliverables = [
        Deliverable(id=f"d{i}", text=item.text, done=False)
        for i, item in enumerate(confirmed_clean[:5], 1)
    ]

    open_count = len(unclear_clean) + len(missing_clean)
    overview = f"{label} request with {len(confirmed_clean)} stated requirement"
    overview += "" if len(confirmed_clean) == 1 else "s"
    if open_count:
        overview += f" and {open_count} open decision"
        overview += "" if open_count == 1 else "s"
    overview += "."

    brief = Brief(
        overview=overview,
        confirmed=confirmed_clean,
        unclear=unclear_clean,
        missing=missing_clean,
        deliverables=deliverables,
        questions=final_questions,
    )
    return clean_brief(brief, stripped)
