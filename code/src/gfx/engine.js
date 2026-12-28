import * as THREE from 'three';
import { COMMON, LIGHT, PBR_VERT, PBR_FRAG, DEPTH_VERT, DEPTH_FRAG } from './glsl.js';

const f = v => ({ value: v });
const V3 = THREE.Vector3;

export const U = {
  uTime: f(0), uDt: f(1 / 60),
  uCam: f(new V3()),
  uKeyDir: f(new V3(0.35, 0.62, 0.28).normalize()),
  uKeyCol: f(new V3(1.55, 0.92, 0.42)),
  uAmbSky: f(new V3(0.22, 0.10, 0.16)),
  uAmbGnd: f(new V3(0.28, 0.10, 0.04)),
  uFogCol: f(new V3(0.141, 0.075, 0.125)),
  uRimCol: f(new V3(1.25, 0.55, 0.22)),
  uFog: f(new THREE.Vector4(0.0065, 0.035, -10, 0)),
  uPtPos: f([new V3(), new V3(), new V3(), new V3()]),
  uPtCol: f([new V3(), new V3(), new V3(), new V3()]),
  uPtRad: f([0, 0, 0, 0]),
  uShadow: f(null),
  uShM: f(new THREE.Matrix4()),
  uShTexel: f(new THREE.Vector2(1 / 2048, 1 / 2048)),
  uFlash: f(0),
};

const REG = [];

export function pbr(opts = {}) {
  const uniforms = {
    ...U,
    uAlb: f(new THREE.Color(opts.alb ?? '#888888')),
    uEmi: f(new THREE.Color(opts.emi ?? '#000000').multiplyScalar(opts.emiK ?? 1)),
    uMetal: f(opts.metal ?? 0.08),
    uRough: f(opts.rough ?? 0.62),
    uRim: f(opts.rim ?? 0.55),
    uRimPower: f(opts.rimPower ?? 2.8),
    uInk: f(opts.ink ?? 0.72),
    uGold: f(opts.gold ?? 0.55),
    uGoldCol: f(new THREE.Color(opts.goldCol ?? '#FFB703')),
    uSheen: f(opts.sheen ?? 0),
    uWrap: f(opts.wrap ?? 0.12),
    uBump: f(opts.bump ?? 0.18),
    uAO: f(opts.ao ?? 1),
    uHit: f(0),
    uDissolve: f(0),
    uAlpha: f(opts.alpha ?? 1),
    uPaint: f(opts.paint ?? 0),
    uCrackK: f(opts.crackK ?? 1),
  };
  const defines = {};
  if (opts.vertexColors) defines.USE_COLOR = 1;
  if (opts.foeFx) defines.USE_FOE_FX = 1;
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    defines,
    vertexShader: COMMON + PBR_VERT,
    fragmentShader: COMMON + LIGHT + PBR_FRAG,
    side: opts.side ?? THREE.FrontSide,
    transparent: (opts.alpha ?? 1) < 0.999,
    depthWrite: (opts.alpha ?? 1) >= 0.999,
  });
  mat.userData.depth = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    defines,
    vertexShader: COMMON + DEPTH_VERT,
    fragmentShader: COMMON + DEPTH_FRAG,
    side: THREE.DoubleSide,
  });
  mat.userData.pbr = uniforms;
  REG.push(mat);
  return mat;
}

export function applyInkRim(mat, opts = {}) {
  const ink = opts.ink ?? 0.70;
  const gold = opts.gold ?? 0.55;
  const rimPower = opts.rimPower ?? 3.0;
  const goldCol = new THREE.Color(opts.goldCol ?? '#FFB703');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uInk = { value: ink };
    shader.uniforms.uGold = { value: gold };
    shader.uniforms.uRimPower = { value: rimPower };
    shader.uniforms.uGoldCol = { value: goldCol };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uInk, uGold, uRimPower;
        uniform vec3 uGoldCol;`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 Vink = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(dot(normalize(normal), Vink), 0.0, 1.0), max(uRimPower, 1.2));
          float inkMask = smoothstep(0.62, 0.96, fres);
          float goldMask = smoothstep(0.42, 0.88, fres);
          outgoingLight = mix(outgoingLight, vec3(0.071, 0.043, 0.094), inkMask * uInk * 0.62);
          outgoingLight += uGoldCol * goldMask * uGold * 0.55;
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'inkRim-' + ink + '-' + gold + '-' + rimPower;
  return mat;
}

export function glow(opts = {}) {
  const uniforms = {
    ...U,
    uCol: f(new THREE.Color(opts.col ?? '#ffffff')),
    uK: f(opts.k ?? 2.2),
    uSoft: f(opts.soft ?? 1.4),
  };
  const add = opts.blend !== 'alpha';
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: opts.side ?? THREE.DoubleSide,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: COMMON + /* glsl */ `
      out vec3 vP; out vec3 vN; out vec2 vUv;
      void main(){
        vUv = uv;
        #ifdef USE_INSTANCING
          vec4 wp = instanceMatrix * vec4(position,1.);
          vP = (modelMatrix * wp).xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vP = (modelMatrix * vec4(position,1.)).xyz;
          vN = normalize(mat3(modelMatrix) * normal);
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      in vec3 vP; in vec3 vN; in vec2 vUv; out vec4 fragColor;
      uniform vec3 uCol; uniform float uK, uSoft;
      void main(){
        vec3 V = normalize(uCam - vP);
        float nd = sat(dot(normalize(vN), V));
        float core = pow(nd, uSoft);
        vec3 c = uCol * uK * (0.25 + 0.75*core);
        float a = sat(core * 0.95 + 0.08);
        fragColor = vec4(c, a);
      }`,
  });
  REG.push(mat);
  return mat;
}

const FSV = /* glsl */ `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
function fs(frag, uniforms = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, ...uniforms },
    vertexShader: FSV,
    fragmentShader: COMMON + 'in vec2 vUv;\n' + frag,
    depthTest: false, depthWrite: false,
  });
}

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const quad = new THREE.Mesh(tri);
quad.frustumCulled = false;
const qScene = new THREE.Scene(); qScene.add(quad);
const qCam = new THREE.OrthographicCamera();

