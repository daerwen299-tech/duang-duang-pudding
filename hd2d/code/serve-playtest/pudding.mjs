const PI = Math.PI;
const FULL_TURN = PI * 2;
const SECTORS = 40;
const LEVELS = [0, 0.04, 0.10, 0.20, 0.34, 0.50, 0.67, 0.81, 0.90, 0.96, 1];
const TOP = LEVELS.length - 1;
const RIB_COUNT = 10;
const LOWER_LEVEL = 0.45;
const LOWER_LEVEL_WEIGHT = LOWER_LEVEL ** 2 * (1 - LOWER_LEVEL);
const SINGLE_BEND_LOWER_WEIGHT = LOWER_LEVEL ** 1.65;
const PITCH = PI * 0.17;
const VIEW_Y = Math.sin(PITCH);
const VIEW_Z = Math.cos(PITCH);
const CREAM_LEVELS = [0, 0.12, 0.42, 0.73, 0.90, 1];
const CAP_STOPS = [0, 0.35, 0.69, 0.91, 1];
const DRIP_STOPS = [0, 0.40, 0.61, 1];
const PALETTES = new Map([
  ['caramel', {
    base: '#bc8043',
    cream: [[154, 94, 47], [226, 168, 94], [251, 217, 149], [252, 220, 155], [244, 198, 117], [222, 159, 80]],
    pores: 'rgba(125,72,30,.21)',
    cap: ['#ba642c', '#9d4920', '#6f2910', '#541907', '#321106'],
    drip: ['#5f1c0b', '#a64a17', '#7f350f', '#521b0b'],
    edgeLight: '255,151,37',
    capLight: 'rgba(255,178,75,.53)',
    pool: ['#5d1b08', '#8b380b', '#b45a19', '#d98b36'],
    poolRim: 'rgba(167,82,16,.48)',
    poolShine: 'rgba(255,215,137,.68)',
    drops: ['#ab5a25', '#c67d39'],
  }],
  ['matcha', {
    base: '#889053',
    cream: [[96, 111, 55], [149, 168, 85], [198, 211, 131], [210, 221, 147], [169, 189, 95], [141, 158, 76]],
    pores: 'rgba(52,68,20,.36)',
    cap: ['#6e842e', '#566b22', '#384d1a', '#283c15', '#183219'],
    drip: ['#2f4018', '#607b26', '#47641e', '#293f15'],
    edgeLight: '184,202,90',
    capLight: 'rgba(224,245,163,.47)',
    pool: ['#384419', '#596821', '#84963d', '#a4ad59'],
    poolRim: 'rgba(77,98,33,.53)',
    poolShine: 'rgba(223,242,176,.61)',
    drops: ['#788b46', '#9ba45a'],
    topping: ['rgba(176,195,83,.64)', 'rgba(40,58,21,.55)'],
  }],
  ['cocoa', {
    base: '#8b4c30',
    cream: [[101, 52, 36], [158, 94, 65], [193, 127, 92], [209, 144, 111], [166, 101, 75], [141, 73, 56]],
    pores: 'rgba(73,35,23,.42)',
    cap: ['#8e4a32', '#663422', '#48231b', '#321813', '#21110f'],
    drip: ['#381c15', '#76402d', '#553224', '#301813'],
    edgeLight: '199,123,97',
    capLight: 'rgba(255,186,148,.45)',
    pool: ['#321712', '#512b20', '#743e2e', '#985c47'],
    poolRim: 'rgba(109,62,48,.62)',
    poolShine: 'rgba(242,187,151,.63)',
    drops: ['#7f4937', '#9f6651'],
    topping: ['rgba(193,120,78,.76)', 'rgba(53,24,18,.72)'],
  }],
]);

// The atlas map follows the photo contact sheet, independently from the menu order.
export const ATLAS_FLAVORS = [
  'caramel', 'strawberry', 'vanilla', 'matcha', 'peach', 'cocoa', 'blueberry', 'coffee', 'raspberry',
];

export const SPECIAL_ATLAS_FLAVORS = [
  'panna-cotta', 'strawberry-jelly', 'matcha-yokan', 'water-mochi', 'mango-sago', 'coconut-jelly',
];

