const GRAVITY = 9.81;
const TOP_MASS = 0.065;
const BASE_MASS = 0.085;
const TOTAL_MASS = TOP_MASS + BASE_MASS;
const REST_LENGTH = 0.064;
const EPSILON = 1e-8;
const MAX_TILT_COMPONENT = 0.5; // sin(30 degrees)

export const STEP_SECONDS = 1 / 240;
export const PLATE_RADIUS = 0.12;
export const PLATE_TRAVEL = Object.freeze({ x: 0.075, y: 0.052 });
export const DEFAULT_PARAMETERS = Object.freeze({
  plateSpeedX: 0.52,
  plateSpeedY: 0.51,
  bendHz: 2.8,
  bendDamping: 0.24,
  stiffness: 150,
  verticalDamping: 0.24,
  friction: 0.14,
});

export const PARAMETER_FIELDS = Object.freeze([
  { key: 'plateSpeedX', label: '左右最高速度', min: 0.24, max: 0.65, step: 0.01, unit: 'm/s' },
  { key: 'plateSpeedY', label: '升降最高速度', min: 0.18, max: 0.54, step: 0.01, unit: 'm/s' },
  { key: 'bendHz', label: '侧弯频率', min: 1.6, max: 4.5, step: 0.1, unit: 'Hz' },
  { key: 'bendDamping', label: '侧弯阻尼比', min: 0.12, max: 0.6, step: 0.01, unit: '' },
  { key: 'stiffness', label: '垂直刚度', min: 85, max: 250, step: 5, unit: 'N/m' },
  { key: 'verticalDamping', label: '垂直阻尼比', min: 0.12, max: 0.5, step: 0.01, unit: '' },
  { key: 'friction', label: '动摩擦系数', min: 0.06, max: 0.75, step: 0.01, unit: '' },
]);

const limit = (number, minimum, maximum) => Math.max(minimum, Math.min(maximum, number));
const command = value => Number.isFinite(value) ? limit(value, -1, 1) : 0;

// Reserve enough distance to brake within the virtual plate travel. Velocity
// is bounded before position integration, without resetting position at a limit.
function nextAxisVelocity(position, velocity, drive, speed, acceleration, travel, response) {
  const braking = distance => {
    const stepSpeed = acceleration * STEP_SECONDS;
    return Math.sqrt(stepSpeed ** 2 + 2 * acceleration * Math.max(0, distance)) - stepSpeed;
  };
  const target = drive * speed;
  const speedChange = (target - velocity) * (1 - Math.exp(-STEP_SECONDS / response));
  return limit(
    velocity + limit(speedChange, -acceleration * STEP_SECONDS, acceleration * STEP_SECONDS),
    -braking(travel + position),
    braking(travel - position),
  );
}

