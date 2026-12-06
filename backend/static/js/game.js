// Pure game logic: no DOM, network or audio access.
// Phase: "intro" | "question" | "guessing" | "reveal" | "judge" | "final"
//   question = waiting for the next Question to load
//   guessing = Question shown, audience guessing
//   reveal   = Reveal requested / animating
//   judge    = Reveal finished, waiting for Guessed Right / Wrong

const DEFAULT_TOTAL_ROUNDS = 8;

export function initialState(totalRounds = DEFAULT_TOTAL_ROUNDS) {
  const n = Number.isInteger(totalRounds) && totalRounds >= 1 ? totalRounds : DEFAULT_TOTAL_ROUNDS;
  return {
    phase: "intro",
    round: null,
    reveal: null,
    guess: "",
    score: 0,
    streak: 0,
    bestStreak: 0,
    roundNumber: 1,
    totalRounds: n,
    usedIds: [],
    played: [],
  };
}

export function reduce(state, action) {
  switch (action.type) {
    case "START":
      // action.totalRounds is optional; invalid values fall back to the default of 8.
      return {
        ...initialState(action.totalRounds === undefined ? state.totalRounds : action.totalRounds),
        phase: "question",
      };

    case "QUESTION_LOADED":
      if (state.phase !== "question") return state;
      return { ...state, phase: "guessing", round: action.question, reveal: null, guess: "" };

    case "POOL_EMPTY":
      return { ...state, phase: "final", round: null, reveal: null };

    case "SET_GUESS":
      return { ...state, guess: String(action.guess ?? "") };

    case "REVEAL_REQUESTED":
      if (state.phase !== "guessing" || !state.round) return state;
      return { ...state, phase: "reveal", reveal: null };

    case "REVEAL_LOADED":
      if (state.phase !== "reveal") return state;
      return { ...state, reveal: action.reveal };

    case "REVEAL_DONE":
      if (state.phase !== "reveal" || !state.reveal) return state;
      return { ...state, phase: "judge" };

    case "JUDGE": {
      if (state.phase !== "judge" || !state.round) return state;
      const correct = Boolean(action.correct);
      const streak = correct ? state.streak + 1 : 0;
      const score = correct ? state.score + 1 : state.score;
      const bestStreak = Math.max(state.bestStreak, streak);
      const id = state.round.id;
      const usedIds = state.usedIds.includes(id) ? state.usedIds : [...state.usedIds, id];
      const played = [
        ...state.played,
        {
          id,
          usefulness: (state.reveal && state.reveal.usefulness) || "",
          impact: (state.reveal && state.reveal.impact) || "",
        },
      ];
      const judged = state.roundNumber;
      const finished = judged >= state.totalRounds;
      return {
        ...state,
        score,
        streak,
        bestStreak,
        usedIds,
        played,
        round: null,
        reveal: null,
        guess: "",
        roundNumber: finished ? judged : judged + 1,
        phase: finished ? "final" : "question",
      };
    }

    case "RESTART":
      return initialState(state.totalRounds);

    default:
      return state;
  }
}

export function showFlame(streak) {
  return streak >= 2;
}

function countBy(played, key) {
  const counts = {};
  for (const p of played || []) {
    const raw = p && p[key];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value === "") continue;
    counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

// Counts of usefulness and impact values across played rounds.
export function computeStats(played) {
  return {
    usefulness: countBy(played, "usefulness"),
    impact: countBy(played, "impact"),
  };
}
