// Hero scene: "chaos in, rhythm out".
// Tangled neon ribbons and sparks stream in from the left, pass through a beating glass heart
// (anatomical model, src/assets/heart.bin), and leave on the right as ordered parallel lines that
// carry an ECG trace in time with the beat. A particle wave lies underneath and every beat sends a
// ripple across it. Post-processing uses the built-in three.js passes: Afterimage (motion trails),
// UnrealBloom, RGBShift (chromatic aberration), Film (grain), Vignette and Output.
// Almost everything moves in vertex shaders; the CPU updates a handful of uniforms per frame.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RGBShiftShader } from 'three/addons/shaders/RGBShiftShader.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

// Heart position in the world. Ribbons converge here.
const HX = 0.0;
const HY = 2.1;
const HZ = -1.0;
const ECG_L = 8.0; // spatial wavelength of the ECG trace on the ordered lines

const SHARED = /* glsl */ `
  uniform float uTime;
  uniform float uBeatPhase;  // accumulated beats (not wrapped)
  uniform float uBeatAge;    // seconds since the last R wave
  uniform vec3 uMouse;       // xz on the ground, y = strength
  uniform float uPulseAge;
  uniform float uPulseAmp;
  uniform float uLanes;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;

  const vec3 H = vec3(${HX.toFixed(2)}, ${HY.toFixed(2)}, ${HZ.toFixed(2)});

  vec3 grad(float u) {
    u = clamp(u, 0.0, 1.0) * 3.0;
    if (u < 1.0) return mix(uC0, uC1, u);
    if (u < 2.0) return mix(uC1, uC2, u - 1.0);
    return mix(uC2, uC3, u - 2.0);
  }
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float g(float x, float m, float s) { float d = (x - m) / s; return exp(-d * d); }
  // One heartbeat on the ECG: P, Q, R, S, T.
  float ecg(float ph) {
    ph = fract(ph);
    return 0.13 * g(ph, 0.10, 0.028) - 0.16 * g(ph, 0.205, 0.010) + 1.0 * g(ph, 0.235, 0.014)
         - 0.30 * g(ph, 0.265, 0.012) + 0.26 * g(ph, 0.44, 0.045);
  }
  float beatRing(vec2 p) {
    float d = length(p - H.xz);
    float r = uBeatAge * 6.0;
    return exp(-uBeatAge * 1.6) * exp(-pow(d - r, 2.0) * 0.9);
  }
  float pulseRing(vec2 p) {
    float d = length(p - H.xz);
    float r = uPulseAge * 7.5;
    return uPulseAmp * exp(-uPulseAge * 0.8) * exp(-pow(d - r, 2.0) * 0.5);
  }
  float mouseBump(vec2 p) {
    vec2 d = p - uMouse.xz;
    return uMouse.y * exp(-dot(d, d) * 0.35);
  }
  float waveH(vec2 p, float t) {
    // rougher on the chaotic left, calmer on the ordered right
    float rough = mix(1.45, 0.55, smoothstep(-9.0, 9.0, p.x));
    float h = sin(p.x * 0.42 + t * 0.55) * 0.5;
    h += sin(p.x * 0.85 - p.y * 0.55 + t * 0.8) * 0.26 * rough;
    h += sin(p.y * 0.75 + p.x * 0.18 + t * 0.35) * 0.32;
    h += sin(p.x * 1.7 + p.y * 1.3 - t * 1.6) * 0.12 * rough * rough;
    return h * 0.85;
  }
  float laneY(float lane) {
    return H.y + (lane - (uLanes - 1.0) * 0.5) * 0.17;
  }
  // Centre line of ribbon i at parameter u (0..1): chaos (x < 0) → heart → order (x > 0).
  vec3 ribbonPos(float u, float i, float t) {
    float x = mix(-17.0, 17.0, u);
    float ph = hash(i + 1.0) * 6.283;
    float ph2 = hash(i + 7.0) * 6.283;
    float ph3 = hash(i + 13.0) * 6.283;
    float f1 = 0.35 + hash(i + 3.0) * 0.5;
    float f2 = 0.9 + hash(i + 5.0) * 0.9;
    float sp = 0.6 + hash(i + 9.0) * 1.2;

    // chaos amplitude grows away from the heart
    float a = smoothstep(0.5, 9.0, -x) * (1.0 + hash(i + 17.0) * 1.3);
    float yc = sin(x * f1 + t * sp + ph) * 0.9 + sin(x * f2 - t * sp * 1.9 + ph2) * 0.45
             + sin(x * 0.21 + t * 0.4 + ph3) * 0.8;
    float zc = sin(x * f1 * 0.7 - t * sp * 0.8 + ph2) * 1.8 + sin(x * f2 * 0.6 + t * 1.3 + ph) * 0.6;

    // order: one lane per ribbon, with the ECG trace travelling outwards
    float o = smoothstep(0.4, 3.2, x);
    float lane = mod(i, uLanes);
    float trace = ecg(uBeatPhase - x / ${ECG_L.toFixed(1)}) * 0.42 * (0.75 + 0.25 * hash(i + 21.0));

    float y = H.y + yc * a + (laneY(lane) - H.y + trace) * o;
    float z = H.z + zc * a + (lane - (uLanes - 1.0) * 0.5) * 0.06 * o;
    y += mouseBump(vec2(x, z)) * 0.9 * (1.0 - o * 0.6) + pulseRing(vec2(x, z)) * 1.2;
    return vec3(x, y, z);
  }
`;

