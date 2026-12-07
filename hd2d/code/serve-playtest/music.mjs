export const MUSIC_SAMPLE_RATE = 24_000;
export const BEAT_SECONDS = 60 / 96;
const BAR_BEATS = 4;
const BEAT_SAMPLES = BEAT_SECONDS * MUSIC_SAMPLE_RATE;
const SINE_SIZE = 8192;
const SINE_MASK = SINE_SIZE - 1;
const SINE_TABLE = Float32Array.from({ length: SINE_SIZE }, (_, i) => Math.sin(i / SINE_SIZE * 2 * Math.PI));
const sine = cycles => SINE_TABLE[Math.round(cycles * SINE_SIZE) & SINE_MASK];

// A ten-bar miniature. The answer moves to the relative minor, then the
// opening figure comes back above a higher voicing before the final cadence.
// Note positions are in quarter-note beats. Pairs keep the score readable.
const BARS = [
  { bass: 48, chord: [55, 59, 62, 64], tune: [[0.25, 76], [1, 79], [1.75, 81], [2.5, 79], [3.25, 76]] },
  { bass: 45, chord: [55, 59, 60, 64], tune: [[0.25, 72], [1, 76], [1.75, 79], [2.5, 76], [3.5, 74]] },
  { bass: 41, chord: [57, 60, 64, 67], tune: [[0.25, 72], [1, 76], [1.75, 77], [2.5, 81], [3.25, 79]] },
  { bass: 43, chord: [55, 59, 62, 65], tune: [[0.25, 77], [1.25, 74], [2.25, 71], [3.25, 74]] },
  { bass: 45, chord: [55, 59, 60, 64], tune: [[0.25, 81], [1.5, 79], [2.25, 76], [3.25, 72]] },
  { bass: 38, chord: [53, 57, 60, 64], tune: [[0.25, 77], [1, 76], [1.75, 74], [2.75, 69], [3.5, 72]] },
  { bass: 43, chord: [55, 59, 62, 65], tune: [[0.25, 74], [1, 77], [1.75, 79], [2.75, 83], [3.5, 79]] },
  { bass: 48, chord: [59, 62, 64, 67], tune: [[0.25, 76], [1, 79], [1.75, 84], [2.5, 81], [3.25, 79]] },
  { bass: 43, chord: [57, 59, 62, 65], tune: [[0.25, 81], [1, 77], [1.75, 74], [2.5, 71], [3.25, 74]] },
  { bass: 48, chord: [55, 60, 62, 64], tune: [[0.25, 76], [1, 74], [2.25, 72]] },
];
const OUTRO_BEATS = 4;
export const MUSIC_DURATION_SECONDS = (BARS.length * BAR_BEATS + OUTRO_BEATS) * BEAT_SECONDS;
// Continue the original phrase into a brighter answer. Bar 15 gives shorter
// campaign stages a full cadence and the last two bars add a turnaround.
const CAMPAIGN_BARS = [
  ...BARS,
  { bass: 41, chord: [57, 60, 64, 67], tune: [[0.25, 77], [1, 81], [1.75, 84], [2.5, 81], [3.25, 77]] },
  { bass: 48, chord: [55, 59, 62, 64], tune: [[0.25, 76], [1, 79], [1.75, 81], [2.5, 84], [3.25, 83]] },
  { bass: 38, chord: [53, 57, 60, 64], tune: [[0.25, 81], [1, 77], [1.75, 74], [2.5, 76], [3.25, 77]] },
  { bass: 43, chord: [55, 59, 62, 65], tune: [[0.25, 79], [1, 77], [1.75, 74], [2.5, 71], [3.25, 74]] },
  { bass: 48, chord: [55, 60, 62, 64], tune: [[0.25, 76], [1, 74], [2, 72]] },
  { bass: 43, chord: [55, 59, 62, 65], tune: [[0.25, 79], [1, 74], [1.75, 77], [2.5, 83], [3.25, 79]] },
  { bass: 48, chord: [55, 60, 64, 67], tune: [[0.25, 84], [1, 79], [1.75, 76], [2.5, 72]] },
];
export const CAMPAIGN_MUSIC_DURATION_SECONDS = CAMPAIGN_BARS.length * BAR_BEATS * BEAT_SECONDS;
const noteHz = note => 440 * 2 ** ((note - 69) / 12);

function renderVoice(samples, beat, seconds, volume, attack, damping, wave) {
  const first = Math.round(beat * BEAT_SAMPLES);
  const length = Math.round(seconds * MUSIC_SAMPLE_RATE);
  const decayStep = Math.exp(-damping / MUSIC_SAMPLE_RATE);
  let decay = 1.15 * volume;
  for (let i = 0; i < length && first + i < samples.length; i++) {
    const time = i / MUSIC_SAMPLE_RATE;
    const envelope = Math.min(1, time / attack, (seconds - time) / 0.035) * decay;
    samples[first + i] += envelope * wave(time);
    decay *= decayStep;
  }
}

function softKeys(samples, beat, note, volume, seconds) {
  const frequency = noteHz(note);
  renderVoice(samples, beat, seconds, volume, 0.023, 2.8, time => {
    const phase = frequency * time;
    return sine(phase + 0.032 * Math.exp(-time * 11) * sine(phase * 1.99))
      + 0.13 * sine(phase * 1.003) + 0.06 * sine(phase * 3);
  });
}

