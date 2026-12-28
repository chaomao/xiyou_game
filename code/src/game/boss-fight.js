import * as THREE from 'three';
import { BOSS_ATTACK_PATTERNS, BOSS_BULL_KING } from './boss-patterns.config.js';
import { worldY } from './stage1-balance.config.js';

const DEG = Math.PI / 180;
const HIT = 0.38;

export function createBossFight(api) {
  const S = {
    loopT: 0, phase: 1, stagger: 0, leftBroken: false, rightBroken: false,
    fired: new Set(), hazards: [], charge: null, breath: null,
    p2Extend: 0, p2ExtendUsed: false, soft: false, yc: 16, fan0: 0,
    pattern: '', resumeAt: null,
  };

  const root = new THREE.Group();
  root.name = 'bossHazards';
  api.scene.add(root);
  const warnMat = new THREE.MeshBasicMaterial({ color: '#FF6A3A', transparent: true, opacity: 0.22, depthWrite: false });
  const liveMat = new THREE.MeshBasicMaterial({ color: '#FF8A3A', transparent: true, opacity: 0.28, depthWrite: false });
  const goldMat = new THREE.MeshBasicMaterial({ color: '#FFD27A', transparent: true, opacity: 0.28, depthWrite: false });
  const breathMat = new THREE.MeshBasicMaterial({ color: '#FFB060', transparent: true, opacity: 0.018, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const railMat = new THREE.MeshBasicMaterial({ color: '#FFD27A', transparent: true, opacity: 0.38, depthWrite: false });
  const pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const ringGeo = new THREE.RingGeometry(0.82, 1, 28);
  const railGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const breathMesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16, 1, true), breathMat);
  breathMesh.visible = false;
  breathMesh.renderOrder = 50;
  breathMesh.frustumCulled = false;
  root.add(breathMesh);
  const railL = new THREE.Mesh(railGeo, railMat);
  const railR = new THREE.Mesh(railGeo, railMat.clone());
  railL.visible = railR.visible = false;
  railL.renderOrder = railR.renderOrder = 50;
  railL.frustumCulled = railR.frustumCulled = false;
  root.add(railL, railR);
  const pool = [];
  function take(geo) {
    let m = pool.find(x => !x.visible && x.geometry === geo);
    if (!m) {
      m = new THREE.Mesh(geo, warnMat.clone());
      m.renderOrder = 50; m.frustumCulled = false;
      root.add(m); pool.push(m);
    }
    m.visible = true;
    return m;
  }
  function paint(m, mat, opacity) {
    m.material.color.copy(mat.color);
    m.material.opacity = opacity;
  }

  const aliveBullets = () => api.vfx.eBullets.filter(b => b.alive).length;
  const canSpawn = () => aliveBullets() < BOSS_BULL_KING.bulletBudget;
  const spd = v => v * (S.soft ? BOSS_BULL_KING.softLimit.speedMul : 1);
  const iv = v => v * (S.soft ? BOSS_BULL_KING.softLimit.intervalMul : 1);

  function hideFx() { for (const m of pool) m.visible = false; breathMesh.visible = false; railL.visible = railR.visible = false; }

  function showBox(mat, x, y, z, sx, sy, sz, opacity) {
    const m = take(boxGeo);
    paint(m, mat, opacity);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(0, 0, 0);
    return m;
  }

  function patternStart(phase, t, hpR) {
    if (phase === 1) {
      if (t < 4.5) return 0;
      if (t < 9) return 4.5;
      if (t < 13.5) return 9;
      return 13.5;
    }
    if (phase === 2) {
      if (t < 6) return 0;
      if (t < 11) return 6;
      if (t < 16) return 11;
      return 16;
    }
    if (t < 5) return 0;
    if (t < 10.5) return 5;
    if (hpR < 0.1 && t < 15) return 10.5;
    return hpR < 0.1 ? 15 : 10.5;
  }

  function reset(phase = 1) {
    S.loopT = 0; S.phase = phase; S.stagger = 0; S.fired.clear();
    S.hazards.length = 0; S.charge = null; S.breath = null; S.resumeAt = null;
    S.yc = api.P.pos.y; S.fan0 = 0; S.pattern = '';
    if (phase === 1) { S.leftBroken = false; S.rightBroken = false; S.p2Extend = 0; S.p2ExtendUsed = false; }
    api.ui.warn(false);
    api.vfx.telegraph(api.P.pos, api.P.pos, false);
    hideFx();
  }

  function onShoulderBreak(side) {
    if (side === 'L') S.leftBroken = true;
    else S.rightBroken = true;
    S.stagger = BOSS_BULL_KING.shoulders.staggerSec;
    S.resumeAt = patternStart(api.boss?.userData.phase || 1, S.loopT, 1);
    if (S.charge && !S.charge.live) S.charge = null;
    if (S.charge?.live) { S.charge.cancelled = true; S.charge.done = true; }
    S.fired.clear();
    api.audio.emit('SFX_BOSS_STAGGER');
    api.ui.warn(false);
  }

  function requestPhase(next) {
    if (next === 2 && S.leftBroken && S.rightBroken && !S.p2ExtendUsed) {
      S.p2Extend = BOSS_BULL_KING.shoulders.bothBreakExtendBeforeP2Sec;
      S.p2ExtendUsed = true;
      S.hazards.length = 0; S.charge = null; S.breath = null;
      api.vfx.clearEnemyBullets();
      api.ui.call('双肩尽碎', 1.2);
      api.ui.warn(false);
      return false;
    }
    return true;
  }

  function spawn(pos, vel, kind, hitR) {
    if (!canSpawn()) return null;
    return api.vfx.spawnEnemy(pos, vel, kind, 0.42, hitR);
  }

  function warnOnce(key, audio) {
    if (S.fired.has(key)) return;
    S.fired.add(key);
    api.audio.emit(audio);
    api.ui.warn(true);
  }

  function clearWarn() {
    api.ui.warn(false);
    api.vfx.telegraph(api.P.pos, api.P.pos, false);
  }

  function fireP1A(n, layer) {
    const p = BOSS_ATTACK_PATTERNS['P1-A'].params;
    const gap = p.gapCentersX[n];
    const yc = Math.max(worldY(-18), Math.min(worldY(18), S.yc));
    let offs = layer === 0 ? p.layer0Offsets : p.layer1Offsets;
    if (layer === 1 && S.leftBroken) offs = p.layer1AfterLeftBreak;
    const z = api.boss.position.z + 4;
    for (const ox of offs) {
      spawn(api.V(gap + ox, yc - p.arcCoeff * ox * ox, z), api.V(0, 0, spd(p.speed)), 'red', p.hitRadius);
    }
  }

  function fireP1C(n) {
    const p = BOSS_ATTACK_PATTERNS['P1-C'].params;
    const step = p.stepDeg * (S.rightBroken ? p.rightBreakGapMul : 1);
    const phi = S.fan0 + n * p.rotatePerVolleyDeg;
    const yc = S.yc;
    const z = api.boss.position.z + 4;
    for (let i = 0; i < p.ways; i++) {
      const a = (phi + (i - 3) * step) * DEG;
      const ice = i % 2 === 0;
      spawn(
        api.V(p.spawnArcRadiusM * Math.sin(a), yc + p.spawnArcRadiusM * Math.cos(a) * 0.35, z),
        api.V(0, 0, spd(ice ? p.iceSpeed : p.fireSpeed)),
        ice ? 'ice' : 'red',
        p.hitRadius,
      );
    }
  }

  function lockMeteor(x, y) {
    const yMin = worldY(-30), yMax = worldY(30);
    if (54 - x < 6.5) x = 54 - 6.5 - 5;
    if (x + 54 < 6.5) x = -54 + 6.5 + 5;
    if (yMax - y < 6.5) y = yMax - 6.5 - 5;
    if (y - yMin < 6.5) y = yMin + 6.5 + 5;
    return [Math.max(-54, Math.min(54, x)), Math.max(yMin, Math.min(yMax, y))];
  }

  function drawHazards(t) {
    hideFx();
    const blink = (left) => (left < 0.15 && ((t * 16) | 0) % 2 === 0 ? 0.15 : 0.5);
    if (S.charge && !S.charge.done) {
      const c = S.charge;
      showBox(c.live ? liveMat : warnMat, c.x, c.y, api.P.pos.z - 1.2, 8, 10, 0.7, c.live ? 0.28 : blink(c.warn - c.t));
    }
    const breathBand = (x, live) => {
      const z0 = api.boss ? api.boss.position.z + 18 : api.P.pos.z - 28;
      const z1 = api.P.pos.z - 3;
      const zc = (z0 + z1) * 0.5;
      const depth = Math.max(6, z1 - z0);
      const y = api.P.pos.y - 1.2;
      railL.visible = railR.visible = true;
      railL.position.set(x - 7.1, y, zc);
      railR.position.set(x + 7.1, y, zc);
      railL.rotation.set(Math.PI / 2, 0, 0);
      railR.rotation.set(Math.PI / 2, 0, 0);
      railMat.opacity = live ? 0.46 : 0.32;
      railR.material.opacity = railMat.opacity;
      railL.scale.set(0.042, depth, 0.042);
      railR.scale.set(0.042, depth, 0.042);
      breathMesh.visible = false;
    };
    if (S.pattern === 'P3-A' && S.loopT < 0.9 && !S.breath) breathBand(0, false);
    if (S.breath) breathBand(S.breath.x, !!S.breath.live);
    for (const h of S.hazards) {
      if (h.kind === 'pillar') {
        const m = take(pillarGeo);
        paint(m, h.live ? liveMat : warnMat, h.live ? 0.45 : blink(h.warn - h.t));
        m.position.set(h.x, h.y, api.P.pos.z - 2);
        m.scale.set(h.r, 28, h.r);
      } else if (h.kind === 'laser') {
        const sweep = h.live ? ((h.t - h.warn) / h.dur) : 0;
        const dir = h.dir;
        const x = h.live ? dir * (-46 + sweep * 92) : 0;
        const thick = h.live ? h.half * 2 : 0.25;
        showBox(h.live ? liveMat : warnMat, x, h.y, api.P.pos.z - 1, 110, thick, 0.45, h.live ? 0.62 : (h.warn - h.t < 0.15 ? blink(h.warn - h.t) : 0.55));
      } else if (h.kind === 'meteor') {
        const m = take(ringGeo);
        paint(m, h.live ? liveMat : warnMat, h.live ? 0.7 : blink(h.warn - h.t));
        m.position.set(h.x, h.y, api.P.pos.z - 1.5);
        m.scale.setScalar(h.r);
        m.lookAt(h.x, h.y, api.P.pos.z + 10);
      }
    }
    if (S.pattern === 'P1-A' && S.loopT < 4.5) {
      const gapN = S.loopT < 0.7 ? 0 : Math.min(2, Math.floor((S.loopT - 0.7) / iv(1.1)));
      const gap = BOSS_ATTACK_PATTERNS['P1-A'].params.gapCentersX[gapN];
      const yc = Math.max(worldY(-18), Math.min(worldY(18), S.yc));
      showBox(goldMat, gap - 8, yc, api.P.pos.z - 1, 0.18, 10, 0.2, 0.45);
      showBox(goldMat, gap + 8, yc, api.P.pos.z - 1, 0.18, 10, 0.2, 0.45);
    }
  }

  function updateHazards(dt) {
    const P = api.P;
    for (const h of S.hazards) {
      h.t += dt;
      if (h.kind === 'pillar') {
        if (!h.live && h.t >= h.warn) { h.live = true; api.audio.emit('SFX_LAVA_PILLAR_ERUPT'); }
        if (h.live && h.t < h.warn + h.dur) {
          const dx = P.pos.x - h.x, dy = P.pos.y - h.y;
          if (dx * dx + dy * dy < (h.r + HIT) ** 2) api.hurt();
        }
        if (h.t > h.warn + h.dur) h.dead = true;
      } else if (h.kind === 'laser') {
        if (!h.audio && h.t >= 0.1) { h.audio = true; api.audio.emit('SFX_WARN_BOSS_LASER'); }
        if (!h.live && h.t >= h.warn) { h.live = true; api.audio.emit('SFX_BOSS_LASER_FIRE'); }
        if (h.live && h.t < h.warn + h.dur && Math.abs(P.pos.y - h.y) < h.half + HIT) api.hurt();
        if (h.t > h.warn + h.dur) h.dead = true;
      } else if (h.kind === 'meteor') {
        if (!h.live && h.t >= h.warn) h.live = true;
        if (h.live && h.t < h.warn + h.hold) {
          const dx = P.pos.x - h.x, dy = P.pos.y - h.y;
          if (dx * dx + dy * dy < (h.r + HIT) ** 2) api.hurt();
        }
        if (h.t > h.warn + h.hold) h.dead = true;
      }
    }
    S.hazards = S.hazards.filter(h => !h.dead);

    if (S.charge) {
      const c = S.charge;
      c.t += dt;
      if (!c.live && !c.cancelled && c.t >= c.warn) c.live = true;
      if (c.live && !c.done && !c.cancelled) {
        api.boss.position.x = c.x;
        api.boss.position.z += BOSS_ATTACK_PATTERNS['P1-B'].params.chargeSpeed * dt;
        if (Math.abs(P.pos.x - c.x) < 4 + HIT && Math.abs(P.pos.y - c.y) < 4 + HIT && Math.abs(P.pos.z - api.boss.position.z) < 7) api.hurt();
        if (api.boss.position.z > P.pos.z + 6) {
          c.done = true;
          const p = BOSS_ATTACK_PATTERNS['P1-B'].params;
          const origin = api.boss.position;
          for (let j = 0; j < p.ringCount; j++) {
            const th = (15 + j * p.ringStepDeg) * DEG;
            spawn(
              api.V(origin.x + Math.cos(th) * p.ringSpawnRadiusM, origin.y + 6 + Math.sin(th) * p.ringSpawnRadiusM, api.P.pos.z - 12),
              api.V(Math.cos(th) * spd(p.ringSpeed), Math.sin(th) * spd(p.ringSpeed), 16),
              'red', p.sparkHitRadius,
            );
          }
        }
      }
      if ((c.done || c.cancelled) && c.t > c.warn + 1.2) { S.charge = null; clearWarn(); }
    }

    if (S.breath) {
      const b = S.breath;
      b.t += dt;
      if (!b.live && b.t >= b.warn) { b.live = true; api.audio.emit('SFX_BOSS_P3_BREATH'); }
      if (b.live && b.t < b.warn + b.dur && Math.abs(P.pos.x - b.x) < 7 + HIT) api.hurt();
      if (b.t > b.warn + b.dur) { S.breath = null; clearWarn(); }
    }

    if (api.boss?.userData.phase === 3) {
      const chest = api.V(api.boss.position.x, api.boss.position.y + 10, api.boss.position.z);
      const dx = P.pos.x - chest.x, dy = P.pos.y - chest.y, dz = P.pos.z - chest.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 28 && dist > 0.01) {
        const push = (28 - dist) * Math.min(1, dt / 0.25);
        P.pos.x += dx / dist * push;
        P.pos.y += dy / dist * push;
        P.pos.z += dz / dist * push;
      }
    }

    for (const b of api.vfx.eBullets) {
      if (!b.alive) continue;
      if (b.minAbsX && Math.abs(b.pos.x) < b.minAbsX) {
        b.pos.x = Math.sign(b.pos.x || 1) * b.minAbsX;
        b.vel.x = 0;
      }
      if (b.armR == null || !b.origin) continue;
      const r = Math.hypot(b.pos.x - b.origin.x, b.pos.y - b.origin.y);
      b.r = r < b.armR ? 0 : (b.hitR || 0.26);
    }
  }

  function tickPattern(dt) {
    const phase = api.boss.userData.phase;
    const hpR = api.boss.userData.hp / api.boss.userData.maxHp;
    const loop = phase === 1 ? 16 : phase === 2 ? 18 : (hpR < 0.1 ? 16.5 : 15);
    S.loopT += dt;
    if (S.loopT >= loop) { S.loopT -= loop; S.fired.clear(); clearWarn(); }

    const t = S.loopT;
    if (phase === 1) {
      if (t < 4.5) {
        S.pattern = 'P1-A';
        if (t < 0.7) {
          if (!S.fired.has('p1a-yc')) { S.yc = api.P.pos.y; S.fired.add('p1a-yc'); }
          warnOnce('p1a-w0', 'SFX_WARN_BOSS_ARC');
        }
        for (let n = 0; n < 3; n++) {
          const t0 = 0.7 + n * iv(1.1);
          if (n > 0 && t >= t0 - 0.7) warnOnce('p1a-w' + n, 'SFX_WARN_BOSS_ARC');
          if (t >= t0 && !S.fired.has('p1a-a' + n)) { S.fired.add('p1a-a' + n); fireP1A(n, 0); clearWarn(); }
          if (t >= t0 + 0.35 && !S.fired.has('p1a-b' + n)) { S.fired.add('p1a-b' + n); fireP1A(n, 1); }
        }
      } else if (t < 9) {
        S.pattern = 'P1-B';
        const local = t - 4.5;
        if (!S.charge && local < 0.85) {
          S.charge = { t: 0, warn: 0.8, x: api.P.pos.x, y: api.P.pos.y, live: false, done: false, cancelled: false };
          warnOnce('p1b', 'SFX_WARN_BOSS_CHARGE');
          api.vfx.telegraph(api.V(S.charge.x, S.charge.y, api.boss.position.z), api.V(S.charge.x, S.charge.y, api.P.pos.z), true);
        }
      } else if (t < 13.5) {
        S.pattern = 'P1-C';
        const local = t - 9;
        if (local < 0.7) {
          if (!S.fired.has('p1c-yc')) { S.yc = api.P.pos.y; S.fan0 = 0; S.fired.add('p1c-yc'); }
          warnOnce('p1c-w0', 'SFX_WARN_BOSS_FAN');
        }
        for (let n = 0; n < 4; n++) {
          const t0 = 0.7 + n * iv(0.9);
          if (n > 0 && local >= t0 - 0.7) warnOnce('p1c-w' + n, 'SFX_WARN_BOSS_FAN');
          if (local >= t0 && !S.fired.has('p1c-' + n)) { S.fired.add('p1c-' + n); fireP1C(n); clearWarn(); }
        }
      } else {
        S.pattern = 'P1-REST';
        clearWarn();
        api.boss.position.x = Math.sin(t * 1.4) * 10;
      }
    } else if (phase === 2) {
      if (t < 6) {
        S.pattern = 'P2-A';
        if (t < 0.8) warnOnce('p2a', 'SFX_WARN_BOSS_SPIRAL');
        else if (t < 5.8) {
          clearWarn();
          const p = BOSS_ATTACK_PATTERNS['P2-A'].params;
          const m = Math.floor((t - 0.8) / iv(p.emitIntervalSec));
          const key = 'p2a-' + m;
          if (!S.fired.has(key)) {
            S.fired.add(key);
            const spin = p.spinDegPerSec * t;
            const origin = api.boss.position;
            for (let a = 0; a < p.arms; a++) {
              const th = (spin + a * p.armStepDeg) * DEG;
              spawn(
                api.V(origin.x + Math.cos(th) * p.spawnRadiusM, origin.y + 6 + Math.sin(th) * p.spawnRadiusM, api.P.pos.z - 18),
                api.V(Math.cos(th) * spd(p.speed), Math.sin(th) * spd(p.speed), 16),
                'purple', p.hitRadius,
              );
            }
          }
        }
      } else if (t < 11) {
        S.pattern = 'P2-B';
        const local = t - 6;
        const p = BOSS_ATTACK_PATTERNS['P2-B'].params;
        for (let i = 0; i < 4; i++) {
          if (local >= i * iv(p.intervalSec) && !S.fired.has('p2b' + i)) {
            S.fired.add('p2b' + i);
            const [x, y] = p.centers[i];
            S.hazards.push({ kind: 'pillar', x, y: worldY(y), r: p.radiusM, warn: 1, dur: p.durationSec, t: 0, live: false });
            api.audio.emit('SFX_WARN_LAVA_PILLAR');
            api.ui.warn(true);
          }
        }
      } else if (t < 16) {
        S.pattern = 'P2-C';
        const local = t - 11;
        const p = BOSS_ATTACK_PATTERNS['P2-C'].params;
        for (let i = 0; i < 3; i++) {
          if (local >= i * p.intervalSec && !S.fired.has('p2c' + i)) {
            S.fired.add('p2c' + i);
            S.hazards.push({
              kind: 'laser', y: worldY(p.planeY[i]), half: p.widthM * 0.5, warn: 1, dur: p.durationSec,
              t: 0, live: false, audio: false, dir: i === 1 ? -1 : 1,
            });
            api.ui.warn(true);
          }
        }
      } else { S.pattern = 'P2-REST'; clearWarn(); }
    } else if (t < 5) {
      S.pattern = 'P3-A';
      if (t < 0.9) warnOnce('p3a', 'SFX_WARN_BOSS_BREATH');
      else if (!S.fired.has('p3a-fire')) {
        S.fired.add('p3a-fire');
        S.breath = { t: 0.9, warn: 0.9, dur: 2.2, x: 0, live: true };
        api.audio.emit('SFX_BOSS_P3_BREATH');
        const p = BOSS_ATTACK_PATTERNS['P3-A'].params;
        for (const side of [-1, 1]) for (const y of p.fireballY) {
          const b = spawn(api.V(side * p.fireballAbsX, worldY(y), api.P.pos.z - 36), api.V(-side * 1.1, 0, spd(p.fireballSpeed)), 'red', p.hitRadius);
          if (b) b.minAbsX = p.fireballMinAbsX;
        }
      }
    } else if (t < 10.5) {
      S.pattern = 'P3-B';
      const local = t - 5;
      if (local < 0.8) warnOnce('p3b', 'SFX_WARN_BOSS_RING');
      else {
        clearWarn();
        const p = BOSS_ATTACK_PATTERNS['P3-B'].params;
        for (let k = 0; k < p.rings; k++) {
          if (local >= 0.8 + k * iv(p.ringIntervalSec) && !S.fired.has('p3b-' + k)) {
            S.fired.add('p3b-' + k);
            const gap = k * p.gapRotateDeg;
            const origin = api.V(api.boss.position.x, api.boss.position.y + 10, api.boss.position.z);
            for (let i = 0; i < 32; i++) {
              const ang = i / 32 * 360;
              const d0 = Math.abs(((ang - gap + 540) % 360) - 180);
              const d1 = Math.abs(((ang - (gap + 180) + 540) % 360) - 180);
              if (d0 < p.gapDeg * 0.5 || d1 < p.gapDeg * 0.5) continue;
              const th = ang * DEG;
              const b = spawn(
                api.V(origin.x + Math.cos(th) * 3, origin.y + Math.sin(th) * 3, api.P.pos.z - 8),
                api.V(Math.cos(th) * spd(p.expandSpeed), Math.sin(th) * spd(p.expandSpeed), 10),
                'red', p.hitRadius,
              );
              if (b) { b.armR = p.collisionEnableRadiusM; b.origin = origin.clone(); b.r = 0; }
            }
          }
        }
      }
    } else if (hpR < 0.1 && t < 15) {
      S.pattern = 'P3-C';
      const local = t - 10.5;
      for (let i = 0; i < 8; i++) {
        if (local >= i * 0.45 && !S.fired.has('p3c' + i)) {
          S.fired.add('p3c' + i);
          const [x, y] = lockMeteor(api.P.pos.x, api.P.pos.y);
          S.hazards.push({ kind: 'meteor', x, y, r: 5, warn: 0.8, hold: 0.35, t: 0, live: false });
          api.audio.emit('SFX_WARN_METEOR');
          api.ui.warn(true);
        }
      }
    } else { S.pattern = 'P3-REST'; clearWarn(); }
  }

  function update(dt, stageT) {
    if (!api.boss || api.victory) { hideFx(); return; }
    S.soft = stageT >= BOSS_BULL_KING.softLimit.atSec;
    if (S.p2Extend > 0) {
      S.p2Extend -= dt;
      updateHazards(dt);
      drawHazards(stageT);
      if (S.p2Extend <= 0) api.setPhase(2);
      return;
    }
    if (api.phaseLock > 0) { updateHazards(dt); drawHazards(stageT); return; }
    if (S.stagger > 0) {
      S.stagger -= dt;
      updateHazards(dt);
      drawHazards(stageT);
      if (S.stagger <= 0 && S.resumeAt != null) {
        S.loopT = S.resumeAt;
        S.fired.clear();
        S.resumeAt = null;
        S.charge = null;
        clearWarn();
      }
      return;
    }
    tickPattern(dt);
    updateHazards(dt);
    drawHazards(stageT);
  }

  return {
    state: S,
    reset,
    update,
    onShoulderBreak,
    requestPhase,
    get charging() { return !!(S.charge && S.charge.live && !S.charge.done); },
    clearHazards() {
      S.hazards.length = 0; S.charge = null; S.breath = null;
      hideFx(); api.ui.warn(false);
    },
    dispose() {
      api.scene.remove(root);
      for (const m of pool) m.material?.dispose?.();
      pillarGeo.dispose(); boxGeo.dispose(); ringGeo.dispose();
      warnMat.dispose(); liveMat.dispose(); goldMat.dispose();
    },
  };
}