const waveVert = /* glsl */ `
  ${SHARED}
  uniform float uSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float h = waveH(p.xz, uTime);
    float bump = mouseBump(p.xz);
    float ring = beatRing(p.xz) * 0.55 + pulseRing(p.xz);
    p.y = h + bump * 1.3 + ring * 1.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float u = (p.x + 16.0) / 32.0;
    float crest = smoothstep(-0.3, 0.9, h);
    float depth = smoothstep(-11.0, 2.0, p.z);
    vec3 base = vec3(0.5, 0.51, 0.62);
    vColor = mix(base, grad(u), 0.25 + 0.5 * crest + 0.6 * bump + ring) * (0.2 + 0.4 * crest + 1.6 * ring + 0.7 * bump) * (0.55 + 0.6 * depth);
    float edge = smoothstep(16.0, 11.0, abs(p.x)) * smoothstep(-11.0, -5.0, p.z) * smoothstep(6.0, 2.5, p.z);
    float size = uSize * uPixelRatio * (1.0 + ring * 0.9 + bump * 0.5) / -mv.z;
    float minSize = 2.0 * uPixelRatio;
    float e = 0.12;
    float dx = (waveH(position.xz + vec2(e, 0.0), uTime) - waveH(position.xz - vec2(e, 0.0), uTime)) / (2.0 * e);
    float dz = (waveH(position.xz + vec2(0.0, e), uTime) - waveH(position.xz - vec2(0.0, e), uTime)) / (2.0 * e);
    vec3 nrm = normalize(vec3(-dx, 1.0, -dz));
    float facing = abs(dot(nrm, normalize(cameraPosition - p)));
    vAlpha = edge * smoothstep(0.04, 0.3, facing) * min(1.0, pow(size / minSize, 2.0));
    gl_PointSize = max(size, minSize);
  }
`;

const dotFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float a = smoothstep(0.25, 0.0, d);
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }
`;

const ribbonVert = /* glsl */ `
  ${SHARED}
  attribute float aSide;
  attribute float aIdx;
  uniform float uWidth;
  varying vec3 vColor;
  varying float vSide;
  varying float vFade;
  void main() {
    float u = position.x;
    vec3 c = ribbonPos(u, aIdx, uTime);
    vec3 n = ribbonPos(min(u + 0.0015, 1.0), aIdx, uTime) - ribbonPos(max(u - 0.0015, 0.0), aIdx, uTime);
    vec3 side = normalize(cross(normalize(n), vec3(0.0, 0.0, 1.0)));
    float order = smoothstep(0.4, 3.2, c.x);
    float w = uWidth * mix(0.6 + hash(aIdx + 11.0) * 1.3, 0.85, order) * (1.0 + pulseRing(c.xz) * 2.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(c + side * aSide * w, 1.0);

    // chaos burns white-violet and flickers; order takes the palette, lane by lane
    float flick = 0.75 + 0.25 * sin(uTime * 9.0 + aIdx * 3.1 + c.x * 2.0);
    vec3 hot = mix(vec3(1.0), uC2, 0.35 + 0.4 * hash(aIdx + 2.0)) * flick;
    vec3 calm = grad(mod(aIdx, uLanes) / max(uLanes - 1.0, 1.0));
    float spike = ecg(uBeatPhase - c.x / ${ECG_L.toFixed(1)});
    float glow = 0.8 + pulseRing(c.xz) * 2.5 + mouseBump(c.xz) * 0.5 + spike * 1.6 * order;
    vColor = mix(hot, calm, order) * glow * (1.0 - 0.8 * g(c.x, H.x, 1.1)) * mix(0.75, 1.0, order);
    vSide = aSide;
    vFade = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.86, u);
  }