// The crops stay inside the edible area of each photo, leaving the plate and tabletop out of the mesh.
const SPECIAL_CROPS = new Map([
  ['panna-cotta', [[0.30, 0.50, 0.71, 0.66], [0.36, 0.30, 0.65, 0.40]]],
  ['strawberry-jelly', [[0.28, 0.48, 0.72, 0.68], [0.31, 0.28, 0.69, 0.43]]],
  ['matcha-yokan', [[0.27, 0.54, 0.61, 0.66], [0.36, 0.29, 0.70, 0.43]]],
  ['water-mochi', [[0.29, 0.35, 0.75, 0.67], [0.41, 0.31, 0.59, 0.40]]],
  ['mango-sago', [[0.25, 0.37, 0.76, 0.67], [0.34, 0.29, 0.66, 0.39]]],
  ['coconut-jelly', [[0.27, 0.55, 0.62, 0.73], [0.33, 0.35, 0.61, 0.44]]],
]);

export function preparePuddingTextures(document, image, flavors = ATLAS_FLAVORS) {
  const width = image.naturalWidth / 3;
  const height = image.naturalHeight / 3;
  const textures = new Map();
  for (const [index, flavor] of flavors.entries()) {
    const x = (index % 3) * width;
    const y = Math.floor(index / 3) * height;
    const crop = (left, top, right, bottom, targetWidth, targetHeight) => {
      const tile = document.createElement('canvas');
      tile.width = targetWidth;
      tile.height = targetHeight;
      tile.getContext('2d').drawImage(image,
        x + width * left, y + height * top, width * (right - left), height * (bottom - top),
        0, 0, tile.width, tile.height);
      return tile;
    };
    const [body, crown] = SPECIAL_CROPS.get(flavor) ?? [[0.225, 0.46, 0.775, 0.755], [0.275, 0.252, 0.725, 0.408]];
    textures.set(flavor, { body: crop(...body, 176, 96), crown: crop(...crown, 128, 72) });
  }
  return textures;
}

function softPalette(base, body, glaze, tint) {
  const rgb = body.match(/../g).map(pair => Number.parseInt(pair, 16));
  const glazeColors = glaze.split(' ').map(hex => '#' + hex);
  return {
    base: '#' + base,
    cream: [0.69, 0.90, 1, 1.03, 0.94, 0.8].map(shade => rgb.map(value => Math.min(255, value * shade))),
    pores: `rgba(${tint},.25)`,
    cap: glazeColors,
    drip: [glazeColors[3], glazeColors[1], glazeColors[2], glazeColors[4]],
    edgeLight: tint,
    capLight: 'rgba(255,245,228,.46)',
    pool: glazeColors.slice(0, 4).reverse(),
    poolRim: `rgba(${tint},.35)`,
    poolShine: 'rgba(255,245,228,.58)',
    drops: glazeColors.slice(1, 3),
  };
}

for (const [id, ...colors] of [
  ['strawberry', 'b76864', 'f5b8a9', 'e57570 d84b4b b72435 981c2d 76172d', '255,177,155'],
  ['vanilla', 'c0a27a', 'ffe6b9', 'f4e5cc e5d4b3 cdb990 b99f70 a3875b', '255,240,199'],
  ['peach', 'c38d68', 'f9c9a8', 'fbb891 eca27c d98a66 cb754f b06047', '255,216,172'],
  ['blueberry', '8d688d', 'd4add4', '9f657e 884461 672d4b 4f203b 3f1b34', '226,166,197'],
  ['coffee', '98734f', 'dfba89', 'ba8550 9b632d 764820 593215 3e2313', '255,186,126'],
  ['raspberry', 'b96c77', 'f1adad', 'da6468 c74255 a52641 901932 721630', '255,173,178'],
  ['panna-cotta', 'c5ab81', 'fff2d8', 'fff6de f1e3c1 e6d1ab cdb58e b59b72', '254,239,210'],
  ['strawberry-jelly', 'ac3e39', 'ed6c65', 'ff917b ee675b d65247 c03935 912c2e', '255,191,156'],
  ['matcha-yokan', '52572d', '70723f', '939a4d 818938 626f30 465427 3d4525', '219,225,151'],
  ['water-mochi', 'c7bda9', 'e1d9c4', 'fffaef f5eede e9dbc3 d5c6a9 bfb097', '255,249,230'],
  ['mango-sago', 'bd791f', 'f7b747', 'ffd56c ffbe45 f8aa22 e98d16 c97118', '255,220,138'],
  ['coconut-jelly', 'cac0ab', 'f6eee0', 'fffcf6 faf5ed eeebdf dcd5c5 bfb5a3', '255,249,233'],
]) PALETTES.set(id, softPalette(...colors));

