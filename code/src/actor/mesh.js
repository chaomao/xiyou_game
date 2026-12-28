import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export class MeshBuf {
  constructor() {
    this.p = []; this.n = []; this.u = []; this.c = []; this.ix = [];
  }
  addGeo(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, col = null) {
    geo = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.computeVertexNormals();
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
    for (let i = 0; i < pos.count; i++) this.ix.push(base + i);
    geo.dispose();
    return this;
  }
  sphere(r, x, y, z, ws = 18, hs = 14, sx = 1, sy = 1, sz = 1, col) {
    return this.addGeo(new THREE.SphereGeometry(r, ws, hs), x, y, z, 0, 0, 0, sx, sy, sz, col);
  }
  capsule(r, len, x, y, z, rx = 0, ry = 0, rz = 0, col) {
    return this.addGeo(new THREE.CapsuleGeometry(r, len, 6, 12), x, y, z, rx, ry, rz, 1, 1, 1, col);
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

export function clothGeometry(cols, rows, w, h) {
  const g = new THREE.PlaneGeometry(w, h, cols, rows);
  g.translate(0, -h * 0.5, 0);
  return g;
}

export function ribbonGeometry(segs = 28, width = 0.12) {
  const p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    p.push(-width, t, 0, width, t, 0);
    n.push(0, 0, 1, 0, 0, 1);
    u.push(0, t, 1, t);
    if (i < segs) {
      const a = i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  return g;
}

export function skullGeometry(r = 0.05) {
  const b = new MeshBuf();
  b.sphere(r, 0, r * 0.15, 0, 12, 10, 1.05, 1.12, 0.92);
  b.sphere(r * 0.62, 0, -r * 0.42, r * 0.18, 10, 8, 1.15, 0.62, 0.9);
  b.sphere(r * 0.22, -r * 0.32, r * 0.18, r * 0.72, 8, 6, 1, 1.15, 0.55);
  b.sphere(r * 0.22, r * 0.32, r * 0.18, r * 0.72, 8, 6, 1, 1.15, 0.55);
  b.box(r * 0.18, r * 0.28, r * 0.12, 0, -r * 0.02, r * 0.78);
  b.box(r * 0.55, r * 0.08, r * 0.1, 0, -r * 0.55, r * 0.42);
  return b.build();
}

export function ridgeGeometry(w, h, d, seed = 1, seg = 28) {
  const g = new THREE.PlaneGeometry(w, d, seg, Math.max(8, seg >> 1));
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const nse = (x, z) => {
    const a = Math.sin(x * 0.17 + seed) * Math.cos(z * 0.13 + seed * 1.7);
    const b = Math.sin(x * 0.41 + z * 0.29 + seed * 2.3);
    const c = Math.sin(x * 0.93 - z * 0.77 + seed);
    return a * 0.55 + b * 0.3 + c * 0.15;
  };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const nx = v.x / (w * 0.5);
    const nz = v.z / (d * 0.5);
    const ridge = 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(nx * 2.2 + seed) * 0.7 + Math.sin(nz * 1.6 + seed * 0.6) * 0.3), 1.15);
    const fall = Math.exp(-nx * nx * 1.35) * Math.exp(-nz * nz * 0.72);
    const jag = ridge + nse(v.x, v.z) * 0.16;
    v.y = h * Math.pow(Math.max(0, fall), 0.85) * jag;
    v.x += nse(v.z, v.x) * w * 0.03;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function displaceRock(geo, amp = 1.4, freq = 0.045) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq * 7.1 + v.z * freq * 3.3) * Math.cos(v.y * freq * 5.7 + v.x * 0.02);
    const n2 = Math.sin(v.x * freq * 17. + v.y * freq * 13.) * 0.45;
    const k = 1 + (n + n2) * amp * 0.08;
    v.x *= k; v.z *= k; v.y += (n + n2) * amp;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