`;

const ribbonFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vSide;
  varying float vFade;
  void main() {
    float a = pow(1.0 - abs(vSide), 1.6) * vFade;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

const nodeVert = /* glsl */ `
  ${SHARED}
  attribute float aIdx;
  attribute float aSpeed;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float u = fract(position.x + uTime * aSpeed);
    vec3 p = ribbonPos(u, aIdx, uTime);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = mix(grad(u), vec3(1.0), 0.55) * (1.2 + pulseRing(p.xz) * 3.0);
    vAlpha = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.9, u) * (1.0 - g(p.x, H.x, 1.2));
    gl_PointSize = 48.0 * uPixelRatio / -mv.z;
  }
`;

// Sparks: on the left they swirl in and get sucked into the heart; on the right they leave in lanes.
const sparkVert = /* glsl */ `
  ${SHARED}
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float s1 = position.x, s2 = position.y, s3 = position.z;
    float right = step(0.7, s1);
    float s = fract(s2 + uTime * (0.07 + s3 * 0.12) * (1.0 + right * 0.6));
    vec3 p;
    if (right < 0.5) {
      float k = pow(s, 0.65);
      float spread = 1.0 - k;
      float x = mix(-17.0, H.x - 0.5, k);
      float sw = uTime * (1.5 + s3 * 2.0) + s1 * 40.0;
      p = vec3(x,
               H.y + (s3 - 0.5) * 7.0 * spread + sin(sw) * 0.6 * spread,
               H.z + (fract(s1 * 7.31) - 0.5) * 7.0 * spread + cos(sw * 0.8) * 0.6 * spread);
      vColor = mix(vec3(1.0), uC2, 0.3 + 0.5 * fract(s1 * 3.7)) * (0.8 + 0.4 * k) * (1.0 - 0.7 * smoothstep(0.75, 1.0, k));
      vAlpha = smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.94, s);
    } else {
      float lane = floor(fract(s3 * 13.7) * uLanes);
      float x = mix(H.x + 0.8, 17.0, s);
      p = vec3(x, laneY(lane) + ecg(uBeatPhase - x / ${ECG_L.toFixed(1)}) * 0.42, H.z + (lane - (uLanes - 1.0) * 0.5) * 0.06);
      vColor = grad(lane / max(uLanes - 1.0, 1.0)) * 1.3;
      vAlpha = smoothstep(0.0, 0.1, s) * smoothstep(1.0, 0.85, s);
    }
    p.y += pulseRing(p.xz) * 1.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = (14.0 + 18.0 * fract(s1 * 11.3)) * uPixelRatio / -mv.z;
    float minSize = 1.5 * uPixelRatio;
    vAlpha *= min(1.0, pow(size / minSize, 2.0)) * (0.7 + 0.3 * sin(uTime * 12.0 + s1 * 90.0));
    gl_PointSize = max(size, minSize);
  }
