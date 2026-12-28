import * as THREE from 'three';
import { COMMON } from '../gfx/glsl.js';
import { U, pbr, glow } from '../gfx/engine.js';
import { MeshBuf, displaceRock, ridgeGeometry } from '../actor/mesh.js';

const f = v => ({ value: v });

function skyMat() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...U, uSun: f(new THREE.Vector3(0.28, 0.38, -0.88).normalize()), uMood: f(0) },
    vertexShader: COMMON + /* glsl */ `
      out vec3 vD;
      void main(){ vD = position; gl_Position = (projectionMatrix * viewMatrix * vec4(position + uCam, 1.)).xyww; }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vD; out vec4 o; uniform vec3 uSun; uniform float uMood;
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 zen = mix(vec3(.05,.025,.08), vec3(.025,.012,.04), uMood);
        vec3 mid = mix(vec3(.18,.08,.20), vec3(.10,.03,.10), uMood);
        vec3 hor = mix(vec3(.72,.28,.10), vec3(.32,.08,.06), uMood);
        vec3 c = mix(hor, mid, sat(h*1.7+.12));
        c = mix(c, zen, sat((h-.05)*1.7));
        float mu = sat(dot(d, uSun));
        c += vec3(1.15,.42,.12) * (pow(mu, 10.)*0.28 + pow(mu, 80.)*1.1 + pow(mu, 320.)*3.2);
        vec2 uv = d.xz / max(0.16, d.y+.32);
        float n = fbm(vec3(uv*1.5 + uTime*.01, uTime*.018));
        float cl = smoothstep(.46, .74, n) * sat(h*2.0);
        c = mix(c, mix(vec3(.42,.14,.12), vec3(1.05,.42,.14), n), cl*.5);
        float ridge = fbm(vec3(d.x*3.4, 0.15, d.z*3.4));
        float sil = smoothstep(.04, -.1, h - ridge*.14 + .01);
        c = mix(c, vec3(.04,.02,.035), sil * sat(1.-h*3.2));
        o = vec4(c, 1.);
      }`,
  });
}

function lavaMat() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...U },
    vertexShader: COMMON + /* glsl */ `
      out vec3 vP; out vec2 vUv;
      void main(){ vUv=uv; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec2 vUv; out vec4 o;
      void main(){
        vec2 p = vP.xz * .04;
        float n = fbm(vec3(p + vec2(uTime*.035, -uTime*.028), uTime*.06));
        float n2 = fbm(vec3(p*2.6 - uTime*.045, 1.7));
        float crust = smoothstep(.40, .64, n);
        vec3 hot = mix(vec3(1.35,.22,.03), vec3(1.8,.62,.10), n2);
        vec3 rock = vec3(.045,.02,.022);
        vec3 c = mix(hot, rock, crust);
        c += vec3(1.15,.28,.04) * pow(1.-crust, 3.) * 0.85;
        float dist = length(vP-uCam);
        c = mix(c, uFogCol*1.25, sat(1.-exp(-.009*dist)));
        o = vec4(c, 1.);
      }`,
  });
}

function cloudMat(tint, dens) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...U, uTint: f(new THREE.Color(tint)), uDens: f(dens), uOct: f(4) },
    vertexShader: COMMON + /* glsl */ `
      out vec3 vP; out vec3 vN;
      void main(){
        #ifdef USE_INSTANCING
          vec4 wp = instanceMatrix * vec4(position,1.);
          vP=(modelMatrix*wp).xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        #else
          vP=(modelMatrix*vec4(position,1.)).xyz; vN=normalize(mat3(modelMatrix)*normal);
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; out vec4 o; uniform vec3 uTint; uniform float uDens; uniform float uOct;
      float fbmQ(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ if(float(i)>=uOct) break; s+=a*vnoise(p); p=p*2.11+9.7; a*=.5; } return s; }
      void main(){
        vec3 V = normalize(uCam-vP);
        float nd = sat(dot(normalize(vN), V));
        vec3 q = vP * 0.035 + vec3(uTime * 0.02, uTime * 0.01, -uTime * 0.018);
        float n = fbmQ(q);
        float d = smoothstep(0.42, 0.72, n) * pow(nd, 1.35);
        float dl = fbmQ(q + uKeyDir * 0.08);
        float lightTerm = sat(d - dl + 0.5);
        float g = 0.55; float g2 = g * g;
        float cosT = dot(V, uKeyDir);
        float phase = (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosT, 1.5));
        vec3 lit = vec3(1.0, 0.718, 0.012) * lightTerm * (0.6 + phase * 1.4);
        vec3 shadow = vec3(0.165, 0.082, 0.180);
        vec3 col = mix(shadow, lit, lightTerm);
        col += vec3(1.0, 0.271, 0.0) * sat(1.0 - nd) * 0.25;
        col = mix(col, uTint, 0.18);
        float dist = length(vP - uCam);
        float nearFade = smoothstep(3.0, 8.0, dist);
        float a = d * uDens * nearFade * (1.0 - smoothstep(460.0, 820.0, dist));
        o = vec4(col, sat(a));
      }`,
  });
}

