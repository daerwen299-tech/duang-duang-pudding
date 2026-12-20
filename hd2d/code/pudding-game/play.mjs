import { createMotionInput, createPointerInput } from '../stage-a/input.mjs';
import { createPhysics, PLATE_RADIUS } from '../stage-a/physics.mjs';
import { createServeGame } from '../serve-playtest/game.mjs';
import { dessertMaterial } from '../serve-playtest/materials.mjs';
import { MENU_COURSES } from '../serve-playtest/menu.mjs';

const CHAPTER_PRESSURE = [0, 0.22, 0.44, 0.65, 0.83];
const STAGE_PRESSURE = [0, 0.035, 0.17];

export function createPuddingTray(material, { chapter, stage = 1 } = {}) {
  const { parameters } = dessertMaterial(material) ?? dessertMaterial('caramel');
  const pressure = (CHAPTER_PRESSURE[MENU_COURSES.indexOf(chapter)] ?? 0) + (STAGE_PRESSURE[stage - 1] ?? 0);
  // Keep the material ordering while shortening the distance between the most
  // slippery and the grippiest desserts. Every chapter changes the whole range.
  return createPhysics({
    ...parameters,
    plateSpeedY: parameters.plateSpeedY * 1.2,
    plateAccelerationY: 26,
    staticFriction: 0.175 - 0.078 * pressure + 0.32 * (parameters.staticFriction - 0.192),
    friction: 0.151 - 0.072 * pressure + 0.22 * (parameters.friction - 0.16),
    contactDrag: 11 - 4.3 * pressure + 0.25 * (parameters.contactDrag - 11),
    contactRadius: PLATE_RADIUS * 0.94,
    rimStart: PLATE_RADIUS * 0.62,
    rimStiffness: 76 - 35 * pressure,
    rimDrag: 1.60 - 0.88 * pressure,
  });
}

export function createPuddingGame(options = {}) {
  const { material = 'caramel' } = options;
  return createServeGame({
    ...options, material, physics: createPuddingTray(material, options), allowMixedAxes: true,
  });
}

export function createPuddingPointer(surface) {
  // Keep a flick achievable with one finger on the full-height playfield.
  return createPointerInput(surface, { maxWidth: 460, maxHeight: 320, captureStrokes: true });
}

export function createPuddingMotion(host = globalThis) {
  return createMotionInput(host, { independentAxes: true, disconnectTimeoutMs: 1100, captureSwingTiming: true });
}
