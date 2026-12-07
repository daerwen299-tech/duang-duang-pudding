import { CAMPAIGN_ORDERS } from '../serve-playtest/menu.mjs';
import { trackForOrder } from './tracks.mjs';

export const BEAT_LOOKAHEAD = 2.2;
export const COUNT_IN_BEATS = 2;
export const SETTLE_BEATS = 4;
export const SETTLE_WINDOW = 4;

const FIRST_NOTE = 1;
const CLOCK_EPSILON = 1e-8;
const SWAY_ONLY = Object.freeze(['sway']);
const BOTH_GESTURES = Object.freeze(['sway', 'toss']);
const NO_SUSTAINS = Object.freeze([]);
const CARAMEL_SUSTAINS = Object.freeze([
  Object.freeze({ startBeat: 17, endBeat: 20 }),
  Object.freeze({ startBeat: 37, endBeat: 40 }),
]);
const SWAY_DEAD_ZONE = .045;
const SWAY_TURN_STRENGTH = .10;
const SWAY_FULL_STRENGTH = .145;
const SWAY_TURN_SECONDS = .055;
const SWAY_EXCURSION_SECONDS = .32;
const SUSTAIN_REQUIRED_SECONDS = .71;
const SUSTAIN_DECAY_PER_SECOND = .20;
const MAX_SWAY_SAMPLE_GAP = .12;

// Each row supplies the three courses for a dessert in campaign unlock order.
const DESSERT_TIERS = [
  [1, 1, 2], [2, 2, 3], [2, 3, 3], // 橱窗初见
  [2, 3, 3], [3, 3, 3], [3, 3, 4], // 果香花园
  [3, 3, 4], [3, 4, 4], [3, 4, 5], // 浓香甜点
  [3, 3, 4], [3, 4, 4], [4, 4, 5], // 工坊新作
  [4, 4, 5], [4, 5, 5], [4, 5, 5], // 经典回归
];
const TIERS = [
  { label: '疏拍轻摇', perfectWindowMs: 72, greatWindowMs: 135, goodWindowMs: 180, targetShare: .48, tossShare: .22,
    phrases: ['.s.s.s.s.s.s.s.s', '.s.sst.s.s.t.s.s'] },
  { label: '轻摇轻颠', perfectWindowMs: 68, greatWindowMs: 125, goodWindowMs: 170, targetShare: .51, tossShare: .30,
    phrases: ['.s.ss.tss.sts.s.', 'ss.t.sst.s.sst.s', '.s.stsst.stss.ss'] },
  { label: '连续摇颠', perfectWindowMs: 62, greatWindowMs: 120, goodWindowMs: 165, targetShare: .54, tossShare: .36,
    phrases: ['sst.ssts.st.ssts', 'ssstss.tsstss.st', 'sststssst.stssts'] },
  { label: '密拍摇颠', perfectWindowMs: 56, greatWindowMs: 115, goodWindowMs: 160, targetShare: .57, tossShare: .42,
    phrases: ['sstsstt.sstssts.', 'ssststssts.tstss', 'sstssttsssststss'] },
  { label: '连续轻颠', perfectWindowMs: 50, greatWindowMs: 110, goodWindowMs: 155, targetShare: .60, tossShare: .48,
    phrases: ['ssttstssstt.ssts', 'stssttstss.tsstt', 'ssttststtsststss'] },
];
const noteKinds = { s: 'sway', t: 'toss', '.': null };

