import * as THREE from 'three';
import { COMMON } from '../gfx/glsl.js';
import { U, pbr, glow } from '../gfx/engine.js';
import {
  MeshBuf, capeGeometry, ribbonGeometry,   plumeGeometry, skullGeometry, sculptSkull,
  antlerGeometry, hairLock, pigEarGeometry, bladeGeometry, crescentGeometry,
  limbGeometry, plateGeometry, featherChainGeometry, cloudLobeGeometry,
  torsoGeometry, bootGeometry, humanoidTorso, prepareSmooth, mergeIndexed,
} from './mesh.js';

const f = v => ({ value: v });

export const HEROES = [
  { id: 'wukong', name: '孙悟空', title: '齐天大圣', role: '极速突进 · 均衡压制', speed: 38, dodge: 14, fireRate: 11, dmg: 18, color: '#D9A13B', blurb: '金箍连射 · 毫毛分身 · 如意横扫' },
  { id: 'bajie', name: '猪八戒', title: '天蓬元帅', role: '重装轰炸 · 宽幅压制', speed: 28, dodge: 10, fireRate: 6.5, dmg: 34, color: '#C89B3C', blurb: '钯风散射 · 天河水雷 · 倒打一钯' },
  { id: 'wujing', name: '沙和尚', title: '卷帘大将', role: '阵地激光 · 精准穿透', speed: 32, dodge: 12, fireRate: 9, dmg: 22, color: '#2DD4BF', blurb: '流沙贯通 · 九星念珠 · 月牙旋风' },
  { id: 'longma', name: '白龙马', title: '玉龙三太子', role: '锁定追踪 · 极速游击', speed: 36, dodge: 15, fireRate: 10, dmg: 16, color: '#7DD3FC', blurb: '玉龙剑雨 · 双龙戏珠 · 龙尾剑弧' },
];

const INK = {
  wukong: { rimPower: 3.0, ink: 0.70, gold: 0.85, goldCol: '#FFB703' },
  bajie: { rimPower: 2.8, ink: 0.75, gold: 0.60, goldCol: '#FFB703' },
  wujing: { rimPower: 3.2, ink: 0.70, gold: 0.50, goldCol: '#7ED9C8' },
  longma: { rimPower: 3.4, ink: 0.60, gold: 0.55, goldCol: '#D4F1FC' },
};

function hm(id, opts) { return pbr({ ...INK[id], ...opts }); }

function clothMat(alb, emi = '#000000', opacity = 1) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    transparent: opacity < 0.999, depthWrite: opacity >= 0.999,
    uniforms: { ...U, uAlb: f(new THREE.Color(alb)), uEmi: f(new THREE.Color(emi)), uWind: f(1), uHit: f(0), uOpacity: f(opacity) },
    vertexShader: COMMON + /* glsl */ `
      uniform float uWind; out vec3 vP; out vec3 vN; out vec2 vUv;
      void main(){
        vUv = uv; vec3 p = position; float t = uv.y;
        float w = sin(uTime*3.4 + t*7. + position.x*5.) * (0.05 + t*0.55) * uWind;
        p.z -= w + t*t*0.28; p.x += sin(uTime*2.2 + t*4.5) * t * 0.12 * uWind;
        vP = (modelMatrix * vec4(p,1.)).xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; in vec2 vUv; out vec4 fragColor;
      uniform vec3 uAlb, uEmi; uniform float uHit, uOpacity;
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N=-N;
        vec3 V = normalize(uCam-vP);
        float nd = sat(dot(N,V)); float nl = sat(dot(N,uKeyDir)*.5+.5);
        float fold = fbm(vec3(vUv*vec2(7.,13.), uTime*.18));
        vec3 alb = uAlb * (.52+.52*fold);
        vec3 c = alb * (uAmbSky*.48 + uKeyCol*.78*nl + vec3(0.06,0.025,0.018));
        c *= 0.62 + 0.48 * fold;
        float fres = pow(1.-nd, 2.2);
        c = mix(c, vec3(0.071,0.043,0.094), smoothstep(0.42,0.92,fres)*0.62);
        c += vec3(1.0,0.72,0.18) * smoothstep(0.28,0.82,fres) * 0.50;
        c *= 0.88 + 0.18 * nl;
        c *= 0.74 + 0.36 * fold;
        c += uEmi + vec3(1.)*uHit;
        fragColor = vec4(c, uOpacity);
      }`,
  });
}

function add(group, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  group.add(m); return m;
}

function markKeep(obj) {
  obj.userData.keep = true;
  obj.traverse(c => { c.userData.keep = true; });
  return obj;
}

function mergeGeos(geos) {
  return mergeIndexed(geos);
}

function mergeStatic(visual) {
  visual.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(visual.matrixWorld).invert();
  const buckets = new Map();
  const doomed = [];
  visual.traverse(o => {
    if (!o.isMesh || o.userData.keep) return;
    if (o.material?.transparent) return;
    let p = o.parent;
    while (p && p !== visual) {
      if (p.userData.keep) return;
      p = p.parent;
    }
    const geo = prepareSmooth(o.geometry.clone());
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [] });
    buckets.get(key).geos.push(geo);
    doomed.push(o);
  });
  for (const o of doomed) o.parent?.remove(o);
  for (const bucket of buckets.values()) {
    visual.add(new THREE.Mesh(mergeGeos(bucket.geos), bucket.mat));
  }
}

function skull(r, profile) {
  const geo = new THREE.SphereGeometry(r, 56, 42);
  return sculptSkull(geo, r, profile, 1);
}

function cloudPad(color, rim = '#ffe08a', tail = false, style = 'cluster') {
  const g = new THREE.Group();
  const mat = pbr({ alb: color, metal: 0.02, rough: 0.46, bump: 0.08, rim: 1.05, sheen: 0.78, wrap: 0.48, ink: 0.32, gold: 0.42, goldCol: rim });
  const underCol = new THREE.Color(color).multiplyScalar(0.38).lerp(new THREE.Color('#3a180c'), 0.42);
  const under = pbr({ alb: '#' + underCol.getHexString(), metal: 0.02, rough: 0.68, bump: 0.12, rim: 0.48, sheen: 0.22, wrap: 0.28, ink: 0.46, gold: 0.10 });
  const buf = new MeshBuf();
  const shade = new MeshBuf();
  const wide = style === 'wide' ? 1.22 : style === 'crystal' ? 0.96 : 1;
  buf.addGeo(cloudLobeGeometry(1.1), 0, 0.08, 0.02, 0, 0.2, 0, 0.92 * wide, 0.20, 0.74 * wide);
  buf.addGeo(cloudLobeGeometry(2.4), 0.22, 0.12, -0.10, 0, 0.8, 0, 0.58 * wide, 0.16, 0.46 * wide);
  buf.addGeo(cloudLobeGeometry(3.6), -0.24, 0.11, -0.06, 0, -0.6, 0, 0.54 * wide, 0.15, 0.44 * wide);
  const rings = style === 'spiral' ? 2 : 3;
  for (let ring = 0; ring < rings; ring++) {
    const n = 8 + ring * 2;
    const rad = (0.38 + ring * 0.24) * wide;
    const y = 0.06 - ring * 0.010;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + ring * 0.38;
      const wob = 0.05 * Math.sin(i * 1.7 + ring);
      const sx = (0.30 - ring * 0.028) * wide;
      buf.addGeo(
        cloudLobeGeometry(4 + ring * 3 + i * 0.37),
        Math.cos(a) * (rad + wob), y + Math.sin(i * 0.9) * 0.015, Math.sin(a) * (rad * 0.78),
        0, a, 0.08, sx * 1.08, 0.12 + ring * 0.008, sx * 0.86,
      );
    }
  }
  shade.addGeo(cloudLobeGeometry(9.2), 0, -0.04, 0, 0, 0.4, 0, 1.02 * wide, 0.10, 0.82 * wide);
  if (tail) {
    for (let i = 0; i < 16; i++) {
      const k = i / 15;
      const ang = i * 0.55;
      const wobble = Math.sin(ang) * (0.06 + k * 0.22);
      const s = 0.30 - k * 0.14;
      buf.addGeo(cloudLobeGeometry(20 + i), wobble, 0.02 + Math.sin(i * 0.5) * 0.02, -0.42 - i * 0.30, 0, i * 0.18, 0, s * 1.55, s * 0.16, s * 1.22);
    }
  }
  add(g, buf.build(), mat);
  add(g, shade.build(), under);
  const rimRing = glow({ col: rim, k: 0.22, soft: 1.8, blend: 'alpha' });
  add(g, new THREE.TorusGeometry(0.78 * wide, 0.028, 8, 36), rimRing, 0, 0.05, 0, Math.PI / 2, 0, 0);
  return g;
}

