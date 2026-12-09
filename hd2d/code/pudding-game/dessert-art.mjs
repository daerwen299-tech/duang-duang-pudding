const assetPath = path => './assets/' + path;
const ready = image => image?.complete && image.naturalWidth > 0;

function closestIndex(values, desired) {
  return values.reduce((best, value, index) =>
    Math.abs(value - desired) < Math.abs(values[best] - desired) ? index : best, 0);
}

export function createDessertArt(manifest, document) {
  const frame = manifest?.frame ?? { width: 256, height: 288, anchor: { x: 128, y: 221 } };
  const entries = new Map((manifest?.desserts ?? []).map(entry => [entry.id, entry]));
  const loadedSheets = new Map();
  let activeDessert;

  function setSource(image, files, forCanvas = false) {
    function load(path, nextFormat) {
      const src = assetPath(path);
      image.onerror = nextFormat;
      if (forCanvas && 'crossOrigin' in image) {
        image.crossOrigin = 'anonymous';
        image.onerror = () => {
          image.onerror = nextFormat;
          image.removeAttribute('crossorigin');
          image.src = src;
        };
      }
      image.src = src;
    }
    load(files.webp, files.png ? () => load(files.png, null) : null);
  }

  function thumbnail(image, id) {
    const files = entries.get(id)?.thumb;
    if (files) setSource(image, files);
  }

  function select(id) {
    if (activeDessert === id) return;
    activeDessert = id;
    loadedSheets.clear();
  }

  function sheetImage(sheet) {
    const path = sheet.files.webp;
    if (loadedSheets.has(path)) return loadedSheets.get(path);
    const image = document.createElement('img');
    image.decoding = 'async';
    setSource(image, sheet.files, true);
    loadedSheets.set(path, image);
    return image;
  }

  function frameImage(sheets, index) {
    const sheet = sheets.find(page => index >= page.startFrame && index < page.startFrame + page.frameCount);
    if (!sheet) return null;
    const image = sheetImage(sheet);
    if (!ready(image)) return null;
    const slot = index - sheet.startFrame;
    return {
      frame, image, index,
      sourceX: slot % sheet.columns * frame.width,
      sourceY: Math.floor(slot / sheet.columns) * frame.height,
    };
  }

  function preparePose(id) {
    select(id);
    const pose = entries.get(id)?.pose;
    if (!pose) return;
    const neutral = closestIndex(pose.compression, 0) * pose.lean.length + closestIndex(pose.lean, 0);
    const central = pose.sheets.find(page => neutral >= page.startFrame && neutral < page.startFrame + page.frameCount);
    if (central) sheetImage(central);
    for (const page of pose.sheets) sheetImage(page);
  }

  function poseAt(id, lean, compression) {
    const entry = entries.get(id);
    const atlas = entry?.pose;
    if (!atlas) return null;
    select(id);
    const nearestLean = closestIndex(atlas.lean, lean);
    const nearestCompression = closestIndex(atlas.compression, compression);
    const selected = nearestCompression * atlas.lean.length + nearestLean;
    // Start rendering as soon as the neutral page is ready. Once other pages
    // decode, the actual physics coordinates always choose their own frame.
    const neutral = closestIndex(atlas.compression, 0) * atlas.lean.length + nearestLean;
    const result = frameImage(atlas.sheets, selected) ?? frameImage(atlas.sheets, neutral);
    return result && {
      ...result, entry,
      lean: atlas.lean[result.index % atlas.lean.length],
      compression: atlas.compression[Math.floor(result.index / atlas.lean.length)],
      topping: entry.topping?.pose?.[result.index],
    };
  }

  function clipAt(id, action, seconds) {
    const entry = entries.get(id);
    const clip = entry?.clips?.[action];
    if (!clip) return null;
    select(id);
    const tick = Math.floor(seconds * clip.fps);
    if (!clip.loop && tick >= clip.frameCount && clip.next && entry.clips[clip.next]) {
      return clipAt(id, clip.next, (tick - clip.frameCount) / clip.fps);
    }
    const index = clip.loop ? tick % clip.frameCount : Math.min(tick, clip.frameCount - 1);
    const result = frameImage(clip.sheets, index);
    const next = clip.sheets.find(page => page.startFrame > index);
    if (next && next.startFrame - index <= clip.fps / 2) sheetImage(next);
    return result && { ...result, entry, action };
  }

  return { thumbnail, preparePose, poseAt, clipAt, entry: id => entries.get(id) };
}

export function drawAtlasFrame(ctx, sprite, x, y, scale) {
  const { image, sourceX, sourceY, frame } = sprite;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, sourceX, sourceY, frame.width, frame.height,
    x - frame.anchor.x * scale, y - frame.anchor.y * scale, frame.width * scale, frame.height * scale);
}
