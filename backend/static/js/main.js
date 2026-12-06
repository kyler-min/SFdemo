import { initialState, reduce } from "./game.js";
import { fetchNext, fetchReveal } from "./api.js";
import * as ui from "./ui.js";
import * as fx from "./effects.js";

// Preferences live in the browser only (localStorage, with an in-memory fallback).
function loadPref(key) {
  try {
    return localStorage.getItem(key) === "1";
  } catch (err) {
    return false;
  }
}

function savePref(key, value) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch (err) {
    // Keep the choice in memory only.
  }
}

function setupToggle(id, key, apply) {
  const button = document.getElementById(id);
  let on = loadPref(key);
  const update = () => {
    button.setAttribute("aria-pressed", String(on));
    apply(on);
  };
  button.addEventListener("click", () => {
    on = !on;
    savePref(key, on);
    update();
  });
  update();
}

setupToggle("mute-toggle", "gwtm-muted", (on) => {
  fx.setMuted(on);
  document.getElementById("mute-toggle").textContent = on ? "Unmute" : "Mute";
});
setupToggle("bigscreen-toggle", "gwtm-bigscreen", (on) => {
  document.body.classList.toggle("bigscreen", on);
});

// Browsers only allow audio after a user gesture: create the context on the first click.
document.addEventListener("click", () => fx.initAudio(), { once: true });

let state = initialState();
// The request to repeat when the Retry button is clicked.
let retryAction = null;

// Bumped on Quit/restart so late server replies from an abandoned game are ignored.
let gameId = 0;

function dispatch(action) {
  state = reduce(state, action);
  ui.renderPhase(state);
  // On the review (reveal + judge) the mascot moves to a left column to save vertical space.
  document.body.classList.toggle("side-mascot", state.phase === "reveal" || state.phase === "judge");
  document.getElementById("quit-button").hidden = state.phase === "intro";
}

async function loadNext() {
  ui.hideError();
  retryAction = loadNext;
  const myGame = gameId;
  try {
    const result = await fetchNext(state.usedIds);
    if (myGame !== gameId) return;
    if (result && result.done === true) {
      dispatch({ type: "POOL_EMPTY" });
      showFinal();
      return;
    }
    dispatch({ type: "QUESTION_LOADED", question: result });
    ui.renderQuestion(result);
    ui.mascotSay("guessing");
  } catch (err) {
    if (myGame !== gameId) return;
    ui.showError("Could not load the next question. Check the server and try again.");
  }
}

async function loadReveal() {
  ui.hideError();
  retryAction = loadReveal;
  const round = state.round;
  if (!round) return;
  const myGame = gameId;
  try {
    const reveal = await fetchReveal(round.id);
    if (myGame !== gameId) return;
    dispatch({ type: "REVEAL_LOADED", reveal });
    ui.playReveal(reveal.steps, () => {
      dispatch({ type: "REVEAL_DONE" });
      ui.mascotSay("judge");
    }, { trick: reveal.trick === true, usefulness: reveal.usefulness, impact: reveal.impact });
  } catch (err) {
    if (myGame !== gameId) return;
    ui.showError("Could not load the answer. Check the server and try again.");
  }
}

function onStart() {
  const input = document.getElementById("round-count");
  const parsed = Number(input.value);
  // Invalid values (empty, zero, negative, fractional) fall back to 8.
  const totalRounds = Number.isInteger(parsed) && parsed >= 1 ? parsed : 8;
  input.value = String(totalRounds);
  dispatch({ type: "START", totalRounds });
  loadNext();
}

function onReveal() {
  if (state.phase !== "guessing") return;
  // The guess stays in the browser; it is never sent to the server.
  dispatch({ type: "REVEAL_REQUESTED" });
  showGuess(state.guess);
  ui.clearReveal();
  ui.setSkipVisible(false);
  ui.mascotSay("reveal");
  loadReveal();
}

// Shows what the audience typed above the reveal and in the judge question.
function showGuess(guess) {
  const text = guess.trim();
  const box = document.getElementById("your-guess");
  box.classList.toggle("empty", text === "");
  document.getElementById("your-guess-text").textContent =
    text === "" ? "(nothing typed)" : `"${text}"`;
  document.getElementById("judge-question").textContent =
    text === "" ? "No guess typed. Did the audience get it right?" : `You typed "${text}". Is your guess right?`;
}

function onJudge(correct) {
  if (state.phase !== "judge") return;
  dispatch({ type: "JUDGE", correct });
  if (correct) {
    fx.confetti();
    fx.trumpet();
  } else {
    fx.sadTrombone();
    ui.playWrongAnimation();
  }
  if (state.phase === "final") {
    showFinal();
    return;
  }
  loadNext();
}

function showFinal() {
  ui.renderFinal(state);
  ui.mascotSay("final");
  if (state.score > 0) fx.confetti();
}

function onRestart() {
  gameId += 1;
  retryAction = null;
  ui.clearReveal();
  ui.hideError();
  document.getElementById("guess-input").value = "";
  dispatch({ type: "RESTART" });
  ui.mascotSay("intro");
}

// Quit works at any point in a game: it drops the current game and returns to the intro.
function onQuit() {
  if (state.phase === "intro") return;
  onRestart();
}

function onRetry() {
  if (retryAction) retryAction();
}

function bind(id, handler) {
  document.getElementById(id).addEventListener("click", handler);
}

bind("start-button", onStart);
bind("reveal-button", onReveal);
bind("right-button", () => onJudge(true));
bind("wrong-button", () => onJudge(false));
bind("restart-button", onRestart);
bind("quit-button", onQuit);
bind("retry-button", onRetry);
ui.mascotSay("intro");

document.getElementById("guess-input").addEventListener("input", (event) => {
  dispatch({ type: "SET_GUESS", guess: event.target.value });
});

// Pressing Enter in the guess box works like clicking Reveal.
document.getElementById("guess-input").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || event.repeat) return;
  event.preventDefault();
  dispatch({ type: "SET_GUESS", guess: event.target.value });
  onReveal();
});

ui.renderPhase(state);