function featherMat(alb, emi) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { ...U, uAlb: f(new THREE.Color(alb)), uEmi: f(new THREE.Color(emi)), uWind: f(1), uHit: f(0) },
    vertexShader: COMMON + /* glsl */ `
      uniform float uWind; out vec3 vP; out vec3 vN; out vec2 vUv;
      void main(){
        vUv = uv; vec3 p = position;
        float t = sat(uv.y);
        p.x += sin(uTime * 2.4 + t * 5.5 + position.y) * t * 0.08 * uWind;
        p.z -= sin(uTime * 1.8 + t * 4.2) * t * t * 0.16 * uWind;
        p.y += cos(uTime * 2.1 + t * 3.4) * t * 0.04 * uWind;
        vP = (modelMatrix * vec4(p,1.)).xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; in vec2 vUv; out vec4 fragColor;
      uniform vec3 uAlb, uEmi; uniform float uHit;
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(uCam - vP);
        float nd = sat(dot(N, V));
        float nl = sat(dot(N, uKeyDir) * 0.5 + 0.5);
        float barb = 0.62 + 0.38 * sin(vUv.y * 52.0 + vUv.x * 10.0);
        float shaft = smoothstep(0.42, 0.50, abs(vUv.x - 0.5));
        vec3 alb = mix(uAlb * 1.15, uAlb * barb, shaft);
        vec3 c = alb * (uAmbSky * 0.62 + uKeyCol * 0.82 * nl + vec3(0.08, 0.03, 0.02));
        float fres = pow(1.0 - nd, 2.2);
        c = mix(c, vec3(0.071, 0.043, 0.094), smoothstep(0.40, 0.92, fres) * 0.48);
        c += vec3(1.0, 0.78, 0.28) * fres * 0.48;
        c += uEmi + vec3(1.0) * uHit;
        fragColor = vec4(c, 1.0);
      }`,
  });
}

function featherChain(g, side, mats) {
  const fe = new THREE.Group();
  fe.name = side < 0 ? 'FeatherRootL' : 'FeatherRootR';
  fe.position.set(side * 0.12, 2.02, -0.06);
  fe.rotation.z = side * 0.50;
  fe.rotation.x = -1.08;
  fe.rotation.y = side * 0.22;
  const vane = new THREE.Mesh(featherChainGeometry(side, 6, 0.367), mats.plume);
  vane.scale.set(1.95, 1.18, 1.22);
  fe.add(vane);
  const tip = new THREE.Mesh(plumeGeometry(0.42, 0.055), mats.tip);
  tip.position.set(side * 0.10, 2.18, -0.28);
  tip.rotation.set(-0.18, side * 0.12, side * 0.22);
  fe.add(tip);
  fe.userData.baseX = fe.rotation.x;
  fe.userData.baseZ = fe.rotation.z;
  fe.userData.plume = mats.plume;
  markKeep(fe);
  g.add(fe);
  return fe;
}

function hand(buf, x, y, z, s = 1) {
  buf.sphere(0.038 * s, x, y, z, 14, 10, 1.22, 0.68, 0.96);
  buf.capsule(0.010 * s, 0.050 * s, x - 0.022 * s, y - 0.016 * s, z + 0.024 * s, 0.62, 0, 0.28);
  buf.capsule(0.009 * s, 0.048 * s, x - 0.006 * s, y - 0.028 * s, z + 0.030 * s, 0.70, 0, 0.06);
  buf.capsule(0.009 * s, 0.046 * s, x + 0.010 * s, y - 0.026 * s, z + 0.028 * s, 0.66, 0, -0.08);
  buf.capsule(0.008 * s, 0.038 * s, x + 0.024 * s, y - 0.016 * s, z + 0.018 * s, 0.52, 0, -0.30);
  buf.capsule(0.009 * s, 0.028 * s, x - 0.028 * s, y + 0.004 * s, z + 0.010 * s, 0.20, 0.4, 0.85);
}

function curvedTooth(len = 0.34) {
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -len * 0.22, 0.04),
    new THREE.Vector3(0, -len * 0.58, 0.16),
    new THREE.Vector3(0, -len, 0.22),
  ];
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.042, 8, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let best = 0, bd = 1e9;
    for (let k = 0; k <= 12; k++) {
      curve.getPoint(k / 12, c);
      const d = v.distanceToSquared(c);
      if (d < bd) { bd = d; best = k / 12; }
    }
    curve.getPoint(best, c);
    const k = 1 - best * 0.62;
    v.sub(c).multiplyScalar(Math.max(0.28, k)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function phoenixWing(side) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(side * 0.04, 0.05, side * 0.16, 0.08, side * 0.26, 0.02);
  s.bezierCurveTo(side * 0.20, 0.12, side * 0.12, 0.20, side * 0.03, 0.16);
  s.bezierCurveTo(side * 0.08, 0.10, side * 0.03, 0.05, 0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
}

function plates(buf, y, r, n, h, w) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    buf.box(w, h, 0.018, Math.cos(a) * r, y, Math.sin(a) * r * 0.88, 0.16, -a, 0);
  }
}

