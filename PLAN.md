# Implementation Plan: "Guess What They Meant" (IVR ASR Autocorrection Demo)

**Problem statement:** Science-fair game built on `XCom Data Set For Publish - Examples.csv`. The audience sees an IVR prompt and a garbled ASR utterance and types a guess at what the caller meant. The presenter then reveals the Fixed Term and Actual Intent, with an animated walkthrough of how AI used the other CSV fields to reason it out. The presenter clicks "Guessed Right" or "Guessed Wrong". The app does NOT judge.

## Requirements
- Backend: Python with ONLY `fastapi`, `uvicorn` and `pytest`. `httpx` is listed only because FastAPI's `TestClient` requires it. Pydantic ships with FastAPI. No Hypothesis.
- Frontend: plain HTML, CSS and vanilla JavaScript in `backend/static/`, served by FastAPI. No React, Vite, Node.js, npm, CDN or third-party JS/CSS. No build step.
- Confetti is drawn on an HTML `<canvas>`. Trumpet and sad trombone sounds are generated with the Web Audio API (no sound files). Fonts are system fonts, and the glitchy utterance look is made with CSS.
- Same origin: no CORS and no dev proxy. `run.ps1` only creates or reuses a Python venv, pip installs the requirements and starts uvicorn on port 8000.
- Windows/PowerShell, all local, works offline.
- Theme: funny game show, "Guess What They Meant".
- Judging is manual via two buttons. No embeddings or similarity scoring.
- Reasoning reveal is precomputed from CSV fields only. No live LLM.
- Trick Rounds: rows with no Fixed Term AND no Actual Intent (UNSURE rows) appear as Trick Rounds. The reveal says "Even our AI wasn't sure".
- Score and streak are kept in the browser.
- Tests: pytest only, using example tests. No property-based tests. Game logic (state transitions, stats) lives in a small pure-JS module, `backend/static/js/game.js`. Because Node.js is not used, the frontend is verified by pytest checks that the static page, JS and CSS are served and the API works, plus manual demo checks for animations, sound and big-screen mode.

## Background (CSV findings)
- 13 columns: Prompt, Utterance, Asr Error Likely, Classification, Fixed Term, Actual Intent, Explaination, Context Support, Phonetic Bridge, Non Phonetic Bridge, ASR Correction Usefulness, ASR Correction Impact, Performance On Real IVR Agents.
- Typos exist (`Explaination` header, `General Businesss` in values). Normalize them.
- Fields contain embedded newlines and quotes. Use Python's `csv` module.
- Phonetic Bridge is usually two lines, "heard" then "meant" (e.g. `tear / tier`, `fault some / Folson`). Show as a "heard → meant" chip.
- Context Support is a comma-separated list (Conversation Trajectory, Common Sense, Business Terms, etc.). Each item becomes one "AI clue".
- Classification is KEEP, FIX or UNSURE and drives the verdict badge.
- Some rows have blank Fixed Term, Actual Intent or Explanation. The loader and UI must handle blanks.
- Spoiler risk: the question endpoint must NOT send answer fields.

## Design
CSV -> loader/normalizer -> FastAPI, which also serves `backend/static/`.
- `GET /api/rounds/next` returns prompt and utterance only.
- `GET /api/rounds/{id}/reveal` returns the answers, usefulness and impact, and the ordered reasoning steps (the verdict step carries a `badge`).
- The page shows the question, then the reveal, then the presenter clicks Right or Wrong, which updates the score and streak in the browser.

Frontend files in `backend/static/`: `index.html`, `css/style.css`, `js/game.js` (pure logic), `js/api.js`, `js/effects.js` (canvas confetti, Web Audio), `js/ui.js` (rendering, reveal animation), `js/main.js` (wiring). Scripts load as native ES modules. `main.py` registers the `.js` MIME type so Windows serves scripts correctly.

Game phases: intro, question, guessing, reveal (animated), judge, next round, final screen.

Reveal sequence (each step animates in): 1) garbled utterance, 2) phonetic bridge "heard → meant", 3) context clues as chips, 4) Fixed Term, 5) Actual Intent, 6) verdict badge (KEEP/FIX/UNSURE) with the Explanation text.

## Tasks

