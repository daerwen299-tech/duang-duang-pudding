// 每句两小节。旋律和和弦用同一组下标，末句 D 保留尾奏所用的终止和弦。
const firstBar = { A: 0, B: 2, C: 4, D: 6 };
const copyLine = line => line.map(note => note.slice());

const cocoa = [
  [[.5, 58, .48], [1, 55, 1.48], [3, 62, .50]],
  [[0, 63, 1.37], [2, 60, .86]],
  [[0, 60, 1.33], [2, 63, 1.21]],
  [[0, 62, 1.38], [2, 56, 1.15]],
  [[.5, 55, .76], [1.5, 58, 1.54]],
  [[0, 62, 1.40], [2.5, 56, .78]],
  [[0, 53, 1.48], [2.5, 59, .85]],
  [[0, 63, .62], [1.5, 60, 1.64]],
];

const peach = [
  [[0, 74, .24], [.5, 81, .16], [1, 78, .19], [2.5, 81, .15], [3, 88, .23]],
  [[.5, 85, .18], [1.5, 76, .16], [2, 81, .23], [3.25, 76, .14], [3.5, 78, .14], [3.75, 81, .16]],
  [[0, 71, .24], [.5, 74, .16], [1, 78, .17], [2, 74, .21], [2.5, 81, .15]],
  [[.5, 79, .16], [1, 83, .20], [2, 86, .16], [3, 83, .20], [3.25, 81, .14], [3.5, 79, .18]],
  [[0, 76, .22], [.5, 79, .16], [1.5, 83, .18], [2.5, 86, .15], [3, 88, .22]],
  [[0, 85, .23], [1.5, 81, .15], [2, 78, .17], [3, 86, .16], [3.25, 85, .15], [3.5, 81, .19]],
  [[.5, 81, .17], [1, 85, .20], [2, 88, .18], [2.5, 85, .16], [3, 79, .23]],
  [[0, 78, .24], [1.5, 81, .17], [2, 86, .24], [3, 78, .15], [3.25, 76, .14], [3.5, 74, .21]],
];

const scores = new Map([
  ['cocoa-1', { voice: 'reed', lines: cocoa }],
  ['peach-1', { voice: 'wood', lines: peach }],
]);

export function performanceTrack(order) {
  const { track } = order;
  const score = scores.get(order.id);
  if (score) {
    return {
      ...track,
      id: track.themeId + '-' + order.id + '-v1',
      voice: score.voice,
      lines: score.lines.map(copyLine),
      chords: copyLine(track.chords),
      ending: copyLine(track.ending),
    };
  }

  const sequence = order.id === 'caramel-2' ? 'CABD' : order.id === 'caramel-3' ? 'BCAD' : null;
  if (!sequence) return track;

  const bars = [...sequence].flatMap(key => [firstBar[key], firstBar[key] + 1]);
  return {
    ...track,
    id: track.themeId + '-' + order.id + '-v1',
    title: track.title + ' ' + order.stage,
    lines: bars.map(i => copyLine(track.lines[i])),
    chords: bars.map(i => track.chords[i].slice()),
    ending: copyLine(track.ending),
  };
}
