"""Pydantic data models for the Guess What They Meant backend."""
from typing import Literal

from pydantic import BaseModel


class Phonetic(BaseModel):
    heard: str
    meant: str


class Step(BaseModel):
    kind: Literal["utterance", "phonetic", "clues", "fixed_term", "actual_intent", "verdict"]
    text: str | None = None
    items: list[str] = []
    badge: str | None = None


class Round(BaseModel):
    """Internal normalized CSV row. Never sent to clients as-is."""

    id: int
    prompt: str
    utterance: str
    asr_error_likely: str
    classification: Literal["KEEP", "FIX", "UNSURE", ""]
    fixed_term: str
    actual_intent: str
    explanation: str
    clues: list[str]
    phonetic: Phonetic | None
    non_phonetic_bridge: str
    usefulness: str
    impact: str
    real_ivr_performance: str
    trick: bool


class QuestionOut(BaseModel):
    """Spoiler-free view: id, prompt, utterance, trick only."""

    id: int
    prompt: str
    utterance: str
    trick: bool


class RevealOut(BaseModel):
    id: int
    fixed_term: str
    actual_intent: str
    classification: str
    explanation: str
    phonetic: Phonetic | None
    clues: list[str]
    trick: bool
    usefulness: str
    impact: str
    steps: list[Step]
