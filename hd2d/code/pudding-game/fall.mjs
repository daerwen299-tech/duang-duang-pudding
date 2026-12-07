const GRAVITY = 9.81;
const TABLE_CLEARANCE = 0.07;
const TABLE_DRAG = 7;
const TAU = 2 * Math.PI;

export function createPuddingFall(state, { reducedMotion = false } = {}) {
  const duration = reducedMotion ? 0.46 : 0.76;
  const { baseX, baseZ, tiltX, tiltZ } = state;
  const released = state.fallen === true;
  const gap = Math.max(0, state.gap);
  const up = Math.sqrt(1 - tiltX ** 2 - tiltZ ** 2);
  const cross = -tiltX * tiltZ / (1 + up);
  const tangentX = state.baseVX ?? 0;
  const tangentZ = state.baseVZ ?? 0;
  const normalSpeed = state.footVY ?? 0;
  // Tangential and normal velocities are relative to the plate. Freeze the
  // plate pose for the finish, carrying the dessert's world momentum away.
  const vx = tangentX * (1 - tiltX ** 2 / (1 + up)) + tangentZ * cross + tiltX * normalSpeed + state.plateVX;
  const vz = tangentX * cross + tangentZ * (1 - tiltZ ** 2 / (1 + up)) + tiltZ * normalSpeed;
  const vy = up * normalSpeed - tiltX * tangentX - tiltZ * tangentZ + state.plateVY;
  const clearance = Math.max(0.022, TABLE_CLEARANCE + state.plateY + up * gap - tiltX * baseX - tiltZ * baseZ);
  const impact = (vy + Math.sqrt(vy ** 2 + 2 * GRAVITY * clearance)) / GRAVITY;
  const sideways = Math.sign(vx || baseX || vz || state.bendX || 1);
  const inertia = Math.hypot(vx, vz);
  const spin = Math.min(5, 2.2 + inertia * 5);
  const skidRotation = Math.min(1.2, 0.54 + inertia * 1.1);
  const turnScale = reducedMotion ? 0.52 : 1;
  const rim = { ...state, gap, sauceX: baseX, sauceZ: baseZ, detached: released };

  function pose(elapsed) {
    const time = Math.min(duration, Math.max(0, elapsed));
    const flight = released ? Math.min(time, impact) : 0;
    const sinceImpact = released ? Math.max(0, time - impact) : time;
    const slide = -Math.expm1(-TABLE_DRAG * sinceImpact);
    // Table contact ends the trajectory vertically. Friction dissipates the
    // remaining horizontal momentum while the dessert rolls onto its side.
    const travel = released ? flight + 0.64 * slide / TABLE_DRAG : 0;
    const drop = flight * (vy - GRAVITY * flight / 2);
    const turn = sideways * turnScale * (released ? spin * flight + skidRotation * slide : 0.34 * slide);
    const squash = -0.29 * Math.min(1, sinceImpact / 0.014) * Math.exp(-15 * sinceImpact)
      * Math.cos(TAU * 6 * Math.max(0, sinceImpact - 0.014));
    const bendDecay = Math.exp(-6 * time);
    return {
      ...rim,
      time: state.time + time,
      bendX: state.bendX * bendDecay,
      bendZ: state.bendZ * bendDecay,
      bendLowerX: (state.bendLowerX ?? state.bendX * 0.27) * bendDecay,
      bendLowerZ: (state.bendLowerZ ?? state.bendZ * 0.27) * bendDecay,
      fall: { age: time, released, x: vx * travel, z: vz * travel, drop, clearance, turn, squash },
    };
  }

  return { duration, pose };
}
