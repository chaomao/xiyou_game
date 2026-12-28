/** 第一关数值。与 stage1-wave-and-balance-table.md 锁定一致。 */
export const STAGE1 = {
  corridor: { xMin: -60, xMax: 60, yMin: -35, yMax: 35, spawnAheadMin: 75, spawnAheadMax: 120 },
  cruiseY: 16,
  durationSec: 270,
  acts: [
    { id: 'ACT1', start: 0, end: 45 },
    { id: 'ACT2', start: 45, end: 100 },
    { id: 'ACT3', start: 100, end: 135 },
    { id: 'BOSS', start: 135, end: 270 },
  ],
  bulletSpeed: { slow: [22, 28], mid: [32, 40], snipe: [48, 62] },
  hitboxRadius: 0.38,
  grazeRadius: 1.8,
  grazeChargePct: 12,
  chargeLv1Sec: 0.45,
  chargeLv2Sec: 1.1,
  meleeCdSec: 0.8,
  meleeHitstopMs: 45,
  armorHitstopMs: 50,
  dodgeInvulnSec: 0.22,
  dodgeCdSec: 0.9,
  bombInvulnSec: 2.5,
  bajieBombClearSec: 2.8,
  bombStart: 3,
  bombMax: 5,
  livesStart: 3,
  fov: { cruiseMin: 58, cruiseMax: 68, sprint: 72, charge: 54 },
};

export const ENEMY_HP = { crow: 40, ox: 180, furnace: 460, lantern: 140 };

export const BOSS_HP = {
  total: 36000,
  p1: 12600,
  p2: 12600,
  p3: 10800,
  shoulderEach: 2800,
  phaseEnterP2AtRatio: 0.65,
  phaseEnterP3AtRatio: 0.30,
  meteorBelowRatio: 0.10,
  introSec: 5.0,
  transformP2Sec: 1.8,
  transformP3Sec: 2.2,
  killSlowMoSec: 0.6,
  softTimeLimitSec: 270,
};

export const HERO_COMBAT = {
  wukong: {
    speed: 38, dodgeDist: 14, fireRate: 11, damp: 0.14,
    shots: { 1: [18, 18, 18], 2: [18, 18, 18, 18], 3: [15, 18, 18, 18, 15], 4: [18, 18, 18, 18, 18] },
    spread: { 1: 18, 2: 22, 3: 26, 4: 30 },
    familiar: { dmg: 12, rate: 4 },
    melee: { damage: 140, arcDeg: 180, radius: 8, cd: 0.8, armorMul: 1 },
    charge: { lv1: 320, lv2: 680 },
    bomb: { damage: 1800, invuln: 2.5 },
  },
  bajie: {
    speed: 28, dodgeDist: 10, fireRate: 6.5, damp: 0.14,
    shots: { 1: [34, 34, 34], 2: [34, 34, 34, 34], 3: [34, 34, 34, 34, 34], 4: [34, 34, 34, 34, 34] },
    spread: { 1: 60, 2: 60, 3: 60, 4: 60 },
    splash: { 1: 0.25, 2: 0.25, 3: 0.25, 4: 0.35 },
    familiar: { dmg: 55, rate: 1.5 },
    melee: { damage: 190, arcDeg: 120, radius: 7, cd: 0.8, armorMul: 1.5 },
    charge: { lv1: 380, lv2: 780 },
    bomb: { damage: 2100, invuln: 2.5, clearSec: 2.8 },
    guardEverySec: 45,
  },
  wujing: {
    speed: 32, dodgeDist: 12, fireRate: 9, damp: 0.10,
    shots: { 1: [60], 2: [16, 60, 16], 3: [20, 72, 20], 4: [20, 80, 20] },
    spread: { 1: 0, 2: 8, 3: 8, 4: 8 },
    pierce: 3,
    familiar: { dmg: 14, rate: 3 },
    melee: { damage: 155, arcDeg: 360, radius: 6.5, cd: 0.8, armorMul: 1 },
    charge: { lv1: 360, lv2: 740 },
    bomb: { damage: 1950, invuln: 2.5 },
  },
  longma: {
    speed: 36, dodgeDist: 15, fireRate: 10, damp: 0.14,
    shots: { 1: [16, 16, 16], 2: [16, 16, 16, 16], 3: [16, 16, 16, 16, 16], 4: [16, 16, 16, 16, 16] },
    extra: { 4: 14 },
    spread: { 1: 10, 2: 12, 3: 14, 4: 16 },
    familiar: { dmg: 18, rate: 3.5 },
    melee: { damage: 135, arcDeg: 140, radius: 7, dash: 6, cd: 0.8, armorMul: 1, dodgeCdRefund: 0.4 },
    charge: { lv1: 340, lv2: 700 },
    bomb: { damage: 1850, invuln: 2.5 },
  },
};

export const SCORE = {
  comboSteps: [
    { minHits: 0, mul: 1.0 },
    { minHits: 10, mul: 1.5 },
    { minHits: 25, mul: 2.0 },
    { minHits: 50, mul: 3.0 },
    { minHits: 80, mul: 4.0 },
  ],
  comboBreakSec: 3.2,
  meleeKillMul: 2.5,
  grazeScoreBase: 150,
  grazeChargePct: 12,
  kill: { crow: 120, ox: 450, lantern: 380, furnace: 1500, boss: 60000 },
  armorBreak: 10000,
  maxLevelPearl: 5000,
  noHitClear: 50000,
  lifeRemain: 20000,
  bombRemain: 8000,
  timeBonusParSec: 130,
  timeBonusPerSec: 800,
  rank: { S: 330000, A: 240000, B: 160000 },
};

export function comboMultiplier(hits) {
  let mul = 1.0;
  for (const step of SCORE.comboSteps) if (hits >= step.minHits) mul = step.mul;
  return mul;
}

export function timeBonus(bossTtkSec) {
  return Math.max(0, SCORE.timeBonusParSec - bossTtkSec) * SCORE.timeBonusPerSec;
}

export function rankOf(total, cleared) {
  if (!cleared) return 'FAIL';
  if (total >= SCORE.rank.S) return 'S';
  if (total >= SCORE.rank.A) return 'A';
  if (total >= SCORE.rank.B) return 'B';
  return 'C';
}

export function worldY(specY) {
  return STAGE1.cruiseY + specY;
}