`;

// Glass heart: iridescent fresnel rim, both faces added together so the inner walls show through.
const heartVert = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform float uAppear;
  attribute vec3 aNormal;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vObj;
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() {
    vec3 n = normalize(aNormal);
    vec3 p = position;
    // assemble from shards on first appearance
    float shard = (1.0 - uAppear);
    p += n * shard * (1.2 + hash3(floor(position * 9.0)) * 2.5);
    // beat: contract, with a faint travelling ripple over the surface
    p *= 1.0 + uBeat * 0.075 + sin(position.y * 8.0 - uTime * 6.0) * 0.006 * uBeat;
    vObj = position;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * n);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const heartFrag = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform float uAppear;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vObj;
  vec3 grad(float u) {
    u = fract(u) * 3.0;
    if (u < 1.0) return mix(uC0, uC1, u);
    if (u < 2.0) return mix(uC1, uC2, u - 1.0);
    return mix(uC2, uC3, u - 2.0);
  }
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float f = 1.0 - abs(dot(n, normalize(vV)));
    float fres = pow(f, 2.4);
    // thin-film style hue shift across the surface
    vec3 irid = grad(f * 0.9 + vObj.y * 0.35 + vObj.x * 0.2 + uTime * 0.04);
    vec3 col = irid * (0.03 + fres * 0.95) + vec3(1.0) * pow(f, 8.0) * 0.7;
    // light sweeping over the glass
    float sweep = smoothstep(0.08, 0.0, abs(vObj.y + vObj.x * 0.4 - mod(uTime * 0.5, 3.6) + 1.8));
    col += vec3(0.8, 0.85, 1.0) * sweep * 0.35 * (0.3 + fres);
    col *= 0.75 + uBeat * 0.7;
    float back = gl_FrontFacing ? 1.0 : 0.4;
    gl_FragColor = vec4(col * back * uAppear, 1.0);
  }
`;

// Light inside the heart, flaring with every beat.
const coreVert = /* glsl */ `
  uniform float uBeat;
  uniform float uPixelRatio;
  uniform float uAppear;
  varying float vI;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vI = (0.12 + uBeat * 0.45) * (0.4 + 0.6 * uAppear);
    gl_PointSize = (420.0 + uBeat * 260.0) * uPixelRatio / -mv.z;
  }
`;
const coreFrag = /* glsl */ `
  uniform vec3 uC1; uniform vec3 uC2;
  varying float vI;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float a = pow(1.0 - d, 3.0);
    gl_FragColor = vec4(mix(uC2, uC1, 0.4) * a * vI, 1.0);
  }
`;

function quality(width) {
  if (width < 600) return { gx: 140, gz: 64, ribbons: 14, lanes: 9, seg: 520, sparks: 500, trails: false };
  if (width < 1100) return { gx: 210, gz: 90, ribbons: 18, lanes: 11, seg: 700, sparks: 900, trails: true };
  return { gx: 290, gz: 116, ribbons: 22, lanes: 13, seg: 900, sparks: 1400, trails: true };
}

/** Decodes src/assets/heart.bin (layout in git history: scripts/heart.mjs). */
function heartGeometry(buffer) {
  const [nv, ni] = new Uint32Array(buffer, 0, 2);
  const pad = (v) => (v + 3) & ~3;
  let o = 8;
  const P = new Int16Array(buffer, o, nv * 3);
  o += pad(nv * 6);
  o += nv * 4; // uvs, unused here
  const I = new Uint16Array(buffer, o, ni);
  o += pad(ni * 2);
  const N = new Int8Array(buffer, o, nv * 4);
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = P[i * 3 + k] / 32767;
      nor[i * 3 + k] = N[i * 4 + k] / 127;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aNormal', new BufferAttribute(nor, 3));
  geo.setIndex(new BufferAttribute(new Uint16Array(I), 1));
  return geo;
}

