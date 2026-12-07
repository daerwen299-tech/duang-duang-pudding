export const PUDDING = Object.freeze({
  id: 'custard-2026-11-28-v1',
  // Snapshot of the Stage A profile accepted for this round of development.
  parameters: Object.freeze({
    plateSpeedX: 0.52,
    plateSpeedY: 0.51,
    bendHz: 2.8,
    bendDamping: 0.24,
    stiffness: 150,
    verticalDamping: 0.24,
    friction: 0.14,
  }),
});

export const RISKS = Object.freeze({
  recoverySeconds: 0.15,
  leanWarning: 0.030,
  leanLimit: 0.055,
  edgeWarning: 0.046,
  edgeLimit: 0.073,
  impactWarning: 0.86,
  impactLimit: 1.22,
});
