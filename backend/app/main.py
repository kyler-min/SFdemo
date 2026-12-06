"""FastAPI app for Guess What They Meant. No CORS middleware: same origin only."""
import mimetypes
import random
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .loader import build_steps, load_rounds
from .models import QuestionOut, RevealOut, Round

CSV_PATH = Path(__file__).resolve().parents[2] / "XCom Data Set For Publish - Examples.csv"

try:
    ROUNDS: list[Round] = load_rounds(CSV_PATH)
except FileNotFoundError as exc:
    sys.exit(f"Cannot start: {exc}")

STATIC_DIR = Path(__file__).resolve().parents[1] / "static"

# Windows may map .js to text/plain, which browsers reject for module scripts.
mimetypes.add_type("application/javascript", ".js")

app = FastAPI(title="Guess What They Meant")


@app.middleware("http")
async def no_browser_cache(request, call_next):
    """Make the browser re-check the page and its JS/CSS on every load, so edits show up."""
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response


def _parse_exclude(raw: str | None) -> set[int]:
    if raw is None or not raw.strip():
        return set()
    try:
        return {int(part.strip()) for part in raw.split(",") if part.strip()}
    except ValueError:
        raise HTTPException(status_code=422, detail="exclude must be comma-separated integers")


@app.get("/api/rounds/next")
def next_round(exclude: str | None = None) -> dict:
    excluded = _parse_exclude(exclude)
    pool = [r for r in ROUNDS if r.id not in excluded]
    if not pool:
        return {"done": True}
    r = random.choice(pool)
    return QuestionOut(id=r.id, prompt=r.prompt, utterance=r.utterance, trick=r.trick).model_dump()


@app.get("/api/rounds/{round_id}/reveal", response_model=RevealOut)
def reveal(round_id: int) -> RevealOut:
    r = next((x for x in ROUNDS if x.id == round_id), None)
    if r is None:
        raise HTTPException(status_code=404, detail=f"Round {round_id} not found")
    return RevealOut(
        id=r.id,
        fixed_term=r.fixed_term,
        actual_intent=r.actual_intent,
        classification=r.classification,
        explanation=r.explanation,
        phonetic=r.phonetic,
        clues=r.clues,
        trick=r.trick,
        usefulness=r.usefulness,
        impact=r.impact,
        steps=build_steps(r),
    )


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "rounds": len(ROUNDS)}


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
