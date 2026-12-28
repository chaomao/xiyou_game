import * as THREE from 'three';
import { pbr, glow } from '../gfx/engine.js';
import { MeshBuf, hornGeometry, bullHornGeometry, sculptSkull, bullHeadGeometry, limbGeometry, plateGeometry, oxBodyGeometry, oxLegGeometry, oxNeckGeometry, bullKingTorso, maneStripGeometry, prepareSmooth, mergeIndexed } from './mesh.js';

function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  g.add(m); return m;
}

function markKeep(obj) {
  obj.userData.keep = true;
  obj.traverse(c => { c.userData.keep = true; });
  return obj;
}

function mergeGroup(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const doomed = [];
  group.traverse(o => {
    if (!o.isMesh || o.userData.keep) return;
    if (o.material?.transparent) return;
    let p = o.parent;
    while (p && p !== group) {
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
    const geos = bucket.geos;
    group.add(new THREE.Mesh(geos.length === 1 ? geos[0] : mergeIndexed(geos), bucket.mat));
  }
}

function bullSkull(r) {
  const geo = new THREE.SphereGeometry(r, 22, 16);
  return sculptSkull(geo, r, { jawNarrow: 0.08, jawFlat: 0.04, browPush: 0.12, cheek: 0.08, backFlatten: 0.9 }, 1);
}

export function buildCrow() {
  const g = new THREE.Group();
  const feather = pbr({ alb: '#e24a28', metal: 0.08, rough: 0.42, bump: 0.16, rim: 0.88, sheen: 0.48, emi: '#6a180c', emiK: 0.22, rimPower: 2.6, ink: 0.72, gold: 0.62, foeFx: true });
  const flame = glow({ col: '#ff6a22', k: 1.8, soft: 1.1 });
  const body = new MeshBuf();
  body.sphere(0.24, 0, 0, 0, 18, 12, 0.72, 0.62, 1.55);
  body.sphere(0.13, 0, 0.12, 0.34, 14, 10, 0.88, 0.92, 1.12);
  body.cone(0.042, 0.36, 0, 0.04, 0.54, Math.PI / 2, 0, 0, 8);
  body.sphere(0.07, 0, -0.02, -0.34, 10, 8, 0.72, 0.48, 1.35);
  body.cone(0.05, 0.28, -0.07, 0.18, 0.30, -0.55, 0, 0.35, 6);
  body.cone(0.05, 0.28, 0.07, 0.18, 0.30, -0.55, 0, -0.35, 6);
  add(g, body.build(), feather);
  const wingGeo = new THREE.SphereGeometry(0.46, 14, 8);
  const wingL = add(g, wingGeo, feather, -0.52, 0.06, -0.04, 0.08, 0.22, 0.48, 2.35, 0.06, 1.05);
  const wingR = add(g, wingGeo, feather, 0.52, 0.06, -0.04, 0.08, -0.22, -0.48, 2.35, 0.06, 1.05);
  const fire = new MeshBuf();
  fire.cone(0.08, 0.55, -0.62, -0.02, -0.18, 1.15, 0, 0.75, 6);
  fire.cone(0.08, 0.55, 0.62, -0.02, -0.18, 1.15, 0, -0.75, 6);
  fire.sphere(0.13, 0, -0.02, -0.48, 8, 6);
  fire.cone(0.09, 0.70, 0, -0.04, -0.88, Math.PI / 2, 0, 0, 6);
  add(g, fire.build(), flame);
  add(g, new THREE.SphereGeometry(0.028, 8, 6), glow({ col: '#ffe08a', k: 1.8 }), -0.055, 0.10, 0.36);
  add(g, new THREE.SphereGeometry(0.028, 8, 6), glow({ col: '#ffe08a', k: 1.8 }), 0.055, 0.10, 0.36);
  g.userData = { wingL, wingR, mats: [feather], hp: 40, r: 0.7, kind: 'crow', score: 120 };
  return g;
}

export function buildOx() {
  const g = new THREE.Group();
  const hide = pbr({ alb: '#8A5A40', metal: 0.12, rough: 0.48, bump: 0.16, rim: 0.74, paint: 0, rimPower: 2.5, ink: 0.72, gold: 0.48, foeFx: true });
  const iron = pbr({ alb: '#8A7864', metal: 0.74, rough: 0.28, bump: 0.08, rim: 0.68, paint: 5, rimPower: 2.5, ink: 0.72, gold: 0.48, foeFx: true });
  const horn = pbr({ alb: '#e0c89a', metal: 0.28, rough: 0.34, bump: 0.08, rim: 0.55, foeFx: true });
  const body = new MeshBuf();
  body.lathe([[0.28, 0], [0.36, 0.12], [0.34, 0.55], [0.26, 0.78]], 0, 0.55, 0, 0, 0, 0, 16);
  body.addGeo(bullHeadGeometry(0.28), 0, 1.42, 0.08);
  body.addGeo(limbGeometry(0.11, 0.09, 0.36), -0.40, 0.88, 0, 0, 0, 0.48);
  body.addGeo(limbGeometry(0.11, 0.09, 0.36), 0.40, 0.88, 0, 0, 0, -0.48);
  body.addGeo(limbGeometry(0.13, 0.11, 0.38), -0.14, 0.22, 0);
  body.addGeo(limbGeometry(0.13, 0.11, 0.38), 0.14, 0.22, 0);
  add(g, body.build(), hide);
  add(g, hornGeometry(-1, 0.62, 0.06, 0.7), horn, -0.14, 1.62, 0.02);
  add(g, hornGeometry(1, 0.62, 0.06, 0.7), horn, 0.14, 1.62, 0.02);
  add(g, new THREE.TorusGeometry(0.07, 0.012, 8, 14), iron, 0, 1.28, 0.42, 0.4, 0, 0);
  add(g, new THREE.SphereGeometry(0.038, 10, 8), glow({ col: '#ffb703', k: 1.7 }), -0.15, 1.50, 0.34);
  add(g, new THREE.SphereGeometry(0.038, 10, 8), glow({ col: '#ffb703', k: 1.7 }), 0.15, 1.50, 0.34);
  add(g, new THREE.SphereGeometry(0.055, 10, 8), pbr({ alb: '#3A2218', rough: 0.46, bump: 0.04, foeFx: true }), 0, 1.28, 0.62, 0, 0, 0, 1.35, 0.72, 0.55);
  const armor = new MeshBuf();
  armor.lathe([[0.28, 0], [0.36, 0.06], [0.34, 0.28], [0.24, 0.4]], 0, 0.86, 0, 0, 0, 0, 16);
  armor.sphere(0.14, -0.38, 1.22, 0, 10, 8, 1.2, 0.7, 1);
  armor.sphere(0.14, 0.38, 1.22, 0, 10, 8, 1.2, 0.7, 1);
  add(g, armor.build(), iron);
  const axe = new THREE.Group();
  add(axe, new THREE.CylinderGeometry(0.028, 0.032, 1.25, 8), iron);
  add(axe, new THREE.BoxGeometry(0.42, 0.28, 0.05), iron, 0.16, 0.48, 0);
  add(axe, new THREE.ConeGeometry(0.07, 0.2, 6), iron, 0.40, 0.48, 0, 0, 0, -Math.PI / 2);
  axe.position.set(0.42, 1.32, 0.12);
  axe.rotation.z = -0.9;
  g.add(axe);
  g.userData = { axe, mats: [hide, iron, horn], hp: 180, r: 1.15, kind: 'ox', score: 450 };
  return g;
}

export function buildFurnace() {
  const g = new THREE.Group();
  const bronze = pbr({ alb: '#b07838', metal: 0.8, rough: 0.28, bump: 0.14, rim: 0.76, paint: 5, emi: '#ff4a10', emiK: 0.34, rimPower: 2.8, ink: 0.80, gold: 0.75, foeFx: true });
  const fire = glow({ col: '#ff7a22', k: 1.9, soft: 1.05 });
  const body = new MeshBuf();
  body.lathe([[0.42, 0], [0.92, 0.12], [1.02, 0.74], [0.74, 1.20], [0.86, 1.36], [0.36, 1.46]], 0, 0, 0, 0, 0, 0, 24);
  body.torus(0.88, 0.07, 0, 1.24, 0, Math.PI / 2, 0, 0);
  body.torus(0.74, 0.045, 0, 0.55, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.4;
    body.cyl(0.13, 0.18, 0.48, Math.cos(a) * 0.58, 0.16, Math.sin(a) * 0.58);
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    body.box(0.09, 0.22, 0.045, Math.cos(a) * 0.94, 0.72, Math.sin(a) * 0.94, 0, -a, 0);
  }
  body.sphere(0.16, 0, 1.48, 0, 10, 8, 1.1, 0.55, 1.1);
  add(g, body.build(), bronze);
  add(g, new THREE.SphereGeometry(0.26, 12, 10), fire, 0, 1.22, 0);
  add(g, new THREE.TorusGeometry(1.12, 0.04, 8, 28), glow({ col: '#ff6a22', k: 1.15 }), 0, 0.35, 0, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), glow({ col: '#ff2a2a', k: 1.8 }), 0, 1.05, 0.92);
  g.userData = { mats: [bronze], hp: 460, r: 1.3, kind: 'furnace', score: 1500 };
  return g;
}

export function buildLantern() {
  const g = new THREE.Group();
  const paper = pbr({ alb: '#e03828', metal: 0.05, rough: 0.38, bump: 0.06, rim: 0.92, sheen: 0.55, emi: '#ff3a18', emiK: 0.78, alpha: 0.86, wrap: 0.55, rimPower: 3.6, ink: 0.65, gold: 0.80, foeFx: true });
  const gold = pbr({ alb: '#e0b45a', metal: 0.82, rough: 0.24, bump: 0.06, rim: 0.64, paint: 5, foeFx: true });
  const body = add(g, new THREE.SphereGeometry(0.46, 18, 14), paper);
  body.scale.set(0.74, 1.28, 0.74);
  const ribs = new MeshBuf();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    ribs.box(0.020, 1.02, 0.020, Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
  }
  add(g, ribs.build(), gold);
  add(g, new THREE.CylinderGeometry(0.16, 0.24, 0.12, 12), gold, 0, 0.58, 0);
  add(g, new THREE.CylinderGeometry(0.16, 0.24, 0.12, 12), gold, 0, -0.58, 0);
  add(g, new THREE.SphereGeometry(0.08, 10, 8), glow({ col: '#ffcc66', k: 1.4 }), 0, 0.72, 0);
  add(g, new THREE.TorusGeometry(0.18, 0.018, 8, 16), gold, 0, 0.64, 0, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.12, 10, 8), glow({ col: '#ffcc66', k: 1.6 }), 0, 0, 0);
  const silk = pbr({ alb: '#9a1830', metal: 0.05, rough: 0.52, rim: 0.74, sheen: 0.4, side: THREE.DoubleSide, foeFx: true });
  const tassels = new MeshBuf();
  for (let i = 0; i < 6; i++) {
    tassels.box(0.05, 0.62, 0.01, Math.cos(i * 1.05) * 0.22, -0.88, Math.sin(i * 1.05) * 0.16);
  }
  add(g, tassels.build(), silk);
  g.userData = { mats: [paper, gold], hp: 140, r: 0.7, kind: 'lantern', score: 380 };
  return g;
}

