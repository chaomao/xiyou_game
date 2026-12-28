import * as THREE from 'three';
import { FOE_BUILD } from './foes.js';
import { prepareSmooth, mergeIndexed } from './mesh.js';

const CAP = { crow: 64, ox: 20, furnace: 8, lantern: 16 };
const SCALE = { crow: 1.55, ox: 1.35, furnace: 1.22, lantern: 1.45 };

export const FOE_STATS = {
  crow: { hp: 40, r: 0.85, score: 120 },
  ox: { hp: 180, r: 1.35, score: 450 },
  furnace: { hp: 460, r: 1.45, score: 1500 },
  lantern: { hp: 140, r: 0.9, score: 380 },
};

function mergeGeos(geos) {
  if (geos.length === 1) return geos[0];
  return mergeIndexed(geos);
}

function bake(kind) {
  const proto = FOE_BUILD[kind]();
  proto.updateMatrixWorld(true);
  const parts = [];
  const buckets = new Map();
  proto.traverse(o => {
    if (!o.isMesh) return;
    const geo = prepareSmooth(o.geometry.clone());
    geo.applyMatrix4(o.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [] });
    buckets.get(key).geos.push(geo);
  });
  for (const bucket of buckets.values()) {
    parts.push({ geo: mergeGeos(bucket.geos), mat: bucket.mat });
  }
  return parts;
}

export function createFoeBatch(scene) {
  const dummy = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const kinds = {};

  for (const kind of Object.keys(CAP)) {
    const n = CAP[kind];
    const meshes = bake(kind).map(part => {
      const geo = part.geo;
      if (part.mat.defines?.USE_FOE_FX) {
        geo.setAttribute('iHit', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
        geo.setAttribute('iDiss', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      }
      const mesh = new THREE.InstancedMesh(geo, part.mat, n);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden);
      scene.add(mesh);
      return mesh;
    });
    kinds[kind] = { meshes, slots: new Array(n).fill(null), scale: SCALE[kind] };
  }

  function alloc(foe) {
    const pack = kinds[foe.kind];
    const i = pack.slots.indexOf(null);
    if (i < 0) return -1;
    pack.slots[i] = foe;
    foe.slot = i;
    return i;
  }

  function release(foe) {
    const pack = kinds[foe.kind];
    if (!pack || foe.slot == null || foe.slot < 0) return;
    pack.slots[foe.slot] = null;
    for (const mesh of pack.meshes) {
      mesh.setMatrixAt(foe.slot, hidden);
      mesh.instanceMatrix.needsUpdate = true;
    }
    foe.slot = -1;
  }

  function sync() {
    for (const kind of Object.keys(kinds)) {
      const pack = kinds[kind];
      let live = 0;
      for (let i = 0; i < pack.slots.length; i++) {
        const f = pack.slots[i];
        if (!f) continue;
        dummy.position.copy(f.mesh.position);
        dummy.quaternion.copy(f.mesh.quaternion);
        dummy.rotation.copy(f.mesh.rotation);
        const fade = f.dying > 0 ? Math.max(0.2, Math.min(1, f.dying * 2)) : 1;
        dummy.scale.setScalar(pack.scale * fade);
        dummy.updateMatrix();
        const hit = f.hit || 0;
        const diss = f.dissolve || 0;
        for (const mesh of pack.meshes) {
          mesh.setMatrixAt(live, dummy.matrix);
          const h = mesh.geometry.getAttribute('iHit');
          const d = mesh.geometry.getAttribute('iDiss');
          if (h) { h.setX(live, hit); h.needsUpdate = true; }
          if (d) { d.setX(live, diss); d.needsUpdate = true; }
        }
        live++;
      }
      for (const mesh of pack.meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = live > 0;
        mesh.count = live;
      }
    }
  }

  function clear() {
    for (const kind of Object.keys(kinds)) {
      const pack = kinds[kind];
      pack.slots.fill(null);
      for (const mesh of pack.meshes) {
        for (let i = 0; i < pack.slots.length; i++) mesh.setMatrixAt(i, hidden);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.count = 0;
        mesh.visible = false;
      }
    }
  }

  return { alloc, release, sync, clear };
}
