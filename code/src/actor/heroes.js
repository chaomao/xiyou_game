import * as THREE from 'three';
import { COMMON } from '../gfx/glsl.js';
import { U, pbr, glow } from '../gfx/engine.js';
import { MeshBuf, clothGeometry, ribbonGeometry, skullGeometry } from './mesh.js';

const f = v => ({ value: v });

export const HEROES = [
  { id: 'wukong', name: '孙悟空', title: '齐天大圣', role: '极速突进 · 均衡压制', speed: 38, dodge: 14, fireRate: 11, dmg: 18, color: '#D9A13B', blurb: '金箍连射 · 毫毛分身 · 如意横扫' },
  { id: 'bajie', name: '猪八戒', title: '天蓬元帅', role: '重装轰炸 · 宽幅压制', speed: 28, dodge: 10, fireRate: 6.5, dmg: 34, color: '#C89B3C', blurb: '钯风散射 · 天河水雷 · 倒打一钯' },
  { id: 'wujing', name: '沙和尚', title: '卷帘大将', role: '阵地激光 · 精准穿透', speed: 32, dodge: 12, fireRate: 9, dmg: 22, color: '#2DD4BF', blurb: '流沙贯通 · 九星念珠 · 月牙旋风' },
  { id: 'longma', name: '白龙马', title: '玉龙三太子', role: '锁定追踪 · 极速游击', speed: 36, dodge: 15, fireRate: 10, dmg: 16, color: '#7DD3FC', blurb: '玉龙剑雨 · 双龙戏珠 · 龙尾剑弧' },
];

function clothMat(alb, emi = '#000000') {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { ...U, uAlb: f(new THREE.Color(alb)), uEmi: f(new THREE.Color(emi)), uWind: f(1), uHit: f(0) },
    vertexShader: COMMON + /* glsl */ `
      uniform float uWind; out vec3 vP; out vec3 vN; out vec2 vUv;
      void main(){
        vUv = uv; vec3 p = position; float t = uv.y;
        float w = sin(uTime*3.4 + t*7. + position.x*5.) * (0.06 + t*0.72) * uWind;
        p.z += w + t*t*0.42; p.x += sin(uTime*2.2 + t*4.5) * t * 0.16 * uWind;
        vP = (modelMatrix * vec4(p,1.)).xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; in vec2 vUv; out vec4 o;
      uniform vec3 uAlb, uEmi; uniform float uHit;
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N=-N;
        vec3 V = normalize(uCam-vP);
        float nd = sat(dot(N,V)); float nl = sat(dot(N,uKeyDir)*.5+.5);
        float fold = fbm(vec3(vUv*vec2(6.,11.), uTime*.18));
        vec3 alb = uAlb * (.72+.34*fold);
        vec3 c = alb * (uAmbSky*.7 + uKeyCol*.42*nl);
        c += uRimCol * pow(1.-nd, 2.2) * .85;
        c += alb * pow(1.-nd, 1.5) * .42;
        c += uEmi + vec3(1.)*uHit;
        o = vec4(c, 1.);
      }`,
  });
}

function add(group, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  group.add(m); return m;
}

function cloudPad(color, rim = '#ffe08a') {
  const g = new THREE.Group();
  const mat = glow({ col: color, k: 0.85, soft: 1.25 });
  const edge = glow({ col: rim, k: 1.35, soft: 1.05 });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.22 + (i % 3) * 0.05, 12, 10), mat, Math.cos(a) * 0.34, -0.04 + (i % 2) * 0.05, Math.sin(a) * 0.26);
  }
  add(g, new THREE.SphereGeometry(0.36, 14, 10), mat, 0, 0.02, 0);
  add(g, new THREE.TorusGeometry(0.42, 0.025, 8, 24), edge, 0, -0.02, 0, Math.PI / 2, 0, 0);
  return g;
}

function featherChain(g, side, mats) {
  const fe = new THREE.Group();
  fe.position.set(side * 0.045, 1.74, -0.02);
  let parent = fe;
  const segs = [];
  for (let i = 0; i < 11; i++) {
    const len = 0.24 - i * 0.005;
    // 枢轴保持单位缩放，避免下一段继承 vane 的非均匀缩放后被逐级放大成横贯屏幕的长条
    const pivot = new THREE.Group();
    pivot.rotation.z = side * (0.08 + i * 0.02);
    pivot.rotation.x = -0.18 - i * 0.03;
    pivot.userData.baseX = pivot.rotation.x;
    pivot.userData.baseZ = pivot.rotation.z;
    const vane = new THREE.Mesh(new THREE.ConeGeometry(0.046 - i * 0.0022, len, 6), i < 4 ? mats.gold : i < 8 ? mats.plume : mats.tip);
    vane.position.y = len * 0.5;
    vane.scale.set(2.3, 1, 0.42);
    pivot.add(vane);
    const next = new THREE.Group();
    next.position.y = len * 0.92;
    pivot.add(next);
    parent.add(pivot);
    parent = next;
    segs.push(pivot);
  }
  g.add(fe);
  return segs;
}

