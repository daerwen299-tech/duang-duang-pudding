import { BEAT_SECONDS, CAMPAIGN_MUSIC_DURATION_SECONDS, MUSIC_DURATION_SECONDS, MUSIC_SAMPLE_RATE, prepareMusicSamples } from './music.mjs';

const SAMPLE_RATE = 16_000;
const ACCENT_SECONDS = 2 * BEAT_SECONDS;
export const ACCENT_WINDOW_SECONDS = 0.100;
const MUSIC_GAIN = 0.86;
const MASTER_GAIN = 0.74;
const STOP_FADE_SECONDS = 0.055;
const TAU = 2 * Math.PI;

const midi = note => 440 * 2 ** ((note - 69) / 12);

function addTone(samples, at, length, frequency, amplitude, glide = 0) {
  const offset = Math.round(at * SAMPLE_RATE);
  const end = Math.min(samples.length, offset + Math.round(length * SAMPLE_RATE));
  for (let index = offset; index < end; index++) {
    const time = (index - offset) / SAMPLE_RATE;
    const phase = TAU * (frequency * time + glide * time ** 2 / (2 * length));
    const attack = Math.min(1, time / 0.006);
    const release = Math.min(1, (length - time) / 0.06);
    const envelope = amplitude * attack * release * Math.exp(-2.4 * time / length);
    samples[index] += envelope * (Math.sin(phase) + 0.2 * Math.sin(2.01 * phase));
  }
}