function buildWukong() {
  const g = new THREE.Group();
  const id = 'wukong';
  const gold = hm(id, { alb: '#D4A03A', metal: 0.90, rough: 0.26, bump: 0.08, rim: 1.18, paint: 5, emi: '#3a2006', emiK: 0.015 });
  const goldHi = hm(id, { alb: '#E8C46A', metal: 0.92, rough: 0.20, bump: 0.05, rim: 1.08, paint: 5, emi: '#4a2806', emiK: 0.02 });
  const staffM = hm(id, { alb: '#D8A848', metal: 0.94, rough: 0.18, bump: 0.04, rim: 1.02, paint: 5, emi: '#4a2806', emiK: 0.02 });
  const purple = hm(id, { alb: '#6B3A8C', metal: 0.42, rough: 0.30, bump: 0.06, rim: 0.82, emi: '#3a1848', emiK: 0.12 });
  const black = hm(id, { alb: '#161418', metal: 0.10, rough: 0.62, bump: 0.14, rim: 0.78, paint: 2 });
  const fur = hm(id, { alb: '#8C5428', metal: 0.02, rough: 0.62, bump: 0.22, rim: 0.92, sheen: 0.38, wrap: 0.32 });
  const muzzle = hm(id, { alb: '#F0C8A4', metal: 0.02, rough: 0.36, bump: 0.03, rim: 0.68, wrap: 0.38 });
  const eye = hm(id, { alb: '#FFE066', metal: 0.04, rough: 0.10, emi: '#FFE066', emiK: 1.85, rim: 0.10, bump: 0 });
  const white = hm(id, { alb: '#F3E6D4', rough: 0.28, bump: 0, rim: 0.22 });
  const plume = featherMat('#C4283A', '#6a1420');
  const tip = featherMat('#F0C45A', '#a86a18');
  const tiger = hm(id, { alb: '#C46A1C', metal: 0.04, rough: 0.55, bump: 0.18, rim: 0.58, paint: 2, sheen: 0.32 });
  const capeM = clothMat('#B82318', '#2a0604');
  const trim = hm(id, { alb: '#E8BC58', metal: 0.82, rough: 0.24, rim: 0.80, paint: 5 });
  const darkFur = hm(id, { alb: '#5A3C20', metal: 0.02, rough: 0.74, bump: 0.22, rim: 0.55, sheen: 0.34 });
  const lid = hm(id, { alb: '#3A2818', rough: 0.55, bump: 0, rim: 0.2 });
  const nostril = hm(id, { alb: '#6B3E32', rough: 0.5, bump: 0 });

  const body = new MeshBuf();
  body.addGeo(humanoidTorso(0.148, 0.108, 0.122, 0.82, 0.70), 0, 0.70, 0);
  body.sphere(0.108, 0, 1.40, 0.02, 24, 16, 1.28, 0.52, 0.72);
  body.addGeo(limbGeometry(0.052, 0.040, 0.40), -0.28, 1.48, 0.02, 2.55, 0.18, 0.72);
  body.addGeo(limbGeometry(0.052, 0.040, 0.40), 0.28, 1.48, 0.02, 2.35, -0.12, -0.55);
  body.sphere(0.048, -0.40, 1.10, 0.16, 12, 8);
  body.sphere(0.048, 0.38, 1.14, 0.18, 12, 8);
  body.addGeo(limbGeometry(0.040, 0.032, 0.34), -0.40, 1.08, 0.16, 1.28, 0.22, 0.28);
  body.addGeo(limbGeometry(0.040, 0.032, 0.34), 0.38, 1.12, 0.18, 1.18, -0.14, -0.16);
  const hands = new MeshBuf();
  hand(hands, -0.34, 0.86, 0.30, 1.32);
  hand(hands, 0.36, 0.92, 0.32, 1.32);
  add(g, hands.build(), fur);
  body.addGeo(limbGeometry(0.050, 0.040, 0.36), -0.072, 0.40, 0.02, Math.PI, 0, 0.04);
  body.addGeo(limbGeometry(0.042, 0.034, 0.32), -0.074, 0.14, 0.03, Math.PI, 0, 0.02);
  body.addGeo(limbGeometry(0.050, 0.040, 0.36), 0.072, 0.40, 0.02, Math.PI, 0, -0.04);
  body.addGeo(limbGeometry(0.042, 0.034, 0.32), 0.074, 0.14, 0.03, Math.PI, 0, -0.02);
  add(g, body.build(), black);

  const armor = new MeshBuf();
  armor.addGeo(humanoidTorso(0.208, 0.142, 0.168, 0.68, 0.72), 0, 0.90, 0);
  armor.addGeo(plateGeometry(0.22, 0.32, 0.042, 0.095), 0, 1.26, 0.198);
  armor.addGeo(plateGeometry(0.088, 0.28, 0.032, 0.062), -0.118, 1.22, 0.176, 0, 0.48, 0);
  armor.addGeo(plateGeometry(0.088, 0.28, 0.032, 0.062), 0.118, 1.22, 0.176, 0, -0.48, 0);
  armor.sphere(0.162, -0.292, 1.50, 0.03, 18, 12, 1.58, 0.70, 1.12);
  armor.sphere(0.162, 0.292, 1.50, 0.03, 18, 12, 1.58, 0.70, 1.12);
  armor.sphere(0.078, -0.38, 1.40, 0.12, 14, 10, 1.32, 0.62, 0.92);
  armor.sphere(0.078, 0.38, 1.40, 0.12, 14, 10, 1.32, 0.62, 0.92);
  armor.addGeo(plateGeometry(0.16, 0.22, 0.036, 0.05), -0.30, 1.36, 0.08, 0.2, 0.7, 0.15);
  armor.addGeo(plateGeometry(0.16, 0.22, 0.036, 0.05), 0.30, 1.36, 0.08, 0.2, -0.7, -0.15);
  armor.torus(0.188, 0.020, 0, 0.96, 0.02, Math.PI / 2, 0, 0);
  armor.box(0.16, 0.054, 0.032, 0, 1.24, 0.248);
  armor.sphere(0.050, 0, 1.26, 0.266, 12, 8, 1.68, 0.72, 0.52);
  plates(armor, 0.74, 0.178, 10, 0.28, 0.064);
  armor.addGeo(bootGeometry(0.26, 0.054), -0.076, 0.18, 0.05);
  armor.addGeo(bootGeometry(0.26, 0.054), 0.076, 0.18, 0.05);
  armor.cyl(0.046, 0.050, 0.24, -0.26, 1.24, 0.12, 2.35, 0.12, 0.22, 14);
  armor.cyl(0.046, 0.050, 0.24, 0.24, 1.28, 0.14, 2.15, -0.10, -0.12, 14);
  add(g, armor.build(), gold);

  const skirt = new MeshBuf();
  skirt.lathe([[0.150, 0], [0.248, 0.04], [0.278, 0.16], [0.210, 0.32]], 0, 0.62, 0, 0, 0, 0, 28);
  for (let i = 0; i < 9; i++) {
    const a = -1.2 + i / 8 * 2.4;
    skirt.box(0.074, 0.18 + (i % 2) * 0.06, 0.022, Math.sin(a) * 0.25, 0.50, Math.cos(a) * 0.23, 0.22, a, 0);
  }
  add(g, skirt.build(), tiger);
  const stripe = new MeshBuf();
  for (let i = 0; i < 9; i++) {
    const x = -0.18 + i * 0.045;
    stripe.addGeo(plateGeometry(0.016, 0.26 + (i % 2) * 0.05, 0.010, 0.02), x, 0.70, 0.262, 0.08, 0, (i % 2 ? 0.18 : -0.12));
  }
  add(g, stripe.build(), black);

  add(g, skull(0.158, { jawNarrow: 0.30, jawFlat: 0.14, browPush: 0.62, cheek: 0.24, backFlatten: 0.74, nosePush: 1.12, chin: 0.74 }), fur, 0, 1.70, 0.03);
  const mane = new MeshBuf();
  for (let i = 0; i < 40; i++) {
    const a = -1.90 + i / 39 * 3.80;
    if (Math.abs(a) < 0.70) continue;
    mane.cone(0.022, 0.13, Math.sin(a) * 0.152, 1.74, Math.cos(a) * 0.082 - 0.03, -0.50, 0, a * 0.28, 6);
  }
  for (let i = 0; i < 20; i++) {
    const a = -1.12 + i / 19 * 2.24;
    mane.cone(0.017, 0.082, Math.sin(a) * 0.112, 1.79, 0.10, 0.18, 0, a * 0.18, 5);
  }
  mane.sphere(0.108, 0, 1.73, -0.10, 16, 12, 1.28, 0.72, 0.82);
  add(g, mane.build(), fur);
  add(g, new THREE.SphereGeometry(0.128, 28, 20), muzzle, 0, 1.522, 0.318, 0, 0, 0, 1.52, 0.80, 1.72);
  add(g, new THREE.SphereGeometry(0.058, 16, 12), muzzle, 0, 1.512, 0.392, 0, 0, 0, 1.40, 0.70, 1.08);
  add(g, new THREE.SphereGeometry(0.022, 8, 6), nostril, -0.038, 1.516, 0.458);
  add(g, new THREE.SphereGeometry(0.022, 8, 6), nostril, 0.038, 1.516, 0.458);
  add(g, new THREE.CapsuleGeometry(0.010, 0.062, 3, 8), lid, 0, 1.486, 0.372, 0, 0, Math.PI / 2);
  add(g, new THREE.SphereGeometry(0.092, 16, 12), fur, -0.198, 1.678, 0.01, 0, 0, 0.22, 0.48, 1.72, 0.88);
  add(g, new THREE.SphereGeometry(0.092, 16, 12), fur, 0.198, 1.678, 0.01, 0, 0, -0.22, 0.48, 1.72, 0.88);
  add(g, new THREE.SphereGeometry(0.044, 12, 8), hm(id, { alb: '#C9897A', rough: 0.52, bump: 0 }), -0.200, 1.672, 0.042, 0, 0, 0, 0.36, 1.18, 0.46);
  add(g, new THREE.SphereGeometry(0.044, 12, 8), hm(id, { alb: '#C9897A', rough: 0.52, bump: 0 }), 0.200, 1.672, 0.042, 0, 0, 0, 0.36, 1.18, 0.46);
  add(g, new THREE.SphereGeometry(0.050, 18, 14), white, -0.060, 1.690, 0.278, 0, 0, 0, 1.62, 0.78, 0.52);
  add(g, new THREE.SphereGeometry(0.050, 18, 14), white, 0.060, 1.690, 0.278, 0, 0, 0, 1.62, 0.78, 0.52);
  add(g, new THREE.SphereGeometry(0.034, 18, 14), eye, -0.058, 1.688, 0.312, 0, 0, 0, 1.28, 0.92, 0.82);
  add(g, new THREE.SphereGeometry(0.034, 18, 14), eye, 0.058, 1.688, 0.312, 0, 0, 0, 1.28, 0.92, 0.82);
  add(g, new THREE.SphereGeometry(0.014, 12, 8), hm(id, { alb: '#1A1008', rough: 0.28, bump: 0 }), -0.060, 1.686, 0.346);
  add(g, new THREE.SphereGeometry(0.014, 12, 8), hm(id, { alb: '#1A1008', rough: 0.28, bump: 0 }), 0.060, 1.686, 0.346);
  add(g, new THREE.SphereGeometry(0.032, 14, 10), lid, -0.056, 1.706, 0.228, 0.42, 0, 0, 1.42, 0.22, 0.40);
  add(g, new THREE.SphereGeometry(0.032, 14, 10), lid, 0.056, 1.706, 0.228, 0.42, 0, 0, 1.42, 0.22, 0.40);
  add(g, new THREE.SphereGeometry(0.028, 12, 8), hm(id, { alb: '#2A1C12', rough: 0.5, bump: 0 }), -0.056, 1.676, 0.198, 0, 0, 0, 1.35, 0.72, 0.28);
  add(g, new THREE.SphereGeometry(0.028, 12, 8), hm(id, { alb: '#2A1C12', rough: 0.5, bump: 0 }), 0.056, 1.676, 0.198, 0, 0, 0, 1.35, 0.72, 0.28);
  const brow = new MeshBuf();
  brow.capsule(0.018, 0.090, -0.058, 1.724, 0.196, 0, 0, 1.10);
  brow.capsule(0.018, 0.090, 0.058, 1.724, 0.196, 0, 0, -1.10);
  add(g, brow.build(), darkFur);

  const crown = new THREE.Group();
  crown.name = 'CrownMount';
  const crownPts = [[0.162, 0], [0.194, 0.032], [0.172, 0.090], [0.148, 0.154], [0.178, 0.206], [0.114, 0.256]];
  add(crown, new THREE.LatheGeometry(crownPts.map(p => new THREE.Vector2(p[0], p[1])), 28), gold, 0, 1.742, 0.01);
  add(crown, new THREE.BoxGeometry(0.098, 0.066, 0.028), goldHi, 0, 1.844, 0.192);
  add(crown, new THREE.TorusGeometry(0.164, 0.020, 8, 28), purple, 0, 1.824, 0.01, Math.PI / 2, 0, 0);
  add(crown, new THREE.TorusGeometry(0.170, 0.010, 8, 28), goldHi, 0, 1.742, 0.01, Math.PI / 2, 0, 0);
  add(crown, phoenixWing(-1), goldHi, -0.02, 1.98, 0.02, -0.08, 0.55, 0.22, 2.15, 2.25, 1.35);
  add(crown, phoenixWing(1), goldHi, 0.02, 1.98, 0.02, -0.08, -0.55, -0.22, 2.15, 2.25, 1.35);
  add(crown, new THREE.ConeGeometry(0.028, 0.18, 8), goldHi, 0, 2.08, 0.02);
  add(crown, new THREE.SphereGeometry(0.034, 12, 8), hm(id, { alb: '#C4283A', rough: 0.32, emi: '#8a1820', emiK: 0.35 }), 0, 1.868, 0.205);
  add(crown, new THREE.TorusGeometry(0.152, 0.009, 8, 28), goldHi, 0, 1.756, 0.02, Math.PI / 2, 0, 0);
  add(crown, new THREE.SphereGeometry(0.036, 12, 8), goldHi, 0, 1.894, 0.146, 0, 0, 0, 1.52, 0.72, 0.60);
  const studs = new MeshBuf();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    studs.box(0.024, 0.026, 0.013, Math.cos(a) * 0.162, 1.766, Math.sin(a) * 0.162, 0, -a, 0);
  }
  add(crown, studs.build(), goldHi);
  g.add(crown);

  const feathers = [
    featherChain(g, -1, { gold, plume, tip }),
    featherChain(g, 1, { gold, plume, tip }),
  ];

  const cape = new THREE.Mesh(capeGeometry(1.32, 1.48, 18, 24), capeM);
  cape.position.set(0, 1.52, -0.24);
  cape.rotation.x = 0.42;
  cape.name = 'CapeRoot';
  markKeep(cape);
  g.add(cape);
  const hem = new MeshBuf();
  hem.box(1.10, 0.030, 0.022, 0, 0.08, -0.32);
  hem.torus(0.168, 0.020, 0, 1.50, 0.02, Math.PI / 2, 0, 0);
  hem.sphere(0.036, -0.17, 1.48, 0.04, 10, 8);
  hem.sphere(0.036, 0.17, 1.48, 0.04, 10, 8);
  add(g, hem.build(), trim);
  const belt = new MeshBuf();
  belt.torus(0.196, 0.028, 0, 0.98, 0.02, Math.PI / 2, 0, 0);
  belt.box(0.10, 0.08, 0.04, 0, 0.98, 0.20);
  add(g, belt.build(), hm(id, { alb: '#3A2214', metal: 0.18, rough: 0.48, rim: 0.4, paint: 2 }));

  const staff = new THREE.Group();
  staff.name = 'WeaponMount';
  add(staff, new THREE.CylinderGeometry(0.042, 0.042, 1.58, 24), staffM);
  add(staff, new THREE.CylinderGeometry(0.054, 0.054, 0.26, 24), goldHi, 0, 0.82, 0);
  add(staff, new THREE.CylinderGeometry(0.054, 0.054, 0.26, 24), goldHi, 0, -0.82, 0);
  add(staff, new THREE.TorusGeometry(0.040, 0.008, 8, 22), goldHi, 0, 0.80, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.040, 0.008, 8, 22), goldHi, 0, -0.80, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.034, 0.006, 8, 18), goldHi, 0, 0.40, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.034, 0.006, 8, 18), goldHi, 0, -0.40, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.033, 0.005, 8, 18), goldHi, 0, 0.18, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.033, 0.005, 8, 18), goldHi, 0, -0.18, 0, Math.PI / 2, 0, 0);
  add(staff, new THREE.TorusGeometry(0.044, 0.006, 6, 16), glow({ col: '#FFE066', k: 1.05, soft: 1.1 }), 0, 0.52, 0, Math.PI / 2, 0, 0);
  staff.position.set(0.30, 1.08, 0.22);
  staff.rotation.set(0.22, 0.18, 1.05);
  staff.userData.base = staff.rotation.clone();
  markKeep(staff);
  g.add(staff);

  const pad = cloudPad('#f6e2b4', '#ffd27a', true, 'cluster');
  pad.position.y = 0.10;
  pad.name = 'JindouCloud';
  markKeep(pad);
  g.add(pad);
  g.userData = { cape, capeM, feathers, staff, pad, mats: [gold, goldHi, staffM, purple, black, fur, muzzle, eye, tiger], kind: 'wukong' };
  return g;
}

