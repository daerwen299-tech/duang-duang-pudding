import { PLATE_RADIUS } from '../stage-a/physics.mjs';
import { drawCustard, getPuddingPalette, getPuddingShape } from '../serve-playtest/pudding.mjs';
import { drawAtlasFrame } from './dessert-art.mjs';
import { createPoseCompositor, poseBlend } from './pose-blend.mjs';

const TAU = Math.PI * 2;
const PITCH = Math.PI * 0.189;
const SIN = Math.sin(PITCH);
const COS = Math.cos(PITCH);
const RINGS = 96;
const ROWS = 9;
const LOWER_LEVEL = 0.44;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Reuse the molded geometry and physical pose. Material values below only
// describe how much of a displacement is visible in the plated dessert.
const pudding = { bend: 4.55, squash: 3.5, lift: 7.7, crush: 0.30, hz: 7.0, decay: 7.4, tray: 0.044, wet: 0.82, alpha: 1 };
const cream = { ...pudding, bend: 4.9, squash: 3.7, crush: 0.34, hz: 5.4, decay: 6.1 };
const jelly = { ...pudding, bend: 5.6, squash: 3.9, lift: 8.9, crush: 0.33, hz: 7.6, decay: 5.4, wet: 1.06, alpha: 0.91 };
const materials = new Map([
  ['vanilla', cream], ['panna-cotta', cream], ['strawberry', cream], ['raspberry', cream],
  ['strawberry-jelly', jelly], ['mango-sago', { ...jelly, alpha: 0.95 }],
  ['coconut-jelly', { ...jelly, bend: 4.0, squash: 3.1, alpha: 1, wet: 0.56 }],
  ['water-mochi', { ...jelly, bend: 6.0, lift: 9.8, hz: 6.3, decay: 4.7, alpha: 0.78 }],
  ['matcha-yokan', { ...pudding, bend: 2.5, squash: 2.2, lift: 4.9, crush: 0.16, hz: 6.0, decay: 13, tray: 0.071, wet: 0 }],
]);
const teaDesserts = new Set(['strawberry-jelly', 'matcha-yokan', 'water-mochi']);

const plateCircle = Array.from({ length: RINGS + 1 }, (_, index) => {
  const angle = index / RINGS * TAU;
  return [Math.cos(angle), Math.sin(angle)];
});

function makePlate(x, y, tiltX, tiltZ) {
  const up = Math.sqrt(1 - tiltX ** 2 - tiltZ ** 2);
  const xx = 1 - tiltX ** 2 / (1 + up);
  const xz = -tiltX * tiltZ / (1 + up);
  const yx = COS * tiltX + SIN * xz;
  const yz = COS * tiltZ + SIN * (1 - tiltZ ** 2 / (1 + up));
  const yh = SIN * tiltZ - COS * up;

  return {
    x, y, xx, xz, yx, yz,
    nearStart: Math.atan2(COS * (1 - tiltZ ** 2 / (1 + up)) - SIN * tiltZ,
      COS * xz - SIN * tiltX) - Math.PI / 2,
    rotate(dx, dz, height) {
      return [xx * dx + xz * dz + tiltX * height, up * height - tiltX * dx - tiltZ * dz,
        xz * dx + (1 - tiltZ ** 2 / (1 + up)) * dz + tiltZ * height];
    },
    point(dx, dz, height = 0) {
      return [x + xx * dx + xz * dz + tiltX * height,
        y + yx * dx + yz * dz + yh * height];
    },
  };
}

function circle(ctx, pose, radius, height = 0, scallop = 0) {
  const [x, y] = pose.point(0, 0, height);
  ctx.beginPath();
  if (scallop) {
    for (const [index, [cosine, sine]] of plateCircle.entries()) {
      const size = radius * (1 - scallop * (1 + Math.cos(index / RINGS * TAU * 12)) * 0.5);
      ctx.lineTo(x + pose.xx * cosine * size + pose.xz * sine * size,
        y + pose.yx * cosine * size + pose.yz * sine * size);
    }
  } else {
    // Project a circle into the bowl's rotated plane without stretching the paint.
    ctx.save();
    ctx.transform(pose.xx, pose.yx, pose.xz, pose.yz, x, y);
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.restore();
  }
  ctx.closePath();
}

