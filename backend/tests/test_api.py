"""Tests for the Game API (Requirements 2.x, 3.x, 7.8)."""
from fastapi.testclient import TestClient

from app.loader import TRICK_VERDICT
from app.main import ROUNDS, app

client = TestClient(app)
ALL_IDS = [r.id for r in ROUNDS]


def test_question_has_exactly_expected_keys():
    for _ in range(20):
        body = client.get("/api/rounds/next").json()
        assert set(body) == {"id", "prompt", "utterance", "trick"}


def test_exclusion_works():
    excluded = ALL_IDS[1:]
    for _ in range(10):
        body = client.get("/api/rounds/next", params={"exclude": ",".join(map(str, excluded))}).json()
        assert body["id"] == ALL_IDS[0]


def test_empty_pool_returns_done():
    r = client.get("/api/rounds/next", params={"exclude": ",".join(map(str, ALL_IDS))})
    assert r.status_code == 200
    assert r.json() == {"done": True}


def test_unknown_id_is_404():
    assert client.get("/api/rounds/999999/reveal").status_code == 404


def test_bad_exclude_is_422():
    assert client.get("/api/rounds/next", params={"exclude": "1,abc"}).status_code == 422


def test_no_cors_header():
    r = client.get("/api/rounds/next", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in r.headers
    r = client.get("/api/rounds/1/reveal", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in r.headers


def test_reveal_steps_for_every_round():
    order = ["utterance", "phonetic", "clues", "fixed_term", "actual_intent", "verdict"]
    for rnd in ROUNDS:
        r = client.get(f"/api/rounds/{rnd.id}/reveal")
        assert r.status_code == 200
        steps = r.json()["steps"]
        kinds = [s["kind"] for s in steps]
        idx = [order.index(k) for k in kinds]
        assert idx == sorted(idx) and len(set(kinds)) == len(kinds), rnd.id
        assert kinds[0] == "utterance"
        assert kinds[-1] == "verdict" and kinds.count("verdict") == 1
        assert ("phonetic" in kinds) == (rnd.phonetic is not None)
        assert ("clues" in kinds) == bool(rnd.clues)
        assert ("fixed_term" in kinds) == bool(rnd.fixed_term)
        assert ("actual_intent" in kinds) == bool(rnd.actual_intent)
        if rnd.trick:
            assert steps[-1]["text"] == TRICK_VERDICT == "Even our AI wasn't sure"
