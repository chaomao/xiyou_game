import * as THREE from 'three';
import { pbr, glow } from '../gfx/engine.js';
import { MeshBuf } from './mesh.js';

function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.setScalar(s);
  g.add(m); return m;
}

export function buildCrow() {
  const g = new THREE.Group();
  const feather = pbr({ alb: '#8a1c12', metal: 0.08, rough: 0.52, bump: 0.24, rim: 0.75, sheen: 0.45, emi: '#4a1008', emiK: 0.35 });
  const flame = glow({ col: '#ff6a22', k: 2.6, soft: 1.05 });
  const body = new MeshBuf();
  body.sphere(0.26, 0, 0, 0, 14, 10, 0.78, 0.68, 1.35);
  body.cone(0.07, 0.32, 0, 0.02, 0.40, Math.PI / 2, 0, 0);
  body.sphere(0.1, 0, 0.08, 0.28, 10, 8);
  add(g, body.build(), feather);
  const wingL = add(g, new THREE.SphereGeometry(0.42, 10, 8), feather, -0.48, 0.06, -0.02, 0.1, 0, 0.55);
  wingL.scale.set(1.7, 0.12, 0.95);
  const wingR = wingL.clone(); wingR.position.x = 0.48; wingR.rotation.z = -0.55;
  g.add(wingR);
  add(g, new THREE.ConeGeometry(0.08, 0.55, 6), flame, -0.62, -0.02, -0.18, 1.2, 0, 0.8);
  add(g, new THREE.ConeGeometry(0.08, 0.55, 6), flame, 0.62, -0.02, -0.18, 1.2, 0, -0.8);
  add(g, new THREE.SphereGeometry(0.16, 8, 6), flame, 0, -0.02, -0.48);
  add(g, new THREE.ConeGeometry(0.1, 0.7, 6), flame, 0, -0.04, -0.85, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.03, 8, 6), glow({ col: '#ffe08a', k: 2.4 }), -0.06, 0.08, 0.28);
  add(g, new THREE.SphereGeometry(0.03, 8, 6), glow({ col: '#ffe08a', k: 2.4 }), 0.06, 0.08, 0.28);
  g.userData = { wingL, wingR, mats: [feather], hp: 40, r: 0.7, kind: 'crow', score: 120 };
  return g;
}

export function buildOx() {
  const g = new THREE.Group();
  const hide = pbr({ alb: '#3a241c', metal: 0.14, rough: 0.6, bump: 0.26, rim: 0.58, paint: 4 });
  const iron = pbr({ alb: '#4a4038', metal: 0.72, rough: 0.36, bump: 0.14, rim: 0.55, paint: 5 });
  const horn = pbr({ alb: '#c9b48a', metal: 0.28, rough: 0.38, bump: 0.1, rim: 0.48 });
  const body = new MeshBuf();
  body.capsule(0.34, 0.58, 0, 0.92, 0);
  body.sphere(0.30, 0, 1.44, 0.06, 14, 12, 1.08, 0.95, 1.05);
  body.sphere(0.16, 0, 1.32, 0.28, 12, 10, 1.2, 0.7, 1.3);
  body.capsule(0.1, 0.34, -0.40, 1.06, 0, 0, 0, 0.5);
  body.capsule(0.1, 0.34, 0.40, 1.06, 0, 0, 0, -0.5);
  body.capsule(0.12, 0.36, -0.14, 0.42, 0);
  body.capsule(0.12, 0.36, 0.14, 0.42, 0);
  add(g, body.build(), hide);
  add(g, new THREE.ConeGeometry(0.055, 0.42, 8), horn, -0.18, 1.68, 0.02, 0.15, 0, 0.55);
  add(g, new THREE.ConeGeometry(0.055, 0.42, 8), horn, 0.18, 1.68, 0.02, 0.15, 0, -0.55);
  add(g, new THREE.SphereGeometry(0.035, 8, 6), glow({ col: '#ffb703', k: 2.2 }), -0.08, 1.48, 0.28);
  add(g, new THREE.SphereGeometry(0.035, 8, 6), glow({ col: '#ffb703', k: 2.2 }), 0.08, 1.48, 0.28);
  const axe = new THREE.Group();
  add(axe, new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), iron);
  add(axe, new THREE.BoxGeometry(0.48, 0.30, 0.06), iron, 0.18, 0.46, 0);
  add(axe, new THREE.ConeGeometry(0.08, 0.22, 6), iron, 0.42, 0.46, 0, 0, 0, -Math.PI / 2);
  axe.position.set(0.42, 1.35, 0.12);
  axe.rotation.z = -0.9;
  g.add(axe);
  add(g, new THREE.SphereGeometry(0.16, 8, 6), glow({ col: '#ff6b00', k: 1.8 }), 0.62, 1.85, 0.1);
  g.userData = { axe, mats: [hide, iron, horn], hp: 180, r: 1.15, kind: 'ox', score: 450 };
  return g;
}