function buildWukong() {
  const g = new THREE.Group();
  const gold = pbr({ alb: '#D9A13B', metal: 0.88, rough: 0.24, bump: 0.16, rim: 0.85, paint: 5, emi: '#3a2208', emiK: 0.12 });
  const black = pbr({ alb: '#1B181C', metal: 0.18, rough: 0.52, bump: 0.1, rim: 0.45 });
  const fur = pbr({ alb: '#7a4520', metal: 0.02, rough: 0.78, bump: 0.32, rim: 0.6, sheen: 0.45, wrap: 0.42 });
  const skin = pbr({ alb: '#c9844a', metal: 0.02, rough: 0.52, bump: 0.08, rim: 0.5, wrap: 0.32 });
  const eye = pbr({ alb: '#FFE066', metal: 0.05, rough: 0.18, emi: '#FFE066', emiK: 3.2, rim: 0.15, bump: 0 });
  const plume = pbr({ alb: '#c43a22', metal: 0.12, rough: 0.42, rim: 0.7, sheen: 0.55 });
  const tip = pbr({ alb: '#7a3cff', metal: 0.1, rough: 0.4, rim: 0.7, emi: '#6d28d9', emiK: 0.35 });
  const capeM = clothMat('#B82318', '#4a0a08');

  const body = new MeshBuf();
  body.capsule(0.15, 0.46, 0, 1.08, 0);
  body.sphere(0.18, 0, 1.40, 0.02, 16, 12, 1.02, 0.92, 0.88);
  body.capsule(0.055, 0.30, -0.23, 1.20, 0.02, 0.15, 0, 0.55);
  body.capsule(0.055, 0.30, 0.23, 1.20, 0.02, -0.15, 0, -0.55);
  body.capsule(0.07, 0.36, -0.09, 0.62, 0.02);
  body.capsule(0.07, 0.36, 0.09, 0.62, 0.02);
  body.sphere(0.075, -0.09, 0.36, 0.08);
  body.sphere(0.075, 0.09, 0.36, 0.08);
  add(g, body.build(), black);

  const armor = new MeshBuf();
  armor.lathe([[0.18, 0], [0.23, 0.06], [0.25, 0.26], [0.22, 0.48], [0.15, 0.58]], 0, 0.88, 0, 0, 0, 0, 20);
  armor.sphere(0.12, -0.24, 1.34, 0.02, 12, 10, 1.25, 0.72, 1.05);
  armor.sphere(0.12, 0.24, 1.34, 0.02, 12, 10, 1.25, 0.72, 1.05);
  armor.torus(0.19, 0.028, 0, 0.90, 0.02, Math.PI / 2, 0, 0);
  armor.box(0.16, 0.08, 0.04, 0, 1.18, 0.2);
  armor.box(0.22, 0.05, 0.03, 0, 1.02, 0.22);
  add(g, armor.build(), gold);

  const head = new MeshBuf();
  head.sphere(0.138, 0, 1.60, 0.02, 18, 14, 1.02, 1.02, 0.96);
  head.sphere(0.062, 0, 1.52, 0.15, 12, 10, 1.15, 0.78, 1.25);
  head.sphere(0.042, -0.145, 1.62, 0, 10, 8, 0.55, 1.05, 0.75);
  head.sphere(0.042, 0.145, 1.62, 0, 10, 8, 0.55, 1.05, 0.75);
  add(g, head.build(), fur);
  add(g, new THREE.SphereGeometry(0.032, 10, 8), eye, -0.048, 1.615, 0.132);
  add(g, new THREE.SphereGeometry(0.032, 10, 8), eye, 0.048, 1.615, 0.132);
  add(g, new THREE.SphereGeometry(0.018, 8, 6), pbr({ alb: '#2a1408', rough: 0.4 }), 0, 1.545, 0.20);

  const crown = new MeshBuf();
  crown.torus(0.125, 0.016, 0, 1.72, 0.01, Math.PI / 2, 0, 0);
  crown.box(0.035, 0.09, 0.02, 0, 1.78, 0.1);
  crown.box(0.08, 0.03, 0.02, 0, 1.74, 0.11);
  add(g, crown.build(), gold);

  const feathers = [
    ...featherChain(g, -1, { gold, plume, tip }),
    ...featherChain(g, 1, { gold, plume, tip }),
  ];

  const cape = new THREE.Mesh(clothGeometry(14, 18, 1.15, 1.55), capeM);
  cape.position.set(0, 1.36, -0.16);
  g.add(cape);

  const staff = new THREE.Group();
  add(staff, new THREE.CylinderGeometry(0.022, 0.022, 1.85, 12), gold);
  add(staff, new THREE.CylinderGeometry(0.038, 0.038, 0.14, 12), gold, 0, 0.9, 0);
  add(staff, new THREE.CylinderGeometry(0.038, 0.038, 0.14, 12), gold, 0, -0.9, 0);
  staff.position.set(0.30, 1.08, 0.10);
  staff.rotation.z = -0.35;
  g.add(staff);

  const pad = cloudPad('#f3d7a0', '#ffd27a');
  pad.position.y = 0.16;
  g.add(pad);
  g.userData = { cape, capeM, feathers, staff, pad, mats: [gold, black, fur, skin, eye, plume, tip], kind: 'wukong' };
  return g;
}