const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
  type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  depthBuffer: false, generateMipmaps: false, ...o,
});

export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: false, depth: true, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: true,
    });
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = false;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.scene = new THREE.Scene();
    this.fx = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.12, 2400);
    this.scale = 1;
    this.quality = 'high';
    this.grade = {
      uExp: f(1.08), uSat: f(1.14), uCon: f(1.16), uVig: f(0.38),
      uBloomK: f(0.34), uBloomT: f(0.92), uRadial: f(0), uFade: f(0), uBombGlow: f(0),
      uHitFlash: f(new THREE.Vector4(1, 0.7, 0.3, 0)),
    };
    this.shSize = 1536;
    this.shRT = new THREE.WebGLRenderTarget(this.shSize, this.shSize, {
      type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    U.uShadow.value = this.shRT.texture;
    U.uShTexel.value.set(1 / this.shSize, 1 / this.shSize);
    this.shCam = new THREE.OrthographicCamera(-120, 120, 120, -120, 1, 420);
    this.shaders();
    this.lights = [];
    const gl = r.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    if (/swiftshader|llvmpipe|softpipe|software/i.test(renderer)) this.setQuality('low');
  }

  shaders() {
    const T = () => f(null);
    this.mBright = fs(/* glsl */ `
      uniform sampler2D tC; uniform float uBloomT; layout(location=0) out vec4 fragColor;
      void main(){
        vec3 c = texture(tC, vUv).rgb;
        float l = lum(c);
        float k = max(l - uBloomT, 0.) / max(l, 1e-4);
        fragColor = vec4(c * k * k, 1.);
      }`, { tC: T(), uBloomT: this.grade.uBloomT });
    this.mBlur = fs(/* glsl */ `
      uniform sampler2D tC; uniform vec2 uDir; layout(location=0) out vec4 fragColor;
      void main(){
        vec3 s = texture(tC, vUv).rgb * .227;
        s += texture(tC, vUv + uDir*1.385).rgb * .316;
        s += texture(tC, vUv - uDir*1.385).rgb * .316;
        s += texture(tC, vUv + uDir*3.231).rgb * .070;
        s += texture(tC, vUv - uDir*3.231).rgb * .070;
        fragColor = vec4(s,1.);
      }`, { tC: T(), uDir: f(new THREE.Vector2()) });
    this.mOut = fs(/* glsl */ `
      uniform sampler2D tC, tB; uniform float uExp,uSat,uCon,uVig,uBloomK,uRadial,uFade,uBombGlow;
      uniform vec4 uHitFlash; layout(location=0) out vec4 fragColor;
      vec3 aces(vec3 x){
        const float a=2.51,b=.03,c=2.43,d=.59,e=.14;
        return sat((x*(a*x+b))/(x*(c*x+d)+e));
      }
      void main(){
        vec2 uv = vUv;
        vec3 c;
        if(uRadial>0.001){
          vec2 d = uv-.5; c=vec3(0.); float w=0.;
          for(int i=0;i<8;i++){
            float t = float(i)/7.;
            vec2 q = uv - d * t * uRadial * .18;
            float k = 1.-t*.55; c += texture(tC,q).rgb*k; w+=k;
          }
          c/=w;
        } else c = texture(tC, uv).rgb;
        vec3 bl = texture(tB, uv).rgb;
        c += bl * uBloomK;
        c *= uExp;
        c += uHitFlash.rgb * uHitFlash.a;
        vec2 d = uv-.5;
        float vig = smoothstep(0.42, 0.92, length(d * vec2(1.0, 1.15)));
        float inkNoise = fbm(vec3(uv * 3.0, 0.2)) * 0.12;
        vig = smoothstep(0.0, 1.0, vig + inkNoise * vig);
        c = mix(c, vec3(0.071, 0.043, 0.094), vig * uVig);
        float bombEdge = smoothstep(0.28, 0.82, length(d * vec2(1.05, 1.18)));
        c += vec3(1.12, 0.70, 0.22) * bombEdge * uBombGlow * 0.42;
        c = aces(c);
        float l = lum(c);
        c = mix(vec3(l), c, uSat);
        c = (c-.5)*uCon + .5;
        c *= 1.-uFade;
        fragColor = vec4(sat(c), 1.);
      }`, { tC: T(), tB: T(), ...this.grade });
  }

  size(w, h) {
    this.w = w; this.h = h;
    const cap = this.quality === 'low' ? 1 : 1.5;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.r.setSize(w, h, false);
    const pr = this.r.getPixelRatio();
    const W = this.W = Math.max(2, Math.round(w * pr * this.scale));
    const H = this.H = Math.max(2, Math.round(h * pr * this.scale));
    for (const t of this.rts || []) t.dispose();
    this.hdr = RT(W, H, { depthBuffer: true, samples: this.quality === 'low' ? 0 : 2 });
    this.bl = [];
    let a = W, b = H;
    for (let i = 0; i < 5; i++) {
      a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
      this.bl.push([RT(a, b), RT(a, b)]);
    }
    this.rts = [this.hdr, ...this.bl.flat()];
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  pass(m, t) {
    quad.material = m;
    this.r.setRenderTarget(t);
    this.r.render(qScene, qCam);
  }

  setLights(list) {
    this.lights = list || [];
    for (let i = 0; i < 4; i++) {
      const L = this.lights[i];
      if (!L) { U.uPtRad.value[i] = 0; continue; }
      U.uPtPos.value[i].copy(L.pos);
      U.uPtCol.value[i].set(L.color.x ?? L.color.r, L.color.y ?? L.color.g, L.color.z ?? L.color.b);
      U.uPtRad.value[i] = L.radius;
    }
  }

  shadows(focus) {
    const L = U.uKeyDir.value;
    const c = this.shCam;
    const C = focus || this.cam.position;
    c.position.copy(C).addScaledVector(L, 140);
    c.up.set(0, 1, 0);
    c.lookAt(C);
    c.updateMatrixWorld(true);
    c.updateProjectionMatrix();
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    U.uShM.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const swapped = [];
    this.scene.traverse(o => {
      if (o.isMesh && o.material?.userData?.depth) {
        swapped.push(o, o.material);
        o.material = o.material.userData.depth;
      }
    });
    this.r.setRenderTarget(this.shRT);
    this.r.setClearColor(1, 1, 1, 1);
    this.r.clear(true, true, false);
    this.r.render(this.scene, c);
    for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
  }

  render(dt, focus) {
    const r = this.r;
    U.uDt.value = dt;
    U.uCam.value.copy(this.cam.position);
    this.scene.updateMatrixWorld();
    this.cam.updateMatrixWorld(true);
    if (this.quality !== 'low') this.shadows(focus);
    r.setRenderTarget(this.hdr);
    r.setClearColor(0.05, 0.02, 0.04, 1);
    r.clear(true, true, false);
    r.info.autoReset = false;
    r.info.reset();
    r.render(this.scene, this.cam);
    r.render(this.fx, this.cam);
    this.drawCalls = r.info.render.calls;
    this.triangles = r.info.render.triangles;
    r.info.autoReset = true;

    this.mBright.uniforms.tC.value = this.hdr.texture;
    this.pass(this.mBright, this.bl[0][0]);
    let src = this.bl[0][0];
    for (let i = 0; i < this.bl.length; i++) {
      const [a, b] = this.bl[i];
      if (i) {
        this.mBlur.uniforms.tC.value = src.texture;
        this.mBlur.uniforms.uDir.value.set(1 / src.width, 0);
        this.pass(this.mBlur, a);
      }
      this.mBlur.uniforms.tC.value = (i ? a : src).texture;
      this.mBlur.uniforms.uDir.value.set(0, 1 / a.height);
      this.pass(this.mBlur, b);
      src = b;
    }
    // upsample accumulate
    let up = src;
    for (let i = this.bl.length - 2; i >= 0; i--) {
      this.mBlur.uniforms.tC.value = up.texture;
      this.mBlur.uniforms.uDir.value.set(1 / up.width, 0);
      this.pass(this.mBlur, this.bl[i][0]);
      up = this.bl[i][0];
    }
    const o = this.mOut.uniforms;
    o.tC.value = this.hdr.texture;
    o.tB.value = up.texture;
    this.pass(this.mOut, null);
  }

  setQuality(q) {
    this.quality = q === 'low' ? 'low' : 'high';
    this.scale = 1;
    this.radialOn = this.quality !== 'low';
    document.documentElement.classList.toggle('quality-low', this.quality === 'low');
    if (this.quality === 'low') this.grade.uRadial.value = 0;
    if (this.w) this.size(this.w, this.h);
  }
}

export { THREE };