export function buildFurnace() {
  const g = new THREE.Group();
  const bronze = pbr({ alb: '#8a5a28', metal: 0.82, rough: 0.32, bump: 0.18, rim: 0.65, paint: 5, emi: '#ff4a10', emiK: 0.4 });
  const fire = glow({ col: '#ff7a22', k: 3.0, soft: 1.0 });
  const body = new MeshBuf();
  body.lathe([[0.42, 0], [0.88, 0.12], [0.98, 0.72], [0.72, 1.18], [0.82, 1.32], [0.38, 1.40]], 0, 0, 0, 0, 0, 0, 20);
  body.torus(0.84, 0.06, 0, 1.22, 0, Math.PI / 2, 0, 0);
  body.torus(0.7, 0.04, 0, 0.55, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    body.box(0.08, 0.18, 0.04, Math.cos(a) * 0.9, 0.7, Math.sin(a) * 0.9, 0, -a, 0);
  }
  add(g, body.build(), bronze);
  add(g, new THREE.SphereGeometry(0.30, 12, 10), fire, 0, 1.18, 0);
  add(g, new THREE.TorusGeometry(1.15, 0.05, 8, 28), glow({ col: '#ff6a22', k: 1.8 }), 0, 0.35, 0, Math.PI / 2, 0, 0);
  add(g, new THREE.TorusGeometry(0.95, 0.04, 8, 24), glow({ col: '#ffb703', k: 1.6 }), 0, 0.85, 0, Math.PI / 2.2, 0, 0);
  add(g, new THREE.SphereGeometry(0.08, 8, 6), glow({ col: '#ff2a2a', k: 2.6 }), 0, 1.05, 0.92);
  g.userData = { mats: [bronze], hp: 460, r: 1.3, kind: 'furnace', score: 1500 };
  return g;
}