function buildBajie() {
  const g = new THREE.Group();
  const iron = pbr({ alb: '#2C3038', metal: 0.82, rough: 0.35, bump: 0.2, rim: 0.62, paint: 5 });
  const robe = pbr({ alb: '#9E2A2B', metal: 0.08, rough: 0.62, bump: 0.16, rim: 0.55, sheen: 0.38, paint: 2 });
  const gold = pbr({ alb: '#C89B3C', metal: 0.86, rough: 0.28, bump: 0.12, rim: 0.65, paint: 5 });
  const skin = pbr({ alb: '#c48a72', metal: 0.02, rough: 0.58, bump: 0.12, rim: 0.42, wrap: 0.28 });
  const rune = pbr({ alb: '#A855F7', metal: 0.2, rough: 0.28, emi: '#A855F7', emiK: 2.1, bump: 0 });
  const body = new MeshBuf();
  body.capsule(0.28, 0.52, 0, 1.02, 0);
  body.sphere(0.30, 0, 1.40, 0, 16, 12, 1.2, 0.92, 1.02);
  body.capsule(0.11, 0.32, -0.40, 1.16, 0, 0, 0, 0.75);
  body.capsule(0.11, 0.32, 0.40, 1.16, 0, 0, 0, -0.75);
  body.capsule(0.13, 0.32, -0.15, 0.56, 0);
  body.capsule(0.13, 0.32, 0.15, 0.56, 0);
  add(g, body.build(), robe);

  const armor = new MeshBuf();
  armor.lathe([[0.30, 0], [0.38, 0.08], [0.40, 0.30], [0.34, 0.54], [0.24, 0.64]], 0, 0.86, 0, 0, 0, 0, 20);
  armor.sphere(0.20, -0.42, 1.40, 0, 12, 10, 1.35, 0.78, 1.1);
  armor.sphere(0.20, 0.42, 1.40, 0, 12, 10, 1.35, 0.78, 1.1);
  armor.torus(0.32, 0.055, 0, 0.84, 0, Math.PI / 2, 0, 0);
  armor.sphere(0.08, 0, 0.86, 0.32, 12, 10);
  add(g, armor.build(), iron);
  add(g, new THREE.SphereGeometry(0.075, 12, 10), gold, 0, 0.86, 0.34);

  const head = new MeshBuf();
  head.sphere(0.21, 0, 1.66, 0.02, 16, 12, 1.18, 0.98, 1.02);
  head.sphere(0.11, 0, 1.54, 0.22, 12, 10, 1.35, 0.78, 1.4);
  head.sphere(0.09, -0.22, 1.74, -0.02, 10, 8, 0.5, 1.25, 0.7);
  head.sphere(0.09, 0.22, 1.74, -0.02, 10, 8, 0.5, 1.25, 0.7);
  add(g, head.build(), skin);
  add(g, new THREE.SphereGeometry(0.028, 8, 8), pbr({ alb: '#1a1010', rough: 0.3, metal: 0.1 }), -0.07, 1.68, 0.19);
  add(g, new THREE.SphereGeometry(0.028, 8, 8), pbr({ alb: '#1a1010', rough: 0.3, metal: 0.1 }), 0.07, 1.68, 0.19);
  add(g, new THREE.TorusGeometry(0.17, 0.022, 8, 16), gold, 0, 1.84, 0, Math.PI / 2, 0, 0);

  const rake = new THREE.Group();
  add(rake, new THREE.CylinderGeometry(0.028, 0.034, 1.7, 10), iron);
  add(rake, new THREE.BoxGeometry(0.62, 0.09, 0.08), gold, 0, 0.86, 0);
  for (let i = -4; i <= 4; i++) add(rake, new THREE.ConeGeometry(0.024, 0.26, 6), gold, i * 0.065, 1.02, 0);
  rake.position.set(-0.28, 1.18, -0.26);
  rake.rotation.set(0.45, 0.1, 0.85);
  g.add(rake);
  add(g, new THREE.SphereGeometry(0.055, 10, 8), rune, 0.26, 1.30, 0.24);
  const lanterns = [];
  for (const s of [-1, 1]) {
    const lamp = new THREE.Group();
    add(lamp, new THREE.SphereGeometry(0.11, 10, 8), pbr({ alb: '#2a2030', metal: 0.55, rough: 0.35, emi: '#A855F7', emiK: 1.4 }), 0, 0, 0);
    add(lamp, new THREE.TorusGeometry(0.12, 0.015, 6, 12), gold, 0, 0.08, 0, Math.PI / 2, 0, 0);
    lamp.position.set(s * 0.62, 1.18, 0.22);
    g.add(lamp); lanterns.push(lamp);
  }

  const pad = cloudPad('#4c2a78', '#A855F7');
  pad.position.y = 0.14;
  g.add(pad);
  const cape = new THREE.Mesh(clothGeometry(12, 14, 1.15, 1.12), clothMat('#7a1e22', '#3a080c'));
  cape.position.set(0, 1.36, -0.18);
  g.add(cape);
  g.scale.set(1.08, 1.02, 1.08);
  g.userData = { cape, rake, pad, lanterns, mats: [iron, robe, gold, skin, rune], kind: 'bajie' };
  return g;
}

