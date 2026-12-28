import { worldY } from './stage1-balance.config.js';

const P = (x, y, z) => [x, worldY(y), z];

/** 相对主角的航点。Z 为负表示前方。 */
export const WAVES = [
  { id: 'A1', t: 4, units: crows(6, [P(-48, 18, -110), P(-16, 8, -92), P(18, 14, -84), P(56, 6, -70)], 26, 24, 1.6) },
  { id: 'A2', t: 10, units: crows(6, [P(50, -16, -105), P(12, -6, -88), P(-20, 4, -80), P(-58, 10, -68)], 28, 26, 1.6) },
  { id: 'A3', t: 16, units: [
    ox(P(-22, 4, -86), 18, 27, 0),
    ox(P(24, -2, -90), 18, 27, 0.9),
  ] },
  { id: 'A4', t: 24, units: [
    ...crows(4, [P(-56, 10, -100), P(-8, 2, -82), P(40, -8, -64)], 30, 25, 1.5),
    ...crows(4, [P(56, 10, -100), P(8, 2, -82), P(-40, -8, -64)], 30, 25, 1.5),
    lantern(P(8, 22, -96), 54, 0),
  ] },
  { id: 'A5', t: 32, guarantee: { at: 42, kind: 'P', ifAlive: 'furnace' }, units: [
    furnace(P(0, 6, -98), 23, 50, 1.0),
    ...crows(4, [P(-40, -12, -108), P(0, 4, -90), P(46, 16, -72)], 24, 24, 1.6),
  ] },
  { id: 'A6', t: 40, units: crows(5, [P(36, 20, -90), P(-10, 12, -80), P(-50, 4, -66)], 22, 22, 9) },
  { id: 'B1', t: 48, units: [
    ox(P(0, 24, -100), 18, 28, 0),
    ox(P(-34, -14, -94), 18, 28, 0.6),
    ox(P(34, -12, -96), 18, 28, 1.2),
  ] },
  { id: 'B2', t: 56, units: [
    ...crows(4, [P(-52, 20, -112), P(0, 4, -86), P(48, -14, -70)], 32, 26, 1.4),
    ...crows(4, [P(52, 18, -112), P(0, 2, -86), P(-48, -12, -70)], 32, 26, 1.4),
    lantern(P(-28, 26, -104), 56, 0),
    lantern(P(30, 24, -108), 56, 0.8),
  ] },
  { id: 'B3', t: 64, markPearlAt: 68, pearlFallbackAt: 70, units: [
    ox(P(-18, -6, -88), 16, 27, 0, 'B3'),
    ox(P(20, 8, -92), 16, 27, 0.5, 'B3'),
    ...crows(6, [P(-44, 28, -106), P(6, 10, -84), P(50, -2, -68)], 28, 25, 1.5),
  ] },
  { id: 'B4', t: 72, guarantee: { at: 84, kind: 'P', ifAlive: 'furnace' }, units: [
    furnace(P(6, 2, -102), 24, 52, 1.0),
    ...crows(4, [P(-36, 8, -108), P(8, 0, -90), P(40, 10, -74)], 26, 25, 1.5),
    lantern(P(-26, 28, -110), 58, 0.4),
  ] },
  { id: 'B5', t: 78, units: [
    ...crows(5, [P(-50, 16, -108), P(-6, 6, -88), P(42, -6, -70)], 32, 27, 1.3),
    ...crows(5, [P(50, 14, -110), P(4, 4, -88), P(-44, -4, -70)], 34, 28, 1.3),
    ox(P(-30, 0, -90), 16, 28, 0),
    ox(P(32, 6, -94), 16, 28, 0.6),
    lantern(P(-34, 26, -106), 60, 0),
    lantern(P(36, 24, -108), 60, 0.8),
  ] },
  { id: 'B6', t: 88, catchupAt: 92, guarantee: { at: 100, kind: 'P', ifAlive: 'furnace' }, units: [
    ...crows(6, [P(-40, 12, -100), P(0, 8, -84), P(38, 4, -68)], 22, 23, 1.7),
    furnace(P(0, 8, -96), 22, 50, 1.2),
  ] },
  { id: 'C1', t: 104, units: [
    furnace(P(-28, 4, -100), 25, 52, 1.0, 1),
    furnace(P(28, 6, -104), 25, 52, 1.0, -1),
    ox(P(-12, -10, -86), 16, 28, 0),
    ox(P(14, -8, -88), 16, 28, 0.6),
    ...crows(4, [P(-8, 2, -108), P(0, 0, -90), P(10, 4, -72)], 28, 27, 1.4),
  ] },
  { id: 'C2', t: 114, units: [
    ...crows(6, [P(-48, 18, -110), P(0, 2, -86), P(46, -10, -70)], 30, 27, 1.4),
    ox(P(-28, 0, -90), 16, 28, 0),
    ox(P(30, 2, -92), 16, 28, 0.5),
    lantern(P(-32, 26, -108), 62, 0),
    lantern(P(34, 24, -110), 62, 0.8),
  ] },
  { id: 'C3', t: 122, bombGuaranteeAt: 128, units: [
    furnace(P(0, 10, -108), 26, 52, 1.0, 1, true),
    ox(P(-22, -4, -90), 16, 27, 0),
    ox(P(24, 0, -92), 16, 27, 0.5),
    ...crows(4, [P(-40, 10, -106), P(0, 6, -88), P(36, 2, -72)], 28, 26, 1.4),
    lantern(P(-30, 26, -112), 58, 0),
    lantern(P(32, 24, -110), 58, 0.8),
  ] },
];

function crows(n, path, speed, shot, interval) {
  return Array.from({ length: n }, (_, i) => ({
    kind: 'crow', path, speed, shot, interval, delay: i * 0.18, fireAfterZ: -100,
  }));
}
function ox(at, speed, shot, delay, tag) {
  return { kind: 'ox', path: [P(at[0], 0, at[2] - 18), at, [at[0] * 1.4, at[1], at[2] + 16]], speed, shot, interval: 1.8, delay, hover: 5.5, tag, meleePearl: true };
}
function furnace(at, shot, laser, warn, spin = 1, bombDrop = false) {
  return { kind: 'furnace', path: [[at[0], at[1], at[2] - 16], at], speed: 14, shot, laser, warn, interval: 0.22, spin, bombDrop, hold: true, pearl: true };
}
function lantern(at, shot, delay) {
  return { kind: 'lantern', path: [at], speed: 8, shot, interval: 2.4, delay, orbit: 9, warn: 0.7, hold: true };
}

export function pathLength(path) {
  if (!path || path.length < 2) return 8;
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    len += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return Math.max(8, len);
}

export function pathPoint(path, u) {
  if (!path?.length) return [0, 16, -90];
  if (path.length === 1) return path[0];
  const x = Math.max(0, Math.min(0.999, u)) * (path.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = path[i], b = path[Math.min(path.length - 1, i + 1)];
  const s = f * f * (3 - 2 * f);
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
}
