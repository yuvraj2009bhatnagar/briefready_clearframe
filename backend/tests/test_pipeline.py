from backend.app.analysis import analyse_locally
from backend.app.models import Brief, BriefItem, Deliverable, Question
from backend.app.sample import SAMPLE_BRIEF, SAMPLE_REQUEST
from backend.app.verification import clean_brief, quote_is_verified


def make_brief(**overrides) -> Brief:
    values = {
        "overview": "Website request.",
        "confirmed": [],
        "unclear": [],
        "missing": [],
        "deliverables": [],
        "questions": [],
    }
    values.update(overrides)
    return Brief(**values)


def test_quote_check_normalises_case_and_whitespace():
    source = "Build a modern   website for my bakery."
    assert quote_is_verified("a MODERN website", source)
    assert quote_is_verified("modern website", source)
    assert not quote_is_verified("mobile app", source)


def test_invalid_quote_moves_to_missing_and_question_is_added():
    brief = make_brief(
        confirmed=[
            BriefItem(id="c1", text="Website for a bakery", quote="Build a modern website"),
            BriefItem(id="c2", text="Online ordering", quote="online ordering"),
        ],
        deliverables=[
            Deliverable(id="d1", text="Bakery website", done=False),
            Deliverable(id="d2", text="Native iOS app", done=False),
        ],
    )
    cleaned = clean_brief(brief, SAMPLE_REQUEST)
    assert [item.text for item in cleaned.confirmed] == ["Website for a bakery"]
    assert any(item.text == "Online ordering" for item in cleaned.missing)
    assert all(item.quote == "" for item in cleaned.missing)
    assert [item.text for item in cleaned.deliverables] == ["Bakery website"]
    assert all(item.about for item in cleaned.questions)
    assert {item.about for item in cleaned.questions} == {
        item.id for item in [*cleaned.unclear, *cleaned.missing]
    }


def test_every_unclear_or_missing_item_gets_exactly_one_question():
    brief = make_brief(
        unclear=[BriefItem(id="u1", text="Modern style", quote="modern")],
        missing=[BriefItem(id="m1", text="Number of pages", quote="")],
        questions=[Question(id="q1", text="What does modern mean?", about="u1")],
    )
    cleaned = clean_brief(brief, SAMPLE_REQUEST)
    assert len(cleaned.questions) == 2
    assert {question.about for question in cleaned.questions} == {"u1", "m1"}


def test_sample_analysis_has_verified_quotes_and_deliverables():
    brief = clean_brief(Brief.model_validate(SAMPLE_BRIEF), SAMPLE_REQUEST)
    assert brief.confirmed
    assert brief.unclear
    assert brief.missing
    for item in [*brief.confirmed, *brief.unclear]:
        assert quote_is_verified(item.quote, SAMPLE_REQUEST)
    assert brief.deliverables


def test_non_project_text_returns_empty_result():
    brief = analyse_locally("Roses are red, violets are blue, this poem is short.")
    assert brief.confirmed == []
    assert brief.unclear == []
    assert brief.missing == []
    assert "doesn't look like a project" in brief.overview.lower()


def test_local_analysis_does_not_invent_quotes():
    text = "Build a modern website for my bakery. Keep it simple and finish quickly."
    brief = analyse_locally(text)
    for item in [*brief.confirmed, *brief.unclear]:
        assert quote_is_verified(item.quote, text)
    assert all(not item.quote for item in brief.missing)


def test_invalid_dates_and_times_are_flagged_in_unclear():
    from backend.app.verification import find_invalid_dates_and_times

    assert find_invalid_dates_and_times("Launch by February 30, 2026 at 25:00.") == [
        "February 30, 2026",
        "25:00",
    ]
    assert find_invalid_dates_and_times("Meet on 2026-02-29 at 13:00 PM or 31/04/2026.") == [
        "2026-02-29",
        "31/04/2026",
        "13:00 PM",
    ]
    assert find_invalid_dates_and_times("Launch by March 15, 2026 at 10:30 AM or 2024-02-29 18:45.") == []

    source = "Build a bakery website and launch by February 30, 2026 at 25:00."
    brief = make_brief(
        confirmed=[
            BriefItem(id="c1", text="Bakery website", quote="Build a bakery website"),
            BriefItem(id="c2", text="Launch on February 30, 2026 at 25:00", quote="February 30, 2026 at 25:00"),
        ]
    )
    cleaned = clean_brief(brief, source)
    assert [item.text for item in cleaned.confirmed] == ["Bakery website"]
    assert any("Invalid date or time" in item.text for item in cleaned.unclear)
    assert any("valid" in q.text.lower() or "date" in q.text.lower() for q in cleaned.questions)
