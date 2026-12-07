import { PUDDING } from '../stage-b/profile.mjs';

const material = (parameters, risks) => Object.freeze({
  parameters: Object.freeze({ ...PUDDING.parameters, ...parameters }),
  ...risks,
});

// Mass in kg, vertical stiffness in N/m, contact drag in inverse seconds.
// Static grip resists the onset of sliding. Kinetic friction and drag act once moving.
// Lower bend share describes how much of the apex displacement reaches the lower layer.
const materials = new Map([
  ['caramel', material({ mass: 0.15, staticFriction: 0.192, friction: 0.16, contactDrag: 11, lowerBendShare: 0.27 },
    { edgeLimit: 0.077, impactLimit: 1.24 })],
  ['vanilla', material({ mass: 0.145, bendHz: 2.65, bendDamping: 0.37, stiffness: 116, verticalDamping: 0.34,
    staticFriction: 0.26, friction: 0.17, contactDrag: 13, lowerBendShare: 0.28 })],
  ['panna-cotta', material({ mass: 0.158, bendHz: 2.08, bendDamping: 0.38, stiffness: 86, verticalDamping: 0.37,
    staticFriction: 0.24, friction: 0.145, contactDrag: 14, lowerBendShare: 0.18 }, { leanLimit: 0.044 })],
  ['strawberry', material({ mass: 0.13, bendHz: 2.88, bendDamping: 0.26, stiffness: 112, verticalDamping: 0.24,
    staticFriction: 0.22, friction: 0.17, contactDrag: 12, lowerBendShare: 0.24 })],
  ['peach', material({ mass: 0.126, bendHz: 2.57, bendDamping: 0.23, stiffness: 119, verticalDamping: 0.20,
    staticFriction: 0.13, friction: 0.105, contactDrag: 10, lowerBendShare: 0.32 }, { edgeLimit: 0.067 })],
  ['blueberry', material({ mass: 0.142, bendHz: 3.18, bendDamping: 0.23, stiffness: 143, verticalDamping: 0.17,
    staticFriction: 0.165, friction: 0.125, contactDrag: 10, lowerBendShare: 0.29 }, { impactLimit: 1.10 })],
  ['strawberry-jelly', material({ mass: 0.123, bendHz: 3.6, bendDamping: 0.09, stiffness: 167, verticalDamping: 0.10,
    staticFriction: 0.15, friction: 0.13, contactDrag: 8, lowerBendShare: 0.39 }, { impactLimit: 1.04 })],
  ['matcha', material({ mass: 0.164, bendHz: 3.08, bendDamping: 0.33, stiffness: 180, verticalDamping: 0.30,
    staticFriction: 0.24, friction: 0.19, contactDrag: 12, lowerBendShare: 0.35 })],
  ['mango-sago', material({ mass: 0.177, bendHz: 2.42, bendDamping: 0.19, stiffness: 127, verticalDamping: 0.24,
    staticFriction: 0.15, friction: 0.11, contactDrag: 9, lowerBendShare: 0.36 },
    { leanLimit: 0.039, impactLimit: 1.10 })],
  ['coconut-jelly', material({ mass: 0.168, bendHz: 3.32, bendDamping: 0.20, stiffness: 199, verticalDamping: 0.20,
    staticFriction: 0.20, friction: 0.102, contactDrag: 8, lowerBendShare: 0.44 }, { edgeLimit: 0.061 })],
  ['cocoa', material({ mass: 0.186, bendHz: 2.85, bendDamping: 0.47, stiffness: 170, verticalDamping: 0.41,
    staticFriction: 0.29, friction: 0.20, contactDrag: 15, lowerBendShare: 0.30 })],
  ['coffee', material({ mass: 0.132, bendHz: 3.28, bendDamping: 0.30, stiffness: 152, verticalDamping: 0.31,
    staticFriction: 0.145, friction: 0.109, contactDrag: 10, lowerBendShare: 0.28 }, { edgeLimit: 0.063 })],
  ['raspberry', material({ mass: 0.127, bendHz: 2.69, bendDamping: 0.15, stiffness: 111, verticalDamping: 0.14,
    staticFriction: 0.155, friction: 0.12, contactDrag: 9, lowerBendShare: 0.25 }, { leanLimit: 0.038, impactLimit: 1.04 })],
  ['matcha-yokan', material({ mass: 0.213, bendHz: 3.92, bendDamping: 0.49, stiffness: 265, verticalDamping: 0.41,
    staticFriction: 0.31, friction: 0.22, contactDrag: 15, lowerBendShare: 0.45 })],
  ['water-mochi', material({ mass: 0.117, bendHz: 2.18, bendDamping: 0.10, stiffness: 83, verticalDamping: 0.15,
    staticFriction: 0.065, friction: 0.053, contactDrag: 8, lowerBendShare: 0.37 },
    { edgeLimit: 0.052, leanLimit: 0.043 })],
]);

export const dessertMaterial = id => materials.get(id);