function archMesh() {
  const b = new MeshBuf();
  b.box(2.4, 18, 2.4, -8, 9, 0);
  b.box(2.4, 18, 2.4, 8, 9, 0);
  b.box(20, 2.2, 3.4, 0, 18.2, 0);
  b.box(16, 1.2, 2.6, 0, 20.0, 0);
  b.box(12, 0.7, 2.2, 0, 21.2, 0);
  b.lathe([[0.2, 0], [1.8, 0.2], [2.0, 1.2], [1.3, 1.8], [0.4, 2.0]], -8, 18.2, 0, 0, 0, 0, 12);
  b.lathe([[0.2, 0], [1.8, 0.2], [2.0, 1.2], [1.3, 1.8], [0.4, 2.0]], 8, 18.2, 0, 0, 0, 0, 12);
  b.box(4.2, 2.6, 0.35, 0, 18.4, 1.8);
  b.box(1.2, 3.4, 1.2, -8, 1.7, 0);
  b.box(1.2, 3.4, 1.2, 8, 1.7, 0);
  return b.build();
}

function shrineMesh() {
  const b = new MeshBuf();
  b.box(9, 1.1, 9, 0, 0.55, 0);
  b.box(7.2, 4.6, 7.2, 0, 3.3, 0);
  b.cyl(0.32, 0.38, 4.4, -2.6, 3.3, 2.6);
  b.cyl(0.32, 0.38, 4.4, 2.6, 3.3, 2.6);
  b.cyl(0.32, 0.38, 4.4, -2.6, 3.3, -2.6);
  b.cyl(0.32, 0.38, 4.4, 2.6, 3.3, -2.6);
  b.box(9.2, 0.45, 9.2, 0, 5.7, 0);
  b.cone(6.2, 2.2, 0, 7.1, 0, 0, Math.PI / 4, 0, 4);
  b.box(7.4, 0.35, 7.4, 0, 6.3, 0);
  b.lathe([[0.35, 0], [1.4, 0.2], [1.5, 1.3], [1.0, 1.7]], 0, 1.2, 0);
  return b.build();
}

function dingMesh() {
  const b = new MeshBuf();
  b.lathe([[1.3, 0], [2.8, 0.3], [3.0, 1.7], [2.3, 2.5], [2.6, 2.85], [1.7, 3.05]], 0, 0, 0, 0, 0, 0, 24);
  b.torus(2.7, 0.16, 0, 2.7, 0, Math.PI / 2, 0, 0);
  b.cyl(0.18, 0.22, 1.8, -2.3, 1.5, 0, 0, 0, 0.55);
  b.cyl(0.18, 0.22, 1.8, 2.3, 1.5, 0, 0, 0, -0.55);
  b.cyl(0.18, 0.22, 1.8, 0, 1.5, -2.3, 0.55, 0, 0);
  return b.build();
}

function steleMesh() {
  const b = new MeshBuf();
  b.box(2.6, 7.6, 0.7, 0, 3.8, 0);
  b.box(3.2, 0.5, 1.15, 0, 7.7, 0);
  b.box(3.4, 0.6, 1.5, 0, 0.3, 0);
  return b.build();
}

