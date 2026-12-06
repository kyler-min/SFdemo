"""CSV loader and normalizer for the Guess What They Meant backend."""
import csv
from pathlib import Path

from .models import Phonetic, Round, Step

_FIELD_BY_HEADER = {
    "prompt": "prompt",
    "utterance": "utterance",
    "asr error likely": "asr_error_likely",
    "classification": "classification",
    "fixed term": "fixed_term",
    "actual intent": "actual_intent",
    "explanation": "explanation",
    "context support": "context_support",
    "phonetic bridge": "phonetic_bridge",
    "non phonetic bridge": "non_phonetic_bridge",
    "asr correction usefulness": "usefulness",
    "asr correction impact": "impact",
    "performance on real ivr agents": "real_ivr_performance",
}


def normalize_header(name: str) -> str:
    """Map a CSV header to its field name, fixing the `Explaination` typo."""
    key = " ".join(name.replace("Explaination", "Explanation").split()).lower()
    return _FIELD_BY_HEADER.get(key, key.replace(" ", "_"))


def normalize_value(text: str | None) -> str:
    """Trim a cell and fix the `Businesss` typo. Blank cells become ''."""
    if text is None:
        return ""
    return text.replace("Businesss", "Business").strip()


def split_phonetic(text: str) -> Phonetic | None:
    """Return (heard, meant) from the first two non-blank lines, else None."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) < 2:
        return None
    return Phonetic(heard=lines[0], meant=lines[1])


def split_clues(text: str) -> list[str]:
    """Split a Context Support cell on commas into trimmed, non-empty clues."""
    return [c.strip() for c in text.split(",") if c.strip()]


TRICK_VERDICT = "Even our AI wasn't sure"


def build_steps(round: Round) -> list[Step]:
    """Build the ordered reasoning steps from CSV fields only."""
    steps = [Step(kind="utterance", text=round.utterance)]
    if round.phonetic is not None:
        steps.append(
            Step(
                kind="phonetic",
                text=f"{round.phonetic.heard} → {round.phonetic.meant}",
                items=[round.phonetic.heard, round.phonetic.meant],
            )
        )
    if round.clues:
        steps.append(Step(kind="clues", items=list(round.clues)))
    if round.fixed_term:
        steps.append(Step(kind="fixed_term", text=round.fixed_term))
    if round.actual_intent:
        steps.append(Step(kind="actual_intent", text=round.actual_intent))
    steps.append(
        Step(
            kind="verdict",
            text=TRICK_VERDICT if round.trick else round.explanation,
            badge=round.classification,
        )
    )
    return steps


def load_rounds(path: Path) -> list[Round]:
    """Parse the CSV at `path` into Rounds with 1-based ids."""
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError(f"CSV file not found: {path}")
    rounds: list[Round] = []
    with path.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        headers = [normalize_header(h) for h in next(reader, [])]
        for row in reader:
            if not any(cell.strip() for cell in row):
                continue
            cells = {
                h: normalize_value(row[i]) if i < len(row) else ""
                for i, h in enumerate(headers)
            }
            fixed_term = cells.get("fixed_term", "")
            actual_intent = cells.get("actual_intent", "")
            classification = cells.get("classification", "").upper()
            if classification not in ("KEEP", "FIX", "UNSURE"):
                classification = ""
            rounds.append(
                Round(
                    id=len(rounds) + 1,
                    prompt=cells.get("prompt", ""),
                    utterance=cells.get("utterance", ""),
                    asr_error_likely=cells.get("asr_error_likely", ""),
                    classification=classification,
                    fixed_term=fixed_term,
                    actual_intent=actual_intent,
                    explanation=cells.get("explanation", ""),
                    clues=split_clues(cells.get("context_support", "")),
                    phonetic=split_phonetic(cells.get("phonetic_bridge", "")),
                    non_phonetic_bridge=cells.get("non_phonetic_bridge", ""),
                    usefulness=cells.get("usefulness", ""),
                    impact=cells.get("impact", ""),
                    real_ivr_performance=cells.get("real_ivr_performance", ""),
                    trick=fixed_term == "" and actual_intent == "",
                )
            )
    return rounds
