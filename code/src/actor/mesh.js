import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function weldByPosition(geo, eps = 1e-4) {
  // BoxGeometry 等带索引网格必须先展开成三角汤，否则会按顶点存储顺序乱连，拉出横贯画面的巨三角。
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position');
  const uv = src.getAttribute('uv');
  const inv = 1 / eps;
  const map = new Map();
  const p = [], u = [], ix = [];
  const keyOf = (x, y, z) => `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = keyOf(x, y, z);
    let idx = map.get(key);
    if (idx == null) {
      idx = p.length / 3;
      map.set(key, idx);
      p.push(x, y, z);
      if (uv) u.push(uv.getX(i), uv.getY(i)); else u.push(0, 0);
    }
    ix.push(idx);
  }
  if (src !== geo) src.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  out.setIndex(ix);
  out.computeVertexNormals();
  return out;
}

export function prepareSmooth(geo) {
  let g = geo;
  if (!g.index && g.attributes.position && g.attributes.position.count >= 3) {
    const welded = weldByPosition(g);
    g.dispose();
    g = welded;
  } else if (!g.attributes.normal) {
    g = g.clone();
    g.computeVertexNormals();
  }
  return g;
}

export function mergeIndexed(geos) {
  let vCount = 0, iCount = 0;
  for (const g of geos) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const ix = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos[(vo + i) * 3] = p.getX(i);
      pos[(vo + i) * 3 + 1] = p.getY(i);
      pos[(vo + i) * 3 + 2] = p.getZ(i);
      if (n) {
        nrm[(vo + i) * 3] = n.getX(i);
        nrm[(vo + i) * 3 + 1] = n.getY(i);
        nrm[(vo + i) * 3 + 2] = n.getZ(i);
      }
      if (u) {
        uv[(vo + i) * 2] = u.getX(i);
        uv[(vo + i) * 2 + 1] = u.getY(i);
      }
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) ix[io++] = vo + g.index.getX(i);
    } else {
      for (let i = 0; i < p.count; i++) ix[io++] = vo + i;
    }
    vo += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(ix, 1));
  out.computeBoundingSphere();
  return out;
}

export class MeshBuf {
  constructor() {
    this.p = []; this.n = []; this.u = []; this.c = []; this.ix = [];
  }
  addGeo(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, col = null) {
    const src = geo;
    geo = prepareSmooth(geo.clone());
    if (!geo.attributes.normal) geo.computeVertexNormals();
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const base = this.p.length / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(_m);
    const v = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(_m);
      nn.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z);
      this.n.push(nn.x, nn.y, nn.z);
      if (uv) this.u.push(uv.getX(i), uv.getY(i)); else this.u.push(0, 0);
      if (col) this.c.push(col[0], col[1], col[2]); else this.c.push(1, 1, 1);
    }
    const flip = sx * sy * sz < 0;
    if (geo.index) {
      for (let i = 0; i < geo.index.count; i += 3) {
        const a = base + geo.index.getX(i);
        const b = base + geo.index.getX(i + 1);
        const c = base + geo.index.getX(i + 2);
        if (flip) this.ix.push(a, c, b); else this.ix.push(a, b, c);
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        if (flip) this.ix.push(base + i, base + i + 2, base + i + 1);
        else this.ix.push(base + i, base + i + 1, base + i + 2);
      }
    }
    if (geo !== src) geo.dispose();
    return this;
  }
  sphere(r, x, y, z, ws = 12, hs = 8, sx = 1, sy = 1, sz = 1, col) {
    return this.addGeo(new THREE.SphereGeometry(r, Math.max(ws, 10), Math.max(hs, 8)), x, y, z, 0, 0, 0, sx, sy, sz, col);
  }
  capsule(r, len, x, y, z, rx = 0, ry = 0, rz = 0, col) {
    return this.addGeo(new THREE.CapsuleGeometry(r, len, 4, 10), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  cyl(rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16, col) {
    return this.addGeo(new THREE.CylinderGeometry(rt, rb, h, seg, 1, false), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  cone(r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12, col) {
    return this.addGeo(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, col) {
    return this.addGeo(new THREE.BoxGeometry(w, h, d, 2, 2, 2), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  torus(r, t, x, y, z, rx = 0, ry = 0, rz = 0, col) {
    return this.addGeo(new THREE.TorusGeometry(r, t, 10, 22), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  lathe(pts, x, y, z, rx = 0, ry = 0, rz = 0, seg = 20, col) {
    const v = pts.map(p => new THREE.Vector2(p[0], p[1]));
    return this.addGeo(new THREE.LatheGeometry(v, seg), x, y, z, rx, ry, rz, 1, 1, 1, col);
  }
  build(vertexColors = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    return g;
  }
}

export function limbGeometry(r0, r1, len, seg = 16) {
  const pts = [
    [r0 * 0.55, 0],
    [r0 * 0.92, len * 0.06],
    [r0, len * 0.16],
    [r0 * 0.96, len * 0.34],
    [(r0 + r1) * 0.50, len * 0.52],
    [r1 * 1.08, len * 0.70],
    [r1, len * 0.88],
    [r1 * 0.92, len],
    [r1 * 0.48, len + r1 * 0.28],
  ];
  return sculptLimb(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), 0.10);
}

export function torsoGeometry(chest, waist, hip, h, seg = 28) {
  const pts = [
    [hip * 0.72, 0],
    [hip, h * 0.08],
    [waist * 1.04, h * 0.28],
    [waist, h * 0.42],
    [chest * 0.96, h * 0.62],
    [chest, h * 0.78],
    [chest * 0.78, h * 0.92],
    [chest * 0.52, h],
  ];
  return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
}

export function humanoidTorso(chest, waist, hip, h, depth = 0.70, seg = 18) {
  const geo = torsoGeometry(chest, waist, hip, h, seg);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    let z = p.getZ(i) * depth;
    const t = THREE.MathUtils.clamp(y / h, 0, 1);
    const chestBand = Math.exp(-Math.pow((t - 0.70) * 4.2, 2));
    const belly = Math.exp(-Math.pow((t - 0.38) * 5.0, 2));
    if (z > 0) z += chest * 0.22 * chestBand + waist * 0.10 * belly;
    if (z < 0) z -= chest * 0.06 * chestBand;
    const shoulder = Math.exp(-Math.pow((t - 0.86) * 7.0, 2));
    p.setXYZ(i, x * (1 + shoulder * 0.08), y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function sculptLimb(geo, bulge = 0.12) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < p.count; i++) {
    minY = Math.min(minY, p.getY(i));
    maxY = Math.max(maxY, p.getY(i));
  }
  const span = Math.max(1e-4, maxY - minY);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = (v.y - minY) / span;
    const muscle = Math.sin(t * Math.PI) * bulge;
    const k = 1 + muscle;
    v.x *= k;
    v.z *= k * 0.92;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function bootGeometry(len = 0.22, r = 0.048) {
  const pts = [
    [r * 0.72, 0],
    [r, len * 0.18],
    [r * 1.08, len * 0.42],
    [r * 0.92, len * 0.72],
    [r * 0.70, len],
  ];
  const geo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const z = p.getZ(i);
    if (z > 0) p.setZ(i, z * 1.35 + (1 - y / len) * r * 0.55);
  }
  geo.computeVertexNormals();
  return geo;
}

export function plateGeometry(w, h, thick = 0.022, curve = 0.05) {
  const g = new THREE.BoxGeometry(w, h, thick, 4, 4, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const nx = x / (w * 0.5);
    p.setZ(i, z + curve * (1 - nx * nx) * (0.55 + 0.45 * Math.cos(y / h * Math.PI)));
  }
  g.computeVertexNormals();
  return g;
}

export function bullHeadGeometry(s = 1) {
  const b = new MeshBuf();
  const r = 1.08 * s;
  const skull = new THREE.SphereGeometry(r, 24, 18);
  const p = skull.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = THREE.MathUtils.clamp(v.y / r, -1, 1);
    v.x *= 1.22;
    v.y *= 0.90;
    if (v.z < 0) v.z *= 0.70;
    if (v.z > 0 && ny > 0.00 && ny < 0.56) {
      const band = Math.max(0, 1 - Math.abs(ny - 0.26) / 0.28);
      v.z += r * 0.26 * band;
      v.y -= r * 0.06 * band;
    }
    for (const side of [-1, 1]) {
      const dx = (v.x - side * r * 0.52) / (r * 0.32);
      const dy = (v.y - r * 0.14) / (r * 0.24);
      const dz = (v.z - r * 0.82) / (r * 0.28);
      const d = Math.hypot(dx, dy, dz);
      if (d < 1 && v.z > 0) {
        const k = (1 - d) * (1 - d);
        v.z -= r * 0.42 * k;
        v.x += side * r * 0.05 * k;
        v.y -= r * 0.04 * k;
      }
    }
    if (ny < -0.08) {
      const t = (-0.08 - ny) / 0.92;
      v.x *= 1 - 0.28 * t;
      if (v.z > 0) v.z *= 1 - 0.10 * t;
    }
    if (v.z > r * 0.22 && ny < 0.04 && Math.abs(v.x) < r * 0.52) {
      v.z += r * 0.34;
      v.y -= r * 0.04;
    }
    if (v.y > r * 0.42) v.y *= 0.92;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  skull.computeVertexNormals();
  b.addGeo(skull, 0, 0.04 * s, 0);
  b.sphere(0.70 * s, 0, -0.28 * s, 1.28 * s, 16, 12, 1.48, 0.78, 1.28);
  b.sphere(0.58 * s, 0, -0.36 * s, 1.88 * s, 14, 10, 1.62, 0.74, 1.12);
  b.sphere(0.48 * s, 0, -0.34 * s, 2.32 * s, 12, 10, 1.72, 0.76, 0.72);
  b.sphere(0.40 * s, 0, -0.78 * s, 0.86 * s, 18, 12, 1.28, 0.42, 1.12);
  b.sphere(0.28 * s, -1.12 * s, 0.18 * s, -0.10 * s, 16, 12, 0.26, 1.22, 0.72);
  b.sphere(0.28 * s, 1.12 * s, 0.18 * s, -0.10 * s, 16, 12, 0.26, 1.22, 0.72);
  b.sphere(0.22 * s, -0.52 * s, 0.42 * s, 0.82 * s, 14, 10, 1.48, 0.34, 0.54);
  b.sphere(0.22 * s, 0.52 * s, 0.42 * s, 0.82 * s, 14, 10, 1.48, 0.34, 0.54);
  b.sphere(0.18 * s, -0.64 * s, -0.02 * s, 0.66 * s, 14, 10, 1.18, 0.68, 0.72);
  b.sphere(0.18 * s, 0.64 * s, -0.02 * s, 0.66 * s, 14, 10, 1.18, 0.68, 0.72);
  return b.build();
}

export function cloudLobeGeometry(seed = 1) {
  const raw = new THREE.IcosahedronGeometry(1, 1);
  const g = weldByPosition(raw);
  raw.dispose();
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n1 = Math.sin(v.x * 2.4 + seed) * Math.cos(v.y * 2.1 + seed * 1.7) * Math.sin(v.z * 2.6);
    const n2 = Math.sin(v.x * 5.1 - v.z * 3.4 + seed * 2.2) * 0.45;
    const n3 = Math.sin((v.x + v.y) * 8.2 + seed) * 0.18;
    const n4 = Math.sin(v.x * 11.0 + v.z * 7.4 - seed) * 0.08;
    const k = 1 + n1 * 0.16 + n2 * 0.07 + n3 * 0.035 + n4 * 0.02;
    v.multiplyScalar(k);
    v.y *= 0.84;
    if (v.y < 0) v.y *= 0.78;
    v.x *= 1.06 + n2 * 0.03;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function cloudLobeLite(seed = 1) {
  const raw = new THREE.IcosahedronGeometry(1, 1);
  const g = weldByPosition(raw);
  raw.dispose();
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n1 = Math.sin(v.x * 2.4 + seed) * Math.cos(v.y * 2.1 + seed * 1.7) * Math.sin(v.z * 2.6);
    const n2 = Math.sin(v.x * 5.1 - v.z * 3.4 + seed * 2.2) * 0.45;
    const k = 1 + n1 * 0.18 + n2 * 0.08;
    v.multiplyScalar(k);
    v.y *= 0.86;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function cloudClusterGeometry(seed = 1) {
  const b = new MeshBuf();
  const lobes = [
    [0.00, 0.00, 0.00, 1.28, 0.82, 1.18, seed],
    [0.58, 0.08, 0.16, 0.70, 0.50, 0.64, seed + 1.3],
    [-0.54, 0.06, 0.10, 0.66, 0.48, 0.60, seed + 2.1],
    [0.12, 0.16, -0.42, 0.58, 0.44, 0.54, seed + 3.4],
    [-0.10, 0.18, 0.38, 0.52, 0.40, 0.50, seed + 4.2],
  ];
  for (const [x, y, z, sx, sy, sz, s] of lobes) {
    b.addGeo(cloudLobeLite(s), x, y, z, 0, s * 0.35, 0, sx, sy, sz);
  }
  return b.build();
}

export function bullKingTorso() {
  const geo = humanoidTorso(3.18, 1.72, 2.08, 5.85, 0.74, 40);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = THREE.MathUtils.clamp(y / 5.55, 0, 1);
    const chest = Math.exp(-Math.pow((t - 0.74) * 4.6, 2));
    const pec = Math.exp(-Math.pow((t - 0.68) * 6.2, 2));
    const belly = Math.exp(-Math.pow((t - 0.36) * 5.4, 2));
    const waist = Math.exp(-Math.pow((t - 0.48) * 7.0, 2));
    let x = p.getX(i) * (1.08 + chest * 0.14 - waist * 0.10);
    let z = p.getZ(i);
    if (z > 0) {
      z += 0.42 * chest + 0.22 * pec + 0.12 * belly;
      const side = Math.abs(p.getX(i)) / 3.2;
      if (side < 0.55) z += 0.18 * pec * (1 - side);
    }
    if (z < 0) z -= 0.10 * chest;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function maneStripGeometry(len = 7.2, wid = 0.85) {
  const rows = 10;
  const p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const w = wid * (1 - t * 0.72) * (0.72 + 0.28 * Math.sin(t * Math.PI));
    const y = -t * len;
    const z = -t * t * len * 0.22;
    p.push(-w, y, z, 0, y, z + 0.04, w, y, z);
    n.push(0, 0.15, 1, 0, 0.2, 1, 0, 0.15, 1);
    u.push(0, t, 0.5, t, 1, t);
    if (i < rows) {
      const a = i * 3;
      ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function oxBodyGeometry() {
  const geo = new THREE.SphereGeometry(1, 28, 20);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const along = THREE.MathUtils.clamp(v.z * 0.5 + 0.5, 0, 1);
    const chest = Math.exp(-Math.pow((along - 0.78) * 3.6, 2));
    const shoulder = Math.exp(-Math.pow((along - 0.64) * 4.4, 2));
    const rump = Math.exp(-Math.pow((along - 0.18) * 3.4, 2));
    const waist = Math.exp(-Math.pow((along - 0.42) * 4.8, 2));
    let x = v.x * (7.4 + chest * 1.55 + shoulder * 1.35 + rump * 0.82 - waist * 0.55);
    let y = v.y * (5.2 + shoulder * 1.72 + rump * 0.64);
    let z = v.z * 15.6;
    if (y < 0) y *= 0.62 + waist * 0.10;
    const ridge = Math.exp(-v.x * v.x * 2.6) * Math.max(0, v.y) * (0.72 + shoulder * 1.05);
    y += ridge * 1.18;
    if (Math.abs(v.x) > 0.42 && v.y > -0.15) x *= 1.06;
    const muscle = Math.sin(z * 0.38 + 0.6) * Math.cos(x * 0.34) * 0.34
      + Math.sin(z * 0.92 - x * 0.48) * 0.16;
    x += Math.sign(x || 1) * muscle * 0.62;
    y += muscle * 0.38;
    if (along > 0.86) {
      const t = (along - 0.86) / 0.14;
      x *= 1 - t * 0.32;
      y *= 1 - t * 0.14;
    }
    if (along < 0.12) {
      const t = (0.12 - along) / 0.12;
      x *= 1 - t * 0.18;
      y *= 1 - t * 0.08;
    }
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function oxNeckGeometry() {
  const pts = [
    [3.15, 0], [3.55, 0.8], [3.35, 2.4], [2.85, 4.2], [2.35, 5.6], [1.85, 6.6],
  ];
  const geo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28);
  geo.rotateX(Math.PI / 2);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = THREE.MathUtils.clamp(v.z / 6.6, 0, 1);
    v.y -= t * t * 1.15;
    v.x *= 1.08 - t * 0.08;
    if (v.y > 0) v.y *= 1.08;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function oxLegGeometry(len = 8.2, r0 = 1.55, r1 = 1.15) {
  const pts = [
    [r0 * 0.72, 0],
    [r0, len * 0.08],
    [r0 * 1.08, len * 0.22],
    [r0 * 0.86, len * 0.48],
    [r1 * 1.12, len * 0.72],
    [r1, len * 0.90],
    [r1 * 1.18, len],
    [r1 * 0.42, len + r1 * 0.28],
  ];
  return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 16);
}

export function sculptSkull(geo, r, profile, faceZ = 1) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = THREE.MathUtils.clamp(v.y / r, -1, 1);
    if (ny < -0.10) {
      const t = (-0.10 - ny) / 0.90;
      v.x *= 1 - profile.jawNarrow * t;
      v.z *= 1 - profile.jawFlat * t;
    }
    const front = v.z * faceZ;
    if (front > 0 && ny > 0.08 && ny < 0.42) {
      const band = 1 - Math.abs(ny - 0.24) / 0.18;
      v.z += faceZ * profile.browPush * r * Math.max(band, 0);
    }
    if (ny > -0.25 && ny < 0.12) {
      v.x *= 1 + profile.cheek * (1 - Math.abs(ny + 0.05) / 0.3);
    }
    if (front > r * 0.12 && ny > -0.02 && ny < 0.34) {
      const ex = Math.abs(v.x) / r;
      if (ex > 0.12 && ex < 0.62) {
        const socket = (1 - Math.abs(ex - 0.34) / 0.26) * (1 - Math.abs(ny - 0.14) / 0.18);
        v.z -= faceZ * r * 0.11 * Math.max(0, socket);
      }
    }
    if (front > 0 && ny > -0.08 && ny < 0.16 && Math.abs(v.x) < r * 0.16) {
      v.z += faceZ * r * 0.055 * (profile.nosePush || 0.4);
    }
    if (front > r * 0.35 && ny > -0.42 && ny < -0.18 && Math.abs(v.x) < r * 0.28) {
      const lip = 1 - Math.abs(ny + 0.30) / 0.12;
      v.z -= faceZ * r * 0.035 * Math.max(0, lip);
    }
    if (ny < -0.55 && front > 0) v.z += faceZ * r * 0.04 * (profile.chin || 0.4);
    if (v.z * faceZ < 0) v.z *= profile.backFlatten;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function bullHornGeometry(side, len, rad) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const sweep = Math.sin(t * Math.PI * 0.92);
    pts.push(new THREE.Vector3(
      side * (0.22 + t * len * 0.46 + sweep * len * 0.16),
      t * t * len * 0.42 + sweep * len * 0.22,
      -t * len * 0.10 + Math.sin(t * Math.PI) * len * 0.08 - t * t * len * 0.04,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 20, rad, 8, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const frames = curve.computeFrenetFrames(36, false);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let best = 0, bd = 1e9;
    for (let k = 0; k <= 28; k++) {
      curve.getPoint(k / 28, c);
      const d = v.distanceToSquared(c);
      if (d < bd) { bd = d; best = k / 28; }
    }
    curve.getPoint(best, c);
    const taper = Math.pow(1 - best, 0.72) * 0.92 + 0.08;
    const ring = 1 + Math.sin(best * 42.0) * 0.045 * (1 - best);
    v.sub(c).multiplyScalar(Math.max(0.10, taper * ring)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  void frames;
  geo.computeVertexNormals();
  return geo;
}

export function hornGeometry(side, len, rad, bend = 0.55) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector3(
      side * (0.15 + t * len * 0.42),
      t * len * 0.72 + Math.sin(t * Math.PI) * len * bend * 0.18,
      -t * len * 0.12 + Math.sin(t * Math.PI) * len * 0.08,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 18, rad, 8, false);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = THREE.MathUtils.clamp(curve.getUtoTmapping ? 0 : 0, 0, 1);
    // taper by distance from root along local length
    const along = Math.hypot(v.x, v.y, v.z);
    const k = THREE.MathUtils.clamp(1 - along / (len * 1.15), 0.12, 1);
    curve.getPointAt(Math.min(1, along / (len * 1.05)), c);
    v.sub(c).multiplyScalar(0.35 + 0.65 * k).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function clothGeometry(cols, rows, w, h) {
  const g = new THREE.PlaneGeometry(w, h, cols, rows);
  g.translate(0, -h * 0.5, 0);
  return g;
}

export function ribbonGeometry(segs = 56, width = 0.22, len = 2.6) {
  const p = [], n = [], u = [], ix = [];
  const thick = 0.008;
  const centers = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const sway = Math.sin(t * Math.PI * 1.85) * 0.22 * t + Math.sin(t * Math.PI * 3.4) * 0.06 * t;
    const y = 0.04 - t * 0.38 - t * t * 0.42 + Math.sin(t * Math.PI * 1.3) * 0.10 * t;
    const z = -0.04 - t * len * 0.96;
    centers.push(new THREE.Vector3(sway, y, z));
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const c = centers[i];
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(segs, i + 1)];
    const tang = next.clone().sub(prev).normalize();
    const side = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const nrm = new THREE.Vector3().crossVectors(side, tang).normalize();
    const w = width * (1 - t * 0.58) * (0.90 + 0.18 * Math.sin(t * Math.PI));
    const left = c.clone().addScaledVector(side, -w);
    const right = c.clone().addScaledVector(side, w);
    const frontL = left.clone().addScaledVector(nrm, thick);
    const frontR = right.clone().addScaledVector(nrm, thick);
    const backL = left.clone().addScaledVector(nrm, -thick);
    const backR = right.clone().addScaledVector(nrm, -thick);
    p.push(frontL.x, frontL.y, frontL.z, frontR.x, frontR.y, frontR.z);
    p.push(backL.x, backL.y, backL.z, backR.x, backR.y, backR.z);
    n.push(nrm.x, nrm.y, nrm.z, nrm.x, nrm.y, nrm.z, -nrm.x, -nrm.y, -nrm.z, -nrm.x, -nrm.y, -nrm.z);
    u.push(0, t, 1, t, 0, t, 1, t);
    if (i < segs) {
      const a = i * 4;
      ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      ix.push(a + 2, a + 6, a + 3, a + 3, a + 6, a + 7);
      ix.push(a, a + 4, a + 2, a + 2, a + 4, a + 6);
      ix.push(a + 1, a + 3, a + 5, a + 3, a + 7, a + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function skullGeometry(r = 0.05) {
  const geo = new THREE.SphereGeometry(r, 16, 12);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = THREE.MathUtils.clamp(v.y / r, -1, 1);
    if (ny < -0.05) {
      const t = (-0.05 - ny) / 0.95;
      v.x *= 1 - 0.22 * t;
      v.z *= 1 - 0.08 * t;
      if (v.z > 0) v.z += r * 0.10 * t;
    }
    if (v.z > r * 0.08 && ny > -0.12 && ny < 0.50) {
      const ex = Math.abs(v.x) / r;
      if (ex > 0.06 && ex < 0.68) {
        const socket = (1 - Math.abs(ex - 0.34) / 0.32) * (1 - Math.abs(ny - 0.16) / 0.28);
        v.z -= r * 1.05 * Math.max(0, socket);
      }
    }
    if (v.z > r * 0.22 && ny > -0.18 && ny < 0.10 && Math.abs(v.x) < r * 0.16) {
      v.z -= r * 0.16 * (1 - Math.abs(v.x) / (r * 0.16));
    }
    if (ny > 0.18 && ny < 0.46 && v.z > 0) v.z += r * 0.06;
    if (v.z < 0) v.z *= 0.90;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const b = new MeshBuf();
  b.addGeo(geo);
  b.sphere(r * 0.62, 0, -r * 0.52, r * 0.18, 16, 12, 1.18, 0.55, 0.95);
  b.box(r * 0.72, r * 0.12, r * 0.18, 0, -r * 0.58, r * 0.48);
  for (let i = -2; i <= 2; i++) b.box(r * 0.10, r * 0.22, r * 0.08, i * r * 0.16, -r * 0.46, r * 0.62);
  return b.build();
}

export function antlerGeometry(side = 1, len = 0.46) {
  const b = new MeshBuf();
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector3(
      side * (0.04 + t * len * 0.78 + Math.sin(t * Math.PI) * 0.10),
      t * len * 0.92 + Math.sin(t * Math.PI) * len * 0.12,
      t * len * 0.10 + Math.sin(t * 2.4) * 0.05,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 28, 0.042, 12, false);
  const p = tube.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let best = 0, bd = 1e9;
    for (let k = 0; k <= 10; k++) {
      curve.getPoint(k / 10, c);
      const d = v.distanceToSquared(c);
      if (d < bd) { bd = d; best = k / 10; }
    }
    curve.getPoint(best, c);
    const k = 1 - best * 0.82;
    v.sub(c).multiplyScalar(Math.max(0.18, k)).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  tube.computeVertexNormals();
  b.addGeo(tube);
  const branches = [
    [0.22, 0.48, 0.28, 0.55],
    [0.40, 0.68, 0.34, -0.28],
    [0.58, 0.82, 0.26, 0.72],
    [0.74, 0.94, 0.20, -0.48],
    [0.88, 1.00, 0.14, 0.22],
  ];
  for (const [t0, t1, bl, yaw] of branches) {
    curve.getPoint(t0, c);
    const tip = c.clone().add(new THREE.Vector3(side * bl * 0.85, bl * 0.72, 0.10 + Math.sin(yaw) * bl * 0.55));
    const mid = c.clone().lerp(tip, 0.5).add(new THREE.Vector3(side * 0.03, 0.04, 0.03));
    const br = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([c.clone(), mid, tip]), 12, 0.020, 8, false);
    const bp = br.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      v.fromBufferAttribute(bp, i);
      const u = THREE.MathUtils.clamp(v.distanceTo(c) / Math.max(0.001, tip.distanceTo(c)), 0, 1);
      bp.setXYZ(i, c.x + (v.x - c.x) * (1 - u * 0.7), c.y + (v.y - c.y) * (1 - u * 0.15), c.z + (v.z - c.z) * (1 - u * 0.7));
    }
    br.computeVertexNormals();
    b.addGeo(br);
  }
  return b.build();
}

export function hairLock(len = 0.42, wid = 0.045) {
  const rows = 7;
  const p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const w = wid * (1 - t * 0.72) * (0.7 + 0.3 * Math.sin(t * Math.PI));
    const y = -t * len;
    const z = -t * t * len * 0.18;
    p.push(-w, y, z, 0, y, z + 0.012, w, y, z);
    n.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    u.push(0, t, 0.5, t, 1, t);
    if (i < rows) {
      const a = i * 3;
      ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function pigEarGeometry(side = 1) {
  const rows = 28, cols = 20;
  const p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const hang = t * t;
    const y = 0.16 - t * 0.78 - hang * 0.22;
    const x = side * (0.04 + t * 0.16 + hang * 0.10);
    const z = 0.02 + Math.sin(t * Math.PI) * 0.08 - hang * 0.06;
    const w = 0.16 + Math.sin(Math.min(1, t * 1.08) * Math.PI) * 0.28;
    const thick = 0.048 * (1 - t * 0.22);
    for (let j = 0; j <= cols; j++) {
      const s = j / cols;
      const across = (s - 0.5) * 2;
      const cup = (1 - across * across) * 0.085 * Math.sin(Math.min(1, t * 1.15) * Math.PI);
      const px = x + across * w * 0.22;
      const pz = z + across * w * 0.55 + cup;
      const py = y - Math.abs(across) * 0.045 * t - hang * 0.04;
      p.push(px, py, pz + thick, px, py, pz - thick);
      n.push(side * 0.42, 0.12, 0.88, side * 0.42, 0.12, -0.88);
      u.push(s, t, s, t);
    }
    if (i < rows) {
      const stride = (cols + 1) * 2;
      for (let j = 0; j < cols; j++) {
        const a = i * stride + j * 2;
        const b = a + 2;
        const c = a + stride;
        const d = c + 2;
        ix.push(a, c, b, b, c, d);
        ix.push(a + 1, b + 1, c + 1, b + 1, d + 1, c + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function bladeGeometry(len = 0.82, wid = 0.055, thick = 0.014) {
  const rows = 28;
  const p = [], n = [], u = [], ix = [];
  const ring = (y, w, t) => {
    const pts = [
      [0, y, t], [w, y, 0], [0, y, -t], [-w, y, 0],
    ];
    return pts;
  };
  for (let i = 0; i <= rows; i++) {
    const k = i / rows;
    const y = k * len;
    const taper = k > 0.78 ? (1 - k) / 0.22 : 1;
    const fuller = 1 - 0.18 * Math.sin(Math.min(1, k * 1.2) * Math.PI);
    const w = wid * (0.62 + 0.38 * Math.sin(Math.min(1, k * 1.25) * Math.PI)) * Math.max(0.06, taper);
    const t = thick * Math.max(0.16, taper) * fuller;
    for (const q of ring(y, w, t)) {
      p.push(q[0], q[1], q[2]);
      n.push(q[0], 0, q[2]);
      u.push(q[0] / (wid * 2) + 0.5, k);
    }
    if (i < rows) {
      const a = i * 4;
      for (let s = 0; s < 4; s++) {
        const b = a + s, c = a + ((s + 1) % 4);
        ix.push(b, c, b + 4, c, c + 4, b + 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function crescentGeometry(r = 0.20, tube = 0.028, arc = Math.PI * 1.22) {
  const g = new THREE.TorusGeometry(r, tube, 12, 36, arc);
  g.rotateZ(Math.PI * 0.5 - arc * 0.5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const edge = Math.min(1, Math.hypot(x, y) / Math.max(0.001, r + tube));
    p.setZ(i, p.getZ(i) * 0.28);
    p.setX(i, x * (0.92 + 0.08 * edge));
  }
  g.computeVertexNormals();
  return g;
}

export function capeGeometry(w, h, cols = 10, rows = 16) {
  const g = new THREE.PlaneGeometry(w, h, cols, rows);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const yn = THREE.MathUtils.clamp((y + h * 0.5) / h, 0, 1);
    const flare = 0.72 + 0.08 * yn + (1 - yn) * 0.34;
    const x2 = x * flare;
    const fold = Math.sin(x * 9.4) * 0.078 * (0.28 + (1 - yn) * 0.72) + Math.sin(x * 17.0 + 0.8) * 0.030 * (1 - yn);
    const z = -Math.pow(Math.max(0, 1 - yn), 1.05) * h * 0.42 - Math.abs(x2) * 0.20 - Math.sin(yn * Math.PI) * 0.10 + fold;
    let y2 = y;
    if (yn < 0.14) {
      const tooth = Math.sin(x * 18.0) * 0.048 + Math.sin(x * 7.4 + 1.3) * 0.032;
      y2 -= Math.abs(tooth) + (0.14 - yn) * 0.05;
    }
    p.setXYZ(i, x2, y2, z);
  }
  g.computeVertexNormals();
  g.translate(0, -h * 0.5, 0);
  return g;
}

export function roofGeometry(w, d, rise = 1.6, eave = 0.55) {
  const cols = 18, rows = 10;
  const p = [], n = [], u = [], ix = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const z = (v - 0.5) * d;
    const ridge = 1 - Math.abs(v - 0.5) * 2;
    for (let i = 0; i <= cols; i++) {
      const t = i / cols;
      const x = (t - 0.5) * w;
      const edge = Math.pow(Math.abs(t - 0.5) * 2, 1.6);
      const y = rise * ridge * (1 - edge * 0.18) + eave * Math.pow(edge, 2.2) * (0.35 + ridge * 0.65);
      p.push(x, y, z);
      n.push(0, 1, 0);
      u.push(t, v);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      ix.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function plumeGeometry(len = 0.367, wid = 0.11) {
  const rows = 22;
  const p = [];
  const n = [];
  const u = [];
  const ix = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const belly = Math.sin(Math.PI * Math.pow(Math.min(1, t * 1.02), 0.55));
    const tip = t > 0.88 ? (1 - t) / 0.12 : 1;
    const w = wid * (0.10 + 1.85 * belly) * Math.max(0.08, tip);
    const y = t * len;
    const z = -Math.sin(t * Math.PI) * len * 0.16 - t * t * len * 0.42;
    const curl = Math.sin(t * Math.PI) * wid * 0.55;
    const barb = Math.sin(t * 28.0) * wid * 0.22 * belly;
    const thick = 0.012 * (1 - t * 0.5);
    p.push(-w - barb, y, z - curl, 0, y + 0.008, z + 0.034, w * 0.92 + barb * 0.35, y, z - curl * 0.18);
    p.push(-w * 0.72, y, z - curl - thick, 0, y, z + 0.01, w * 0.66, y, z - curl * 0.12 - thick);
    n.push(-0.28, 0.08, 1, 0, 0.12, 1, 0.28, 0.08, 1, -0.2, 0, -1, 0, 0, -1, 0.2, 0, -1);
    u.push(0, t, 0.5, t, 1, t, 0, t, 0.5, t, 1, t);
    if (i < rows) {
      const a = i * 6;
      ix.push(a, a + 1, a + 6, a + 1, a + 7, a + 6);
      ix.push(a + 1, a + 2, a + 7, a + 2, a + 8, a + 7);
      ix.push(a + 3, a + 9, a + 4, a + 4, a + 9, a + 10);
      ix.push(a + 4, a + 10, a + 5, a + 5, a + 10, a + 11);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function featherChainGeometry(side = 1, segs = 6, segLen = 0.367) {
  const rows = 56;
  const p = [], n = [], u = [], ix = [];
  const total = segs * segLen;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = t * total * 0.92;
    const z = -t * t * total * 0.42 - Math.sin(t * Math.PI) * 0.08;
    const x = side * (0.02 + t * 0.22 + Math.sin(t * Math.PI) * 0.14);
    const belly = Math.sin(Math.PI * Math.pow(Math.min(1, t * 1.02), 0.62));
    const tip = t > 0.88 ? (1 - t) / 0.12 : 1;
    const w = (0.062 + 0.168 * belly) * Math.max(0.12, tip);
    const barb = Math.sin(t * 42) * 0.016 * belly;
    const thick = 0.010 * (1 - t * 0.45);
    const curl = Math.sin(t * Math.PI) * 0.04;
    p.push(
      x - w - barb, y, z - curl,
      x, y + 0.012, z + 0.028,
      x + w * 0.88 + barb * 0.35, y, z - curl * 0.2,
      x - w * 0.78, y, z - curl - thick,
      x, y, z + 0.008,
      x + w * 0.70, y, z - curl * 0.15 - thick,
    );
    n.push(-0.25, 0.15, 1, 0, 0.2, 1, 0.25, 0.15, 1, -0.2, 0, -1, 0, 0, -1, 0.2, 0, -1);
    u.push(0, t, 0.5, t, 1, t, 0, t, 0.5, t, 1, t);
    if (i < rows) {
      const a = i * 6;
      ix.push(a, a + 1, a + 6, a + 1, a + 7, a + 6);
      ix.push(a + 1, a + 2, a + 7, a + 2, a + 8, a + 7);
      ix.push(a + 3, a + 9, a + 4, a + 4, a + 9, a + 10);
      ix.push(a + 4, a + 10, a + 5, a + 5, a + 10, a + 11);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

function hash21(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash21(ix, iz), b = hash21(ix + 1, iz), c = hash21(ix, iz + 1), d = hash21(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm2(x, z) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 5; i++) { s += a * vnoise2(x * f, z * f); f *= 2.07; a *= 0.5; }
  return s;
}
function ridged2(x, z) {
  return 1 - Math.abs(fbm2(x, z) * 2 - 1);
}

function smoothRidge(geo, cols, rows, passes = 2) {
  const p = geo.attributes.position;
  const stride = cols + 1;
  for (let pass = 0; pass < passes; pass++) {
    const ys = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) ys[i] = p.getY(i);
    for (let j = 1; j < rows; j++) {
      for (let i = 1; i < cols; i++) {
        const id = j * stride + i;
        const y = (
          ys[id] * 4 +
          ys[id - 1] + ys[id + 1] + ys[id - stride] + ys[id + stride] +
          (ys[id - stride - 1] + ys[id - stride + 1] + ys[id + stride - 1] + ys[id + stride + 1]) * 0.5
        ) / 10;
        p.setY(id, y);
      }
    }
  }
}

export function ridgeGeometry(w, h, d, seed = 1, seg = 28) {
  const cols = Math.max(16, seg);
  const rows = Math.max(12, Math.round(seg * 0.72));
  const g = new THREE.PlaneGeometry(w, d, cols, rows);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nx = v.x / (w * 0.5);
    const nz = v.z / (d * 0.5);
    const ax = Math.abs(nx);
    const wall = Math.pow(Math.max(0, 1 - ax * 0.98), 0.50);
    const crest = 0.70 + 0.30 * ridged2(nz * 1.25 + seed, seed * 0.41 + nx * 0.28);
    const spur = 0.10 * ridged2(nx * 2.2 + seed * 1.3, nz * 1.8);
    const terraceSrc = wall * (0.62 + 0.38 * crest);
    const terrace = terraceSrc * 0.72 + Math.floor(terraceSrc * 5) / 5 * 0.28;
    const gully = Math.pow(Math.abs(Math.sin(nz * 5.2 + seed + nx * 1.6)), 12) * 0.10;
    const jag = (fbm2(v.x * 0.030 + seed, v.z * 0.030) - 0.5) * 0.07;
    const shoulder = Math.exp(-ax * ax * 0.95) * (0.82 + 0.18 * Math.sin(nz * 1.8 + seed));
    let y = h * wall * (0.38 * crest + 0.26 * terrace + 0.24 * shoulder + spur);
    y *= 1 - gully * wall;
    y += h * jag * wall;
    y = Math.max(0, y);
    v.y = y;
    v.x += (fbm2(v.z * 0.022 + seed, seed) - 0.5) * w * 0.028 * wall;
    v.z += (fbm2(v.x * 0.022, seed + 2.4) - 0.5) * d * 0.022 * wall;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  smoothRidge(g, cols, rows, 3);
  g.computeVertexNormals();
  return g;
}

export function displaceRock(geo, amp = 1.4, freq = 0.045) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq * 4.2 + v.z * freq * 2.1) * Math.cos(v.y * freq * 3.4 + v.x * 0.02);
    const n2 = Math.sin(v.x * freq * 9. + v.y * freq * 7.) * 0.28;
    const k = 1 + (n + n2) * amp * 0.045;
    v.x *= k; v.z *= k; v.y += (n + n2) * amp * 0.55;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function cliffWallGeometry(w = 18, h = 82, d = 36, seed = 1) {
  const g = new THREE.BoxGeometry(w, h, d, 10, 16, 6);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nx = v.x / (w * 0.5);
    const ny = v.y / (h * 0.5);
    const nz = v.z / (d * 0.5);
    const face = Math.max(Math.abs(nx), Math.abs(nz) * 0.72);
    const terrace = Math.floor((ny + 1) * 4.2 + fbm2(v.z * 0.04 + seed, seed) * 0.8) / 4.2;
    const ridge = ridged2(v.z * 0.055 + seed, v.y * 0.048 + seed * 0.7);
    const jag = fbm2(v.z * 0.09 + seed * 1.4, v.y * 0.08) - 0.5;
    const shelf = Math.sin(v.y * 0.22 + seed) * 0.55 + Math.sin(v.z * 0.18 + v.y * 0.11) * 0.35;
    const push = (ridge * 1.55 + jag * 0.85 + shelf * 0.42 + terrace * 0.28) * face;
    v.x += Math.sign(nx || 1) * push * 0.92;
    v.z += Math.sign(nz || 1) * (ridge * 0.55 + jag * 0.35) * Math.abs(nz);
    v.y += jag * 0.35 * (1 - Math.abs(ny));
    if (ny > 0.72) v.y += ridge * 1.8;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return weldByPosition(g, 2e-3);
}

export function cloudRibbonGeometry(len = 4.6, wid = 0.88, segs = 36) {
  const p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const fade = Math.sin(Math.PI * Math.min(1, t * 1.08));
    const w = wid * (0.78 - t * 0.58) * (0.42 + 0.58 * fade);
    const z = -t * len;
    const y = Math.sin(t * Math.PI) * 0.04 - t * t * 0.22;
    const x = Math.sin(t * 4.2) * 0.05 * t;
    p.push(x - w, y - 0.05, z, x, y + 0.10, z, x + w, y - 0.05, z);
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    u.push(0, t, 0.5, t, 1, t);
    if (i < segs) {
      const a = i * 3;
      ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