- [ ] **Task 1: Backend skeleton and CSV loader**
  - Objective: Parse the CSV into clean round objects.
  - Guidance: `backend/` with FastAPI (scaffold and models already done). Remove `hypothesis` from `requirements.txt` and add an optional `badge` to `Step`, plus `usefulness` and `impact` on `RevealOut`. Use the `csv` module and normalize the header typos. Split Phonetic Bridge on newlines and Context Support on commas. Trim blanks. Mark a row `trick=True` when both Fixed Term and Actual Intent are empty. Assign a stable id. No CORS.
  - Tests: pytest for multi-line fields, blank fields, trick detection, and the row count.
  - Demo: `/health` shows "N rounds loaded".

- [ ] **Task 2: Game API**
  - Objective: Serve questions without spoilers, and reveals separately.
  - Guidance: `GET /api/rounds/next?exclude=1,2,3` returns a random round with only id, prompt, utterance and the trick flag. `GET /api/rounds/{id}/reveal` returns fixed term, actual intent, classification, explanation, the phonetic pair, context clues, usefulness, impact and an ordered list of reasoning steps. Return a clean "no more rounds" response when the pool is empty.
  - Tests: The question response contains no answer fields. The reveal steps are ordered and tolerate blanks, checked across every row of the real CSV. Exclusion works. There is no CORS header.
  - Demo: Open `/docs` and see a question, then its reveal.

- [ ] **Task 3: Plain-JS core game loop**
  - Objective: Play a plain but complete game.
  - Guidance: Delete the obsolete Vite/React `frontend/` folder. Create `backend/static/` with the page, CSS and the pure `game.js` state module (reducer-style `reduce`, `computeStats`, `showFlame`). Mount static files in FastAPI and serve `index.html` at `/`. Show the prompt and utterance, a guess input, a reveal button, then "Guessed Right" and "Guessed Wrong" buttons. Keep score, streak and round number. Track used round ids to avoid repeats.
  - Tests: pytest checks that `/` and every JS and CSS file are served with the right content type, that no external URLs appear, and that `frontend/` is gone.
  - Demo: Play several full rounds end to end with a running score.

- [ ] **Task 4: Animated reasoning reveal and Trick Rounds**
  - Objective: Show how the AI reasoned, step by step.
  - Guidance: A reveal animator in `ui.js` (typewriter text, chips popping in with CSS, the phonetic "heard → meant" arrow). Trick Rounds get a different ending: "Even our AI wasn't sure". Handle missing fields gracefully. Add a "skip animation" control for live presenting.
  - Tests: pytest on the reveal data for a FIX row (`checked my care` -> `customer care`), a KEEP row with a blank Fixed Term, and a trick row.
  - Demo: Reveal a FIX row and a trick row.

- [ ] **Task 5: Game show look and feel**
  - Objective: Make it funny and presentable.
  - Guidance: A host mascot ("Robo-Operator", CSS only) with changing quips such as "Our ASR heard THAT?!". Retro phone and speech-bubble styling for the IVR prompt, with the garbled utterance in a CSS glitch effect. Canvas confetti and a Web Audio trumpet on Right, a sad trombone sound and animation on Wrong, and a streak flame. A big-screen mode with large fonts for the projector. Sound effects can be muted.
  - Tests: pytest checks that `effects.js` uses canvas and Web Audio and references no sound or font files, and that the page has the mute and big-screen toggles. Manual demo checks for sound, confetti, mute and projector layout.
  - Demo: The full game with the personality and effects.

- [ ] **Task 6: Intro and final screens**
  - Objective: Give the demo a start and an end.
  - Guidance: An intro screen with the title and a "Start" button. After N rounds (default 8, configurable), show a final scoreboard and a short "What this means for IVR" takeaway. Use the ASR Correction Usefulness and Impact values for a stat or two. Add a restart button.
  - Tests: pytest checks of the page markup and that reveals carry usefulness and impact.
  - Demo: A full run from intro to final screen and back to the start.

- [ ] **Task 7: Packaging and run instructions**
  - Objective: Start everything with one command.
  - Guidance: Write `run.ps1` that creates or reuses a venv, pip installs `backend/requirements.txt` and starts uvicorn on port 8000. No Node, npm or build step. Add a `README.md`. Pin the dependencies.
  - Tests: A smoke test covering `GET /`, `/health` and the API, and that `requirements.txt` lists only fastapi, uvicorn, pytest and httpx.
  - Demo: Run `run.ps1` and play the whole game at http://localhost:8000.