function buildWujing() {
  const g = new THREE.Group();
  const robe = pbr({ alb: '#1E3A4C', metal: 0.06, rough: 0.75, bump: 0.14, rim: 0.55, sheen: 0.28, paint: 2 });
  const gold = pbr({ alb: '#C5A059', metal: 0.84, rough: 0.3, bump: 0.1, rim: 0.62, paint: 5 });
  const skin = pbr({ alb: '#b08968', metal: 0.02, rough: 0.55, bump: 0.08, rim: 0.42, wrap: 0.28 });
  const bone = pbr({ alb: '#E2E8F0', metal: 0.08, rough: 0.42, bump: 0.1, rim: 0.5, emi: '#38BDF8', emiK: 0.28 });
  const socket = pbr({ alb: '#1a2430', metal: 0.05, rough: 0.4, bump: 0, emi: '#0b1a28', emiK: 0.2 });
  const jade = pbr({ alb: '#2DD4BF', metal: 0.15, rough: 0.28, emi: '#2DD4BF', emiK: 1.8, bump: 0 });
  const body = new MeshBuf();
  body.capsule(0.16, 0.58, 0, 1.10, 0);
  body.lathe([[0.20, 0], [0.28, 0.18], [0.27, 0.72], [0.17, 1.12]], 0, 0.40, 0, 0, 0, 0, 18);
  body.capsule(0.065, 0.34, -0.24, 1.22, 0, 0, 0, 0.32);
  body.capsule(0.065, 0.34, 0.24, 1.22, 0, 0, 0, -0.32);
  add(g, body.build(), robe);
  add(g, new THREE.SphereGeometry(0.145, 12, 10), gold, -0.23, 1.40, 0, 0, 0, 0, 1.25, 0.72, 1.05);
  add(g, new THREE.SphereGeometry(0.145, 12, 10), gold, 0.23, 1.40, 0, 0, 0, 0, 1.25, 0.72, 1.05);

  const head = new MeshBuf();
  head.sphere(0.135, 0, 1.68, 0.01, 16, 12);
  head.sphere(0.075, 0, 1.52, 0.08, 12, 10, 1, 0.72, 0.9);
  add(g, head.build(), skin);
  add(g, new THREE.SphereGeometry(0.022, 8, 8), pbr({ alb: '#1a1210', rough: 0.3 }), -0.042, 1.70, 0.12);
  add(g, new THREE.SphereGeometry(0.022, 8, 8), pbr({ alb: '#1a1210', rough: 0.3 }), 0.042, 1.70, 0.12);
  add(g, new THREE.CylinderGeometry(0.125, 0.15, 0.08, 12), gold, 0, 1.82, 0);
  add(g, new THREE.SphereGeometry(0.04, 10, 8), pbr({ alb: '#1a1210', rough: 0.7 }), 0, 1.88, -0.02);

  const skull = skullGeometry(0.072);
  const beads = [];
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Group();
    const boneM = new THREE.Mesh(skull, bone);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), socket);
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.016, 0.012, 0.036);
    eyeR.position.set(0.016, 0.012, 0.036);
    b.add(boneM, eyeL, eyeR);
    g.add(b);
    beads.push(b);
  }

  const staff = new THREE.Group();
  add(staff, new THREE.CylinderGeometry(0.024, 0.024, 1.95, 10), gold);
  add(staff, new THREE.TorusGeometry(0.13, 0.02, 8, 16, Math.PI), gold, 0, 1.02, 0, 0, 0, Math.PI / 2);
  add(staff, new THREE.ConeGeometry(0.04, 0.16, 8), gold, 0.13, 1.02, 0, 0, 0, -Math.PI / 2);
  add(staff, new THREE.TorusGeometry(0.13, 0.02, 8, 16, Math.PI), gold, 0, -1.02, 0, 0, 0, -Math.PI / 2);
  staff.position.set(0.28, 1.12, 0.04);
  g.add(staff);
  add(g, new THREE.SphereGeometry(0.055, 10, 8), jade, 0, 1.24, 0.2);

  const pad = cloudPad('#1f8f86', '#2DD4BF');
  pad.position.y = 0.14;
  g.add(pad);
  const cape = new THREE.Mesh(clothGeometry(12, 16, 1.0, 1.35), clothMat('#163044', '#0a2030'));
  cape.position.set(0, 1.40, -0.12);
  g.add(cape);
  g.userData = { cape, beads, staff, pad, mats: [robe, gold, skin, bone, jade], kind: 'wujing' };
  return g;
}

