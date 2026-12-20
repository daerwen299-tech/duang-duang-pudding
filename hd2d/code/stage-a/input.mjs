const NEUTRAL = Object.freeze({ x: 0, y: 0 });
const GRAVITY = 9.80665;
const SAMPLE_TIMEOUT_MS = 280;
const CALIBRATION_MS = 1000;
const MOTION_DECAY_SECONDS = 0.22;
const ROLL_CENTER_SECONDS = 0.30;
const MAX_TILT_SLOPE = 0.5; // sin(30 degrees)
const SWING_HISTORY_MS = 240;
export const STROKE_RESET_MS = 140;
const STROKE_IDLE_MS = 60;
const MIN_EXCURSION = .012;
const clampCommand = value => Math.max(-1, Math.min(1, value));

export function createPointerInput(surface, { maxWidth = Infinity, maxHeight = Infinity, captureStrokes = false } = {}) {
  let gesture = null;
  let strokes = [];
  let lastConsumed = -Infinity;
  const noStrokes = Object.freeze([]);

  function reset() {
    strokes = [];
    lastConsumed = -Infinity;
    releaseCapture();
  }

  function releaseCapture() {
    const pointerId = gesture?.id;
    gesture = null;
    if (pointerId !== undefined && surface.hasPointerCapture(pointerId)) {
      surface.releasePointerCapture(pointerId);
    }
  }

  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0 || (!captureStrokes && (gesture || !event.isPrimary))) return;
    if (gesture) releaseCapture();
    const { width, height } = surface.getBoundingClientRect();
    if (!width || !height) return;
    gesture = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      previousX: event.clientX,
      previousY: event.clientY,
      lastMs: event.timeStamp,
      width: Math.min(width, maxWidth),
      height: Math.min(height, maxHeight),
      started: false,
      stroke: null,
      speedX: 0,
      speedY: 0
    };
    surface.setPointerCapture(event.pointerId);
  });

  // Measure the raw excursion independently of the smoothed tray velocity.
  // Keep its onset while accumulating enough distance to reject finger jitter.
  function observeStroke(g, event) {
    const dx = (event.clientX - g.previousX) / g.width;
    const dy = (g.previousY - event.clientY) / g.height;
    if (!dx && !dy) return;
    const gap = event.timeStamp - g.lastMs;
    const prev = g.stroke;
    const turn = prev && (prev.x * dx + prev.y * dy <= 0);
    if (!prev || gap >= STROKE_IDLE_MS || turn) {
      const timeMs = gap >= STROKE_IDLE_MS ? event.timeStamp : g.lastMs;
      g.stroke = { x: 0, y: 0, timeMs, sent: false };
    }
    const stroke = g.stroke;
    stroke.x += dx;
    stroke.y += dy;
    if (stroke.sent || Math.max(Math.abs(stroke.x), Math.abs(stroke.y)) < MIN_EXCURSION) return;
    const horizontal = Math.abs(stroke.x) > Math.abs(stroke.y);
    if (!horizontal && stroke.y <= 0) return;
    const strength = Math.max(Math.abs(stroke.x), Math.abs(stroke.y)) / (1.6 * Math.max(.004, (event.timeStamp - stroke.timeMs) / 1000));
    if (strength < .14) {
      g.stroke = null;
      return;
    }
    stroke.sent = true;
    const previousTime = strokes[strokes.length - 1]?.timeMs ?? lastConsumed;
    if (stroke.timeMs - previousTime < STROKE_RESET_MS) return;
    strokes.push({ pointerId: g.id, kind: horizontal ? 'sway' : 'toss', direction: horizontal ? Math.sign(stroke.x) : 1,
      timeMs: stroke.timeMs, strength: Math.min(1, strength) });
  }

  function move(event) {
    if (gesture?.id !== event.pointerId) return;
    if (captureStrokes) observeStroke(gesture, event);
    const dt = Math.max(0.004, (event.timeStamp - gesture.lastMs) / 1000);
    const x = (event.clientX - gesture.startX) / gesture.width;
    const y = (gesture.startY - event.clientY) / gesture.height;
    if (Math.max(Math.abs(x), Math.abs(y)) >= MIN_EXCURSION) gesture.started = true;
    if (gesture.started) {
      const dx = (event.clientX - gesture.previousX) / gesture.width;
      const dy = (gesture.previousY - event.clientY) / gesture.height;
      const scale = Math.max(dt * 1.6, Math.hypot(dx, dy));
      const decay = Math.exp(-Math.max(0, dt - 0.025) / 0.07);
      const blend = -Math.expm1(-dt / 0.018);
      gesture.speedX = gesture.speedX * decay * (1 - blend) + dx / scale * blend;
      gesture.speedY = gesture.speedY * decay * (1 - blend) + dy / scale * blend;
    }
    gesture.previousX = event.clientX;
    gesture.previousY = event.clientY;
    gesture.lastMs = event.timeStamp;
  }
  surface.addEventListener('pointermove', move);

  function release(event) {
    if (gesture?.id !== event.pointerId) return;
    if (captureStrokes && event.type === 'pointerup' && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) move(event);
    if (captureStrokes && event.type === 'pointercancel') {
      strokes = strokes.filter(stroke => stroke.pointerId !== event.pointerId);
    }
    releaseCapture();
  }
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('lostpointercapture', release);

  return {
    reset,
    read(nowMs, anchorMs = 0) {
      const decay = gesture?.started ? Math.exp(-Math.max(0, nowMs - gesture.lastMs) / 70) : 0;
      const drive = decay ? { x: gesture.speedX * decay, y: gesture.speedY * decay } : NEUTRAL;
      if (!captureStrokes) return drive;
      // A short flick may start and end between paints. Give the tray one
      // impulse in that case, without extending a held finger's velocity.
      const recent = strokes[strokes.length - 1];
      const impulse = !gesture && recent && nowMs - recent.timeMs < STROKE_RESET_MS
        ? { x: recent.kind === 'sway' ? recent.direction * recent.strength : 0,
            y: recent.kind === 'toss' ? recent.strength : 0 } : drive;
      // A late but valid onset may still be crossing the movement threshold.
      // Postpone its miss only; the chart window is checked against the onset.
      const start = gesture?.stroke?.sent ? gesture.lastMs : gesture?.stroke?.timeMs ?? gesture?.lastMs;
      const strokeFloor = start == null ? Infinity : (Math.max(start, nowMs - STROKE_IDLE_MS) - anchorMs) / 1000;
      // Drain on the first fixed step, even if this frame has no step or several.
      return { ...impulse, strokeFloor, takeStrokes() {
        if (!strokes.length) return noStrokes;
        lastConsumed = strokes[strokes.length - 1].timeMs;
        const result = strokes;
        strokes = [];
        for (const stroke of result) stroke.time = (stroke.timeMs - anchorMs) / 1000;
        return result;
      } };
    }
  };
}

