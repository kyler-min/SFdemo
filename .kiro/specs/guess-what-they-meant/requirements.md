# Requirements Document

## Introduction

"Guess What They Meant" is a local, offline science-fair game built on the XCom IVR CSV data set. The audience sees an IVR prompt and a garbled ASR utterance and guesses what the caller meant. The presenter reveals the Fixed Term and Actual Intent through an animated walkthrough of how an AI reasoned from the other CSV fields, then manually marks the guess right or wrong. The app does not judge guesses.

The technology stack is deliberately minimal. The Backend uses only Python with fastapi, uvicorn and pytest (httpx is present only because FastAPI's TestClient requires it, and Pydantic ships with FastAPI). The Frontend is plain HTML, CSS and vanilla JavaScript served as static files by the Backend from `backend/static/`, with no framework, no Node.js, no build step, no CDN and no third-party JavaScript or CSS.

## Glossary

- **Game_App**: The complete application, comprising the Backend and the Frontend.
- **Backend**: The Python FastAPI service that loads the CSV, serves the Game_API and serves the Frontend static files.
- **Frontend**: The plain HTML, CSS and vanilla JavaScript page in `backend/static/` that runs the game in the browser.
- **CSV_Loader**: The Backend component that parses and normalizes the CSV file.
- **Game_API**: The HTTP endpoints exposed by the Backend.
- **Round**: One normalized CSV row, identified by a stable integer id.
- **Question**: The spoiler-free view of a Round containing only id, prompt, utterance and trick flag.
- **Reveal**: The answer view of a Round containing Fixed Term, Actual Intent, classification, explanation, phonetic pair, clues and reasoning steps.
- **Blank_Value**: A CSV cell that is empty or contains only whitespace.
- **Trick_Round**: A Round whose Fixed Term and Actual Intent are both Blank_Values.
- **Reasoning_Step**: One ordered item in a Reveal. The kinds are utterance, phonetic, clues, fixed_term, actual_intent and verdict.
- **Phonetic_Pair**: The "heard" and "meant" lines from the Phonetic Bridge column.
- **Clue**: One comma-separated item from the Context Support column.
- **Classification**: One of KEEP, FIX or UNSURE.
- **Game_Logic**: The pure JavaScript module `backend/static/js/game.js` that holds the game state transition functions and the statistics helper, with no DOM access.
- **Phase**: One of intro, question, guessing, reveal, judge, final.
- **Reveal_Panel**: The Frontend code and markup that animate Reasoning_Steps.
- **Presenter**: The person running the game on stage.
- **Mascot**: The Robo-Operator host character.
- **Effects_Module**: The Frontend script that draws confetti on an HTML canvas and generates sounds with the browser's Web Audio API.
- **Run_Script**: The `run.ps1` PowerShell script.

## Requirements

### Requirement 1: Load and normalize the CSV

**User Story:** As a presenter, I want the data set loaded cleanly, so that every round has consistent, usable fields.

#### Acceptance Criteria

1. WHEN the Backend starts, THE CSV_Loader SHALL parse every data row of the CSV into one Round using Python's `csv` module.
2. THE CSV_Loader SHALL preserve embedded newlines and quotes inside CSV cells.
3. THE CSV_Loader SHALL map the header `Explaination` to the field name `explanation`.
4. THE CSV_Loader SHALL replace the value text `Businesss` with `Business` in all cell values.
5. THE CSV_Loader SHALL trim leading and trailing whitespace from every cell value.
6. THE CSV_Loader SHALL treat every Blank_Value as an empty string.
7. THE CSV_Loader SHALL assign each Round a unique, stable integer id that does not change between loads of the same file.
8. WHEN a Phonetic Bridge cell contains two non-blank lines, THE CSV_Loader SHALL store the first line as heard and the second line as meant.
9. WHEN a Phonetic Bridge cell does not contain two non-blank lines, THE CSV_Loader SHALL store no Phonetic_Pair for that Round.
10. THE CSV_Loader SHALL split each Context Support cell on commas into trimmed, non-empty Clues.
11. WHEN a Round has a blank Fixed Term and a blank Actual Intent, THE CSV_Loader SHALL mark the Round as a Trick_Round.
12. IF the CSV file does not exist at startup, THEN THE Backend SHALL stop with an error message that names the missing path.

### Requirement 2: Serve spoiler-free questions

**User Story:** As a presenter, I want questions served without answers, so that the audience cannot see the solution early.

#### Acceptance Criteria

1. WHEN a client requests `GET /api/rounds/next`, THE Game_API SHALL return one Question chosen at random from the Rounds.
2. THE Game_API SHALL include in each Question only the fields id, prompt, utterance and trick.
3. WHEN a client supplies an `exclude` list of round ids, THE Game_API SHALL return a Question whose id is not in that list.
4. WHEN every Round id is in the `exclude` list, THE Game_API SHALL return a response with `done` set to true.
5. IF the `exclude` parameter contains a value that is not an integer, THEN THE Game_API SHALL respond with HTTP status 422.
6. WHEN a client requests `GET /health`, THE Game_API SHALL return status ok and the number of loaded Rounds.

### Requirement 3: Serve reveals with ordered reasoning steps

**User Story:** As a presenter, I want the answer and the AI's reasoning served on demand, so that I can walk the audience through it.

#### Acceptance Criteria

1. WHEN a client requests `GET /api/rounds/{id}/reveal` for an existing Round, THE Game_API SHALL return the Fixed Term, Actual Intent, Classification, explanation, Phonetic_Pair, Clues, trick flag and Reasoning_Steps for that Round.
2. IF the requested round id does not exist, THEN THE Game_API SHALL respond with HTTP status 404.
3. THE Game_API SHALL order Reasoning_Steps as utterance, phonetic, clues, fixed_term, actual_intent, verdict.
4. THE Game_API SHALL include a phonetic step only when the Round has a Phonetic_Pair.
5. THE Game_API SHALL include a clues step only when the Round has at least one Clue.
6. THE Game_API SHALL include a fixed_term step only when the Fixed Term is not a Blank_Value.
7. THE Game_API SHALL include an actual_intent step only when the Actual Intent is not a Blank_Value.
8. THE Game_API SHALL end every Reasoning_Step list with exactly one verdict step that carries the Classification as its badge and the explanation as its text.
9. WHEN the Round is a Trick_Round, THE Game_API SHALL set the verdict step text to "Even our AI wasn't sure".
10. THE Game_API SHALL build Reasoning_Steps from CSV fields only, without calling any external service.
11. THE Backend SHALL serve the Frontend and the Game_API from the same origin, without any CORS configuration.

### Requirement 4: Run the core game loop

**User Story:** As a presenter, I want a complete round-by-round game, so that I can play with the audience end to end.

#### Acceptance Criteria

1. WHEN the Presenter starts the game, THE Game_Logic SHALL set score to 0, streak to 0, best streak to 0, round number to 1 and clear the used round ids.
2. WHEN a Question is loaded, THE Frontend SHALL display the IVR prompt, the utterance and a guess input, and SHALL NOT display any answer field.
3. WHEN the Presenter clicks the reveal button, THE Frontend SHALL request the Reveal for the current Round and show the Reveal_Panel.
4. WHEN the Reveal animation finishes or is skipped, THE Frontend SHALL show the "Guessed Right" and "Guessed Wrong" buttons.
5. WHEN the Presenter clicks "Guessed Right", THE Game_Logic SHALL increase score by 1 and streak by 1, and SHALL raise best streak to the streak value if the streak is higher.
6. WHEN the Presenter clicks "Guessed Wrong", THE Game_Logic SHALL reset streak to 0 and leave score unchanged.
7. WHEN the Presenter clicks either judge button, THE Game_Logic SHALL add the current round id to the used round ids.
8. WHEN the Frontend requests the next Question, THE Frontend SHALL send all used round ids as the `exclude` list.
9. THE Frontend SHALL keep score, streak and round number in browser memory only.
10. THE Game_App SHALL NOT compare, score or judge the guess text.
11. IF a request to the Game_API fails, THEN THE Frontend SHALL show an error message with a retry button and keep score and streak unchanged.
12. WHEN the Game_API returns `done` set to true, THE Frontend SHALL move to the final Phase.
13. THE Game_Logic SHALL be implemented as a JavaScript module that does not access the DOM, the network or the browser audio.

### Requirement 5: Animated reasoning reveal

**User Story:** As a presenter, I want the reasoning to animate step by step, so that the audience sees how the AI figured out the meaning.

#### Acceptance Criteria

1. WHEN the Reveal_Panel opens, THE Reveal_Panel SHALL animate the received Reasoning_Steps one at a time in their received order.
2. WHEN a phonetic step is shown, THE Reveal_Panel SHALL display the Phonetic_Pair as "heard → meant" with an animated arrow.
3. WHEN a clues step is shown, THE Reveal_Panel SHALL display each Clue as its own chip that pops in.
4. WHEN a fixed_term or actual_intent step is shown, THE Reveal_Panel SHALL display the text with a typewriter effect.
5. WHEN a verdict step is shown, THE Reveal_Panel SHALL display a badge with the Classification (KEEP, FIX or UNSURE) and the verdict text.
6. WHEN the Reveal is for a Trick_Round, THE Reveal_Panel SHALL end with the text "Even our AI wasn't sure" and no Fixed Term or Actual Intent.
7. WHEN a Reasoning_Step is absent because its source field is blank, THE Reveal_Panel SHALL render the remaining steps without a placeholder gap.
8. WHEN the Presenter activates the skip animation control, THE Reveal_Panel SHALL display all Reasoning_Steps immediately.

### Requirement 6: Game-show look and feel

**User Story:** As a presenter, I want a funny game-show presentation, so that the demo is engaging for the audience.

#### Acceptance Criteria

1. THE Frontend SHALL display the Mascot with a quip that changes between Phases.
2. THE Frontend SHALL display the IVR prompt in a retro phone speech-bubble style and the utterance with a glitch effect created with CSS and system fonts.
3. WHEN the Presenter clicks "Guessed Right", THE Effects_Module SHALL draw confetti on an HTML canvas and play a trumpet sound generated with the Web Audio API.
4. WHEN the Presenter clicks "Guessed Wrong", THE Effects_Module SHALL play a sad trombone sound generated with the Web Audio API and THE Frontend SHALL show a sad trombone animation.
5. WHILE the streak is 2 or greater, THE Frontend SHALL display a streak flame next to the score.
6. WHERE big-screen mode is enabled, THE Frontend SHALL render text at projector-scale font sizes.
7. WHEN the Presenter toggles mute, THE Effects_Module SHALL play no sound until mute is turned off.
8. THE Frontend SHALL use only files in `backend/static/`, system fonts and the built-in browser APIs, with no CDN, no third-party script or stylesheet, no font files and no sound files, so the game works offline.

### Requirement 7: Intro and final screens

**User Story:** As a presenter, I want a clear start and end, so that the demo has a beginning and a wrap-up.

#### Acceptance Criteria

1. WHEN the Frontend loads, THE Frontend SHALL display the intro screen with the game title and a Start button.
2. THE Frontend SHALL default the total number of rounds to 8.
3. WHERE a different round count is configured, THE Game_Logic SHALL use that count as the total number of rounds.
4. WHEN the number of judged rounds equals the total number of rounds, THE Game_Logic SHALL move to the final Phase.
5. WHILE in the final Phase, THE Frontend SHALL display the final score, best streak and a short "What this means for IVR" takeaway.
6. WHILE in the final Phase, THE Frontend SHALL display at least one statistic derived from the ASR Correction Usefulness or ASR Correction Impact values of the played Rounds, computed by the Game_Logic.
7. WHEN the Presenter clicks the restart button, THE Game_Logic SHALL return to the intro Phase with score, streak, best streak and used round ids cleared.
8. WHEN the Game_API returns a Reveal, THE Game_API SHALL include the ASR Correction Usefulness and ASR Correction Impact values of the Round.

### Requirement 8: Package and run

**User Story:** As a presenter, I want to start everything with one command, so that setup on stage is simple.

#### Acceptance Criteria

1. THE Run_Script SHALL create or reuse a Python virtual environment, install the pinned requirements with pip and start uvicorn on port 8000.
2. WHEN the Backend is running, THE Backend SHALL serve the Frontend at `GET /` and the Game_API under `/api` on port 8000.
3. THE Game_App SHALL list only fastapi, uvicorn, pytest and httpx in `backend/requirements.txt`, each pinned to an exact version, and SHALL use no Node.js, npm, Hypothesis or other third-party package.
4. THE Backend SHALL serve `.js` files with a JavaScript MIME type on Windows so that the browser accepts them as scripts.
5. THE Game_App SHALL include a `README.md` that documents the Run_Script and the pytest command.
6. THE Game_App SHALL operate with no network access after the Python dependencies are installed.
