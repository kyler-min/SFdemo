# Design Document: Guess What They Meant

## Overview

"Guess What They Meant" is a local, offline science-fair game built on `XCom Data Set For Publish - Examples.csv`. The audience sees an IVR prompt and a garbled ASR utterance and types a guess at what the caller meant. The presenter then reveals the Fixed Term and Actual Intent through an animated walkthrough of how an AI used the other CSV fields to reason it out. The presenter clicks "Guessed Right" or "Guessed Wrong". The app never judges the guess.

A Python FastAPI backend loads and normalizes the CSV, serves two kinds of JSON responses (spoiler-free questions and precomputed reveals) and serves the frontend as static files. The frontend is plain HTML, CSS and vanilla JavaScript in `backend/static/`. It has no framework, no Node.js, no build step, no CDN and no third-party code. Score and streak live in the browser. No LLM, embeddings or similarity scoring are used.

### Stack rules

- Backend: Python with `fastapi`, `uvicorn` and `pytest` only. `httpx` is listed only because FastAPI's `TestClient` requires it. Pydantic ships with FastAPI. No Hypothesis.
- Frontend: HTML, CSS and vanilla JavaScript (ES modules loaded with `<script type="module">`, which browsers run natively). Confetti uses the `<canvas>` API. Sounds are generated with the Web Audio API. Fonts are system fonts, and the glitch look is made with CSS.
- Same origin: FastAPI serves both the API and the static files, so no CORS and no dev proxy.
- Run: `run.ps1` creates or reuses a venv, runs `pip install -r backend/requirements.txt` and starts uvicorn on port 8000.

## Architecture

```mermaid
graph TD
    CSV[XCom CSV] --> Loader[CSV Loader / Normalizer]
    Loader --> Store[In-memory Round Store]
    Store --> API[FastAPI Game API]
    Static[backend/static: html, css, js] --> API
    API -->|GET /api/rounds/next| Main[main.js]
    API -->|GET /api/rounds/id/reveal| Main
    API -->|GET /health| Ops[Health check]
    Main --> Logic[game.js: pure state functions and stats]
    Main --> UI[ui.js: DOM rendering and reveal animation]
    Main --> FX[effects.js: canvas confetti and Web Audio]
    Main --> Api[api.js: fetch wrappers]
```

### Sequence: one round

```mermaid
sequenceDiagram
    participant P as Presenter
    participant UI as Browser page
    participant API as FastAPI
    UI->>API: GET /api/rounds/next?exclude=1,2
    API-->>UI: {id, prompt, utterance, trick}
    P->>UI: Types audience guess, clicks Reveal
    UI->>API: GET /api/rounds/{id}/reveal
    API-->>UI: {fixed_term, actual_intent, classification, explanation, phonetic, clues, usefulness, impact, steps}
    UI->>UI: Animate steps in order (skippable)
    P->>UI: Clicks Guessed Right or Guessed Wrong
    UI->>UI: Update score and streak, mark id used, play effects, advance
```

### Design decisions

- Judging is manual. The guess text is kept only for display and is never sent to the backend or compared to any answer.
- Reasoning steps are built on the server from CSV fields, so the browser only renders an ordered list and works offline.
- Question and reveal are separate endpoints so the question payload can never leak answers.
- Game state is browser-only. The backend is stateless after load.
- Game rules and statistics live in `game.js` as pure functions with no DOM, network or audio access. Node.js is not available, so this module is checked by running the game manually and by pytest checks that the file is served. Keeping it pure keeps the logic small and easy to read.
- Effects use only built-in browser APIs. Sounds are short oscillator sequences (a rising fanfare for Right, a descending slide for Wrong), and confetti is particles drawn on a full-screen canvas with `requestAnimationFrame`.
- Python on Windows can map `.js` to `text/plain` through the registry, which makes browsers reject module scripts. `main.py` calls `mimetypes.add_type("application/javascript", ".js")` before mounting static files.

## Components and Interfaces

### Backend: CSV Loader (`backend/app/loader.py`)