function buildBajie() {
  const g = new THREE.Group();
  const id = 'bajie';
  const iron = hm(id, { alb: '#1E2228', metal: 0.78, rough: 0.32, bump: 0.14, rim: 1.05, paint: 5 });
  const robe = hm(id, { alb: '#8E2224', metal: 0.05, rough: 0.56, bump: 0.12, rim: 0.72, sheen: 0.42, paint: 2 });
  const gold = hm(id, { alb: '#D4A84A', metal: 0.94, rough: 0.18, bump: 0.05, rim: 0.82, paint: 5 });
  const skin = hm(id, { alb: '#C4846C', metal: 0.02, rough: 0.46, bump: 0.08, rim: 0.62, wrap: 0.34 });
  const snout = hm(id, { alb: '#F0A898', metal: 0.02, rough: 0.32, bump: 0.03, rim: 0.58 });
  const earOut = hm(id, { alb: '#4A2C28', metal: 0.04, rough: 0.56, bump: 0.12, rim: 0.70 });
  const earIn = hm(id, { alb: '#C4786C', metal: 0.02, rough: 0.46, bump: 0.05, rim: 0.46 });
  const mane = hm(id, { alb: '#1C1614', metal: 0.04, rough: 0.70, bump: 0.16, rim: 0.46 });
  const tusk = hm(id, { alb: '#F2E8D4', metal: 0.08, rough: 0.28, bump: 0.02, rim: 0.46 });
  const wood = hm(id, { alb: '#3A2A22', metal: 0.16, rough: 0.50, bump: 0.10, rim: 0.46 });
  const rune = hm(id, { alb: '#A855F7', metal: 0.2, rough: 0.28, emi: '#A855F7', emiK: 1.05, bump: 0 });
  const eye = hm(id, { alb: '#F0C14A', metal: 0.05, rough: 0.20, emi: '#A855F7', emiK: 0.22, bump: 0 });
  const hat = hm(id, { alb: '#161214', metal: 0.30, rough: 0.40, bump: 0.08, rim: 0.58 });
  const white = hm(id, { alb: '#F4E6C8', rough: 0.28, bump: 0 });

  const body = new MeshBuf();
  body.addGeo(humanoidTorso(0.36, 0.32, 0.34, 0.96, 0.82), 0, 0.50, 0.02);
  body.sphere(0.26, 0, 0.92, 0.18, 22, 16, 1.22, 0.70, 1.02);
  body.addGeo(limbGeometry(0.12, 0.095, 0.36), -0.46, 1.40, 0.04, 2.22, 0.10, 0.42);
  body.addGeo(limbGeometry(0.12, 0.095, 0.36), 0.46, 1.40, 0.04, 2.16, -0.08, -0.38);
  body.sphere(0.11, -0.50, 1.10, 0.16, 14, 10);
  body.sphere(0.11, 0.48, 1.12, 0.16, 14, 10);
  body.addGeo(limbGeometry(0.10, 0.080, 0.30), -0.48, 1.08, 0.18, 1.28, 0.14, 0.16);
  body.addGeo(limbGeometry(0.10, 0.080, 0.30), 0.46, 1.10, 0.18, 1.22, -0.10, -0.12);
  const handsB = new MeshBuf();
  hand(handsB, -0.40, 0.86, 0.32, 1.42);
  hand(handsB, 0.38, 0.88, 0.32, 1.42);
  add(g, handsB.build(), skin);
  body.addGeo(limbGeometry(0.14, 0.11, 0.34), -0.20, 0.30, 0.03, Math.PI, 0, 0.05);
  body.addGeo(limbGeometry(0.14, 0.11, 0.34), 0.20, 0.30, 0.03, Math.PI, 0, -0.05);
  body.addGeo(bootGeometry(0.22, 0.12), -0.20, 0.08, 0.10);
  body.addGeo(bootGeometry(0.22, 0.12), 0.20, 0.08, 0.10);
  add(g, body.build(), robe);

  const armor = new MeshBuf();
  armor.addGeo(humanoidTorso(0.40, 0.34, 0.34, 0.52, 0.78), 0, 0.98, 0.04);
  armor.addGeo(plateGeometry(0.38, 0.30, 0.044, 0.08), 0, 1.28, 0.40);
  armor.addGeo(plateGeometry(0.26, 0.22, 0.042, 0.07), -0.46, 1.42, 0.04, 0.18, 0.42, 0.28);
  armor.addGeo(plateGeometry(0.26, 0.22, 0.042, 0.07), 0.46, 1.42, 0.04, 0.18, -0.42, -0.28);
  armor.sphere(0.15, -0.50, 1.46, 0.02, 16, 12, 1.32, 0.58, 1.02);
  armor.sphere(0.15, 0.50, 1.46, 0.02, 16, 12, 1.32, 0.58, 1.02);
  armor.torus(0.42, 0.042, 0, 0.78, 0.04, Math.PI / 2, 0, 0);
  plates(armor, 0.68, 0.38, 10, 0.24, 0.12);
  add(g, armor.build(), iron);
  add(g, new THREE.SphereGeometry(0.096, 16, 12), gold, 0, 0.80, 0.48);
  add(g, new THREE.TorusGeometry(0.112, 0.018, 8, 20), gold, 0, 0.80, 0.48);
  add(g, new THREE.SphereGeometry(0.038, 10, 8), gold, -0.24, 0.80, 0.44);
  add(g, new THREE.SphereGeometry(0.038, 10, 8), gold, 0.24, 0.80, 0.44);

  add(g, skull(0.236, { jawNarrow: 0.16, jawFlat: 0.08, browPush: 0.34, cheek: 0.30, backFlatten: 0.84, nosePush: 0.18, chin: 0.32 }), skin, 0, 1.80, 0.02);
  add(g, new THREE.CylinderGeometry(0.092, 0.124, 0.26, 24), snout, 0, 1.648, 0.42, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.128, 24, 16), snout, 0, 1.648, 0.56, 0, 0, 0, 1.28, 0.96, 0.46);
  add(g, new THREE.SphereGeometry(0.026, 10, 8), mane, -0.044, 1.656, 0.628);
  add(g, new THREE.SphereGeometry(0.026, 10, 8), mane, 0.044, 1.656, 0.628);
  add(g, new THREE.SphereGeometry(0.20, 18, 14), earOut, -0.34, 1.74, 0.00, 0.18, -0.25, 0.62, 0.48, 1.55, 0.78);
  add(g, new THREE.SphereGeometry(0.20, 18, 14), earOut, 0.34, 1.74, 0.00, 0.18, 0.25, -0.62, 0.48, 1.55, 0.78);
  add(g, new THREE.SphereGeometry(0.14, 16, 12), earIn, -0.34, 1.72, 0.06, 0.14, -0.18, 0.48, 0.38, 1.28, 0.46);
  add(g, new THREE.SphereGeometry(0.14, 16, 12), earIn, 0.34, 1.72, 0.06, 0.14, 0.18, -0.48, 0.38, 1.28, 0.46);
  add(g, pigEarGeometry(-1), earOut, -0.34, 1.92, -0.02, 0.22, -0.55, 0.35, 1.15, 1.25, 1.05);
  add(g, pigEarGeometry(1), earOut, 0.34, 1.92, -0.02, 0.22, 0.55, -0.35, 1.15, 1.25, 1.05);
  add(g, new THREE.ConeGeometry(0.022, 0.078, 8), tusk, -0.118, 1.575, 0.40, 0.35, 0, 0.42);
  add(g, new THREE.ConeGeometry(0.022, 0.078, 8), tusk, 0.118, 1.575, 0.40, 0.35, 0, -0.42);
  add(g, new THREE.SphereGeometry(0.052, 16, 12), white, -0.092, 1.805, 0.255, 0, 0, 0, 1.22, 0.86, 0.50);
  add(g, new THREE.SphereGeometry(0.052, 16, 12), white, 0.092, 1.805, 0.255, 0, 0, 0, 1.22, 0.86, 0.50);
  add(g, new THREE.SphereGeometry(0.032, 14, 10), eye, -0.092, 1.802, 0.292);
  add(g, new THREE.SphereGeometry(0.032, 14, 10), eye, 0.092, 1.802, 0.292);
  add(g, new THREE.SphereGeometry(0.012, 10, 8), mane, -0.086, 1.788, 0.318);
  add(g, new THREE.SphereGeometry(0.012, 10, 8), mane, 0.086, 1.788, 0.318);
  add(g, new THREE.SphereGeometry(0.011, 8, 6), mane, -0.086, 1.728, 0.286);
  add(g, new THREE.SphereGeometry(0.011, 8, 6), mane, 0.086, 1.728, 0.286);
  const brows = new MeshBuf();
  brows.capsule(0.016, 0.078, -0.090, 1.868, 0.230, 0, 0, 0.62);
  brows.capsule(0.016, 0.078, 0.090, 1.868, 0.230, 0, 0, -0.62);
  add(g, brows.build(), mane);
  const maneBuf = new MeshBuf();
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    maneBuf.cone(0.024, 0.15, (i % 2 ? 0.024 : -0.024), 1.96 - t * 0.30, -0.04 - t * 0.20, -0.58, 0, 0, 5);
  }
  add(g, maneBuf.build(), mane);

  const crown = new MeshBuf();
  crown.lathe([[0.132, 0], [0.186, 0.028], [0.164, 0.12], [0.118, 0.20], [0.052, 0.26]], 0, 1.96, 0.01, 0, 0, 0, 24);
  crown.torus(0.178, 0.016, 0, 1.990, 0.01, Math.PI / 2, 0, 0);
  add(g, crown.build(), hat);
  add(g, new THREE.TorusGeometry(0.184, 0.020, 8, 26), gold, 0, 1.992, 0.01, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.034, 12, 8), gold, 0, 2.22, 0.02);
  add(g, new THREE.TorusGeometry(0.056, 0.012, 8, 16), gold, 0, 2.16, 0.04, Math.PI / 2, 0, 0);

  const rake = new THREE.Group();
  rake.name = 'WeaponMount';
  add(rake, new THREE.CylinderGeometry(0.036, 0.036, 1.78, 16), wood);
  add(rake, new THREE.CylinderGeometry(0.052, 0.052, 0.16, 16), gold, 0, 0.90, 0);
  add(rake, new THREE.CylinderGeometry(0.056, 0.044, 0.18, 16), gold, 0, -0.96, 0);
  add(rake, new THREE.BoxGeometry(0.98, 0.14, 0.12), gold, 0, 1.04, 0);
  add(rake, plateGeometry(0.42, 0.24, 0.060, 0.042), iron, 0, 1.04, 0.078);
  add(rake, new THREE.SphereGeometry(0.074, 12, 8), gold, 0, 1.04, 0.122, 0, 0, 0, 1.72, 0.92, 0.58);
  for (let i = -4; i <= 4; i++) {
    const tooth = new THREE.Mesh(curvedTooth(0.46), gold);
    tooth.position.set(i * 0.102, 0.98, 0.05);
    tooth.scale.set(1.05, 1.18, 1.05);
    rake.add(tooth);
  }
  rake.position.set(0.46, 1.12, 0.32);
  rake.rotation.set(0.42, 0.12, -0.28);
  rake.userData.baseX = 0.18;
  markKeep(rake);
  g.add(rake);

  const lanterns = [];
  const cloudM = glow({ col: '#7c3aed', k: 0.32, soft: 1.25 });
  for (const s of [-1, 1]) {
    const lamp = new THREE.Group();
    const puff = new MeshBuf();
    puff.sphere(0.11, 0, 0, 0, 12, 8, 1.25, 0.68, 1.05);
    puff.sphere(0.075, 0.08, 0.03, 0.02, 10, 7);
    puff.sphere(0.065, -0.07, 0.02, -0.02, 10, 7);
    add(lamp, puff.build(), cloudM);
    lamp.position.set(s * 0.66, 1.18, 0.06);
    markKeep(lamp);
    g.add(lamp); lanterns.push(lamp);
  }

  const pad = cloudPad('#5a3288', '#c084fc', false, 'wide');
  pad.position.y = 0.08;
  markKeep(pad);
  g.add(pad);
  const cape = new THREE.Mesh(capeGeometry(1.08, 0.96, 12, 16), clothMat('#9E2A2B', '#3a080c'));
  cape.position.set(0, 1.36, -0.32);
  markKeep(cape);
  g.add(cape);
  g.scale.set(1.06, 1.02, 1.04);
  g.userData = { cape, rake, pad, lanterns, mats: [iron, robe, gold, skin, snout, rune, mane], kind: 'bajie' };
  return g;
}

