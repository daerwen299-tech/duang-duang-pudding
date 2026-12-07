import { MENU_COURSES, PATISSERIE_ORDERS } from '../serve-playtest/menu.mjs';

export const TRACK_SAMPLE_RATE = 24_000;

const WAVE_SIZE = 8192;
const WAVE_MASK = WAVE_SIZE - 1;
const wave = Float32Array.from({ length: WAVE_SIZE }, (_, index) => Math.sin(index / WAVE_SIZE * Math.PI * 2));
const sine = cycles => wave[Math.round(cycles * WAVE_SIZE) & WAVE_MASK];
const hz = note => 440 * 2 ** ((note - 69) / 12);

// Quarter-note coordinates, MIDI note and gate length. Chord voicings include the bass first.
const swing = {
  id: 'caramel-swing', title: '焦糖摇摆', bpm: 112, beatsPerBar: 4, swing: 0.153, style: 'swing',
  chords: [
    [48, 55, 57, 60, 64], [45, 55, 57, 61, 64], [50, 57, 60, 62, 65], [43, 57, 59, 62, 65],
    [52, 55, 59, 62, 67], [45, 55, 57, 61, 64], [43, 55, 59, 62, 65], [48, 55, 57, 60, 64],
  ],
  lines: [
    [[0, 72, .46], [.5, 76, .35], [1.5, 79, .38], [2, 81, .42], [2.5, 79, .34], [3.5, 76, .30]],
    [[0, 74, .42], [.5, 73, .40], [1.5, 76, .43], [2.5, 79, .43], [3, 76, .7]],
    [[.5, 77, .61], [1.5, 76, .42], [2, 74, .50], [2.5, 69, .32], [3.5, 72, .33]],
    [[0, 71, .41], [.5, 74, .22], [1, 77, .42], [1.5, 81, .38], [2.5, 79, .62], [3.5, 74, .30]],
    [[0, 76, .76], [1.5, 79, .36], [2, 83, .51], [3, 86, .37], [3.5, 83, .30]],
    [[0, 81, .66], [1.5, 79, .61], [2.5, 76, .42], [3.5, 73, .30]],
    [[0, 74, .38], [.5, 77, .22], [1, 79, .55], [2, 83, .40], [2.5, 81, .42], [3.5, 77, .31]],
    [[0, 76, .32], [.5, 74, .3], [1, 72, 1.50], [3.5, 67, .25]],
  ],
  ending: [[0, 76, .39], [.5, 74, .29], [1, 72, 2.7]],
};
const fruit = {
  id: 'fruit-marbles', title: '果冻弹珠', bpm: 132, beatsPerBar: 4, swing: 0, style: 'fruit',
  chords: [
    [50, 57, 62, 66, 69], [45, 57, 61, 64, 69], [47, 57, 59, 62, 66], [43, 54, 59, 62, 67],
    [52, 55, 59, 64, 67], [54, 57, 61, 66, 69], [45, 55, 61, 64, 69], [50, 57, 62, 66, 71],
  ],
  lines: [
    [[0, 86, .31], [.75, 81, .22], [1.25, 78, .27], [1.75, 81, .2], [2.5, 88, .21], [3, 86, .7]],
    [[.25, 85, .24], [.75, 81, .22], [1.5, 76, .28], [2, 81, .37], [2.75, 85, .24], [3.5, 88, .32]],
    [[0, 90, .52], [1, 86, .34], [1.75, 83, .32], [2.5, 86, .28], [3.25, 81, .40]],
    [[.5, 79, .23], [1, 83, .41], [1.75, 86, .35], [2.5, 90, .23], [3, 86, .62]],
    [[0, 88, .5], [.75, 91, .23], [1.25, 95, .3], [1.75, 91, .24], [2.5, 86, .42], [3.3, 83, .37]],
    [[0, 85, .74], [1.25, 81, .28], [1.75, 78, .31], [2.5, 85, .22], [3, 90, .54]],
    [[.5, 88, .32], [1, 85, .33], [1.75, 81, .44], [2.5, 76, .2], [3, 81, .24], [3.5, 85, .44]],
    [[0, 86, .51], [.75, 90, .22], [1.25, 93, .33], [2, 90, .36], [2.75, 86, .7]],
  ],
  ending: [[0, 90, .29], [.5, 86, .31], [1.25, 93, .51], [2, 86, 1.7]],
};
const jazz = {
  id: 'cocoa-shift', title: '可可夜班', bpm: 104, beatsPerBar: 4, swing: 0.103, style: 'jazz',
  chords: [
    [48, 58, 63, 67, 74], [44, 55, 60, 63, 70], [41, 51, 56, 60, 67], [43, 53, 59, 62, 68],
    [51, 55, 58, 62, 65], [46, 53, 56, 62, 65], [43, 53, 59, 62, 65], [48, 55, 58, 62, 63],
  ],
  lines: [
    [[.5, 67, .49], [1, 70, .81], [2.5, 74, .35], [3, 75, .73]],
    [[0, 74, .66], [1.5, 72, .33], [2, 67, .82], [3.5, 63, .29]],
    [[0, 60, .62], [1.5, 67, .4], [2, 68, 1.14], [3.5, 70, .31]],
    [[0, 71, .65], [1, 68, .47], [2, 67, 1.09], [3.5, 62, .36]],
    [[.5, 63, .4], [1.5, 67, .48], [2, 70, .81], [3.5, 74, .29]],
    [[0, 72, .69], [1, 65, .49], [2.5, 70, .37], [3, 76, .79]],
    [[0, 74, .81], [1.5, 71, .39], [2.5, 68, .33], [3, 65, .78]],
    [[0, 67, .51], [.5, 63, .31], [1.5, 60, 1.40], [3.5, 65, .31]],
  ],
  ending: [[0, 67, .37], [.5, 63, .36], [1.5, 60, 2.1]],
};
const electro = {
  id: 'icing-electric', title: '糖霜电气', bpm: 124, beatsPerBar: 4, swing: 0, style: 'electro',
  chords: [
    [42, 54, 57, 61, 64], [38, 54, 57, 62, 64], [45, 57, 61, 64, 71], [40, 56, 59, 64, 66],
    [47, 54, 57, 62, 66], [38, 54, 57, 62, 69], [40, 54, 56, 61, 64], [42, 54, 57, 61, 68],
  ],
  lines: [
    [[.25, 78, .18], [.5, 78, .19], [1, 81, .46], [1.75, 85, .19], [2, 88, .42], [2.75, 85, .44], [3.5, 81, .28]],
    [[0, 78, .40], [.75, 81, .21], [1, 84, .68], [2, 78, .35], [2.5, 76, .34], [3.5, 74, .32]],
    [[.5, 85, .29], [1, 88, .58], [1.75, 85, .26], [2, 83, .63], [3, 81, .24], [3.25, 76, .52]],
    [[0, 76, .40], [.75, 80, .46], [1.5, 83, .43], [2.25, 88, .60], [3, 86, .51], [3.75, 85, .17]],
    [[0, 90, .40], [.75, 86, .40], [1.5, 83, .40], [2.25, 81, .22], [2.75, 86, .22], [3.25, 90, .35]],
    [[.25, 93, .19], [.5, 93, .36], [1.25, 90, .34], [1.75, 86, .25], [2.25, 81, .35], [3, 86, .47]],
    [[0, 88, .48], [.75, 85, .28], [1.25, 80, .40], [2, 85, .30], [2.75, 88, .48], [3.5, 92, .31]],
    [[0, 90, .58], [1, 85, .58], [2, 81, .56], [3, 78, .58]],
  ],
  ending: [[0, 90, .39], [.75, 85, .36], [1.5, 81, .6], [2.5, 78, 1.18]],
};
const tea = {
  id: 'moonlit-tea', title: '月下茶席', bpm: 90, beatsPerBar: 4, swing: 0, style: 'tea',
  chords: [
    [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [43, 50, 55, 58, 62], [45, 52, 57, 62, 64],
    [46, 53, 57, 58, 65], [48, 55, 60, 64, 67], [45, 52, 57, 62, 64], [50, 57, 62, 65, 69],
  ],
  lines: [
    [[0, 74, .86], [1.25, 77, .68], [2.75, 81, .66], [3.5, 77, .34]],
    [[.25, 74, .87], [1.5, 70, .38], [2, 69, 1.34], [3.75, 65, .17]],
    [[0, 67, .66], [.75, 69, .37], [1.25, 70, .88], [2.6, 74, 1.14]],
    [[0, 76, .72], [1.5, 77, .35], [2, 81, 1.28], [3.75, 76, .18]],
    [[0, 82, 1.13], [1.75, 81, .36], [2.5, 77, .65], [3.5, 74, .43]],
    [[.5, 76, .59], [1.5, 79, .76], [2.75, 84, .77]],
    [[0, 81, .65], [.75, 76, .43], [1.5, 74, .67], [2.75, 69, .65]],
    [[0, 77, .59], [.75, 76, .35], [1.5, 74, 1.18], [3.2, 69, .51]],
  ],
  ending: [[0, 77, .56], [.75, 76, .38], [1.5, 74, 2.28]],
};

const menu = {
  id: 'opening-bell', title: '开门铃', bpm: 96, beatsPerBar: 3, swing: 0, style: 'menu', bars: 8,
  chords: [
    [53, 60, 65, 69, 72], [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [48, 58, 60, 64, 67],
    [57, 64, 69, 72, 76], [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [48, 58, 60, 64, 67],
  ],
  lines: [
    [[0, 77, .86], [1.25, 81, .63], [2.25, 84, .61]],
    [[.25, 86, .62], [1.25, 84, .45], [2, 81, .86]],
    [[0, 82, .78], [1.5, 77, .35], [2, 74, .82]],
    [[0, 76, .53], [.75, 79, .65], [1.75, 84, 1.03]],
    [[.5, 88, .5], [1.25, 84, .75], [2.25, 81, .51]],
    [[0, 86, .49], [.75, 81, .34], [1.25, 77, 1.32]],
    [[0, 82, .69], [1, 86, .61], [2, 81, .7]],
    [[0, 79, .56], [1, 76, .66], [2, 72, .84]],
  ],
};

const arrangements = [
  [['keys', 'wood', .95], ['bell', 'keys', .74], ['pizz', 'reed', 1.03]],
  [['bell', 'pizz', .83], ['wood', 'harp', .64], ['glass', 'bell', 1.05]],
  [['reed', 'keys', .79], ['keys', 'pizz', 1.04], ['pizz', 'glass', .92]],
  [['chip', 'glass', .77], ['glass', 'chip', 1.06], ['pluck', 'keys', .91]],
  [['harp', 'bell', .91], ['wood', 'harp', .71], ['glass', 'reed', .67]],
];
const chapterMetadata = [swing, fruit, jazz, electro, tea];

export const CHAPTER_TRACKS = Object.freeze(chapterMetadata.map((score, index) =>
  Object.freeze({ ...score, chapter: MENU_COURSES[index], voice: arrangements[index][0][0],
    answerVoice: arrangements[index][0][1], percussion: arrangements[index][0][2], variation: 0 })));
export const MENU_TRACK = Object.freeze({ ...menu, voice: 'bell', answerVoice: 'harp', percussion: .46, variation: 0 });

const dessertTracks = new Map(PATISSERIE_ORDERS.map((order, index) => {
  const chapterIndex = MENU_COURSES.indexOf(order.chapter);
  const theme = CHAPTER_TRACKS[chapterIndex];
  const variation = index % 3;
  const [voice, answerVoice, percussion] = arrangements[chapterIndex][variation];
  return [order.id, Object.freeze({
    ...theme, id: theme.id + '-' + order.id, themeId: theme.id, dessert: order.name,
    voice, answerVoice, percussion, variation,
  })];
}));

export function trackForOrder(order) {
  const theme = CHAPTER_TRACKS.find(track => track.chapter === order.chapter);
  return dessertTracks.get(order.material ?? order.id) ?? theme ?? CHAPTER_TRACKS[0];
}

const voices = {
  keys: [.008, 3.1, (phase, time) =>
    sine(phase + .07 * Math.exp(-20 * time) * sine(phase * 2.01))
    + .19 * sine(phase * 2) + .07 * sine(phase * 3)],
  bell: [.004, 4.5, (phase, time) =>
    .83 * sine(phase) + .46 * Math.exp(-8.5 * time) * sine(phase * 2.76) + .15 * Math.exp(-29 * time) * sine(phase * 5.41)],
  glass: [.017, 2.3, (phase, time) =>
    .82 * sine(phase) + .35 * Math.exp(-13 * time) * sine(phase * 2.02) + .13 * sine(phase * 3.99)],
  pizz: [.004, 7.9, (phase, time) =>
    sine(phase) + .36 * Math.exp(-11 * time) * sine(phase * 2) + .19 * Math.exp(-25 * time) * sine(phase * 3)],
  wood: [.004, 6.1, (phase, time) =>
    sine(phase) + .29 * Math.exp(-17 * time) * sine(phase * 3.91) + .085 * Math.exp(-32 * time) * sine(phase * 8.88)],
  reed: [.037, 1.6, (phase, time) => {
    const center = phase + .041 * sine(time * 5.2);
    return sine(center) + .19 * sine(center * 2) + .28 * sine(center * 3) + .075 * sine(center * 5);
  }],
  harp: [.005, 6.5, (phase, time) =>
    sine(phase) + .39 * Math.exp(-6.2 * time) * sine(phase * 2) + .22 * Math.exp(-11 * time) * sine(phase * 3.02)],
  chip: [.006, 3.4, (phase, time) =>
    .77 * sine(phase) + .25 * sine(phase * 3) + .13 * Math.exp(-7 * time) * sine(phase * 5)
    - .08 * sine(phase * 7) + .10 * sine(phase * 1.003)],
  pluck: [.012, 5.0, (phase, time) =>
    .81 * sine(phase) + .31 * Math.exp(-7 * time) * sine(phase * 2) - .12 * sine(phase * 4)],
  upright: [.010, 4.1, (phase, time) =>
    .94 * sine(phase) + .38 * Math.exp(-8 * time) * sine(phase * 2) + .12 * Math.exp(-15 * time) * sine(phase * 3)],
  sub: [.009, 3.5, phase => sine(phase) + .21 * sine(phase * 2)],
  low: [.017, 2.4, phase => sine(phase) + .13 * sine(phase * 2.003)],
};

function soundAt(samples, track, beat, seconds, level, attack, decay, voice) {
  const secondsPerBeat = 60 / track.bpm;
  const start = Math.round(beat * secondsPerBeat * TRACK_SAMPLE_RATE);
  const length = Math.round(seconds * TRACK_SAMPLE_RATE);
  const slope = Math.exp(-decay / TRACK_SAMPLE_RATE);
  let envelope = level;
  for (let index = 0; index < length && start + index < samples.length; index++) {
    const time = index / TRACK_SAMPLE_RATE;
    samples[start + index] += Math.min(1, time / attack, (seconds - time) / .031) * envelope * voice(time);
    envelope *= slope;
  }
}

function note(samples, track, barBeat, offset, midi, length, level, name, strum = 0) {
  const [attack, damping, voice] = voices[name];
  const frequency = hz(midi);
  const at = barBeat + offset + (offset % 1 === .5 ? track.swing : 0) + strum;
  const seconds = length * 60 / track.bpm;
  soundAt(samples, track, at, seconds, level, attack, damping, time => voice(time * frequency, time));
}

function percussion(samples, track, beat, name, level) {
  level *= track.percussion;
  if (name === 'house' || name === 'kick' || name === 'taiko') {
    const house = name === 'house';
    const taiko = name === 'taiko';
    soundAt(samples, track, beat, house ? .23 : .17, level, .003, house ? 13 : 19, time => {
      const phase = (taiko ? 95 : house ? 55 : 73) * time + 1.3 * (1 - Math.exp(-34 * time));
      return sine(phase) + (taiko ? .5 : .18) * Math.exp(-25 * time) * sine(phase * (taiko ? 1.67 : 2.7));
    });
    return;
  }
  if (name === 'rim' || name === 'block') {
    const pitch = name === 'rim' ? 625 : 913;
    soundAt(samples, track, beat, .086, level, .002, 42, time =>
      sine(time * pitch) + .32 * sine(time * pitch * 1.72) + .14 * sine(time * pitch * 2.23));
    return;
  }
  let seed = Math.floor(beat * 1024) + 47;
  let before = 0;
  const clap = name === 'clap';
  soundAt(samples, track, beat, clap ? .137 : .099, level, .002, name === 'hat' ? 53 : 29, time => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = seed / 2 ** 31;
    const high = (noise - before) * .58;
    before = noise;
    const burst = clap ? .57 + .43 * Math.abs(sine(time * 48)) : 1;
    return burst * (high + noise * .26 + (clap ? .21 * sine(time * 278) : 0));
  });
}

const grooves = {
  swing: {
    pulse: ['kick', 'rim', 'kick', 'rim'], levels: [.113, .095, .094, .108],
    subdivision: [[.65, 'brush', .038], [1.65, 'hat', .047], [2.65, 'brush', .041], [3.65, 'hat', .050]],
    bass: 'upright', bassLine: [[0, 0, .79], [1, 1, .67], [2, 0, .64], [3, 2, .66]],
    comp: 'keys', compLine: [[.5, .38], [1.5, .30], [2.5, .38], [3.5, .30]],
  },
  fruit: {
    pulse: ['kick', 'block', 'kick', 'block'], levels: [.105, .096, .097, .084],
    subdivision: [[.75, 'hat', .049], [1.75, 'rim', .037], [2.75, 'hat', .045], [3.5, 'rim', .041], [3.75, 'hat', .028]],
    bass: 'pizz', bassLine: [[0, 0, .49], [.75, 1, .35], [1.5, 0, .41], [2.5, 1, .39], [3.25, 0, .41]],
    comp: 'pizz', compLine: [[0, .36], [.75, .25], [1.75, .27], [2.25, .31], [3, .50]],
  },
  jazz: {
    pulse: ['kick', 'brush', 'kick', 'rim'], levels: [.102, .091, .084, .080],
    subdivision: [[.6, 'hat', .032], [1.6, 'brush', .061], [2.6, 'hat', .036], [3.6, 'brush', .062]],
    bass: 'upright', bassLine: [[0, 0, .9], [1, 2, .88], [2, 1, .88], [3, 0, .83]],
    comp: 'keys', compLine: [[.5, .6], [2, .60], [3.5, .40]],
  },
  electro: {
    pulse: ['house', 'house', 'house', 'house'], levels: [.122, .115, .117, .110],
    subdivision: [[.5, 'hat', .041], [1, 'clap', .074], [1.5, 'hat', .052], [2.5, 'hat', .048],
      [3, 'clap', .073], [3.5, 'hat', .053], [3.75, 'hat', .033]],
    bass: 'sub', bassLine: [[.5, 0, .36], [1.5, 0, .39], [2.5, 1, .36], [3.5, 0, .40]],
    comp: 'chip', compLine: [[.25, .32], [1.25, .31], [2.25, .36], [3.25, .39]],
  },
  tea: {
    pulse: ['taiko', 'block', 'taiko', 'block'], levels: [.102, .077, .087, .072],
    subdivision: [[.75, 'brush', .028], [2.25, 'brush', .036], [3.5, 'rim', .025]],
    bass: 'low', bassLine: [[0, 0, 1.45], [2, 1, .85], [3, 0, .93]],
    comp: 'harp', compLine: [[0, 1.46], [1.5, .61], [2.75, 1.20]],
  },
  menu: {
    pulse: ['kick', 'brush', 'rim'], levels: [.070, .06, .046],
    subdivision: [[.5, 'hat', .026], [1.75, 'brush', .039], [2.5, 'hat', .028]],
    bass: 'low', bassLine: [[0, 0, 1.5], [2, 1, .86]],
    comp: 'harp', compLine: [[.03, 1.2], [1.03, 1.02], [2.03, .97]],
  },
};

function renderBar(samples, track, bar, bars) {
  const groove = grooves[track.style];
  const beat = bar * track.beatsPerBar;
  const ending = track.ending && bar === bars - 1;
  const phrase = ending ? track.chords.length - 1 : bar % track.chords.length;
  const chord = track.chords[phrase];
  const melody = ending ? track.ending : track.lines[phrase];
  const answering = track.variation === 1 && phrase >= 4 && phrase < 7;
  const softOpening = track.variation === 2 && phrase < 2;
  const activeVoice = answering || softOpening ? track.answerVoice : track.voice;

  for (const [index, drum] of groove.pulse.entries()) {
    percussion(samples, track, beat + index, drum, groove.levels[index]);
  }
  for (const [offset, instrument, level] of groove.subdivision) {
    if (track.variation === 1 && offset % 1 === .75 && bar % 2 === 1) continue;
    percussion(samples, track, beat + offset, instrument, level);
  }
  if (track.variation === 2 && !ending && bar % 2 === 1) {
    percussion(samples, track, beat + 3.72, 'rim', .055);
  }

  for (const [offset, chordIndex, length] of groove.bassLine) {
    if (ending && offset > 1.6) continue;
    note(samples, track, beat, offset, chord[chordIndex], length, chordIndex === 0 ? .12 : .087, groove.bass);
  }
  for (const [offset, length] of groove.compLine) {
    if (ending && offset > 2) continue;
    const chordSize = track.style === 'tea' || track.style === 'menu' ? 3 : 4;
    const arpeggiate = track.style === 'tea' || track.style === 'menu' || track.variation === 1;
    for (let noteIndex = 1; noteIndex <= chordSize; noteIndex++) {
      const strum = arpeggiate ? (noteIndex - 1) * .041 : .006 * noteIndex;
      note(samples, track, beat, offset, chord[noteIndex], length, noteIndex === chordSize ? .052 : .040, groove.comp, strum);
    }
  }
  if (ending) {
    note(samples, track, beat, 1, chord[0], track.beatsPerBar - 1, .106, groove.bass);
    for (const midi of chord.slice(1)) note(samples, track, beat, 1.012, midi, track.beatsPerBar - 1.025, .043, groove.comp);
  }
  for (const [index, [offset, pitch, length]] of melody.entries()) {
    const level = index === 0 ? .148 : .125;
    note(samples, track, beat, offset, pitch, length, level, activeVoice);
    if (track.variation === 2 && index % 3 === 0 && !ending) {
      note(samples, track, beat, offset + .18, pitch - 12, length * .65, .043, track.answerVoice);
    }
  }
  if (answering && !ending) {
    const response = [[1.75, 4, .30], [3.25, 2, .38]];
    for (const [offset, tone, length] of response) {
      note(samples, track, beat, offset, chord[tone] + 12, length, .056, track.answerVoice);
    }
  }
}

function makeSamples(track, bars) {
  if (!Number.isInteger(bars) || bars < 1 || !Number.isFinite(track.bpm) || track.bpm <= 0) {
    throw new RangeError('Track requires a positive BPM and a whole number of bars.');
  }
  return new Float32Array(Math.round(bars * track.beatsPerBar * 60 / track.bpm * TRACK_SAMPLE_RATE));
}

function finishSamples(samples) {
  const edge = Math.round(.028 * TRACK_SAMPLE_RATE);
  for (let index = 0; index < edge && index < samples.length / 2; index++) {
    samples[samples.length - 1 - index] *= index / edge;
  }
  // Prevent overload when effects layer over dense downbeats.
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    samples[index] = sample / (1 + .30 * Math.abs(sample));
  }
  return samples;
}

export function renderTrackSamples(track, bars = track.bars) {
  const samples = makeSamples(track, bars);
  for (let bar = 0; bar < bars; bar++) renderBar(samples, track, bar, bars);
  return finishSamples(samples);
}

export async function prepareTrackSamples(track, bars = track.bars, yieldFrame = () => {}) {
  const samples = makeSamples(track, bars);
  for (let bar = 0; bar < bars; bar++) {
    await yieldFrame();
    renderBar(samples, track, bar, bars);
  }
  return finishSamples(samples);
}
