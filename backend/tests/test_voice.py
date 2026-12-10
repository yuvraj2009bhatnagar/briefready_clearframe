from backend.app.models import Brief, ChatTurn, VoicePatch
from backend.app.sample import SAMPLE_BRIEF
from backend.app.voice_logic import build_corpus, local_voice_turn, verify_patches


def sample_brief() -> Brief:
    return Brief.model_validate(SAMPLE_BRIEF)


def test_critical_value_triggers_readback_before_patch():
    brief = sample_brief()
    response = local_voice_turn(brief, [], "three pages")
    assert response.patches == []
    assert "just to confirm" in response.reply.lower()


def test_affirmation_after_readback_resolves_with_exact_quote():
    brief = sample_brief()
    first = local_voice_turn(brief, [], "three pages")
    history = [
        ChatTurn(role="user", content="three pages"),
        ChatTurn(role="assistant", content=first.reply),
    ]
    second = local_voice_turn(brief, history, "yes")
    assert len(second.patches) == 1
    assert second.patches[0].op == "resolve"
    assert second.patches[0].quote == "three pages"


def test_vague_answer_keeps_item_unclear_with_refine():
    brief = sample_brief()
    response = local_voice_turn(brief, [], "something modern and clean")
    assert len(response.patches) == 1
    assert response.patches[0].op == "refine"
    assert response.patches[0].quote == "something modern and clean"


def test_defer_marks_item_deferred():
    brief = sample_brief()
    response = local_voice_turn(brief, [], "I don't know, decide later")
    assert len(response.patches) == 1
    assert response.patches[0].op == "defer"
    assert "deferred" in response.patches[0].text.lower()


def test_verify_patches_rejects_invented_quote():
    brief = sample_brief()
    corpus = build_corpus(brief, [], "three pages")
    bad = VoicePatch(op="resolve", item_id="m1", text="Five pages", quote="five pages")
    valid, rejected = verify_patches([bad], corpus, brief)
    assert valid == []
    assert rejected is True


def test_stop_phrase_ends_session_without_patches():
    brief = sample_brief()
    response = local_voice_turn(brief, [], "that's all, stop")
    assert response.done is True
    assert response.patches == []