function buildWujing() {
  const g = new THREE.Group();
  const id = 'wujing';
  const robe = hm(id, { alb: '#6B3FA0', metal: 0.06, rough: 0.50, bump: 0.10, rim: 0.88, sheen: 0.58, paint: 2, wrap: 0.32 });
  const inner = hm(id, { alb: '#1E3A4C', metal: 0.04, rough: 0.70, bump: 0.08, rim: 0.52, paint: 2 });
  const gold = hm(id, { alb: '#D0AE66', metal: 0.88, rough: 0.22, bump: 0.06, rim: 0.74, paint: 5 });
  const skin = hm(id, { alb: '#C4A080', metal: 0.02, rough: 0.46, bump: 0.05, rim: 0.58, wrap: 0.36 });
  const hair = hm(id, { alb: '#1A1412', metal: 0.04, rough: 0.60, bump: 0.12, rim: 0.46 });
  const bone = hm(id, { alb: '#E6DCC8', metal: 0.04, rough: 0.52, bump: 0.16, rim: 0.72, emi: '#1a1610', emiK: 0.01 });
  const socket = hm(id, { alb: '#050608', metal: 0.02, rough: 0.70, bump: 0, emi: '#000000', emiK: 0 });
  const jade = hm(id, { alb: '#2DD4BF', metal: 0.15, rough: 0.24, emi: '#2DD4BF', emiK: 1.15, bump: 0 });
  const wood = hm(id, { alb: '#2A2420', metal: 0.22, rough: 0.46, bump: 0.08, rim: 0.46 });
  const tassel = hm(id, { alb: '#9E2A2B', metal: 0.04, rough: 0.50, rim: 0.50, sheen: 0.34, side: THREE.DoubleSide });
  const white = hm(id, { alb: '#F0E2D0', rough: 0.28, bump: 0 });

  const body = new MeshBuf();
  body.addGeo(humanoidTorso(0.162, 0.128, 0.146, 0.76, 0.66), 0, 0.80, 0);
  body.addGeo(humanoidTorso(0.176, 0.142, 0.168, 0.72, 0.68), 0, 0.48, 0);
  body.lathe([[0.16, 0], [0.20, 0.08], [0.188, 0.32], [0.168, 0.58], [0.15, 0.82]], 0, 0.30, 0, 0, 0, 0, 28);
  body.addGeo(plateGeometry(0.22, 0.42, 0.018, 0.03), -0.08, 0.62, 0.16, 0.08, 0.12, 0.04);
  body.addGeo(plateGeometry(0.22, 0.42, 0.018, 0.03), 0.08, 0.62, 0.16, 0.08, -0.12, -0.04);
  body.sphere(0.12, -0.34, 1.22, 0.02, 14, 10, 1.42, 0.58, 0.90);
  body.sphere(0.12, 0.34, 1.22, 0.02, 14, 10, 1.42, 0.58, 0.90);
  body.addGeo(limbGeometry(0.064, 0.050, 0.38), -0.30, 1.44, 0.02, 2.55, 0.10, 0.28);
  body.addGeo(limbGeometry(0.064, 0.050, 0.38), 0.30, 1.44, 0.02, 2.48, -0.08, -0.22);
  body.sphere(0.054, -0.32, 1.08, 0.12, 12, 8);
  body.sphere(0.054, 0.32, 1.08, 0.12, 12, 8);
  body.addGeo(limbGeometry(0.050, 0.042, 0.30), -0.30, 1.06, 0.14, 1.62, 0.12, 0.10);
  body.addGeo(limbGeometry(0.050, 0.042, 0.30), 0.30, 1.06, 0.14, 1.58, -0.08, -0.08);
  hand(body, -0.28, 0.84, 0.22, 1.08);
  hand(body, 0.28, 0.84, 0.22, 1.08);
  add(g, body.build(), robe);
  add(g, new THREE.SphereGeometry(0.168, 18, 12), gold, -0.34, 1.46, 0.01, 0, 0, 0, 1.52, 0.58, 1.12);
  add(g, new THREE.SphereGeometry(0.168, 18, 12), gold, 0.34, 1.46, 0.01, 0, 0, 0, 1.52, 0.58, 1.12);
  add(g, plateGeometry(0.17, 0.24, 0.030, 0.032), gold, -0.24, 1.28, 0.17, 0, 0.25, 0);
  add(g, plateGeometry(0.17, 0.24, 0.030, 0.032), gold, 0.24, 1.28, 0.17, 0, -0.25, 0);
  add(g, plateGeometry(0.16, 0.34, 0.028, 0.038), inner, 0, 1.26, 0.202);
  add(g, new THREE.TorusGeometry(0.180, 0.018, 8, 22), gold, 0, 1.02, 0.02, Math.PI / 2, 0, 0);

  add(g, skull(0.140, { jawNarrow: 0.20, jawFlat: 0.09, browPush: 0.22, cheek: 0.12, backFlatten: 0.82, nosePush: 1.05, chin: 0.50 }), skin, 0, 1.72, 0.018);
  add(g, new THREE.CapsuleGeometry(0.015, 0.054, 4, 8), hm(id, { alb: '#6A4834', rough: 0.46, bump: 0 }), 0, 1.668, 0.182);
  const brows = new MeshBuf();
  brows.capsule(0.015, 0.060, -0.050, 1.756, 0.168, 0, 0, 1.10);
  brows.capsule(0.015, 0.060, 0.050, 1.756, 0.168, 0, 0, -1.10);
  add(g, brows.build(), hair);
  add(g, new THREE.SphereGeometry(0.030, 14, 10), white, -0.050, 1.724, 0.188, 0, 0, 0, 1.48, 0.70, 0.50);
  add(g, new THREE.SphereGeometry(0.030, 14, 10), white, 0.050, 1.724, 0.188, 0, 0, 0, 1.48, 0.70, 0.50);
  add(g, new THREE.SphereGeometry(0.016, 12, 8), hm(id, { alb: '#2A211C', rough: 0.26, bump: 0 }), -0.050, 1.722, 0.210);
  add(g, new THREE.SphereGeometry(0.016, 12, 8), hm(id, { alb: '#2A211C', rough: 0.26, bump: 0 }), 0.050, 1.722, 0.210);
  add(g, new THREE.SphereGeometry(0.022, 8, 6), hair, -0.048, 1.742, 0.162, 0, 0, 0, 1.62, 0.24, 0.40);
  add(g, new THREE.SphereGeometry(0.022, 8, 6), hair, 0.048, 1.742, 0.162, 0, 0, 0, 1.62, 0.24, 0.40);

  const beard = new MeshBuf();
  beard.sphere(0.062, 0, 1.575, 0.175, 16, 12, 1.08, 0.48, 0.62);
  beard.capsule(0.020, 0.88, 0, 1.05, 0.195);
  beard.capsule(0.014, 0.70, -0.030, 1.12, 0.192, 0.08, 0, 0.16);
  beard.capsule(0.014, 0.70, 0.030, 1.12, 0.192, 0.08, 0, -0.16);
  beard.capsule(0.011, 0.56, 0, 0.90, 0.200);
  beard.capsule(0.008, 0.42, -0.018, 0.82, 0.192, 0.05, 0, 0.10);
  beard.capsule(0.008, 0.42, 0.018, 0.82, 0.192, 0.05, 0, -0.10);
  add(g, beard.build(), hair);

  add(g, new THREE.TorusGeometry(0.248, 0.062, 12, 36, Math.PI * 1.78), gold, 0, 1.905, 0.02, 0.12, 0, Math.PI);
  add(g, new THREE.SphereGeometry(0.050, 14, 10), hair, 0, 1.902, -0.02);
  add(g, new THREE.CylinderGeometry(0.048, 0.058, 0.14, 14), hair, 0, 1.97, -0.03);
  add(g, new THREE.SphereGeometry(0.020, 8, 6), gold, 0, 1.828, 0.166);
  add(g, new THREE.TorusGeometry(0.160, 0.008, 6, 24), gold, 0, 1.802, 0.01, Math.PI / 2, 0, 0);

  const skullMesh = skullGeometry(0.092);
  const beads = [];
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Group();
    b.name = 'Bead_' + i;
    b.add(new THREE.Mesh(skullMesh, bone));
    const sockets = new MeshBuf();
    sockets.sphere(0.030, -0.034, 0.018, 0.086, 10, 8, 1.05, 1.28, 0.42);
    sockets.sphere(0.030, 0.034, 0.018, 0.086, 10, 8, 1.05, 1.28, 0.42);
    sockets.sphere(0.016, 0, -0.010, 0.092, 8, 6, 0.62, 1.12, 0.38);
    sockets.box(0.050, 0.012, 0.014, 0, -0.042, 0.074);
    for (let k = -2; k <= 2; k++) sockets.box(0.007, 0.018, 0.010, k * 0.012, -0.038, 0.082);
    b.add(new THREE.Mesh(sockets.build(), socket));
    markKeep(b);
    g.add(b);
    beads.push(b);
  }

  const staff = new THREE.Group();
  staff.name = 'WeaponMount';
  add(staff, new THREE.CylinderGeometry(0.032, 0.032, 1.96, 14), wood);
  for (const y of [-0.68, -0.24, 0.24, 0.68]) add(staff, new THREE.TorusGeometry(0.042, 0.010, 6, 16), gold, 0, y, 0, Math.PI / 2, 0, 0);
  add(staff, crescentGeometry(0.56, 0.058, Math.PI * 1.42), gold, 0, 1.42, 0, 0, 0, 0);
  add(staff, new THREE.CylinderGeometry(0.040, 0.040, 0.14, 12), gold, 0, 1.04, 0);
  add(staff, new THREE.CylinderGeometry(0.18, 0.13, 0.058, 18), gold, 0, -1.30, 0, 0, 0, 0, 1, 1, 0.38);
  add(staff, new THREE.BoxGeometry(0.36, 0.032, 0.10), gold, 0, -1.32, 0.02);
  add(staff, new THREE.ConeGeometry(0.044, 0.12, 8), gold, 0, -1.44, 0.02, Math.PI, 0, 0);
  add(staff, new THREE.CylinderGeometry(0.038, 0.038, 0.09, 10), gold, 0, -1.06, 0);
  for (let i = 0; i < 8; i++) {
    const strip = add(staff, new THREE.PlaneGeometry(0.018, 0.34, 1, 4), tassel, (i - 3.5) * 0.014, 0.02, 0.03);
    strip.rotation.z = (i - 3.5) * 0.07;
  }
  staff.position.set(0.42, 1.18, 0.10);
  staff.rotation.set(0.18, 0.08, 0.42);
  staff.userData.base = staff.rotation.clone();
  markKeep(staff);
  g.add(staff);
  add(g, new THREE.SphereGeometry(0.050, 10, 8), jade, 0, 1.24, 0.24);

  const pad = cloudPad('#1f8f86', '#5EEAD4', false, 'spiral');
  pad.position.y = 0.09;
  markKeep(pad);
  g.add(pad);
  const cape = new THREE.Mesh(capeGeometry(1.02, 1.26, 10, 14), clothMat('#3A2458', '#160c22'));
  cape.position.set(0, 1.42, -0.16);
  markKeep(cape);
  g.add(cape);
  g.userData = { cape, beads, staff, pad, mats: [robe, gold, skin, bone, jade, hair], kind: 'wujing' };
  return g;
}

