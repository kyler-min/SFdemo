"""Reveal data behind the animation, using the real CSV (Requirements 3.3, 3.4, 3.6, 3.8, 3.9, 5.2, 5.6, 5.7)."""
from fastapi.testclient import TestClient

from app.main import ROUNDS, app

client = TestClient(app)


def _reveal_for(utterance: str, **match) -> dict:
    """Find a round by utterance text (and optional attribute filters) and fetch its reveal."""
    for r in ROUNDS:
        if r.utterance == utterance and all(getattr(r, k) == v for k, v in match.items()):
            resp = client.get(f"/api/rounds/{r.id}/reveal")
            assert resp.status_code == 200
            return resp.json()
    raise AssertionError(f"no round with utterance {utterance!r}")


def _kinds(body: dict) -> list[str]:
    return [s["kind"] for s in body["steps"]]


def test_fix_row_checked_my_care():
    body = _reveal_for("checked my care")
    assert body["classification"] == "FIX"
    assert body["fixed_term"] == "customer care"
    assert _kinds(body) == [
        "utterance", "phonetic", "clues", "fixed_term", "actual_intent", "verdict",
    ]
    steps = {s["kind"]: s for s in body["steps"]}
    assert steps["fixed_term"]["text"] == "customer care"
    assert steps["actual_intent"]["text"] == body["actual_intent"] != ""
    verdict = body["steps"][-1]
    assert verdict["badge"] == "FIX"
    assert verdict["text"] == body["explanation"] != ""
    assert not body["trick"]


def test_keep_row_with_blank_fixed_term():
    body = _reveal_for("Mobile", classification="KEEP", fixed_term="")
    assert body["fixed_term"] == ""
    assert body["actual_intent"] != ""
    assert not body["trick"]
    kinds = _kinds(body)
    assert "fixed_term" not in kinds
    assert kinds == ["utterance", "clues", "actual_intent", "verdict"]
    verdict = body["steps"][-1]
    assert verdict["badge"] == "KEEP"
    assert verdict["text"] == body["explanation"]


def test_trick_row():
    body = _reveal_for("yes no repeat")
    assert body["trick"] is True
    assert body["fixed_term"] == "" and body["actual_intent"] == ""
    kinds = _kinds(body)
    assert "fixed_term" not in kinds and "actual_intent" not in kinds
    assert kinds[0] == "utterance" and kinds[-1] == "verdict"
    assert kinds.count("verdict") == 1
    verdict = body["steps"][-1]
    assert verdict["text"] == "Even our AI wasn't sure"
    assert verdict["badge"] == body["classification"] == "UNSURE"


def test_phonetic_pair_has_heard_and_meant():
    body = _reveal_for("checked my care")
    assert set(body["phonetic"]) == {"heard", "meant"}
    assert body["phonetic"]["heard"] == "checked my care"
    assert body["phonetic"]["meant"]
    step = next(s for s in body["steps"] if s["kind"] == "phonetic")
    assert step["items"] == [body["phonetic"]["heard"], body["phonetic"]["meant"]]
    assert step["text"] == f'{body["phonetic"]["heard"]} → {body["phonetic"]["meant"]}'


def test_no_phonetic_pair_means_null_and_no_step():
    body = _reveal_for("Mobile", classification="KEEP", fixed_term="")
    assert body["phonetic"] is None
    assert "phonetic" not in _kinds(body)
