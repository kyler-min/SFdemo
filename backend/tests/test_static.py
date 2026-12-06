"""Checks for the static frontend served by the FastAPI app."""
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

BACKEND = Path(__file__).resolve().parents[1]
STATIC = BACKEND / "static"
JS_FILES = ["game.js", "api.js", "ui.js", "main.js"]
URL_RE = re.compile(r"https?://", re.IGNORECASE)

client = TestClient(app)


def test_root_returns_html_page():
    r = client.get("/")
    assert r.status_code == 200
    assert "text/html" in r.headers["content-type"]
    assert "<html" in r.text.lower()


@pytest.mark.parametrize("name", JS_FILES)
def test_js_served_with_javascript_type(name):
    r = client.get(f"/static/js/{name}")
    assert r.status_code == 200
    assert "javascript" in r.headers["content-type"]


def test_css_served_with_css_type():
    r = client.get("/static/css/style.css")
    assert r.status_code == 200
    assert "text/css" in r.headers["content-type"]


def test_old_frontend_folder_removed():
    assert not (BACKEND.parent / "frontend").exists()


@pytest.mark.parametrize(
    "path",
    [STATIC / "index.html", STATIC / "css" / "style.css"]
    + [STATIC / "js" / n for n in JS_FILES],
    ids=lambda p: p.name,
)
def test_no_external_urls(path):
    text = path.read_text(encoding="utf-8")
    assert not URL_RE.search(text), f"external URL found in {path.name}"


def test_index_loads_main_js_as_module():
    html = (STATIC / "index.html").read_text(encoding="utf-8")
    assert re.search(
        r'<script[^>]*type="module"[^>]*src="[^"]*main\.js"|'
        r'<script[^>]*src="[^"]*main\.js"[^>]*type="module"',
        html,
    )
