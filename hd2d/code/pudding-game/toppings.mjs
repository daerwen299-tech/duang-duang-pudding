import { timingTier } from './rhythm.mjs';

const EPSILON = 1e-8;
const GOOD_WINDOW = .220;
const TAP_RESET_SECONDS = .18;
const TWO_SLOTS = [[.18, .38], [.53, .74]];
const THREE_SLOTS = [[.11, .32], [.35, .53], [.54, .74]];
const NO_TOPPINGS = Object.freeze([]);
const POINTS = { perfect: 150, great: 100, good: 50, miss: 0 };

function nearest(beats, target) {
  return beats.reduce((best, beat) =>
    best === null || Math.abs(beat - target) < Math.abs(best - target) ? beat : best, null);
}

export function toppingNotes(order) {
  if (order.material === 'caramel') return NO_TOPPINGS;
  const slots = order.stage >= 3 ? THREE_SLOTS : TWO_SLOTS;
  return Object.freeze(slots.flatMap(([from, to], index) => {
    const target = (from + to) * order.beats / 2;
    const rests = [];
    const afterSway = [];
    const otherOffbeats = [];
    for (let beat = Math.ceil(from * order.beats); beat <= Math.floor(to * order.beats); beat++) {
      const cue = order.cues[beat];
      if (!cue) rests.push(beat);
      else if (cue === 'sway') afterSway.push(beat + .5);
      else otherOffbeats.push(beat + .5);
    }
    const beat = order.toppingBeats?.[index] ?? nearest(rests, target) ?? nearest(afterSway, target) ?? nearest(otherOffbeats, target);
    if (beat === null) return [];
    const at = beat * order.beatLength;
    // Keep adjacent Perfect zones clear on dense charts. The wider outside grades
    // may share time with sways or tosses because the topping is a separate tap.
    const halfWindow = Number.isInteger(beat) ? GOOD_WINDOW
      : Math.min(GOOD_WINDOW, order.beatLength / 2 - order.perfectWindowMs / 1000 - .005);
    if (halfWindow <= 0) return [];
    return Object.freeze({ id: index + 1, kind: index % 2 === 0 ? 'sugar' : 'chocolate', beat,
      at, openAt: at - halfWindow, closeAt: at + halfWindow });
  }));
}

export function createToppingFeedback(order) {
  const notes = toppingNotes(order);
  const resolved = new Set();
  let lastTap = -Infinity;
  let count = 0;
  let points = 0;

  function peek(songTime, lookahead = .9) {
    if (!Number.isFinite(songTime)) return null;
    return notes.find(note => !resolved.has(note.id) && songTime <= note.closeAt + EPSILON
      && note.at - songTime <= lookahead + EPSILON) ?? null;
  }

  function tap(songTime, noteId = null) {
    if (!Number.isFinite(songTime) || songTime < 0 || songTime <= lastTap + EPSILON) return null;
    const idleFor = songTime - lastTap;
    lastTap = songTime;
    if (idleFor + EPSILON < TAP_RESET_SECONDS) return null;
    const note = notes.find(candidate => !resolved.has(candidate.id) && (noteId === null || noteId === candidate.id)
      && songTime >= candidate.openAt - EPSILON && songTime <= candidate.closeAt + EPSILON);
    if (!note) return null;

    const error = songTime - note.at;
    const tier = timingTier(order, error * 1000);
    const gained = POINTS[tier];
    resolved.add(note.id);
    count++;
    points += gained;
    return { noteId: note.id, kind: note.kind, tier, points: gained, errorMs: error * 1000, at: Math.max(songTime, note.at) };
  }

  function advance(songTime, { reportMisses = true } = {}) {
    if (!Number.isFinite(songTime)) return [];
    const misses = [];
    for (const note of notes) {
      if (resolved.has(note.id) || songTime <= note.closeAt + EPSILON) continue;
      resolved.add(note.id);
      if (reportMisses) misses.push({ noteId: note.id, kind: note.kind, tier: 'miss', points: POINTS.miss, errorMs: null,
        at: note.closeAt });
    }
    return misses;
  }

  function reset(songTime) {
    if (!Number.isFinite(songTime)) return;
    lastTap = -Infinity;
    for (const note of notes) if (note.openAt <= songTime + EPSILON) resolved.add(note.id);
  }

  return { notes, peek, tap, advance, reset, snapshot: () => ({ count, points }) };
}