export function createScene(canvas, { palette, heartUrl, reducedMotion = false, onFirstFrame, onBeat } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(new Color().setRGB(0.00016, 0.00016, 0.0002, LinearSRGBColorSpace), 1);
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 90);
  const heartPos = new Vector3(HX, HY, HZ);
  const lookAt = heartPos.clone();
  const camBase = new Vector3(0, 3.6, 13);

  const colors = palette.map((c) => new Color(c));
  const target = palette.map((c) => new Color(c));
  const q = quality(canvas.clientWidth || window.innerWidth);
  const uniforms = {
    uTime: { value: 0 },
    uBeatPhase: { value: 0 },
    uBeatAge: { value: 9 },
    uBeat: { value: 0 },
    uAppear: { value: 0 },
    uMouse: { value: new Vector3(0, 0, 0) },
    uPulseAge: { value: 99 },
    uPulseAmp: { value: 0 },
    uLanes: { value: q.lanes },
    uC0: { value: colors[0] },
    uC1: { value: colors[1] },
    uC2: { value: colors[2] },
    uC3: { value: colors[3] },
    uPixelRatio: { value: dpr },
    uSize: { value: 34 },
    uWidth: { value: 0.022 },
  };
  const additive = { uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending };

  // Particle wave
  const wavePos = new Float32Array(q.gx * q.gz * 3);
  for (let z = 0, k = 0; z < q.gz; z++) {
    for (let x = 0; x < q.gx; x++, k += 3) {
      wavePos[k] = -16 + (32 * x) / (q.gx - 1);
      wavePos[k + 2] = -11 + (17 * z) / (q.gz - 1);
    }
  }
  const waveGeo = new BufferGeometry();
  waveGeo.setAttribute('position', new BufferAttribute(wavePos, 3));
  const wave = new Points(waveGeo, new ShaderMaterial({ ...additive, vertexShader: waveVert, fragmentShader: dotFrag }));

  // Ribbons
  const verts = q.ribbons * q.seg * 2;
  const rPos = new Float32Array(verts * 3);
  const rSide = new Float32Array(verts);
  const rIdx = new Float32Array(verts);
  const index = new Uint32Array(q.ribbons * (q.seg - 1) * 6);
  for (let r = 0, v = 0, ii = 0; r < q.ribbons; r++) {
    for (let s = 0; s < q.seg; s++) {
      for (const side of [-1, 1]) {
        rPos[v * 3] = s / (q.seg - 1);
        rSide[v] = side;
        rIdx[v] = r;
        v++;
      }
      if (s < q.seg - 1) {
        const a = (r * q.seg + s) * 2;
        index.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], ii);
        ii += 6;
      }
    }
  }
  const ribbonGeo = new BufferGeometry();
  ribbonGeo.setAttribute('position', new BufferAttribute(rPos, 3));
  ribbonGeo.setAttribute('aSide', new BufferAttribute(rSide, 1));
  ribbonGeo.setAttribute('aIdx', new BufferAttribute(rIdx, 1));
  ribbonGeo.setIndex(new BufferAttribute(index, 1));
  const ribbons = new Mesh(ribbonGeo, new ShaderMaterial({ ...additive, vertexShader: ribbonVert, fragmentShader: ribbonFrag }));

  // Travelling packets
  const nCount = q.ribbons * 3;
  const nPos = new Float32Array(nCount * 3);
  const nIdx = new Float32Array(nCount);
  const nSpeed = new Float32Array(nCount);
  for (let i = 0; i < nCount; i++) {
    nPos[i * 3] = (i * 0.618) % 1;
    nIdx[i] = i % q.ribbons;
    nSpeed[i] = 0.02 + ((i * 37) % 10) / 300;
  }
  const nodeGeo = new BufferGeometry();
  nodeGeo.setAttribute('position', new BufferAttribute(nPos, 3));
  nodeGeo.setAttribute('aIdx', new BufferAttribute(nIdx, 1));
  nodeGeo.setAttribute('aSpeed', new BufferAttribute(nSpeed, 1));
  const nodes = new Points(nodeGeo, new ShaderMaterial({ ...additive, vertexShader: nodeVert, fragmentShader: dotFrag }));

  // Sparks
  const sPos = new Float32Array(q.sparks * 3);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < sPos.length; i++) sPos[i] = rnd();
  const sparkGeo = new BufferGeometry();
  sparkGeo.setAttribute('position', new BufferAttribute(sPos, 3));
  const sparks = new Points(sparkGeo, new ShaderMaterial({ ...additive, vertexShader: sparkVert, fragmentShader: dotFrag }));

  // Heart core light (shown before the mesh loads too, so the centre is never empty)
  const coreGeo = new BufferGeometry();
  coreGeo.setAttribute('position', new BufferAttribute(new Float32Array([HX, HY, HZ]), 3));
  const core = new Points(coreGeo, new ShaderMaterial({ ...additive, vertexShader: coreVert, fragmentShader: coreFrag }));

  const objects = [wave, ribbons, nodes, sparks, core];
  objects.forEach((o) => {
    o.frustumCulled = false;
    scene.add(o);
  });

  // Glass heart, fetched after the scene is already running
  let heart = null;
  let heartScale = 1.0;
  let disposed = false;
  if (heartUrl) {
    fetch(heartUrl)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((buf) => {
        if (disposed) return;
        const geo = heartGeometry(buf);
        heart = new Mesh(
          geo,
          new ShaderMaterial({ ...additive, side: DoubleSide, vertexShader: heartVert, fragmentShader: heartFrag }),
        );
        heart.position.copy(heartPos);
        heart.scale.setScalar(heartScale);
        heart.frustumCulled = false;
        heart.renderOrder = 2;
        scene.add(heart);
        objects.push(heart);
      })
      .catch(() => {}); // without the mesh the core light and ribbons still read as a heart
  }

  // Post-processing: all built-in passes
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const trails = new AfterimagePass(0.78);
  trails.enabled = q.trails && !reducedMotion;
  composer.addPass(trails);
  const bloomBase = 0.7;
  const bloom = new UnrealBloomPass(new Vector2(256, 256), bloomBase, 0.45, 0.3);
  composer.addPass(bloom);
  const shift = new ShaderPass(RGBShiftShader);
  shift.uniforms.amount.value = 0.0012;
  shift.uniforms.angle.value = 0;
  composer.addPass(shift);
  const film = new FilmPass(0.22, false);
  composer.addPass(film);
  const vignette = new ShaderPass(VignetteShader);
  vignette.uniforms.offset.value = 0.95;
  vignette.uniforms.darkness.value = 1.25;
  composer.addPass(vignette);
  composer.addPass(new OutputPass());

  let useComposer = true;
  function draw() {
    if (useComposer) {
      try {
        composer.render();
        if (!drawn && renderer.getContext().getError() === 0) return;
        if (drawn) return;
      } catch (err) {
        console.warn('Hero: post-processing disabled', err);
      }
      useComposer = false;
    }
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  // Sizing: the camera looks at the heart, and a view offset places it low in the frame,
  // under the headline.
  let size = '';
  let drawn = false;
  let W = 1;
  let Hh = 1;
  let heartAt = 0.72;
  function resize(force = false) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (!force && size === `${w}x${h}`)) return;
    size = `${w}x${h}`;
    W = w;
    Hh = h;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    const portrait = camera.aspect < 0.9;
    const pull = Math.max(1, 1.45 / camera.aspect);
    camBase.set(0, 3.6 + (pull - 1) * 0.8, 13 * Math.min(pull, 1.75));
    heartScale = portrait ? 1.3 : 1.1;
    if (heart) heart.scale.setScalar(heartScale);
    heartAt = portrait ? 0.865 : h < 780 ? 0.82 : 0.79;
    camera.setViewOffset(w, h, 0, -(heartAt - 0.5) * h, w, h);
    camera.updateProjectionMatrix();
    if (drawn) draw();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  // Pointer: parallax, a lift in the wave, and the heart speeds up when you come close
  const pointer = new Vector2(0, 0);
  const mouseTarget = new Vector3(0, 0, 0);
  let inside = false;
  let nearHeart = 0;
  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) {
      inside = false;
      return;
    }
    inside = true;
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = -((e.clientY - r.top) / r.height) * 2 + 1;
    pointer.set(nx, ny);
    mouseTarget.set(nx * 13, 0, -1 - ny * 3);
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - heartAt;
    nearHeart = Math.max(0, 1 - Math.hypot(dx * (W / Hh), dy) / 0.22);
  }
  const onLeave = () => {
    inside = false;
    nearHeart = 0;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  // Scroll from the page: 0 at the top of the hero, 1 when it has scrolled away
  let scroll = 0;
  let scrollVel = 0;

  // Loop
  let visible = true;
  let raf = 0;
  let last = performance.now();
  let t = 0;
  let pulseAt = -99;
  let beatPhase = 0.6;
  let lastBeat = -9;
  let bpm = 68;
  let shownBpm = 0;
  let frames = 0;
  let slow = 0;
  let slowWindows = 0;
  let steps = 0;
  const bootAt = performance.now();
  const timeScale = reducedMotion ? 0.15 : 1;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  });
  io.observe(canvas);
  const onVis = () => !document.hidden && start();
  document.addEventListener('visibilitychange', onVis);

  const gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt * timeScale;
    uniforms.uTime.value = t;

    // Heart rhythm: 68 bpm at rest, faster when the pointer is near or after a pulse
    const age = now / 1000 - pulseAt;
    const excite = Math.max(nearHeart * 0.6, age < 5 ? Math.exp(-age * 0.5) : 0);
    const want = 68 + excite * 54;
    bpm += (want - bpm) * (1 - Math.exp(-dt * 1.5));
    const before = beatPhase;
    beatPhase += (dt * timeScale * bpm) / 60;
    // R wave sits at phase 0.235 of each beat
    if (Math.floor(before - 0.235) !== Math.floor(beatPhase - 0.235)) lastBeat = t;
    const ph = beatPhase - Math.floor(beatPhase);
    const beat = gauss(ph, 0.25, 0.05) + 0.55 * gauss(ph, 0.46, 0.06);
    uniforms.uBeatPhase.value = beatPhase;
    uniforms.uBeatAge.value = t - lastBeat;
    uniforms.uBeat.value = reducedMotion ? beat * 0.3 : beat;
    const rb = Math.round(bpm);
    if (onBeat && rb !== shownBpm) {
      shownBpm = rb;
      onBeat(rb);
    }

    uniforms.uAppear.value = Math.min(1, uniforms.uAppear.value + dt * (heart ? 0.45 : 0));
    uniforms.uPulseAge.value = age;
    uniforms.uPulseAmp.value = age < 6 ? (reducedMotion ? 0.35 : 1) : 0;

    // Post-processing reacts to the beat, pulses and scroll speed
    scrollVel *= Math.exp(-dt * 4);
    const kick = (age < 2 ? Math.exp(-age * 2.2) : 0) + Math.min(1, Math.abs(scrollVel) * 0.6);
    bloom.strength = bloomBase + beat * 0.18 + kick * 0.6;
    shift.uniforms.amount.value = 0.0009 + beat * 0.0009 + kick * 0.004;
    shift.uniforms.angle.value = t * 0.3;
    if (trails.enabled) trails.uniforms.damp.value = 0.74 + Math.min(0.18, kick * 0.2);

    const m = uniforms.uMouse.value;
    const k = 1 - Math.exp(-dt * 4);
    m.x += (mouseTarget.x - m.x) * k;
    m.z += (mouseTarget.z - m.z) * k;
    m.y += ((inside ? 1 : 0) - m.y) * (1 - Math.exp(-dt * 2.5));

    const ck = 1 - Math.exp(-dt * 2.2);
    colors.forEach((c, i) => c.lerp(target[i], ck));

    // Camera: pointer parallax, and a dolly towards the heart while the hero scrolls away
    const par = reducedMotion ? 0 : 1;
    const dolly = reducedMotion ? 0 : scroll;
    camera.position.x += (camBase.x + pointer.x * 1.2 * par - camera.position.x) * k;
    camera.position.y += (camBase.y + pointer.y * 0.6 * par + dolly * 1.5 - camera.position.y) * k;
    camera.position.z += (camBase.z * (1 - dolly * 0.45) - camera.position.z) * k;
    camera.lookAt(lookAt);

    if (heart) {
      heart.rotation.y = Math.sin(t * 0.25) * 0.55 + pointer.x * 0.5 * par + dolly * 1.2;
      heart.rotation.x = -0.12 + pointer.y * -0.25 * par;
      heart.rotation.z = Math.sin(t * 0.18) * 0.06;
    }

    draw();
    drawn = true;
    if (onFirstFrame) {
      onFirstFrame();
      onFirstFrame = null;
    }

    // Adaptive quality: after warm-up and two slow windows in a row, drop trails, then resolution.
    frames++;
    if (dt > 0.024) slow++;
    if (frames === 90) {
      slowWindows = now - bootAt > 3000 && slow > 60 ? slowWindows + 1 : 0;
      if (slowWindows >= 2 && steps < 3) {
        steps++;
        slowWindows = 0;
        if (trails.enabled) trails.enabled = false;
        else if (dpr > 1) {
          dpr = Math.max(1, dpr - 0.25);
          renderer.setPixelRatio(dpr);
          uniforms.uPixelRatio.value = dpr;
          resize(true);
        }
      }
      frames = 0;
      slow = 0;
    }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  start();

  return {
    renderer,
    get dpr() {
      return dpr;
    },
    pulse() {
      pulseAt = performance.now() / 1000;
      start();
    },
    setPalette(list) {
      list.forEach((c, i) => target[i].set(c));
    },
    setScroll(p) {
      scrollVel += (p - scroll) * 30;
      scroll = p;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
      objects.forEach((o) => {
        o.geometry.dispose();
        o.material.dispose();
      });
      composer.dispose();
      renderer.dispose();
    },
  };
}