function beastHead(side) {
  const g = new THREE.Group();
  g.name = side < 0 ? 'ShoulderArmorL' : 'ShoulderArmorR';
  const copper = pbr({ alb: '#7A3E24', metal: 0.78, rough: 0.32, bump: 0.18, rim: 1.28, paint: 5, emi: '#3a1008', emiK: 0.06, rimPower: 2.6, ink: 0.78, gold: 0.86 });
  const horn = pbr({ alb: '#e0cc9a', metal: 0.34, rough: 0.30, bump: 0.08, rim: 0.55 });
  const gold = pbr({ alb: '#D4A24A', metal: 0.92, rough: 0.22, bump: 0.06, rim: 0.8, paint: 5 });
  const b = new MeshBuf();
  b.addGeo(plateGeometry(2.15, 1.55, 0.22, 0.18), 0, 0.18, 0.08, 0.12, 0, 0);
  b.addGeo(plateGeometry(1.85, 1.15, 0.18, 0.14), 0, -0.42, 0.22, 0.28, 0, 0);
  b.sphere(0.62, 0, 0.08, 0.72, 18, 12, 1.35, 0.72, 0.92);
  b.sphere(0.38, 0, -0.12, 1.18, 16, 12, 1.32, 0.58, 1.05);
  b.box(1.92, 0.16, 0.28, 0, 0.72, 0.22);
  b.box(0.22, 0.85, 0.18, -0.92, 0.22, 0.18, 0, 0, 0.18);
  b.box(0.22, 0.85, 0.18, 0.92, 0.22, 0.18, 0, 0, -0.18);
  b.cone(0.10, 0.42, -0.22, -0.52, 1.28, 0.85, 0, 0, 8);
  b.cone(0.10, 0.42, 0.22, -0.52, 1.28, 0.85, 0, 0, 8);
  add(g, b.build(), copper);
  add(g, hornGeometry(side, 1.35, 0.16, 0.72), horn, side * 0.48, 0.62, 0.08);
  add(g, new THREE.TorusGeometry(0.72, 0.055, 8, 18), gold, 0, 0.22, 0.12, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), glow({ col: '#ffb703', k: 1.05 }), -0.20, 0.10, 1.22);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), glow({ col: '#ffb703', k: 1.05 }), 0.20, 0.10, 1.22);
  g.userData = { mats: [copper, horn, gold], hp: 2800, max: 2800, r: 1.9, kind: 'shoulder', cracked: false };
  return g;
}