export function buildLantern() {
  const g = new THREE.Group();
  const paper = pbr({ alb: '#c4281c', metal: 0.05, rough: 0.42, bump: 0.1, rim: 0.85, sheen: 0.55, emi: '#ff3a18', emiK: 1.05, alpha: 0.78, wrap: 0.55 });
  const gold = pbr({ alb: '#d4a24a', metal: 0.82, rough: 0.28, bump: 0.08, rim: 0.58, paint: 5 });
  const body = add(g, new THREE.SphereGeometry(0.44, 16, 12), paper);
  body.scale.set(0.82, 1.18, 0.82);
  add(g, new THREE.CylinderGeometry(0.16, 0.22, 0.1, 12), gold, 0, 0.52, 0);
  add(g, new THREE.CylinderGeometry(0.16, 0.22, 0.1, 12), gold, 0, -0.52, 0);
  add(g, new THREE.TorusGeometry(0.2, 0.02, 8, 16), gold, 0, 0.62, 0, Math.PI / 2, 0, 0);
  add(g, new THREE.SphereGeometry(0.13, 10, 8), glow({ col: '#ffcc66', k: 2.6 }), 0, 0, 0);
  const silk = pbr({ alb: '#7a1020', metal: 0.05, rough: 0.55, rim: 0.7, sheen: 0.4, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const tassel = add(g, new THREE.PlaneGeometry(0.08, 0.7, 1, 4), silk, Math.cos(i * 1.3) * 0.28, -0.85, Math.sin(i * 1.3) * 0.18);
    tassel.rotation.z = (i - 2) * 0.08;
  }
  g.userData = { mats: [paper, gold], hp: 140, r: 0.7, kind: 'lantern', score: 380 };
  return g;
}

function beastHead(side) {
  const g = new THREE.Group();
  const copper = pbr({ alb: '#b56a32', metal: 0.8, rough: 0.3, bump: 0.16, rim: 0.68, paint: 5, emi: '#4a1808', emiK: 0.22 });
  const horn = pbr({ alb: '#d8c49a', metal: 0.32, rough: 0.34, bump: 0.08, rim: 0.5 });
  const b = new MeshBuf();
  b.sphere(1.35, 0, 0, 0, 14, 12, 1.25, 0.85, 1.05);
  b.sphere(0.72, side * 0.15, -0.15, 0.85, 12, 10, 1.1, 0.75, 1.2);
  b.sphere(0.28, side * 0.1, -0.35, 1.35, 10, 8, 1.2, 0.7, 1.1);
  add(g, b.build(), copper);
  add(g, new THREE.ConeGeometry(0.18, 0.85, 8), horn, side * 0.55, 0.85, 0.15, 0.2, 0, side * 0.7);
  add(g, new THREE.ConeGeometry(0.16, 0.7, 8), horn, side * -0.15, 0.95, -0.1, -0.3, 0, side * 0.2);
  add(g, new THREE.SphereGeometry(0.12, 8, 6), glow({ col: '#ffb703', k: 2.4 }), side * 0.28, 0.15, 0.95);
  g.userData = { mats: [copper, horn], hp: 2800, max: 2800, r: 1.9, kind: 'shoulder', cracked: false };
  return g;
}

export function buildBoss() {
  const root = new THREE.Group();
  const hide = pbr({ alb: '#3a2218', metal: 0.2, rough: 0.52, bump: 0.26, rim: 0.65, paint: 4 });
  const armor = pbr({ alb: '#5a3424', metal: 0.74, rough: 0.32, bump: 0.16, rim: 0.65, paint: 5, emi: '#3a1008', emiK: 0.18 });
  const gold = pbr({ alb: '#c89b3c', metal: 0.86, rough: 0.24, bump: 0.1, rim: 0.7, paint: 5 });
  const horn = pbr({ alb: '#d8c49a', metal: 0.3, rough: 0.34, bump: 0.08, rim: 0.52 });
  const eye = pbr({ alb: '#ffcc44', metal: 0.1, rough: 0.18, emi: '#ffb703', emiK: 2.8, bump: 0 });
  const cloth = pbr({ alb: '#7a1c14', metal: 0.08, rough: 0.58, bump: 0.12, rim: 0.52, paint: 2 });

  const p1 = new THREE.Group();
  const body = new MeshBuf();
  body.capsule(2.3, 3.8, 0, 5.6, 0);
  body.sphere(2.15, 0, 9.0, 0.25, 18, 14, 1.08, 0.95, 1.08);
  body.sphere(1.15, 0, 8.15, 1.7, 14, 10, 1.15, 0.72, 1.35);
  body.capsule(0.75, 2.4, -2.9, 6.0, 0.15, 0, 0, 0.42);
  body.capsule(0.75, 2.4, 2.9, 6.0, 0.15, 0, 0, -0.42);
  body.capsule(0.9, 2.6, -1.15, 2.3, 0);
  body.capsule(0.9, 2.6, 1.15, 2.3, 0);
  add(p1, body.build(), hide);
  const arm = new MeshBuf();
  arm.lathe([[2.3, 0], [2.8, 0.4], [2.9, 2.4], [2.45, 3.9], [1.7, 4.5]], 0, 3.6, 0, 0, 0, 0, 22);
  arm.torus(2.5, 0.12, 0, 5.4, 0, Math.PI / 2, 0, 0);
  add(p1, arm.build(), armor);
  add(p1, new THREE.ConeGeometry(0.42, 2.6, 10), horn, -1.2, 11.0, 0.1, 0.12, 0, 0.48);
  add(p1, new THREE.ConeGeometry(0.42, 2.6, 10), horn, 1.2, 11.0, 0.1, 0.12, 0, -0.48);
  add(p1, new THREE.SphereGeometry(0.30, 10, 8), eye, -0.58, 9.15, 1.85);
  add(p1, new THREE.SphereGeometry(0.30, 10, 8), eye, 0.58, 9.15, 1.85);
  const staff = new THREE.Group();
  add(staff, new THREE.CylinderGeometry(0.2, 0.22, 13.5, 12), gold);
  add(staff, new THREE.CylinderGeometry(0.36, 0.36, 0.55, 12), gold, 0, 6.3, 0);
  add(staff, new THREE.CylinderGeometry(0.36, 0.36, 0.55, 12), gold, 0, -6.3, 0);
  staff.position.set(3.5, 6.0, 0.7);
  staff.rotation.z = -0.28;
  p1.add(staff);
  const shL = beastHead(-1);   shL.position.set(-3.6, 8.2, 0.35); shL.scale.setScalar(1.25); p1.add(shL);
  const shR = beastHead(1); shR.position.set(3.6, 8.2, 0.35); shR.scale.setScalar(1.25); p1.add(shR);
  const mount = new MeshBuf();
  mount.sphere(2.6, 0, 0.7, 0.4, 16, 12, 1.45, 0.62, 1.9);
  mount.sphere(1.3, 0, 1.3, 3.2, 12, 10, 1.1, 0.8, 1.3);
  add(p1, mount.build(), pbr({ alb: '#2a4a58', metal: 0.22, rough: 0.38, bump: 0.18, rim: 0.75, emi: '#123040', emiK: 0.35 }));
  add(p1, new THREE.SphereGeometry(0.18, 8, 6), glow({ col: '#7dd3fc', k: 2.0 }), -0.45, 1.5, 4.2);
  add(p1, new THREE.SphereGeometry(0.18, 8, 6), glow({ col: '#ffb703', k: 2.0 }), 0.45, 1.5, 4.2);
  root.add(p1);

  const p2 = new THREE.Group();
  p2.visible = false;
  const hide2 = pbr({ alb: '#4a180c', metal: 0.24, rough: 0.4, bump: 0.28, rim: 0.8, paint: 1, emi: '#ff4500', emiK: 0.5 });
  const body2 = new MeshBuf();
  body2.capsule(2.5, 4.0, 0, 5.9, 0);
  body2.sphere(2.3, 0, 9.6, 0.25, 18, 14);
  body2.sphere(1.2, 0, 8.6, 1.85, 14, 10, 1.15, 0.7, 1.35);
  body2.capsule(0.85, 2.6, -3.1, 6.3, 0.2, 0, 0, 0.48);
  body2.capsule(0.85, 2.6, 3.1, 6.3, 0.2, 0, 0, -0.48);
  add(p2, body2.build(), hide2);
  const horn2 = pbr({ alb: '#ffb703', metal: 0.72, rough: 0.2, emi: '#ff8c2b', emiK: 1.7, bump: 0.06 });
  add(p2, new THREE.ConeGeometry(0.55, 4.0, 10), horn2, -1.4, 12.4, 0, 0.08, 0, 0.42);
  add(p2, new THREE.ConeGeometry(0.55, 4.0, 10), horn2, 1.4, 12.4, 0, 0.08, 0, -0.42);
  add(p2, new THREE.SphereGeometry(0.34, 10, 8), eye, -0.62, 9.7, 2.0);
  add(p2, new THREE.SphereGeometry(0.34, 10, 8), eye, 0.62, 9.7, 2.0);
  const banners = [];
  const flagM = pbr({ alb: '#9a2010', metal: 0.12, rough: 0.48, bump: 0.1, rim: 0.75, paint: 2, emi: '#ff4500', emiK: 0.85, side: THREE.DoubleSide });
  const bagua = glow({ col: '#ffb703', k: 2.2, soft: 1.1 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pole = new THREE.Group();
    add(pole, new THREE.CylinderGeometry(0.09, 0.09, 8.2, 8), gold, 0, 4.0, 0);
    const flag = add(pole, new THREE.PlaneGeometry(2.6, 4.0, 8, 10), flagM, 1.3, 5.8, 0);
    add(pole, new THREE.TorusGeometry(0.55, 0.05, 8, 16), bagua, 1.3, 5.8, 0.04);
    pole.position.set(Math.cos(a) * 4.8, 4.4, Math.sin(a) * 4.8);
    pole.rotation.y = -a;
    p2.add(pole);
    banners.push({ pole, flag, a });
  }
  root.add(p2);

  const p3 = new THREE.Group();
  p3.visible = false;
  const white = pbr({ alb: '#f2ebe3', metal: 0.08, rough: 0.5, bump: 0.36, rim: 1.05, paint: 1, emi: '#ff6a22', emiK: 0.55, sheen: 0.28 });
  const mane = glow({ col: '#ff5a18', k: 2.3, soft: 1.1 });
  const bull = new MeshBuf();
  bull.sphere(7.2, 0, 7.2, 0, 22, 16, 1.2, 0.92, 1.85);
  bull.sphere(4.6, 0, 9.6, 11.2, 18, 14, 1.08, 0.98, 1.15);
  bull.sphere(2.2, 0, 8.2, 15.2, 14, 10, 1.15, 0.75, 1.35);
  bull.capsule(1.8, 4.6, -3.8, 2.6, 5.2, 0.35, 0, 0);
  bull.capsule(1.8, 4.6, 3.8, 2.6, 5.2, 0.35, 0, 0);
  bull.capsule(1.8, 4.6, -3.6, 2.6, -6.2, -0.35, 0, 0);
  bull.capsule(1.8, 4.6, 3.6, 2.6, -6.2, -0.35, 0, 0);
  add(p3, bull.build(), white);
  const horn3 = pbr({ alb: '#3a2218', metal: 0.35, rough: 0.32, emi: '#ff4500', emiK: 0.7, bump: 0.1 });
  add(p3, new THREE.ConeGeometry(1.05, 8.2, 12), horn3, -2.6, 14.0, 12.0, 0.55, 0, 0.55);
  add(p3, new THREE.ConeGeometry(1.05, 8.2, 12), horn3, 2.6, 14.0, 12.0, 0.55, 0, -0.55);
  add(p3, new THREE.SphereGeometry(0.62, 10, 8), eye, -1.35, 10.2, 15.4);
  add(p3, new THREE.SphereGeometry(0.62, 10, 8), eye, 1.35, 10.2, 15.4);
  for (let i = 0; i < 14; i++) add(p3, new THREE.SphereGeometry(1.25 - i * 0.04, 10, 8), mane, Math.sin(i) * 0.4, 12.2 - i * 0.12, 8.2 - i * 0.85);
  p3.scale.setScalar(1.72);
  root.add(p3);

  root.userData = {
    p1, p2, p3, staff, shL, shR, banners,
    mats: [hide, armor, gold, horn, eye, cloth, hide2, white],
    phase: 1, hp: 1, maxHp: 1,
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