```python
def load_rounds(path: Path) -> list[Round]: ...
def normalize_header(name: str) -> str: ...        # "Explaination" -> "explanation"
def normalize_value(text: str) -> str: ...         # trim, "Businesss" -> "Business"
def split_phonetic(text: str) -> Phonetic | None: ...  # two lines: heard, meant
def split_clues(text: str) -> list[str]: ...       # comma separated
def build_steps(round: Round) -> list[Step]: ...   # ordered reasoning steps
```

**Responsibilities**:
- Use Python's `csv` module so embedded newlines and quotes are handled.
- Normalize header and value typos (`Explaination`, `General Businesss`).
- Treat whitespace-only cells as blank.
- Mark `trick = True` when Fixed Term and Actual Intent are both blank.
- Assign a stable id (row index, 1-based).

### Backend: Game API (`backend/app/main.py`)

```python
GET /health                      -> {"status": "ok", "rounds": N}
GET /api/rounds/next?exclude=1,2 -> QuestionOut | {"done": true}
GET /api/rounds/{id}/reveal      -> RevealOut  (404 for unknown id)
GET /                            -> backend/static/index.html
GET /static/...                  -> css and js files (mounted StaticFiles)
```

**Responsibilities**:
- Return a random round not in `exclude`, with only id, prompt, utterance, trick. Reject non-integer `exclude` values with 422.
- Return `{"done": true}` when the pool is empty.
- Register the `.js` MIME type and mount `backend/static/`.
- Add no CORS middleware.

### Frontend files (`backend/static/`)

| File | Purpose |
|------|---------|
| `index.html` | Page skeleton with sections for intro, question, reveal, judge, final, and the mute and big-screen toggles |
| `css/style.css` | Game-show theme, retro phone speech bubble, CSS glitch effect, chips, badges, flame, big-screen mode |
| `js/game.js` | Pure game logic: `initialState`, `reduce`, `computeStats`, `showFlame` |
| `js/api.js` | `fetchNext(exclude)`, `fetchReveal(id)` using `fetch` |
| `js/effects.js` | `confetti()`, `trumpet()`, `sadTrombone()`, `setMuted()`, using canvas and Web Audio |
| `js/ui.js` | DOM rendering, mascot quips, `playReveal(steps, onDone)` and skip |
| `js/main.js` | Wires events, calls `api.js`, applies `reduce`, calls `ui.js` and `effects.js` |

### Frontend: Game logic (`backend/static/js/game.js`)

```javascript
// Phase: "intro" | "question" | "guessing" | "reveal" | "judge" | "final"
export function initialState(totalRounds = 8) { /* returns GameState */ }

// GameState: { phase, round, reveal, guess, score, streak, bestStreak,
//              roundNumber, totalRounds, usedIds, played }
// Action types: START, QUESTION_LOADED, POOL_EMPTY, SET_GUESS,
//               REVEAL_REQUESTED, REVEAL_LOADED, REVEAL_DONE, JUDGE, RESTART
export function reduce(state, action) { /* returns a new state, never mutates */ }

export function showFlame(streak) { /* streak >= 2 */ }

// Counts of usefulness and impact values across state.played
export function computeStats(played) { /* { usefulness: {value: n}, impact: {value: n} } */ }
```

`played` holds the revealed rounds (usefulness and impact only) added on `JUDGE`.

## Data Models

### Backend (Pydantic, `backend/app/models.py`)

```python
class Phonetic(BaseModel):
    heard: str
    meant: str

class Step(BaseModel):
    kind: Literal["utterance", "phonetic", "clues", "fixed_term", "actual_intent", "verdict"]
    text: str | None = None
    items: list[str] = []
    badge: str | None = None       # verdict only: KEEP, FIX or UNSURE

class Round(BaseModel):         # internal, never sent as-is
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

class QuestionOut(BaseModel):   # id, prompt, utterance, trick only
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
    usefulness: str      # added for the final-screen stats
    impact: str          # added for the final-screen stats
    steps: list[Step]
```

