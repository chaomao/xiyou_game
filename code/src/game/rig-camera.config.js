export const RIG_ROTATION_ORDER = 'YXZ';

export const BANK = {
  maxRollDeg: 32,
  maxPitchDeg: 22,
  yawMaxDeg: 10,
  yawLambda: 6,
  rollLambda: { wukong: 14, bajie: 8, wujing: 10, longma: 13 },
  pitchLambda: { wukong: 12, bajie: 7, wujing: 11, longma: 11 },
  longmaSideYawDeg: 12,
};

export const DODGE_ROLL = {
  invulnSec: 0.22,
  visualSec: 0.34,
  cdSec: 0.9,
  dist: { wukong: 14, bajie: 10, wujing: 12, longma: 15 },
};

export const CAMERA_STATES = {
  cruise: { offset: [1.15, 2.05, 8.15], leadSpeed: 6, leadAim: 2, fov: 60, fovMin: 58, fovMax: 68, posLambda: 8, fovLambda: 6 },
  sprintFov: 72,
  focus: { offset: [0, 2.2, 9.2], leadAim: 8, fov: 56, posLambda: 10 },
  charge: { fov: 54, enterFrames: 12, exitFrames: 10 },
  melee: { offset: [0.4, 2.4, 8.6], lead: 5, fov: 60, posLambda: 14, fovLambda: 10 },
  bomb: { pullback: { wukong: 1.15, bajie: 1.12, wujing: 1.12, longma: 1.12 }, fov: 68, orbitDeg: 40 },
  bossP1P2: { offset: [8.8, 4.8, 17.8], fov: 48, posLambda: 6, lookHero: 0.08, lookBoss: 0.92 },
  bossP3: { offset: [16.5, 8.4, 54.0], fov: 44, orbitDegPerSec: 4, posLambda: 4 },
};

export const TRAUMA = {
  maxOffset: 0.42,
  maxRollDeg: 1.6,
  decayPerSec: 1.35,
  frequency: 22,
  add: { primaryHit: 0.04, meleeHit: 0.32, armorBreak: 0.65, bomb: 0.85, playerHit: 0.75 },
};

export const HITSTOP_MS = { melee: 45, armorBreak: 50, chargeLv2Boss: 40, min: 35, max: 50 };
export const INPUT_BUFFER_MS = 100;

export function damp(current, target, lambda, dt) {
  return target + (current - target) * Math.exp(-lambda * dt);
}
