"""Tests for the CSV loader and /health endpoint."""
import csv
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.loader import (
    load_rounds,
    normalize_header,
    normalize_value,
    split_clues,
    split_phonetic,
)

HEADERS = [
    "Prompt",
    "Utterance",
    "ASR Error Likely",
    "Classification",
    "Fixed Term",
    "Actual Intent",
    "Explaination",
    "Context Support",
    "Phonetic Bridge",
    "Non Phonetic Bridge",
    "ASR Correction Usefulness",
    "ASR Correction Impact",
    "Performance on Real IVR Agents",
]

REAL_CSV = Path(__file__).resolve().parents[2] / "XCom Data Set For Publish - Examples.csv"


def make_row(**kw: str) -> list[str]:
    keys = [
        "prompt", "utterance", "asr", "classification", "fixed", "intent",
        "explanation", "clues", "phonetic", "nonphon", "usefulness", "impact", "perf",
    ]
    return [kw.get(k, "") for k in keys]


def write_csv(path: Path, rows: list[list[str]]) -> Path:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        w.writerows(rows)
    return path


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("Explaination", "explanation"),
        ("  Explanation ", "explanation"),
        ("Fixed Term", "fixed_term"),
        ("ASR Error Likely", "asr_error_likely"),
        ("Phonetic Bridge", "phonetic_bridge"),
    ],
)
def test_normalize_header(raw, expected):
    assert normalize_header(raw) == expected


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("Businesss account", "Business account"),
        ("  padded  ", "padded"),
        ("   ", ""),
        ("", ""),
        (None, ""),
    ],
)
def test_normalize_value(raw, expected):
    assert normalize_value(raw) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        ("sounds like\nmeans", ("sounds like", "means")),
        ("a\n\n  b  \nc", ("a", "b")),
        ("only one line", None),
        ("", None),
        ("  \n  \n", None),
    ],
)
def test_split_phonetic(text, expected):
    result = split_phonetic(text)
    if expected is None:
        assert result is None
    else:
        assert (result.heard, result.meant) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        ("a, b ,c", ["a", "b", "c"]),
        ("a,,  ,b,", ["a", "b"]),
        ("single", ["single"]),
        ("", []),
        ("   ", []),
    ],
)
def test_split_clues(text, expected):
    assert split_clues(text) == expected


def test_load_temp_csv(tmp_path):
    path = write_csv(
        tmp_path / "t.csv",
        [
            make_row(
                prompt="Line one\nline two",
                utterance="hi",
                classification="fix",
                fixed="Business",
                intent="Businesss help",
                explanation="why",
                clues="x, y",
                phonetic="heard\nmeant",
            ),
            make_row(prompt="  ", utterance="   ", fixed="   ", intent=" ", explanation="e"),
            make_row(),  # fully blank row skipped
            make_row(prompt=" ", utterance="\t"),  # whitespace-only row skipped
            make_row(prompt="p", utterance="u", classification="KEEP", fixed="F", intent="I"),
        ],
    )
    rounds = load_rounds(path)
    assert [r.id for r in rounds] == [1, 2, 3]
    first = rounds[0]
    assert first.prompt == "Line one\nline two"
    assert first.classification == "FIX"
    assert first.actual_intent == "Business help"
    assert first.explanation == "why"
    assert first.clues == ["x", "y"]
    assert first.phonetic.heard == "heard" and first.phonetic.meant == "meant"
    assert first.trick is False
    blank = rounds[1]
    assert blank.prompt == "" and blank.utterance == ""
    assert blank.classification == ""
    assert blank.clues == [] and blank.phonetic is None
    assert blank.trick is True
    assert rounds[2].trick is False


@pytest.mark.parametrize(
    "fixed, intent, trick",
    [("", "", True), ("  ", " ", True), ("F", "", False), ("", "I", False), ("F", "I", False)],
)
def test_trick_detection(tmp_path, fixed, intent, trick):
    path = write_csv(tmp_path / "t.csv", [make_row(prompt="p", utterance="u", fixed=fixed, intent=intent)])
    assert load_rounds(path)[0].trick is trick


def test_ids_stable_and_unique(tmp_path):
    rows = [make_row(prompt=f"p{i}", utterance=f"u{i}", fixed="F", intent="I") for i in range(5)]
    path = write_csv(tmp_path / "t.csv", rows)
    a, b = load_rounds(path), load_rounds(path)
    ids = [r.id for r in a]
    assert ids == [r.id for r in b]
    assert len(set(ids)) == len(ids)


def test_real_csv_row_count():
    rounds = load_rounds(REAL_CSV)
    assert len(rounds) == 86
    assert sum(r.trick for r in rounds) == 14
    assert len({r.id for r in rounds}) == 86


def test_missing_file_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_rounds(tmp_path / "nope.csv")


def test_health():
    from app.main import app

    resp = TestClient(app).get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "rounds": 86}
