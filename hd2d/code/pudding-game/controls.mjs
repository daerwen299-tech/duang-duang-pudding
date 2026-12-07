export const MOTION_DENIED = '体感权限未获允许，已切到触屏。';
const CALIBRATION_EXPIRED = '没有收到有效体感数据。可用触屏继续，也可重新校准。';

export function preferredControl(saved, host = globalThis) {
  if (saved === 'touch' || !host.DeviceMotionEvent || !host.isSecureContext || host.location?.protocol === 'file:') return 'touch';
  if (saved === 'motion') return 'motion';
  const touch = host.navigator?.maxTouchPoints > 0 || host.matchMedia?.('(pointer: coarse)').matches;
  const mouse = host.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const asksPermission = typeof host.DeviceMotionEvent.requestPermission === 'function';
  return touch && (!mouse || asksPermission) ? 'motion' : 'touch';
}

export function createControlPreference(motion, { saved, host, remember, showNotice }) {
  let mode = preferredControl(saved, host);
  let revision = 0;

  function select(next, persist = false) {
    ++revision;
    mode = next;
    if (persist) remember(next);
    showNotice('');
  }

  function useTouch(reason) {
    ++revision;
    mode = 'touch';
    showNotice(reason);
  }

  async function authorize() {
    if (mode !== 'motion') return mode;
    const requested = revision;
    // Start the native request on the click stack. Concurrent entry clicks share motion.enable().
    const allowed = await motion.enable();
    if (!allowed && revision === requested) useTouch(MOTION_DENIED);
    return mode;
  }

  function calibration(now, deadline) {
    const status = motion.status(now);
    if (status.startsWith('体感已就绪')) return { state: 'ready', status };
    if (now < deadline) return { state: 'waiting', status };
    useTouch(CALIBRATION_EXPIRED);
    return { state: 'expired', status: CALIBRATION_EXPIRED };
  }

  return { get mode() { return mode; }, select, authorize, calibration };
}
