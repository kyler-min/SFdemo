"""Checks for the effects module and styling assets (Requirements 6.x).

Manual demo checklist (cannot be automated, run in a real browser):
  [ ] Guessed Right: confetti falls on the canvas and a trumpet plays (6.3)
  [ ] Guessed Wrong: sad trombone plays and the womp animation shows (6.4)
  [ ] Mute toggle: no sound plays while muted, sound returns when unmuted (6.7)
  [ ] Streak of 2 or more: the flame appears next to the score (6.5)
  [ ] Big-screen toggle: text is readable from the back of the room on a
      projector (6.6)
  [ ] Offline: with the network disabled, the page, sounds and fonts all work (6.8)
"""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

STATIC = Path(__file__).resolve().parents[1] / "static"
client = TestClient(app)


def _html() -> str:
    return (STATIC / "index.html").read_text(encoding="utf-8")


def test_effects_js_is_served():
    r = client.get("/static/js/effects.js")
    assert r.status_code == 200
    assert "javascript" in r.headers["content-type"]


def test_effects_uses_canvas_and_web_audio():
    text = client.get("/static/js/effects.js").text
    assert 'getContext("2d")' in text
    assert "AudioContext" in text


def test_effects_has_no_sound_or_font_file_references():
    text = client.get("/static/js/effects.js").text.lower()
    for banned in (".mp3", ".wav", ".ogg", "@font-face"):
        assert banned not in text, banned


def test_style_defines_bigscreen_class():
    css = (STATIC / "css" / "style.css").read_text(encoding="utf-8")
    assert re.search(r"\.bigscreen\b", css)
    assert "@font-face" not in css


def test_index_has_toggles_canvas_and_mascot():
    html = _html()
    for element_id in ("mute-toggle", "bigscreen-toggle", "mascot"):
        assert re.search(rf'id="{element_id}"', html), element_id
    assert re.search(r"<canvas\b[^>]*id=\"confetti-canvas\"", html)
