const bayer = [
  0, 48, 12, 60, 3, 51, 15, 63,
  32, 16, 44, 28, 35, 19, 47, 31,
  8, 56, 4, 52, 11, 59, 7, 55,
  40, 24, 36, 20, 43, 27, 39, 23,
  2, 50, 14, 62, 1, 49, 13, 61,
  34, 18, 46, 30, 33, 17, 45, 29,
  10, 58, 6, 54, 9, 57, 5, 53,
  42, 26, 38, 22, 41, 25, 37, 21,
];

function bracket(levels, value) {
  const upper = levels.findIndex(level => level >= value);
  if (upper === -1) return [[levels.length - 1, 1]];
  if (upper === 0 || levels[upper] === value) return [[upper, 1]];
  const rate = (value - levels[upper - 1]) / (levels[upper] - levels[upper - 1]);
  return [[upper - 1, 1 - rate], [upper, rate]];
}

export function poseBlend(pose, lean, compression) {
  const horizontal = bracket(pose.lean, lean);
  return bracket(pose.compression, compression).flatMap(([row, wy]) =>
    horizontal.map(([column, wx]) => ({
      index: row * pose.lean.length + column,
      lean: pose.lean[column],
      compression: pose.compression[row],
      weight: wx * wy,
    })));
}

export function mixPosePixels(target, width, sources, weights) {
  const count = sources.length;
  for (let offset = 0; offset < target.length; offset += 4) {
    let alpha = 0;
    let low = 255;
    let high = 0;
    for (let index = 0; index < count; index++) {
      const value = sources[index][offset + 3];
      alpha += value * weights[index];
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    if (!high) {
      target[offset + 3] = 0;
    } else if (high - low >= 80) {
      // At a moving edge, one source owns the pixel. Its original opacity
      // survives intact, and the Bayer pattern stays fixed to the sprite.
      const pixel = offset >> 2;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      let threshold = (bayer[(y & 7) * 8 + (x & 7)] + .5) / 64;
      let index = 0;
      while (index < count - 1 && threshold > weights[index]) {
        threshold -= weights[index++];
      }
      const source = sources[index];
      for (let channel = 0; channel < 4; channel++) target[offset + channel] = source[offset + channel];
    } else {
      // Mix premultiplied colors in the interior, then restore straight
      // alpha for ImageData. This avoids bright fringes through clear gel.
      let red = 0, green = 0, blue = 0;
      for (let index = 0; index < count; index++) {
        const source = sources[index];
        const coverage = source[offset + 3] * weights[index];
        red += source[offset] * coverage;
        green += source[offset + 1] * coverage;
        blue += source[offset + 2] * coverage;
      }
      target[offset] = red / alpha;
      target[offset + 1] = green / alpha;
      target[offset + 2] = blue / alpha;
      target[offset + 3] = alpha;
    }
  }
}

function spriteOutline(data, width, height) {
  const centers = new Float32Array(height);
  const radii = new Float32Array(height);
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    let left = width;
    let right = -1;
    let covered = 0;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 60) continue;
      left = Math.min(left, x);
      right = x;
      covered++;
    }
    if (covered >= 4) {
      top = Math.min(top, y);
      bottom = y;
      centers[y] = (left + right) / 2;
      radii[y] = (right - left) / 2;
    } else if (y > top) {
      centers[y] = centers[y - 1];
      radii[y] = radii[y - 1];
    }
  }
  return bottom > top ? { centers, radii, top, bottom } : null;
}

