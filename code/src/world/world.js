import * as THREE from 'three';
import { COMMON } from '../gfx/glsl.js';
import { U, pbr, glow } from '../gfx/engine.js';
import { MeshBuf, ridgeGeometry, roofGeometry, cloudClusterGeometry, cliffWallGeometry } from '../actor/mesh.js';

const f = v => ({ value: v });

function skyMat() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...U, uSun: f(new THREE.Vector3(0.28, 0.38, -0.88).normalize()), uMood: f(0) },
    vertexShader: COMMON + /* glsl */ `
      out vec3 vD;
      void main(){ vD = position; gl_Position = (projectionMatrix * viewMatrix * vec4(position + uCam, 1.)).xyww; }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vD; out vec4 fragColor; uniform vec3 uSun; uniform float uMood;
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 zen = mix(vec3(.038,.012,.062), vec3(.028,.006,.018), uMood);
        vec3 mid = mix(vec3(.28,.042,.18), vec3(.36,.022,.045), uMood);
        vec3 hor = mix(vec3(.78,.28,.08), vec3(.38,.04,.028), uMood);
        vec3 c = mix(hor, mid, sat(h*1.22+.02));
        c = mix(c, zen, sat((h-.04)*1.62));
        float mu = sat(dot(d, uSun));
        c += vec3(1.12,.46,.12) * (pow(mu, 7.)*0.10 + pow(mu, 36.)*0.78 + pow(mu, 220.)*2.6);
        vec2 uv = d.xz / max(0.16, d.y+.32);
        float n = fbm(vec3(uv*1.55 + uTime*.012, uTime*.016));
        float n2 = fbm(vec3(uv*3.4 - uTime*.008, 1.7));
        float cl = smoothstep(.34, .70, n * 0.7 + n2 * 0.3) * sat(h*1.6 + 0.08);
        vec3 cloudLit = mix(vec3(.28,.08,.14), vec3(1.05,.48,.16), n);
        c = mix(c, cloudLit, cl*.48);
        float ridge = fbm(vec3(d.x*3.2, 0.16, d.z*3.2));
        float sil = smoothstep(.16, -.18, h - ridge*.26 + .01);
        c = mix(c, vec3(.022,.008,.016), sil * sat(1.18-h*2.4));
        float corridor = 1.0 - smoothstep(0.14, 0.54, abs(d.x) + abs(d.y - 0.04) * 0.28);
        c *= mix(1.0, 0.42, corridor * sat(0.82 - h));
        c *= mix(1.0, 0.78, uMood);
        fragColor = vec4(c, 1.);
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
      in vec3 vP; in vec2 vUv; out vec4 fragColor;
      void main(){
        vec2 flow = vec2(uTime*.038, -uTime*.048);
        vec2 p = vP.xz * .018 + flow;
        p += 1.85 * vec2(fbm(vec3(p*0.62, 0.4)), fbm(vec3(p*0.62+3.1, 1.2)));
        p += 0.72 * vec2(fbm(vec3(p*1.7, 1.8)), fbm(vec3(p*1.7+5.2, 0.6)));
        float n = fbm(vec3(p, uTime*.048));
        float n2 = fbm(vec3(p*2.4 - flow*1.8, 1.7));
        vec2 cell = floor(p * 2.4);
        vec2 f = fract(p * 2.4);
        float f1 = 8.0, f2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 rnd = vec2(hash2(cell + g), hash2(cell + g + 19.7));
          float d = length(g + rnd - f);
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
        }
        float edge = f2 - f1;
        float crack = 1.0 - smoothstep(0.008, 0.048, edge);
        float crust = smoothstep(.10, .52, n * 0.58 + n2 * 0.42);
        vec3 hot = mix(vec3(1.28,.28,.04), vec3(1.55,.62,.14), n2);
        vec3 rock = vec3(.028,.012,.010);
        vec3 c = mix(hot * 0.78, rock, crust * 0.88);
        c += vec3(1.62,.62,.14) * crack * (0.86 + 0.40 * n2);
        c += vec3(0.48,.14,.03) * pow(1.-crust, 2.2) * 0.18;
        float flowBand = 0.52 + 0.48 * sin(vP.z * 0.018 + n * 5.6 + uTime * 0.62);
        c *= 0.62 + 0.38 * flowBand;
        float corridor = 1.0 - smoothstep(8.0, 42.0, abs(vP.x));
        c *= mix(0.78, 0.16, corridor);
        c *= 0.82;
        float dist = length(vP-uCam);
        c = mix(c, uFogCol*1.15, sat(1.-exp(-.01*dist)));
        fragColor = vec4(c, 1.);
      }`,
  });
}

