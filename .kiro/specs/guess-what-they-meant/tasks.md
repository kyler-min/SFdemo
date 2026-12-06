# Implementation Plan: Guess What They Meant

## Overview

Build a local, offline IVR ASR autocorrection guessing game. A Python FastAPI backend (`backend/`) loads the CSV, serves spoiler-free questions and precomputed reveals, and serves the frontend as static files. The frontend is plain HTML, CSS and vanilla JavaScript in `backend/static/`, with no Node.js, no npm, no build step, no CDN and no third-party code. Confetti uses the canvas API and sounds use the Web Audio API. The only Python packages are fastapi, uvicorn and pytest (plus httpx, which FastAPI's TestClient requires). All tests are pytest example tests. Frontend behavior that pytest cannot reach is covered by pytest checks that the static files are served and by manual demo checks. The seven top-level tasks mirror `PLAN.md`. Target environment is Windows/PowerShell.

## Tasks

- [x] 1. Backend skeleton and CSV loader
  - [x] 1.1 Scaffold the backend project and data models
    - Create `backend/` with `app/__init__.py`, `app/models.py`, `requirements.txt` (pinned fastapi, uvicorn, pydantic, pytest, httpx and, at this point, hypothesis) and `tests/`
    - Define `Phonetic`, `Step`, `Round`, `QuestionOut`, `RevealOut` as in the design
    - _Requirements: 1.1, 8.3_

  - [x] 1.2 Trim requirements.txt and extend the models
    - Remove `hypothesis` from `backend/requirements.txt`, leaving only fastapi, uvicorn, pytest and httpx with exact pins (pydantic comes with FastAPI, so drop its separate pin if it conflicts)
    - Add an optional `badge: str | None = None` field to `Step` in `backend/app/models.py`
    - Add `usefulness: str` and `impact: str` fields to `RevealOut`
    - _Requirements: 3.8, 7.8, 8.3_

  - [x] 1.3 Implement the CSV loader and `/health`
    - Write `app/loader.py` with `load_rounds`, `normalize_header`, `normalize_value`, `split_phonetic`, `split_clues`
    - Use the `csv` module; map `Explaination` to `explanation`; replace `Businesss`; trim; blank becomes empty string; split phonetic on newlines; split clues on commas; set `trick`; assign 1-based ids
    - Create `app/main.py` with the FastAPI app (no CORS middleware), load the CSV at startup, fail with a clear message naming a missing path, and add `GET /health` returning status and round count
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 2.6, 3.11_

  - [x] 1.4 Write pytest tests for the loader
    - Cover multi-line fields, blank and whitespace-only fields, header and value typo normalization, phonetic split (two lines, one line, none), clue split, trick detection, stable unique ids across two loads, the real CSV row count, the missing-file error, and `/health`
    - Use `pytest.mark.parametrize` over fixed examples and a temporary CSV file written with `tmp_path`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 2.6_

- [x] 2. Game API
  - [x] 2.1 Implement reasoning steps and the question/reveal endpoints
    - Add `build_steps` to `app/loader.py` following the fixed order and conditional rules; the verdict step carries the classification in `badge`
    - Add `GET /api/rounds/next?exclude=` returning only id, prompt, utterance, trick, or `{"done": true}`; reject non-integer exclude values with 422
    - Add `GET /api/rounds/{id}/reveal` returning `RevealOut` including usefulness and impact, with 404 for unknown ids; trick rounds use the verdict text "Even our AI wasn't sure"
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 7.8_

  - [x] 2.2 Write pytest tests for the Game API
    - Using FastAPI `TestClient`: question has exactly the keys id, prompt, utterance, trick; exclusion works; pool-empty returns `done`; 404 for an unknown id; 422 for a bad `exclude`; no `access-control-allow-origin` header
    - For every Round of the real CSV, check that steps are in order, end in exactly one verdict step, include phonetic, clues, fixed_term and actual_intent only when the source field is non-blank, and that trick rounds have the verdict text "Even our AI wasn't sure"
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.11, 7.8_

- [x] 3. Plain-JS core game loop
  - [x] 3.1 Replace the old frontend with the static page skeleton
    - Delete the obsolete `frontend/` folder entirely (Vite/React app, package.json, node_modules if present)
    - Create `backend/static/index.html` and `backend/static/css/style.css` with sections for intro, question, reveal, judge and final, a guess input, a reveal button, judge buttons and an error area with a retry button; no external URLs
    - In `app/main.py`, call `mimetypes.add_type("application/javascript", ".js")`, mount `backend/static/` at `/static`, and serve `index.html` at `GET /`
    - _Requirements: 3.11, 4.2, 6.8, 7.1, 8.2, 8.4_

  - [x] 3.2 Implement the pure game logic module
    - Write `backend/static/js/game.js` as an ES module with no DOM, network or audio access: `initialState`, `reduce`, `showFlame`, `computeStats`
    - Handle actions `START`, `QUESTION_LOADED`, `POOL_EMPTY`, `SET_GUESS`, `REVEAL_REQUESTED`, `REVEAL_LOADED`, `REVEAL_DONE`, `JUDGE`, `RESTART`; keep score, streak, best streak, round number, used ids and played rounds in memory; default `totalRounds` to 8; move to final after the configured number of judgments
    - `computeStats` counts usefulness and impact values across played rounds
    - _Requirements: 4.1, 4.5, 4.6, 4.7, 4.9, 4.12, 4.13, 6.5, 7.2, 7.3, 7.4, 7.6, 7.7_

  - [x] 3.3 Build the basic game loop in the page
    - Write `js/api.js` (`fetchNext`, `fetchReveal`), a basic `js/ui.js` that renders the question, a plain reveal display and the scoreboard with `textContent`, and `js/main.js` that wires events, applies `reduce` and drives the phases
    - Send used ids as `exclude`; show an error message with a retry button on request failure without changing score; show no answer field before the reveal; never send the guess text to the server
    - Load scripts with `<script type="module" src="/static/js/main.js">`
    - _Requirements: 4.2, 4.3, 4.4, 4.8, 4.10, 4.11, 4.12, 4.13_

  - [x] 3.4 Write pytest checks for the static frontend
    - `GET /` returns the HTML page; `/static/js/game.js`, `api.js`, `ui.js`, `main.js` and `/static/css/style.css` return 200 with a JavaScript or CSS content type; the `frontend/` folder no longer exists
    - Assert `index.html`, the JS files and the CSS file contain no `http://` or `https://` URLs and that `index.html` loads `main.js` as a module
    - _Requirements: 3.11, 6.8, 8.2, 8.4_

- [x] 4. Animated reasoning reveal and Trick Rounds
  - [x] 4.1 Implement the animated reveal in ui.js
    - Add `playReveal(steps, onDone)` that animates steps in received order: typewriter text for utterance, fixed term and actual intent; chips that pop in for clues (CSS animation); the animated "heard → meant" arrow; a verdict badge for KEEP, FIX or UNSURE with the explanation text
    - Add a skip animation control that shows all steps immediately; call `onDone` when finished or skipped so main.js dispatches `REVEAL_DONE`
    - Add the animation styles to `style.css`
    - _Requirements: 4.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.8_

  - [x] 4.2 Handle Trick Rounds and missing fields in the reveal
    - Render the trick ending "Even our AI wasn't sure" with no Fixed Term or Actual Intent
    - Render only the steps received, with no placeholder gaps
    - _Requirements: 5.6, 5.7_

  - [x] 4.3 Write pytest tests for the reveal data behind the animation
    - With the real CSV, find a FIX row (`checked my care` → `customer care`), a KEEP row with a blank Fixed Term, and a trick row; assert each reveal has the expected steps, badge and verdict text
    - Assert the reveal JSON for a row with a phonetic pair contains `heard` and `meant`
    - _Requirements: 3.3, 3.4, 3.6, 3.8, 3.9, 5.2, 5.6, 5.7_

- [x] 5. Game show look and feel
  - [x] 5.1 Add the Mascot and visual styling
    - Add the Robo-Operator mascot (CSS and inline markup only) with quips that change by Phase, for example "Our ASR heard THAT?!"
    - Style the IVR prompt as a retro phone speech bubble and the utterance with a CSS glitch effect using system fonts and pseudo-elements
    - _Requirements: 6.1, 6.2, 6.8_

  - [x] 5.2 Add effects, streak flame, mute and big-screen mode
    - Write `js/effects.js`: `confetti()` drawing particles on a full-screen `<canvas>` with `requestAnimationFrame`, `trumpet()` and `sadTrombone()` built from Web Audio oscillators, `setMuted()`; create the audio context lazily on the first click and ignore audio errors
    - Trigger confetti and trumpet on Right, and the sad trombone sound and animation on Wrong
    - Show a streak flame next to the score when `showFlame(streak)` is true
    - Add a mute toggle and a big-screen mode toggle (a CSS class with projector-scale fonts)
    - _Requirements: 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_

  - [x] 5.3 Write pytest checks for the effects and styling assets
    - Assert `effects.js` is served, uses `getContext("2d")` and `AudioContext`, and contains no `.mp3`, `.wav`, `.ogg` or `@font-face` references
    - Assert `style.css` defines the big-screen class and `index.html` contains the mute toggle, big-screen toggle, canvas element and mascot
    - Manual demo checks: confetti and trumpet on Right, sad trombone on Wrong, mute silences sound, flame appears at streak 2, big-screen mode is readable on a projector
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6, 6.7, 6.8_

- [ ] 6. Intro and final screens
  - [x] 6.1 Implement the intro screen and round-count configuration
    - Add the intro section with the title, a Start button and a round-count input that defaults to 8 and feeds the `START` action
    - Show the intro screen when the page loads
    - _Requirements: 7.1, 7.2, 7.3_

  - [x] 6.2 Implement the final screen and statistics
    - Render the final score, best streak, a short "What this means for IVR" takeaway, at least one usefulness or impact statistic from `computeStats`, and a restart button wired to `RESTART`
    - Record the usefulness and impact of each revealed round in `played` when judging
    - _Requirements: 7.4, 7.5, 7.6, 7.7_

  - [~] 6.3 Write pytest checks for the intro and final screens
    - Assert `index.html` contains the title, a Start button, a round-count input with default value 8, the final-screen section with the "What this means for IVR" text and a restart button
    - Assert every reveal for the real CSV carries `usefulness` and `impact` keys
    - Manual demo check: a full run from intro to final screen and back to the intro, with score, best streak and a statistic shown
    - _Requirements: 7.1, 7.2, 7.5, 7.6, 7.7, 7.8_

- [ ] 7. Packaging and run instructions
  - [~] 7.1 Add the run script and README
    - Write `run.ps1` that creates or reuses `.venv`, runs `pip install -r backend/requirements.txt` and starts uvicorn on port 8000; it does no Node, npm or build step
    - Write `README.md` covering `run.ps1`, the pytest command and the manual demo checklist
    - _Requirements: 8.1, 8.3, 8.5, 8.6_

  - [~] 7.2 Write the packaging smoke test
    - Assert `backend/requirements.txt` lists only fastapi, uvicorn, pytest and httpx with exact `==` pins and no hypothesis; assert no `package.json` or `node_modules` exists in the repository; assert `GET /` returns the page and `/health` and `/api/rounds/next` respond from the same app
    - _Requirements: 8.2, 8.3, 8.4_

- [~] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- All tests are required and none are marked optional.
- No property-based tests are used. Hypothesis and fast-check are not part of the stack.
- Frontend JavaScript is not unit tested because Node.js is not used. `game.js` stays pure, pytest checks verify the static files, and animations, sound and big-screen mode are verified through manual demo checks.
- Each task references specific requirements for traceability.
- The workflow only creates the plan. Open this file and click "Start task" to begin implementation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["1.4", "2.1"] },
    { "id": 3, "tasks": ["2.2", "3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3"] },
    { "id": 6, "tasks": ["3.4", "4.1"] },
    { "id": 7, "tasks": ["4.2"] },
    { "id": 8, "tasks": ["4.3", "5.1"] },
    { "id": 9, "tasks": ["5.2"] },
    { "id": 10, "tasks": ["5.3", "6.1"] },
    { "id": 11, "tasks": ["6.2"] },
    { "id": 12, "tasks": ["6.3", "7.1"] },
    { "id": 13, "tasks": ["7.2"] },
    { "id": 14, "tasks": ["8"] }
  ]
}
```