The existing `models.py` lacks `Step.badge`, `RevealOut.usefulness` and `RevealOut.impact`, so task 1.2 adds them.

**Validation Rules**:
- Blank means empty after trimming whitespace.
- Phonetic is present only when the cell has two non-blank lines. Otherwise `None`.
- Clues are trimmed and empty items dropped.
- Classification is one of KEEP, FIX, UNSURE, or empty.

### Reasoning steps (order is fixed)

1. `utterance`: the garbled utterance.
2. `phonetic`: "heard → meant" (omitted when no phonetic pair).
3. `clues`: one chip per Context Support item (omitted when none).
4. `fixed_term`: omitted when blank.
5. `actual_intent`: omitted when blank.
6. `verdict`: classification badge with the explanation text. For trick rounds the text is "Even our AI wasn't sure".

## Algorithmic Pseudocode

### Load rounds

```pascal
ALGORITHM loadRounds(path)
INPUT: path to CSV
OUTPUT: list of Round

BEGIN
  rows <- csvReader(path)
  rounds <- []
  FOR each (index, row) IN rows DO
    r.id <- index + 1
    r.fixed_term <- normalizeValue(row["Fixed Term"])
    r.actual_intent <- normalizeValue(row["Actual Intent"])
    r.explanation <- normalizeValue(row["Explanation"])
    r.phonetic <- splitPhonetic(row["Phonetic Bridge"])
    r.clues <- splitClues(row["Context Support"])
    r.trick <- (r.fixed_term = "" AND r.actual_intent = "")
    rounds.add(r)
  END FOR
  RETURN rounds
END
```

**Preconditions:** CSV file exists and has a header row.
**Postconditions:** One Round per data row; ids unique and stable; trick flag matches the blank rule.
**Loop Invariants:** All previously added rounds have unique ids and normalized fields.

### Next question

```pascal
ALGORITHM nextQuestion(rounds, exclude)
BEGIN
  pool <- [r IN rounds WHERE r.id NOT IN exclude]
  IF pool IS EMPTY THEN RETURN {done: true}
  r <- randomChoice(pool)
  RETURN {id: r.id, prompt: r.prompt, utterance: r.utterance, trick: r.trick}
END
```

**Postconditions:** The result contains exactly the keys id, prompt, utterance, trick; the id is not in `exclude`.

### Build steps

```pascal
ALGORITHM buildSteps(r)
BEGIN
  steps <- [Step(utterance, r.utterance)]
  IF r.phonetic IS NOT NULL THEN steps.add(Step(phonetic, heard -> meant)) END IF
  IF r.clues IS NOT EMPTY THEN steps.add(Step(clues, items = r.clues)) END IF
  IF r.fixed_term != "" THEN steps.add(Step(fixed_term, r.fixed_term)) END IF
  IF r.actual_intent != "" THEN steps.add(Step(actual_intent, r.actual_intent)) END IF
  IF r.trick THEN text <- "Even our AI wasn't sure"
  ELSE text <- r.explanation END IF
  steps.add(Step(verdict, text, badge = r.classification))
  RETURN steps
END
```

**Postconditions:** Steps appear in the fixed kind order; the last step is always `verdict`; no optional step has empty content.

### Judge transition

```pascal
ALGORITHM judge(state, correct)
BEGIN
  IF correct THEN
    score <- score + 1; streak <- streak + 1; bestStreak <- max(bestStreak, streak)
  ELSE
    streak <- 0
  END IF
  usedIds <- usedIds + [round.id]
  played <- played + [{usefulness, impact}]
  IF roundNumber >= totalRounds THEN phase <- "final"
  ELSE roundNumber <- roundNumber + 1; phase <- "question" END IF
END
```

**Postconditions:** `0 <= score <= judged rounds`; `streak <= bestStreak`; used ids contain no duplicates.

## Example Usage

```python
rounds = load_rounds(Path("XCom Data Set For Publish - Examples.csv"))
q = next_question(rounds, exclude=set())          # no answer fields
reveal = build_reveal(rounds[q.id - 1])           # steps ordered
```

