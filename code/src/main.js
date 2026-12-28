import * as THREE from 'three';
import { Engine, U } from './gfx/engine.js';
import { createWorld } from './world/world.js';
import { createHero, updateHero, HEROES } from './actor/heroes.js';
import { createVfx } from './fx/vfx.js';
import { createInput } from './game/input.js';
import { createPlay } from './game/play.js';
import { createCameraRig } from './game/camera-rig.js';
import { createUi } from './ui/ui.js';
import { createAudio } from './audio/audio.js';
import { clamp, damp, dirOf } from './game/kit.js';
import { comboMultiplier } from './game/stage1-balance.config.js';
import { pbr, glow } from './gfx/engine.js';

const q = new URLSearchParams(location.search);
const dev = q.has('dev');

function baguaPedestal() {
  const g = new THREE.Group();
  const bronze = pbr({ alb: '#1C1614', metal: 0.42, rough: 0.48, bump: 0.16, rim: 0.55, paint: 5, emi: '#2a1408', emiK: 0.04 });
  const gold = pbr({ alb: '#D4B06A', metal: 0.86, rough: 0.28, bump: 0.06, rim: 0.72, paint: 5, emi: '#8a5a18', emiK: 0.10 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.74, 0.16, 56), bronze);
  disc.position.y = 0.08;
  g.add(disc);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.82, 0.06, 56), bronze);
  lip.position.y = 0.02;
  g.add(lip);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.028, 10, 56), gold);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.17;
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.016, 8, 40), gold);
  inner.rotation.x = Math.PI / 2; inner.position.y = 0.17;
  g.add(inner);
  const runes = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.42), gold);
    bar.position.set(Math.cos(a) * 1.05, 0.14, Math.sin(a) * 1.05);
    bar.rotation.y = -a;
    runes.add(bar);
  }
  g.add(runes);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.022, 8, 40), glow({ col: '#D9A13B', k: 0.10, soft: 1.25 }));
  outer.rotation.x = Math.PI / 2; outer.position.y = 0.08;
  g.add(outer);
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.10, 48), pbr({ alb: '#120E10', metal: 0.22, rough: 0.62, bump: 0.10, rim: 0.35, paint: 5 }));
  dais.position.y = -0.04;
  g.add(dais);
  g.userData = { runes, outer };
  return g;
}

async function bootFonts() {
  const faces = [
    '48px "Ma Shan Zheng"',
    '32px "ZCOOL XiaoWei"',
    '28px Cinzel',
    '24px "Noto Serif SC"',
    '16px "Noto Sans SC"',
  ];
  const loaded = Promise.all(faces.map(f => document.fonts.load(f))).catch(() => {});
  const timed = await Promise.race([
    loaded.then(() => true),
    new Promise(resolve => setTimeout(() => resolve(false), 800)),
  ]);
  if (!timed) {
    document.documentElement.classList.add('fonts-fallback');
    for (const el of document.querySelectorAll('style')) el.textContent = el.textContent.replaceAll('font-display:block', 'font-display:swap');
  }
}

