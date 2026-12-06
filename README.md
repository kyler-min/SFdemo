# Guess What They Meant 📞🤖

A science fair game about **IVR ASR autocorrection**.

When you call a company, a phone robot (the **IVR**) asks you a question. Speech recognition (**ASR**) turns your answer into text, and it often mishears you. "customer care" becomes "checked my care", and "account balance" becomes "account Buy".

In this game the audience sees what the IVR asked and what the ASR heard, then guesses what the caller really meant. The game then reveals step by step how an AI used context to recover the real meaning.

## How to play

1. **Start.** Pick how many rounds to play (default 8) and click **Start**.
2. **Read.** The speech bubble shows what the IVR asked. The glitchy text below it shows what the speech recognizer heard.
3. **Guess.** Type the audience's guess and press **Enter** or click **Reveal**.
4. **Reveal.** The game shows what you typed, then plays the AI's reasoning (see below).
5. **Judge.** The presenter clicks **Guessed Right** or **Guessed Wrong**. The game never decides on its own. Right gives a point, confetti and a trumpet. Wrong gives a sad trombone. Two right in a row lights the streak flame 🔥.
6. **Finish.** After the last round, the final screen shows the score, the best streak, stats about the corrections, and what this means for IVR systems.

**Trick Rounds:** some callers are so unclear that even the AI can't tell what they meant. Those rounds end with "Even our AI wasn't sure".

## What the reveal shows

Each step comes from a column in `XCom Data Set For Publish - Examples.csv`.

| Step | What it means | CSV column |
|---|---|---|
| **Heard** | What the speech recognizer heard | Utterance |
| **heard → meant** | The sound-alike mistake, e.g. "fidgets → features" | Phonetic Bridge |
| **Context support** | The kinds of information the AI needed to correct what was heard, e.g. Conversation Trajectory, Common Sense, Business Terms | Context Support |
| **Fixed term** | What the AI fixed the utterance to | Fixed Term |
| **Actual intent** | What the caller actually wanted | Actual Intent |
| **KEEP / FIX / UNSURE badge** | The AI's decision: keep the text as is, fix it, or mark it unsure | Classification, Explaination |
| **Usefulness** | How useful this correction is | ASR Correction Usefulness |
| **Impact** | The improvement this correction makes to the current IVR system | ASR Correction Impact |

A step is skipped when its CSV cell is blank.

## Setup and running

You need **Python 3.10 or newer**. Everything runs locally and works offline. The page is plain HTML, CSS and JavaScript, so you don't need Node.js or any build step.

Run these in PowerShell from the project folder.

**First time only:** create a virtual environment and install the packages.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

**Start the game:**

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8000
```

Open **http://localhost:8000** in a browser. Stop the server with **Ctrl+C**.

## Presenter controls

The buttons in the top bar:

- **Mute / Unmute** turns the trumpet and trombone sounds off or on. The browser remembers the setting.
- **Big screen** switches to large text for a projector.
- **Quit** ends the current game at any time and goes back to the start screen.

During the reveal:

- **Skip animation** shows all the reveal steps at once.

## Running the tests

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest
```

The tests check the CSV loader, the API, the reveal data and the page files. The animations, sounds and layout aren't covered by tests, so check those by playing a round in the browser.

## Project layout

```
.
├── XCom Data Set For Publish - Examples.csv   # the game data (one row = one round)
├── PLAN.md                                     # the original plan
├── .kiro/specs/guess-what-they-meant/          # requirements, design and task list
└── backend/
    ├── requirements.txt    # fastapi, uvicorn, pytest, httpx
    ├── app/
    │   ├── main.py         # FastAPI app: API routes and serves the page
    │   ├── loader.py       # reads the CSV and builds the reveal steps
    │   └── models.py       # data shapes
    ├── static/
    │   ├── index.html      # the game page
    │   ├── css/style.css   # look and feel, mascot, animations
    │   └── js/
    │       ├── main.js     # wires buttons and game flow
    │       ├── game.js     # game rules: score, streak, rounds
    │       ├── ui.js       # drawing the screens and the animated reveal
    │       ├── api.js      # talks to the server
    │       └── effects.js  # confetti and sounds
    └── tests/              # pytest tests
```

## How it works

The server reads the CSV when it starts. It has two game endpoints:

- `GET /api/rounds/next?exclude=1,2,3` returns a random round the audience hasn't seen yet. It sends only the IVR prompt and the utterance, never the answer, so nobody can peek in the browser's developer tools.
- `GET /api/rounds/{id}/reveal` returns the answer and the reasoning steps once the presenter clicks Reveal.

`GET /health` reports how many rounds were loaded.

The guess, score and streak stay in the browser and are never sent to the server.

To change the game's questions, edit the CSV and restart the server.
