import { createPhysics, PLATE_RADIUS, STEP_SECONDS } from '../stage-a/physics.mjs';
import { PUDDING, RISKS } from '../stage-b/profile.mjs';
import { ACCENT_WINDOW_SECONDS } from './sound.mjs';
import { dessertMaterial } from './materials.mjs';

const SETTLE_SECONDS = 0.75;
const END_SETTLE_WINDOW_SECONDS = 3;
const SONG_SECTIONS = 3;
const START_STRENGTH = 0.21;
const REST_STRENGTH = 0.095;
const REST_SECONDS = 0.065;
const REVERSAL_SECONDS = 0.17;
const REVERSAL_DWELL = 0.035;
const REVERSAL_FRESHNESS = 0.025;
const REVERSAL_MIN_STRENGTH = 0.28;
const REVERSAL_PEAK_RATIO = 0.82;
const REVERSAL_HOLD_RATIO = 0.73;
const REPEAT_TOSS_SECONDS = 0.24;
const AXIS_DOMINANCE = 1.15;
const PHYSICAL_DELAY = 0.025;
const QUALIFICATION_SECONDS = 0.44;
const MAX_TIMING_BONUS = 25;
const SWING_LOOKBACK = 0.26;

const LEAN_WARNING = 0.017;
const EDGE_WARNING = 0.039;
const IMPACT_WARNING = 0.78;
const SWAY = { eventType: 'sway_peak', minimum: 0.0025, ideal: 0.0065, excessive: 0.015 };
const TOSS = { eventType: 'vertical_rebound', minimum: 0.035, ideal: 0.115, excessive: 0.30 };
const clamp01 = number => Math.max(0, Math.min(1, number));
const signal = value => Number.isFinite(value) ? value : 0;

function qualityPoints(event, shape, state) {
  const size = Math.abs(event.value);
  const fullness = clamp01((size - shape.minimum) / (shape.ideal - shape.minimum));
  const overshoot = clamp01((size - shape.excessive) / shape.excessive);
  const nearEdge = clamp01((Math.hypot(state.baseX, state.baseZ) - 0.029) / 0.046);
  return Math.round(Math.max(60, 65 + 35 * fullness - 36 * overshoot - 10 * nearEdge));
}

export function createServeTray(material) {
  return createPhysics(dessertMaterial(material)?.parameters ?? PUDDING.parameters);
}

