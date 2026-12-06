// DOM rendering. All server text is inserted with textContent, never innerHTML.
import { showFlame, computeStats } from "./game.js";

const $ = (id) => document.getElementById(id);

const PHASE_SECTIONS = ["intro", "question", "reveal", "judge", "final"];

function show(id, visible) {
  $(id).hidden = !visible;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function renderScoreboard(state) {
  $("round-number").textContent = String(state.roundNumber);
  $("total-rounds").textContent = String(state.totalRounds);
  $("score").textContent = String(state.score);
  $("streak").textContent = String(state.streak);
  $("flame").hidden = !showFlame(state.streak);
  $("scoreboard").hidden = state.phase === "intro";
}

// Shows the sections that belong to the current phase.
export function renderPhase(state) {
  const visible = {
    intro: state.phase === "intro",
    question: state.phase === "guessing",
    reveal: state.phase === "reveal" || state.phase === "judge",
    judge: state.phase === "judge",
    final: state.phase === "final",
  };
  for (const id of PHASE_SECTIONS) show(id, visible[id]);
  renderScoreboard(state);
}

// Question: prompt, utterance and guess input only. No answer fields exist before the reveal.
export function renderQuestion(question) {
  $("prompt").textContent = question.prompt;
  $("utterance").textContent = question.utterance;
  $("utterance").setAttribute("data-text", question.utterance);
  const input = $("guess-input");
  input.value = "";
  input.focus();
}

// ---- Reveal animation -------------------------------------------------------

const TYPE_DELAY_MS = 28;   // pause between typewriter ticks
const POP_DELAY_MS = 380;   // pause between chips / phonetic pieces
const STEP_DELAY_MS = 450;  // pause between steps
const MAX_TYPE_TICKS = 90;  // long texts type several characters per tick

// The active animation run, or null. Only one can exist at a time.
let activeRun = null;

// Stops any running animation without calling its onDone.
export function cancelReveal() {
  if (activeRun) {
    activeRun.cancelled = true;
    clearTimeout(activeRun.timer);
    activeRun = null;
  }
}

export function clearReveal() {
  cancelReveal();
  $("reveal-panel").replaceChildren();
}

// Titles and one-line explanations shown above the steps the audience needs explained.
const STEP_EXPLAINERS = {
  clues: {
    title: "Context support",
    desc: "The kinds of information the AI needed to correct what was heard.",
  },
  fixed_term: {
    title: "Fixed term",
    desc: "What the AI fixed the utterance to.",
  },
  usefulness: {
    title: "Usefulness",
    desc: "How useful this correction is.",
  },
  impact: {
    title: "Impact",
    desc: "The improvement this correction makes to the current IVR system.",
  },
};

// Builds the finished row for a step. Returns null when the step has nothing to show.
// `typing` lists text nodes that the animation types out; `pops` lists nodes that pop in.
function buildStep(step, trick) {
  const row = el("div", "step step-" + step.kind);
  if (trick && step.kind === "verdict") row.classList.add("trick-ending");
  const explainer = STEP_EXPLAINERS[step.kind];
  const hasContent = step.kind === "clues"
    ? (step.items || []).some((t) => t)
    : Boolean(step.text);
  if (explainer && hasContent) {
    const head = el("div", "step-title");
    head.append(el("strong", "", explainer.title), el("span", "step-desc", explainer.desc));
    row.appendChild(head);
  }
  const typing = [];
  const pops = [];
  const addText = (parent, text) => {
    const span = el("span", "", text);
    parent.appendChild(span);
    typing.push({ node: span, text });
  };

  if (step.kind === "verdict") {
    if (!step.badge && !step.text) return null;
    if (step.badge) {
      const badge = el("span", "badge " + step.badge, step.badge);
      row.appendChild(badge);
      pops.push(badge);
    }
    if (step.text) addText(row, step.text);
  } else if (step.kind === "clues") {
    const items = (step.items || []).filter((t) => t);
    if (items.length === 0) return null;
    for (const item of items) {
      const chip = el("span", "chip", item);
      row.appendChild(chip);
      pops.push(chip);
    }
  } else if (step.kind === "phonetic") {
    let heard = (step.items || [])[0];
    let meant = (step.items || [])[1];
    if ((!heard || !meant) && step.text && step.text.includes("→")) {
      const parts = step.text.split("→");
      heard = parts[0].trim();
      meant = parts.slice(1).join("→").trim();
    }
    if (!heard || !meant) return null;
    const heardNode = el("span", "phonetic-part heard", heard);
    const arrow = el("span", "arrow", "→");
    const meantNode = el("span", "phonetic-part meant", meant);
    row.append(heardNode, " ", arrow, " ", meantNode);
    pops.push(heardNode, arrow, meantNode);
  } else {
    if (!step.text) return null;
    const labels = { utterance: "Heard: ", actual_intent: "Actual intent: " };
    if (labels[step.kind]) row.appendChild(el("strong", "", labels[step.kind]));
    addText(row, step.text);
  }
  return { row, typing, pops };
}

// Adds Usefulness and Impact as the last two steps of the review (blank values are skipped).
function withRatings(steps, ratings) {
  const all = [...(steps || [])];
  if (ratings && ratings.usefulness) all.push({ kind: "usefulness", text: ratings.usefulness });
  if (ratings && ratings.impact) all.push({ kind: "impact", text: ratings.impact });
  return all;
}

// Plain (non-animated) reveal: all steps at once.
export function renderReveal(reveal) {
  const panel = $("reveal-panel");
  panel.replaceChildren();
  for (const step of withRatings(reveal.steps, reveal)) {
    const built = buildStep(step, reveal.trick === true);
    if (built) panel.appendChild(built.row);
  }
}

// Types `text` into `node`, then calls `done`. Registers its timer on the run.
function typeText(run, node, text, done) {
  const chars = Array.from(text);
  const perTick = Math.max(1, Math.ceil(chars.length / MAX_TYPE_TICKS));
  let shown = 0;
  node.textContent = "";
  node.classList.add("typing");
  const tick = () => {
    if (run.cancelled) return;
    shown = Math.min(chars.length, shown + perTick);
    node.textContent = chars.slice(0, shown).join("");
    if (shown >= chars.length) {
      node.classList.remove("typing");
      done();
    } else {
      run.timer = setTimeout(tick, TYPE_DELAY_MS);
    }
  };
  tick();
}

// Plays a built step: pops first, then typed text, then calls `done`.
function playStep(run, built, done) {
  const queue = [];
  for (const node of built.pops) {
    queue.push((next) => {
      node.classList.add("pop");
      node.hidden = false;
      run.timer = setTimeout(next, POP_DELAY_MS);
    });
  }
  for (const item of built.typing) {
    queue.push((next) => typeText(run, item.node, item.text, next));
  }
  const advance = () => {
    if (run.cancelled) return;
    const job = queue.shift();
    if (job) job(advance);
    else done();
  };
  advance();
}

// Animates the steps one at a time in received order. Calls onDone once when the
// animation finishes or is skipped. A new call cancels any animation in progress.
export function playReveal(steps, onDone, options) {
  const trick = Boolean(options && options.trick);
  cancelReveal();
  const panel = $("reveal-panel");
  panel.replaceChildren();
  const skip = $("skip-button");

  const builtSteps = [];
  for (const step of withRatings(steps, options)) {
    const built = buildStep(step, trick);
    if (built) builtSteps.push(built);
  }

  const run = { cancelled: false, timer: null };
  activeRun = run;

  const finish = () => {
    if (run.cancelled) return;
    activeRun = null;
    skip.onclick = null;
    setSkipVisible(false);
    if (onDone) onDone();
  };

  skip.onclick = () => {
    if (run.cancelled) return;
    clearTimeout(run.timer);
    run.cancelled = true; // stops pending animation callbacks
    activeRun = null;
    panel.replaceChildren();
    for (const built of builtSteps) {
      for (const node of built.pops) {
        node.hidden = false;
        node.classList.remove("pop");
      }
      for (const item of built.typing) {
        item.node.textContent = item.text;
        item.node.classList.remove("typing");
      }
      panel.appendChild(built.row);
    }
    skip.onclick = null;
    setSkipVisible(false);
    if (onDone) onDone();
  };

  if (builtSteps.length === 0) {
    finish();
    return;
  }
  setSkipVisible(true);

  // Prepare rows: pops hidden, typed text empty, until their turn.
  for (const built of builtSteps) {
    for (const node of built.pops) node.hidden = true;
    for (const item of built.typing) item.node.textContent = "";
  }

  let index = 0;
  const nextStep = () => {
    if (run.cancelled) return;
    if (index >= builtSteps.length) {
      finish();
      return;
    }
    const built = builtSteps[index++];
    panel.appendChild(built.row);
    playStep(run, built, () => {
      if (run.cancelled) return;
      run.timer = setTimeout(nextStep, STEP_DELAY_MS);
    });
  };
  nextStep();
}

const STAT_GROUPS = [
  { key: "usefulness", title: "Usefulness of the AI fixes" },
  { key: "impact", title: "Impact on callers" },
];

// Final screen: score, best streak and a list of usefulness / impact counts.
export function renderFinal(state) {
  $("final-score").textContent = String(state.score);
  $("final-best-streak").textContent = String(state.bestStreak);
  const stats = computeStats(state.played);
  const box = $("final-stats");
  box.replaceChildren();
  let any = false;
  for (const group of STAT_GROUPS) {
    const entries = Object.entries(stats[group.key] || {});
    if (entries.length === 0) continue;
    any = true;
    box.appendChild(el("h4", "", group.title));
    const list = el("ul", "stat-list");
    for (const [value, count] of entries.sort((a, b) => b[1] - a[1])) {
      list.appendChild(el("li", "", value + ": " + count + (count === 1 ? " round" : " rounds")));
    }
    box.appendChild(list);
  }
  if (!any) {
    box.appendChild(el("p", "stat-empty", "No usefulness stats this time. Those were tricky rounds!"));
  }
}

// Wrong-answer animation: "womp womp" overlay and a drooping, shaking mascot.
export function playWrongAnimation() {
  const womp = $("womp");
  const mascot = $("mascot");
  womp.hidden = false;
  womp.classList.remove("show");
  mascot.classList.remove("bounce", "droop");
  void womp.offsetWidth;
  womp.classList.add("show");
  mascot.classList.add("droop");
  setTimeout(() => {
    womp.classList.remove("show");
    womp.hidden = true;
    mascot.classList.remove("droop");
  }, 1900);
}

// ---- Mascot (Robo-Operator) -------------------------------------------------

const QUIPS = {
  intro: [
    "Ready to decode some caller chaos?",
    "Welcome, contestants! Please hold. Your call is important to me.",
    "Beep boop! Press 1 to start the fun.",
  ],
  guessing: [
    "Our ASR heard THAT?!",
    "I have 99 problems and a caller is every one.",
    "Did they say that? Did I hear that? Who knows!",
    "My circuits are tingling. Make your guess!",
  ],
  reveal: [
    "Let's see what the AI figured out!",
    "Drumroll, please... brrrrrrr!",
    "Rewinding the tape. Hold onto your headsets!",
  ],
  judge: [
    "Did the crowd crack the code?",
    "Moment of truth! Be honest, presenter.",
    "Judge time! My little robot heart is racing.",
  ],
  final: [
    "That's a wrap! Please rate this call 1 to 5.",
    "Thank you for calling. Goodbye! Goodbye? Goodbye.",
    "Game over! I need a nap and an oil change.",
  ],
};

let lastQuip = "";

export function setMascotQuip(text) {
  const quip = $("mascot-quip");
  quip.textContent = text;
  // Restart the bounce animation each time the quip changes.
  const mascot = $("mascot");
  mascot.classList.remove("bounce");
  void mascot.offsetWidth;
  mascot.classList.add("bounce");
}

// Picks a random quip for the phase (never the same one twice in a row).
export function mascotSay(phase) {
  const list = QUIPS[phase] || QUIPS.intro;
  let pick = list[Math.floor(Math.random() * list.length)];
  if (list.length > 1 && pick === lastQuip) {
    pick = list[(list.indexOf(pick) + 1) % list.length];
  }
  lastQuip = pick;
  setMascotQuip(pick);
}

export function showError(message) {
  $("error-message").textContent = message;
  show("error-area", true);
}

export function hideError() {
  show("error-area", false);
}

// Hide the skip control while the reveal is not animated.
export function setSkipVisible(visible) {
  show("skip-button", visible);
}