export function createWorld(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 20), skyMat());
  sky.frustumCulled = false;
  group.add(sky);

  const lava = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2400, 1, 1), lavaMat());
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(0, -22, -700);
  group.add(lava);

  const rock = pbr({ alb: '#1C1517', metal: 0.12, rough: 0.8, bump: 0.48, rim: 0.72, paint: 4, emi: '#3a0c04', emiK: 0.18 });
  const rockFar = pbr({ alb: '#140e12', metal: 0.08, rough: 0.88, bump: 0.34, rim: 0.48, paint: 4 });
  const stone = pbr({ alb: '#4a3428', metal: 0.16, rough: 0.64, bump: 0.3, rim: 0.52, paint: 5 });
  const bronze = pbr({ alb: '#8a6230', metal: 0.84, rough: 0.32, bump: 0.16, rim: 0.68, paint: 5, emi: '#3a1808', emiK: 0.22 });
  const cliff = pbr({ alb: '#24181a', metal: 0.1, rough: 0.82, bump: 0.42, rim: 0.62, paint: 4, emi: '#4a1006', emiK: 0.28 });

  const peaks = [];
  const addRidge = (x, y, z, w, h, d, seed, far = false) => {
    const m = new THREE.Mesh(ridgeGeometry(w, h, d, seed, far ? 18 : 26), far ? rockFar : rock);
    m.position.set(x, y, z);
    group.add(m);
    peaks.push(m);
    return m;
  };

  for (let i = 0; i < 22; i++) {
    const z = 60 - i * 70;
    const side = i % 2 ? 1 : -1;
    addRidge(side * (92 + (i % 4) * 8), -24, z, 70 + (i % 3) * 12, 78 + (i % 5) * 16, 90, i * 1.7);
    addRidge(-side * (140 + (i % 3) * 18), -28, z - 24, 96, 110 + (i % 4) * 18, 120, i * 2.1 + 3, true);
    addRidge(side * (190 + (i % 3) * 16), -32, z + 16, 120, 140 + (i % 3) * 24, 140, i * 1.3 + 8, true);
  }
  addRidge(10, -26, -1320, 180, 230, 200, 4.2);
  addRidge(-90, -30, -1420, 150, 180, 170, 7.1, true);
  addRidge(130, -32, -1480, 160, 200, 180, 9.4, true);

  for (let i = 0; i < 12; i++) {
    const z = -480 - i * 40;
    const wallL = new THREE.Mesh(displaceRock(new THREE.BoxGeometry(16, 78, 34, 5, 10, 6), 2.6, 0.07), cliff);
    wallL.position.set(-54, 10, z);
    const wallR = wallL.clone(); wallR.position.x = 54;
    group.add(wallL, wallR);
  }

  const arch = new THREE.Mesh(archMesh(), stone);
  arch.position.set(0, -2, -140);
  group.add(arch);
  const arch2 = arch.clone();
  arch2.position.set(8, -1, -300);
  arch2.rotation.y = 0.1;
  group.add(arch2);

  const shrine = new THREE.Mesh(shrineMesh(), stone);
  shrine.position.set(-24, 6, -640);
  shrine.rotation.y = 0.35;
  group.add(shrine);
  const shrine2 = shrine.clone();
  shrine2.position.set(26, 4, -760);
  shrine2.rotation.y = -0.45;
  group.add(shrine2);

  const beam = pbr({ alb: '#3a2418', metal: 0.22, rough: 0.68, bump: 0.22, paint: 2 });
  const chainM = pbr({ alb: '#6a5a48', metal: 0.7, rough: 0.4, bump: 0.08, rim: 0.4 });
  for (let i = 0; i < 10; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(11, 0.32, 2.0), beam);
    plank.position.set(Math.sin(i * 0.7) * 1.6, 11 + Math.sin(i * 0.55) * 0.7, -560 - i * 7);
    group.add(plank);
  }
  for (const x of [-5.2, 5.2]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 72, 6), chainM);
    chain.rotation.x = Math.PI / 2;
    chain.position.set(x, 13.2, -592);
    group.add(chain);
  }

  const ding = new THREE.Mesh(dingMesh(), bronze);
  ding.position.set(0, 2, -1220);
  ding.scale.setScalar(3.4);
  group.add(ding);

  const vortex = new THREE.Mesh(new THREE.TorusGeometry(10, 1.4, 10, 36), glow({ col: '#ff6a22', k: 2.4, soft: 1.1 }));
  vortex.position.set(0, 16, -1240);
  vortex.rotation.x = Math.PI / 2.4;
  group.add(vortex);

  const stele = new THREE.Mesh(steleMesh(), stone);
  stele.position.set(-18, 4, -180);
  group.add(stele);
  const stele2 = stele.clone();
  stele2.position.set(20, 5, -230);
  group.add(stele2);

  const fallMat = lavaMat();
  for (const [x, z] of [[-48, -520], [50, -700], [-46, -840]]) {
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(9, 40, 1, 10), fallMat);
    fall.position.set(x, 6, z);
    fall.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(fall);
  }

  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  const puffMat = cloudMat('#8a4030', 0.52);
  const puffN = 72;
  const puffs = new THREE.InstancedMesh(puffGeo, puffMat, puffN);
  puffs.frustumCulled = false;
  puffs.renderOrder = 10;
  const dummy = new THREE.Object3D();
  const puffState = [];
  for (let i = 0; i < puffN; i++) {
    const s = { x: (Math.random() - 0.5) * 150, y: 2 + Math.random() * 34, z: 30 - Math.random() * 1400, r: 8 + Math.random() * 16, p: Math.random() * 6.28 };
    puffState.push(s);
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.r, s.r * 0.62, s.r);
    dummy.updateMatrix();
    puffs.setMatrixAt(i, dummy.matrix);
  }
  group.add(puffs);

  const seaMat = cloudMat('#4a2838', 0.62);
  const seaN = 24;
  const sea = new THREE.InstancedMesh(puffGeo, seaMat, seaN);
  sea.frustumCulled = false;
  sea.renderOrder = 10;
  for (let i = 0; i < seaN; i++) {
    dummy.position.set((Math.random() - 0.5) * 420, -8 + Math.random() * 7, -Math.random() * 1600);
    dummy.scale.set(20 + Math.random() * 24, 6 + Math.random() * 5, 20 + Math.random() * 24);
    dummy.updateMatrix();
    sea.setMatrixAt(i, dummy.matrix);
  }
  group.add(sea);

  const emberN = 180;
  const ePos = new Float32Array(emberN * 3);
  const eSeed = new Float32Array(emberN);
  for (let i = 0; i < emberN; i++) {
    ePos[i * 3] = (Math.random() - 0.5) * 80;
    ePos[i * 3 + 1] = Math.random() * 50;
    ePos[i * 3 + 2] = -Math.random() * 80;
    eSeed[i] = Math.random();
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  eGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 1));
  const embers = new THREE.Points(eGeo, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...U, uHero: f(new THREE.Vector3()) },
    vertexShader: COMMON + /* glsl */ `
      in float aSeed; uniform vec3 uHero; out float vA;
      void main(){
        vec3 p = position;
        float side = aSeed < 0.5 ? -1.0 : 1.0;
        p.x = uHero.x + side * (26.0 + aSeed * 16.0) + sin(uTime*1.7+aSeed*20.)*1.6;
        p.y += uHero.y - 8. + mod(position.y + uTime*(2.2+aSeed*3.), 46.);
        p.z += uHero.z - 10. - mod(aSeed*80. + uTime*(6.+aSeed*8.), 80.);
        vA = .35 + .65*aSeed;
        vec4 mv = viewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (16. + aSeed*20.) / max(1., -mv.z) * 18.;
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in float vA; out vec4 o;
      void main(){
        vec2 q = gl_PointCoord*2.-1.; float d = dot(q,q); if(d>1.) discard;
        float a = min(0.35, (1.-d)*vA);
        o = vec4(vec3(1.7,.58,.12)*a*2.3, a);
      }`,
  }));
  embers.frustumCulled = false;
  embers.renderOrder = 5;
  group.add(embers);

  const smokeN = 8;
  const smoke = new THREE.InstancedMesh(puffGeo, cloudMat('#3a2428', 0.26), smokeN);
  smoke.frustumCulled = false;
  smoke.renderOrder = 5;
  const smokeState = [];
  for (let i = 0; i < smokeN; i++) smokeState.push({ x: (Math.random() - 0.5) * 70, y: Math.random() * 28, z: -Math.random() * 60, r: 3 + Math.random() * 5, p: Math.random() * 6 });
  group.add(smoke);

  let mood = 0;
  return {
    group, sky, lava, peaks, vortex,
    setMood(k) { mood = k; sky.material.uniforms.uMood.value = k; },
    setQuality(q) {
      const low = q === 'low';
      puffs.count = low ? 40 : 72;
      embers.geometry.setDrawRange(0, low ? 90 : 180);
      puffMat.uniforms.uOct.value = low ? 3 : 4;
      seaMat.uniforms.uOct.value = low ? 3 : 4;
    },
    update(dt, t, hero) {
      sky.position.copy(hero);
      embers.material.uniforms.uHero.value.copy(hero);
      vortex.rotation.z = t * 0.35;
      vortex.material.uniforms.uK.value = 2.1 + Math.sin(t * 1.4) * 0.4;
      for (let i = 0; i < puffN; i++) {
        const s = puffState[i];
        dummy.position.set(s.x + Math.sin(t * 0.15 + s.p) * 3, s.y + Math.sin(t * 0.22 + s.p) * 1.4, s.z);
        dummy.scale.set(s.r, s.r * 0.62, s.r);
        dummy.rotation.set(0, t * 0.02 + s.p, 0);
        dummy.updateMatrix();
        puffs.setMatrixAt(i, dummy.matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < smokeN; i++) {
        const s = smokeState[i];
        dummy.position.set(hero.x + s.x + Math.sin(t + s.p) * 2, hero.y + s.y + Math.sin(t * 0.7 + s.p) * 1.5, hero.z + s.z);
        dummy.scale.setScalar(s.r);
        dummy.updateMatrix();
        smoke.setMatrixAt(i, dummy.matrix);
      }
      smoke.instanceMatrix.needsUpdate = true;
    },
  };
}
