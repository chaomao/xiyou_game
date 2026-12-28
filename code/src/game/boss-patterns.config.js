/** 牛魔王 9 组招牌弹幕。与 boss-bull-king-attack-patterns.md 锁定一致。 */
export const BOSS_BULL_KING = {
  bodyHp: 36000,
  phases: {
    P1: { hpFrom: 1.0, hpTo: 0.65, bodyHp: 12600, loopSec: 16.0, name: '大力王战身' },
    P2: { hpFrom: 0.65, hpTo: 0.30, bodyHp: 12600, loopSec: 18.0, transformSec: 1.8, name: '烈焰魔尊' },
    P3: { hpFrom: 0.30, hpTo: 0.0, bodyHp: 10800, loopSec: 15.0, enrageLoopSec: 16.5, enrageHp: 0.10, transformSec: 2.2, lengthM: 45, name: '太古大力白牛真身' },
  },
  shoulders: {
    leftHp: 2800, rightHp: 2800, scoreEach: 10000, bothScore: 20000,
    staggerSec: 1.8, bothBreakExtendBeforeP2Sec: 2.4, bajieMeleeArmorMul: 1.5,
  },
  player: { hitRadius: 0.38, grazeRadius: 1.8, slowestSpeed: 28 },
  corridorMinWidth: 6.5,
  warnMinSec: 0.7,
  killSlowMoSec: 0.6,
  softLimit: { atSec: 270, intervalMul: 0.88, speedMul: 1.08 },
  bulletBudget: 80,
};

export const BOSS_ATTACK_PATTERNS = {
  'P1-A': {
    id: 'P1-A', phase: 1, loopStart: 0.0, loopEnd: 4.5, telegraphSec: 0.7,
    params: {
      layers: 2, bulletsPerLayer: 9, layerGapSec: 0.35, volleyIntervalSec: 1.1, volleys: 3,
      gapCentersX: [-8, 0, 8],
      layer0Offsets: [-40, -32, -24, -16, -8, 8, 16, 24, 32],
      layer1Offsets: [-36.8, -28.8, -20.8, -12.8, -4.8, 11.2, 19.2, 27.2, 35.2],
      layer1AfterLeftBreak: [-28.8, -20.8, -12.8, -4.8, 11.2, 19.2],
      arcCoeff: 0.0045, speed: 26, hitRadius: 0.26,
    },
  },
  'P1-B': {
    id: 'P1-B', phase: 1, loopStart: 4.5, loopEnd: 9.0, telegraphSec: 0.8,
    params: { corridorWidthM: 8, chargeSpeed: 70, ringCount: 12, ringStepDeg: 30, ringSpawnRadiusM: 16, ringSpeed: 24, sparkHitRadius: 0.22 },
  },
  'P1-C': {
    id: 'P1-C', phase: 1, loopStart: 9.0, loopEnd: 13.5, telegraphSec: 0.7,
    params: { ways: 7, volleys: 4, volleyIntervalSec: 0.9, rotatePerVolleyDeg: 8, stepDeg: 20, spawnArcRadiusM: 26, iceSpeed: 32, fireSpeed: 27, hitRadius: 0.26, rightBreakGapMul: 1.4 },
  },
  'P2-A': {
    id: 'P2-A', phase: 2, loopStart: 0.0, loopEnd: 6.0, telegraphSec: 0.8,
    params: { arms: 6, armStepDeg: 60, emitIntervalSec: 0.18, spinDegPerSec: 22, durationSec: 5.0, spawnRadiusM: 8, speed: 25, hitRadius: 0.35 },
  },
  'P2-B': {
    id: 'P2-B', phase: 2, loopStart: 6.0, loopEnd: 11.0, telegraphSec: 1.0,
    params: { pillars: 4, radiusM: 4.5, durationSec: 1.4, intervalSec: 0.7, centers: [[-32, -4], [-11, 6], [10, -6], [31, 5]] },
  },
  'P2-C': {
    id: 'P2-C', phase: 2, loopStart: 11.0, loopEnd: 16.0, telegraphSec: 1.0,
    params: { beams: 3, widthM: 2.2, sweepDegPerSec: 18, durationSec: 1.3, intervalSec: 0.4, planeY: [-14, 0, 14], audioDelayAfterVisualSec: 0.1 },
  },
  'P3-A': {
    id: 'P3-A', phase: 3, loopStart: 0.0, loopEnd: 5.0, telegraphSec: 0.9,
    params: { breathWidthM: 14, breathDurationSec: 2.2, breathCenterX: 0, fireballsPerSide: 6, fireballSpeed: 22, fireballAbsX: 40, fireballY: [-25, -15, -5, 5, 15, 25], fireballMinAbsX: 16, hitRadius: 0.26 },
  },
  'P3-B': {
    id: 'P3-B', phase: 3, loopStart: 5.0, loopEnd: 10.5, telegraphSec: 0.8,
    params: { rings: 5, gapDeg: 18, gapRotateDeg: 10, ringIntervalSec: 0.55, expandSpeed: 28, collisionEnableRadiusM: 26, minPlayerDistanceM: 28, hitRadius: 0.26, bulletsPerRing: 28 },
  },
  'P3-C': {
    id: 'P3-C', phase: 3, loopStart: 10.5, loopEnd: 16.5, telegraphSec: 0.8,
    params: { meteors: 8, radiusM: 5.0, fallSpeed: 36, warnIntervalSec: 0.45, impactHoldSec: 0.35, requiresHpBelow: 0.1 },
  },
};

export const P1_SHOULDER_BREAK = {
  left: { outerLayerBulletsAfter: 6, staggerSec: 1.8 },
  right: { fanGapMul: 1.4, staggerSec: 1.8 },
  both: { extendBeforeP2Sec: 2.4 },
};