function buildLongma() {
  const g = new THREE.Group();
  const id = 'longma';
  const scale = hm(id, { alb: '#E8F1F5', metal: 0.65, rough: 0.28, bump: 0.06, rim: 1.02, paint: 3, sheen: 0.48, emi: '#5a90a8', emiK: 0.03 });
  const inner = hm(id, { alb: '#F7FBFC', metal: 0.04, rough: 0.44, bump: 0.04, rim: 0.66, sheen: 0.44, paint: 2 });
  const silk = clothMat('#4EC4F0', '#7AD4F5', 0.88);
  const horn = hm(id, { alb: '#E8F7FF', metal: 0.18, rough: 0.16, emi: '#7ADFFF', emiK: 0.85, bump: 0.04, rim: 1.25 });
  const skin = hm(id, { alb: '#F2DCD0', metal: 0.02, rough: 0.40, bump: 0.03, rim: 0.62, wrap: 0.38 });
  const hair = hm(id, { alb: '#E8F2F8', metal: 0.06, rough: 0.26, bump: 0.08, rim: 1.22, sheen: 0.62, wrap: 0.34, side: THREE.DoubleSide });
  const blade = hm(id, { alb: '#D7E6F0', metal: 0.82, rough: 0.16, bump: 0.03, rim: 0.92, emi: '#8eb8cc', emiK: 0.06 });
  const fuller = hm(id, { alb: '#6E8494', metal: 0.70, rough: 0.28, bump: 0.02, rim: 0.55 });
  const white = hm(id, { alb: '#F7F1E8', rough: 0.24, bump: 0 });

  const body = new MeshBuf();
  body.addGeo(humanoidTorso(0.128, 0.098, 0.114, 0.64, 0.66), 0, 0.80, 0);
  body.sphere(0.138, 0, 1.44, 0.01, 20, 14, 1.16, 0.70, 0.84);
  body.addGeo(limbGeometry(0.046, 0.036, 0.40), -0.20, 1.44, 0.02, 2.62, 0.10, 0.22);
  body.addGeo(limbGeometry(0.046, 0.036, 0.40), 0.20, 1.44, 0.02, 2.42, -0.08, -0.14);
  body.sphere(0.044, -0.24, 1.06, 0.12, 12, 8);
  body.sphere(0.044, 0.26, 1.10, 0.14, 12, 8);
  body.addGeo(limbGeometry(0.036, 0.028, 0.32), -0.24, 1.04, 0.14, 1.72, 0.08, 0.08);
  body.addGeo(limbGeometry(0.036, 0.028, 0.32), 0.28, 1.08, 0.16, 1.55, 0.10, -0.06);
  const handsL = new MeshBuf();
  hand(handsL, -0.24, 0.82, 0.20, 1.02);
  hand(handsL, 0.30, 0.90, 0.22, 1.02);
  add(g, handsL.build(), skin);
  body.addGeo(limbGeometry(0.054, 0.044, 0.44), -0.070, 0.34, 0.01, Math.PI, 0, 0.03);
  body.addGeo(limbGeometry(0.054, 0.044, 0.44), 0.070, 0.34, 0.01, Math.PI, 0, -0.03);
  body.addGeo(bootGeometry(0.24, 0.050), -0.072, 0.14, 0.05);
  body.addGeo(bootGeometry(0.24, 0.050), 0.072, 0.14, 0.05);
  body.lathe([[0.11, 0], [0.17, 0.06], [0.19, 0.30], [0.15, 0.50]], 0, 0.40, 0, 0, 0, 0, 22);
  add(g, body.build(), inner);
  const armor = new MeshBuf();
  armor.addGeo(humanoidTorso(0.182, 0.144, 0.160, 0.60, 0.70), 0, 0.90, 0);
  armor.addGeo(plateGeometry(0.24, 0.32, 0.032, 0.048), 0, 1.22, 0.186);
  armor.sphere(0.118, -0.242, 1.44, 0.02, 16, 12, 1.48, 0.58, 1.05);
  armor.sphere(0.118, 0.242, 1.44, 0.02, 16, 12, 1.48, 0.58, 1.05);
  armor.addGeo(plateGeometry(0.20, 0.30, 0.030, 0.046), 0, 1.18, 0.194);
  armor.torus(0.164, 0.016, 0, 0.94, 0.01, Math.PI / 2, 0, 0);
  plates(armor, 0.80, 0.160, 8, 0.20, 0.054);
  add(g, armor.build(), scale);

  add(g, skull(0.136, { jawNarrow: 0.32, jawFlat: 0.13, browPush: 0.16, cheek: 0.06, backFlatten: 0.86, nosePush: 0.82 }), skin, 0, 1.68, 0.03);
  add(g, new THREE.CapsuleGeometry(0.013, 0.044, 4, 8), hm(id, { alb: '#E0C4B6', rough: 0.40, bump: 0 }), 0, 1.648, 0.176);
  add(g, new THREE.CapsuleGeometry(0.018, 0.018, 3, 8), hm(id, { alb: '#C47B78', rough: 0.38, bump: 0 }), 0, 1.590, 0.168, 0, 0, Math.PI / 2, 1.26, 1, 0.56);
  const brows = new MeshBuf();
  brows.capsule(0.010, 0.050, -0.048, 1.716, 0.160, 0, 0, 1.20);
  brows.capsule(0.010, 0.050, 0.048, 1.716, 0.160, 0, 0, -1.20);
  add(g, brows.build(), hm(id, { alb: '#D8D2CC', rough: 0.38, bump: 0 }));
  add(g, new THREE.SphereGeometry(0.030, 14, 10), white, -0.050, 1.690, 0.182, 0, 0, 0, 1.32, 0.82, 0.50);
  add(g, new THREE.SphereGeometry(0.030, 14, 10), white, 0.050, 1.690, 0.182, 0, 0, 0, 1.32, 0.82, 0.50);
  add(g, new THREE.SphereGeometry(0.018, 12, 8), hm(id, { alb: '#C6A36A', rough: 0.18, emi: '#BAE6FD', emiK: 0.28, bump: 0 }), -0.050, 1.688, 0.204);
  add(g, new THREE.SphereGeometry(0.018, 12, 8), hm(id, { alb: '#C6A36A', rough: 0.18, emi: '#BAE6FD', emiK: 0.28, bump: 0 }), 0.050, 1.688, 0.204);
  add(g, new THREE.SphereGeometry(0.009, 8, 6), hm(id, { alb: '#1A1410', rough: 0.3, bump: 0 }), -0.049, 1.686, 0.206);
  add(g, new THREE.SphereGeometry(0.009, 8, 6), hm(id, { alb: '#1A1410', rough: 0.3, bump: 0 }), 0.049, 1.686, 0.206);

  const hairBuf = new MeshBuf();
  hairBuf.sphere(0.138, 0, 1.78, -0.06, 24, 16, 1.06, 0.62, 0.92);
  hairBuf.sphere(0.100, 0, 1.70, -0.16, 18, 12, 1.16, 0.60, 0.82);
  hairBuf.sphere(0.042, 0, 1.78, 0.02, 16, 12, 1.55, 0.22, 0.36);
  hairBuf.sphere(0.034, -0.08, 1.70, 0.08, 12, 8, 1.05, 0.42, 0.36);
  hairBuf.sphere(0.034, 0.08, 1.70, 0.08, 12, 8, 1.05, 0.42, 0.36);
  hairBuf.capsule(0.034, 0.62, -0.14, 1.42, 0.06, 0.22, 0.42, 0.28);
  hairBuf.capsule(0.034, 0.62, 0.14, 1.42, 0.06, 0.22, -0.42, -0.28);
  hairBuf.capsule(0.026, 0.48, -0.16, 1.38, 0.10, 0.35, 0.55, 0.18);
  hairBuf.capsule(0.026, 0.48, 0.16, 1.38, 0.10, 0.35, -0.55, -0.18);
  hairBuf.capsule(0.024, 0.56, -0.14, 1.36, -0.04, 0.28, 0.55, 0.18);
  hairBuf.capsule(0.024, 0.56, 0.14, 1.36, -0.04, 0.28, -0.55, -0.18);
  hairBuf.addGeo(hairLock(0.38, 0.055), -0.06, 1.74, 0.12, 0.55, 0.18, 0.08);
  hairBuf.addGeo(hairLock(0.38, 0.055), 0.06, 1.74, 0.12, 0.55, -0.18, -0.08);
  hairBuf.addGeo(hairLock(0.52, 0.062), -0.11, 1.72, 0.08, 0.42, 0.42, 0.16);
  hairBuf.addGeo(hairLock(0.52, 0.062), 0.11, 1.72, 0.08, 0.42, -0.42, -0.16);
  hairBuf.addGeo(hairLock(1.05, 0.070), -0.14, 1.74, 0.00, 0.22, 0.62, 0.28);
  hairBuf.addGeo(hairLock(1.05, 0.070), 0.14, 1.74, 0.00, 0.22, -0.62, -0.28);
  hairBuf.addGeo(hairLock(1.28, 0.066), -0.16, 1.72, -0.06, 0.38, 0.88, 0.36);
  hairBuf.addGeo(hairLock(1.28, 0.066), 0.16, 1.72, -0.06, 0.38, -0.88, -0.36);
  for (let i = 0; i < 16; i++) {
    const a = -1.35 + i / 15 * 2.7;
    hairBuf.addGeo(hairLock(0.92 + (i % 4) * 0.12, 0.048), Math.sin(a) * 0.13, 1.78, -0.08 - Math.max(0, Math.cos(a)) * 0.06, 0.48, a * 0.18, Math.sin(a) * 0.14);
  }
  hairBuf.addGeo(hairLock(1.72, 0.072), -0.12, 1.76, -0.16, 0.82, 0.18, 0.08);
  hairBuf.addGeo(hairLock(1.78, 0.072), 0.12, 1.76, -0.16, 0.82, -0.18, -0.08);
  hairBuf.addGeo(hairLock(1.86, 0.068), 0, 1.74, -0.20, 0.90, 0, 0);
  hairBuf.addGeo(hairLock(1.52, 0.060), -0.18, 1.66, -0.08, 0.58, 0.42, 0.16);
  hairBuf.addGeo(hairLock(1.52, 0.060), 0.18, 1.66, -0.08, 0.58, -0.42, -0.16);
  hairBuf.capsule(0.034, 0.88, -0.08, 1.18, -0.16, 0.55, 0.08, 0.06);
  hairBuf.capsule(0.034, 0.92, 0.08, 1.16, -0.16, 0.55, -0.08, -0.06);
  hairBuf.capsule(0.030, 0.78, 0, 1.12, -0.20, 0.62, 0, 0);
  add(g, hairBuf.build(), hair);

  const antL = add(g, antlerGeometry(-1, 0.78), horn, -0.08, 1.88, -0.02);
  const antR = add(g, antlerGeometry(1, 0.78), horn, 0.08, 1.88, -0.02);
  antL.rotation.set(0.28, -0.15, -1.22);
  antR.rotation.set(0.28, 0.15, 1.22);
  antL.scale.set(1.22, 1.05, 1.08);
  antR.scale.set(1.22, 1.05, 1.08);
  const whisk = new MeshBuf();
  whisk.capsule(0.012, 0.92, -0.14, 1.56, 0.20, 0.10, 1.22, 1.32);
  whisk.capsule(0.012, 0.92, 0.14, 1.56, 0.20, 0.10, -1.22, -1.32);
  whisk.capsule(0.009, 0.68, -0.12, 1.54, 0.21, 0.24, 0.98, 1.42);
  whisk.capsule(0.009, 0.68, 0.12, 1.54, 0.21, 0.24, -0.98, -1.42);
  add(g, whisk.build(), hair);

  const ribbons = [];
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(ribbonGeometry(72, 0.26, 3.1), silk);
    r.position.set(s * 0.28, 1.52, -0.08);
    r.rotation.set(0.22, s * 0.55, s * 0.18);
    r.scale.set(1.55, 1.18, 1.35);
    r.name = s < 0 ? 'RibbonRootL' : 'RibbonRootR';
    r.renderOrder = 20;
    r.userData.baseX = 0.18;
    r.userData.side = s;
    markKeep(r);
    g.add(r);
    ribbons.push(r);
  }

  const spear = new THREE.Group();
  spear.name = 'WeaponMount';
  const bladeMesh = add(spear, bladeGeometry(0.98, 0.072, 0.018), blade, 0, 0.08, 0);
  bladeMesh.rotation.y = 0.18;
  add(spear, new THREE.BoxGeometry(0.008, 0.54, 0.014), fuller, 0, 0.34, 0.004);
  add(spear, new THREE.SphereGeometry(0.034, 12, 8), scale, 0, -0.10, 0, 0, 0, 0, 1.68, 0.66, 0.76);
  add(spear, new THREE.SphereGeometry(0.012, 8, 6), horn, -0.026, -0.09, 0.032);
  add(spear, new THREE.SphereGeometry(0.012, 8, 6), horn, 0.026, -0.09, 0.032);
  add(spear, new THREE.BoxGeometry(0.16, 0.020, 0.026), scale, 0, -0.08, 0);
  add(spear, new THREE.CylinderGeometry(0.013, 0.015, 0.24, 8), scale, 0, -0.26, 0);
  add(spear, new THREE.SphereGeometry(0.020, 8, 6), horn, 0, -0.38, 0);
  spear.position.set(0.34, 1.12, 0.16);
  spear.rotation.set(-0.08, 0.12, -0.04);
  spear.scale.setScalar(1.55);
  markKeep(spear);
  g.add(spear);

  const spirit = new THREE.Group();
  const sm = glow({ col: '#9BE7FF', k: 0.48, soft: 1.25 });
  const spiritBuf = new MeshBuf();
  for (let i = 0; i < 10; i++) spiritBuf.sphere(0.028 - i * 0.0016, Math.sin(i * 0.7) * 0.03, Math.sin(i * 0.4) * 0.02, -i * 0.11, 8, 6);
  add(spirit, spiritBuf.build(), sm);
  spirit.position.set(-0.44, 1.16, -0.04);
  markKeep(spirit);
  g.add(spirit);
  const spirit2 = spirit.clone();
  spirit2.position.set(0.48, 1.00, -0.12);
  markKeep(spirit2);
  g.add(spirit2);

  const pad = cloudPad('#E8F6FF', '#BAE6FD', true, 'crystal');
  pad.position.y = 0.22;
  markKeep(pad);
  g.add(pad);
  g.userData = { ribbons, spear, spirit, spirit2, pad, mats: [scale, horn, skin, hair, blade, fuller], kind: 'longma', silk };
  return g;
}