export const PUDDING_ORDERS = Object.freeze(CAMPAIGN_ORDERS.map((source, index) => {
  const track = trackForOrder(source);
  const beatLength = 60 / track.bpm;
  const barLength = track.beatsPerBar * beatLength;
  const bars = Math.ceil(30 / barLength) + source.stage - 1;
  const beats = bars * track.beatsPerBar;
  const difficulty = DESSERT_TIERS[Math.floor(index / 3)][source.stage - 1];
  const { label, perfectWindowMs, greatWindowMs, goodWindowMs, targetShare, tossShare, phrases } = TIERS[difficulty - 1];
  const phrase = phrases[source.stage - 1];
  // Keep the opening downbeat and final quarter beat free of gestures.
  const cues = Array.from({ length: beats - 1 }, (_, beat) =>
    beat === 0 ? null : noteKinds[phrase[beat % phrase.length]]);
  const target = Math.min(40, Math.round(cues.filter(Boolean).length * (targetShare + .025 * (source.stage - 1))));
  const tossTarget = Math.round(cues.filter(kind => kind === 'toss').length * tossShare);
  const sustainSections = index === 2 ? CARAMEL_SUSTAINS : NO_SUSTAINS;
  for (const { startBeat, endBeat } of sustainSections) cues.fill('sway', startBeat, endBeat + 1);
  return Object.freeze({
    ...source, track, bars, beats, beatLength, target, tossTarget, difficulty,
    gestureKinds: index === 0 ? SWAY_ONLY : BOTH_GESTURES, sustainSections,
    difficultyLabel: index === 1 ? '疏拍轻颠' : label,
    perfectWindowMs: index === 1 ? 70 : perfectWindowMs,
    greatWindowMs: index === 1 ? 130 : greatWindowMs,
    goodWindowMs: index === 1 ? 175 : goodWindowMs,
    duration: bars * barLength, cues: Object.freeze(cues), settleWindow: SETTLE_WINDOW,
  });
}));

export function chartAccent(order, songTime, kind) {
  if (!Number.isFinite(songTime) || songTime < 0 || songTime >= order.duration) return null;
  const id = Math.round(songTime / order.beatLength);
  const errorSeconds = songTime - id * order.beatLength;
  const cue = order.cues[id];
  const windowSeconds = order.goodWindowMs / 1000;
  if (!cue || cue !== kind || Math.abs(errorSeconds) > windowSeconds + CLOCK_EPSILON) return null;
  return { id, errorSeconds, windowSeconds };
}

export function timingTier(order, errorMs) {
  const distance = Math.abs(errorMs);
  if (distance <= order.perfectWindowMs + CLOCK_EPSILON) return 'perfect';
  return distance <= order.greatWindowMs + CLOCK_EPSILON ? 'great' : 'good';
}