function cloudMat(tint, dens) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...U, uTint: f(new THREE.Color(tint)), uDens: f(dens), uOct: f(4) },
    vertexShader: COMMON + /* glsl */ `
      out vec3 vP; out vec3 vN; out vec3 vLocal;
      void main(){
        vLocal = position;
        #ifdef USE_INSTANCING
          vec4 wp = instanceMatrix * vec4(position,1.);
          vP=(modelMatrix*wp).xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        #else
          vP=(modelMatrix*vec4(position,1.)).xyz; vN=normalize(mat3(modelMatrix)*normal);
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; in vec3 vLocal; out vec4 fragColor; uniform vec3 uTint; uniform float uDens; uniform float uOct;
      float fbmQ(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ if(float(i)>=uOct) break; s+=a*vnoise(p); p=p*2.11+9.7; a*=.5; } return s; }
      void main(){
        vec3 V = normalize(uCam-vP);
        float nd = sat(dot(normalize(vN), V));
        vec3 q = vP * 0.026 + vec3(uTime * 0.018, uTime * 0.01, -uTime * 0.016);
        float n = fbmQ(q);
        float nEdge = fbmQ(q * 1.85 + 4.2);
        float thickness = mix(0.18, 1.0, pow(nd, 1.35));
        float shape = thickness * smoothstep(0.16, 0.74, nEdge * 0.62 + n * 0.38);
        float d = smoothstep(0.22, 0.78, n) * shape * (0.55 + 0.45 * nEdge);
        d *= smoothstep(0.00, 0.52, nd);
        float rad = length(vLocal);
        d *= 1.0 - smoothstep(0.48, 1.28, rad);
        d *= smoothstep(0.0, 0.18, nd);
        d *= smoothstep(0.0, 0.42, nd);
        d *= smoothstep(0.0, 0.28, nd);
        float dl = fbmQ(q + uKeyDir * 0.12);
        float lightTerm = sat(d - dl + 0.54);
        float g = 0.55; float g2 = g * g;
        float cosT = dot(V, uKeyDir);
        float phase = (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosT, 1.5));
        vec3 lit = vec3(1.18, 0.82, 0.36) * lightTerm * (0.58 + phase * 1.65);
        vec3 shadow = vec3(0.10, 0.038, 0.12);
        vec3 col = mix(shadow, lit, lightTerm);
        float rim = pow(1.0 - nd, 1.35);
        col += vec3(1.22, 0.96, 0.58) * rim * (1.22 + phase * 1.35);
        col += vec3(0.92, 0.34, 0.08) * sat(1.0 - nd) * 0.18;
        col *= 0.74 + 0.48 * lightTerm;
        col = mix(col, uTint, 0.06);
        col *= 0.90 + 0.24 * lightTerm;
        float dist = length(vP - uCam);
        float nearFade = smoothstep(3.0, 18.0, dist);
        float center = smoothstep(16.0, 34.0, abs(vP.x)) + smoothstep(9.0, 20.0, abs(vP.y - 14.0));
        float corridorKeep = mix(0.12, 1.0, sat(center));
        float a = d * uDens * nearFade * corridorKeep * (1.0 - smoothstep(460.0, 820.0, dist)) * 0.82;
        fragColor = vec4(col, sat(a));
      }`,
  });
}