function woodenLead(samples, beat, note, volume, seconds) {
  const frequency = noteHz(note);
  renderVoice(samples, beat, seconds, volume, 0.007, 6.8, time => {
    const phase = frequency * time;
    return sine(phase) + 0.25 * Math.exp(-time * 14) * sine(phase * 3.98)
      + 0.07 * Math.exp(-time * 21) * sine(phase * 9.12);
  });
}

function pluckedBass(samples, beat, note, volume) {
  const frequency = noteHz(note);
  renderVoice(samples, beat, 0.46, volume, 0.013, 5.2, time => {
    const phase = frequency * time;
    return 0.82 * sine(phase) + 0.49 * sine(phase * 2) + 0.16 * sine(phase * 3);
  });
}

function drum(samples, beat, volume) {
  renderVoice(samples, beat, 0.178, volume, 0.003, 15, time => {
    const body = sine(79 * time + 2.6 * (1 - Math.exp(-time * 29)));
    const wood = Math.exp(-37 * time) * (0.41 * sine(595 * time) + 0.21 * sine(995 * time));
    return body + wood;
  });
}

function brush(samples, beat, volume) {
  let noise = (Math.round(beat * BEAT_SAMPLES) + 13) | 0;
  let previous = 0;
  renderVoice(samples, beat, 0.096, volume, 0.006, 38, time => {
    noise = (Math.imul(noise, 1_664_525) + 1_013_904_223) | 0;
    const current = noise / 2 ** 31;
    const high = (current - previous) * 0.57;
    previous = current;
    return high + 0.4 * sine(382 * time);
  });
}

function playBar(samples, bar, bars, everyBeat) {
  const score = bars[bar];
  const beat = bar * BAR_BEATS;
  const finalBar = bar === bars.length - 1 || (everyBeat && bar === 14);
  const middle = bar >= 4 && bar <= 6;
  drum(samples, beat, 0.275);
  drum(samples, beat + 2, 0.247);
  brush(samples, beat + 1, 0.085);
  brush(samples, beat + 3, finalBar ? 0.042 : 0.070);
  if (everyBeat) {
    drum(samples, beat + 1, 0.146);
    drum(samples, beat + 3, 0.146);
  }
  if (middle) brush(samples, beat + 3.56, 0.032);
  pluckedBass(samples, beat + .025, score.bass, 0.147);
  pluckedBass(samples, beat + 1.53, score.bass + 12, middle ? 0.084 : 0.064);
  pluckedBass(samples, beat + 2.025, score.bass + (finalBar ? 0 : 7), 0.11);
  if (!finalBar) pluckedBass(samples, beat + 3.53, score.bass + 12, 0.046);

  for (const [index, note] of score.chord.entries()) {
    softKeys(samples, beat + 0.48 + index * 0.027, note, 0.036, 0.68);
    softKeys(samples, beat + 2.55 + index * 0.042, note, 0.044, finalBar ? 1.15 : 0.72);
  }
  for (const [index, [when, note]] of score.tune.entries()) {
    woodenLead(samples, beat + when, note, index === 0 ? 0.15 : 0.122, finalBar ? 0.78 : 0.46);
    woodenLead(samples, beat + when + 0.075, note, 0.019, 0.42);
  }
}

function playOutro(samples) {
  // Keep the next valid accent in the playback window audible even if a player
  // starts the round before the music unlock has fully finished.
  const outro = BARS.length * BAR_BEATS;
  drum(samples, outro, 0.242);
  drum(samples, outro + 2, 0.194);
  pluckedBass(samples, outro + .02, 48, 0.10);
  for (const [index, note] of [55, 60, 64, 67].entries()) {
    softKeys(samples, outro + 0.26 + index * .058, note, .063, 2.05);
  }
  woodenLead(samples, outro + 0.72, 72, 0.10, 1.78);
}

/** Deterministic mono PCM. The audible downbeats and judgement use the same clock. */
export function renderMusicSamples({ everyBeat = false } = {}) {
  const bars = everyBeat ? CAMPAIGN_BARS : BARS;
  const duration = everyBeat ? CAMPAIGN_MUSIC_DURATION_SECONDS : MUSIC_DURATION_SECONDS;
  const samples = new Float32Array(Math.round(duration * MUSIC_SAMPLE_RATE));
  for (let bar = 0; bar < bars.length; bar++) playBar(samples, bar, bars, everyBeat);
  if (!everyBeat) playOutro(samples);
  return samples;
}

/** Yield between bars so audio preparation does not block the first round. */
export async function prepareMusicSamples(yieldFrame, { everyBeat = false } = {}) {
  const bars = everyBeat ? CAMPAIGN_BARS : BARS;
  const duration = everyBeat ? CAMPAIGN_MUSIC_DURATION_SECONDS : MUSIC_DURATION_SECONDS;
  const samples = new Float32Array(Math.round(duration * MUSIC_SAMPLE_RATE));
  for (let bar = 0; bar < bars.length; bar++) {
    await yieldFrame();
    playBar(samples, bar, bars, everyBeat);
  }
  if (!everyBeat) {
    await yieldFrame();
    playOutro(samples);
  }
  return samples;
}
