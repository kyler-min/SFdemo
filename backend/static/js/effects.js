// Effects: canvas confetti and Web Audio sounds. Built-in browser APIs only.
// Audio errors are ignored so the game keeps working silently.

let muted = false;
let audioCtx = null;

export function setMuted(value) {
  muted = Boolean(value);
}

export function isMuted() {
  return muted;
}

// Creates the AudioContext lazily. Browsers need a user gesture first, so
// main.js calls this from the first click.
export function initAudio() {
  if (audioCtx) return audioCtx;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  } catch (err) {
    audioCtx = null;
  }
  return audioCtx;
}

// Plays one oscillator note. `endFreq` slides the pitch during the note.
function note(ctx, { freq, endFreq, start, duration, type = "square", volume = 0.15 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.linearRampToValueAtTime(endFreq, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.02);
  gain.gain.linearRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function play(notes) {
  if (muted) return;
  try {
    const ctx = initAudio();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    for (const n of notes) note(ctx, n);
  } catch (err) {
    // Ignore audio errors.
  }
}

// Rising fanfare.
export function trumpet() {
  play([
    { freq: 392, start: 0, duration: 0.15, type: "sawtooth" },
    { freq: 523, start: 0.15, duration: 0.15, type: "sawtooth" },
    { freq: 659, start: 0.3, duration: 0.15, type: "sawtooth" },
    { freq: 784, start: 0.45, duration: 0.5, type: "sawtooth" },
  ]);
}

// Descending "womp womp womp wooomp".
export function sadTrombone() {
  play([
    { freq: 311, start: 0, duration: 0.35, type: "sawtooth" },
    { freq: 294, start: 0.4, duration: 0.35, type: "sawtooth" },
    { freq: 277, start: 0.8, duration: 0.35, type: "sawtooth" },
    { freq: 262, endFreq: 175, start: 1.2, duration: 0.9, type: "sawtooth" },
  ]);
}

// ---- Confetti ---------------------------------------------------------------

const COLORS = ["#ffcc00", "#ff5d8f", "#2ecc71", "#00d4ff", "#ff9f1c", "#b388ff"];
const MAX_FRAMES = 600; // hard stop (about 10 seconds)

let particles = [];
let rafId = null;
let frames = 0;
let resizeBound = false;

function getCanvas() {
  return document.getElementById("confetti-canvas");
}

function resizeCanvas() {
  const canvas = getCanvas();
  if (!canvas) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function clearCanvas() {
  const canvas = getCanvas();
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function step() {
  const canvas = getCanvas();
  const ctx = canvas && canvas.getContext("2d");
  if (!ctx) {
    stopConfetti();
    return;
  }
  frames += 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const p of particles) {
    p.vy += 0.12;
    p.x += p.vx;
    p.y += p.vy;
    p.angle += p.spin;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  particles = particles.filter((p) => p.y < canvas.height + 20);
  if (particles.length === 0 || frames >= MAX_FRAMES) {
    stopConfetti();
    return;
  }
  rafId = requestAnimationFrame(step);
}

function stopConfetti() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  particles = [];
  frames = 0;
  clearCanvas();
}

// Bursts confetti from the top of the screen. Safe to call repeatedly.
export function confetti() {
  const canvas = getCanvas();
  if (!canvas || !canvas.getContext) return;
  if (!resizeBound) {
    window.addEventListener("resize", resizeCanvas);
    resizeBound = true;
  }
  resizeCanvas();
  for (let i = 0; i < 160; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: -10 - Math.random() * canvas.height * 0.3,
      vx: (Math.random() - 0.5) * 6,
      vy: Math.random() * 3 + 1,
      size: 6 + Math.random() * 8,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
  }
  frames = 0;
  if (rafId === null) rafId = requestAnimationFrame(step);
}