function archMesh() {
  const b = new MeshBuf();
  b.cyl(1.20, 1.42, 22, -22.0, 11, 0, 0, 0, 0, 14);
  b.cyl(1.20, 1.42, 22, 22.0, 11, 0, 0, 0, 0, 14);
  b.cyl(1.05, 1.22, 20, -8.4, 10, 0, 0, 0, 0, 14);
  b.cyl(1.05, 1.22, 20, 8.4, 10, 0, 0, 0, 0, 14);
  b.box(48, 1.6, 3.4, 0, 22.2, 0);
  b.box(44, 1.0, 2.6, 0, 23.6, 0);
  b.addGeo(roofGeometry(54, 10.2, 3.1, 1.6), 0, 24.2, 0);
  b.addGeo(roofGeometry(16, 7.4, 1.8, 1.1), -22.0, 22.6, 0);
  b.addGeo(roofGeometry(16, 7.4, 1.8, 1.1), 22.0, 22.6, 0);
  b.box(7.2, 2.6, 0.32, 0, 22.8, 1.95);
  b.box(2.2, 2.6, 2.2, -22.0, 1.3, 0);
  b.box(2.2, 2.6, 2.2, 22.0, 1.3, 0);
  b.box(2.8, 1.8, 0.45, -22.0, 21.2, 1.8);
  b.box(2.8, 1.8, 0.45, 22.0, 21.2, 1.8);
  b.box(1.4, 8.5, 1.4, 22.0, 16.5, 0, 0.18, 0, 0.08);
  return b.build();
}

