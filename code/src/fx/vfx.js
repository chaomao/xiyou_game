import * as THREE from 'three';
import { COMMON } from '../gfx/glsl.js';
import { U, glow } from '../gfx/engine.js';
import { HITBOX, GRAZE } from '../game/kit.js';
import { VFX } from './vfx.config.js';

const f = v => ({ value: v });

const ENEMY_COL = {
  red: VFX.colors.standard, gold: VFX.colors.standard, orange: VFX.colors.standard,
  cyan: VFX.colors.needle, ice: VFX.colors.ice, purple: VFX.colors.heavy, boss: VFX.colors.unblockable,
};
const PLAYER_COL = {
  wukong: VFX.colors.wukong, bajie: VFX.colors.bajie, wujing: VFX.colors.wujing, longma: VFX.colors.longma,
};

function bulletMaterial(pass) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: pass < 0.5 ? THREE.NormalBlending : THREE.CustomBlending,
    blendSrc: pass < 0.5 ? THREE.SrcAlphaFactor : THREE.OneFactor,
    blendDst: pass < 0.5 ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
    uniforms: { ...U, uPass: f(pass) },
    vertexShader: /* glsl */ `
      precision highp float;
      in vec3 iCenter; in float iRadius; in vec3 iColor; in vec4 iParams; in vec3 iDir;
      out vec2 vUv; out vec3 vColor; out vec4 vParams;
      void main(){
        vUv = uv * 2.0 - 1.0;
        vColor = iColor; vParams = iParams;
        vec4 viewCenter = modelViewMatrix * vec4(iCenter, 1.0);
        // 弹体贴到近平面时透视放大会把墨环拉成整屏黑块，直接裁掉。
        if (viewCenter.z > -0.85 || iRadius <= 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec2 corner = position.xy * 2.0;
        float stretch = clamp(iParams.y, 1.0, 1.6);
        vec2 axis = (mat3(modelViewMatrix) * iDir).xy;
        float axisLen = length(axis);
        if (stretch > 1.01 && axisLen > 0.001) {
          axis /= axisLen;
          vec2 perp = vec2(-axis.y, axis.x);
          corner = perp * corner.x + axis * corner.y * stretch;
        } else {
          corner.y *= stretch;
        }
        float rad = min(iRadius, 1.15);
        viewCenter.xy += corner * rad * 1.2;
        gl_Position = projectionMatrix * viewCenter;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;
      in vec2 vUv; in vec3 vColor; in vec4 vParams;
      uniform float uTime; uniform float uPass;
      out vec4 fragColor;
      const vec3 CORE = vec3(1.0, 0.992, 0.961);
      const vec3 INK = vec3(0.039, 0.024, 0.055);
      void main(){
        float r = length(vUv) * 1.2;
        if(r > 1.18) discard;
        bool enemy = vParams.x < 0.5;
        float alphaAll = vParams.w;
        if(uPass < 0.5){
          if(!enemy) discard;
          float inkIn = smoothstep(0.62, 0.68, r);
          float inkOut = 1.0 - smoothstep(0.88, 1.00, r);
          fragColor = vec4(INK, inkIn * inkOut * 0.92 * alphaAll);
          return;
        }
        float core = 1.0 - smoothstep(0.22, 0.32, r);
        float rim = smoothstep(0.26, 0.34, r) * (1.0 - smoothstep(0.56, 0.68, r));
        float coreE = enemy ? 2.2 : 1.6;
        vec3 col = CORE * core * coreE + vColor * rim * (enemy ? 1.45 : 1.10);
        if(enemy && vParams.z > 0.5 && vParams.z < 1.5){
          float ang = atan(vUv.y, vUv.x);
          float stripe = 0.85 + 0.15 * sin(ang * 6.0 + uTime * 3.0);
          col *= mix(1.0, stripe, rim);
        }
        if(enemy && vParams.z >= 1.5){
          float pulse = 1.00 + 0.08 * sin(uTime * 25.13);
          float ring = smoothstep(pulse - 0.05, pulse, r) * (1.0 - smoothstep(pulse, pulse + 0.06, r));
          col += vec3(1.0, 0.0, 0.235) * ring * 1.8;
        }
        float cover = max(core, rim);
        float a = enemy ? cover : cover * 0.70;
        fragColor = vec4(col * a, a) * alphaAll;
      }`,
  });
}