function ironStaff() {
  const staff = new THREE.Group();
  const iron = pbr({ alb: '#6A6468', metal: 0.86, rough: 0.34, bump: 0.1, rim: 0.82, paint: 5 });
  const gold = pbr({ alb: '#D4A24A', metal: 0.95, rough: 0.22, bump: 0.06, rim: 0.84, paint: 5 });
  add(staff, new THREE.CylinderGeometry(0.48, 0.52, 16.4, 14), iron);
  add(staff, new THREE.CylinderGeometry(0.68, 0.68, 1.35, 14), gold, 0, 8.0, 0);
  add(staff, new THREE.CylinderGeometry(0.68, 0.68, 1.35, 14), gold, 0, -8.0, 0);
  const studs = new MeshBuf();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    studs.sphere(0.09, Math.cos(a) * 0.56, 7.4, Math.sin(a) * 0.56, 6, 5);
    studs.sphere(0.09, Math.cos(a) * 0.56, -7.4, Math.sin(a) * 0.56, 6, 5);
  }
  add(staff, studs.build(), gold);
  return staff;
}

export function buildBoss() {
  const root = new THREE.Group();
  const hide = pbr({ alb: '#5A3428', metal: 0.12, rough: 0.50, bump: 0.16, rim: 1.18, paint: 0, emi: '#3a180c', emiK: 0.05, rimPower: 2.8, ink: 0.62, gold: 0.72, wrap: 0.48 });
  const face = pbr({ alb: '#8A5640', metal: 0.08, rough: 0.44, bump: 0.14, rim: 1.16, paint: 0, emi: '#4a2010', emiK: 0.06, rimPower: 2.6, ink: 0.58, gold: 0.64, wrap: 0.52 });
  const armor = pbr({ alb: '#3A3E48', metal: 0.90, rough: 0.24, bump: 0.12, rim: 1.28, paint: 5, emi: '#2a1810', emiK: 0.08, rimPower: 2.6, ink: 0.58, gold: 0.92 });
  const gold = pbr({ alb: '#E0B45A', metal: 0.92, rough: 0.24, bump: 0.06, rim: 0.86, paint: 5 });
  const horn = pbr({ alb: '#C4A882', metal: 0.18, rough: 0.42, bump: 0.10, rim: 0.62, emi: '#2a180c', emiK: 0.03 });
  const eye = pbr({ alb: '#FFC233', metal: 0.08, rough: 0.12, emi: '#FFC233', emiK: 2.2, bump: 0 });
  const cloth = pbr({ alb: '#3A1814', metal: 0.08, rough: 0.58, bump: 0.12, rim: 0.62, paint: 2, side: THREE.DoubleSide });

  const p1 = new THREE.Group();
  p1.name = 'BossP1Group';
  const body = new MeshBuf();
  body.addGeo(bullKingTorso(), 0, 2.15, 0);
  body.sphere(1.42, 0, 7.62, 0.22, 24, 16, 1.52, 0.62, 0.92);
  body.sphere(0.92, -0.72, 7.28, 1.18, 16, 12, 1.22, 0.72, 0.78);
  body.sphere(0.92, 0.72, 7.28, 1.18, 16, 12, 1.22, 0.72, 0.78);
  body.addGeo(limbGeometry(1.12, 0.86, 3.05), -3.55, 6.85, 0.18, 0.12, 0, 0.42);
  body.addGeo(limbGeometry(1.12, 0.86, 3.05), 3.55, 6.85, 0.18, 0.12, 0, -0.42);
  body.sphere(0.98, -3.85, 4.05, 0.62, 14, 10, 1.18, 0.88, 1.08);
  body.sphere(0.98, 3.85, 4.05, 0.62, 14, 10, 1.18, 0.88, 1.08);
  body.addGeo(limbGeometry(1.22, 1.02, 3.05), -1.38, 0.55, 0.05);
  body.addGeo(limbGeometry(1.22, 1.02, 3.05), 1.38, 0.55, 0.05);
  body.sphere(1.12, -1.32, 0.42, 0.24, 12, 8, 1.18, 0.52, 1.42);
  body.sphere(1.12, 1.32, 0.42, 0.24, 12, 8, 1.18, 0.52, 1.42);
  add(p1, body.build(), hide);
  add(p1, bullHeadGeometry(2.72), face, 0, 9.88, 1.05);
  const arm = new MeshBuf();
  arm.addGeo(bullKingTorso(), 0, 3.15, 0.08, 0, 0, 0, 1.06, 0.76, 1.02);
  arm.addGeo(plateGeometry(2.85, 2.35, 0.28, 0.28), 0, 6.72, 2.78);
  arm.addGeo(plateGeometry(1.15, 1.85, 0.22, 0.18), -1.15, 6.35, 2.42, 0.08, 0.42, 0.08);
  arm.addGeo(plateGeometry(1.15, 1.85, 0.22, 0.18), 1.15, 6.35, 2.42, 0.08, -0.42, -0.08);
  arm.sphere(0.62, 0, 6.78, 2.88, 12, 8, 1.55, 0.78, 0.42);
  add(p1, arm.build(), armor);
  add(p1, bullHornGeometry(-1, 13.4, 0.28), horn, -2.35, 11.72, 0.18);
  add(p1, bullHornGeometry(1, 13.4, 0.28), horn, 2.35, 11.72, 0.18);
  const seam = pbr({ alb: '#FF6A22', metal: 0.22, rough: 0.28, emi: '#FF6A22', emiK: 0.85, bump: 0 });
  add(p1, new THREE.TorusGeometry(2.55, 0.055, 6, 22), seam, 0, 6.55, 0.18, Math.PI / 2, 0, 0);
  add(p1, plateGeometry(3.15, 1.15, 0.22, 0.16), armor, -3.55, 8.05, 0.42, 0.18, 0.35, 0.22);
  add(p1, plateGeometry(3.15, 1.15, 0.22, 0.16), armor, 3.55, 8.05, 0.42, 0.18, -0.35, -0.22);
  add(p1, new THREE.TorusGeometry(2.42, 0.08, 8, 28), gold, 0, 5.15, 0.12, Math.PI / 2, 0, 0);
  const nose = pbr({ alb: '#2A1612', metal: 0.08, rough: 0.42, bump: 0.06, rim: 0.42 });
  const socket = pbr({ alb: '#1A0E0C', metal: 0.04, rough: 0.55, bump: 0, rim: 0.2 });
  add(p1, new THREE.SphereGeometry(0.92, 16, 12), nose, 0, 8.48, 5.15, 0, 0, 0, 1.52, 0.78, 0.72);
  add(p1, new THREE.TorusGeometry(0.72, 0.10, 8, 22, Math.PI * 1.7), gold, 0, 8.02, 4.12, 0.42, 0, 0);
  add(p1, new THREE.BoxGeometry(1.22, 0.92, 0.14), gold, 0, 6.62, 2.52);
  add(p1, new THREE.SphereGeometry(0.68, 16, 12), socket, -1.16, 9.98, 2.62, 0, 0, 0, 1.22, 0.78, 0.38);
  add(p1, new THREE.SphereGeometry(0.68, 16, 12), socket, 1.16, 9.98, 2.62, 0, 0, 0, 1.22, 0.78, 0.38);
  add(p1, new THREE.SphereGeometry(0.46, 16, 12), eye, -1.18, 10.08, 3.28);
  add(p1, new THREE.SphereGeometry(0.46, 16, 12), eye, 1.18, 10.08, 3.28);
  add(p1, new THREE.SphereGeometry(0.10, 12, 8), pbr({ alb: '#1a1008', rough: 0.28 }), -1.12, 9.94, 3.16);
  add(p1, new THREE.SphereGeometry(0.10, 12, 8), pbr({ alb: '#1a1008', rough: 0.28 }), 1.12, 9.94, 3.16);
  add(p1, new THREE.SphereGeometry(0.58, 14, 10), hide, -1.16, 10.38, 2.42, 0.32, 0, 0, 1.38, 0.30, 0.54);
  add(p1, new THREE.SphereGeometry(0.58, 14, 10), hide, 1.16, 10.38, 2.42, 0.32, 0, 0, 1.38, 0.30, 0.54);
  add(p1, new THREE.SphereGeometry(0.18, 8, 6), pbr({ alb: '#120a08', rough: 0.5 }), -0.32, 8.46, 4.88);
  add(p1, new THREE.SphereGeometry(0.18, 8, 6), pbr({ alb: '#120a08', rough: 0.5 }), 0.32, 8.46, 4.88);
  const skirt = new MeshBuf();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    skirt.box(1.05, 2.4, 0.08, Math.cos(a) * 2.1, 2.6, Math.sin(a) * 1.8, 0.12, -a, 0);
  }
  add(p1, skirt.build(), cloth);
  const staff = ironStaff();
  staff.position.set(3.7, 5.6, 0.55);
  staff.rotation.z = -0.18;
  p1.add(staff);
  const shL = beastHead(-1); shL.position.set(-4.35, 8.25, 0.42); shL.scale.setScalar(0.96); p1.add(shL);
  const shR = beastHead(1); shR.position.set(4.35, 8.25, 0.42); shR.scale.setScalar(0.96); p1.add(shR);
  markKeep(staff); markKeep(shL); markKeep(shR);
  mergeGroup(shL); mergeGroup(shR); mergeGroup(staff); mergeGroup(p1);
  p1.scale.setScalar(1.18);
  root.add(p1);

  const p2 = new THREE.Group();
  p2.visible = false;
  p2.name = 'BossP2Group';
  const hide2 = pbr({ alb: '#6E4032', metal: 0.14, rough: 0.42, bump: 0.16, rim: 1.18, paint: 1, emi: '#ff4500', emiK: 0.08, rimPower: 2.6, ink: 0.68, gold: 0.80, crackK: 0.48, wrap: 0.42 });
  const face2 = pbr({ alb: '#9A6244', metal: 0.08, rough: 0.42, bump: 0.12, rim: 1.10, paint: 0, emi: '#ff6a22', emiK: 0.06, rimPower: 2.6, ink: 0.60, gold: 0.70, crackK: 0.36, wrap: 0.48 });
  const body2 = new MeshBuf();
  body2.addGeo(bullKingTorso(), 0, 2.2, 0);
  body2.sphere(1.38, 0, 7.68, 0.20, 22, 16, 1.46, 0.64, 0.92);
  body2.sphere(0.88, -0.70, 7.32, 1.12, 16, 12, 1.18, 0.70, 0.76);
  body2.sphere(0.88, 0.70, 7.32, 1.12, 16, 12, 1.18, 0.70, 0.76);
  body2.addGeo(limbGeometry(1.05, 0.84, 2.9), -3.42, 6.75, 0.2, 0.08, 0, 0.48);
  body2.addGeo(limbGeometry(1.05, 0.84, 2.9), 3.42, 6.75, 0.2, 0.08, 0, -0.48);
  body2.addGeo(limbGeometry(1.12, 0.94, 2.9), -1.32, 0.55, 0);
  body2.addGeo(limbGeometry(1.12, 0.94, 2.9), 1.32, 0.55, 0);
  add(p2, body2.build(), hide2);
  add(p2, bullHeadGeometry(2.48), face2, 0, 9.78, 0.92);
  const shard = new MeshBuf();
  shard.lathe([[2.0, 0], [2.4, 0.3], [2.2, 1.2]], 0, 4.6, 0.2, 0.2, 0, 0, 16);
  shard.box(1.4, 1.1, 0.16, -1.6, 6.6, 1.6, 0.2, 0.3, 0.1);
  shard.box(1.3, 1.0, 0.16, 1.7, 6.4, 1.5, 0.15, -0.25, -0.1);
  add(p2, shard.build(), armor);
  const horn2 = pbr({ alb: '#E0A040', metal: 0.72, rough: 0.26, emi: '#FF8C2B', emiK: 0.85, bump: 0.06 });
  add(p2, bullHornGeometry(-1, 12.8, 0.26), horn2, -2.05, 11.22, 0.18);
  add(p2, bullHornGeometry(1, 12.8, 0.26), horn2, 2.05, 11.22, 0.18);
  add(p2, plateGeometry(3.05, 1.22, 0.22, 0.16), armor, -3.35, 7.95, 0.38, 0.16, 0.32, 0.20);
  add(p2, plateGeometry(3.05, 1.22, 0.22, 0.16), armor, 3.35, 7.95, 0.38, 0.16, -0.32, -0.20);
  add(p2, new THREE.TorusGeometry(2.35, 0.05, 6, 20), pbr({ alb: '#FF7A28', metal: 0.2, rough: 0.3, emi: '#FF6A22', emiK: 0.72 }), 0, 6.35, 0.16, Math.PI / 2, 0, 0);
  add(p2, new THREE.SphereGeometry(0.64, 16, 12), pbr({ alb: '#1A0C0A', rough: 0.5, bump: 0 }), -1.10, 9.98, 2.52, 0, 0, 0, 1.18, 0.74, 0.36);
  add(p2, new THREE.SphereGeometry(0.64, 16, 12), pbr({ alb: '#1A0C0A', rough: 0.5, bump: 0 }), 1.10, 9.98, 2.52, 0, 0, 0, 1.18, 0.74, 0.36);
  add(p2, new THREE.SphereGeometry(0.44, 16, 12), eye, -1.12, 10.06, 3.18);
  add(p2, new THREE.SphereGeometry(0.44, 16, 12), eye, 1.12, 10.06, 3.18);
  add(p2, new THREE.SphereGeometry(0.09, 10, 8), pbr({ alb: '#1a1008', rough: 0.28 }), -1.06, 9.94, 3.06);
  add(p2, new THREE.SphereGeometry(0.09, 10, 8), pbr({ alb: '#1a1008', rough: 0.28 }), 1.06, 9.94, 3.06);
  add(p2, new THREE.SphereGeometry(0.68, 16, 12), pbr({ alb: '#3A1810', rough: 0.42, bump: 0.05 }), 0, 8.58, 4.42, 0, 0, 0, 1.42, 0.72, 0.54);
  add(p2, new THREE.SphereGeometry(0.16, 8, 6), pbr({ alb: '#120806', rough: 0.5 }), -0.30, 8.42, 4.72);
  add(p2, new THREE.SphereGeometry(0.16, 8, 6), pbr({ alb: '#120806', rough: 0.5 }), 0.30, 8.42, 4.72);
  add(p2, new THREE.TorusGeometry(0.66, 0.09, 8, 20, Math.PI * 1.65), gold, 0, 7.98, 4.02, 0.42, 0, 0);
  const staff2 = ironStaff();
  staff2.position.set(3.75, 5.7, 0.5);
  staff2.rotation.z = -0.18;
  p2.add(staff2);
  const banners = [];
  const flagM = pbr({ alb: '#8A2418', metal: 0.28, rough: 0.48, bump: 0.10, rim: 0.70, paint: 2, emi: '#ff6a22', emiK: 0.16, side: THREE.DoubleSide });
  const bagua = glow({ col: '#ffb703', k: 1.3, soft: 1.15 });
  const fan = [-75, -45, -15, 15, 45, 75];
  for (let i = 0; i < 6; i++) {
    const a = fan[i] * Math.PI / 180;
    const pole = new THREE.Group();
    pole.name = 'Banner_' + i;
    add(pole, new THREE.CylinderGeometry(0.13, 0.13, 8.2, 8), gold, 0, 4.1, 0);
    add(pole, new THREE.ConeGeometry(0.26, 0.9, 6), gold, 0, 8.4, 0);
    const flag = add(pole, new THREE.PlaneGeometry(3.1, 5.8, 8, 12), flagM, 1.6, 5.6, 0);
    add(pole, new THREE.TorusGeometry(0.72, 0.055, 8, 16), bagua, 1.6, 5.6, 0.04);
    add(pole, new THREE.TorusGeometry(0.38, 0.03, 6, 12), gold, 1.6, 5.6, 0.05);
    pole.position.set(Math.sin(a) * 6.6, 5.2, -8.2 - Math.cos(a) * 1.8);
    pole.rotation.z = -a * 0.42;
    pole.rotation.y = a * 0.08;
    markKeep(flag);
    mergeGroup(pole);
    markKeep(pole);
    p2.add(pole);
    banners.push({ pole, flag, a });
  }
  markKeep(staff2);
  mergeGroup(staff2);
  mergeGroup(p2);
  p2.scale.setScalar(1.16);
  root.add(p2);

  const p3 = new THREE.Group();
  p3.visible = false;
  p3.name = 'BossP3WhiteOxGroup';
  const white = pbr({
    alb: '#FFFDF8', metal: 0.03, rough: 0.34, bump: 0.06, rim: 0.70, paint: 6,
    emi: '#fffaf4', emiK: 0.06, sheen: 0.16, rimPower: 3.0, ink: 0.36, gold: 0.28, crackK: 0, wrap: 0.58,
  });
  const hoof = pbr({ alb: '#2A1C16', metal: 0.16, rough: 0.58, bump: 0.12, rim: 0.55, paint: 4 });
  const maneM = glow({ col: '#ffb24a', k: 0.28, soft: 1.55 });
  const bull = new MeshBuf();
  bull.addGeo(oxBodyGeometry(), 0, 10.6, -3.2);
  bull.addGeo(oxNeckGeometry(), 0, 11.4, 7.8);
  bull.addGeo(bullHeadGeometry(3.85), 0, 14.15, 16.2);
  bull.sphere(0.82, -2.75, 13.8, 16.4, 12, 8, 0.52, 1.22, 0.70);
  bull.sphere(0.82, 2.75, 13.8, 16.4, 12, 8, 0.52, 1.22, 0.70);
  bull.addGeo(oxLegGeometry(11.4, 2.05, 1.42), -5.4, 12.0, 6.4, Math.PI + 0.10, 0, 0.06);
  bull.addGeo(oxLegGeometry(11.4, 2.05, 1.42), 5.4, 12.0, 6.4, Math.PI + 0.10, 0, -0.06);
  bull.addGeo(oxLegGeometry(11.6, 2.15, 1.48), -5.2, 12.2, -9.8, Math.PI - 0.06, 0, 0.05);
  bull.addGeo(oxLegGeometry(11.6, 2.15, 1.48), 5.2, 12.2, -9.8, Math.PI - 0.06, 0, -0.05);
  bull.sphere(2.05, -5.2, 10.4, 6.0, 16, 12, 1.12, 0.82, 1.05);
  bull.sphere(2.05, 5.2, 10.4, 6.0, 16, 12, 1.12, 0.82, 1.05);
  bull.sphere(2.15, -5.0, 10.6, -9.4, 16, 12, 1.14, 0.84, 1.08);
  bull.sphere(2.15, 5.0, 10.6, -9.4, 16, 12, 1.14, 0.84, 1.08);
  bull.sphere(0.85, 0, 10.2, -15.4, 14, 10, 0.52, 0.46, 1.45);
  bull.capsule(0.32, 7.4, 0, 7.4, -18.6, 0.85, 0, 0);
  add(p3, bull.build(), white);
  const hooves = new MeshBuf();
  hooves.cyl(1.28, 1.55, 1.05, -5.2, 1.15, 6.6);
  hooves.cyl(1.28, 1.55, 1.05, 5.2, 1.15, 6.6);
  hooves.cyl(1.34, 1.62, 1.05, -5.0, 1.15, -9.4);
  hooves.cyl(1.34, 1.62, 1.05, 5.0, 1.15, -9.4);
  add(p3, hooves.build(), hoof);
  const horn3 = pbr({ alb: '#F0E4CC', metal: 0.16, rough: 0.30, emi: '#FFB703', emiK: 0.04, bump: 0.10, rimPower: 3.2, ink: 0.86, gold: 0.52 });
  add(p3, bullHornGeometry(-1, 17.2, 0.58), horn3, -3.4, 16.8, 15.1);
  add(p3, bullHornGeometry(1, 17.2, 0.58), horn3, 3.4, 16.8, 15.1);
  const socket3 = pbr({ alb: '#3A2A22', metal: 0.04, rough: 0.48, bump: 0, rim: 0.35, ink: 0.7 });
  add(p3, new THREE.SphereGeometry(1.05, 16, 12), socket3, -2.15, 14.55, 19.15, 0, 0, 0, 1.22, 0.78, 0.36);
  add(p3, new THREE.SphereGeometry(1.05, 16, 12), socket3, 2.15, 14.55, 19.15, 0, 0, 0, 1.22, 0.78, 0.36);
  add(p3, new THREE.SphereGeometry(0.78, 18, 14), eye, -2.22, 14.58, 19.95);
  add(p3, new THREE.SphereGeometry(0.78, 18, 14), eye, 2.22, 14.58, 19.95);
  add(p3, new THREE.SphereGeometry(0.20, 12, 8), pbr({ alb: '#2a1808', rough: 0.28 }), -2.10, 14.42, 20.55);
  add(p3, new THREE.SphereGeometry(0.20, 12, 8), pbr({ alb: '#2a1808', rough: 0.28 }), 2.10, 14.42, 20.55);
  add(p3, new THREE.SphereGeometry(0.96, 14, 10), white, -2.18, 15.12, 18.65, 0.28, 0, 0, 1.42, 0.26, 0.48);
  add(p3, new THREE.SphereGeometry(0.96, 14, 10), white, 2.18, 15.12, 18.65, 0.28, 0, 0, 1.42, 0.26, 0.48);
  add(p3, new THREE.SphereGeometry(0.32, 10, 8), pbr({ alb: '#4A2A24', rough: 0.46 }), -0.52, 12.55, 23.85);
  add(p3, new THREE.SphereGeometry(0.32, 10, 8), pbr({ alb: '#4A2A24', rough: 0.46 }), 0.52, 12.55, 23.85);
  add(p3, new THREE.TorusGeometry(0.82, 0.11, 8, 24, Math.PI * 1.5), gold, 0, 11.75, 22.15, 0.38, 0, 0);
  const mane = new MeshBuf();
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const sway = Math.sin(i * 0.85) * 0.72;
    mane.addGeo(maneStripGeometry(7.4 - t * 1.6, 0.92 - t * 0.18), sway, 16.4 - t * 0.18, 14.2 - i * 0.82, -0.42 - t * 0.22, 0, sway * 0.08);
  }
  add(p3, mane.build(), maneM);
  mergeGroup(p3);
  p3.scale.setScalar(1.12);
  root.add(p3);

  root.userData = {
    p1, p2, p3, staff, shL, shR, banners, white,
    mats: [hide, face, armor, gold, horn, eye, cloth, hide2, face2, white],
    phase: 1, hp: 1, maxHp: 1, crackT: 0,
  };
  return root;
}

export const FOE_BUILD = { crow: buildCrow, ox: buildOx, furnace: buildFurnace, lantern: buildLantern };

export function setFoeHit(mesh, k) {
  mesh.traverse(o => {
    if (o.material?.userData?.pbr) o.material.userData.pbr.uHit.value = k;
  });
}

export function setFoeDissolve(mesh, k) {
  mesh.traverse(o => {
    const mat = o.material;
    if (!mat) return;
    if (mat.userData?.pbr?.uDissolve) mat.userData.pbr.uDissolve.value = k;
    if (mat.uniforms?.uK) {
      if (mat.userData.baseK == null) mat.userData.baseK = mat.uniforms.uK.value;
      mat.uniforms.uK.value = mat.userData.baseK * Math.max(0, 1 - k);
    }
  });
}