function buildLongma() {
  const g = new THREE.Group();
  const scale = pbr({ alb: '#E8F1F5', metal: 0.65, rough: 0.22, bump: 0.16, rim: 0.85, paint: 3, sheen: 0.55 });
  const silk = clothMat('#38BDF8', '#0284C7');
  const horn = pbr({ alb: '#BAE6FD', metal: 0.35, rough: 0.18, emi: '#BAE6FD', emiK: 2.0, bump: 0.05 });
  const skin = pbr({ alb: '#e8d2c4', metal: 0.02, rough: 0.46, bump: 0.06, rim: 0.55, wrap: 0.32 });
  const body = new MeshBuf();
  body.capsule(0.14, 0.50, 0, 1.10, 0);
  body.sphere(0.17, 0, 1.42, 0, 16, 12, 1, 0.92, 0.86);
  body.capsule(0.058, 0.32, -0.21, 1.20, 0, 0, 0, 0.38);
  body.capsule(0.058, 0.32, 0.21, 1.20, 0, 0, 0, -0.38);
  body.capsule(0.068, 0.38, -0.085, 0.60, 0);
  body.capsule(0.068, 0.38, 0.085, 0.60, 0);
  add(g, body.build(), scale);

  const head = new MeshBuf();
  head.sphere(0.128, 0, 1.64, 0.02, 16, 12, 0.95, 1.08, 0.95);
  add(g, head.build(), skin);
  add(g, new THREE.ConeGeometry(0.032, 0.32, 8), horn, -0.07, 1.86, -0.02, 0.15, 0, 0.28);
  add(g, new THREE.ConeGeometry(0.032, 0.32, 8), horn, 0.07, 1.86, -0.02, 0.15, 0, -0.28);
  add(g, new THREE.SphereGeometry(0.02, 8, 8), pbr({ alb: '#1a3040', rough: 0.22, emi: '#7dd3fc', emiK: 0.8 }), -0.042, 1.66, 0.115);
  add(g, new THREE.SphereGeometry(0.02, 8, 8), pbr({ alb: '#1a3040', rough: 0.22, emi: '#7dd3fc', emiK: 0.8 }), 0.042, 1.66, 0.115);

  const ribbons = [];
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(ribbonGeometry(40, 0.055), silk);
    r.position.set(s * 0.22, 1.42, -0.04);
    r.rotation.z = s * 0.55;
    r.scale.set(1.15, 2.6, 1);
    g.add(r);
    ribbons.push(r);
  }
  const spear = new THREE.Group();
  add(spear, new THREE.CylinderGeometry(0.018, 0.018, 1.75, 10), scale);
  add(spear, new THREE.ConeGeometry(0.045, 0.30, 8), horn, 0, 1.0, 0);
  spear.position.set(0.26, 1.10, 0.06);
  g.add(spear);

  const spirit = new THREE.Group();
  const sm = glow({ col: '#7dd3fc', k: 1.55, soft: 1.15 });
  for (let i = 0; i < 10; i++) add(spirit, new THREE.SphereGeometry(0.065 - i * 0.004, 8, 6), sm, Math.sin(i * 0.6) * 0.04, 0, -i * 0.09);
  add(spirit, new THREE.ConeGeometry(0.03, 0.1, 6), sm, -0.03, 0.05, 0.04, 0.4, 0, 0.4);
  add(spirit, new THREE.ConeGeometry(0.03, 0.1, 6), sm, 0.03, 0.05, 0.04, 0.4, 0, -0.4);
  spirit.position.set(-0.48, 1.22, 0.12);
  g.add(spirit);
  const spirit2 = spirit.clone();
  spirit2.position.set(0.52, 1.05, -0.08);
  g.add(spirit2);

  const pad = cloudPad('#dbeafe', '#BAE6FD');
  pad.position.y = 0.14;
  g.add(pad);
  g.userData = { ribbons, spear, spirit, spirit2, pad, mats: [scale, horn, skin], kind: 'longma', silk };
  return g;
}