const BUILD = { wukong: buildWukong, bajie: buildBajie, wujing: buildWujing, longma: buildLongma };

export function createHero(id) {
  const visual = (BUILD[id] || buildWukong)();
  mergeStatic(visual);
  const root = new THREE.Group();
  root.name = 'HeroRoot';
  root.rotation.order = 'YXZ';
  const bank = new THREE.Group();
  bank.name = 'BankPivot';
  bank.rotation.order = 'YXZ';
  const spine = new THREE.Group();
  spine.name = 'SpinePivot';
  spine.rotation.order = 'YXZ';
  spine.position.y = id === 'bajie' ? -0.50 : id === 'wujing' ? -0.48 : id === 'longma' ? -0.44 : -0.42;
  visual.position.y = -1.12 - spine.position.y;
  root.add(bank);
  bank.add(spine);
  spine.add(visual);
  root.userData = visual.userData;
  root.userData.id = id;
  root.userData.rig = { bank, spine, visual };
  root.userData.roll = 0;
  root.userData.pitch = 0;
  return root;
}

const BREATH = { wukong: [2.4, 0.018], bajie: [3.2, 0.028], wujing: [2.8, 0.014], longma: [2.6, 0.016] };
const ROLL_L = { wukong: 14, bajie: 8, wujing: 10, longma: 13 };
const PITCH_L = { wukong: 12, bajie: 7, wujing: 11, longma: 11 };