function background(context, samples) {
  const buffer = context.createBuffer(1, samples.length, MUSIC_SAMPLE_RATE);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

export function renderFeedbackSamples(kind, onBeat, precise, streak) {
  const duration = kind === 'unlock' ? 0.64 : kind === 'serve' ? 0.48 : kind === 'spill' ? 0.31 : 0.32;
  const samples = new Float32Array(Math.round(duration * SAMPLE_RATE));
  if (kind === 'unlock') {
    addTone(samples, 0.04, 0.21, midi(77), 0.18);
    addTone(samples, 0.11, 0.23, midi(81), 0.19);
    addTone(samples, 0.18, 0.25, midi(84), 0.19);
    addTone(samples, 0.25, 0.37, midi(89), 0.20);
  } else if (kind === 'serve') {
    addTone(samples, 0, 0.20, midi(72), 0.22);
    addTone(samples, 0.075, 0.22, midi(76), 0.19);
    addTone(samples, 0.14, 0.30, midi(79), 0.18);
  } else if (kind === 'yokan-land') {
    addTone(samples, 0, 0.19, 115, 0.20, -130);
    addTone(samples, 0, 0.065, 207, 0.08, -340);
  } else if (kind === 'spill') {
    // A soft fall, followed by two smaller wet impacts.
    addTone(samples, 0, 0.19, 205, 0.22, -130);
    addTone(samples, 0.052, 0.15, 346, 0.12, -241);
    addTone(samples, 0.11, 0.19, 260, 0.075, -188);
  } else {
    const tossed = kind === 'toss';
    addTone(samples, 0, 0.14, tossed ? 435 : 350, 0.29, tossed ? -195 : -155);
    addTone(samples, 0.014, 0.085, tossed ? 804 : 663, 0.058, -192);
    if (onBeat) addTone(samples, 0.014, 0.17, midi(79), 0.13);
    if (precise) addTone(samples, 0.033, 0.195, midi(84), 0.13);
    if (streak >= 2) {
      const upperNote = [86, 88, 91, 96][streak - 2];
      addTone(samples, 0.082, 0.22, midi(upperNote), 0.115);
    }
  }
  return { samples, sampleRate: SAMPLE_RATE };
}

export function feedbackClip(context, kind, onBeat, precise, streak) {
  const { samples, sampleRate } = renderFeedbackSamples(kind, onBeat, precise, streak);
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

export function audibleContextTime(context, eventPerfMs, now) {
  let stamp;
  try { stamp = context.getOutputTimestamp?.(); } catch { /* Use the latency estimate below. */ }
  if (stamp && Number.isFinite(stamp.contextTime) && stamp.contextTime >= 0
    && Number.isFinite(stamp.performanceTime) && stamp.performanceTime > 0
    && Math.abs(stamp.performanceTime - now) <= 1_000
    && stamp.contextTime <= context.currentTime + 0.01) {
    return stamp.contextTime + (eventPerfMs - stamp.performanceTime) / 1000;
  }
  const latency = [context.outputLatency, context.baseLatency].find(value => Number.isFinite(value) && value >= 0) ?? 0;
  return context.currentTime - latency + (eventPerfMs - now) / 1000;
}

export function createServeSound(options = {}) {
  const {
    tempoScale = 1,
    everyBeat = false,
    AudioContext = globalThis.AudioContext,
    webkitAudioContext = globalThis.webkitAudioContext,
    performance = globalThis.performance,
    setTimeout = globalThis.setTimeout?.bind(globalThis),
  } = options;
  if (!Number.isFinite(tempoScale) || tempoScale <= 0) throw new RangeError('Audio tempo scale must be positive.');
  const accentInterval = (everyBeat ? BEAT_SECONDS : ACCENT_SECONDS) / tempoScale;
  const sampleDuration = everyBeat ? CAMPAIGN_MUSIC_DURATION_SECONDS : MUSIC_DURATION_SECONDS;
  const trackDuration = sampleDuration / tempoScale;
  let context;
  let master;
  let musicBuffer;
  let music;
  let pendingSamples = prepareMusicSamples(() => new Promise(resolve => setTimeout
    ? setTimeout(resolve, 0)
    : resolve()), { everyBeat });
  let serial = 0;
  let muted = false;
  const feedback = new Map();

  async function unlock() {
    const Audio = AudioContext ?? webkitAudioContext;
    if (!Audio) return false;
    try {
      if (!context) {
        context = new Audio({ latencyHint: 'interactive' });
        master = context.createGain();
        master.gain.value = muted ? 0 : MASTER_GAIN;
        master.connect(context.destination);
      }
      if (context.state !== 'running') await context.resume();
      if (!musicBuffer) {
        const samples = await pendingSamples;
        musicBuffer ??= background(context, samples);
        pendingSamples = null;
      }
      return context.state === 'running';
    } catch {
      return false;
    }
  }

  function stop() {
    if (!music) return;
    const { source, gain, when, stopAt } = music;
    music = null;
    const now = context.currentTime;
    if (now >= stopAt) return;
    if (now < when) {
      source.stop();
      return;
    }
    const fadeStart = Math.max(when, stopAt - STOP_FADE_SECONDS);
    const volume = everyBeat && now > fadeStart ? MUSIC_GAIN * (stopAt - now) / (stopAt - fadeStart) : MUSIC_GAIN;
    if (everyBeat) gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.linearRampToValueAtTime(0, Math.min(stopAt, now + STOP_FADE_SECONDS));
    source.stop(Math.min(stopAt, now + STOP_FADE_SECONDS));
  }

  function start(elapsed = 0, duration = trackDuration) {
    stop();
    if (context?.state !== 'running' || !musicBuffer) return false;
    if (!everyBeat) {
      elapsed = 0;
      duration = trackDuration;
    }
    if (!Number.isFinite(elapsed) || !Number.isFinite(duration)
      || elapsed < 0 || elapsed >= duration || duration > trackDuration + 1e-9) return false;
    const offset = elapsed * tempoScale;
    const playLength = (duration - elapsed) * tempoScale;
    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = musicBuffer;
      if (!everyBeat) source.loop = true;
      if (tempoScale !== 1) source.playbackRate.value = tempoScale;
      gain.gain.value = MUSIC_GAIN;
      source.connect(gain);
      gain.connect(master);
      const when = context.currentTime + (everyBeat ? 0.025 : 0.18);
      const stopAt = when + duration - elapsed;
      if (everyBeat) {
        gain.gain.setValueAtTime(MUSIC_GAIN, Math.max(when, stopAt - STOP_FADE_SECONDS));
        gain.gain.linearRampToValueAtTime(0, stopAt);
      }
      const generation = ++serial;
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (music?.generation === generation) music = null;
      };
      source.start(when, offset, Math.min(sampleDuration - offset, playLength));
      music = { source, gain, when, stopAt, elapsed, duration, generation, startedAt: performance.now() };
      return true;
    } catch {
      music = null;
      return false;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, context.currentTime, 0.015);
  }

  const hasClock = () => Boolean(music && context.state === 'running');

  function elapsedAt(eventPerfMs) {
    if (!hasClock() || !Number.isFinite(eventPerfMs)
      || eventPerfMs < music.startedAt) return null;
    return music.elapsed + audibleContextTime(context, eventPerfMs, performance.now()) - music.when;
  }

  function beatAt(eventPerfMs) {
    const elapsed = elapsedAt(eventPerfMs);
    if (elapsed === null || elapsed + 1e-9 < music.elapsed || elapsed + 1e-9 >= music.duration) return null;
    return Math.floor((elapsed + 1e-9) / (BEAT_SECONDS / tempoScale));
  }

  function songTime(eventPerfMs) {
    const elapsed = elapsedAt(eventPerfMs);
    return elapsed === null ? null : Math.max(0, Math.min(music.duration, elapsed));
  }

  function accentAt(eventPerfMs) {
    const elapsed = elapsedAt(eventPerfMs);
    if (elapsed === null || (!everyBeat && muted)) return null;
    const beatIndex = Math.round(elapsed / accentInterval);
    const accent = beatIndex * accentInterval;
    const errorSeconds = elapsed - accent;
    if (elapsed + 1e-9 >= music.duration || beatIndex < 0 || accent + 1e-9 >= music.duration
      || (everyBeat && accent + 1e-9 < music.elapsed)
      || Math.abs(errorSeconds) > ACCENT_WINDOW_SECONDS + 1e-9) return null;
    return { id: everyBeat ? beatIndex : music.generation + ':' + beatIndex, errorSeconds };
  }

  function playFeedback(kind, onBeat = false, precise = false, streak = 0) {
    if (muted || context?.state !== 'running') return;
    try {
      const key = `${kind}:${onBeat}:${precise}:${streak}`;
      if (!feedback.has(key)) feedback.set(key, feedbackClip(context, kind, onBeat, precise, streak));
      const source = context.createBufferSource();
      source.buffer = feedback.get(key);
      source.connect(master);
      source.onended = () => source.disconnect();
      source.start();
    } catch {
      // The physical feedback remains active when audio output is unavailable.
    }
  }

  return {
    unlock, start, stop, setMuted, accentAt, beatAt, songTime, hasClock,
    hit(kind, bonus, streak = 0, precise = false) {
      const onBeat = bonus > 0;
      const streakTier = onBeat && streak >= 2 ? Math.min(5, Math.floor(streak)) : 0;
      playFeedback(kind === 'toss' ? 'toss' : 'sway', onBeat, onBeat && precise, streakTier);
    },
    served() { playFeedback('serve'); },
    celebrate() { playFeedback('unlock'); },
    spilled() { playFeedback('spill'); },
  };
}