function alignPosePixels(sources, weights, targets, width, height) {
  const average = read => sources.reduce((value, source, index) => value + read(source, index) * weights[index], 0);
  const top = average(({ outline }) => outline.top);
  const bottom = average(({ outline }) => outline.bottom);
  const rows = new Int16Array(sources.length);
  const centers = new Float32Array(sources.length);
  const radii = new Float32Array(sources.length);
  const input = sources.map(({ data }) => new Uint32Array(data.buffer, data.byteOffset, width * height));
  const output = targets.map(data => new Uint32Array(data.buffer));
  for (let y = 0; y < height; y++) {
    const progress = (y - top) / (bottom - top);
    for (let index = 0; index < sources.length; index++) {
      const { top, bottom, centers: rowCenters, radii: rowRadii } = sources[index].outline;
      const position = top + progress * (bottom - top);
      rows[index] = Math.round(position);
      const lower = Math.max(top, Math.min(bottom, Math.floor(position)));
      const upper = Math.min(bottom, lower + 1);
      const fraction = Math.max(0, Math.min(1, position - lower));
      centers[index] = rowCenters[lower] + (rowCenters[upper] - rowCenters[lower]) * fraction;
      radii[index] = rowRadii[lower] + (rowRadii[upper] - rowRadii[lower]) * fraction;
    }
    const center = average((_, index) => centers[index]);
    const radius = average((_, index) => radii[index]);
    for (let index = 0; index < sources.length; index++) {
      const outputRow = y * width;
      const row = rows[index];
      if (row < 0 || row >= height) {
        output[index].fill(0, outputRow, outputRow + width);
        continue;
      }
      const inputRow = row * width;
      const scale = radius > 4 ? Math.max(.75, Math.min(1.33, radii[index] / radius)) : 1;
      const shift = centers[index] - center * scale;
      for (let x = 0; x < width; x++) {
        const sourceX = Math.round(x * scale + shift);
        output[index][outputRow + x] = sourceX >= 0 && sourceX < width ? input[index][inputRow + sourceX] : 0;
      }
    }
  }
}

export function createPoseCompositor(document) {
  // Atlas texels are emitted as 2×2 blocks. Read each resident pose once
  // at that native grid size and keep only the current dessert's pixels.
  const frames = new Map();
  let activeEntry;
  let buffer;
  let context;
  let result;
  let aligned;
  let readbackBlocked = false;

  function blend(samples) {
    const { entry, frame } = samples[0].sprite;
    if (entry !== activeEntry) {
      activeEntry = entry;
      frames.clear();
    }
    if (!buffer) {
      buffer = document.createElement('canvas');
      context = buffer.getContext('2d', { willReadFrequently: true });
    }
    const width = frame.width / 2;
    const height = frame.height / 2;
    if (!result || buffer.width !== width || buffer.height !== height) {
      buffer.width = width;
      buffer.height = height;
      result = context.createImageData(width, height);
      aligned = Array.from({ length: 4 }, () => new Uint8ClampedArray(result.data.length));
      frames.clear();
    }
    const sources = samples.map(({ sprite }) => {
      if (frames.has(sprite.index)) return frames.get(sprite.index);
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = false;
      context.drawImage(sprite.image, sprite.sourceX, sprite.sourceY, frame.width, frame.height, 0, 0, width, height);
      const data = context.getImageData(0, 0, width, height).data;
      const source = { data, outline: spriteOutline(data, width, height) };
      frames.set(sprite.index, source);
      return source;
    });
    const weights = samples.map(({ weight }) => weight);
    let pixels;
    if (sources.every(source => source.outline)) {
      // Align the neighbouring silhouettes before mixing. The dimensions and
      // row centers then travel together, leaving dither only at thin edges.
      pixels = aligned.slice(0, sources.length);
      alignPosePixels(sources, weights, pixels, width, height);
    } else {
      pixels = sources.map(source => source.data);
    }
    mixPosePixels(result.data, width, pixels, weights);
    context.putImageData(result, 0, 0);
    return buffer;
  }

  function composite(samples) {
    if (readbackBlocked) return null;
    try {
      return blend(samples);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      // Reading a tainted canvas stays forbidden across frames and rounds.
      readbackBlocked = true;
      frames.clear();
      return null;
    }
  }

  return { composite, get readbackBlocked() { return readbackBlocked; }, reset: () => frames.clear() };
}