async function main() {
  await bootFonts();
  const canvas = document.getElementById('c');
  const boot = document.getElementById('boot');
  const E = new Engine(canvas);
  E.size(innerWidth, innerHeight);
  addEventListener('resize', () => E.size(innerWidth, innerHeight));

  const world = createWorld(E.scene);
  const vfx = createVfx(E.scene, E.fx);
  const ui = createUi();
  const audio = createAudio();
  ui.bindMix(audio);
  E.radialOn = true;
  const qualityBtn = document.getElementById('qualityBtn');
  const applyQuality = (q) => {
    E.setQuality(q);
    world.setQuality(q);
    if (qualityBtn) qualityBtn.textContent = q === 'low' ? '低' : '高';
  };
  qualityBtn?.addEventListener('click', () => applyQuality(E.quality === 'low' ? 'high' : 'low'));
  applyQuality(E.quality === 'low' ? 'low' : 'high');
  const input = createInput(canvas);

  const W = {
    scene: E.scene, fx: E.fx, engine: E, world, vfx, ui, audio, input,
    hitstop: 0, rig: { shake: 0 },
  };
  const play = createPlay(W);
  W.play = play;
  const camRig = createCameraRig(E.cam);
  W.camRig = camRig;

  const cam = E.cam;
  let screen = 'title';
  let overlay = '';
  let selectI = 0;
  let titleI = 0;
  let pauseI = 0;
  let resultI = 0;
  let resultAt = 0;
  let showcase = null;
  let yawShow = -18 * Math.PI / 180;
  let yawVel = 0;
  let idleT = 0;
  let dragging = false;
  let lastX = 0;
  const pedestal = baguaPedestal();
  pedestal.visible = false;
  E.scene.add(pedestal);

  const rim = {
    wukong: { x: 1.15, y: 0.72, z: 0.28 },
    bajie: { x: 0.85, y: 0.42, z: 1.05 },
    wujing: { x: 0.28, y: 0.95, z: 0.82 },
    longma: { x: 0.32, y: 0.78, z: 1.05 },
  };

  function clearShow() {
    if (showcase) { E.scene.remove(showcase); showcase = null; }
  }
  function buildShow() {
    clearShow();
    showcase = createHero(HEROES[selectI].id);
    const showScale = selectI === 1 ? 1.18 : 1.28;
    const spineY = selectI === 1 ? -0.50 : selectI === 2 ? -0.48 : selectI === 3 ? -0.44 : -0.42;
    // 云座相对 HeroRoot 约在 y=-1.02，抬到法阵顶面之上。
    showcase.position.set(1.15, 0.24 + 1.02 * showScale, 0);
    showcase.rotation.y = yawShow;
    showcase.scale.setScalar(showScale);
    E.scene.add(showcase);
  }

  function setScreen(s) {
    screen = s;
    overlay = '';
    input.menu = s !== 'play';
    ui.show(s === 'pause' ? 'pause' : s);
    ui.overlay('');
    pedestal.visible = s === 'select';
    canvas.style.opacity = s === 'title' ? '0' : '1';
    if (s === 'title') {
      audio.reset();
      audio.setMusicState('TITLE', true);
      play.heroMesh && (play.heroMesh.visible = false);
      clearShow();
      ui.setTitle(titleI);
    } else if (s === 'select') {
      audio.reset();
      play.heroMesh && (play.heroMesh.visible = false);
      yawShow = -18 * Math.PI / 180; yawVel = 0;
      buildShow();
      ui.setHero(selectI);
      audio.setMusicState('SELECT');
    } else if (s === 'play') {
      clearShow();
      audio.unlock();
      if (!dev) input.lock();
    } else if (s === 'pause') {
      ui.setPause(pauseI);
    }
  }

  function startGame(id) {
    play.start(id || HEROES[selectI].id);
    setScreen('play');
  }

  function openSettings(from) {
    overlay = 'settings';
    ui.overlay('settings');
    ui._settingsFrom = from;
  }

  let t = 0, last = performance.now();
  const fps = { n: 0, s: 0, v: 60 };

  addEventListener('pointerdown', e => {
    if (screen !== 'select' || overlay) return;
    if (e.clientX < innerWidth * 0.38) return;
    dragging = true; lastX = e.clientX; idleT = 0;
  });
  addEventListener('pointermove', e => {
    if (!dragging || screen !== 'select') return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    yawShow += dx * 0.35 * Math.PI / 180;
    yawVel = dx * 0.02; idleT = 0;
  });
  addEventListener('pointerup', () => { dragging = false; });

  ui.titleMenu.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    titleI = +b.dataset.i; ui.setTitle(titleI); audio.emit('UI_CONFIRM'); activateTitle();
  });
  ui.scroll.addEventListener('click', e => {
    const s = e.target.closest('.slot'); if (!s) return;
    selectI = +s.dataset.i; ui.setHero(selectI); buildShow(); audio.emit('UI_CHAR_SWITCH');
  });

  function activateTitle() {
    if (titleI === 0) startGame(HEROES[selectI].id);
    else if (titleI === 1) setScreen('select');
    else if (titleI === 2) openSettings('title');
    else { overlay = 'credits'; ui.overlay('credits'); }
  }

  function frame(dt) {
    t += dt;
    U.uTime.value = t;
    input.poll(dt);
    audio.update(dt);
    ui.update(dt, input.usingPad);
    vfx.setMarker(screen === 'play' || screen === 'pause');
    audio.listener(cam);

    if (overlay === 'settings' || overlay === 'credits') {
      if (input.cancel || input.confirm) {
        audio.emit('UI_CANCEL');
        overlay = ''; ui.overlay('');
        ui.show(screen === 'pause' ? 'pause' : screen);
      }
    }
    if (overlay) {
      world.update(dt, t, new THREE.Vector3(0, 16, -40));
    } else if (screen === 'title') {
      if (input.menuUp) { titleI = (titleI + 3) % 4; ui.setTitle(titleI); audio.emit('UI_HOVER'); }
      if (input.menuDown) { titleI = (titleI + 1) % 4; ui.setTitle(titleI); audio.emit('UI_HOVER'); }
      if (input.confirm) { audio.unlock(); audio.emit('UI_CONFIRM'); activateTitle(); }
      world.update(dt, t, new THREE.Vector3(0, 16, -40));
    } else if (screen === 'select') {
      if (input.left) { selectI = (selectI + 3) % 4; ui.setHero(selectI); buildShow(); audio.emit('UI_CHAR_SWITCH'); }
      if (input.right) { selectI = (selectI + 1) % 4; ui.setHero(selectI); buildShow(); audio.emit('UI_CHAR_SWITCH'); }
      if (input.cancel) { audio.emit('UI_CANCEL'); setScreen('title'); }
      if (input.confirm) { audio.emit('UI_CONFIRM'); startGame(HEROES[selectI].id); }
      if (!dragging) {
        yawShow += yawVel; yawVel *= 0.92;
        idleT += dt;
        if (idleT > 2.5) {
          const target = -18 * Math.PI / 180;
          let d = target - yawShow;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          yawShow += Math.sign(d) * Math.min(Math.abs(d), 8 * Math.PI / 180 * dt);
        }
      }
      if (showcase) {
        showcase.rotation.y = yawShow;
        updateHero(showcase, t, dt, {});
      }
      pedestal.userData.runes.rotation.y = t * 6 * Math.PI / 180;
      pedestal.userData.outer.rotation.z = -t * 3 * Math.PI / 180;
      cam.position.set(0.15, 1.42, 6.15);
      cam.lookAt(0.55, 1.18, 0);
      cam.fov = 40;
      world.update(dt * 0.35, t, new THREE.Vector3(0, 8, -20));
      U.uKeyDir.value.set(-0.86, 0.32, 0.36).normalize();
      U.uKeyCol.value.set(1.06, 0.76, 0.48);
      U.uAmbSky.value.set(0.026, 0.028, 0.052);
      U.uAmbGnd.value.set(0.048, 0.024, 0.016);
      U.uRimCol.value.set(0.28, 0.74, 1.95);
      const id = HEROES[selectI].id;
      const cool = rim[id];
      E.setLights([
        { pos: new THREE.Vector3(-3.8, 4.6, 2.6), color: { x: 1.22, y: 0.84, z: 0.50 }, radius: 13 },
        { pos: new THREE.Vector3(4.8, 3.2, -2.4), color: { x: cool.x * 0.28, y: 0.70, z: 1.55 }, radius: 13 },
        { pos: new THREE.Vector3(1.05, 0.42, 2.2), color: { x: 0.14, y: 0.06, z: 0.03 }, radius: 3.4 },
      ]);
    } else if (screen === 'play' || screen === 'pause') {
      if (screen === 'pause') {
        if (input.menuUp) { pauseI = (pauseI + 3) % 4; ui.setPause(pauseI); audio.emit('UI_HOVER'); }
        if (input.menuDown) { pauseI = (pauseI + 1) % 4; ui.setPause(pauseI); audio.emit('UI_HOVER'); }
        if (input.confirm) {
          audio.emit('UI_CONFIRM');
          if (pauseI === 0) { audio.emit('UI_PAUSE_CLOSE'); setScreen('play'); }
          else if (pauseI === 1) startGame(play.P.hero);
          else if (pauseI === 2) openSettings('pause');
          else { input.unlock(); setScreen('title'); }
        }
        if (input.pause || input.cancel) { audio.emit('UI_PAUSE_CLOSE'); setScreen('play'); }
      } else if (input.pause) {
        audio.emit('UI_PAUSE_OPEN'); pauseI = 0; setScreen('pause'); input.unlock();
      }
      if (screen === 'play') play.update(dt, input);
      const P = play.P;
      const dir = dirOf(P.yaw, P.pit);
      const phase = play.boss ? play.boss.userData.phase : 0;
      const frozen = (W.hitstop || 0) > 0;
      camRig.update(dt, t, P, dir, {
        phase,
        focus: !!P.focus,
        charging: !!P.charging,
        bombing: (W.bombCam || 0) > 0,
        melee: (W.meleeCam || 0) > 0,
        sprint: P.vel.length() > (P.hero === 'bajie' ? 28 : P.hero === 'wujing' ? 32 : P.hero === 'longma' ? 36 : 38) * 0.92 && input.fwd > 0,
        maxSpeed: P.hero === 'bajie' ? 28 : P.hero === 'wujing' ? 32 : P.hero === 'longma' ? 36 : 38,
        bossPos: play.boss ? play.boss.position : null,
      });
      const boost = input.dodge ? 1 : 0;
      E.grade.uRadial.value = E.radialOn === false ? 0 : damp(E.grade.uRadial.value, boost * 0.8 + (play.victory ? 0.4 : 0), 6, dt);
      E.grade.uHitFlash.value.w = Math.max(0, E.grade.uHitFlash.value.w - dt * 1.8);
      E.grade.uBombGlow.value = damp(E.grade.uBombGlow.value, (W.bombCam || 0) > 0 ? 0.58 : 0, 8, dt);
      world.update(dt, t, P.pos);
      vfx.update(dt, t, P.pos, cam, { enemy: frozen ? 0.15 : (play.slow < 0.99 ? play.slow : 1), player: frozen ? 0 : 1 });
      const proj = P.pos.clone().project(cam);
      ui.hud({
        lives: P.lives, power: P.power, bombs: P.bombs, score: P.score, rank: P.rank,
        charge: clamp(P.charge / 1.1, 0, 1), chargeT: P.charge, chargeMeter: P.chargeMeter || 0,
        combo: P.combo, comboMul: comboMultiplier(P.combo),
        graze: P.graze || 0, stageT: play.stageT, pad: input.usingPad,
        hx: (proj.x * 0.5 + 0.5) * innerWidth, hy: (-proj.y * 0.5 + 0.5) * innerHeight,
        boss: play.boss ? {
          hp: play.boss.userData.hp, max: play.boss.userData.maxHp, phase: play.boss.userData.phase,
          shL: play.boss.userData.shL?.userData.hp <= 0, shR: play.boss.userData.shR?.userData.hp <= 0,
        } : null,
      });
      U.uKeyDir.value.set(-0.46, 0.70, 0.52).normalize();
      U.uKeyCol.value.set(1.28, 0.98, 0.72);
      U.uAmbSky.value.set(0.12, 0.07, 0.11);
      U.uAmbGnd.value.set(0.28, 0.12, 0.05);
      U.uRimCol.value.set(1.35, 0.78, 0.36);
      E.setLights([
        { pos: P.pos.clone().add(new THREE.Vector3(-1.8, 2.6, 2.4)), color: { x: 1.72, y: 1.28, z: 0.78 }, radius: 14 },
        { pos: P.pos.clone().add(new THREE.Vector3(2.2, 0.8, -1.6)), color: { x: 0.48, y: 0.86, z: 1.22 }, radius: 11 },
        play.boss ? { pos: play.boss.position.clone().add(new THREE.Vector3(0, 12, 18)), color: play.boss.userData.phase === 3 ? { x: 1.35, y: 1.32, z: 1.22 } : { x: 1.55, y: 1.05, z: 0.48 }, radius: 48 } : { pos: P.pos.clone().add(new THREE.Vector3(0, -6, 0)), color: { x: 1.55, y: 0.52, z: 0.14 }, radius: 18 },
        { pos: P.pos.clone().add(new THREE.Vector3(0, -10, -4)), color: { x: 1.85, y: 0.62, z: 0.16 }, radius: 28 },
      ].filter(Boolean));
      if (!P.alive) {
        ui.end(false, play.stats());
        setScreen('fail'); resultAt = performance.now(); input.unlock();
      }
      if (play.victory && play.slow < 0.28) {
        ui.end(true, play.stats());
        setScreen('win'); resultAt = performance.now(); input.unlock(); audio.setMode('win');
      }
    } else if (screen === 'fail' || screen === 'win') {
      if (input.menuUp) { resultI = (resultI + 2) % 3; ui.setResult(resultI); }
      if (input.menuDown) { resultI = (resultI + 1) % 3; ui.setResult(resultI); }
      const resultY = performance.now() - resultAt >= 300 && (input.melee || input.resultY);
      if (input.restart || resultY || (input.confirm && resultI === 0)) { startGame(play.P.hero); }
      else if (input.confirm && resultI === 1) setScreen('select');
      else if (input.confirm && resultI === 2 || input.cancel) setScreen('title');
      world.update(dt, t, play.P.pos);
    }

    cam.updateProjectionMatrix();
    E.render(dt, screen === 'play' || screen === 'pause' ? play.P.pos : cam.position);
  }

  W.frame = frame;
  window.W = W;
  window.THREE = THREE;
  window.G = {
    E, W, play, ui, input,
    frame,
    ready: false,
    run(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt); return Promise.resolve(); },
    go(s) { setScreen(s); },
    start(id) { startGame(id); },
    select(i) { selectI = i; ui.setHero(i); setScreen('select'); },
    qa: {
      title() { setScreen('title'); },
      select(i = 0) { selectI = i; ui.setHero(i); setScreen('select'); },
      combat() { startGame(HEROES[selectI].id); play.qaCombat(); },
      charge() { startGame(HEROES[selectI].id); play.qaCharge(); },
      bomb() { startGame(HEROES[selectI].id); play.qaBomb(); },
      boss(ph = 1) { startGame(HEROES[selectI].id); play.qaBoss(ph); },
      heroes() { setScreen('select'); },
      cutin() { startGame(HEROES[selectI].id); play.qaBomb(); },
    },
    info() {
      const P = play.P;
      return {
        screen, hero: P.hero, lives: P.lives, power: P.power, bombs: P.bombs, score: P.score,
        pos: P.pos.toArray().map(x => +x.toFixed(2)), foes: play.foes.filter(f => f.alive).length,
        bullets: vfx.eBullets.filter(b => b.alive).length, boss: play.boss ? play.boss.userData.phase : 0,
        fps: fps.v, ready: G.ready, drawCalls: E.drawCalls || 0, triangles: E.triangles || 0,
      };
    },
    perf(n = 90) {
      const a = performance.now();
      for (let i = 0; i < n; i++) frame(1 / 60);
      return (performance.now() - a) / n;
    },
  };

  const HERO_QA = { wukong: 'wukong', bajie: 'bajie', shaseng: 'wujing', wujing: 'wujing', bailongma: 'longma', longma: 'longma' };
  const heroIndex = id => Math.max(0, HEROES.findIndex(h => h.id === id));
  window.__XIYOU_QA__ = {
    getState() {
      const P = play.P;
      return {
        screen, hero: P.hero, lives: P.lives, power: P.power, lamps: Math.max(0, P.power - 1),
        bombs: P.bombs, score: P.score, combo: P.combo, graze: P.graze, focus: !!P.focus,
        charging: !!P.charging, alive: !!P.alive, victory: !!play.victory, stageT: play.stageT,
        hitstop: W.hitstop || 0, pos: P.pos.toArray(), inv: P.inv, chargeMeter: P.chargeMeter || 0, chargeHold: P.charge || 0,
        comboMul: comboMultiplier(P.combo), vel: P.vel.toArray(), quality: E.quality,
        foes: play.foes.filter(f => f.alive).length,
        bullets: vfx.eBullets.filter(b => b.alive).length,
        boss: play.boss ? { phase: play.boss.userData.phase, hp: play.boss.userData.hp, max: play.boss.userData.maxHp } : null,
      };
    },
    selectHero(heroId) {
      const id = HERO_QA[heroId] || 'wukong';
      selectI = heroIndex(id);
      startGame(id);
      return id;
    },
    gotoBoss(phase = 1) {
      startGame(play.P.hero || HEROES[selectI].id);
      play.qaBoss(Math.max(1, Math.min(3, phase | 0)));
      return window.__XIYOU_QA__.getState();
    },
    triggerBomb() {
      if (screen !== 'play') startGame(play.P.hero || HEROES[selectI].id);
      play.triggerBomb();
      return window.__XIYOU_QA__.getState();
    },
    restart() {
      audio.reset();
      vfx.reset();
      W.hitstop = 0;
      startGame(play.P.hero || HEROES[selectI].id);
      return window.__XIYOU_QA__.getState();
    },
  };

  if (q.get('ch') === 'select') setScreen('select');
  else if (q.get('ch') === 'play') startGame(q.get('hero') || 'wukong');
  else setScreen('title');

  boot?.remove();
  G.ready = true;

  if (!dev) {
    const loop = now => {
      let dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t0 = performance.now();
      try { frame(dt); } catch (e) { console.error(e.stack || e); }
      const ms = performance.now() - t0;
      fps.n++; fps.s += dt;
      if (fps.s > 0.5) { fps.v = fps.n / fps.s; fps.n = 0; fps.s = 0; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else {
    frame(1 / 60);
  }
}

main().catch(e => {
  console.error(e.stack || e);
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = '无法进入火焰山：' + (e.message || e);
});