function makeBulletMesh(count, ink) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.setAttribute('iCenter', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('iRadius', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('iParams', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
  geo.setAttribute('iDir', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  const mesh = new THREE.InstancedMesh(geo, bulletMaterial(ink ? 0 : 1), count);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = ink ? 40 : 30;
  const id = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, id);
  return mesh;
}

export function createVfx(scene, fx) {
  const group = new THREE.Group();
  fx.add(group);

  const MAX_E = VFX.enemyCap, MAX_P = VFX.playerCap, MAX_S = VFX.sparkCap;
  const eInk = makeBulletMesh(MAX_E, true);
  const eGlow = makeBulletMesh(MAX_E, false);
  eGlow.renderOrder = 41;
  const pGlow = makeBulletMesh(MAX_P, false);
  pGlow.renderOrder = 30;
  group.add(eInk, eGlow, pGlow);

  const eBullets = [];
  const pBullets = [];
  for (let i = 0; i < MAX_E; i++) eBullets.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), r: 0.13, vis: VFX.enemyRadius, dmg: 1, life: 0, kind: 'red', graze: false, stretch: 1, pattern: 0 });
  for (let i = 0; i < MAX_P; i++) pBullets.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), r: 0.22, vis: VFX.playerRadius, dmg: 18, life: 0, home: null, hero: 'wukong', stretch: 1, pattern: 0 });

  const sparkGeo = new THREE.SphereGeometry(0.08, 6, 5);
  const sparkMat = glow({ col: '#FFE7A3', k: 1.6, soft: 1.0 });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_S);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 38;
  sparkMesh.count = 0;
  group.add(sparkMesh);
  const sparks = [];
  const sparkDummy = new THREE.Object3D();
  for (let i = 0; i < MAX_S; i++) {
    sparks.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 });
  }

  const core = new THREE.Mesh(new THREE.SphereGeometry(HITBOX, 16, 12), glow({ col: '#ffe08a', k: 0.55, soft: 1.0 }));
  core.material.transparent = true;
  core.renderOrder = 20;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(GRAZE, 0.025, 8, 40), glow({ col: '#ffd27a', k: 1.4, soft: 1.2 }));
  group.add(core, ring);
  core.visible = false; ring.visible = false;
  let grazeT = 0;

  const chargeAura = new THREE.Group();
  const chargeRingA = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.13, 8, 40), glow({ col: '#ffd27a', k: 0.80, soft: 1.05 }));
  const chargeRingB = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.09, 8, 40), glow({ col: '#7EE7FF', k: 0.72, soft: 1.15 }));
  const chargeRingC = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.15, 8, 32), glow({ col: '#FFE7A3', k: 0.80, soft: 0.95 }));
  const chargeCore = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), glow({ col: '#FFE7A3', k: 0.76, soft: 1.2 }));
  const chargeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.18, 9.4, 16, 1, true), glow({ col: '#FFD166', k: 0.80, soft: 1.05 }));
  const chargeBeam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 8.4, 14, 1, true), glow({ col: '#7EE7FF', k: 0.74, soft: 1.15 }));
  const chargeSlash = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.22, 8, 32, Math.PI * 1.25), glow({ col: '#FFE7A3', k: 0.78, soft: 1.0 }));
  chargeBeam.rotation.x = Math.PI / 2;
  chargeBeam.position.z = 4.2;
  chargeBeam2.rotation.x = Math.PI / 2;
  chargeBeam2.position.z = 3.8;
  chargeSlash.rotation.x = Math.PI / 2;
  chargeSlash.position.y = 0.15;
  chargeAura.add(chargeRingA, chargeRingB, chargeRingC, chargeCore, chargeBeam, chargeBeam2, chargeSlash);
  chargeSlash.renderOrder = 20;
  chargeAura.visible = false;
  chargeAura.traverse(o => { if (o.isMesh) o.renderOrder = 20; });
  group.add(chargeAura);
  const chargePtsN = 48;
  const chargePos = new Float32Array(chargePtsN * 3);
  const chargeGeo = new THREE.BufferGeometry();
  chargeGeo.setAttribute('position', new THREE.BufferAttribute(chargePos, 3));
  const chargePts = new THREE.Points(chargeGeo, new THREE.PointsMaterial({ color: '#FFE7A3', size: 0.52, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  chargePts.visible = false; chargePts.renderOrder = 20; chargePts.frustumCulled = false;
  group.add(chargePts);

  const slash = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.42, 8, 28, Math.PI), glow({ col: '#ffd27a', k: 0.80, soft: 1.0 }));
  slash.visible = false; slash.renderOrder = 35;
  group.add(slash);

  const bombRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.52, 8, 48), glow({ col: '#ffe9a8', k: 0.78, soft: 1.15 }));
  bombRing.visible = false; bombRing.renderOrder = 35;
  group.add(bombRing);
  const bombInk = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.18, 8, 48), glow({ col: '#C9A24A', k: 0.55, soft: 1.35, blend: 'alpha' }));
  bombInk.visible = false; bombInk.renderOrder = 35;
  group.add(bombInk);

  const staffGeo = new THREE.CylinderGeometry(0.34, 0.42, 20.0, 8);
  const staffMat = glow({ col: '#FFD166', k: 0.58, soft: 1.15 });
  const staffMesh = new THREE.InstancedMesh(staffGeo, staffMat, VFX.bombStaffs);
  staffMesh.frustumCulled = false;
  staffMesh.renderOrder = 35;
  staffMesh.count = 0;
  group.add(staffMesh);
  const staffs = [];
  const staffDummy = new THREE.Object3D();
  for (let i = 0; i < VFX.bombStaffs; i++) {
    staffs.push({ visible: false, delay: 0, position: new THREE.Vector3(), rotation: new THREE.Euler(), scale: 1.15 });
  }

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 10, 1, true), glow({ col: '#ffe08a', k: 2.0, soft: 1.0 }));
  beam.visible = false; beam.renderOrder = 50;
  group.add(beam);

  const tele = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 8, 1, true), glow({ col: '#FF2A2A', k: 1.4, soft: 1.0 }));
  tele.visible = false; tele.renderOrder = 50;
  group.add(tele);

  let bombT = 0, slashT = 0, beamT = 0, bombOrigin = new THREE.Vector3();

  function writeInstances(mesh, list, enemy) {
    const c = mesh.geometry.getAttribute('iCenter');
    const r = mesh.geometry.getAttribute('iRadius');
    const col = mesh.geometry.getAttribute('iColor');
    const p = mesh.geometry.getAttribute('iParams');
    const d = mesh.geometry.getAttribute('iDir');
    let n = 0;
    const color = new THREE.Color();
    for (const b of list) {
      if (!b.alive) continue;
      c.setXYZ(n, b.pos.x, b.pos.y, b.pos.z);
      r.setX(n, b.vis);
      color.set(enemy ? (ENEMY_COL[b.kind] || ENEMY_COL.red) : (PLAYER_COL[b.hero] || PLAYER_COL.wukong));
      col.setXYZ(n, color.r, color.g, color.b);
      p.setXYZW(n, enemy ? 0 : 1, b.stretch || 1, b.pattern || 0, 1);
      d.setXYZ(n, b.dir.x, b.dir.y, b.dir.z);
      n++;
    }
    mesh.count = n;
    c.needsUpdate = r.needsUpdate = col.needsUpdate = p.needsUpdate = d.needsUpdate = true;
  }

  const api = {
    eBullets, pBullets, core, ring, chargeAura,
    setMarker(on) { core.visible = !!on; if (!on) ring.visible = false; },
    grazeFlash() { grazeT = VFX.grazeFlash; ring.visible = true; },
    spawnEnemy(pos, vel, kind = 'red', r = 0.42, hitR = null) {
      const b = eBullets.find(x => !x.alive);
      if (!b) return null;
      const mapped = kind === 'orange' || kind === 'gold' ? 'red' : kind;
      b.alive = true; b.pos.copy(pos); b.vel.copy(vel); b.life = 8; b.kind = mapped; b.graze = false;
      b.dir.copy(vel).normalize();
      b.stretch = mapped === 'cyan' ? 1.6 : 1;
      b.pattern = mapped === 'purple' ? 1 : mapped === 'boss' ? 2 : 0;
      b.vis = (mapped === 'purple' ? VFX.heavyRadius : mapped === 'boss' ? VFX.bossRadius : VFX.enemyRadius) * (r > 0.5 ? 1.15 : 1);
      const cap = mapped === 'purple' ? 0.35 : mapped === 'boss' ? 0.42 : 0.26;
      b.hitR = hitR == null ? Math.min(cap, b.vis * VFX.coreRatio * VFX.hitScale) : Math.min(cap, hitR);
      b.r = b.hitR;
      b.armR = null; b.origin = null; b.minAbsX = 0;
      return b;
    },
    spawnPlayer(pos, vel, hero, dmg, home = null) {
      const b = pBullets.find(x => !x.alive);
      if (!b) return null;
      b.alive = true; b.pos.copy(pos); b.vel.copy(vel); b.life = 2.4; b.dmg = dmg; b.home = home; b.hero = hero;
      b.dir.copy(vel).normalize();
      b.vis = VFX.playerRadius; b.r = 0.22; b.stretch = 1;
      return b;
    },
    spark(pos, n = 8) {
      for (let i = 0; i < n; i++) {
        const s = sparks.find(x => !x.alive);
        if (!s) break;
        s.alive = true; s.life = 0.18 + Math.random() * 0.1;
        s.pos.copy(pos);
        s.vel.set((Math.random() - 0.5) * 12, (Math.random() - 0.2) * 12, (Math.random() - 0.5) * 12);
      }
    },
    showCharge(pos, k, hero) {
      const on = k > 0.02;
      chargeAura.visible = on;
      chargePts.visible = on;
      chargeAura.position.copy(pos);
      chargeAura.scale.setScalar(0.92 + k * 0.22);
      const cols = { wukong: '#FFE066', bajie: '#A855F7', wujing: '#2DD4BF', longma: '#BAE6FD' };
      const col = cols[hero] || '#FFE066';
      chargeRingA.material.uniforms.uCol.value.set(col);
      chargeRingC.material.uniforms.uCol.value.set(col);
      chargeCore.material.uniforms.uCol.value.set(col);
      chargeBeam.material.uniforms.uCol.value.set(col);
      chargeRingA.material.uniforms.uK.value = 0.70 + k * 0.10;
      chargeRingB.material.uniforms.uK.value = 0.58 + k * 0.14;
      chargeRingC.material.uniforms.uK.value = 0.74 + k * 0.06;
      chargeCore.material.uniforms.uK.value = 0.66 + k * 0.12;
      chargeBeam.material.uniforms.uK.value = 0.68 + k * 0.12;
      chargeBeam2.material.uniforms.uK.value = 0.56 + k * 0.12;
      chargeSlash.material.uniforms.uCol.value.set(col);
      chargeSlash.material.uniforms.uK.value = 0.62 + k * 0.14;
      chargeBeam.visible = k > 0.22;
      chargeBeam2.visible = k > 0.22;
      chargeSlash.visible = k > 0.18;
      const t = performance.now() * 0.001;
      for (let i = 0; i < chargePtsN; i++) {
        const a = i / chargePtsN * Math.PI * 2 + t * 2.4;
        const rad = 1.85 - ((t * 1.6 + i * 0.07) % 1) * 1.45;
        chargePos[i * 3] = pos.x + Math.cos(a) * rad;
        chargePos[i * 3 + 1] = pos.y + Math.sin(a * 1.3) * rad * 0.55;
        chargePos[i * 3 + 2] = pos.z + Math.sin(a) * rad * 0.35;
      }
      chargeGeo.attributes.position.needsUpdate = true;
      chargePts.material.color.set(col);
    },
    doSlash(pos, dir, hero) {
      slash.visible = true; slashT = 0.22;
      slash.position.copy(pos).addScaledVector(dir, 2.2);
      slash.lookAt(pos.clone().add(dir));
      const cols = { wukong: '#FFD166', bajie: '#A855F7', wujing: '#2DD4BF', longma: '#BAE6FD' };
      slash.material.uniforms.uCol.value.set(cols[hero] || '#FFD166');
    },
    doBomb(pos) {
      bombRing.visible = true; bombInk.visible = true; bombT = VFX.bombTime; bombOrigin.copy(pos);
      bombRing.position.copy(pos); bombInk.position.copy(pos);
      bombRing.rotation.x = Math.PI / 2; bombInk.rotation.x = Math.PI / 2;
      for (let i = 0; i < staffs.length; i++) {
        const wave = Math.floor(i / 12);
        const a = (i % 12) / 12 * Math.PI * 2 + wave * 0.35;
        staffs[i].visible = true;
        staffs[i].delay = wave * 0.12;
        staffs[i].position.set(pos.x + Math.cos(a) * (8 + wave * 5), pos.y + 14 + wave * 2.4, pos.z - 4 + Math.sin(a) * (8 + wave * 5));
        staffs[i].rotation.set(0.06, a, 0.04);
        staffs[i].scale = 1.05 + wave * 0.08;
      }
    },
    doBeam(from, to, hero) {
      beam.visible = true; beamT = 0.35;
      const mid = from.clone().add(to).multiplyScalar(0.5);
      beam.position.copy(mid);
      beam.scale.set(1, from.distanceTo(to), 1);
      beam.lookAt(to); beam.rotateX(Math.PI / 2);
      const cols = { wukong: '#FFD166', bajie: '#A855F7', wujing: '#2DD4BF', longma: '#BAE6FD' };
      beam.material.uniforms.uCol.value.set(cols[hero] || '#FFD166');
    },
    telegraph(from, to, on) {
      tele.visible = !!on;
      if (!on) return;
      const mid = from.clone().add(to).multiplyScalar(0.5);
      tele.position.copy(mid);
      tele.scale.set(1, from.distanceTo(to), 1);
      tele.lookAt(to); tele.rotateX(Math.PI / 2);
    },
    clearEnemyBullets() { for (const b of eBullets) b.alive = false; },
    update(dt, t, playerPos, cam, scales = {}) {
      const eDt = dt * (scales.enemy ?? 1);
      const pDt = dt * (scales.player ?? 1);
      core.position.copy(playerPos);
      ring.position.copy(playerPos);
      ring.lookAt(cam.position);
      core.scale.setScalar(1 + Math.sin(t * 6) * 0.04);
      if (grazeT > 0) { grazeT -= dt; if (grazeT <= 0) ring.visible = false; }
      for (const b of eBullets) {
        if (!b.alive) continue;
        b.life -= eDt; b.pos.addScaledVector(b.vel, eDt);
        if (b.minAbsX && Math.abs(b.pos.x) < b.minAbsX) { b.pos.x = Math.sign(b.pos.x || 1) * b.minAbsX; b.vel.x = 0; }
        if (b.vel.lengthSq() > 1e-6) b.dir.copy(b.vel).normalize();
        const reach = b.origin ? Math.hypot(playerPos.x - b.origin.x, playerPos.y - b.origin.y) + 8 : 74;
        const far = b.origin && Math.hypot(b.pos.x - b.origin.x, b.pos.y - b.origin.y) > Math.max(36, reach);
        if (b.life <= 0 || b.pos.y < -30 || b.pos.z > cam.position.z - 2.2 || Math.abs(b.pos.x) > 72 || far) b.alive = false;
      }
      for (const b of pBullets) {
        if (!b.alive) continue;
        if (b.home && b.home.alive !== false && b.home.pos) {
          const d = b.home.pos.clone().sub(b.pos).normalize();
          b.vel.lerp(d.multiplyScalar(b.vel.length()), 1 - Math.exp(-4 * pDt));
        }
        b.life -= pDt; b.pos.addScaledVector(b.vel, pDt);
        if (b.vel.lengthSq() > 1e-6) b.dir.copy(b.vel).normalize();
        if (b.life <= 0) b.alive = false;
      }
      writeInstances(eInk, eBullets, true);
      writeInstances(eGlow, eBullets, true);
      writeInstances(pGlow, pBullets, false);
      let sparkN = 0;
      for (const s of sparks) {
        if (!s.alive) continue;
        s.life -= dt; s.pos.addScaledVector(s.vel, dt); s.vel.y -= 6 * dt; s.vel.multiplyScalar(0.92);
        if (s.life <= 0) { s.alive = false; continue; }
        sparkDummy.position.copy(s.pos);
        sparkDummy.scale.setScalar(Math.max(0.05, s.life * 3));
        sparkDummy.rotation.set(0, 0, 0);
        sparkDummy.updateMatrix();
        sparkMesh.setMatrixAt(sparkN++, sparkDummy.matrix);
      }
      sparkMesh.count = sparkN;
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (chargeAura.visible) {
        chargeRingA.rotation.z = t * 1.8;
        chargeRingB.rotation.x = Math.PI / 2 + Math.sin(t * 1.4) * 0.2;
        chargeRingB.rotation.z = -t * 1.3;
        chargeRingC.rotation.y = t * 2.2;
        chargeSlash.rotation.z = t * 1.6;
      }
      if (slashT > 0) { slashT -= dt; slash.scale.setScalar(1 + (0.22 - slashT) * 4); if (slashT <= 0) slash.visible = false; }
      if (bombT > 0) {
        bombT -= dt;
        const u = 1 - bombT / VFX.bombTime;
        bombRing.position.copy(bombOrigin);
        bombInk.position.copy(bombOrigin);
        bombRing.scale.setScalar(1 + u * 62);
        bombInk.scale.setScalar(1.2 + u * 70);
        bombRing.material.uniforms.uK.value = 0.72 * (bombT / VFX.bombTime);
        bombInk.material.uniforms.uK.value = 0.48 * (bombT / VFX.bombTime);
        const elapsed = VFX.bombTime - bombT;
        let staffN = 0;
        for (let i = 0; i < staffs.length; i++) {
          const live = elapsed >= (staffs[i].delay || 0);
          staffs[i].visible = live && bombT > 0.15;
          if (!staffs[i].visible) continue;
          staffs[i].position.y -= dt * 16;
          staffDummy.position.copy(staffs[i].position);
          staffDummy.rotation.copy(staffs[i].rotation);
          staffDummy.scale.set(1.25, staffs[i].scale, 1.25);
          staffDummy.updateMatrix();
          staffMesh.setMatrixAt(staffN++, staffDummy.matrix);
        }
        staffMesh.count = staffN;
        staffMesh.instanceMatrix.needsUpdate = true;
        if (bombT <= 0) { bombRing.visible = false; bombInk.visible = false; staffMesh.count = 0; }
      }
      if (beamT > 0) { beamT -= dt; if (beamT <= 0) beam.visible = false; }
    },
    reset() {
      api.clearEnemyBullets();
      for (const b of pBullets) b.alive = false;
      for (const s of sparks) s.alive = false;
      sparkMesh.count = 0;
      chargeAura.visible = chargePts.visible = slash.visible = bombRing.visible = bombInk.visible = beam.visible = tele.visible = false;
      for (const s of staffs) s.visible = false;
      staffMesh.count = 0;
      core.visible = ring.visible = false;
      eInk.count = eGlow.count = pGlow.count = 0;
    },
  };
  return api;
}
