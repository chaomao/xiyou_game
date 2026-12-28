import * as THREE from 'three';
import { clamp, damp, dampV, dirOf, face, HITBOX, GRAZE } from './kit.js';
import { HEROES, createHero, updateHero, setHeroHit } from '../actor/heroes.js';
import { buildBoss, setFoeHit } from '../actor/foes.js';
import { createFoeBatch, FOE_STATS } from '../actor/foe-batch.js';
import { pbr, glow } from '../gfx/engine.js';
import { STAGE1, BOSS_HP, HERO_COMBAT, SCORE, comboMultiplier, timeBonus } from './stage1-balance.config.js';
import { WAVES, pathPoint, pathLength } from './waves.js';
import { disposeTree } from './dispose.js';
import { DODGE_ROLL, HITSTOP_MS, INPUT_BUFFER_MS } from './rig-camera.config.js';
import { createBossFight } from './boss-fight.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createPlay(W) {
  const P = {
    pos: V(0, 16, 30), vel: V(), yaw: 0, pit: 0, bank: 0,
    lives: 3, power: 1, bombs: 3, score: 0, rank: 1, combo: 0, comboT: 0, comboMax: 0, comboMulMax: 1, graze: 0, armor: 0,
    chargeMeter: 0, noHit: true, usedBomb: false, bossT0: 0, focus: false,
    charge: 0, charging: false, fireCd: 0, meleeCd: 0, dodgeCd: 0, dodgeT: 0, inv: 0,
    stun: 0, hit: 0, alive: true, hero: 'wukong', god: false, qaHold: false,
    shield: 0, bajieGuard: 0,
  };

  let heroMesh = null;
  const foes = [];
  const foeBatch = createFoeBatch(W.scene);
  const pickups = [];
  const coins = [];
  const familiars = [];
  let boss = null;
  let stageT = 0;
  let spawnI = 0;
  let bossOn = false;
  let phaseLock = 0;
  let slow = 1;
  let victory = false;

  const pickupGeo = new THREE.OctahedronGeometry(0.38, 0);
  const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16);
  const pMat = pbr({ alb: '#7dd3fc', metal: 0.4, rough: 0.25, emi: '#38bdf8', emiK: 1.6, bump: 0.05 });
  const bMat = pbr({ alb: '#f0c14a', metal: 0.7, rough: 0.28, emi: '#ffb703', emiK: 1.2, bump: 0.05 });
  const cMat = pbr({ alb: '#e9c37a', metal: 0.92, rough: 0.22, emi: '#ffd166', emiK: 1.35, bump: 0.04, paint: 5 });

  const waves = WAVES;
  const fired = new Set();
  const keepShared = new Set([pickupGeo, coinGeo, pMat, bMat, cMat]);
  let bombClearT = 0;
  const inputBuf = { melee: 0, dodge: 0, bomb: 0, fire: false, release: false };
  let bombSlowT = 0;
  let fight = null;

  function spec() {
    const base = HEROES.find(h => h.id === P.hero) || HEROES[0];
    return { ...base, ...(HERO_COMBAT[P.hero] || HERO_COMBAT.wukong) };
  }
  function bumpCombo() {
    P.combo++;
    P.comboT = SCORE.comboBreakSec;
    P.comboMax = Math.max(P.comboMax, P.combo);
    P.comboMulMax = Math.max(P.comboMulMax, comboMultiplier(P.combo));
  }
  function addScore(n) { P.score += n; }

  function setHero(id) {
    P.hero = id;
    if (heroMesh) { W.scene.remove(heroMesh); disposeTree(heroMesh, keepShared); }
    heroMesh = createHero(id);
    heroMesh.scale.setScalar(1.52);
    W.scene.add(heroMesh);
    rebuildFamiliars();
  }

  function rebuildFamiliars() {
    for (const f of familiars) { W.scene.remove(f.mesh); disposeTree(f.mesh, keepShared); }
    familiars.length = 0;
    if (P.power < 2) return;
    const n = P.hero === 'wujing' ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Group();
      const col = { wukong: '#ffd27a', bajie: '#c084fc', wujing: '#2dd4bf', longma: '#7dd3fc' }[P.hero];
      const m = new THREE.Mesh(new THREE.SphereGeometry(P.hero === 'bajie' ? 0.28 : 0.18, 12, 10), glow({ col, k: 2.2 }));
      mesh.add(m);
      if (P.hero === 'wukong') {
        const gold = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.16, 4, 8), glow({ col: '#ffd27a', k: 1.15 }));
        const cape = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 6), glow({ col: '#c4281c', k: 0.7 }));
        cape.position.set(0, -0.02, 0.06); cape.rotation.x = Math.PI;
        mesh.add(gold, cape);
      }
      W.scene.add(mesh);
      familiars.push({ mesh, cd: 0.2 * i, i });
    }
  }

  function spawnFoe(kind, x, y, z, unit = null) {
    const mesh = new THREE.Group();
    mesh.position.set(x, y, z);
    if (kind === 'crow') {
      mesh.userData.wingL = { rotation: { z: 0.4 } };
      mesh.userData.wingR = { rotation: { z: -0.4 } };
    }
    const u = FOE_STATS[kind];
    const origin = unit ? unit.origin : null;
    foes.push({
      mesh, kind, pos: mesh.position, hp: u.hp, max: u.hp, r: u.r, score: u.score,
      alive: true, dying: 0, dissolve: 0, slot: -1, t: Math.random() * 6, fire: (unit?.delay || 0) + 0.4, tell: 0, hit: 0,
      unit, origin, uPath: unit?.u0 || 0, pathLen: unit?.path ? pathLength(unit.path) : 8,
      shot: unit?.shot, meleeKill: false, pearl: !!unit?.pearl, bombDrop: !!unit?.bombDrop,
      tag: unit?.tag, spin: unit?.spin || 1, wave: unit?.wave, shotsLeft: unit?.kind === 'crow' && unit?.interval >= 8 ? 1 : 99,
      holdT: 0, laserGap: 0,
    });
    foeBatch.alloc(foes[foes.length - 1]);
  }

  function spawnPickup(pos, type) {
    const mesh = new THREE.Mesh(type === 'coin' ? coinGeo : pickupGeo, type === 'B' ? bMat : type === 'coin' ? cMat : pMat);
    mesh.position.copy(pos);
    W.scene.add(mesh);
    (type === 'coin' ? coins : pickups).push({ mesh, pos: mesh.position, type, t: 0, vel: V((Math.random() - 0.5) * 4, 3, (Math.random() - 0.5) * 4), base: 0, mul: 1 });
  }

  function startBoss() {
    bossOn = true;
    boss = buildBoss();
    boss.position.set(0, 8, P.pos.z - 56);
    W.scene.add(boss);
    const max = BOSS_HP.total;
    boss.userData.hp = max; boss.userData.maxHp = max; boss.userData.phase = 1;
    boss.userData.intro = BOSS_HP.introSec;
    P.bossT0 = stageT;
    phaseLock = BOSS_HP.introSec;
    W.ui.phase('平天大圣 · 牛魔王', 1.6);
    W.audio.setMusicState('BOSS_INTRO');
    W.audio.emit('SFX_BOSS_INTRO_ROAR');
    fight?.reset(1);
  }

  function setPhase(ph) {
    const u = boss.userData;
    u.phase = ph;
    u.p1.visible = ph === 1;
    u.p2.visible = ph === 2;
    u.p3.visible = ph === 3;
    if (ph > 1) {
      if (u.shL) { u.shL.visible = false; u.shL.userData.hp = 0; }
      if (u.shR) { u.shR.visible = false; u.shR.userData.hp = 0; }
    }
    phaseLock = ph === 2 ? BOSS_HP.transformP2Sec : BOSS_HP.transformP3Sec;
    W.vfx.clearEnemyBullets();
    W.world.setMood(ph === 1 ? 0.18 : ph === 2 ? 0.82 : 1.0);
    if (ph === 3 && u.white?.userData?.pbr?.uCrackK) {
      u.white.userData.pbr.uCrackK.value = 0;
      u.crackT = 0;
    }
    W.ui.phase(ph === 2 ? '烈焰魔尊 · 现' : '太古白牛 · 真身降临', ph === 2 ? 1.6 : 2.0);
    W.audio.emit(ph === 2 ? 'SFX_BOSS_TRANSFORM_P2' : 'SFX_BOSS_TRANSFORM_P3');
    W.rig.shake = 1;
    fight?.reset(ph);
  }

  function dropPower(stun) {
    P.noHit = false;
    P.combo = 0; P.comboT = 0;
    const dropped = P.power > 1;
    if (dropped) P.power -= 1;
    else if (P.lives > 0) { P.lives -= 1; P.inv = Math.max(P.inv, 2.0); }
    else {
      P.alive = false; P.lives = 0;
      W.audio.emit('SFX_PLAYER_DEATH'); W.audio.setMusicState('DEFEAT', true);
      return;
    }
    rebuildFamiliars();
    if (P.inv < 2) P.inv = Math.max(P.inv, 1.0);
    P.hit = 1; P.stun = stun ? 0.55 : 0.28;
    if (dropped) {
      spawnPickup(P.pos.clone().add(V(0, 0, 6)), 'drop');
      const last = pickups[pickups.length - 1];
      if (last) last.vel.set((Math.random() - 0.5) * 2, 2.2, 10);
    }
    W.audio.emit('SFX_PLAYER_HIT');
    W.audio.emit('SFX_ORB_DROP');
    W.audio.stopCombatLoops();
    W.rig.shake = stun ? 0.45 : 0.7;
    W.engine.grade.uHitFlash.value.set(1, 0.3, 0.15, 0.45);
    W.ui.hitFlash();
    W.camRig?.add('playerHit');
  }

  function hurtPlayer(kind) {
    if (P.inv > 0 || P.god || !P.alive) return;
    if (P.hero === 'bajie' && P.bajieGuard <= 0 && kind === 'bullet') {
      P.bajieGuard = 45; P.inv = 0.6; P.noHit = false; W.vfx.doBomb(P.pos); W.audio.emit('SFX_PLAYER_SHIELD_TIANPENG'); return;
    }
    dropPower(false);
  }

  function ramFoe(f) {
    if (P.stun > 0 || P.inv > 0 || P.god) return;
    if (P.hero === 'bajie' && P.bajieGuard <= 0) {
      P.bajieGuard = 45; P.inv = 0.6; P.noHit = false; W.vfx.doBomb(P.pos); W.audio.emit('SFX_PLAYER_SHIELD_TIANPENG'); return;
    }
    dropPower(true);
    P.vel.add(P.pos.clone().sub(f.pos).normalize().multiplyScalar(18));
  }

  function settleWin() {
    if (P.settled) return;
    P.settled = true;
    addScore(SCORE.kill.boss);
    addScore(P.lives * SCORE.lifeRemain);
    addScore(P.bombs * SCORE.bombRemain);
    if (P.noHit) addScore(SCORE.noHitClear);
    const ttk = Math.max(0, stageT - (P.bossT0 || 135));
    addScore(timeBonus(ttk));
  }

  function tickGuarantees() {
    const once = (key, at, fn) => {
      if (stageT >= at && !fired.has(key)) { fired.add(key); fn(); }
    };
    const leaveFurnace = (wave, dropPearl) => {
      for (const f of foes) {
        if (!f.alive || f.kind !== 'furnace' || f.wave !== wave) continue;
        if (dropPearl) spawnPickup(f.pos.clone(), 'P');
        f.alive = false; f.dying = 0.4;
      }
    };
    once('A5', 42, () => leaveFurnace('A5', true));
    once('B3mark', 68, () => {
      const oxen = foes.filter(f => f.alive && f.wave === 'B3' && f.kind === 'ox');
      if (oxen.length) oxen[0].pearl = true;
    });
    once('B3drop', 70, () => {
      if (!fired.has('B3pearl') && !foes.some(f => f.wave === 'B3' && f.kind === 'ox' && (f.alive || f.dying > 0))) {
        spawnPickup(V(P.pos.x, 20, P.pos.z - 80), 'P');
        fired.add('B3pearl');
      }
    });
    once('B4', 84, () => leaveFurnace('B4', true));
    once('B6catch', 92, () => {
      if (P.power < 3) spawnPickup(P.pos.clone().add(V(0, 2, -18)), 'P');
    });
    once('B6', 100, () => leaveFurnace('B6', true));
    once('C3bomb', 128, () => {
      const live = foes.some(f => f.alive && f.wave === 'C3' && f.kind === 'furnace');
      if (live && !fired.has('C3bombDrop')) {
        spawnPickup(V(P.pos.x, 22, P.pos.z - 78), 'B');
        fired.add('C3bombDrop');
      }
    });
    once('C4pull', 135, () => {
      for (const p of pickups) if (!p.dead && p.type === 'B') p.pos.copy(P.pos);
    });
  }

  function killFoe(f) {
    if (f.dying) return;
    f.dying = f.kind === 'crow' ? 0.35 : f.kind === 'ox' ? 0.55 : f.kind === 'lantern' ? 0.5 : 0.9;
    f.alive = false;
    if (f.pearl || f.tag === 'pearl') fired.add(f.wave === 'B3' ? 'B3pearl' : f.wave + 'pearl');
    if (f.bombDrop) fired.add('C3bombDrop');
    W.vfx.spark(f.pos, f.kind === 'crow' ? 24 : 14);
    W.audio.emit(f.kind === 'crow' ? 'SFX_KILL_FIRE_CROW' : f.kind === 'ox' ? 'SFX_KILL_BULL_SOLDIER' : f.kind === 'furnace' ? 'SFX_KILL_FURNACE' : 'SFX_KILL_LANTERN');
    const mul = comboMultiplier(P.combo);
    const melee = !!f.meleeKill;
    addScore((SCORE.kill[f.kind] || f.score) * mul);
    bumpCombo();
    if (melee) {
      spawnPickup(f.pos, 'coin');
      const coin = coins[coins.length - 1];
      if (coin) { coin.base = SCORE.kill[f.kind] || f.score; coin.mul = mul; }
    }
    if (f.pearl || (f.kind === 'ox' && melee) || f.tag === 'pearl') spawnPickup(f.pos, 'P');
    if (f.bombDrop) spawnPickup(f.pos, 'B');
  }

  function fireShot() {
    const s = spec();
    const dir = dirOf(P.yaw, P.pit);
    const origin = P.pos.clone().addScaledVector(dir, 1.4);
    const rate = s.fireRate;
    const shots = (s.shots && s.shots[P.power]) || [s.dmg || 18];
    const fan = ((s.spread && s.spread[P.power]) || 8) * Math.PI / 180;
    const n = shots.length;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i - (n - 1) / 2) * (fan / Math.max(1, n - 1));
      const d = dir.clone().applyAxisAngle(V(0, 1, 0), a);
      let home = null;
      if (P.hero === 'longma') home = nearestFoe(origin);
      const b = W.vfx.spawnPlayer(origin, d.multiplyScalar(P.hero === 'wujing' ? 78 : 62), P.hero, shots[i], home);
      if (b) { b.pierce = s.pierce || 0; b.splash = s.splash ? s.splash[P.power] : 0; }
    }
    if (s.extra && s.extra[P.power]) {
      const home = nearestFoe(origin);
      W.vfx.spawnPlayer(origin, dir.clone().multiplyScalar(70), P.hero, s.extra[P.power], home);
    }
    W.audio.emit({ wukong: 'SFX_SHOT_WUKONG', bajie: 'SFX_SHOT_BAJIE', wujing: 'SFX_SHOT_SHASENG', longma: 'SFX_SHOT_BAILONG' }[P.hero]);
    P.fireCd = 1 / rate;
  }

  function nearestFoe(from) {
    let best = null, bd = 1e9;
    for (const f of foes) if (f.alive) { const d = f.pos.distanceToSquared(from); if (d < bd) { bd = d; best = f; } }
    if (bossOn && boss) return { pos: boss.position, alive: true };
    return best;
  }

  function doMelee() {
    if (P.meleeCd > 0) return;
    P.meleeCd = 0.8;
    const s = spec();
    const dir = dirOf(P.yaw, P.pit);
    W.vfx.doSlash(P.pos, dir, P.hero);
    W.audio.emit({ wukong: 'SFX_MELEE_WUKONG', bajie: 'SFX_MELEE_BAJIE', wujing: 'SFX_MELEE_SHASENG', longma: 'SFX_MELEE_BAILONG' }[P.hero], { hero: P.hero });
    W.hitstop = Math.max(W.hitstop || 0, HITSTOP_MS.melee / 1000);
    W.rig.shake = 0.35;
    const melee = s.melee || { damage: 140, radius: 8, arcDeg: 180 };
    const reach = melee.radius;
    const arc = Math.cos((melee.arcDeg || 180) * 0.5 * Math.PI / 180);
    if (P.hero === 'longma') P.pos.addScaledVector(dir, melee.dash || 6);
    W.meleeCam = 0.28;
    for (const f of foes) {
      if (!f.alive) continue;
      const d = f.pos.clone().sub(P.pos);
      if (d.length() < reach + f.r && (melee.arcDeg >= 360 || d.normalize().dot(dir) > arc)) {
        const md = melee.damage;
        f.hp -= md;
        f.hit = 1;
        W.vfx.spark(f.pos, 10);
        W.hitstop = HITSTOP_MS.melee / 1000;
        W.hitFoe = f;
        W.camRig?.add('meleeHit');
        if (f.hp <= 0) { f.meleeKill = true; killFoe(f); }
      }
    }
    for (const b of W.vfx.eBullets) {
      if (!b.alive) continue;
      if (b.pos.distanceTo(P.pos) < (P.hero === 'wujing' ? 6.5 : 5) && b.kind !== 'laser') {
        b.alive = false; W.vfx.spark(b.pos, 2); W.audio.emit('SFX_MELEE_CLEAR_BULLET');
      }
    }
    if (bossOn && boss && boss.position.distanceTo(P.pos) < 16) damageBoss(melee.damage, true);
    if (P.hero === 'longma') P.dodgeCd *= 0.6;
  }

  function releaseCharge(lv) {
    const dir = dirOf(P.yaw, P.pit);
    W.audio.emit('SFX_CHARGE_RELEASE_' + ({ wukong: 'WUKONG', bajie: 'BAJIE', wujing: 'SHASENG', longma: 'BAILONG' }[P.hero]), { hero: P.hero, lv });
    W.hitstop = lv > 1 && bossOn ? HITSTOP_MS.chargeLv2Boss / 1000 : 0.04;
    W.rig.shake = lv > 1 ? 0.8 : 0.45;
    const ch = spec().charge || { lv1: 320, lv2: 680 };
    let dmg = lv > 1 ? ch.lv2 : ch.lv1;
    if ((P.chargeMeter || 0) >= 100) { dmg *= 1.15; P.chargeMeter = 0; }
    const to = P.pos.clone().addScaledVector(dir, lv > 1 ? 55 : 42);
    W.vfx.doBeam(P.pos, to, P.hero);
    for (const f of foes) {
      if (!f.alive) continue;
      const w = f.pos.clone().sub(P.pos);
      const t = clamp(w.dot(dir), 0, 60);
      const proj = P.pos.clone().addScaledVector(dir, t);
      if (proj.distanceTo(f.pos) < (P.hero === 'bajie' ? 6 : 3.2) + f.r) {
        f.hp -= dmg; f.hit = 1; if (f.hp <= 0) killFoe(f);
      }
    }
    if (bossOn) damageBoss(dmg * 0.55, false);
    if (P.hero === 'wujing') {
      for (const b of W.vfx.eBullets) if (b.alive && b.pos.distanceTo(P.pos) < 8) b.alive = false;
    }
  }

  function doBomb() {
    if (P.bombs <= 0) { W.audio.emit('UI_ERROR'); return; }
    P.bombs--;
    P.usedBomb = true;
    const bomb = spec().bomb || { damage: 1800, invuln: 2.5 };
    P.inv = bomb.invuln || 2.5;
    bombClearT = bomb.clearSec || 0;
    bombSlowT = 8 / 60;
    P.inv = bomb.invuln || 2.5;
    W.bombCam = 2.5;
    W.camRig?.beginBomb();
    W.vfx.doBomb(P.pos);
    W.audio.emit('SFX_BOMB_CLEAR');
    W.audio.emit({ wukong: 'SFX_BOMB_WUKONG', bajie: 'SFX_BOMB_BAJIE', wujing: 'SFX_BOMB_SHASENG', longma: 'SFX_BOMB_BAILONG' }[P.hero]);
    W.ui.cutin(P.hero, innerWidth * 0.5);
    W.engine.grade.uHitFlash.value.set(1, 0.85, 0.4, 0.22);
    W.rig.shake = 1;
    const dmg = bomb.damage;
    for (const f of foes) if (f.alive) { f.hp -= dmg; if (f.hp <= 0) killFoe(f); else f.hit = 1; }
    if (bossOn) damageBoss(dmg, false);
    fight?.clearHazards();
  }

  function damageShoulder(sh, dmg, melee) {
    if (!sh || sh.userData.hp <= 0) return false;
    sh.userData.hp -= dmg * (melee && P.hero === 'bajie' ? 1.5 : 1);
    setFoeHit(sh, 1);
    if (sh.userData.hp <= 0) {
      sh.visible = false; P.score += SCORE.armorBreak;
      spawnPickup(boss.position.clone().add(V(0, 4, 2)), 'P');
      if (P.bombs < 5) spawnPickup(boss.position.clone().add(V(1.5, 4, 2)), 'B');
      else addScore(SCORE.bombRemain);
      P.armor++; W.ui.call('破甲', 0.7);
      W.audio.emit(sh === boss.userData.shL ? 'SFX_BOSS_ARMOR_BREAK_L' : 'SFX_BOSS_ARMOR_BREAK_R');
      fight?.onShoulderBreak(sh === boss.userData.shL ? 'L' : 'R');
      W.hitstop = HITSTOP_MS.armorBreak / 1000; W.camRig?.add('armorBreak');
    } else if (!sh.userData.cracked && sh.userData.hp < sh.userData.max * 0.5) {
      sh.userData.cracked = true; W.audio.emit('SFX_BOSS_ARMOR_CRACK', { pan: sh === boss.userData.shL ? -0.5 : 0.5 });
    }
    return true;
  }

  function tryShoulderHit(pos, dmg, melee, reach) {
    if (!boss || boss.userData.phase !== 1) return false;
    for (const sh of [boss.userData.shL, boss.userData.shR]) {
      if (!sh || !sh.visible || sh.userData.hp <= 0) continue;
      if (pos.distanceTo(sh.getWorldPosition(V())) < reach) return damageShoulder(sh, dmg, melee);
    }
    return false;
  }

  function damageBoss(dmg, melee) {
    if (!boss || phaseLock > 0) return;
    const u = boss.userData;
    if (melee && tryShoulderHit(P.pos, dmg, true, 18)) return;
    u.hp -= dmg;
    setFoeHit(boss, 1);
    W.vfx.spark(boss.position.clone().add(V(0, 6, 4)), 8);
    const r = u.hp / u.maxHp;
    if (u.phase === 1 && r <= 0.65) { if (!fight || fight.requestPhase(2)) setPhase(2); }
    else if (u.phase === 2 && r <= 0.30) setPhase(3);
    if (u.hp <= 0) {
      u.hp = 0; victory = true; slow = 0.25;
      fight?.clearHazards();
      settleWin();
      W.vfx.doBomb(boss.position); W.audio.emit('SFX_BOSS_KILL'); W.ui.phase('绝杀', 1.2);
      W.audio.setMusicState('VICTORY');
    }
  }

  function bossFire(dt) {
    fight?.update(dt, stageT);
  }

  function foeAI(f, dt) {
    f.t += dt; f.hit = Math.max(0, f.hit - dt * 20);
    if (f.dying > 0) {
      f.dying -= dt;
      const dur = f.kind === 'crow' ? 0.35 : f.kind === 'ox' ? 0.55 : f.kind === 'lantern' ? 0.5 : 0.9;
      f.dissolve = (1 - Math.max(0, f.dying) / dur) * 1.15;
      if (f.dying <= 0) { foeBatch.release(f); }
      return;
    }
    if (!f.alive) return;
    const rank = P.rank;
    const onPath = !!(f.unit && f.origin && f.unit.path);
    if (onPath) {
      const hold = !!f.unit.hold || f.kind === 'ox' || f.kind === 'lantern' || f.kind === 'furnace';
      if (f.uPath < 1) f.uPath = Math.min(1, f.uPath + dt * (f.unit.speed || 20) / f.pathLen);
      else if (hold) f.holdT += dt;
      const p = pathPoint(f.unit.path, f.uPath);
      f.pos.set(f.origin.x + p[0], p[1], f.origin.z + p[2]);
      if (f.kind === 'lantern') {
        const r = f.unit.orbit || 9;
        f.pos.x += Math.cos(f.t * 0.7) * r;
        f.pos.z += Math.sin(f.t * 0.7) * r * 0.35;
      }
      if (f.kind === 'ox' && f.holdT > (f.unit.hover || 5.5)) f.pos.x += Math.sign(f.pos.x - f.origin.x || 1) * 16 * dt;
      if (!hold && f.uPath >= 1) { f.alive = false; foeBatch.release(f); return; }
    }
    if (f.kind === 'crow') {
      if (!onPath) {
        f.pos.x += Math.sin(f.t * 2.2) * 10 * dt;
        f.pos.z += 10 * dt;
      }
      f.mesh.rotation.z = Math.sin(f.t * 8) * 0.3;
      f.mesh.userData.wingL.rotation.z = 0.4 + Math.sin(f.t * 14) * 0.5;
      f.mesh.userData.wingR.rotation.z = -0.4 - Math.sin(f.t * 14) * 0.5;
      f.fire -= dt;
      const relZ = f.origin ? f.pos.z - f.origin.z : -90;
      if (f.fire <= 0 && f.shotsLeft > 0 && relZ > -100) {
        f.fire = f.unit?.interval || 1.6; f.shotsLeft--;
        const d = P.pos.clone().sub(f.pos).normalize();
        W.vfx.spawnEnemy(f.pos, d.multiplyScalar(f.shot || 24), 'red');
      }
    } else if (f.kind === 'ox') {
      if (!onPath) f.pos.lerp(V(f.pos.x, 14, P.pos.z - 22), 1 - Math.exp(-0.6 * dt));
      f.fire -= dt;
      if (f.fire <= 0) {
        f.fire = f.unit?.interval || 1.8;
        const dir = P.pos.clone().sub(f.pos).normalize();
        for (const a of [-0.24, 0, 0.24]) W.vfx.spawnEnemy(f.pos, dir.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(f.shot || 27), 'red');
      }
    } else if (f.kind === 'furnace') {
      f.mesh.rotation.y += dt * 0.8 * (f.spin || 1);
      if (!onPath) f.pos.z = damp(f.pos.z, P.pos.z - 28, 0.5, dt);
      f.fire -= dt;
      if (f.fire <= 0) {
        f.fire = f.unit?.interval || 0.22;
        const a = f.t * 3 * (f.spin || 1);
        W.vfx.spawnEnemy(f.pos, V(Math.cos(a), 0.1, Math.sin(a)).multiplyScalar(f.shot || 23), 'purple');
      }
      f.tell = (f.tell || 0) + dt;
      const warnNeed = f.unit?.warn || 1.0;
      if (f.tell > 3.2) {
        f.warn = warnNeed; f.tell = 0; W.audio.emit('SFX_WARN_FURNACE_LASER', { dur: warnNeed });
      }
      if (f.warn > 0) {
        f.warn -= dt; W.vfx.telegraph(f.pos, P.pos, true); W.ui.warn(true);
        if (f.warn <= 0) {
          W.vfx.telegraph(f.pos, P.pos, false); W.ui.warn(false);
          W.vfx.doBeam(f.pos, P.pos, 'bajie');
          if (P.inv <= 0 && P.pos.distanceTo(f.pos) < 36) hurtPlayer('bullet');
        }
      }
    } else if (f.kind === 'lantern') {
      if (!onPath) {
        f.pos.y = 22 + Math.sin(f.t) * 3;
        f.pos.x += Math.sin(f.t * 0.7) * 6 * dt;
      }
      f.fire -= dt;
      if (f.fire <= 0) {
        f.warn = 0.7; f.fire = 2.4; W.audio.emit('SFX_WARN_LANTERN');
      }
      if (f.warn > 0) {
        f.warn -= dt; W.ui.warn(true);
        if (f.warn <= 0) {
          W.ui.warn(false);
          const d = P.pos.clone().sub(f.pos).normalize();
          for (let i = 0; i < 3; i++) W.vfx.spawnEnemy(f.pos, d.clone().multiplyScalar(f.shot || 54), 'cyan', 0.28);
        }
      }
    }
    f.mesh.position.copy(f.pos);
    if (f.pos.z > P.pos.z + 30) { f.alive = false; foeBatch.release(f); }
  }

  const api = {
    P, foes, get heroMesh() { return heroMesh; }, get boss() { return boss; },
    get victory() { return victory; }, get stageT() { return stageT; }, get slow() { return slow; },
    start(heroId) {
      P.hero = heroId; P.pos.set(0, 16, 30); P.vel.set(0, 0, -18); P.yaw = 0; P.pit = 0;
      P.lives = 3; P.power = 1; P.bombs = 3; P.score = 0; P.rank = 1; P.combo = 0; P.comboMax = 0; P.comboMulMax = 1; P.graze = 0; P.armor = 0;
      P.charge = 0; P.chargeMeter = 0; P.alive = true; P.inv = 1; P.stun = 0; P.god = false;
      P.noHit = true; P.usedBomb = false; P.bossT0 = 0; P.focus = false; P.settled = false; P.bajieGuard = 0; P.qaChargeHold = false; P.qaHold = false;
      stageT = 0; spawnI = 0; bossOn = false; victory = false; slow = 1; phaseLock = 0; bombClearT = 0; bombSlowT = 0;
      W.hitstop = 0; W.hitFoe = null; W.audio.reset?.();
      fired.clear();
      foeBatch.clear(); foes.length = 0;
      for (const p of pickups) W.scene.remove(p.mesh); pickups.length = 0;
      for (const c of coins) W.scene.remove(c.mesh); coins.length = 0;
      if (boss) { W.scene.remove(boss); disposeTree(boss, keepShared); boss = null; }
      for (const fm of familiars) { W.scene.remove(fm.mesh); disposeTree(fm.mesh, keepShared); } familiars.length = 0;
      fight?.clearHazards();
      fight?.reset(1);
      W.vfx.reset();
      setHero(heroId);
      W.world.setMood(0);
      W.audio.setMusicState('CRUISE_ENTRY', true);
      W.audio.startAmbient();
      W.ui.call('入山云海');
    },
    stats() {
      return { score: P.score, lives: P.lives, bombs: P.bombs, graze: P.graze, combo: P.comboMax, comboMul: P.comboMulMax, armor: P.armor, time: stageT, rank: P.rank, noHit: P.noHit, usedBomb: P.usedBomb, flawless: !!(victory && P.noHit && !P.usedBomb && P.armor >= 2 && P.score >= 330000) };
    },
    qaCombat() {
      api.start(P.hero);
      P.power = 3; rebuildFamiliars();
      P.pos.set(0, 16, -70); P.inv = 0;
      spawnFoe('crow', -6, 16, -108); spawnFoe('crow', 6, 18, -116);
      spawnFoe('ox', 0, 14, -128); spawnFoe('lantern', 10, 22, -122);
      spawnFoe('furnace', -12, 15, -136);
      for (let i = 0; i < 86; i++) {
        const kind = i % 7 === 0 ? 'cyan' : i % 5 === 0 ? 'boss' : i % 3 === 0 ? 'purple' : 'red';
        W.vfx.spawnEnemy(V((Math.random() - 0.5) * 22, 12 + Math.random() * 10, -92 - Math.random() * 28), V((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, 6), kind);
      }
      for (let i = 0; i < 12; i++) W.vfx.spawnPlayer(P.pos.clone().add(V((i - 6) * 0.4, 0.2, -2)), V((i - 6) * 0.4, 0, -40), P.hero, 18);
    },
    qaCharge() {
      api.qaCombat();
      P.charge = 1.2; P.charging = true; P.qaChargeHold = true;
      W.vfx.showCharge(P.pos, 1, P.hero);
    },
    qaBomb() {
      api.qaCombat();
      doBomb();
      bombClearT = 0;
      for (let i = 0; i < 48; i++) {
        const kind = i % 7 === 0 ? 'cyan' : i % 5 === 0 ? 'boss' : i % 3 === 0 ? 'purple' : 'red';
        W.vfx.spawnEnemy(V((Math.random() - 0.5) * 22, 12 + Math.random() * 10, P.pos.z - 18 - Math.random() * 22), V((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 4), kind);
      }
    },
    triggerBomb() { doBomb(); },
    qaBoss(phase = 1) {
      api.start(P.hero);
      P.power = 4; rebuildFamiliars(); P.god = true;
      P.pos.set(0, phase >= 3 ? 14 : 16, -1100); P.inv = 0; P.vel.set(0, 0, 0); P.qaHold = true;
      startBoss();
      if (phase >= 2) { boss.userData.hp = boss.userData.maxHp * 0.6; setPhase(2); phaseLock = 0; W.audio.setMusicState('BOSS_P2', true); }
      if (phase >= 3) { boss.userData.hp = boss.userData.maxHp * 0.22; setPhase(3); phaseLock = 0; W.audio.setMusicState('BOSS_P3', true); }
      if (phase === 1) { phaseLock = 0; W.audio.setMusicState('BOSS_P1', true); }
      fight?.reset(phase);
      boss.position.set(0, phase === 3 ? 6.2 : 9.2, P.pos.z - (phase === 3 ? 64 : 56));
    },
    update(dt, I) {
      if (!P.alive) return;
      if (victory) { slow = damp(slow, 0.2, 2, dt); }
      const rawDt = dt;
      if (bombSlowT > 0) bombSlowT = Math.max(0, bombSlowT - rawDt);
      else if (!victory) slow = damp(slow, 1, 8, rawDt);
      const bombSlow = bombSlowT > 0;
      if (bombSlow) slow = 0.25;
      if (victory) dt *= slow;
      const frozen = (W.hitstop || 0) > 0;
      if (frozen) W.hitstop = Math.max(0, W.hitstop - rawDt);
      if (!frozen) stageT += dt;
      const foeDt = frozen ? rawDt * 0.15 : (bombSlow ? rawDt * 0.25 : dt);
      if (I.melee) inputBuf.melee = INPUT_BUFFER_MS / 1000;
      if (I.dodge) inputBuf.dodge = INPUT_BUFFER_MS / 1000;
      if (I.bomb) inputBuf.bomb = INPUT_BUFFER_MS / 1000;
      inputBuf.melee = Math.max(0, inputBuf.melee - rawDt);
      inputBuf.dodge = Math.max(0, inputBuf.dodge - rawDt);
      inputBuf.bomb = Math.max(0, inputBuf.bomb - rawDt);
      if (!bossOn && stageT >= 45 && stageT < 45.05) W.audio.setMusicState('SKIRMISH_CANYON');
      if (!bossOn && stageT >= 100 && stageT < 100.05) W.audio.setMusicState('BOSS_INTRO');
      P.rank = clamp(1 + Math.floor(stageT / 18) + (P.power - 1), 1, 8);
      if (P.hero === 'bajie') P.bajieGuard -= dt;

      // flight. 标杆关不设独立聚焦键，蓄力也不改移速。
      const s = spec();
      P.focus = false;
      const spd = s.speed * (P.stun > 0 ? 0.35 : 1);
      if (!frozen) { P.yaw -= I.dx; P.pit = clamp(P.pit - I.dy, -1.15, 1.15); }
      const dir = dirOf(P.yaw, P.pit);
      const right = V().crossVectors(dir, V(0, 1, 0)).normalize();
      const released = !I.fwd && !I.side && !I.up;
      const cruise = V().addScaledVector(dir, 0.55 * spd);
      const want = released ? cruise : V()
        .addScaledVector(dir, (0.55 + Math.max(0, I.fwd) * 0.45) * spd)
        .addScaledVector(right, I.side * spd * 0.72)
        .add(V(0, (I.up || 0) * spd * 0.55, 0));
      if (!released && I.fwd < 0) want.addScaledVector(dir, I.fwd * spd * 0.4);
      const dampK = P.hero === 'wujing' ? 18 : 14;
      if (!frozen && !P.qaHold) dampV(P.vel, want, released ? 26 : dampK, dt);
      P.cruise = cruise;
      if ((I.dodge || (!frozen && inputBuf.dodge > 0)) && P.dodgeCd <= 0 && P.stun <= 0 && !frozen) {
        P.dodgeCd = DODGE_ROLL.cdSec; P.dodgeT = DODGE_ROLL.visualSec; P.inv = Math.max(P.inv, DODGE_ROLL.invulnSec);
        P.dodgeSide = I.side >= 0 ? -1 : 1;
        P.vel.addScaledVector(right, (I.side || 1) * (s.dodgeDist || s.dodge));
        inputBuf.dodge = 0;
        W.audio.emit('SFX_DODGE');
      }
      if (P.dodgeT > 0) P.dodgeT -= rawDt;
      if (!frozen && !P.qaHold) P.pos.addScaledVector(P.vel, dt);
      P.pos.x = clamp(P.pos.x, -54, 54);
      P.pos.y = clamp(P.pos.y, -14, 46);
      if (!frozen && !P.qaHold) P.pos.z -= 6 * dt; // corridor drift
      P.bank = damp(P.bank, -I.side * 0.35, 6, dt);

      // fire / charge. 顿帧冻结攻方，但输入继续采样进缓冲。保险无敌按真实时间走。
      P.inv = Math.max(0, P.inv - rawDt);
      P.stun = Math.max(0, P.stun - rawDt);
      P.dodgeCd = Math.max(0, P.dodgeCd - rawDt);
      if (I.fireReleased) inputBuf.release = true;
      if (P.qaChargeHold) { P.charging = true; P.charge = Math.max(P.charge, 1.2); }
      if (frozen) {
        if (I.fire) inputBuf.fire = true;
      } else if (P.qaChargeHold) {
        W.vfx.showCharge(P.pos, 1, P.hero);
      } else {
        P.fireCd -= dt; P.meleeCd -= dt; P.hit = Math.max(0, P.hit - dt * 3);
        if (I.fire || inputBuf.fire) {
          inputBuf.fire = false;
          if (!P.charging) W.audio.emit('SFX_CHARGE_LOOP', { hero: P.hero });
          P.charging = true; P.charge += dt;
          if (P.charge < 0.45 && P.fireCd <= 0) fireShot();
        }
        if (I.fireReleased || inputBuf.release) {
          inputBuf.release = false;
          if (P.charge >= 1.1) releaseCharge(2);
          else if (P.charge >= 0.45) releaseCharge(1);
          else if (P.charging) W.audio.emit('SFX_CHARGE_CANCEL');
          P.charge = 0; P.charging = false;
        }
        if (!I.fire && !P.charging) P.charge = Math.max(0, P.charge - dt);
        W.vfx.showCharge(P.pos, P.charge >= 0.45 ? clamp(P.charge / 1.1, 0, 1) : 0, P.hero);
        if (I.melee || inputBuf.melee > 0) { doMelee(); inputBuf.melee = 0; }
        if (I.bomb || inputBuf.bomb > 0) { doBomb(); inputBuf.bomb = 0; }
      }

      // spawn waves
      if (!bossOn) {
        while (spawnI < waves.length && stageT >= waves[spawnI].t) {
          const w = waves[spawnI++];
          if (w.t >= 45 && w.t < 48) W.ui.call('熔岩峡谷');
          if (w.t >= 100 && w.t < 105) W.ui.call('芭蕉祭坛');
          const origin = P.pos.clone();
          for (const unit of w.units) {
            const p = pathPoint(unit.path, 0);
            spawnFoe(unit.kind, origin.x + p[0], p[1], origin.z + p[2], { ...unit, origin, wave: w.id });
          }
        }
        if (stageT >= 135) startBoss();
      }
      tickGuarantees();

      for (const f of foes) if (f.alive || f.dying > 0) foeAI(f, f === W.hitFoe && frozen ? 0 : foeDt);

      // familiars
      familiars.forEach((fm, i) => {
        const a = stageT * 1.6 + i * 2.1;
        fm.mesh.position.set(P.pos.x + Math.cos(a) * 1.8, P.pos.y + 0.4 + Math.sin(a * 1.4) * 0.3, P.pos.z + Math.sin(a) * 1.2);
        fm.cd -= dt;
        if (fm.cd <= 0) {
          const fam = s.familiar || { dmg: 12, rate: 4 };
          fm.cd = 1 / Math.max(0.2, fam.rate);
          const tgt = nearestFoe(fm.mesh.position);
          const d = (tgt ? tgt.pos.clone().sub(fm.mesh.position).normalize() : dirOf(P.yaw, P.pit));
          W.vfx.spawnPlayer(fm.mesh.position, d.multiplyScalar(50), P.hero, fam.dmg, tgt);
        }
        if (P.hero === 'wukong') updateHero(fm.mesh.children[1] || fm.mesh, stageT, dt, {});
      });

      // player bullets vs foes/boss
      for (const b of W.vfx.pBullets) {
        if (!b.alive) continue;
        for (const f of foes) {
          if (!f.alive) continue;
          if (b.hitIds?.has(f)) continue;
          if (b.pos.distanceTo(f.pos) < f.r + b.r) {
            f.hp -= b.dmg; f.hit = 1;
            b.hitIds = b.hitIds || new Set(); b.hitIds.add(f);
            W.vfx.spark(b.pos, 6); W.audio.emit('SFX_ENEMY_HIT');
            W.camRig?.add('primaryHit');
            if (b.splash) {
              for (const o of foes) if (o.alive && o !== f && o.pos.distanceTo(f.pos) < 2.5) { o.hp -= b.dmg * b.splash; if (o.hp <= 0) killFoe(o); }
            }
            if (f.hp <= 0) killFoe(f);
            if ((b.pierce || 0) > 0) b.pierce--;
            else { b.alive = false; break; }
          }
        }
        if (b.alive && bossOn && boss) {
          if (tryShoulderHit(b.pos, b.dmg, false, 3.4)) b.alive = false;
          else if (b.pos.distanceTo(boss.position) < (boss.userData.phase === 3 ? 14 : 7)) {
            damageBoss(b.dmg, false); b.alive = false;
          }
        }
      }

      // enemy bullets vs player hitbox / graze
      for (const b of W.vfx.eBullets) {
        if (!b.alive) continue;
        const d = b.pos.distanceTo(P.pos);
        if (b.r <= 0) continue;
        if (d < HITBOX + b.r) { b.alive = false; hurtPlayer('bullet'); }
        else if (d < GRAZE && !b.graze) {
          b.graze = true; P.graze++; P.chargeMeter = Math.min(100, (P.chargeMeter || 0) + 12);
          addScore(SCORE.grazeScoreBase * comboMultiplier(P.combo)); bumpCombo();
          W.vfx.spark(P.pos, 4); W.vfx.grazeFlash(); W.audio.emit('SFX_GRAZE');
        }
      }

      // body collision: drop power, stun, no death
      for (const f of foes) {
        if (f.alive && f.pos.distanceTo(P.pos) < f.r + 0.9) ramFoe(f);
      }
      if (bossOn && boss && !victory && boss.position.distanceTo(P.pos) < (boss.userData.phase === 3 ? 12 : 6)) ramFoe({ pos: boss.position });

      // pickups
      const pull = arr => {
        for (const p of arr) {
          p.t += dt; p.vel.y -= 6 * dt; p.pos.addScaledVector(p.vel, dt);
          const magnet = p.type === 'B' ? 14 : p.type === 'coin' ? 10 : 14;
          if (p.pos.distanceTo(P.pos) < magnet) p.pos.lerp(P.pos, 1 - Math.exp(-8 * dt));
          const life = p.type === 'drop' ? 6 : p.type === 'B' ? 10 : p.type === 'coin' ? 6 : 8;
          if (p.t > life) { p.dead = true; W.scene.remove(p.mesh); }
          p.mesh.rotation.y += dt * Math.PI;
          p.mesh.rotation.x = p.type === 'coin' ? Math.PI / 2 : p.t;
          if (p.pos.distanceTo(P.pos) < 1.4) {
            p.dead = true; W.scene.remove(p.mesh);
            if (p.type === 'drop') {
              if (P.power < 4) { P.power++; rebuildFamiliars(); }
              W.audio.emit('SFX_ORB_RECOVER');
            } else if (p.type === 'P') {
              if (P.power >= 4) { P.score += SCORE.maxLevelPearl; W.audio.emit('SFX_ORB_MAX'); }
              else { P.power++; rebuildFamiliars(); W.audio.emit('SFX_ORB_PICKUP', { lv: P.power }); }
            } else if (p.type === 'B') {
              if (P.bombs >= 5) addScore(SCORE.bombRemain);
              else P.bombs++;
              W.audio.emit('SFX_ORB_PICKUP', { lv: 2 });
            } else {
              addScore((p.base || 0) * 1.5 * (p.mul || 1));
              W.audio.emit('SFX_ORB_PICKUP', { lv: 2 });
            }
          }
        }
      };
      pull(pickups); pull(coins);
      for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].dead) pickups.splice(i, 1);
      for (let i = coins.length - 1; i >= 0; i--) if (coins[i].dead) coins.splice(i, 1);

      if (bombClearT > 0) { bombClearT = Math.max(0, bombClearT - rawDt); W.vfx.clearEnemyBullets(); }
      if (W.meleeCam > 0) W.meleeCam = Math.max(0, W.meleeCam - rawDt);
      if (W.bombCam > 0) W.bombCam = Math.max(0, W.bombCam - rawDt);

      if (bossOn && boss) {
        phaseLock = Math.max(0, phaseLock - (frozen ? 0 : dt));
        if (!fight?.charging) boss.position.z = damp(boss.position.z, P.pos.z - (boss.userData.phase === 3 ? 64 : 56), 1.2, frozen ? 0 : (bombSlow ? rawDt * 0.25 : dt));
        if (!fight?.charging) boss.position.y = (boss.userData.phase === 3 ? 6.2 : 9.2) + Math.sin(stageT * 0.7) * 0.55;
        boss.rotation.y = Math.atan2(P.pos.x - boss.position.x, P.pos.z - boss.position.z);
        setFoeHit(boss, Math.max(0, (boss.userData.hit || 0) - dt));
        if (boss.userData.phase === 3 && boss.userData.white?.userData?.pbr?.uCrackK) {
          boss.userData.crackT = Math.min(2.2, (boss.userData.crackT || 0) + (frozen ? 0 : dt));
          const k = boss.userData.crackT / 2.2;
          boss.userData.white.userData.pbr.uCrackK.value = k * k * (3 - 2 * k);
        }
        if (boss.userData.phase === 2) boss.userData.banners.forEach((b, i) => { b.flag.rotation.y = Math.sin(stageT * 2 + i) * 0.2; });
        bossFire(frozen ? 0 : (bombSlow ? rawDt * 0.25 : dt));
      }

      P.comboT -= dt; if (P.comboT <= 0) P.combo = 0;

      // hero visual
      if (heroMesh) {
        heroMesh.position.copy(P.pos);
        const q = face(dir, V(0, 1, 0));
        heroMesh.quaternion.copy(q);
        updateHero(heroMesh, stageT, frozen ? 0 : dt, {
          boost: P.dodgeT > 0 ? 1 : 0, speed: P.vel.length(), maxSpeed: s.speed,
          strafe: I.side, lift: I.up, attack: I.fire ? 1 : 0, hit: P.hit,
          charge: P.charging ? Math.min(1, P.charge / 1.1) : 0,
          dodgeU: P.dodgeT > 0 ? 1 - P.dodgeT / DODGE_ROLL.visualSec : null,
          dodgeSide: P.dodgeSide || 1,
        });
        setHeroHit(heroMesh, P.hit);
        heroMesh.visible = P.inv <= 0 || ((stageT * 20) | 0) % 2 === 0;
      }
      foeBatch.sync();
    },
  };

  fight = createBossFight({
    scene: W.scene, vfx: W.vfx, ui: W.ui, audio: W.audio, P, V,
    get boss() { return boss; },
    get victory() { return victory; },
    get phaseLock() { return phaseLock; },
    hurt() { if (P.inv <= 0 && !P.god && P.alive) hurtPlayer('bullet'); },
    setPhase(ph) { setPhase(ph); },
  });
  return api;
}