export function createBeatFeedback(order) {
  const matched = new Set();
  const sustains = (order.sustainSections ?? NO_SUSTAINS).map(section => ({
    ...section,
    start: (section.startBeat - .5) * order.beatLength,
    end: (section.endBeat + .5) * order.beatLength,
    progress: 0, direction: 0, candidate: 0, candidateTime: 0, allowance: 0,
    sampledAt: null, resolved: false,
  }));
  let nextNote = FIRST_NOTE;
  let lastHitId = 0;
  let streak = 0;
  let pending = [];

  function acceptHit(hit, songTime = hit?.timingAt ?? hit?.at) {
    if (!hit || hit.id <= lastHitId || !Number.isFinite(songTime)) return null;
    lastHitId = hit.id;
    streak = hit.streak;
    const beatId = hit.accentId;
    const matchedCue = hit.bonus > 0 && order.cues[beatId] === hit.kind;
    if (!matchedCue || matched.has(beatId)) return null;
    matched.add(beatId);
    const feedback = {
      tier: timingTier(order, hit.timingErrorMs), kind: hit.kind, points: hit.points, bonus: hit.bonus, streak,
      direction: hit.direction, beatId, errorMs: hit.timingErrorMs,
      // Early hits may flash at the beat. A late hit must wait until the gesture really happened.
      at: Math.max(songTime, beatId * order.beatLength), brokeStreak: false,
    };
    pending.push(feedback);
    return feedback;
  }

  function sustainAt(songTime) {
    const section = sustains.find(({ startBeat, end }) =>
      songTime >= (startBeat - BEAT_LOOKAHEAD) * order.beatLength
      && songTime <= end);
    if (!section) return null;
    const { startBeat, endBeat, start, progress } = section;
    return {
      startBeat, endBeat, progress, active: songTime >= start,
    };
  }

  function sampleSustain(songTime, lateral) {
    const section = sustains.find(({ start, end, resolved }) => !resolved && songTime >= start && songTime <= end);
    if (!section || !Number.isFinite(lateral)) return;
    const dt = section.sampledAt === null ? 0 : songTime - section.sampledAt;
    if (dt < 0) return;
    section.sampledAt = songTime;

    const strength = Math.abs(lateral);
    const direction = strength >= SWAY_TURN_STRENGTH && dt <= MAX_SWAY_SAMPLE_GAP ? Math.sign(lateral) : 0;
    if (direction && direction !== section.direction) {
      section.candidateTime = direction === section.candidate ? section.candidateTime + dt : 0;
      section.candidate = direction;
      if (section.candidateTime >= SWAY_TURN_SECONDS) {
        section.direction = direction;
        section.allowance = SWAY_EXCURSION_SECONDS;
      }
    } else {
      section.candidate = 0;
      section.candidateTime = 0;
    }

    // One continuous push has a finite contribution. Replenishing it requires a real reversal.
    const energy = dt <= MAX_SWAY_SAMPLE_GAP && Math.sign(lateral) === section.direction
      ? Math.max(0, Math.min(1, (strength - SWAY_DEAD_ZONE) / (SWAY_FULL_STRENGTH - SWAY_DEAD_ZONE))) : 0;
    const credit = Math.min(section.allowance, dt * energy);
    section.allowance -= credit;
    section.progress = credit > 0
      ? Math.min(1, section.progress + credit / SUSTAIN_REQUIRED_SECONDS)
      : Math.max(0, section.progress - SUSTAIN_DECAY_PER_SECOND * dt);
    if (section.progress < 1) return;
    section.resolved = true;
    pending.push({ type: 'sustain', tier: 'great', at: songTime, startBeat: section.startBeat, progress: 1 });
  }

  function advance(songTime, { through = songTime, reportMisses = true } = {}) {
    if (!Number.isFinite(songTime)) return [];
    const ready = pending.filter(event => event.at <= songTime + CLOCK_EPSILON);
    pending = pending.filter(event => event.at > songTime + CLOCK_EPSILON);

    const observedThrough = Math.min(songTime, through);
    while (nextNote < order.cues.length) {
      const at = nextNote * order.beatLength + order.goodWindowMs / 1000;
      if (observedThrough <= at + CLOCK_EPSILON) break;
      const beatId = nextNote++;
      const kind = order.cues[beatId];
      if (reportMisses && kind && !matched.has(beatId)) {
        ready.push({ tier: 'miss', kind, points: 0, bonus: 0, streak, beatId, at, errorMs: null, brokeStreak: false });
      }
    }
    for (const section of sustains) {
      const at = section.end;
      if (section.resolved || songTime <= at + CLOCK_EPSILON) continue;
      section.resolved = true;
      if (reportMisses) ready.push({ type: 'sustain', tier: 'miss', at, startBeat: section.startBeat, progress: section.progress });
    }
    return ready.sort((first, second) => first.at - second.at);
  }

  function reset(songTime, { interrupted = false } = {}) {
    pending = [];
    if (interrupted) {
      streak = 0;
    }
    for (const section of sustains) {
      section.sampledAt = null;
      section.candidate = 0;
      section.candidateTime = 0;
    }
    advance(songTime, { reportMisses: false });
  }

  return { acceptHit, advance, reset, sustainAt, sampleSustain };
}

export function shouldPrepareToServe(order, snapshot) {
  return snapshot.phase === 'playing' && snapshot.remaining <= order.beatLength * SETTLE_BEATS
    && snapshot.count >= order.target && snapshot.tossCount >= order.tossTarget
    && snapshot.sections.every(count => count >= snapshot.sectionTarget);
}