```javascript
import { initialState, reduce } from "./game.js";
let s = reduce(initialState(8), { type: "START" });
s = reduce(s, { type: "QUESTION_LOADED", question });
s = reduce(s, { type: "JUDGE", correct: true });  // score 1, streak 1
```

## Error Handling

### Unknown round id
**Condition**: `GET /api/rounds/{id}/reveal` with an id that does not exist.
**Response**: HTTP 404 with a JSON detail message.
**Recovery**: The page shows a retry button and keeps the game state.

### Pool exhausted
**Condition**: All rounds are in `exclude`.
**Response**: `{"done": true}` with HTTP 200.
**Recovery**: The page moves to the final screen.

### Blank CSV fields
**Condition**: Fixed Term, Actual Intent, Explanation, Phonetic Bridge or Context Support is blank.
**Response**: The loader stores empty values; `build_steps` omits the matching steps.
**Recovery**: The UI renders only the steps it receives.

### Backend unreachable
**Condition**: A `fetch` call fails or returns a non-2xx status.
**Response**: The page shows a friendly error with a retry button.
**Recovery**: Retry re-issues the request without changing score.

### Web Audio unavailable or blocked
**Condition**: The browser blocks audio until a user gesture, or lacks Web Audio.
**Response**: `effects.js` creates the audio context lazily on the first click and ignores errors.
**Recovery**: The game continues silently.

### Missing CSV at startup
**Condition**: The CSV path does not exist.
**Response**: The server fails to start with a clear message naming the path.

## Testing Strategy

### Backend tests (pytest only)

- Loader: multi-line fields, blank fields, typo normalization, trick detection, row count of the real CSV, unique ids, phonetic and clue splitting, missing-file error. Where several inputs matter, use `pytest.mark.parametrize` over a fixed set of examples.
- Game API through FastAPI `TestClient`: `/health`; question has exactly the keys id, prompt, utterance, trick; exclusion works; pool-empty response; 422 for a bad `exclude`; 404 for an unknown id; steps are ordered, end in one verdict and omit steps for blank fields, checked across every Round of the real CSV; the trick verdict text; the response carries no CORS header.
- Static serving checks: `GET /` returns the HTML page, and `/static/js/game.js`, `api.js`, `effects.js`, `ui.js`, `main.js` and `/static/css/style.css` return 200 with a JavaScript or CSS content type. A check reads `index.html` and the JS and CSS files and asserts that they contain no `http://` or `https://` URLs (no CDN) and that `backend/requirements.txt` lists only the four allowed packages.
- No property-based tests are used. Important invariants are covered by the example tests above.

### Frontend verification

Node.js is not used, so there is no JavaScript test runner. `game.js` is kept pure so its behavior stays simple and is exercised through the manual demo checks below.

Manual demo checks (documented in `README.md`):
- Play a full game from intro to final screen and restart.
- Check the animated reveal for a FIX row, a KEEP row with a blank Fixed Term and a trick row, and use the skip control.
- Check confetti, trumpet, sad trombone, mute, streak flame, and big-screen mode.
- Check the page with the network disabled.

## Performance Considerations

The CSV is small and is loaded into memory once at startup. Each request is O(n) at most. Confetti runs on one canvas and stops its animation loop when no particles remain.

## Security Considerations

- The question endpoint never returns answer fields (spoiler protection).
- The `exclude` query parameter is parsed as integers only; invalid values return HTTP 422.
- The guess text stays in the browser and is never sent to the server.
- The page inserts server text into the DOM with `textContent`, not `innerHTML`.
- The app is served from one origin and has no CORS configuration. Run uvicorn with the default `127.0.0.1` host.

## Dependencies

- Backend: Python 3.11+, `fastapi`, `uvicorn`, `pytest`, and `httpx` (required only by FastAPI's `TestClient`). Pydantic comes with FastAPI. All versions are pinned in `backend/requirements.txt`. Hypothesis is removed.
- Frontend: none. Only built-in browser features (ES modules, `fetch`, `<canvas>`, Web Audio, CSS).
- No network access is needed at runtime.
