import { ACCENT_WINDOW_SECONDS, audibleContextTime, renderFeedbackSamples } from '../serve-playtest/sound.mjs';
import { MENU_TRACK, TRACK_SAMPLE_RATE, prepareTrackSamples } from './tracks.mjs';

const MASTER_GAIN = 0.77;
const PERFORMANCE_GAIN = 0.83;
const MENU_GAIN = 0.49;
const START_LEAD_SECONDS = 0.025;
const FADE_SECONDS = 0.055;
const RESUME_TIMEOUT_MS = 800;
const CACHE_CAPACITY = 5;
const MENU_KEY = MENU_TRACK.id + ':' + MENU_TRACK.bars;
const EPSILON = 1e-8;
const CUE_SAMPLE_RATE = 24_000;

// Each voice specifies onset, duration, pitch, gain and pitch glide in Hz.
const JUDGEMENT_VOICES = {
  perfect: [[0, .071, 320, .22, -135], [0, .074, 784, .41, -55], [0, .045, 1568, .17, -120],
    [.022, .119, 1175, .24, 0], [.048, .13, 1568, .22, 0]],
  great: [[0, .061, 290, .16, -112], [0, .085, 587, .34, -91], [.021, .106, 932, .23, -20]],
  good: [[0, .086, 370, .26, -148], [0, .032, 660, .12, -205]],
  miss: [[0, .072, 315, .28, -65], [.046, .09, 218, .19, -40]],
};
const JUDGEMENT_CRACKLE = { perfect: .17, great: .12, good: .05, miss: .04 };
const SUSTAIN_VOICES = [[0, .082, 365, .22, -164], [0, .126, 523, .28, 0], [.039, .14, 659, .24, 0],
  [.079, .16, 784, .22, 0], [.123, .22, 1047, .25, 0], [.145, .24, 1568, .14, -25]];
const TOSS_VOICE = [.006, .095, 440, .10, -245];
const BREAK_VOICES = [[.093, .10, 400, .24, -115], [.151, .15, 260, .21, -85]];
const COMBO_PITCHES = [1760, 1976, 2217, 2637];

const cacheKey = (track, bars) => track.id + ':' + bars;
const beatSeconds = track => 60 / track.bpm;

function nativeBuffer(context, samples, sampleRate) {
  const ratio = sampleRate / context.sampleRate;
  const length = Math.round(samples.length / ratio);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const channel = buffer.getChannelData(0);
  if (ratio === 1) {
    channel.set(samples);
  } else {
    for (let index = 0; index < length; index++) {
      const position = index * ratio;
      const left = Math.floor(position);
      const right = Math.min(left + 1, samples.length - 1);
      channel[index] = samples[left] + (samples[right] - samples[left]) * (position - left);
    }
  }
  return buffer;
}

function renderCue(voices, crackle) {
  const end = Math.max(...voices.map(([at, length]) => at + length));
  const samples = new Float32Array(Math.ceil(end * CUE_SAMPLE_RATE));
  for (const [at, length, frequency, amplitude, glide] of voices) {
    const offset = Math.floor(at * CUE_SAMPLE_RATE);
    const frames = Math.floor(length * CUE_SAMPLE_RATE);
    for (let frame = 0; frame < frames; frame++) {
      const time = frame / CUE_SAMPLE_RATE;
      const progress = time / length;
      const phase = 2 * Math.PI * time * (frequency + .5 * glide * progress);
      const envelope = Math.min(1, time / .0018) * (1 - progress) ** 2;
      samples[offset + frame] += amplitude * envelope * (.88 * Math.sin(phase) + .12 * Math.sin(2 * phase));
    }
  }
  // A brief unpitched attack reads as a tap through small phone speakers.
  let noiseSeed = 71;
  let previous = 0;
  const tapFrames = Math.round(.017 * CUE_SAMPLE_RATE);
  for (let frame = 0; frame < tapFrames; frame++) {
    noiseSeed = (Math.imul(noiseSeed, 1_664_525) + 1_013_904_223) >>> 0;
    const noise = 2 * (noiseSeed / 0x100000000) - 1;
    const envelope = Math.min(1, frame / 12) * (1 - frame / tapFrames) ** 3;
    samples[frame] += crackle * (noise - previous * .67) * envelope;
    previous = noise;
  }
  return { samples, sampleRate: CUE_SAMPLE_RATE };
}

function renderJudgement(tier, tossed, combo, brokeStreak) {
  const voices = [...JUDGEMENT_VOICES[tier]];
  if (tossed) voices.push(TOSS_VOICE);
  if (combo) voices.push([.071, .143, COMBO_PITCHES[combo - 2], .17, 0]);
  if (combo >= 4) voices.push([.103, .155, COMBO_PITCHES[combo - 2] * 1.25, .095, 0]);
  if (brokeStreak) voices.push(...BREAK_VOICES);
  return renderCue(voices, JUDGEMENT_CRACKLE[tier]);
}

