export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform float uTime, uDt;
uniform vec3 uCam, uKeyDir, uKeyCol, uAmbSky, uAmbGnd, uFogCol, uRimCol;
uniform vec4 uFog; // density, height falloff, baseY, unused
uniform vec3 uPtPos[4];
uniform vec3 uPtCol[4];
uniform float uPtRad[4];
uniform sampler2D uShadow;
uniform mat4 uShM;
uniform vec2 uShTexel;
uniform float uFlash;
float hash1(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x), f.y), f.z);
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm4(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.11+9.7; a*=.5; } return s; }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
`;

export const LIGHT = /* glsl */ `
float D_GGX(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Smith(float nl, float nv, float a){ float k=a*.5; return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k)+1e-5); }
vec3 F_Schlick(vec3 f0, float vh){ return f0+(1.-f0)*pow(1.-vh,5.); }
float shadowAt(vec3 P, vec3 N){
  vec4 sc = uShM * vec4(P + N*0.08 + uKeyDir*0.12, 1.);
  vec3 q = sc.xyz / max(sc.w, 1e-5);
  if(q.x<0.01||q.x>0.99||q.y<0.01||q.y>0.99||q.z>1.) return 1.;
  float s=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    float d = texture(uShadow, q.xy + vec2(x,y)*uShTexel).r;
    s += q.z - 0.0028 > d ? 0.18 : 1.;
  }
  return s/9.;
}
vec3 bumpN(vec3 N, vec3 P, float amp){
  float e=.045;
  float h = fbm(P*1.7);
  float hx = fbm((P+vec3(e,0,0))*1.7);
  float hy = fbm((P+vec3(0,e,0))*1.7);
  float hz = fbm((P+vec3(0,0,e))*1.7);
  vec3 g = vec3(hx-h, hy-h, hz-h)/e;
  return normalize(N - g*amp);
}
struct Surf { vec3 P,N,V,alb,emi; float rough, metal, ao, rim, sheen, wrap; };
vec3 shadePBR(Surf s){
  vec3 N=normalize(s.N), V=normalize(s.V), L=normalize(uKeyDir);
  float nl=dot(N,L), nv=max(dot(N,V),1e-3);
  float wrap = sat((nl + s.wrap)/(1.+s.wrap));
  vec3 f0 = mix(vec3(.04), s.alb, s.metal);
  vec3 H = normalize(L+V);
  float nh=sat(dot(N,H)), vh=sat(dot(V,H));
  float a=max(s.rough*s.rough, .003);
  float sh = shadowAt(s.P, N);
  vec3 spec = min(D_GGX(nh,a), 80.) * V_Smith(max(nl,0.), nv, a) * F_Schlick(f0, vh);
  vec3 diff = s.alb * (1.-s.metal) / PI;
  vec3 col = (diff + spec) * uKeyCol * wrap * sh;
  vec3 amb = mix(uAmbGnd, uAmbSky, N.y*.5+.5);
  col += amb * s.alb * (1.-s.metal) * s.ao;
  vec3 R = reflect(-V, N);
  col += mix(uAmbGnd, uAmbSky, R.y*.5+.5) * F_Schlick(f0, nv) * (1.-s.rough*.7) * .55;
  float rim = pow(1.-nv, 2.6) * s.rim;
  col += uRimCol * rim * mix(vec3(1.), s.alb, .35);
  float fres = pow(1.-nv, 3.0);
  float litSide = smoothstep(-0.2, 0.6, nl);
  float inkMask = smoothstep(0.55, 0.95, fres) * (1.0 - litSide * 0.6);
  float goldMask = smoothstep(0.35, 0.85, fres) * litSide;
  col = mix(col, vec3(0.071, 0.043, 0.094), inkMask * 0.72);
  col += vec3(1.0, 0.718, 0.012) * goldMask * 0.55 * s.rim;
  if(s.sheen>0.) col += s.sheen * pow(1.-nv, 3.) * .35 * sat(nl*.5+.5) * mix(vec3(1.), s.alb*1.6, .5);
  for(int i=0;i<4;i++){
    if(uPtRad[i]<=0.) continue;
    vec3 lv = uPtPos[i]-s.P; float d2=dot(lv,lv); float r=uPtRad[i];
    float att = sat(1.-d2/(r*r)); att*=att;
    vec3 Lp=lv*inversesqrt(max(d2,1e-4));
    float pnl=sat(dot(N,Lp));
    vec3 Hp=normalize(Lp+V);
    col += (diff + spec*0.35) * uPtCol[i] * pnl * att;
  }
  col += s.emi;
  float fres2 = pow(1.-nv, 3.0);
  float litSide2 = smoothstep(-0.2, 0.6, nl);
  float inkMask2 = smoothstep(0.55, 0.95, fres2) * (1.0 - litSide2 * 0.6);
  col = mix(col, vec3(0.071, 0.043, 0.094), inkMask2 * 0.55);
  col *= 1. + uFlash*1.8;
  float dist=length(s.P-uCam);
  float fog = 1.-exp(-uFog.x * dist * exp(-max(s.P.y-uFog.z,0.)*uFog.y));
  col = mix(col, uFogCol, min(sat(fog), 0.85));
  return col;
}
`;

export const PBR_VERT = /* glsl */ `
out vec3 vP; out vec3 vN; out vec2 vUv; out vec3 vC;
void main(){
  vec3 p = position;
  vec3 n = normal;
#ifdef USE_INSTANCING
  vec4 wp = instanceMatrix * vec4(p,1.);
  vP = (modelMatrix * wp).xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
#else
  vP = (modelMatrix * vec4(p,1.)).xyz;
  vN = normalize(mat3(modelMatrix) * n);
#endif
  vUv = uv;
#ifdef USE_COLOR
  vC = color;
#else
  vC = vec3(1.);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
}
`;

export const PBR_FRAG = /* glsl */ `
in vec3 vP; in vec3 vN; in vec2 vUv; in vec3 vC;
out vec4 o;
uniform vec3 uAlb, uEmi;
uniform float uMetal, uRough, uRim, uSheen, uWrap, uBump, uAO, uHit, uAlpha, uDissolve;
uniform float uPaint; // 0 default, 1 lava crack, 2 cloth, 3 scale, 4 rock, 5 gold filigree
void main(){
  Surf s;
  s.P = vP;
  s.V = uCam - vP;
  s.N = normalize(vN);
  if(!gl_FrontFacing) s.N = -s.N;
  if(uBump>0.) s.N = bumpN(s.N, vP, uBump);
  s.alb = uAlb * vC;
  s.emi = uEmi;
  s.rough = uRough;
  s.metal = uMetal;
  s.ao = uAO;
  s.rim = uRim;
  s.sheen = uSheen;
  s.wrap = uWrap;
  float n1 = fbm(vP*2.4);
  float n2 = fbm(vP*7.5+3.1);
  if(uPaint>0.5 && uPaint<1.5){
    float crack = smoothstep(.52,.78, n1) * smoothstep(.35,.7, n2);
    s.alb = mix(s.alb, vec3(.04,.02,.02), .35+.4*n2);
    s.emi += vec3(1.6,.28,.04)*crack*2.8 + vec3(1.8,.7,.12)*pow(crack,3.)*2.2;
    s.rough = mix(s.rough, .42, crack);
  } else if(uPaint>1.5 && uPaint<2.5){
    float fold = fbm(vec3(vUv*vec2(6.,10.), uTime*.15));
    s.alb *= .78 + .28*fold;
    s.sheen = max(s.sheen, .55);
    s.wrap = max(s.wrap, .35);
  } else if(uPaint>2.5 && uPaint<3.5){
    float sc = abs(sin(vUv.x*48.) * sin(vUv.y*36.));
    s.alb *= .82 + .22*sc;
    s.rough = mix(s.rough, s.rough*.7, sc);
    s.metal = mix(s.metal, min(1., s.metal+.12), sc);
  } else if(uPaint>3.5 && uPaint<4.5){
    s.alb *= .7 + .45*n1;
    s.rough = mix(.55,.92, n2);
    float crack = smoothstep(.62,.86, n1*n2*1.6);
    s.emi += vec3(1.4,.22,.03)*crack*1.8;
  } else if(uPaint>4.5){
    float fil = abs(sin(vUv.x*30.+n1*4.) * sin(vUv.y*22.));
    s.alb = mix(s.alb, s.alb*1.25+vec3(.08,.05,.01), fil);
    s.emi += uAlb * fil * .15;
  }
  if(uDissolve>0.001){
    float dn = fbm(vP*1.7);
    float edge = dn - uDissolve;
    if(edge<0.) discard;
    float band = 1. - smoothstep(0., 0.08, edge);
    s.emi += mix(vec3(.07,.04,.09), vec3(1.,.42,0.), smoothstep(0.,.5, band)) * band * 2.4;
  }
  if(uHit>0.02){
    s.emi = mix(s.emi, vec3(1.), sat(uHit));
  }
  vec3 c = shadePBR(s);
  o = vec4(c, uAlpha);
}
`;

export const DEPTH_VERT = /* glsl */ `
void main(){
#ifdef USE_INSTANCING
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position,1.);
#else
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.);
#endif
}
`;
export const DEPTH_FRAG = /* glsl */ `
out vec4 o; void main(){ o = vec4(gl_FragCoord.z,0.,0.,1.); }
`;