function strokeArc(ctx, pose, radius, height, start, length, color, width) {
  const [x, y] = pose.point(0, 0, height);
  ctx.beginPath();
  ctx.save();
  ctx.transform(pose.xx, pose.yx, pose.xz, pose.yz, x, y);
  ctx.arc(0, 0, radius, start, start + length);
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function gradient(ctx, start, end, colors) {
  const fill = ctx.createLinearGradient(...start, ...end);
  for (const [offset, color] of colors) fill.addColorStop(offset, color);
  return fill;
}

function shadow(ctx, x, y, rx, ry, strength, pose) {
  ctx.save();
  if (pose) ctx.transform(pose.xx * rx, pose.yx * rx, pose.xz * ry, pose.yz * ry, x, y);
  else ctx.transform(rx, 0, 0, ry, x, y);
  const fade = ctx.createRadialGradient(0, 0, 0.06, 0, 0, 1);
  fade.addColorStop(0, `rgba(100,55,88,${strength})`);
  fade.addColorStop(0.44, `rgba(100,55,88,${strength * 0.47})`);
  fade.addColorStop(1, 'rgba(100,55,88,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawCeramic(ctx, pose, radius) {
  const { x, y } = pose;
  const lip = radius * 0.065;
  const side = gradient(ctx, [x - radius * 0.76, y], [x + radius * 0.6, y + radius * 0.69], [
    [0, '#ffeadf'], [0.32, '#dfbdba'], [0.68, '#ae7e84'], [1, '#864e62'],
  ]);
  circle(ctx, pose, radius * 0.968, -radius * 0.072, 0.023);
  ctx.fillStyle = side;
  ctx.fill();

  const glaze = gradient(ctx, [x - radius * 0.63, y - radius * 0.62], [x + radius * 0.47, y + radius * 0.65], [
    [0, '#fffdf3'], [0.41, '#fff6eb'], [0.71, '#f8dfe0'], [1, '#f1e1dc'],
  ]);
  circle(ctx, pose, radius, lip, 0.027);
  ctx.fillStyle = glaze;
  ctx.fill();
  ctx.lineWidth = Math.max(1, radius * 0.011);
  ctx.strokeStyle = '#fff9ec';
  ctx.stroke();

  circle(ctx, pose, radius * 0.939, lip, 0.018);
  ctx.lineWidth = Math.max(1, radius * 0.010);
  ctx.strokeStyle = 'rgba(178,80,109,.56)';
  ctx.stroke();
  circle(ctx, pose, radius * 0.904, lip, 0.014);
  ctx.lineWidth = Math.max(0.7, radius * 0.005);
  ctx.strokeStyle = 'rgba(196,144,96,.59)';
  ctx.stroke();

  const well = gradient(ctx, [x - radius * 0.36, y - radius * 0.38], [x + radius * 0.30, y + radius * 0.47], [
    [0, '#c49ca1'], [0.19, '#e8ccc7'], [0.5, '#fff7e9'], [0.81, '#fffdf6'], [1, '#faeee4'],
  ]);
  circle(ctx, pose, radius * 0.79, 0);
  ctx.fillStyle = well;
  ctx.fill();
  ctx.strokeStyle = 'rgba(171,109,121,.18)';
  ctx.lineWidth = Math.max(1, radius * 0.018);
  ctx.stroke();

  const petalRadius = radius * 0.855;
  ctx.beginPath();
  for (let index = 0; index < 12; index++) {
    const angle = (index + 0.5) / 12 * TAU;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    const [cx, cy] = pose.point(ux * petalRadius, uz * petalRadius, lip);
    const [dx, dy] = pose.point(ux * radius * 0.872, uz * radius * 0.872, lip);
    ctx.moveTo(cx, cy);
    ctx.lineTo(dx, dy);
  }
  ctx.strokeStyle = 'rgba(205,138,159,.60)';
  ctx.lineWidth = Math.max(0.7, radius * 0.012);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawMochiGarnish(ctx, pose, radius) {
  const [x, y] = pose.point(0, radius * .29);
  ctx.save();
  ctx.transform(pose.xx * radius, pose.yx * radius, pose.xz * radius, pose.yz * radius, x, y);
  ctx.fillStyle = '#4c293c';
  ctx.beginPath();
  ctx.ellipse(-.53, .016, .16, .117, -.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#754048';
  ctx.beginPath();
  ctx.ellipse(-.53, -.008, .147, .091, -.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c87c58';
  ctx.fillRect(-.65, -.041, .117, .023);
  ctx.fillStyle = '#f2bc84';
  ctx.fillRect(-.63, -.051, .05, .018);

  ctx.fillStyle = '#ad745d';
  ctx.beginPath();
  ctx.ellipse(.53, .02, .16, .116, .12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#dfae76';
  ctx.beginPath();
  ctx.moveTo(.382, .028);
  ctx.lineTo(.469, -.096);
  ctx.lineTo(.552, -.129);
  ctx.lineTo(.627, -.051);
  ctx.lineTo(.674, .042);
  ctx.lineTo(.561, .09);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f1ce96';
  ctx.fillRect(.476, -.086, .105, .035);
  ctx.fillRect(.423, -.021, .034, .036);
  ctx.fillRect(.655, .073, .032, .031);
  ctx.fillStyle = '#b8815d';
  ctx.fillRect(.57, -.012, .023, .036);
  ctx.fillRect(.36, .051, .025, .03);
  ctx.restore();
}

function drawPixelCeramic(ctx, layer, pose, radius, material) {
  // Rasterize only the dish at a coarser grid. The plate's projection, soft
  // shadows and the separate sprite keep their original screen coordinates.
  const pixel = 2;
  const left = Math.floor((pose.x - radius * 1.07) / pixel) * pixel;
  const top = Math.floor((pose.y - radius * 1.08) / pixel) * pixel;
  const size = Math.ceil(radius * 2.23 / pixel);
  if (layer.width !== size || layer.height !== size) layer.width = layer.height = size;
  const low = layer.getContext('2d');
  low.setTransform(1, 0, 0, 1, 0, 0);
  low.clearRect(0, 0, size, size);
  low.setTransform(1 / pixel, 0, 0, 1 / pixel, -left / pixel, -top / pixel);
  const lip = radius * .065;
  const tea = teaDesserts.has(material);
  const well = gradient(low, pose.point(-radius * .48, -radius * .72), pose.point(radius * .38, radius * .66), tea
    ? [[0, '#50365c'], [.47, '#634362'], [.69, '#785270'], [1, '#714767']]
    : [[0, '#e5b3c1'], [.47, '#ffe9df'], [.69, '#fff8eb'], [1, '#f6d2d6']]);
  const rings = [
    [1.012, -.072, '#82576e', '#4a314f'],
    [.983, -.053, '#b47b8e', '#703d62'],
    [.981, -.031, '#daadad', '#9c5d77'],
    [1, .032, '#a16b80', '#583753'],
    [.988, .061, '#f2b8bb', '#ba7b78'],
    [.966, .067, '#fff1d9', '#dc9d79'],
    [.928, .062, '#c4829b', '#82516e'],
    [.909, .058, '#efb6bf', '#a16077'],
    [.886, .055, '#ffdfd5', '#784863'],
    [.813, .013, '#ad7e98', '#4f3259'],
    [.8, .004, '#d5a6b0', '#82516e'],
    [.768, 0, '#f2cacf', '#9b657f'],
    [.734, -.006, well, well],
  ];
  for (const [ratio, depth, color, lacquer] of rings) {
    circle(low, pose, radius * ratio, radius * depth);
    low.fillStyle = tea ? lacquer : color;
    low.fill();
  }
  if (tea) {
    strokeArc(low, pose, radius * .978, lip, Math.PI + .19, 1.31, '#e9b795', 2.2);
    strokeArc(low, pose, radius * .925, lip, .28, 1.46, '#ffe1b3', 2.1);
    strokeArc(low, pose, radius * .695, 0, .45, .47, '#bb8297', 2.1);
  } else {
    strokeArc(low, pose, radius * .978, lip, Math.PI + .19, 1.64, '#fff9ed', 3.4);
    strokeArc(low, pose, radius * .925, lip, .28, 1.71, '#fff2eb', 2.7);
    strokeArc(low, pose, radius * .695, 0, .45, .64, 'rgba(255,255,245,.82)', 4);
    strokeArc(low, pose, radius * .673, 0, .53, .29, 'rgba(255,255,245,.55)', 2);
  }
  if (material === 'water-mochi') drawMochiGarnish(low, pose, radius);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, left, top, size * pixel, size * pixel);
  ctx.restore();
}

export function sauceResidueOpacity(gap) {
  return .17 * (1 - clamp(gap / .025, 0, 1)) ** 1.65;
}

function drawSauceResidue(ctx, pose, radius, contact, palette, opacity, lift) {
  if (!opacity) return;
  const [x, y] = pose.point(contact.x * radius, (contact.z + .13) * radius, radius * .006);
  const width = radius * .25 * (1 - .22 * lift);
  const depth = radius * .13 * (1 - .28 * lift);
  ctx.save();
  ctx.transform(pose.xx * width, pose.yx * width, pose.xz * depth, pose.yz * depth, x, y);
  ctx.globalAlpha = opacity;
  const film = ctx.createRadialGradient(-.22, .2, .04, 0, 0, 1);
  film.addColorStop(0, palette.pool[1]);
  film.addColorStop(.56, palette.pool[2]);
  film.addColorStop(1, palette.pool[2] + '00');
  ctx.fillStyle = film;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function drawLanding(ctx, pose, radius, underX, underZ, age, strength, look, palette) {
  if (age >= 0.32 || strength < 0.11 || look.wet === 0) return;
  const travel = age / 0.32;
  const intensity = strength * look.wet * (1 - travel);
  const [x, y] = pose.point(underX, underZ + radius * 0.14, radius * 0.012);
  ctx.save();
  ctx.transform(pose.xx, pose.yx, pose.xz, pose.yz, x, y);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * (0.44 + 0.48 * travel), radius * (0.31 + 0.39 * travel),
    0, -0.07, Math.PI * 1.08);
  ctx.globalAlpha = intensity * 0.8;
  ctx.strokeStyle = palette.poolShine;
  ctx.lineWidth = Math.max(1, radius * 0.014);
  ctx.stroke();
  ctx.restore();

  if (travel <= 0 || travel > 0.80) return;
  ctx.save();
  ctx.globalAlpha = intensity;
  for (let index = 0; index < 5; index++) {
    const angle = 0.33 + index * 0.645;
    const distance = radius * (0.48 + travel * 0.43);
    const jump = radius * Math.max(0, strength * (0.128 + index % 2 * 0.052) * Math.sin(travel * Math.PI / 0.82));
    const [dx, dy] = pose.point(underX + Math.cos(angle) * distance,
      underZ + radius * 0.07 + Math.sin(angle) * distance * 0.79, jump);
    const size = radius * (0.013 + (index % 3) * 0.003) * (1 - 0.46 * travel);
    ctx.beginPath();
    ctx.ellipse(dx, dy, size * 0.76, size * 1.28, angle - Math.PI / 2, 0, TAU);
    ctx.fillStyle = palette.drops[index % 2];
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dx - size * 0.20, dy - size * 0.41, size * 0.34, 0, TAU);
    ctx.fillStyle = palette.poolShine;
    ctx.fill();
  }
  ctx.restore();
}

function texturedTriangle(ctx, image, source, target) {
  const [p0, p1, p2] = source;
  const [q0, q1, q2] = target;
  const ux = p1[0] - p0[0];
  const uy = p1[1] - p0[1];
  const vx = p2[0] - p0[0];
  const vy = p2[1] - p0[1];
  const inv = 1 / (ux * vy - uy * vx);
  const dx = q1[0] - q0[0];
  const dy = q1[1] - q0[1];
  const wx = q2[0] - q0[0];
  const wy = q2[1] - q0[1];
  const a = (dx * vy - wx * uy) * inv;
  const b = (dy * vy - wy * uy) * inv;
  const c = (wx * ux - dx * vx) * inv;
  const d = (wy * ux - dy * vx) * inv;
  const cx = (q0[0] + q1[0] + q2[0]) / 3;
  const cy = (q0[1] + q1[1] + q2[1]) / 3;
  ctx.save();
  ctx.beginPath();
  for (const [x, y] of target) {
    const extension = 0.54 / Math.max(1, Math.hypot(x - cx, y - cy));
    ctx.lineTo(x + (x - cx) * extension, y + (y - cy) * extension);
  }
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, q0[0] - a * p0[0] - c * p0[1], q0[1] - b * p0[0] - d * p0[1]);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function textureVertices(makeVertex, columns) {
  const warped = [];
  for (let row = 0; row <= ROWS; row++) {
    for (let column = 0; column <= columns; column++) {
      warped.push(makeVertex(column / columns, row / ROWS));
    }
  }
  return warped;
}

function drawTexture(ctx, image, makeVertex, deformation, columns, mesh) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (deformation < 0.004) {
    const start = makeVertex(0, 0);
    const end = makeVertex(1, 1);
    ctx.drawImage(image, start[0], start[1], end[0] - start[0], end[1] - start[1]);
    return;
  }
  const source = [];
  const warped = mesh ?? textureVertices(makeVertex, columns);
  for (let row = 0; row <= ROWS; row++) {
    for (let column = 0; column <= columns; column++) {
      source.push([column * width / columns, row * height / ROWS]);
    }
  }
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < columns; column++) {
      const first = row * (columns + 1) + column;
      const next = first + columns + 1;
      for (const indices of [[first, first + 1, next], [first + 1, next + 1, next]]) {
        texturedTriangle(ctx, image, indices.map(index => source[index]), indices.map(index => warped[index]));
      }
    }
  }
}

// Keep the topping on the visible glaze, below any baked-in fruit or flower.
const crownCenters = {
  caramel: .275, strawberry: .405, matcha: .376, peach: .395, vanilla: .365, blueberry: .397,
  cocoa: .367, coffee: .373, raspberry: .405, 'panna-cotta': .37, 'mango-sago': .275,
  'coconut-jelly': .275, 'strawberry-jelly': .329, 'matcha-yokan': .328, 'water-mochi': .301,
};
const sugarCount = 23;
const chocolateCount = 7;
const sugarBatches = 3;
const garnishPattern = Array.from({ length: sugarBatches * sugarCount }, (_, index) => {
  const angle = index * 2.399963;
  const spread = Math.sqrt((index * 0.618034) % 1);
  return {
    u: Math.cos(angle) * spread, v: Math.sin(angle) * spread,
    size: .55 + (index * .3728) % 1, drift: Math.sin(index * 4.613),
    delay: (index * .00734) % .075, angle,
  };
});

function drawToppings(ctx, toppings, state, material, radius, makeVertex, enhanced) {
  const centerV = crownCenters[material] ?? .34;
  const [centerX, centerY] = makeVertex(.5, centerV);
  const [rightX, rightY] = makeVertex(.6, centerV);
  const surfaceAngle = Math.atan2(rightY - centerY, rightX - centerX);
  const batchCounts = { sugar: 0, chocolate: 0 };
  ctx.save();
  for (const topping of toppings) {
    const { kind, at } = topping;
    const age = state.time - at;
    if (age < 0 || (kind !== 'sugar' && kind !== 'chocolate')) continue;
    const batch = batchCounts[kind]++;
    const dust = kind === 'sugar';
    const count = dust ? sugarCount : chocolateCount;
    const settled = batch < (dust ? sugarBatches : 2);
    if (!settled && (!enhanced || state.fall || age >= .45)) continue;
    const offset = (batch % sugarBatches) * sugarCount;
    for (let index = 0; index < count; index++) {
      const bit = garnishPattern[offset + index * (dust ? 1 : 3)];
      const progress = enhanced && !state.fall ? clamp((age - bit.delay) / .31, 0, 1) : 1;
      if (progress === 0 || (!settled && progress === 1)) continue;
      const air = 1 - progress ** 2;
      const [x, y] = makeVertex(.5 + bit.u * .285, centerV + bit.v * .064);
      const size = radius * bit.size * (dust ? .0082 : .021);
      ctx.globalAlpha = air ? .55 + progress * .39 : .89;
      ctx.save();
      ctx.translate(x + air * radius * bit.drift * .19, y - air * radius * (.34 + bit.size * .20));
      ctx.rotate(surfaceAngle + bit.angle + air * bit.drift * 2.1);
      if (dust) {
        // A muted sugar shadow keeps the grains readable on white creams.
        ctx.fillStyle = '#b57c72';
        ctx.beginPath();
        ctx.ellipse(.26 * size, .34 * size, size, size * .68, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = index % 3 === 0 ? '#ffe6d1' : '#fff9eb';
        ctx.beginPath();
        ctx.ellipse(0, 0, size * .88, size * .65, 0, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = index % 3 === 0 ? '#8d4d30' : '#4b231d';
        ctx.beginPath();
        ctx.moveTo(-size, size * .06);
        ctx.quadraticCurveTo(0, -size * .68, size, -size * .12);
        ctx.lineTo(size * .84, size * .31);
        ctx.quadraticCurveTo(-size * .3, size * .68, -size, size * .06);
        ctx.fill();
        ctx.strokeStyle = '#d49b6f';
        ctx.lineWidth = Math.max(.55, size * .12);
        ctx.beginPath();
        ctx.moveTo(-size * .78, -.04 * size);
        ctx.quadraticCurveTo(0, -size * .43, size * .71, -.12 * size);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawPixelToppings(ctx, sprite, toppings, state, scale, enhanced) {
  const [x, y, xx, xy, zx, zy] = sprite.topping;
  const { anchor } = sprite.frame;
  const batches = { sugar: 0, chocolate: 0 };
  for (const { kind, at } of toppings) {
    const age = state.time - at;
    if (age < 0 || !sprite.entry.topping.kinds.includes(kind)) continue;
    const dust = kind === 'sugar';
    const batch = batches[kind]++;
    const settled = batch < (dust ? sugarBatches : 2);
    if (!settled && (!enhanced || state.fall || age >= .45)) continue;
    const start = (batch % sugarBatches) * sugarCount;
    const count = dust ? sugarCount : chocolateCount;
    for (let index = 0; index < count; index++) {
      const bit = garnishPattern[start + index * (dust ? 1 : 3)];
      const progress = enhanced && !state.fall ? clamp((age - bit.delay) / .31, 0, 1) : 1;
      if (progress === 0 || (!settled && progress === 1)) continue;
      const air = 1 - progress ** 2;
      const px = x + (xx - x) * bit.u + (zx - x) * bit.v + air * bit.drift * 14;
      const py = y + (xy - y) * bit.u + (zy - y) * bit.v - air * (26 + 16 * bit.size);
      const left = (Math.round(px / 2) * 2 - anchor.x) * scale;
      const top = (Math.round(py / 2) * 2 - anchor.y) * scale;
      ctx.globalAlpha = .56 + .38 * progress;
      ctx.fillStyle = dust ? '#a76d58' : '#4c2520';
      ctx.fillRect(left, top, (dust ? 2 : 4) * scale, 2 * scale);
      ctx.fillStyle = dust ? '#fff4df' : '#b37a53';
      ctx.fillRect(left - scale, top - scale, 2 * scale, 2 * scale);
    }
  }
}

function drawPoseDessert(ctx, art, material, state, pose, position, radius, physicalScale, deformation, motion) {
  const entry = art?.entry(material);
  if (!entry) return null;
  const [baseX, baseZ, gap] = position;
  const { bendX, bendZ, lowX, compression } = deformation;
  const shape = getPuddingShape(material);
  const width = radius * 1.14 * (shape?.radiusScale ?? 1);
  const scale = width / entry.bodyWidth;
  const height = (entry.bodyHeight ?? entry.bodyWidth * .78) * scale;
  // The upper bend supplies most of the projected silhouette. A smaller
  // contribution from the independent lower spring retains mid-body recoil.
  const lean = (bendX * pose.xx + bendZ * pose.xz + .25 * (lowX - bendX * .27)) / (width * .36);
  const pitch = clamp((bendZ * pose.yz + bendX * pose.yx) / height, -.12, .12);
  const intendedCompression = compression - pitch;
  let sprite = art.poseAt(material, lean, intendedCompression);
  if (!sprite) return null;
  let samples = [{ sprite, weight: 1 }];
  let blended;
  if (!motion.nearestPose && !motion.poseCompositor.readbackBlocked) {
    const neighbours = poseBlend(entry.pose, lean, intendedCompression);
    if (neighbours.length > 1) {
      const ready = neighbours.map(({ index, lean, compression, weight }) => ({
        index, weight, sprite: sprite.index === index ? sprite : art.poseAt(material, lean, compression),
      }));
      if (ready.every(sample => sample.sprite?.index === sample.index)) {
        blended = motion.poseCompositor.composite(ready);
        if (blended) samples = ready;
      }
    }
  }
  if (blended && sprite.topping) {
    const topping = sprite.topping.map((point, axis) => samples.reduce((total, sample) =>
      total + (sample.sprite.topping?.[axis] ?? point) * sample.weight, 0));
    sprite = { ...sprite, topping };
  }
  function drawBody() {
    if (blended) {
      const { anchor, width, height } = sprite.frame;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(blended, -anchor.x * scale, -anchor.y * scale, width * scale, height * scale);
    } else {
      drawAtlasFrame(ctx, sprite, 0, 0, scale);
    }
  }

  const [x, y] = dessertFoot(pose, baseX, baseZ, gap, 0, physicalScale, state.fall);
  const roll = state.fall?.turn ?? 0;
  const pivot = height * .37;
  const floorGap = state.fall?.released ? (state.fall.clearance + state.fall.drop) * physicalScale * COS : Infinity;
  const rollLift = Math.max(0, Math.abs(Math.sin(roll)) * width * .47 - pivot * (1 - Math.cos(roll)) - floorGap);
  const reflection = .16 * (1 - motion.lift) ** 2;
  if (!state.fall && !state.detached && reflection > .013) {
    const [reflectionX, reflectionY] = pose.point(baseX, baseZ + radius * .04);
    ctx.save();
    circle(ctx, pose, radius * .742);
    ctx.clip();
    ctx.globalAlpha = reflection;
    ctx.translate(reflectionX, reflectionY);
    ctx.transform(1, state.tiltX * .22, -.035, -.25, 0, 0);
    drawBody();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y - pivot - rollLift);
  ctx.rotate(roll);
  ctx.translate(0, pivot);
  // Plate tilt is a small projection correction around the live contact
  // point. Lean and squash themselves come from the baked silhouette.
  ctx.transform(1, state.tiltX * .22, 0, 1, 0, 0);
  drawBody();
  if (sprite.topping && motion.toppings?.length) {
    drawPixelToppings(ctx, sprite, motion.toppings, state, scale, motion.enhanced);
  }
  ctx.restore();
  return { frame: sprite.index, lean: sprite.lean, compression: sprite.compression, x, y,
    samples, intendedLean: lean, intendedCompression };
}

function drawDessert(ctx, image, pose, state, material, position, radius, physicalScale, motion) {
  const [baseX, baseZ, gap] = position;
  const standing = state.restingHeight ?? 0.059;
  const { look, lift, landingWave, swayWave, hitSquash, surface, density, enhanced, toppings } = motion;
  const squashGain = enhanced ? look.squash : 2.5;
  const bendGain = enhanced ? look.bend : 2.1;
  const bendLimit = radius * 0.42;
  const bendX = bendLimit * Math.tanh(state.bendX * physicalScale * bendGain / bendLimit) + swayWave * radius;
  const bendZ = bendLimit * Math.tanh(state.bendZ * physicalScale * bendGain / bendLimit);
  const sideStrain = enhanced ? Math.max(0, Math.abs(bendX) / radius - 0.07) * 0.34 : 0;
  const stretchLimit = gap > 0 ? 0.39 : 0.32;
  const fallStrain = state.fall?.squash ?? 0;
  const compression = clamp((state.bodyHeight / standing - 1) * squashGain + landingWave
    + lift * 0.16 - sideStrain + fallStrain + hitSquash, -0.46, stretchLimit);
  const lowerScale = physicalScale * bendGain * 0.88;
  const lowX = (state.bendLowerX ?? state.bendX * 0.27) * lowerScale - swayWave * radius * 0.12;
  const lowZ = (state.bendLowerZ ?? state.bendZ * 0.27) * lowerScale;
  if (motion.art) {
    const atlas = drawPoseDessert(ctx, motion.art, material, state, pose, position, radius, physicalScale,
      { bendX, bendZ, lowX, compression }, motion);
    if (atlas) return atlas;
  }
  const [footX, footY] = dessertFoot(pose, baseX, baseZ, gap, radius, physicalScale, state.fall);
  const roll = state.fall?.turn ?? 0;
  if (!image || ('complete' in image && !image.complete) || !(image.naturalWidth || image.width)) {
    const [originalX, originalY] = pose.point(baseX, baseZ, gap);
    ctx.save();
    if (state.fall) {
      ctx.translate(footX, footY);
      ctx.rotate(roll);
      ctx.translate(-originalX, -originalY);
    }
    drawCustard(ctx, pose, baseX, baseZ, gap, standing * (1 + compression), physicalScale * 1.3,
      bendX, bendZ, getPuddingPalette(material), undefined, getPuddingShape(material), state);
    ctx.restore();
    return;
  }

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const shape = getPuddingShape(material);
  const width = radius * 1.14 * (shape?.radiusScale ?? 1);
  const height = width * clamp(imageHeight / imageWidth, 0.50, 1.17) * (shape?.heightScale ?? 1);
  const centerLift = state.tiltZ * 0.27;
  const rollCos = Math.cos(roll);
  const rollSin = Math.sin(roll);
  const pivot = height * 0.37;
  // While rolling on the table, lift the turning silhouette around its
  // lowest corner so that it rolls on the surface instead of through it.
  const floorGap = state.fall?.released ? (state.fall.clearance + state.fall.drop) * physicalScale * COS : Infinity;
  const rollLift = Math.max(0, Math.abs(rollSin) * width * 0.47 - pivot * (1 - rollCos) - floorGap);
  function makeVertex(u, v) {
    const level = 1 - v;
    const high = level ** 1.65;
    const low = level ** 2 * (1 - level) / (LOWER_LEVEL ** 2 * (1 - LOWER_LEVEL));
    const shiftX = bendX * high + (lowX - bendX * LOWER_LEVEL ** 1.65) * low;
    const shiftZ = bendZ * high + (lowZ - bendZ * LOWER_LEVEL ** 1.65) * low;
    const bulge = 1 - compression * (0.30 + 1.6 * level * (1 - level));
    const across = u - 0.5;
    const viewCurve = -centerLift * (1 - 4 * across ** 2) * level;
    const meshX = shiftX * pose.xx + shiftZ * pose.xz + across * width * bulge;
    const crownTilt = -bendX / radius * level * 0.15;
    const meshY = pivot - level * height * (1 + compression * 0.86) + shiftX * pose.yx + shiftZ * pose.yz
      + width * (across * (state.tiltX * 0.41 + crownTilt) + viewCurve);
    return [footX + meshX * rollCos - meshY * rollSin, footY - pivot - rollLift + meshX * rollSin + meshY * rollCos];
  }

  const amount = Math.abs(compression) + Math.hypot(bendX, bendZ) / radius
    + Math.abs(state.tiltX) + Math.abs(state.tiltZ) + Math.abs(roll);
  // A single column is sufficient when roll is lateral. Pitch needs three
  // to reproduce the shallow curve in each row without overdraw on every sway.
  const columns = Math.abs(state.tiltZ) > 0.012 ? 3 : 1;
  if (surface && amount >= 0.004) {
    // Blend the whole body once. Blending the triangles individually reveals
    // their overlaps, especially inside the transparent water mochi.
    const mesh = textureVertices(makeVertex, columns);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of mesh) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const left = Math.floor(minX * density) - 2;
    const top = Math.floor(minY * density) - 2;
    const layerWidth = Math.ceil(maxX * density) - left + 2;
    const layerHeight = Math.ceil(maxY * density) - top + 2;
    // Grow by blocks, and composite only the current mesh rectangle.
    if (surface.width < layerWidth) surface.width = Math.ceil(layerWidth / 64) * 64;
    if (surface.height < layerHeight) surface.height = Math.ceil(layerHeight / 64) * 64;
    const glass = surface.getContext('2d');
    glass.setTransform(1, 0, 0, 1, 0, 0);
    glass.clearRect(0, 0, layerWidth, layerHeight);
    glass.setTransform(density, 0, 0, density, -left, -top);
    drawTexture(glass, image, makeVertex, amount, columns, mesh);
    ctx.save();
    ctx.globalAlpha = look.alpha;
    ctx.drawImage(surface, 0, 0, layerWidth, layerHeight,
      left / density, top / density, layerWidth / density, layerHeight / density);
    ctx.restore();
  } else if (surface) {
    ctx.save();
    ctx.globalAlpha = look.alpha;
    drawTexture(ctx, image, makeVertex, amount, columns);
    ctx.restore();
  } else {
    drawTexture(ctx, image, makeVertex, amount, columns);
  }

  if (amount > 0.035) {
    // A small movable window catchlight stays on the molded crown. The baked
    // photograph also moves with each strip of the mesh as the body folds.
    const [x, y] = makeVertex(0.36 + clamp(state.tiltX * 0.28 - bendX / radius * 0.48 + swayWave * 0.55, -0.105, 0.15),
      material === 'water-mochi' ? 0.28 : 0.235);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.22 + state.tiltX * 0.50 - bendX / radius * 0.42);
    ctx.scale(width * (0.09 + lift * 0.03), Math.max(2, height * (0.027 - compression * 0.012)));
    const shine = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
    shine.addColorStop(0, 'rgba(255,248,230,.56)');
    shine.addColorStop(0.43, 'rgba(255,241,213,.25)');
    shine.addColorStop(1, 'rgba(255,241,213,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  if (toppings?.length) drawToppings(ctx, toppings, state, material, radius, makeVertex, enhanced);
}

function dessertFoot(pose, x, z, gap, radius, scale, fall) {
  const [footX, footY] = pose.point(x, z + radius * 0.27, gap);
  if (!fall?.released) return [footX, footY];
  return [footX + fall.x * scale, footY + (SIN * fall.z - COS * fall.drop) * scale];
}

function spillDrops(ctx, pose, radius, spill, state, palette) {
  const angle = Math.atan2(state.baseZ, state.baseX);
  const start = Math.min(0.96, Math.hypot(state.baseX, state.baseZ) / PLATE_RADIUS);
  for (let index = 0; index < 7; index++) {
    const travel = spill * (1.12 + index % 4 * 0.34);
    const direction = angle + Math.sin(index * 2.4) * 0.63;
    const distance = radius * (start + travel);
    const jump = radius * (travel * (0.71 + index % 3 * 0.18) - travel ** 2 * 0.49);
    const [x, y] = pose.point(Math.cos(direction) * distance, Math.sin(direction) * distance, jump);
    ctx.globalAlpha = 0.80 * (1 - spill / 0.52);
    ctx.beginPath();
    ctx.ellipse(x, y, radius * (0.009 + index % 3 * 0.006), radius * (0.012 + index % 3 * 0.007),
      direction, 0, TAU);
    ctx.fillStyle = palette.drops[index % 2];
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - radius * 0.004, y - radius * 0.004, Math.max(0.8, radius * 0.005), 0, TAU);
    ctx.fillStyle = palette.poolShine;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const impactColors = {
  perfect: { light: '#fff9d7', shade: '#bf6f2e', flare: '#ffce66', power: 1 },
  great: { light: '#fff0f6', shade: '#b8497c', flare: '#ff9dc3', power: .82 },
  good: { light: '#eff8d4', shade: '#779255', flare: '#bbcf87', power: .46 },
  sustain: { light: '#fff8db', shade: '#b45568', flare: '#f8b564', power: 1 },
};
const sparkleAngles = [.47, .72, .92, 1.24, 1.56, 1.88, 2.23, 2.61, 3.65, 3.95, 4.28, 4.65, 4.99, 5.32, 5.72];

function drawImpact(ctx, pose, radius, { age, tier, streak }, enhanced, pixelArt) {
  const sustain = tier === 'sustain';
  const strong = tier === 'perfect' || sustain;
  const colors = impactColors[tier];
  const lifetime = sustain ? .62 : .43;
  const fade = Math.max(0, 1 - age / lifetime);
  const intensity = colors.power * fade;
  if (intensity <= .02) return;
  const spread = enhanced ? 1 - fade ** 1.45 : .16;
  const ring = radius * (1.038 + (sustain ? .25 : .18) * spread);
  ctx.save();
  circle(ctx, pose, ring);
  if (strong) {
    // Broad, brief light outside the plate leaves the dessert itself clear.
    ctx.globalAlpha = intensity * .33;
    ctx.strokeStyle = colors.flare;
    ctx.lineWidth = radius * (sustain ? .19 : .14) * (.6 + .4 * fade);
    ctx.stroke();
  }
  ctx.globalAlpha = intensity * .96;
  ctx.strokeStyle = colors.shade;
  ctx.lineWidth = 2 + intensity * 8;
  ctx.stroke();
  ctx.strokeStyle = colors.light;
  ctx.lineWidth = 1.5 + intensity * (strong ? 6.6 : 4.2);
  ctx.stroke();
  if (strong || streak >= 2) {
    ctx.globalAlpha *= .82;
    circle(ctx, pose, ring + radius * (.048 + .10 * spread));
    ctx.strokeStyle = colors.flare;
    ctx.lineWidth = 1 + intensity * 3.5;
    ctx.stroke();
  }
  if (enhanced && tier !== 'good') {
    for (let index = 0; index < sparkleAngles.length; index++) {
      if (tier === 'great' && index % 2) continue;
      const angle = sparkleAngles[index] + (sustain ? .11 : 0);
      const travel = radius * (1.03 + spread * ((sustain ? .43 : .27) + .07 * (index % 3)));
      const [x, y] = pose.point(travel * Math.cos(angle), travel * Math.sin(angle));
      const size = radius * (.024 + .008 * (index % 3)) * (sustain || streak >= 5 ? 1.37 : 1);
      ctx.globalAlpha = intensity * (.8 + .10 * (index % 3));
      if (pixelArt) {
        const unit = Math.max(2, Math.round(size * .45));
        const left = Math.round(x / unit) * unit;
        const top = Math.round(y / unit) * unit;
        ctx.fillStyle = colors.shade;
        ctx.fillRect(left - unit, top, unit * 3, unit);
        ctx.fillRect(left, top - unit, unit, unit * 3);
        ctx.fillStyle = colors.light;
        ctx.fillRect(left, top - unit, unit, unit * 2);
        ctx.fillRect(left - unit, top, unit * 2, unit);
        if (strong) {
          const trail = radius * (.038 + .045 * spread);
          ctx.fillStyle = colors.flare;
          ctx.fillRect(left - Math.cos(angle) * trail, top - Math.sin(angle) * trail, unit, unit);
        }
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(x, y - size * 1.35);
      ctx.quadraticCurveTo(x + size * .18, y - size * .32, x + size, y);
      ctx.quadraticCurveTo(x + size * .18, y + size * .32, x, y + size * 1.35);
      ctx.quadraticCurveTo(x - size * .18, y + size * .32, x - size, y);
      ctx.quadraticCurveTo(x - size * .18, y - size * .32, x, y - size * 1.35);
      ctx.closePath();
      ctx.fillStyle = colors.light;
      ctx.fill();
      ctx.strokeStyle = colors.shade;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      if (strong) {
        // The small sugar grain trails a larger four-point glint.
        const trail = radius * (.038 + .045 * spread);
        ctx.beginPath();
        ctx.arc(x - Math.cos(angle) * trail, y - Math.sin(angle) * trail, size * .32, 0, TAU);
        ctx.fillStyle = index % 2 ? colors.flare : colors.light;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawPulse(ctx, pose, radius, cue, impact, sustainImpact, settling, enhanced, pixelArt) {
  if (cue && cue.distance <= 1) {
    const distance = 1.015 + 0.28 * cue.distance;
    const alpha = 0.95 - 0.64 * cue.distance;
    circle(ctx, pose, radius * distance, 0);
    ctx.strokeStyle = cue.kind === 'toss'
      ? `rgba(143,88,24,${alpha * 0.62})` : `rgba(143,37,79,${alpha * 0.62})`;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = cue.kind === 'toss' ? `rgba(255,235,167,${alpha})` : `rgba(255,234,243,${alpha})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (settling !== null) {
    circle(ctx, pose, radius * 1.052);
    ctx.strokeStyle = '#fff1d9';
    ctx.lineWidth = 5;
    ctx.stroke();
    if (settling > 0.005) {
      strokeArc(ctx, pose, radius * 1.052, 0, -Math.PI / 2, TAU * settling, '#6b834d', 4);
    }
  }

  if (impact) drawImpact(ctx, pose, radius, impact, enhanced, pixelArt);
  if (sustainImpact) drawImpact(ctx, pose, radius, { age: sustainImpact.age, tier: 'sustain' }, enhanced, pixelArt);
}

export function createPuddingRenderer(canvas, { sprites = {}, art, verify = false } = {}) {
  const ctx = canvas.getContext('2d');
  const plateLayer = art ? canvas.ownerDocument.createElement('canvas') : null;
  const poseCompositor = art ? createPoseCompositor(canvas.ownerDocument) : null;
  const images = new Map();
  for (const [id, sprite] of Object.entries(sprites)) {
    if (typeof sprite === 'string') {
      const image = canvas.ownerDocument.createElement('img');
      image.src = sprite;
      images.set(id, image);
    } else {
      images.set(id, sprite);
    }
  }
  const sauceContact = { x: 0, z: 0 };
  let surface;
  let lastTime = 0;
  let lastMaterial;
  let lastLanding;
  let lastSway;

  function reset() {
    sauceContact.x = sauceContact.z = 0;
    poseCompositor?.reset();
    lastTime = 0;
    lastLanding = lastSway = undefined;
  }

  function draw(state, material = 'caramel', {
    cue, settling = null, danger, impact = null, sustainImpact = null, landing, sway, toppings, reducedMotion = false,
  } = {}) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(globalThis.devicePixelRatio || 1, verify ? 3 : 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (lastMaterial !== material || state.time < lastTime) {
      reset();
      lastMaterial = material;
    }
    const look = materials.get(material) ?? pudding;
    const { fall } = state;
    const enhanced = !reducedMotion;
    if (enhanced && !fall) {
      const landingEvent = landing ?? state.events?.find(event => event.type === 'landing');
      const swayEvent = sway ?? state.events?.find(event => event.type === 'sway_peak');
      if (landingEvent?.value >= 0.08 && (!lastLanding || landingEvent.time > lastLanding.time)) lastLanding = landingEvent;
      if (Math.abs(swayEvent?.value) >= 0.0038 && (!lastSway || (swayEvent.time > lastSway.time
        && (swayEvent.time - lastSway.time > 0.27 || Math.abs(swayEvent.value) >= Math.abs(lastSway.value) * 0.72)))) {
        lastSway = swayEvent;
      }
    }
    const landingAge = lastLanding ? Math.max(0, state.time - lastLanding.time) : Infinity;
    const landingStrength = enhanced && landingAge < 0.55 ? clamp((lastLanding.value - 0.055) / 0.46, 0, 1) : 0;
    const landingWave = landingStrength > 0
      ? -look.crush * landingStrength * Math.exp(-look.decay * landingAge)
        * Math.cos(TAU * look.hz * Math.max(0, landingAge - 0.032))
      : 0;
    const swayAge = lastSway ? Math.max(0, state.time - lastSway.time) : Infinity;
    const swayWave = enhanced && swayAge < 0.54
      ? clamp(lastSway.value / 0.010, -1, 1) * look.bend * 0.019 * Math.min(1, swayAge / 0.032)
        * Math.exp(-look.decay * swayAge * 0.67) * Math.cos(TAU * (look.hz * 0.47) * swayAge)
      : 0;

    const radius = Math.min(width * 0.422, height * 0.327);
    const scale = radius / PLATE_RADIUS;
    const originY = height * 0.554;
    const x = width / 2 + Math.tanh(state.plateX / 0.058) * radius * 0.17;
    const trayDip = landingStrength > 0
      ? look.tray * landingStrength * Math.exp(-15 * landingAge) * Math.sin(TAU * 8 * landingAge)
      : 0;
    const hitAge = impact?.age ?? Infinity;
    const hitPower = impactColors[impact?.tier]?.power ?? 0;
    const trayKick = enhanced && !fall && impact?.tier === 'perfect' && hitAge < .18
      ? .042 * Math.exp(-12 * hitAge) * Math.sin(35 * hitAge) : 0;
    const y = originY - state.plateY * scale * 0.83 + (trayDip + trayKick) * radius;
    const pose = makePlate(x, y, clamp(state.tiltX + (state.plateVX ?? 0) * 0.13, -0.51, 0.51), state.tiltZ);
    const underX = (state.baseX ?? 0) * scale * 1.05;
    const underZ = (state.baseZ ?? 0) * scale * 1.13;
    const trueGap = state.gap ?? 0;
    const liftScale = enhanced ? look.lift : 3.5;
    const liftRetained = fall?.released ? 1 - clamp(fall.age / 0.15, 0, 1) : 1;
    const liftHeight = 0.093 * Math.tanh(trueGap * liftScale / 0.093);
    const gap = (trueGap + (liftHeight - trueGap) * liftRetained) * scale;
    const lift = clamp(gap / (radius * 0.47), 0, 1);

    const plateRise = clamp(state.plateY / 0.052, -1, 1);
    shadow(ctx, x + radius * (0.10 + plateRise * 0.10), originY + radius * 0.46,
      radius * (1.20 + plateRise * 0.12), radius * (0.57 + plateRise * 0.08), 0.45 - plateRise * 0.16);
    shadow(ctx, x + radius * 0.04, originY + radius * 0.40,
      radius * 0.84, radius * 0.27, 0.34 - plateRise * 0.22);
    if (fall?.released) {
      const [sx, sy] = dessertFoot(pose, underX, underZ, gap, radius, scale, fall);
      const tableGap = Math.max(0, fall.clearance + fall.drop);
      const air = clamp(tableGap / 0.12, 0, 1);
      shadow(ctx, sx, sy + tableGap * scale * COS, radius * (0.59 - 0.19 * air),
        radius * (0.26 - 0.06 * air), 0.58 - 0.44 * air);
    }
    drawPulse(ctx, pose, radius, cue, impact, sustainImpact, settling, enhanced, Boolean(plateLayer));
    if (plateLayer) drawPixelCeramic(ctx, plateLayer, pose, radius, material);
    else drawCeramic(ctx, pose, radius);

    lastTime = state.time;
    if (state.contact && !state.detached) {
      sauceContact.x = underX / radius;
      sauceContact.z = underZ / radius;
    }

    ctx.save();
    circle(ctx, pose, radius * 0.787);
    ctx.clip();
    const palette = getPuddingPalette(material);
    const residue = !getPuddingShape(material) && material !== 'vanilla' && !state.detached
      ? sauceResidueOpacity(trueGap) : 0;
    drawSauceResidue(ctx, pose, radius, sauceContact, palette, residue, lift);
    if (!state.detached) {
      const [sx, sy] = pose.point(underX + radius * (0.04 + lift * 0.15), underZ + radius * (0.15 + lift * 0.05));
      shadow(ctx, sx, sy, radius * (0.56 - lift * 0.22), radius * (0.47 - lift * 0.16),
        0.48 - lift * 0.39, pose);
      if (lift < 0.42) {
        shadow(ctx, sx, sy, radius * 0.44, radius * 0.35, 0.25 * (1 - lift / 0.42), pose);
      }
      drawLanding(ctx, pose, radius, underX, underZ, landingAge, landingStrength, look, palette);
    }
    ctx.restore();

    const lip = radius * 0.064;
    strokeArc(ctx, pose, radius * 0.973, lip, pose.nearStart + 0.22, Math.PI - 0.54,
      'rgba(255,253,242,.91)', Math.max(1.6, radius * 0.013));
    if (danger) {
      const unsafeDirection = Math.atan2(underZ, underX);
      strokeArc(ctx, pose, radius * 0.952, lip, unsafeDirection - 0.69, 1.38,
        'rgba(131,22,48,.65)', 6);
      strokeArc(ctx, pose, radius * 0.952, lip, unsafeDirection - 0.65, 1.30,
        '#ff7594', 2.3);
    }
    if (fall && !reducedMotion && look.wet > 0.5 && fall.age > 0 && fall.age < 0.52) {
      spillDrops(ctx, pose, radius, fall.age, state, palette);
    }
    if (!art && !surface && look.alpha < 1) surface = canvas.ownerDocument.createElement('canvas');
    const behind = fall?.released && state.baseZ + fall.z < -PLATE_RADIUS * 0.45 && fall.drop < -0.02;
    if (behind) {
      // The dish occludes a dessert falling behind its far rim.
      ctx.save();
      circle(ctx, pose, radius * 0.985, 0, 0.023);
      ctx.rect(0, 0, width, height);
      ctx.clip('evenodd');
    }
    const hitSquash = enhanced && state.contact && !fall && impact?.tier !== 'good' && hitAge < .23
      ? -.21 * hitPower * (look.crush / pudding.crush) * Math.exp(-12 * hitAge) * Math.cos(27 * hitAge)
      : 0;
    const nearestPose = verify && canvas.dataset.poseMode === 'nearest';
    const atlas = drawDessert(ctx, images.get(material), pose, state, material, [underX, underZ, gap], radius, scale,
      { look, lift, landingWave, swayWave, hitSquash, surface: look.alpha < 1 ? surface : undefined, density,
        enhanced, toppings, art, poseCompositor, nearestPose });
    if (behind) ctx.restore();
    if (verify) Object.assign(canvas.dataset, {
      material,
      atlas: atlas ? 'pose' : 'fallback',
      frame: atlas?.frame ?? '',
      lean: atlas?.lean ?? '',
      compression: atlas?.compression ?? '',
      frameMix: atlas?.samples.map(({ sprite, weight }) => `${sprite.index}:${weight.toFixed(4)}`).join(',') ?? '',
      anchorX: atlas?.x?.toFixed(2) ?? '',
      anchorY: atlas?.y?.toFixed(2) ?? '',
      gap: trueGap.toFixed(5),
      sauceOpacity: residue.toFixed(5),
    });
    if (verify && canvas.dataset.poseProbe === '1') Object.assign(canvas.dataset, {
      intendedLean: atlas?.intendedLean.toFixed(5) ?? '',
      intendedCompression: atlas?.intendedCompression.toFixed(5) ?? '',
    });
  }

  return { draw, reset };
}