export function createPhysics(parameters = DEFAULT_PARAMETERS) {
  const state = {};
  const mass = parameters.mass ?? TOTAL_MASS;
  const massScale = mass / TOTAL_MASS;
  const topMass = TOP_MASS * massScale;
  const baseMass = BASE_MASS * massScale;
  const reducedMass = topMass * baseMass / mass;
  const contactDrag = parameters.contactDrag ?? 11;
  const plateAccelerationY = parameters.plateAccelerationY ?? 20;
  const lowerBendShare = parameters.lowerBendShare;
  const { contactRadius } = parameters;
  const rimStart = parameters.rimStart ?? 0.038;
  const rimStiffness = parameters.rimStiffness ?? 1650;
  const rimDrag = parameters.rimDrag ?? 16;
  let ticks, footVY, headY, headVY, baseVX, baseVZ, bendVX, bendVZ, lowerVX, lowerVZ, compressed;
  const standingHeight = (cosine = 1) => REST_LENGTH - topMass * GRAVITY * cosine / parameters.stiffness;
  const normalComponent = () => Math.sqrt(1 - state.tiltX ** 2 - state.tiltZ ** 2);

  function reset() {
    ticks = 0;
    footVY = headVY = baseVX = baseVZ = bendVX = bendVZ = lowerVX = lowerVZ = 0;
    headY = standingHeight();
    compressed = false;
    Object.assign(state, {
      time: 0, plateX: 0, plateY: 0, plateVX: 0, plateVY: 0, plateAX: 0, plateAY: 0,
      tiltX: 0, tiltZ: 0, baseX: 0, baseZ: 0, bendX: 0, bendZ: 0,
      bodyHeight: headY, gap: 0, contact: true, normalForce: mass * GRAVITY, events: [],
    });
    if (lowerBendShare !== undefined) Object.assign(state, { restingHeight: headY, bendLowerX: 0, bendLowerZ: 0 });
    if (contactRadius) Object.assign(state, { contactRadius, fallen: false, fallKind: null, footVY: 0, baseVX: 0, baseVZ: 0 });
  }

  function step(input) {
    const dt = STEP_SECONDS;
    const stepStart = state.time;
    state.time = ++ticks * dt;
    state.events = [];
    const emit = (type, time, value) => state.events.push({ type, time, value });

    const plateVX = nextAxisVelocity(state.plateX, state.plateVX, command(input.x),
      parameters.plateSpeedX, 14, PLATE_TRAVEL.x, 0.035);
    const plateVY = nextAxisVelocity(state.plateY, state.plateVY, command(input.y),
      parameters.plateSpeedY, plateAccelerationY, PLATE_TRAVEL.y, 0.022);
    state.plateAX = (plateVX - state.plateVX) / dt;
    state.plateAY = (plateVY - state.plateVY) / dt;
    state.plateX += plateVX * dt;
    state.plateY += plateVY * dt;
    state.plateVX = plateVX;
    state.plateVY = plateVY;

    const previousStandingHeight = standingHeight(normalComponent());
    const tiltX = command(input.tiltX);
    const tiltZ = command(input.tiltZ);
    const tiltScale = MAX_TILT_COMPONENT / Math.max(MAX_TILT_COMPONENT, Math.hypot(tiltX, tiltZ));
    state.tiltX = tiltX * tiltScale;
    state.tiltZ = tiltZ * tiltScale;
    const cosine = normalComponent();

    // Both masses are measured along the moving plate's normal. The spring
    // pushes on the foot and head in opposite directions; no spring anchors
    // the pudding to the plate.
    const previousLength = state.bodyHeight;
    const previousGap = state.gap;
    const effectiveGravity = GRAVITY + state.plateAY;
    // Project world translation into the same no-yaw plate frame as rendering.
    const lateralProjection = state.plateAX * state.tiltX / (1 + cosine);
    const normalGravity = effectiveGravity * cosine + state.plateAX * state.tiltX;
    const tangentX = effectiveGravity * state.tiltX - state.plateAX + lateralProjection * state.tiltX;
    const tangentZ = effectiveGravity * state.tiltZ + lateralProjection * state.tiltZ;
    const damping = 2 * parameters.verticalDamping * Math.sqrt(parameters.stiffness * reducedMass);
    const springForce = parameters.stiffness * (REST_LENGTH - previousLength)
      - damping * (headVY - footVY);
    headVY += (springForce / topMass - normalGravity) * dt;
    headY += headVY * dt;
    footVY += (-springForce / baseMass - normalGravity) * dt;

    // Solve the unilateral contact by impulse only when free motion crosses
    // the plate. Inelastic normal contact removes relative foot velocity.
    // The head keeps its momentum and can compress and rebound after impact.
    const predictedGap = previousGap + footVY * dt;
    // A descending foot outside the rim misses the ceramic entirely.
    // Losing support is permanent until the next tray reset.
    if (contactRadius && predictedGap <= EPSILON && previousGap > EPSILON && !state.fallen) {
      const impactTime = limit(previousGap / -footVY, 0, dt);
      if (Math.hypot(state.baseX + (baseVX + tangentX * dt) * impactTime,
        state.baseZ + (baseVZ + tangentZ * dt) * impactTime) >= contactRadius) {
        state.fallen = true;
        state.fallKind = 'toss';
      }
    }
    let supportImpulse = 0;
    if (predictedGap <= EPSILON && !state.fallen) {
      if (previousGap > EPSILON) {
        const impactTime = limit(previousGap / -footVY, 0, dt);
        emit('landing', stepStart + impactTime, -footVY);
      }
      supportImpulse = Math.max(0, -footVY) * baseMass;
      footVY = 0;
      state.gap = 0;
      state.contact = true;
    } else {
      state.gap = predictedGap;
      state.contact = false;
      if (previousGap <= EPSILON && !state.fallen) emit('takeoff', stepStart, footVY);
    }
    state.normalForce = supportImpulse / dt;
    state.bodyHeight = headY - state.gap;
    const previousDeflection = previousLength - previousStandingHeight;
    const deflection = state.bodyHeight - standingHeight(cosine);
    if (deflection < -0.0008) compressed = true;
    if (compressed && previousDeflection < 0 && deflection >= 0 && headVY > footVY) {
      const fraction = -previousDeflection / (deflection - previousDeflection);
      emit('vertical_rebound', stepStart + fraction * dt, headVY - footVY);
      compressed = false;
    }

    // The outer well slopes in the radial direction. On the flat center,
    // static friction holds a shallow tilt and there is no centering force.
    const distanceFromCenter = Math.hypot(state.baseX, state.baseZ);
    const load = supportImpulse / (mass * GRAVITY * dt);
    let rimX = 0;
    let rimZ = 0;
    if (load > 0 && distanceFromCenter > rimStart) {
      const outwardX = state.baseX / distanceFromCenter;
      const outwardZ = state.baseZ / distanceFromCenter;
      const outwardSpeed = Math.max(0, baseVX * outwardX + baseVZ * outwardZ);
      const resistance = (rimStiffness * (distanceFromCenter - rimStart) + rimDrag * outwardSpeed) * Math.min(1, load);
      rimX = -resistance * outwardX;
      rimZ = -resistance * outwardZ;
    }

    // One friction impulse budget for the whole tangential velocity. Kinetic
    // drag follows the support load and both parts of friction vanish in flight.
    const freeBaseVX = baseVX + (tangentX + rimX) * dt;
    const freeBaseVZ = baseVZ + (tangentZ + rimZ) * dt;
    const freeSpeed = Math.hypot(freeBaseVX, freeBaseVZ);
    const frictionVelocity = parameters.friction * supportImpulse / mass;
    const staticBudget = parameters.staticFriction === undefined
      ? 1.2 * frictionVelocity : parameters.staticFriction * supportImpulse / mass;
    const staticGrip = Math.hypot(baseVX, baseVZ) < EPSILON && freeSpeed <= staticBudget;
    const remaining = staticGrip || freeSpeed < EPSILON ? 0
      : Math.max(0, 1 - frictionVelocity / freeSpeed) * Math.exp(-contactDrag * load * dt);
    const nextBaseVX = freeBaseVX * remaining;
    const nextBaseVZ = freeBaseVZ * remaining;
    const relativeToBaseAX = tangentX - (nextBaseVX - baseVX) / dt;
    const relativeToBaseAZ = tangentZ - (nextBaseVZ - baseVZ) / dt;
    baseVX = nextBaseVX;
    baseVZ = nextBaseVZ;
    state.baseX += baseVX * dt;
    state.baseZ += baseVZ * dt;
    if (contactRadius) {
      // A sliding foot loses support at the rim with its current momentum.
      if (state.contact && Math.hypot(state.baseX, state.baseZ) >= contactRadius) {
        state.fallen = true;
        state.fallKind = 'slide';
        state.contact = false;
        state.normalForce = 0;
      }
      Object.assign(state, { footVY, baseVX, baseVZ });
    }

    const frequency = 2 * Math.PI * parameters.bendHz;
    const bendDrag = 2 * parameters.bendDamping * frequency;
    const previousBendVX = bendVX;
    bendVX += (-(frequency ** 2) * state.bendX - bendDrag * bendVX + 0.8 * relativeToBaseAX) * dt;
    bendVZ += (-(frequency ** 2) * state.bendZ - bendDrag * bendVZ + 0.8 * relativeToBaseAZ) * dt;
    if (previousBendVX * bendVX <= 0 && state.bendX * previousBendVX > 0
      && Math.abs(state.bendX) > 0.0015) {
      const fraction = previousBendVX / (previousBendVX - bendVX);
      emit('sway_peak', stepStart + fraction * dt, state.bendX);
    }
    state.bendX += bendVX * dt;
    state.bendZ += bendVZ * dt;
    if (lowerBendShare !== undefined) {
      // A damped lower section follows the apex through the body while the contact foot stays planted.
      const lowerFrequency = frequency * 1.65;
      const lowerStiffness = lowerFrequency ** 2;
      const lowerDrag = 1.6 * lowerFrequency;
      lowerVX += (lowerStiffness * (lowerBendShare * state.bendX - state.bendLowerX) - lowerDrag * lowerVX) * dt;
      lowerVZ += (lowerStiffness * (lowerBendShare * state.bendZ - state.bendLowerZ) - lowerDrag * lowerVZ) * dt;
      state.bendLowerX += lowerVX * dt;
      state.bendLowerZ += lowerVZ * dt;
    }
    state.events.sort((first, second) => first.time - second.time);
    return state;
  }

  reset();
  return { state, step, reset };
}