export function updateHero(g, t, dt, state = {}) {
  const u = g.userData;
  const rig = u.rig;
  if (rig) {
    const id = u.id || 'wukong';
    const speedRatio = Math.max(0.35, Math.min(1, (state.speed || 0) / (state.maxSpeed || 38)));
    const targetRoll = -(state.strafe || 0) * 32 * Math.PI / 180 * speedRatio;
    const targetPitch = (state.lift || 0) * 22 * Math.PI / 180 * speedRatio;
    const kR = 1 - Math.exp(-(ROLL_L[id] || 12) * dt);
    const kP = 1 - Math.exp(-(PITCH_L[id] || 11) * dt);
    u.roll += (targetRoll - u.roll) * kR;
    u.pitch += (targetPitch - u.pitch) * kP;
    if (state.dodgeU != null) {
      const side = state.dodgeSide || 1;
      const sm = state.dodgeU * state.dodgeU * (3 - 2 * state.dodgeU);
      rig.bank.rotation.z = side * Math.PI * 2 * sm;
    } else {
      rig.bank.rotation.z = u.roll;
    }
    rig.bank.rotation.x = u.pitch;
    const breath = BREATH[id] || BREATH.wukong;
    rig.spine.position.y = (id === 'bajie' ? -0.50 : id === 'wujing' ? -0.48 : id === 'longma' ? -0.44 : -0.42)
      + Math.sin(t * Math.PI * 2 / breath[0]) * breath[1];
    rig.spine.rotation.x = Math.sin(t * Math.PI * 2 / breath[0]) * breath[1] * 0.35
      + (state.hit ? 0.16 : 0)
      + (id === 'bajie' && state.charge ? -0.12 * state.charge : 0);
    rig.spine.rotation.y = id === 'longma' ? 12 * Math.PI / 180 : 0;
    if (state.melee) rig.spine.rotation.y += Math.sin(Math.min(1, state.melee) * Math.PI) * (id === 'wujing' ? Math.PI * 2 : 0.8);
  }
  const wind = 0.75 + (state.boost || 0) * 1.5 + (state.speed || 0) * 0.02;
  if (u.cape) {
    u.cape.material.uniforms.uWind.value = wind;
    if (state.hit) u.cape.material.uniforms.uHit.value = state.hit;
  }
  if (u.silk) u.silk.uniforms.uWind.value = wind * 1.25;
  if (u.feathers) {
    u.feathers.forEach((fe, i) => {
      const baseX = fe.userData.baseX || 0;
      const baseZ = fe.userData.baseZ || 0;
      fe.rotation.x = baseX + Math.sin(t * 2.4 + i * 0.7) * 0.08 * wind;
      fe.rotation.z = baseZ + Math.cos(t * 1.6 + i * 0.5) * 0.05;
      if (fe.userData.plume?.uniforms?.uWind) fe.userData.plume.uniforms.uWind.value = wind;
    });
  }
  if (u.beads) {
    u.beads.forEach((b, i) => {
      const a = t * 1.35 + i / 9 * Math.PI * 2;
      const front = Math.sin(a);
      b.position.set(Math.cos(a) * 0.46, 1.38 + Math.sin(a * 2.0) * 0.05 - (front > 0 ? 0.04 : 0), Math.sin(a) * 0.34 + 0.16);
      b.rotation.y = Math.atan2(b.position.x, Math.max(0.05, b.position.z));
      b.rotation.x = -0.18;
      b.scale.setScalar(1.18);
    });
  }
  if (u.ribbons) {
    u.ribbons.forEach((r, i) => {
      const side = r.userData.side || (i ? 1 : -1);
      r.rotation.x = (r.userData.baseX || 0.06) + Math.sin(t * 2.1 + i) * 0.08;
      r.rotation.z = side * 0.10 + Math.cos(t * 1.4 + i) * 0.06;
      r.rotation.y = side * 0.12 + Math.sin(t * 1.6 + i) * 0.05;
      r.material.uniforms.uWind.value = wind * 1.35;
    });
  }
  if (u.spirit) {
    u.spirit.rotation.y = t * 1.7;
    u.spirit.position.y = 1.20 + Math.sin(t * 2.2) * 0.08;
    u.spirit.position.x = -0.44 + Math.sin(t * 1.3) * 0.06;
  }
  if (u.spirit2) {
    u.spirit2.rotation.y = -t * 1.5;
    u.spirit2.position.y = 1.04 + Math.sin(t * 2.0 + 1) * 0.08;
  }
  if (u.lanterns) u.lanterns.forEach((lp, i) => { lp.position.y = 1.18 + Math.sin(t * 2.2 + i) * 0.06; lp.rotation.y = t * 0.8; });
  if (u.pad) u.pad.rotation.y = t * 0.55;
  if (u.staff && u.staff.userData.base) {
    const b = u.staff.userData.base;
    u.staff.rotation.x = b.x + Math.sin(t * 1.4) * 0.03;
    u.staff.rotation.y = b.y;
    u.staff.rotation.z = b.z + Math.sin(t * 1.5) * 0.035 + (state.attack || 0) * 0.18;
  }
  if (u.rake) u.rake.rotation.x = (u.rake.userData.baseX || 0.22) + Math.sin(t * 1.2) * 0.04;
  if (u.mats && state.hit) u.mats.forEach(m => { if (m.userData.pbr) m.userData.pbr.uHit.value = state.hit; });
}

export function setHeroHit(g, k) {
  const u = g.userData;
  if (u.mats) u.mats.forEach(m => { if (m.userData.pbr) m.userData.pbr.uHit.value = k; });
  if (u.cape) u.cape.material.uniforms.uHit.value = k;
}