export function getPuddingPalette(flavor) {
  return PALETTES.get(flavor) ?? PALETTES.get('caramel');
}
function scatter(index, channel) {
  const variation = Math.sin((index + 1) * 127.13 + channel * 91.73) * 43758.5453;
  return variation - Math.floor(variation);
}

const PORES = Array.from({ length: 89 }, (_, index) => ({
  angle: scatter(index, 1) * FULL_TURN,
  level: 0.07 + scatter(index, 2) ** 1.54 * 0.81,
  size: 0.22 + scatter(index, 3) ** 2 * 0.69,
}));

function rimProfile(level) {
  return 1 - 0.18 * level - 0.042 * Math.exp(-level / 0.042)
    - 0.063 * Math.exp((level - 1) / 0.062);
}

function flute(level, angle) {
  return 1 + (0.020 - 0.014 * level ** 4) * Math.cos(angle * RIB_COUNT);
}

function roundedCylinder(level) {
  return 1 - 0.075 * level - 0.035 * Math.exp(-level / 0.045) - 0.085 * Math.exp((level - 1) / 0.055);
}

function roundedBlock(level, angle) {
  const rotation = angle + PI * 0.1;
  const corners = (Math.cos(rotation) ** 8 + Math.sin(rotation) ** 8) ** (-1 / 8);
  const rim = 1 - 0.065 * Math.exp(-level / 0.045) - 0.045 * Math.exp((level - 1) / 0.05);
  return corners * rim;
}

function dome(level) {
  return Math.sqrt(1.012 - level * level) * (1 - 0.17 * Math.exp(-level / 0.13));
}

const SPECIAL_SHAPES = new Map([
  ['panna-cotta', { profileAt: roundedCylinder, heightScale: 1.05, radiusScale: 0.86 }],
  ['strawberry-jelly', { profileAt: roundedCylinder, heightScale: 0.91, radiusScale: 1.05 }],
  ['matcha-yokan', { profileAt: roundedBlock, heightScale: 0.76, radiusScale: 0.79 }],
  ['water-mochi', { profileAt: dome, heightScale: 0.73, radiusScale: 1.23 }],
  ['mango-sago', { profileAt: dome, heightScale: 0.99, radiusScale: 1.15 }],
  ['coconut-jelly', { profileAt: roundedBlock, heightScale: 0.88, radiusScale: 0.86 }],
]);

export function getPuddingShape(flavor) {
  return SPECIAL_SHAPES.get(flavor);
}

function custardProfile(level, angle) {
  return rimProfile(level) * flute(level, angle);
}

function pathRing(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
}

function color(r, g, b, shade, reflection) {
  return `rgb(${Math.round(Math.min(255, r * shade + 34 * reflection))},${Math.round(Math.min(255, g * shade + 29 * reflection))},${Math.round(Math.min(255, b * shade + 21 * reflection))})`;
}

function lighting(pose, radius, height, level, angle, shape, surface) {
  // The two surface tangents include the shoulder roll, flutes and shear.
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const profile = rimProfile(level);
  const side = flute(level, angle);
  let r = radius * profile * side;
  let radialSlope = radius * profile * -(0.020 - 0.014 * level ** 4)
    * RIB_COUNT * Math.sin(angle * RIB_COUNT);
  const profileSlope = -0.18 + Math.exp(-level / 0.042) - 0.063 / 0.062 * Math.exp((level - 1) / 0.062);
  let radialRise = radius * (side * profileSlope - 0.056 * profile * level ** 3 * Math.cos(angle * RIB_COUNT));
  if (shape) {
    const { profileAt } = shape;
    const below = Math.max(0, level - 0.005);
    const above = Math.min(1, level + 0.005);
    r = radius * profileAt(level, angle);
    radialSlope = radius * (profileAt(level, angle + 0.005) - profileAt(level, angle - 0.005)) / 0.01;
    radialRise = radius * (profileAt(above, angle) - profileAt(below, angle)) / (above - below);
  }
  const { widthScale, widthSlope, bendSlopeX, bendSlopeZ } = surface;
  radialRise = radialRise * widthScale + r * widthSlope;
  radialSlope *= widthScale;
  r *= widthScale;
  const tangentX = radialSlope * cosine - r * sine;
  const tangentZ = radialSlope * sine + r * cosine;
  const riseX = radialRise * cosine + bendSlopeX;
  const riseZ = radialRise * sine + bendSlopeZ;
  const localX = tangentZ * height;
  const localY = tangentX * riseZ - tangentZ * riseX;
  const localZ = -tangentX * height;
  const length = Math.hypot(localX, localY, localZ);
  const [x, y, z] = pose.rotate(localX / length, localZ / length, localY / length);
  const lit = Math.max(0, x * -0.63 + y * 0.68 + z * 0.36);
  const fill = Math.max(0, x * 0.86 + y * 0.26 + z * 0.44);
  const reflection = Math.max(0, x * -0.36 + y * 0.67 + z * 0.65) ** 11;
  return [0.76 + lit * 0.29 + fill * 0.08, reflection];
}