function shrineMesh() {
  const b = new MeshBuf();
  b.box(10, 1.0, 10, 0, 0.5, 0);
  b.box(7.4, 4.2, 7.4, 0, 3.1, 0);
  b.cyl(0.28, 0.34, 4.4, -2.7, 3.2, 2.7, 0, 0, 0, 10);
  b.cyl(0.28, 0.34, 4.4, 2.7, 3.2, 2.7, 0, 0, 0, 10);
  b.cyl(0.28, 0.34, 4.4, -2.7, 3.2, -2.7, 0, 0, 0, 10);
  b.cyl(0.28, 0.34, 4.4, 2.7, 3.2, -2.7, 0, 0, 0, 10);
  b.box(9.6, 0.38, 9.6, 0, 5.55, 0);
  b.lathe([[0.2, 0], [5.4, 0.15], [4.6, 0.7], [2.4, 1.5], [0.3, 1.9]], 0, 5.7, 0, 0, 0, 0, 8);
  b.box(8.2, 0.22, 8.2, 0, 6.15, 0);
  b.box(3.4, 0.18, 4.2, 0, 6.55, 3.4, 0.42, 0, 0);
  b.box(3.4, 0.18, 4.2, 0, 6.55, -3.4, -0.42, 0, 0);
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

function pagodaMesh() {
  const b = new MeshBuf();
  b.box(8.4, 1.2, 8.4, 0, 0.6, 0);
  for (let i = 0; i < 4; i++) {
    const y = 1.4 + i * 4.2;
    const s = 1 - i * 0.14;
    b.box(6.2 * s, 3.2, 6.2 * s, 0, y + 1.6, 0);
    b.addGeo(roofGeometry(9.2 * s, 9.2 * s, 1.35, 0.72), 0, y + 3.15, 0);
    b.box(7.6 * s, 0.18, 7.6 * s, 0, y + 3.12, 0);
  }
  b.cyl(0.18, 0.28, 2.4, 0, 19.2, 0, 0, 0, 0, 8);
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
  lava.position.set(0, -28, -700);
  group.add(lava);

  const rock = pbr({ alb: '#A86A4C', metal: 0.04, rough: 0.70, bump: 0.20, rim: 1.12, paint: 4, emi: '#c04814', emiK: 0.36 });
  const rockFar = pbr({ alb: '#7A5248', metal: 0.02, rough: 0.76, bump: 0.14, rim: 0.92, paint: 4, emi: '#8a2c12', emiK: 0.26 });
  const stone = pbr({ alb: '#B07A58', metal: 0.08, rough: 0.58, bump: 0.18, rim: 0.98, paint: 4, emi: '#a03812', emiK: 0.30 });
  const bronze = pbr({ alb: '#8A6230', metal: 0.86, rough: 0.30, bump: 0.12, rim: 0.82, paint: 5, emi: '#3a1808', emiK: 0.12 });
  const cliff = pbr({ alb: '#A8684C', metal: 0.04, rough: 0.70, bump: 0.20, rim: 1.12, paint: 4, emi: '#c04014', emiK: 0.38 });

  const peaks = [];
  const nearBuf = new MeshBuf();
  const farBuf = new MeshBuf();
  const addRidge = (x, y, z, w, h, d, seed, far = false) => {
    const geo = ridgeGeometry(w, h, d, seed, far ? 16 : 22);
    (far ? farBuf : nearBuf).addGeo(geo, x, y, z);
    peaks.push({ x, y, z });
    return geo;
  };

  for (let i = 0; i < 22; i++) {
    const z = 60 - i * 70;
    const side = i % 2 ? 1 : -1;
    addRidge(side * (102 + (i % 4) * 10), -28, z, 108 + (i % 3) * 16, 78 + (i % 5) * 14, 132, i * 1.7);
    addRidge(-side * (148 + (i % 3) * 18), -30, z - 24, 136, 96 + (i % 4) * 14, 156, i * 2.1 + 3, true);
    addRidge(side * (198 + (i % 3) * 16), -34, z + 16, 158, 118 + (i % 3) * 18, 176, i * 1.3 + 8, true);
  }
  addRidge(22, -24, -1280, 260, 188, 270, 4.2);
  addRidge(28, -20, -1280, 92, 78, 96, 4.8);
  addRidge(-96, -32, -1420, 180, 142, 200, 7.1, true);
  addRidge(138, -34, -1480, 190, 156, 210, 9.4, true);
  group.add(new THREE.Mesh(nearBuf.build(), rock));
  group.add(new THREE.Mesh(farBuf.build(), rockFar));

  const wallGeo = cliffWallGeometry(18, 84, 38, 2.4);
  const walls = new THREE.InstancedMesh(wallGeo, cliff, 24);
  const wallDummy = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    const z = -480 - i * 40;
    wallDummy.position.set(-96, 8, z); wallDummy.rotation.set(0, 0, 0); wallDummy.scale.set(1, 1, 1); wallDummy.updateMatrix();
    walls.setMatrixAt(i * 2, wallDummy.matrix);
    wallDummy.position.x = 96; wallDummy.updateMatrix();
    walls.setMatrixAt(i * 2 + 1, wallDummy.matrix);
  }
  group.add(walls);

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
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(11, 0.32, 2.0), beam, 10);
  const plankDummy = new THREE.Object3D();
  for (let i = 0; i < 10; i++) {
    plankDummy.position.set(Math.sin(i * 0.7) * 1.6, 11 + Math.sin(i * 0.55) * 0.7, -560 - i * 7);
    plankDummy.rotation.set(0, 0, 0); plankDummy.scale.set(1, 1, 1); plankDummy.updateMatrix();
    planks.setMatrixAt(i, plankDummy.matrix);
  }
  group.add(planks);
  const chains = new MeshBuf();
  chains.cyl(0.08, 0.08, 72, -5.2, 13.2, -592, Math.PI / 2, 0, 0, 6);
  chains.cyl(0.08, 0.08, 72, 5.2, 13.2, -592, Math.PI / 2, 0, 0, 6);
  group.add(new THREE.Mesh(chains.build(), chainM));

  const ding = new THREE.Mesh(dingMesh(), bronze);
  ding.position.set(0, -18, -2480);
  ding.scale.setScalar(1.4);
  group.add(ding);

  const vortex = new THREE.Mesh(new THREE.TorusGeometry(10, 1.4, 10, 36), glow({ col: '#ff6a22', k: 2.4, soft: 1.1 }));
  vortex.position.set(0, 16, -1240);
  vortex.rotation.x = Math.PI / 2.4;
  group.add(vortex);

  const pagoda = new THREE.Mesh(pagodaMesh(), stone);
  pagoda.position.set(-36, -2, -420);
  pagoda.rotation.y = 0.4;
  group.add(pagoda);
  const pagoda2 = pagoda.clone();
  pagoda2.position.set(42, -4, -880);
  pagoda2.rotation.y = -0.55;
  pagoda2.scale.setScalar(0.82);
  group.add(pagoda2);

  const steles = new THREE.InstancedMesh(steleMesh(), stone, 2);
  const steleDummy = new THREE.Object3D();
  steleDummy.position.set(-18, 4, -180); steleDummy.updateMatrix(); steles.setMatrixAt(0, steleDummy.matrix);
  steleDummy.position.set(20, 5, -230); steleDummy.updateMatrix(); steles.setMatrixAt(1, steleDummy.matrix);
  group.add(steles);

  const fallMat = lavaMat();
  const fallBuf = new MeshBuf();
  for (const [x, z] of [[-52, -520], [54, -700], [-50, -840]]) {
    fallBuf.addGeo(new THREE.PlaneGeometry(9, 40, 1, 8), x, 6, z, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
  }
  group.add(new THREE.Mesh(fallBuf.build(), fallMat));

  const puffGeo = cloudClusterGeometry(3.7);
  const puffMat = cloudMat('#e08a48', 1.22);
  const puffN = 32;
  const puffs = new THREE.InstancedMesh(puffGeo, puffMat, puffN);
  puffs.frustumCulled = false;
  puffs.renderOrder = 10;
  const dummy = new THREE.Object3D();
  const puffState = [];
  for (let i = 0; i < puffN; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const s = { x: side * (36 + Math.random() * 48), y: Math.random() < 0.55 ? -8 + Math.random() * 12 : 18 + Math.random() * 18, z: 30 - Math.random() * 1400, r: 12 + Math.random() * 16, p: Math.random() * 6.28 };
    puffState.push(s);
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.r * 0.96, s.r * 0.62, s.r * 0.96);
    dummy.updateMatrix();
    puffs.setMatrixAt(i, dummy.matrix);
  }
  group.add(puffs);

  const seaMat = cloudMat('#9a5460', 1.12);
  const seaN = 24;
  const sea = new THREE.InstancedMesh(puffGeo, seaMat, seaN);
  sea.frustumCulled = false;
  sea.renderOrder = 8;
  for (let i = 0; i < seaN; i++) {
    dummy.position.set((Math.random() - 0.5) * 480, -12 + Math.random() * 8, -Math.random() * 1600);
    dummy.scale.set(28 + Math.random() * 32, 12 + Math.random() * 10, 28 + Math.random() * 32);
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
      in float vA; out vec4 fragColor;
      void main(){
        vec2 q = gl_PointCoord*2.-1.; float d = dot(q,q); if(d>1.) discard;
        float a = min(0.32, (1.-d)*vA);
        fragColor = vec4(vec3(1.55,.52,.12)*a*2.1, a);
      }`,
  }));
  embers.frustumCulled = false;
  embers.renderOrder = 14;
  group.add(embers);

  const smokeN = 8;
  const smoke = new THREE.InstancedMesh(puffGeo, cloudMat('#3a2428', 0.26), smokeN);
  smoke.frustumCulled = false;
  smoke.renderOrder = 12;
  const smokeState = [];
  for (let i = 0; i < smokeN; i++) smokeState.push({ x: (Math.random() - 0.5) * 70, y: Math.random() * 28, z: -Math.random() * 60, r: 3 + Math.random() * 5, p: Math.random() * 6 });
  group.add(smoke);

  let mood = 0;
  return {
    group, sky, lava, peaks, vortex,
    setMood(k) {
      mood = k;
      sky.material.uniforms.uMood.value = k;
      lava.position.y = -28 + k * 8;
    },
    setQuality(q) {
      const low = q === 'low';
      puffs.count = low ? 20 : 32;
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
        dummy.scale.set(s.r * 0.92, s.r * 0.78, s.r * 0.92);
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