export function createServeGame({
  accentAt = null, duration = 25, target = 8, tossTarget = 0, material, holdUntilEnd = false,
  physics = createServeTray(material), allowMixedAxes = false, settleWindow = END_SETTLE_WINDOW_SECONDS,
  gestureKinds = ['sway', 'toss'], actionTiming = false, hitTarget = 0,
} = {}) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(target) || target <= 0
    || !Number.isInteger(tossTarget) || tossTarget < 0 || tossTarget > target) {
    throw new RangeError('Serve game requires a positive duration and valid whole-number rebound targets.');
  }
  const requiredHits = actionTiming ? hitTarget : 0;
  const profile = dessertMaterial(material);
  const edgeLimit = profile?.edgeLimit ?? RISKS.edgeLimit;
  const leanLimit = profile?.leanLimit ?? RISKS.leanLimit;
  const impactLimit = profile?.impactLimit ?? RISKS.impactLimit;
  const { contactRadius } = physics.state;
  const edgeWarning = contactRadius ? contactRadius * 0.62 : Math.min(EDGE_WARNING, edgeLimit * 0.75);
  const settleEdge = contactRadius ? contactRadius * 0.86 : edgeWarning;
  const leanWarning = Math.min(LEAN_WARNING, leanLimit * 0.65);
  const impactWarning = Math.min(IMPACT_WARNING, impactLimit * 0.8);
  const deadline = holdUntilEnd ? duration + settleWindow : duration;
  const sectionTarget = holdUntilEnd ? Math.floor(target / 4) : 0;
  const scoresSway = gestureKinds.includes('sway');
  const scoresToss = gestureKinds.includes('toss');
  const usedAccents = new Set();
  let phase = 'playing';
  let score = 0;
  let count = 0;
  let tossCount = 0;
  let streak = 0;
  let bestStreak = 0;
  let lastHit = null;
  let judgements = [];
  let timingThrough = 0;
  let lastSwingTime = -Infinity;
  const waiting = [];
  let warning = null;
  let reason = null;
  let pending = null;
  let previousAction = null;
  let armed = true;
  let restSince = null;
  let edgeSeconds = 0;
  let leanSeconds = 0;
  let settleSeconds = 0;
  let impactWarningUntil = 0;
  let sections = Object.freeze(Array(SONG_SECTIONS).fill(0));

  function snapshot() {
    return {
      phase,
      score,
      count,
      target,
      tossCount,
      accentCount: usedAccents.size, hitTarget: requiredHits,
      streak,
      bestStreak,
      remaining: Math.max(0, duration - physics.state.time),
      settleRemaining: phase === 'settling' ? Math.max(0, deadline - physics.state.time) : 0,
      settleProgress: clamp01(settleSeconds / SETTLE_SECONDS),
      sectionTarget,
      sections,
      warning,
      reason,
      lastHit,
      judgements,
      timingThrough,
      active: Boolean(pending),
    };
  }

  const goalsMet = () => count >= target && tossCount >= tossTarget;

  function close(nextPhase, message) {
    phase = nextPhase;
    reason = message;
    warning = null;
    pending = null;
  }

  function observeSwayReversal(action, sway, direction, strength, time) {
    if (action?.kind !== 'sway') return false;
    if (sway && direction === action.direction) {
      action.peak = Math.max(action.peak, strength);
    }
    const threshold = Math.max(REVERSAL_MIN_STRENGTH, action.peak * REVERSAL_PEAK_RATIO);
    // The release band accommodates normal between-sample decay in touch input.
    if (!sway || direction === action.direction || strength < threshold * REVERSAL_HOLD_RATIO) {
      action.reverseSince = null;
      return false;
    }
    if (strength >= threshold) {
      action.reverseSince ??= time;
      action.strongReverseAt = time;
    }
    return action.reverseSince !== null
      && time - action.reverseSince >= REVERSAL_DWELL
      && time - action.strongReverseAt <= REVERSAL_FRESHNESS
      && time - action.started >= REVERSAL_SECONDS;
  }

  function qualify(input, time, motionTiming) {
    const x = signal(input.x);
    const y = signal(input.y);
    const side = Math.abs(x);
    const vertical = Math.abs(y);
    if (Math.max(side, vertical) <= REST_STRENGTH) {
      restSince ??= time;
      if (time - restSince >= REST_SECONDS) armed = true;
    } else {
      restSince = null;
    }
    if (previousAction?.kind === 'toss' && y <= -START_STRENGTH) {
      previousAction.braked = true;
    }
    if (pending && time - pending.started > QUALIFICATION_SECONDS) pending = null;

    // Both axes always drive the tray. One dominant action can qualify;
    // an equally strong upward diagonal uses the toss qualification.
    const sway = scoresSway && side >= START_STRENGTH && (allowMixedAxes ? side > vertical : side >= vertical * AXIS_DOMINANCE);
    const toss = scoresToss && y >= START_STRENGTH && (allowMixedAxes ? y >= side : y >= side * AXIS_DOMINANCE);
    const reversesSway = observeSwayReversal(previousAction, sway, Math.sign(x), side, time);
    if (pending || (!sway && !toss)) return;
    const kind = sway ? 'sway' : 'toss';
    const direction = sway ? Math.sign(x) : 1;
    const separation = previousAction ? time - previousAction.started : Infinity;
    const repeatsToss = kind === 'toss' && previousAction?.kind === 'toss'
      && previousAction.braked && separation >= REPEAT_TOSS_SECONDS;
    if (!armed && !reversesSway && !repeatsToss) return;
    armed = false;
    let timingAt;
    let peakTime;
    if (motionTiming) {
      const swing = input.swing?.[kind];
      timingAt = time;
      if (swing?.direction === direction && swing.time > lastSwingTime
        && swing.time >= Math.max(0, time - SWING_LOOKBACK) && swing.time <= time + STEP_SECONDS) {
        timingAt = swing.time;
        peakTime = swing.peakTime;
      }
      lastSwingTime = timingAt;
    }
    previousAction = {
      kind, direction, started: time, timingAt, peakTime, braked: false,
      peak: sway ? side : vertical, reverseSince: null, strongReverseAt: -Infinity,
    };
    pending = previousAction;
  }

  function registerRebound(state) {
    if (!pending) return;
    const { kind, direction, started, timingAt, peakTime } = pending;
    const shape = kind === 'sway' ? SWAY : TOSS;
    const first = state.events.find(event => event.type === shape.eventType
      && event.time >= started + PHYSICAL_DELAY
      && event.time <= started + QUALIFICATION_SECONDS
      && event.time < duration
      && Math.sign(event.value) === (kind === 'sway' ? -direction : 1));
    if (!first) return;
    pending = null;
    if (Math.abs(first.value) < shape.minimum) return;

    const peak = peakTime?.();
    const at = Number.isFinite(peak) && peak >= timingAt && peak <= first.time ? peak : timingAt ?? first.time;
    const basePoints = qualityPoints(first, shape, state);
    registerHit({ kind, direction, at: first.time, timingAt: at, basePoints }, false);
  }

  function registerStrokes(input, state) {
    for (const { kind, direction, time, strength } of input.takeStrokes()) {
      if (time < 0 || time >= duration || !(kind === 'sway' ? scoresSway : scoresToss)) continue;
      const shape = kind === 'sway' ? SWAY : TOSS;
      // Map finger speed onto the same quality curve without waiting for a spring peak.
      const basePoints = qualityPoints({ value: shape.ideal * strength / .45 }, shape, state);
      registerHit({ kind, direction, at: time, timingAt: time, basePoints }, true);
    }
  }

  function registerHit(hit, touch) {
    const { kind, timingAt: at, basePoints } = hit;
    score += basePoints;
    count++;
    if (kind === 'toss') tossCount++;
    if (holdUntilEnd) {
      const section = Math.min(SONG_SECTIONS - 1, Math.floor(hit.at * SONG_SECTIONS / duration));
      const nextSections = [...sections];
      nextSections[section]++;
      sections = Object.freeze(nextSections);
    }
    hit.id = count;
    if (actionTiming && !touch) {
      const candidates = [];
      for (const time of at === hit.at ? [at] : [at, hit.at]) {
        // Keep the alternate in contention if another rebound wins the nearest note.
        const nearest = accentAt?.(time, kind);
        for (const accent of nearest?.fallback ? [nearest, nearest.fallback] : [nearest]) {
          if (accent?.id != null && Number.isFinite(accent.errorSeconds) && !usedAccents.has(accent.id)
            && !waiting.some(entry => entry.winner?.accent.id === accent.id)) {
            candidates.push({ accent, time, distance: Math.abs(accent.errorSeconds) });
          }
        }
      }
      waiting.push({ hit, candidates });
    } else {
      const nearest = accentAt?.(at, kind);
      scoreHit(hit, nearest?.fallback && usedAccents.has(nearest.id) ? nearest.fallback : nearest);
    }
    if (!holdUntilEnd && goalsMet()) phase = 'settling';
  }

  function scoreHit(hit, accent) {
    const freshAccent = accent?.id != null && Number.isFinite(accent.errorSeconds) && !usedAccents.has(accent.id);
    const chartWindow = accent?.windowSeconds;
    const errorFraction = freshAccent ? Math.abs(accent.errorSeconds) / (chartWindow ?? ACCENT_WINDOW_SECONDS) : Infinity;
    const roundedBonus = Math.round(MAX_TIMING_BONUS * clamp01(1 - errorFraction ** 2));
    // An explicitly timed chart includes its edge; default accents retain the original bonus curve.
    const timingBonus = chartWindow && errorFraction <= 1 + 1e-7 ? Math.max(1, roundedBonus) : roundedBonus;
    let bonus = 0;
    let timingErrorMs = null;
    if (timingBonus > 0) {
      usedAccents.add(accent.id);
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      const multiplier = 1 + 0.25 * Math.min(4, streak - 1);
      bonus = Math.round(timingBonus * multiplier);
      timingErrorMs = Math.round(accent.errorSeconds * 1000) || 0;
    } else {
      streak = 0;
    }
    score += bonus;
    lastHit = Object.freeze({
      ...hit, points: hit.basePoints + bonus, bonus, timingBonus, timingErrorMs, streak,
      accentId: bonus > 0 ? accent.id : null,
    });
    judgements.push(lastHit);
  }

  function resolveTiming(motionTiming, swingFloor, interrupted = false) {
    // No sample from a later step can reach earlier than this, except an
    // already armed gesture that still needs its real physical rebound.
    const safeFloor = Math.min(swingFloor ?? -Infinity, physics.state.time);
    const next = !interrupted && phase === 'playing'
      ? Math.min(Math.max(lastSwingTime, safeFloor, physics.state.time - (motionTiming ? SWING_LOOKBACK : 0)),
        pending?.timingAt ?? Infinity)
      : Infinity;
    while (waiting.length) {
      const entry = waiting[0];
      if (!entry.candidates.length) {
        waiting.shift();
        const { winner, hit } = entry;
        scoreHit(winner ? { ...hit, timingAt: winner.time } : hit, winner?.accent);
        continue;
      }
      let best;
      let owner;
      for (const candidateEntry of waiting) {
        for (const candidate of candidateEntry.candidates) {
          if (!best || candidate.distance < best.distance) {
            best = candidate;
            owner = candidateEntry;
          }
        }
      }
      const beatAt = best.time - best.accent.errorSeconds;
      // Award the closest candidate itself, but emit hits in physical order for streak scoring.
      if (best.distance > 1e-8 && next <= beatAt + best.distance + 1e-8) break;
      owner.winner = best;
      owner.candidates = [];
      for (const other of waiting) {
        other.candidates = other.candidates.filter(({ accent }) => accent.id !== best.accent.id);
      }
    }
    timingThrough = Math.max(0, Math.min(next, physics.state.time, ...waiting.map(({ hit }) => hit.timingAt)));
  }

  function inspectRisk(state) {
    const lean = Math.hypot(state.bendX, state.bendZ);
    const edge = Math.hypot(state.baseX, state.baseZ);
    leanSeconds = lean >= leanLimit ? leanSeconds + STEP_SECONDS : 0;
    if (!contactRadius) edgeSeconds = edge >= edgeLimit ? edgeSeconds + STEP_SECONDS : 0;
    const landing = state.events.find(event => event.type === 'landing');
    if (landing?.value >= impactWarning) impactWarningUntil = state.time + 0.4;
    if (state.fallen || (!contactRadius && (edge >= PLATE_RADIUS || edgeSeconds >= RISKS.recoverySeconds))) {
      const reason = state.fallKind === 'toss' ? '甜品颠出了盘子'
        : profile ? '甜品滑出了盘子' : '布丁滑出了盘子';
      close('spill', reason);
      return;
    }
    if (leanSeconds >= RISKS.recoverySeconds) {
      close('spill', profile ? '甜品侧弯失控' : '布丁侧弯失控');
      return;
    }
    if (landing?.value >= impactLimit) {
      close('spill', '落盘太重');
      return;
    }
    if (edge >= edgeWarning) warning = '靠近盘沿，轻轻端平';
    else if (lean >= leanWarning) warning = '侧弯偏大，先收稳';
    else if (state.time < impactWarningUntil) warning = '落盘偏重，下次轻一点';
    else warning = null;
  }

  function settle(input, previous, state) {
    const quiet = Math.max(Math.abs(signal(input.x)), Math.abs(signal(input.y))) <= REST_STRENGTH
      && Math.hypot(state.tiltX, state.tiltZ) <= 0.10;
    const steady = state.contact
      && Math.hypot(state.plateVX, state.plateVY) <= 0.026
      && Math.hypot(state.bendX, state.bendZ) <= 0.0055
      && Math.hypot(state.baseX - previous.baseX, state.baseZ - previous.baseZ) <= 0.024 * STEP_SECONDS
      && Math.abs(state.bodyHeight - previous.bodyHeight) <= 0.036 * STEP_SECONDS
      && Math.hypot(state.baseX, state.baseZ) < settleEdge;
    settleSeconds = quiet && steady ? settleSeconds + STEP_SECONDS : 0;
    if (settleSeconds + 1e-8 >= SETTLE_SECONDS) {
      settleSeconds = SETTLE_SECONDS;
      close('served', profile ? '甜品上桌' : '布丁上桌');
    }
  }

  function step(input = {}, observeSteadiness = true, motionTiming = actionTiming && input.swing !== undefined) {
    judgements = [];
    if (phase !== 'playing' && phase !== 'settling') return snapshot();
    const before = physics.state;
    const previous = phase === 'settling'
      ? { baseX: before.baseX, baseZ: before.baseZ, bodyHeight: before.bodyHeight }
      : null;
    const touch = typeof input.takeStrokes === 'function';
    if (!previous && !touch) qualify(input, before.time, motionTiming);
    const state = physics.step(input);
    inspectRisk(state);
    if (phase === 'playing' && touch) registerStrokes(input, state);
    else if (phase === 'playing') registerRebound(state);
    else if (phase === 'settling' && state.time <= deadline) {
      if (observeSteadiness) settle(input, previous, state);
      else settleSeconds = 0;
    }
    if (phase === 'playing' && state.time >= duration) {
      if (holdUntilEnd && usedAccents.size < requiredHits) {
        close('timeout', '踩拍不足，命中 ' + usedAccents.size + '/' + requiredHits);
      } else if (holdUntilEnd && goalsMet()) {
        if (sections.some(hits => hits < sectionTarget)) {
          close('timeout', '回弹太集中，三段都要达到目标');
        } else {
          phase = 'settling';
          pending = null;
        }
      } else {
        close('timeout', count >= target ? '时间到了，轻颠次数还不够' : '时间到了，回弹次数还不够');
      }
    }
    if (phase === 'settling' && state.time >= deadline) close('timeout', '时间到了，盘子还没端稳');
    if (actionTiming) {
      resolveTiming(motionTiming, input.swingFloor);
      if (touch) timingThrough = Math.min(timingThrough, input.strokeFloor);
    }
    return snapshot();
  }

  function discardInput() {
    pending = null;
    previousAction = null;
    armed = false;
    restSince = null;
    if (actionTiming) {
      judgements = [];
      resolveTiming(false, undefined, true);
    }
  }

  function interrupt() {
    if (phase !== 'playing' && phase !== 'settling') return snapshot();
    discardInput();
    settleSeconds = 0;
    streak = 0;
    return snapshot();
  }

  return { physics, step, snapshot, discardInput, interrupt };
}