function glazeEdge(angle) {
  const ribbons = 0.10 + 0.04 * Math.sin(3 * angle - 0.8) + 0.027 * Math.sin(5 * angle + 0.7);
  const drops = (0.10 + 0.07 * Math.sin(3 * angle + 1) ** 2)
    * (0.5 + 0.5 * Math.cos(7 * angle + 0.6)) ** 4;
  return 1 - ribbons - drops;
}

function traceSoftEdge(ctx, points) {
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nextX, nextY] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  ctx.lineTo(...points[points.length - 1]);
}

function windowReflection(ctx, capScale, strength, rimLight) {
  const shine = ctx.createLinearGradient(-0.55, -0.80, -0.12, 0.33);
  shine.addColorStop(0, `rgba(255,236,198,${strength * 0.66})`);
  shine.addColorStop(0.4, `rgba(255,242,214,${strength * 0.52})`);
  shine.addColorStop(1, 'rgba(255,213,159,0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.moveTo(-0.81, -0.64);
  ctx.quadraticCurveTo(-0.50, -0.96, -0.10, -0.85);
  ctx.lineTo(0.07, -0.61);
  ctx.quadraticCurveTo(0.03, -0.24, 0.22, -0.08);
  ctx.quadraticCurveTo(-0.03, 0.03, -0.41, -0.015);
  ctx.quadraticCurveTo(-0.65, -0.22, -0.81, -0.64);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 0.885, 3.71, 4.43);
  ctx.strokeStyle = `rgba(255,246,223,${strength * 0.83})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.026, 0.75 / capScale);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 0.94, 0.49, 1.54);
  ctx.strokeStyle = rimLight;
  ctx.lineWidth *= 0.65;
  ctx.stroke();
}

function paintTopping(ctx, colors) {
  for (let index = 0; index < 46; index++) {
    const angle = FULL_TURN * scatter(index, 4);
    const radius = Math.sqrt(scatter(index, 5));
    const size = 0.007 + scatter(index, 6) ** 2.4 * 0.026;
    ctx.fillStyle = colors[index % colors.length];
    ctx.beginPath();
    ctx.ellipse(0.26 + Math.cos(angle) * radius * 0.55, -0.13 + Math.sin(angle) * radius * 0.48,
      size, size * 0.58, angle, 0, FULL_TURN);
    ctx.fill();
  }
}

function capCoating(ctx, pose, ring, x, z, y, radius, palette, crown) {
  const center = pose.point(x, z, y);
  const right = pose.point(x + radius, z, y);
  const front = pose.point(x, z + radius, y);
  pathRing(ctx, ring);
  ctx.save();
  ctx.clip();
  ctx.transform(right[0] - center[0], right[1] - center[1], front[0] - center[0], front[1] - center[1], ...center);
  const glaze = ctx.createRadialGradient(-0.52, -0.27, 0.03, -0.12, -0.03, 1.19);
  CAP_STOPS.forEach((stop, index) => glaze.addColorStop(stop, palette.cap[index]));
  ctx.fillStyle = glaze;
  ctx.fillRect(-1.45, -1.45, 2.90, 2.90);
  if (crown) {
    ctx.globalAlpha = 0.84;
    ctx.drawImage(crown, -1.02, -1.02, 2.04, 2.04);
    ctx.globalAlpha = 1;
  } else if (palette.topping) paintTopping(ctx, palette.topping);
  // Reflections respond to plate tilt while all glaze follows the actual custard.
  const [nx, ny, nz] = pose.rotate(0, 0, 1);
  const highlight = 0.52 + 0.48 * Math.max(0, -0.37 * nx + 0.82 * ny + 0.44 * nz);
  windowReflection(ctx, radius, crown ? highlight * 0.30 : highlight, palette.capLight);
  ctx.restore();
}

function paintBodyTexture(ctx, body, rings) {
  // Each strip follows the current body rings so the pores compress, lean, and stretch with the pudding.
  const rows = [0, 2, 4, 6, 8, TOP];
  ctx.save();
  ctx.globalAlpha = 0.77;
  for (let index = 1; index < rows.length; index++) {
    const bottom = rings[rows[index - 1]];
    const top = rings[rows[index]];
    const left = top[0];
    const right = top[SECTORS];
    const lowerLeft = bottom[0];
    const lowerRight = bottom[SECTORS];
    const centerTop = top[SECTORS / 2];
    const centerBottom = bottom[SECTORS / 2];
    const upperEdge = LEVELS[rows[index]];
    const rowSpan = upperEdge - LEVELS[rows[index - 1]];
    ctx.beginPath();
    ctx.moveTo(...left);
    for (let sector = 1; sector <= SECTORS; sector++) ctx.lineTo(...top[sector]);
    for (let sector = SECTORS; sector >= 0; sector--) ctx.lineTo(...bottom[sector]);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    const spanX = (right[0] - left[0] + lowerRight[0] - lowerLeft[0]) * 0.5;
    const spanY = (right[1] - left[1] + lowerRight[1] - lowerLeft[1]) * 0.5;
    ctx.transform(spanX, spanY, centerBottom[0] - centerTop[0], centerBottom[1] - centerTop[1], ...centerTop);
    // Sample the same photograph at both sides of each shared ring. The margins cover the curved silhouette.
    ctx.drawImage(body, -0.60, (upperEdge - 1.08) / rowSpan, 1.20, 1.16 / rowSpan);
    ctx.restore();
  }
  ctx.restore();
}

export function drawCustard(ctx, pose, x, z, gap, worldHeight, scale, bendX, bendZ, palette = getPuddingPalette(), texture, shape, materialState) {
  const height = worldHeight * scale * (shape?.heightScale ?? 1);
  const baseProfile = shape?.profileAt ?? custardProfile;
  const lowerOffsetX = materialState ? (materialState.bendLowerX ?? 0) * scale - bendX * SINGLE_BEND_LOWER_WEIGHT : 0;
  const lowerOffsetZ = materialState ? (materialState.bendLowerZ ?? 0) * scale - bendZ * SINGLE_BEND_LOWER_WEIGHT : 0;
  const radius = 0.048 * scale * (shape?.radiusScale ?? 1);
  const radiusScale = Math.max(0.82, Math.min(1.23, Math.sqrt((materialState?.restingHeight ?? 0.06) / worldHeight)));
  const areaChange = radiusScale ** 2 - 1;
  // Keep the footprint and crown more restrained than the unsupported walls.
  // With a cylindrical profile the redistribution averages to the original area change.
  const widthAt = materialState
    ? level => Math.sqrt(1 + areaChange * (0.55 + 2.7 * level * (1 - level)))
    : () => radiusScale;
  const profileAt = (level, angle) => baseProfile(level, angle) * widthAt(level);
  const frontStart = pose.nearStart;
  const angles = Array.from({ length: SECTORS * 2 }, (_, i) => frontStart + PI * i / SECTORS);
  const directions = angles.map(angle => [Math.cos(angle), Math.sin(angle)]);

  function point(level, angle, cosine, sine) {
    const center = level ** 1.65;
    // Pass through the simulated lower layer and the apex, with the foot attached to its own contact point.
    const lowerWeight = level ** 2 * (1 - level) / LOWER_LEVEL_WEIGHT;
    const r = radius * profileAt(level, angle);
    return pose.point(x + bendX * center + lowerOffsetX * lowerWeight + r * cosine,
      z + bendZ * center + lowerOffsetZ * lowerWeight + r * sine, gap + height * level);
  }

  // Only cap points behind the silhouette are needed for this fixed camera.
  const rings = LEVELS.map((level, i) => angles.slice(0, i === TOP ? angles.length : SECTORS + 1)
    .map((angle, index) => point(level, angle, ...directions[index])));
  const base = rings[0];
  const top = rings[TOP];
  ctx.beginPath();
  ctx.moveTo(...top[0]);
  for (let level = TOP - 1; level >= 0; level--) ctx.lineTo(...rings[level][0]);
  for (let i = 1; i <= SECTORS; i++) ctx.lineTo(...base[i]);
  for (let level = 1; level <= TOP; level++) ctx.lineTo(...rings[level][SECTORS]);
  for (let i = SECTORS - 1; i >= 0; i--) ctx.lineTo(...top[i]);
  ctx.closePath();
  ctx.fillStyle = palette.base;
  ctx.fill();

  const surfaceAt = CREAM_LEVELS.map(level => {
    const slope = 1.65 * level ** 0.65;
    const lowerSlope = level * (2 - 3 * level) / LOWER_LEVEL_WEIGHT;
    const widthScale = widthAt(level);
    return {
      widthScale,
      widthSlope: materialState ? 2.7 * areaChange * (1 - 2 * level) / (2 * widthScale) : 0,
      bendSlopeX: bendX * slope + lowerOffsetX * lowerSlope,
      bendSlopeZ: bendZ * slope + lowerOffsetZ * lowerSlope,
    };
  });
  for (let i = 0; i < SECTORS; i++) {
    const angle = (angles[i] + angles[i + 1]) * 0.5;
    const gradient = ctx.createLinearGradient(...base[i], ...top[i]);
    CREAM_LEVELS.forEach((level, index) => {
      const shade = lighting(pose, radius, height, level, angle, shape, surfaceAt[index]);
      gradient.addColorStop(level, color(...palette.cream[index], ...shade));
    });
    ctx.beginPath();
    ctx.moveTo(...base[i]);
    for (let level = 1; level <= TOP; level++) ctx.lineTo(...rings[level][i]);
    for (let level = TOP; level >= 0; level--) ctx.lineTo(...rings[level][i + 1]);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  if (texture?.body) paintBodyTexture(ctx, texture.body, rings);

  if (shape) {
    const crownRadius = radius * profileAt(1, 0) * (profileAt === roundedBlock ? 1.29 : 1);
    capCoating(ctx, pose, top, x + bendX, z + bendZ, gap + height, crownRadius, palette, texture?.crown);
    return;
  }

  const glazeRadius = radius * widthAt(1);
  const poreScale = Math.max(0.58, glazeRadius / 41);
  ctx.save();
  if (texture) ctx.globalAlpha = 0.27;
  ctx.fillStyle = palette.pores;
  ctx.beginPath();
  for (const pore of PORES) {
    const facing = Math.sin(pore.angle - frontStart);
    if (facing < 0.16 || pore.level > glazeEdge(pore.angle) - 0.08) continue;
    const [px, py] = point(pore.level, pore.angle, Math.cos(pore.angle), Math.sin(pore.angle));
    const size = pore.size * poreScale;
    ctx.moveTo(px + size * facing, py);
    ctx.ellipse(px, py, size * facing, size * 0.73, 0, 0, FULL_TURN);
  }
  ctx.fill();
  ctx.restore();

  const edges = angles.slice(0, SECTORS + 1)
    .map((angle, i) => point(glazeEdge(angle), angle, ...directions[i]));
  ctx.beginPath();
  ctx.moveTo(...top[0]);
  for (let i = 1; i <= SECTORS; i++) ctx.lineTo(...top[i]);
  ctx.lineTo(...edges[SECTORS]);
  traceSoftEdge(ctx, edges.slice().reverse());
  ctx.closePath();
  const [capX, capY] = pose.point(x + bendX, z + bendZ, gap + height);
  const syrup = ctx.createLinearGradient(capX - glazeRadius, capY - height * 0.11,
    capX + glazeRadius * 0.47, capY + height * 0.39);
  DRIP_STOPS.forEach((stop, index) => syrup.addColorStop(stop, palette.drip[index]));
  ctx.fillStyle = syrup;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const translucence = ctx.createLinearGradient(capX - glazeRadius * 0.82, capY, capX + glazeRadius * 0.62, capY);
  translucence.addColorStop(0, `rgba(${palette.edgeLight},0)`);
  translucence.addColorStop(0.38, `rgba(${palette.edgeLight},.53)`);
  translucence.addColorStop(0.69, `rgba(${palette.edgeLight},.21)`);
  translucence.addColorStop(1, `rgba(${palette.edgeLight},0)`);
  ctx.beginPath();
  ctx.moveTo(...edges[0]);
  traceSoftEdge(ctx, edges);
  ctx.strokeStyle = translucence;
  ctx.lineWidth = Math.max(1.4, glazeRadius * 0.066);
  ctx.stroke();
  ctx.restore();

  capCoating(ctx, pose, top, x + bendX, z + bendZ, gap + height, glazeRadius * rimProfile(1), palette, texture?.crown);
}