const BUILD = { wukong: buildWukong, bajie: buildBajie, wujing: buildWujing, longma: buildLongma };

export function createHero(id) {
  const visual = (BUILD[id] || buildWukong)();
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
    u.feathers.forEach((seg, i) => {
      const baseX = seg.userData.baseX || 0;
      const baseZ = seg.userData.baseZ || 0;
      seg.rotation.x = baseX + Math.sin(t * 2.6 + i * 0.42) * (0.06 + i * 0.018) * wind;
      seg.rotation.z = baseZ + Math.cos(t * 1.7 + i * 0.28) * 0.05;
    });
  }
  if (u.beads) {
    u.beads.forEach((b, i) => {
      const a = t * 1.35 + i / 9 * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.42, 1.48 + Math.sin(a * 2) * 0.06, Math.sin(a) * 0.32 + 0.08);
      b.rotation.y = -a;
    });
  }
  if (u.ribbons) {
    u.ribbons.forEach((r, i) => {
      r.rotation.x = Math.sin(t * 2.1 + i) * 0.28;
      r.rotation.y = Math.cos(t * 1.4 + i) * 0.12;
      r.material.uniforms.uWind.value = wind * 1.35;
    });
  }
  if (u.spirit) {
    u.spirit.rotation.y = t * 1.7;
    u.spirit.position.y = 1.22 + Math.sin(t * 2.2) * 0.08;
    u.spirit.position.x = -0.48 + Math.sin(t * 1.3) * 0.06;
  }
  if (u.spirit2) {
    u.spirit2.rotation.y = -t * 1.5;
    u.spirit2.position.y = 1.05 + Math.sin(t * 2.0 + 1) * 0.08;
  }
  if (u.lanterns) u.lanterns.forEach((lp, i) => { lp.position.y = 1.18 + Math.sin(t * 2.2 + i) * 0.06; lp.rotation.y = t * 0.8; });
  if (u.pad) u.pad.rotation.y = t * 0.55;
  if (u.staff) u.staff.rotation.x = Math.sin(t * 1.5) * 0.05 + (state.attack || 0) * 0.35;
  if (u.rake) u.rake.rotation.x = 0.45 + Math.sin(t * 1.2) * 0.04;
  if (u.mats && state.hit) u.mats.forEach(m => { if (m.userData.pbr) m.userData.pbr.uHit.value = state.hit; });
}

export function setHeroHit(g, k) {
  const u = g.userData;
  if (u.mats) u.mats.forEach(m => { if (m.userData.pbr) m.userData.pbr.uHit.value = k; });
  if (u.cape) u.cape.material.uniforms.uHit.value = k;
}