function accelerationAxes(value) {
  return [value?.x, value?.y, value?.z].map(axis => Number.isFinite(axis) ? axis : null);
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (v, factor) => v.map(value => value * factor);
const subtract = (a, b) => a.map((value, index) => value - b[index]);

function unit(v) {
  const length = Math.hypot(...v);
  return length > 1e-5 ? scale(v, 1 / length) : null;
}

// World up in the device frame, from the Z-X'-Y'' DeviceOrientation rotation.
function upFromOrientation(event) {
  if (![event.beta, event.gamma].every(Number.isFinite)) return null;
  const beta = event.beta * Math.PI / 180;
  const gamma = event.gamma * Math.PI / 180;
  return [-Math.cos(beta) * Math.sin(gamma), Math.sin(beta), Math.cos(beta) * Math.cos(gamma)];
}

function tiltSample(orientationUp, total, linear, gravitySign) {
  if (orientationUp) return { up: orientationUp, timeConstant: 0.08 };
  if (!total || !gravitySign) return null;
  const hasLinear = linear.every(Number.isFinite);
  const gravity = total.map((axis, index) => axis - (linear[index] ?? 0));
  const length = Math.hypot(...gravity);
  // Without a separate linear channel, trust the total only near 1 g and
  // smooth it more slowly. A sustained acceleration can still look like gravity.
  if (Math.abs(length - GRAVITY) > (hasLinear ? 1.5 : 0.65)) return null;
  return { up: scale(gravity, gravitySign / length), timeConstant: hasLinear ? 0.13 : 0.42 };
}

function slopeFromUp(up, neutral) {
  // Rotate the calibrated up vector onto device +Z, then project gravity
  // along screen right (+X) and screen bottom (-Y).
  const offset = up[2] + (up[0] * neutral[0] + up[1] * neutral[1]) / (1 + neutral[2]);
  const x = neutral[0] * offset - up[0];
  const z = up[1] - neutral[1] * offset;
  const limit = Math.max(1, Math.hypot(x, z) / MAX_TILT_SLOPE);
  return { x: x / limit, z: z / limit };
}

async function requestPermission(eventType) {
  return typeof eventType?.requestPermission === 'function'
    ? eventType.requestPermission()
    : Promise.resolve('granted');
}

function eventTime(event, now, origin) {
  const stamp = event.timeStamp > 1e12 ? event.timeStamp - origin : event.timeStamp;
  if (!Number.isFinite(stamp) || stamp <= 0 || stamp > now) return now;
  return stamp;
}

function createSwingSamples() {
  // These cutoffs identify the timing sample only. The game still qualifies
  // the filtered drive and requires a real rebound at its original threshold.
  const enter = .21;
  const release = .10;
  let last;
  let active;
  const recent = new Map();

  function sample(value, time) {
    if (last && time <= last.time) return;
    const previous = last;
    last = { value, time };
    const direction = Math.sign(value);
    const strength = Math.abs(value);
    if (active && (active.direction !== direction || strength < release || time - previous.time > 80)) active = null;
    if (!active && strength >= enter) {
      const old = (previous?.value ?? 0) * direction;
      const timeMs = previous && time - previous.time <= 80 && old < enter
        ? previous.time + (time - previous.time) * (enter - old) / (strength - old) : time;
      active = { direction, timeMs, peak: last, beforePeak: previous, peakTimeMs: time };
      recent.set(direction, active);
    }
    if (!active) return;
    if (strength > Math.abs(active.peak.value)) {
      active.peak = last;
      active.beforePeak = previous;
      active.peakTimeMs = time;
    } else if (active.peak === previous && active.beforePeak && strength < Math.abs(previous.value)) {
      const before = active.beforePeak;
      const rising = (previous.value - before.value) * direction / (previous.time - before.time);
      const falling = (value - previous.value) * direction / (time - previous.time);
      // Fit the peak between samples, retaining the measured time when the
      // samples do not bracket a maximum (for example a held tilt).
      if (rising > 0 && falling < 0 && time - before.time <= 80) {
        const curvature = (falling - rising) / (time - before.time);
        const offset = ((previous.time - before.time) - rising / curvature) / 2;
        active.peakTimeMs = Math.max(active.timeMs, Math.min(time, Math.max(before.time, before.time + offset)));
      }
    }
  }

  function read(direction, now) {
    const action = recent.get(direction);
    if (!action || now - action.timeMs > SWING_HISTORY_MS) return undefined;
    return { direction, timeMs: action.timeMs, peakTimeMs: () => action.peakTimeMs };
  }

  function floor(now) {
    const starts = Array.from(recent.values(), action => action.timeMs).filter(time => now - time <= SWING_HISTORY_MS);
    return Math.min(last?.time ?? now, ...starts);
  }

  return { sample, read, floor, reset() { last = active = null; recent.clear(); } };
}

export function createMotionInput(host = globalThis, {
  independentAxes = false, disconnectTimeoutMs = SAMPLE_TIMEOUT_MS, captureSwingTiming = false,
} = {}) {
  const swaySamples = captureSwingTiming ? createSwingSamples() : null;
  const tossSamples = captureSwingTiming ? createSwingSamples() : null;
  let enabled = false;
  let pending = null;
  let unavailable = '';
  let orientation = null;
  let orientationMs = -Infinity;
  let orientationTime = -Infinity;
  let gravityEstimate = null;
  let gravitySign = 0;
  let calibrationRequestMs = null;
  let calibrationSamples = [];
  let calibrationStartMs = null;
  let baseline = null;
  let lastSampleMs = null;
  let disconnected = false;
  let noReference = false;
  let velocity = NEUTRAL;
  let rollCenter = null;
  let rollCommand = 0;
  let tiltNeutral = null;
  let tiltX = 0;
  let tiltZ = 0;
  let lastTiltMs = -Infinity;

  function reset() {
    orientation = null;
    orientationMs = -Infinity;
    orientationTime = -Infinity;
    swaySamples?.reset();
    tossSamples?.reset();
    gravityEstimate = null;
    gravitySign = 0;
    calibrationRequestMs = null;
    calibrationSamples = [];
    calibrationStartMs = null;
    baseline = null;
    lastSampleMs = null;
    disconnected = false;
    noReference = false;
    velocity = NEUTRAL;
    rollCenter = null;
    rollCommand = 0;
    tiltNeutral = null;
    tiltX = 0;
    tiltZ = 0;
    lastTiltMs = -Infinity;
  }

  function calibrate(nowMs) {
    reset();
    calibrationRequestMs = nowMs;
  }

  function onOrientation(event) {
    if (calibrationRequestMs === null || disconnected) return;
    const up = upFromOrientation(event);
    if (up) {
      orientation = up;
      orientationMs = host.performance.now();
      orientationTime = eventTime(event, orientationMs, host.performance.timeOrigin);
    }
  }

  function checkTimeout(nowMs) {
    if (baseline && lastSampleMs !== null && nowMs - lastSampleMs > disconnectTimeoutMs) {
      velocity = NEUTRAL;
      rollCommand = 0;
      disconnected = true;
    }
    return disconnected;
  }

  function onMotion(event) {
    if (calibrationRequestMs === null) return;
    const nowMs = host.performance.now();
    if (checkTimeout(nowMs)) return;
    const linear = accelerationAxes(event.acceleration);
    const gravityAxes = accelerationAxes(event.accelerationIncludingGravity);
    const total = gravityAxes.every(Number.isFinite) ? gravityAxes : null;
    if (!total && linear.every(axis => axis === null)) return;
    const gap = lastSampleMs === null ? 0 : nowMs - lastSampleMs;
    const recovering = baseline && gap > SAMPLE_TIMEOUT_MS;
    const interval = lastSampleMs === null || recovering ? (event.interval || 16) : gap;
    const dt = Math.min(0.08, Math.max(0.004, interval / 1000));

    const orientationUp = nowMs - orientationMs <= SAMPLE_TIMEOUT_MS ? orientation : null;
    if (total) {
      const align = dot(total, orientationUp ?? [0, 0, 1]);
      if (!gravitySign && Math.abs(align) > 4) gravitySign = Math.sign(align);
      const blend = -Math.expm1(-dt / 0.50);
      gravityEstimate = gravityEstimate
        ? gravityEstimate.map((value, index) => value + (total[index] - value) * blend)
        : total;
    }
    const estimatedUp = gravityEstimate && gravitySign ? unit(scale(gravityEstimate, gravitySign)) : null;
    const orientationMatchesGravity = orientationUp && (!estimatedUp || dot(orientationUp, estimatedUp) > 0.85);
    const up = orientationMatchesGravity ? orientationUp : estimatedUp;
    const right = up && unit(subtract([1, 0, 0], scale(up, up[0])));
    noReference = !right;
    if (noReference) return;

    const gravity = orientationMatchesGravity ? scale(up, (gravitySign || 1) * GRAVITY) : gravityEstimate;
    const withoutGravity = total && gravity && gravitySign ? subtract(total, gravity) : null;
    const sample = linear.map((axis, index) => axis ?? withoutGravity?.[index]);
    if (!sample.every(Number.isFinite)) return;
    const acceleration = scale(sample, gravitySign || 1);
    const x = dot(acceleration, right);
    const y = dot(acceleration, up);
    const roll = orientationMatchesGravity ? -orientationUp[0] : null;
    const pose = tiltSample(orientationMatchesGravity ? orientationUp : null, total, linear, gravitySign);
    if (!baseline) {
      if (calibrationStartMs === null || (lastSampleMs !== null && nowMs - lastSampleMs > SAMPLE_TIMEOUT_MS)) {
        calibrationStartMs = nowMs;
        calibrationSamples = [];
      }
      calibrationSamples.push({ x, y, roll, tiltUp: pose?.up });
      lastSampleMs = nowMs;
      if (nowMs - calibrationStartMs < CALIBRATION_MS || calibrationSamples.length < 10) return;
      const mean = axis => calibrationSamples.reduce((sum, sample) => sum + sample[axis], 0) / calibrationSamples.length;
      const spread = (axis, center) => Math.sqrt(
        calibrationSamples.reduce((sum, sample) => sum + (sample[axis] - center) ** 2, 0) / calibrationSamples.length
      );
      const meanX = mean('x');
      const meanY = mean('y');
      const spreadX = spread('x', meanX);
      const spreadY = spread('y', meanY);
      const rolls = calibrationSamples.map(sample => sample.roll).filter(Number.isFinite);
      const meanUp = calibrationSamples.reduce((sum, sample) => {
        if (sample.tiltUp) {
          for (let axis = 0; axis < 3; axis++) sum[axis] += sample.tiltUp[axis];
        }
        return sum;
      }, [0, 0, 0]);
      calibrationSamples = [];
      if (Math.max(spreadX, spreadY) > 0.35) {
        calibrationStartMs = null;
        return;
      }
      baseline = {
        x: meanX, y: meanY,
        noiseX: Math.min(0.28, Math.max(0.10, spreadX * 3)),
        noiseY: Math.min(0.28, Math.max(0.10, spreadY * 3))
      };
      if (rolls.length) rollCenter = rolls.reduce((sum, sample) => sum + sample, 0) / rolls.length;
      const neutralUp = unit(meanUp);
      if (neutralUp?.[2] > 0.25) tiltNeutral = neutralUp;
      return;
    }

    if (recovering) {
      // Preserve the flat reference while dropping momentum from stale samples.
      velocity = NEUTRAL;
      rollCenter = roll;
      rollCommand = 0;
      swaySamples?.reset();
      tossSamples?.reset();
    }

    if (pose && tiltNeutral) {
      if (nowMs - lastTiltMs > SAMPLE_TIMEOUT_MS) tiltX = tiltZ = 0;
      const slope = slopeFromUp(pose.up, tiltNeutral);
      const blend = -Math.expm1(-dt / pose.timeConstant);
      tiltX += (slope.x - tiltX) * blend;
      tiltZ += (slope.z - tiltZ) * blend;
      lastTiltMs = nowMs;
    }

    // Only measured attitude can add a brief sideways push. The slow center
    // follows a held pose, and the gravity estimate alone cannot emulate roll.
    let rawRoll = 0;
    if (roll !== null && rollCenter !== null) {
      const change = roll - rollCenter;
      rollCenter += change * -Math.expm1(-dt / ROLL_CENTER_SECONDS);
      rawRoll = Math.sign(change) * 3.2 * Math.max(0, Math.abs(change) - 0.012);
      rollCommand = Math.sign(rawRoll) * Math.min(.42, Math.abs(rawRoll));
    } else {
      if (roll !== null) rollCenter = roll;
      rollCommand = 0;
    }

    const netSignal = (delta, noise) => Math.sign(delta) * Math.min(8, Math.max(0, Math.abs(delta) - noise));
    const decay = Math.exp(-dt / MOTION_DECAY_SECONDS);
    const update = (previous, delta, noise) => {
      const signal = netSignal(delta, noise);
      const gain = 5.5 * MOTION_DECAY_SECONDS * (1 - decay);
      return clampCommand(previous * decay + signal * gain);
    };
    velocity = {
      x: update(velocity.x, x - baseline.x, baseline.noiseX),
      y: update(velocity.y, y - baseline.y, baseline.noiseY)
    };
    if (swaySamples) {
      const sampleTime = eventTime(event, nowMs, host.performance.timeOrigin);
      const horizontal = netSignal(x - baseline.x, baseline.noiseX) * 5.5 * MOTION_DECAY_SECONDS;
      // In a wrist roll, the unsmoothed attitude is the meaningful motion.
      // In a translation, use the raw calibrated acceleration instead.
      const isRoll = orientationMatchesGravity && Math.abs(rawRoll) > Math.abs(horizontal);
      swaySamples.sample(isRoll ? rawRoll : horizontal, isRoll ? orientationTime : sampleTime);
      tossSamples.sample(netSignal(y - baseline.y, baseline.noiseY) * 5.5 * MOTION_DECAY_SECONDS, sampleTime);
    }
    lastSampleMs = nowMs;
  }

  function enable() {
    if (enabled) return Promise.resolve(true);
    if (pending) return pending;
    if (!host.isSecureContext || host.location?.protocol === 'file:') {
      unavailable = '体感需要 HTTPS 网页链接，请在 Safari 或 Chrome 地址栏中打开。';
      return Promise.resolve(false);
    }
    if (!host.DeviceMotionEvent) {
      unavailable = '这个浏览器未提供运动事件，可以切到触屏。';
      return Promise.resolve(false);
    }
    unavailable = '';
    pending = (async () => {
      // Start both requests before awaiting so they share the trusted click.
      const motion = requestPermission(host.DeviceMotionEvent);
      const direction = requestPermission(host.DeviceOrientationEvent).catch(() => 'denied');
      const [motionPermission] = await Promise.all([motion, direction]);
      if (motionPermission !== 'granted') {
        unavailable = '运动权限未获允许，可以切到触屏。';
        return false;
      }
      host.addEventListener('deviceorientation', onOrientation);
      host.addEventListener('devicemotion', onMotion);
      enabled = true;
      return true;
    })().catch(() => {
      unavailable = '未能申请运动权限，可以切到触屏。';
      return false;
    }).finally(() => { pending = null; });
    return pending;
  }

  function read(nowMs) {
    if (!baseline || noReference || checkTimeout(nowMs)) return NEUTRAL;
    const age = Math.max(0, nowMs - lastSampleMs);
    if (age > SAMPLE_TIMEOUT_MS) return NEUTRAL;
    const decay = Math.exp(-age / 1000 / MOTION_DECAY_SECONDS);
    const x = velocity.x + rollCommand;
    const limit = independentAxes ? 1 : Math.max(1, Math.hypot(x, velocity.y));
    const drive = { x: clampCommand(x * decay / limit), y: velocity.y * decay / limit };
    if (swaySamples) {
      drive.swing = { sway: swaySamples.read(Math.sign(drive.x), nowMs), toss: tossSamples.read(1, nowMs) };
      drive.swingFloorMs = Math.min(swaySamples.floor(nowMs), tossSamples.floor(nowMs));
    }
    if (nowMs - lastTiltMs > SAMPLE_TIMEOUT_MS || Math.hypot(tiltX, tiltZ) < 0.006) return drive;
    return { ...drive, tiltX, tiltZ };
  }

  function status(nowMs) {
    if (pending) return '正在等待体感权限。';
    if (!enabled) return unavailable || '体感未启用。';
    if (calibrationRequestMs === null) return '体感未校准。平端手机后重新校准。';
    if (checkTimeout(nowMs)) return '体感数据已中断。再次点击「手机体感」校准，或切到触屏。';
    if (noReference) return '缺少可用的重力方向，请平端手机或切到触屏。';
    if (!baseline) {
      if (lastSampleMs === null || nowMs - lastSampleMs > SAMPLE_TIMEOUT_MS) {
        return '等待有效的三轴加速度，请保持屏幕朝上。';
      }
      return '正在校准，请平端手机约一秒。';
    }
    return '体感已就绪。可同时左右轻摇和上下轻颠。';
  }

  return { enable, calibrate, reset, read, status };
}