export function createPuddingSound({
  AudioContext = globalThis.AudioContext,
  webkitAudioContext = globalThis.webkitAudioContext,
  performance = globalThis.performance,
  audioSession = globalThis.navigator?.audioSession,
  setTimeout = globalThis.setTimeout?.bind(globalThis),
  clearTimeout = globalThis.clearTimeout?.bind(globalThis),
  onStateChange = () => {},
} = {}) {
  const Audio = AudioContext ?? webkitAudioContext;
  const tracks = new Map();
  const effects = new Map();
  const scheduledHits = new Set();
  const yieldFrame = () => setTimeout ? new Promise(resolve => setTimeout(resolve, 0)) : Promise.resolve();
  let context;
  let master;
  let silence;
  let current;
  let muted = false;
  let missCuePlayed = false;
  let request = 0;

  function isRunning() {
    return context?.state === 'running';
  }

  function waitForResume(resuming) {
    return new Promise(resolve => {
      // Autoplay restrictions and OS interruptions can leave resume() pending indefinitely.
      const timer = setTimeout(() => resolve(isRunning()), RESUME_TIMEOUT_MS);
      Promise.resolve(resuming).then(() => isRunning(), () => false).then(ready => {
        clearTimeout(timer);
        resolve(ready);
      });
    });
  }

  async function unlock() {
    if (!Audio) return false;
    // iOS can otherwise route Web Audio as ambient sound, silenced by the system switch.
    try {
      if (audioSession && audioSession.type !== 'playback') audioSession.type = 'playback';
    } catch {
      // This API is optional; the Web Audio unlock still works without it.
    }
    try {
      if (!context) {
        context = new Audio({ latencyHint: 'interactive' });
        master = context.createGain();
        master.gain.value = muted ? 0 : MASTER_GAIN;
        master.connect(context.destination);
        context.onstatechange = () => onStateChange(context.state);
      }
      const resuming = waitForResume(context.resume());
      // Safari must see a connected source start while the activating click is still on the stack.
      silence ??= context.createBuffer(1, Math.ceil(context.sampleRate * .005), context.sampleRate);
      const source = context.createBufferSource();
      source.buffer = silence;
      source.connect(context.destination);
      source.onended = () => source.disconnect();
      try {
        source.start();
      } catch (error) {
        source.disconnect();
        throw error;
      }
      return await resuming;
    } catch {
      return false;
    }
  }

  async function resume() {
    if (isRunning()) return true;
    if (!context || context.state === 'closed') return false;
    try {
      return await waitForResume(context.resume());
    } catch {
      return false;
    }
  }

  function useCache(key, entry) {
    tracks.delete(key);
    tracks.set(key, entry);
    if (tracks.size > CACHE_CAPACITY) {
      const oldest = [...tracks.keys()].find(item => item !== MENU_KEY);
      tracks.delete(oldest);
    }
    return entry;
  }

  function prepare(track, bars) {
    if (!Audio) return Promise.resolve(false);
    const key = cacheKey(track, bars);
    let entry = tracks.get(key);
    if (!entry) {
      entry = {};
      entry.ready = prepareTrackSamples(track, bars, yieldFrame).then(samples => {
        entry.samples = samples;
        return true;
      }).catch(() => {
        if (tracks.get(key) === entry) tracks.delete(key);
        return false;
      });
    }
    return useCache(key, entry).ready;
  }

  function stop() {
    ++request;
    missCuePlayed = false;
    for (const source of scheduledHits) {
      try { source.stop(); } catch { /* The scheduled hit may have just ended. */ }
    }
    scheduledHits.clear();
    if (!current) return;
    const { source, gain, when, end, volume, loop } = current;
    current = null;
    const now = context.currentTime;
    if (now >= end) return;
    try {
      if (!isRunning() || now < when) {
        source.stop();
        return;
      }
      const fadeAt = Math.max(when, end - FADE_SECONDS);
      const currentVolume = loop
        ? volume * Math.min(1, (now - when) / FADE_SECONDS)
        : volume * (now > fadeAt ? (end - now) / (end - fadeAt) : 1);
      const stopAt = Math.min(end, now + FADE_SECONDS);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(currentVolume, now);
      gain.gain.linearRampToValueAtTime(0, stopAt);
      source.stop(stopAt);
    } catch {
      // A source can end between checking its scheduled time and asking it to stop.
    }
  }

  function startMusic(track, bars, elapsed, leadIn, loop) {
    stop();
    const key = cacheKey(track, bars);
    const entry = tracks.get(key);
    const beat = beatSeconds(track);
    const duration = bars * track.beatsPerBar * beat;
    if (!isRunning() || !(entry?.samples || entry?.buffer) || !Number.isFinite(elapsed)
      || !Number.isFinite(leadIn) || leadIn < 0
      || elapsed < 0 || elapsed >= duration - EPSILON) return false;
    let source;
    let gain;
    try {
      useCache(key, entry);
      if (!entry.buffer) {
        entry.buffer = nativeBuffer(context, entry.samples, TRACK_SAMPLE_RATE);
        delete entry.samples;
      }
      source = context.createBufferSource();
      gain = context.createGain();
      const volume = loop ? MENU_GAIN : PERFORMANCE_GAIN;
      source.buffer = entry.buffer;
      source.loop = loop;
      source.connect(gain);
      gain.connect(master);
      const when = context.currentTime + leadIn;
      const end = loop ? Infinity : when + duration - elapsed;
      const playback = { source, gain, when, end, volume, elapsed, duration, loop, beat, startedAt: performance.now() };

      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (current === playback) current = null;
      };

      if (loop) {
        gain.gain.setValueAtTime(0, when);
        gain.gain.linearRampToValueAtTime(volume, when + FADE_SECONDS);
        source.start(when, elapsed);
      } else {
        gain.gain.value = volume;
        gain.gain.setValueAtTime(volume, Math.max(when, end - FADE_SECONDS));
        gain.gain.linearRampToValueAtTime(0, end);
        const playLength = Math.min(duration - elapsed, entry.buffer.duration - elapsed);
        if (playLength <= 0) {
          source.disconnect();
          gain.disconnect();
          return false;
        }
        source.start(when, elapsed, playLength);
      }
      current = playback;
      if (isRunning()) return true;
      stop();
      return false;
    } catch {
      source?.disconnect();
      gain?.disconnect();
      return false;
    }
  }

  async function playMenu() {
    if (current?.loop && context?.state === 'running') return true;
    if (context?.state !== 'running') return false;
    const token = ++request;
    const ready = await prepare(MENU_TRACK, MENU_TRACK.bars);
    if (!ready || token !== request) return false;
    return startMusic(MENU_TRACK, MENU_TRACK.bars, 0, START_LEAD_SECONDS, true);
  }

  function start(track, bars, elapsed = 0, leadIn = START_LEAD_SECONDS) {
    return startMusic(track, bars, elapsed, leadIn, false);
  }

  function setMuted(value) {
    muted = Boolean(value);
    master?.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, context.currentTime, 0.015);
  }

  function hasClock() {
    return Boolean(current && !current.loop && context.state === 'running');
  }

  function elapsedAt(eventTime) {
    if (!hasClock() || !Number.isFinite(eventTime) || eventTime < current.startedAt) return null;
    const now = performance.now();
    return current.elapsed + audibleContextTime(context, eventTime, now) - current.when;
  }

  function songTime(now) {
    const elapsed = elapsedAt(now);
    return elapsed === null ? null : Math.min(current.duration, elapsed);
  }

  function accentAt(now, windowSeconds = ACCENT_WINDOW_SECONDS) {
    const elapsed = elapsedAt(now);
    if (elapsed === null || elapsed + EPSILON < current.elapsed || elapsed + EPSILON >= current.duration) return null;
    const id = Math.round(elapsed / current.beat);
    const at = id * current.beat;
    const errorSeconds = elapsed - at;
    if (id < 0 || at + EPSILON < current.elapsed || at + EPSILON >= current.duration
      || Math.abs(errorSeconds) > windowSeconds + EPSILON) return null;
    return { id, errorSeconds };
  }

  function effect(key, atSongTime = null, render = () => renderFeedbackSamples(key)) {
    if (muted || context?.state !== 'running') return;
    try {
      if (!effects.has(key)) {
        const { samples, sampleRate } = render();
        effects.set(key, nativeBuffer(context, samples, sampleRate));
      }
      const source = context.createBufferSource();
      source.buffer = effects.get(key);
      source.connect(master);
      source.onended = () => {
        scheduledHits.delete(source);
        source.disconnect();
      };
      const now = context.currentTime;
      const at = Number.isFinite(atSongTime) && hasClock() ? current.when + atSongTime - current.elapsed : now;
      source.start(Math.max(now, at));
      if (at > now) scheduledHits.add(source);
    } catch {
      // Scoring and visual feedback stay available if a browser loses audio.
    }
  }

  function judgement({ tier, kind, streak = 0, brokeStreak = false }, atSongTime = null) {
    if (!Object.hasOwn(JUDGEMENT_VOICES, tier)) return;
    const missed = tier === 'miss';
    // Let the first miss in a run sound. Repeated empty beats stay quiet until the player moves again.
    if (missed && missCuePlayed && !brokeStreak) return;
    missCuePlayed = missed;
    const tossed = !missed && kind === 'toss';
    const combo = (tier === 'perfect' || tier === 'great') && streak >= 2 ? Math.min(5, Math.floor(streak)) : 0;
    const key = `${tier}:${tossed}:${combo}:${brokeStreak}`;
    effect(key, atSongTime, () => renderJudgement(tier, tossed, combo, brokeStreak));
  }

  return {
    unlock, resume, isRunning, playMenu, prepare, start, stop, setMuted, hasClock, songTime, accentAt, judgement,
    sustain() { effect('sustain', null, () => renderCue(SUSTAIN_VOICES, .21)); },
    served() { effect('serve'); },
    spilled() { effect('spill'); },
    yokanLanded() { effect('yokan-land'); },
    celebrate() { effect('unlock'); },
  };
}
