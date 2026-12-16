// Hero scene in the STN Platform style: a plasma heart (procedural, one shader quad) that beats,
// warps and swirls like a living orb, three thin ECG telemetry lines through it, a calm particle
// wave underneath that ripples with every beat, and faint star dust.
// Post-processing: UnrealBloom, RGBShift (only during a pulse), Film grain, Vignette, Output.
// The caller gets the heart's screen position (to draw the dial) and a slow telemetry tick.
import {
  AdditiveBlending,
  DoubleSide,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  LinearSRGBColorSpace,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RGBShiftShader } from 'three/addons/shaders/RGBShiftShader.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

const H = new Vector3(0, 2.2, -1); // heart centre in the world
const ECG_L = 7.0; // spatial wavelength of one beat on the ECG lines
const FOV = 34;

const SHARED = /* glsl */ `
  uniform float uTime;
  uniform float uBeatPhase;
  uniform float uBeatAge;
  uniform float uPulseAge;
  uniform float uPulseAmp;
  uniform vec3 uMouse;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  const vec3 HC = vec3(${H.x.toFixed(2)}, ${H.y.toFixed(2)}, ${H.z.toFixed(2)});

  vec3 grad(float u) {
    u = clamp(u, 0.0, 1.0) * 3.0;
    if (u < 1.0) return mix(uC0, uC1, u);
    if (u < 2.0) return mix(uC1, uC2, u - 1.0);
    return mix(uC2, uC3, u - 2.0);
  }
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float g(float x, float m, float s) { float d = (x - m) / s; return exp(-d * d); }
  float ecg(float ph) {
    ph = fract(ph);
    return 0.12 * g(ph, 0.10, 0.028) - 0.15 * g(ph, 0.205, 0.010) + 1.0 * g(ph, 0.235, 0.013)
         - 0.28 * g(ph, 0.265, 0.012) + 0.24 * g(ph, 0.44, 0.045);
  }
  float beatRing(vec2 p) {
    float d = length(p - HC.xz);
    return exp(-uBeatAge * 1.5) * exp(-pow(d - uBeatAge * 5.5, 2.0) * 0.8);
  }
  float pulseRing(vec2 p) {
    float d = length(p - HC.xz);
    return uPulseAmp * exp(-uPulseAge * 0.8) * exp(-pow(d - uPulseAge * 7.0, 2.0) * 0.5);
  }
  float mouseBump(vec2 p) {
    vec2 d = p - uMouse.xz;
    return uMouse.y * exp(-dot(d, d) * 0.3);
  }
  float waveH(vec2 p, float t) {
    float h = sin(p.x * 0.38 + t * 0.45) * 0.45;
    h += sin(p.x * 0.8 - p.y * 0.5 + t * 0.65) * 0.22;
    h += sin(p.y * 0.7 + p.x * 0.16 + t * 0.3) * 0.3;
    return h * 0.8;
  }
`;

// Particle wave (synth topography)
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
    float ring = beatRing(p.xz) * 0.5 + pulseRing(p.xz);
    p.y = h + bump * 0.9 + ring * 1.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float u = (p.x + 16.0) / 32.0;
    float crest = smoothstep(-0.3, 0.8, h);
    float depth = smoothstep(-12.0, 2.0, p.z);
    vColor = mix(vec3(0.45, 0.46, 0.58), grad(u), 0.25 + 0.45 * crest + ring) * (0.16 + 0.32 * crest + 1.5 * ring + 0.5 * bump) * (0.5 + 0.6 * depth);
    float edge = smoothstep(16.0, 11.0, abs(p.x)) * smoothstep(-12.0, -6.0, p.z) * smoothstep(6.0, 2.5, p.z);
    float size = uSize * uPixelRatio * (1.0 + ring * 0.8) / -mv.z;
    float minSize = 2.0 * uPixelRatio;
    float e = 0.12;
    float dx = (waveH(position.xz + vec2(e, 0.0), uTime) - waveH(position.xz - vec2(e, 0.0), uTime)) / (2.0 * e);
    float dz = (waveH(position.xz + vec2(0.0, e), uTime) - waveH(position.xz - vec2(0.0, e), uTime)) / (2.0 * e);
    float facing = abs(dot(normalize(vec3(-dx, 1.0, -dz)), normalize(cameraPosition - p)));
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
    gl_FragColor = vec4(vColor * smoothstep(0.25, 0.0, d) * vAlpha, 1.0);
  }
`;

// Synthwave grid on the same rolling surface as the particle wave: lines run towards the
// viewer and the cross lines scroll in, so the floor keeps flowing under the heart.
const gridVert = /* glsl */ `
  ${SHARED}
  attribute float aScroll;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    if (aScroll > 0.5) p.z = -12.0 + mod(p.z + 12.0 + uTime * 0.55, 18.0);
    float h = waveH(p.xz, uTime);
    float ring = beatRing(p.xz) * 0.5 + pulseRing(p.xz);
    p.y = h + mouseBump(p.xz) * 0.9 + ring * 1.3 - 0.02;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float u = (p.x + 16.0) / 32.0;
    float depth = smoothstep(-12.0, 3.0, p.z);
    vColor = grad(u) * (0.1 + 0.16 * depth + 0.9 * ring);
    vAlpha = smoothstep(16.0, 10.0, abs(p.x)) * smoothstep(-12.0, -7.0, p.z) * smoothstep(6.0, 2.0, p.z);
  }
`;
const gridFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() { gl_FragColor = vec4(vColor * vAlpha, 1.0); }
`;

// Synthwave sun low on the horizon behind the heart, its lower half cut by bands that drift down.
const sunVert = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const sunFrag = /* glsl */ `
  uniform float uTime;
  uniform float uAppear;
  uniform float uBeat;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float disc = smoothstep(1.0, 0.985, r);
    float y = vP.y * 0.5 + 0.5;                      // 0 bottom, 1 top
    vec3 col = mix(uC1, mix(uC3, vec3(1.0, 0.8, 0.95), 0.25), smoothstep(0.1, 0.95, y));
    // bands: thicker towards the bottom, sliding downwards
    float k = smoothstep(0.55, 0.0, y);
    float band = step(k * 0.55, fract(vP.y * 7.0 + uTime * 0.18));
    float glow = exp(-max(r - 1.0, 0.0) * 5.0) * 0.1 * smoothstep(2.0, 1.3, r); // fades out before the quad's edge
    vec3 c = col * (disc * mix(1.0, band, step(y, 0.55)) * 0.2 + glow * (1.0 - disc));
    gl_FragColor = vec4(c * uAppear * (0.9 + uBeat * 0.15), 1.0);
  }
`;

// Faint star dust behind everything
const dustVert = /* glsl */ `
  ${SHARED}
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.2 + p.x * 0.6) * 0.15;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = vec3(0.75, 0.76, 0.85) * 0.5;
    vAlpha = 0.5 + 0.5 * sin(uTime * 0.7 + p.z * 3.0 + p.x * 2.0);
    gl_PointSize = 1.6 * uPixelRatio;
  }
`;

// ECG telemetry lines: a quiet, slightly noisy baseline on the left, beats travelling out on the right.
const lineVert = /* glsl */ `
  ${SHARED}
  attribute float aSide;
  attribute float aLane;
  uniform float uWidth;
  uniform float uSpan;
  varying vec3 vColor;
  varying float vSide;
  varying float vFade;
  vec3 linePos(float u) {
    float x = HC.x + mix(-uSpan, uSpan, u);
    float right = smoothstep(-0.2, 1.4, x - HC.x);
    float noise = (sin(x * 7.0 + uTime * 3.0 + aLane * 4.0) * 0.4 + sin(x * 13.0 - uTime * 5.0 + aLane) * 0.25) * 0.04;
    float beat = ecg(uBeatPhase - (x - HC.x) / ${ECG_L.toFixed(1)} - aLane * 0.04) * (0.42 - aLane * 0.06);
    float y = HC.y + (aLane - 1.0) * 0.34 + mix(noise, beat, right);
    return vec3(x, y + pulseRing(vec2(x, HC.z)) * 0.6, HC.z - 0.4);
  }
  void main() {
    float u = position.x;
    vec3 c = linePos(u);
    vec3 n = linePos(min(u + 0.001, 1.0)) - linePos(max(u - 0.001, 0.0));
    vec3 side = normalize(cross(normalize(n), vec3(0.0, 0.0, 1.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(c + side * aSide * uWidth, 1.0);
    float x = c.x - HC.x;
    float spike = ecg(uBeatPhase - x / ${ECG_L.toFixed(1)} - aLane * 0.04);
    vColor = grad(0.2 + aLane * 0.3) * (0.45 + spike * 1.4 * smoothstep(0.0, 1.0, x));
    vSide = aSide;
    // fade at the ends and inside the heart, so the lines pass behind it
    vFade = smoothstep(0.0, 0.18, u) * smoothstep(1.0, 0.82, u) * (1.0 - 0.85 * g(x, 0.0, 0.9));
  }
`;
const lineFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vSide;
  varying float vFade;
  void main() {
    gl_FragColor = vec4(vColor * pow(1.0 - abs(vSide), 1.5) * vFade, 1.0);
  }
`;

// Anatomical plasma heart (model: src/assets/heart.bin). The beat squeezes the ventricles, lifts and
// twists the apex; the surface wobbles like a living orb, the inside flows with domain-warped plasma
// and the silhouette carries several thin, independently wobbling rims.
const NOISE = /* glsl */ `
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
    return v;
  }
`;
const heartVert = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform float uAppear;
  uniform float uPulseAge;
  uniform float uPulseAmp;
  uniform vec3 uPtr;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  attribute vec3 aNormal;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vObj;
  varying float vSqueeze;
  varying vec3 vPlasma;
  varying float vNz;
  ${NOISE}
  void main() {
    // plasma flowing through the muscle: worked out per vertex (about 28k of them) rather than
    // per pixel, which kept the GPU busy when the heart filled the screen during the dive
    vec3 w = position * 1.5 + vec3(0.0, 0.0, uTime * 0.22);
    vec2 o1 = vec2(fbm(w), fbm(w + vec3(5.2, 1.3, 2.7)));
    float pf = fbm(w + 3.5 * vec3(o1, 0.0) + vec3(1.7, 9.2, 0.0));
    float o2 = vnoise(w * 2.0 + 4.0 * vec3(o1, 0.0));
    vec3 deep = mix(vec3(0.05, 0.03, 0.22), uC1 * 0.35, 0.5);
    vec3 plasma = mix(deep, uC2, smoothstep(0.25, 0.75, pf));
    plasma = mix(plasma, uC3 * 1.15, smoothstep(0.42, 0.72, o2));
    plasma = mix(plasma, uC0 * 1.1, smoothstep(0.5, 0.8, o1.y) * 0.75);
    plasma = mix(plasma, deep * 0.6, smoothstep(0.45, 0.2, pf) * 0.6);
    vPlasma = plasma + vec3(1.0, 0.9, 1.0) * pow(smoothstep(0.6, 1.0, pf), 3.0) * 0.35;
    vNz = vnoise(position * 3.0 + vec3(uTime * 0.5));

    vec3 p = position;
    vec3 n = normalize(aNormal);
    // systole: the lower (ventricular) part squeezes in, the apex rises and twists
    float lower = smoothstep(0.35, -0.85, p.y);
    float b = uBeat;
    p.xz *= 1.0 - b * (0.07 + 0.11 * lower);
    p.y += b * 0.16 * lower - b * 0.03;
    float tw = b * 0.22 * lower;
    p.xz = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p.xz;
    p *= 1.0 - b * 0.04;
    // living surface: slow noise wobble, stronger on the beat and during a pulse
    float shock = uPulseAmp * exp(-uPulseAge * 1.6);
    float wob = (vnoise(position * 2.6 + vec3(0.0, uTime * 0.6, 0.0)) - 0.5) * (0.035 + b * 0.05 + shock * 0.12);
    p += n * wob;
    // assemble from shards when it first appears
    p += n * (1.0 - uAppear) * (0.8 + h3(floor(position * 9.0)) * 2.0);
    vObj = position;
    vSqueeze = b * (0.4 + lower);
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
  uniform float uGain;
  uniform float uPulseAge;
  uniform float uPulseAmp;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vObj;
  varying float vSqueeze;
  varying vec3 vPlasma;
  varying float vNz;
  void main() {
    vec3 n = normalize(vN);
    bool front = gl_FrontFacing;
    if (!front) n = -n;
    float f = 1.0 - abs(dot(n, normalize(vV)));        // 0 facing, 1 at the silhouette
    float t = uTime;

    vec3 plasma = vPlasma;

    // body: plasma seen through glass, brighter where the wall squeezes
    vec3 body = plasma * (0.12 + 0.3 * (1.0 - f)) * (1.0 + vSqueeze * 0.5);

    // several thin rims along the silhouette, each wobbling on its own
    float nz = vNz;
    float r1 = exp(-abs(f - (0.93 + (nz - 0.5) * 0.05)) * 38.0);
    float r2 = exp(-abs(f - (0.80 + sin(vObj.y * 9.0 + t * 1.8) * 0.04)) * 30.0);
    float r3 = exp(-abs(f - (0.66 + sin(vObj.x * 7.0 - t * 1.3) * 0.05)) * 26.0);
    vec3 rims = vec3(0.93, 0.9, 1.0) * r1 * 0.5 + mix(uC0, vec3(1.0), 0.25) * r2 * 0.2 + mix(uC3, vec3(1.0), 0.2) * r3 * 0.14;

    // pulse: a bright band runs up the heart
    float shock = uPulseAmp * exp(-uPulseAge * 1.8);
    float band = exp(-abs(vObj.y + 1.0 - uPulseAge * 2.4) * 8.0) * shock;

    vec3 col = body + rims + mix(uC0, vec3(1.0), 0.5) * band * 0.35;
    col *= (0.8 + uBeat * 0.3) * uAppear * uGain;
    col *= front ? 1.0 : 0.22;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Soft halo behind the heart, flaring with the beat.
const haloVert = /* glsl */ `
  uniform float uScale;
  uniform float uBeat;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += position.xy * uScale * 2.4 * (1.0 + uBeat * 0.12);
    gl_Position = projectionMatrix * mv;
  }
`;
const haloFrag = /* glsl */ `
  uniform float uBeat;
  uniform float uAppear;
  uniform float uGain;
  uniform vec3 uC1; uniform vec3 uC2;
  varying vec2 vP;
  void main() {
    float d = length(vP);
    float a = exp(-d * d * 7.0) * 0.32 + exp(-d * 4.0) * 0.06;
    gl_FragColor = vec4(mix(uC1, uC2, 0.55) * a * (0.07 + uBeat * 0.12) * uAppear * uGain, 1.0);
  }
`;

/** Decodes src/assets/heart.bin: [nv, ni] uint32, positions int16x3, uvs uint16x2, indices uint16, normals int8x4. */
function heartGeometry(buffer) {
  const [nv, ni] = new Uint32Array(buffer, 0, 2);
  const pad = (v) => (v + 3) & ~3;
  let o = 8;
  const P = new Int16Array(buffer, o, nv * 3);
  o += pad(nv * 6);
  o += nv * 4;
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

// Blood flow, in the heart's own coordinates (y up, the model spans -1..1). Each route starts
// outside, enters through the tip of a great vessel, runs down into a ventricle and leaves
// through an artery. Venous blood is drawn blue, arterial blood magenta.
const ROUTES = [
  // superior vena cava → right atrium → right ventricle → pulmonary trunk
  { kind: 0, pts: [[-0.5, 1.45, 0.2], [-0.43, 1.05, 0.17], [-0.43, 0.8, 0.16], [-0.42, 0.35, 0.12], [-0.3, -0.05, 0.2], [-0.12, -0.45, 0.22], [0.02, -0.2, 0.2], [-0.12, 0.25, 0.18], [-0.26, 0.62, 0.16], [-0.28, 0.86, 0.16], [-0.34, 1.15, 0.28], [-0.5, 1.4, 0.35]] },
  // inferior vena cava → right atrium → right ventricle → pulmonary artery
  { kind: 0, pts: [[-1.1, 0.5, -0.05], [-0.64, 0.66, -0.03], [-0.5, 0.45, 0.05], [-0.42, 0.3, 0.12], [-0.3, -0.05, 0.2], [-0.12, -0.45, 0.22], [0.02, -0.2, 0.2], [-0.12, 0.25, 0.18], [-0.26, 0.62, 0.16], [-0.28, 0.86, 0.16], [-0.3, 1.1, 0.05], [-0.2, 1.35, -0.1]] },
  // pulmonary veins → left atrium → left ventricle → aorta → arch branch
  { kind: 1, pts: [[0.85, 0.95, 0.3], [0.35, 0.65, 0.26], [0.25, 0.35, 0.0], [0.2, -0.1, -0.05], [0.1, -0.7, 0.0], [-0.02, -0.2, -0.05], [0.0, 0.4, -0.02], [0.02, 0.72, -0.05], [-0.03, 0.95, 0.02], [-0.05, 1.05, 0.03], [-0.06, 1.45, 0.03]] },
  { kind: 1, pts: [[0.9, 0.7, 0.1], [0.35, 0.62, 0.22], [0.25, 0.3, -0.02], [0.18, -0.15, -0.05], [0.12, -0.72, 0.02], [-0.04, -0.25, -0.03], [-0.02, 0.4, 0.0], [0.0, 0.72, -0.02], [-0.15, 0.9, 0.12], [-0.21, 0.97, 0.14], [-0.27, 1.4, 0.2]] },
];

const flowVert = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uAppear;
  uniform float uBeat;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC3;
  attribute float aKind;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = aKind < 0.5 ? mix(uC1, uC0, 0.4) : mix(uC3, vec3(1.0, 0.75, 0.95), 0.15);
    vAlpha = aAlpha * uAppear * (0.5 + uBeat * 0.4);
    gl_PointSize = clamp(34.0 * uPixelRatio / -mv.z, 1.5 * uPixelRatio, 26.0 * uPixelRatio);
  }
`;

function quality(width) {
  if (width < 600) return { gx: 140, gz: 60, seg: 500, dust: 220, flow: 70 };
  if (width < 1100) return { gx: 210, gz: 86, seg: 700, dust: 360, flow: 110 };
  return { gx: 280, gz: 110, seg: 900, dust: 520, flow: 150 };
}

export function createScene(canvas, { palette, heartUrl, reducedMotion = false, onFirstFrame, onLayout, onTick, onBeat } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(new Color().setRGB(0.00016, 0.00016, 0.0002, LinearSRGBColorSpace), 1);
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 90);
  const view = { hx: 0.5, hy: 0.5, w: 1, h: 1, z: -1 }; // where the heart sits on screen, set by resize()
  const camBase = new Vector3(0, 3.8, 12.5);

  const colors = palette.map((c) => new Color(c));
  const target = palette.map((c) => new Color(c));
  const q = quality(canvas.clientWidth || window.innerWidth);
  const uniforms = {
    uTime: { value: 0 },
    uBeatPhase: { value: 0 },
    uBeatAge: { value: 9 },
    uBeat: { value: 0 },
    uAppear: { value: 0 },
    uPulseAge: { value: 99 },
    uPulseAmp: { value: 0 },
    uMouse: { value: new Vector3() },
    uPtr: { value: new Vector3() },
    uScale: { value: 1.6 },
    uGain: { value: 1 },
    uSpan: { value: 9 },
    uC0: { value: colors[0] },
    uC1: { value: colors[1] },
    uC2: { value: colors[2] },
    uC3: { value: colors[3] },
    uPixelRatio: { value: dpr },
    uSize: { value: 30 },
    uWidth: { value: 0.012 },
  };
  const additive = { uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending };

  // Wave
  const wavePos = new Float32Array(q.gx * q.gz * 3);
  for (let z = 0, k = 0; z < q.gz; z++) {
    for (let x = 0; x < q.gx; x++, k += 3) {
      wavePos[k] = -16 + (32 * x) / (q.gx - 1);
      wavePos[k + 2] = -12 + (18 * z) / (q.gz - 1);
    }
  }
  const waveGeo = new BufferGeometry();
  waveGeo.setAttribute('position', new BufferAttribute(wavePos, 3));
  const wave = new Points(waveGeo, new ShaderMaterial({ ...additive, vertexShader: waveVert, fragmentShader: dotFrag }));

  // Synthwave grid
  const gridGeo = new BufferGeometry();
  {
    const gp = [];
    const gs = [];
    const xs = 41, segZ = q.seg > 600 ? 90 : 60;
    for (let i = 0; i < xs; i++) {
      const x = -16 + (32 * i) / (xs - 1);
      for (let k = 0; k < segZ; k++) {
        const z0 = -12 + (18 * k) / segZ, z1 = -12 + (18 * (k + 1)) / segZ;
        gp.push(x, 0, z0, x, 0, z1);
        gs.push(0, 0);
      }
    }
    const zs = 22, segX = q.seg > 600 ? 120 : 80;
    for (let j = 0; j < zs; j++) {
      const z = -12 + (18 * j) / zs;
      for (let k = 0; k < segX; k++) {
        gp.push(-16 + (32 * k) / segX, 0, z, -16 + (32 * (k + 1)) / segX, 0, z);
        gs.push(1, 1);
      }
    }
    gridGeo.setAttribute('position', new BufferAttribute(new Float32Array(gp), 3));
    gridGeo.setAttribute('aScroll', new BufferAttribute(new Float32Array(gs), 1));
  }
  const grid = new LineSegments(gridGeo, new ShaderMaterial({ ...additive, vertexShader: gridVert, fragmentShader: gridFrag }));
  const sun = new Mesh(new PlaneGeometry(4, 4), new ShaderMaterial({ ...additive, depthTest: true, vertexShader: sunVert, fragmentShader: sunFrag }));
  sun.position.set(0, 1.2, -11.5);
  sun.renderOrder = 4; // after the heart's depth pass, so the heart hides the sun instead of adding to it
  sun.scale.setScalar(2.9);

  // Dust
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dPos = new Float32Array(q.dust * 3);
  for (let i = 0; i < q.dust; i++) {
    dPos[i * 3] = (rnd() - 0.5) * 34;
    dPos[i * 3 + 1] = rnd() * 9 - 0.5;
    dPos[i * 3 + 2] = -6 - rnd() * 10;
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new BufferAttribute(dPos, 3));
  const dust = new Points(dustGeo, new ShaderMaterial({ ...additive, vertexShader: dustVert, fragmentShader: dotFrag }));

  // ECG lines (3 lanes)
  const lanes = 3;
  const verts = lanes * q.seg * 2;
  const lPos = new Float32Array(verts * 3);
  const lSide = new Float32Array(verts);
  const lLane = new Float32Array(verts);
  const lIndex = new Uint32Array(lanes * (q.seg - 1) * 6);
  for (let l = 0, v = 0, ii = 0; l < lanes; l++) {
    for (let s = 0; s < q.seg; s++) {
      for (const side of [-1, 1]) {
        lPos[v * 3] = s / (q.seg - 1);
        lSide[v] = side;
        lLane[v] = l;
        v++;
      }
      if (s < q.seg - 1) {
        const a = (l * q.seg + s) * 2;
        lIndex.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], ii);
        ii += 6;
      }
    }
  }
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new BufferAttribute(lPos, 3));
  lineGeo.setAttribute('aSide', new BufferAttribute(lSide, 1));
  lineGeo.setAttribute('aLane', new BufferAttribute(lLane, 1));
  lineGeo.setIndex(new BufferAttribute(lIndex, 1));
  const lines = new Mesh(lineGeo, new ShaderMaterial({ ...additive, vertexShader: lineVert, fragmentShader: lineFrag }));

  // Halo, then the anatomical heart once its model has loaded
  const halo = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ ...additive, vertexShader: haloVert, fragmentShader: haloFrag }));
  halo.position.copy(H);

  const objects = [sun, dust, grid, wave, lines, halo];
  objects.forEach((o) => {
    o.frustumCulled = false;
    scene.add(o);
  });

  let heart = null;
  let disposed = false;

  // circulation: particles running along ROUTES, faster with every systole
  let flow = null;
  function makeFlow() {
    const routes = ROUTES.map((r) => {
      const curve = new CatmullRomCurve3(r.pts.map((p) => new Vector3(...p)));
      return { kind: r.kind, pts: curve.getSpacedPoints(240), len: curve.getLength() };
    });
    const n = q.flow * routes.length;
    const pos = new Float32Array(n * 3);
    const kind = new Float32Array(n);
    const alpha = new Float32Array(n);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const r = i % routes.length;
      kind[i] = routes[r].kind;
      const a = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * 0.045;
      parts.push({ r, u: Math.random(), v: 0.85 + Math.random() * 0.3, j: [Math.cos(a) * rad, (Math.random() - 0.5) * 0.04, Math.sin(a) * rad] });
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aKind', new BufferAttribute(kind, 1));
    geo.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
    const points = new Points(geo, new ShaderMaterial({ ...additive, vertexShader: flowVert, fragmentShader: dotFrag }));
    points.frustumCulled = false;
    points.renderOrder = 3;
    function step(d) {
      for (let i = 0; i < n; i++) {
        const p = parts[i];
        const rt = routes[p.r];
        p.u = (p.u + (d * p.v) / rt.len) % 1;
        const f = p.u * (rt.pts.length - 1);
        const k = Math.floor(f);
        const a = rt.pts[k];
        const b = rt.pts[Math.min(k + 1, rt.pts.length - 1)];
        const t = f - k;
        pos[i * 3] = a.x + (b.x - a.x) * t + p.j[0];
        pos[i * 3 + 1] = a.y + (b.y - a.y) * t + p.j[1];
        pos[i * 3 + 2] = a.z + (b.z - a.z) * t + p.j[2];
        alpha[i] = Math.min(1, p.u / 0.08, (1 - p.u) / 0.1);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
    }
    return { points, step };
  }
  if (heartUrl) {
    fetch(heartUrl)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((buf) => {
        if (disposed) return;
        const geo = heartGeometry(buf);
        // depth pre-pass: only the outer wall is drawn, so the chambers and valves inside
        // do not pile up into a white blob under additive blending
        const depth = new Mesh(geo, new ShaderMaterial({ uniforms, vertexShader: heartVert, fragmentShader: 'void main(){gl_FragColor=vec4(0.0);}', side: DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
        heart = new Mesh(geo, new ShaderMaterial({ ...additive, depthTest: true, side: DoubleSide, vertexShader: heartVert, fragmentShader: heartFrag }));
        depth.renderOrder = 1;
        heart.renderOrder = 2;
        heart.add(depth);
        heart.position.copy(H);
        heart.scale.setScalar(uniforms.uScale.value);
        heart.frustumCulled = depth.frustumCulled = false;
        scene.add(heart);
        objects.push(heart, depth);
        flow = makeFlow();
        heart.add(flow.points);
        objects.push(flow.points);
      })
      .catch(() => {}); // the halo and lines still stand without the model
  }

  // Post-processing
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomBase = 0.28;
  const bloom = new UnrealBloomPass(new Vector2(256, 256), bloomBase, 0.35, 0.62);
  composer.addPass(bloom);
  const shift = new ShaderPass(RGBShiftShader);
  shift.uniforms.amount.value = 0;
  composer.addPass(shift);
  composer.addPass(new FilmPass(0.14, false));
  const vignette = new ShaderPass(VignetteShader);
  vignette.uniforms.offset.value = 1.0;
  vignette.uniforms.darkness.value = 1.1;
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

  // Layout: where the heart sits on screen and how big it is, decided here and reported to the
  // page so the dial lines up with it.
  let size = '';
  let drawn = false;
  const layout = { x: 0, y: 0, r: 0, w: 1, h: 1 };
  function resize(force = false) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (!force && size === `${w}x${h}`)) return;
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    const wide = w >= 900;
    const hx = wide ? 0.72 : 0.5;
    const rPx = wide ? Math.min(h * 0.2, w * 0.13) : Math.min(w * 0.19, 80);
    // narrow screens: the dial sits at the bottom, above the status box
    const hy = wide ? 0.5 : (h - rPx - 120) / h;
    // camera distance and the world size of the heart quad for that pixel radius
    const dist = camBase.length();
    const visH = 2 * dist * Math.tan((FOV * Math.PI) / 360);
    uniforms.uScale.value = (rPx / h) * visH; // the model spans -1..1
    if (heart) heart.scale.setScalar(uniforms.uScale.value);
    uniforms.uSpan.value = (visH * camera.aspect) / 2 + 2;
    uniforms.uGain.value = 1;
    Object.assign(view, { hx, hy, w, h, z: -1 }); // the frame loop applies the offset
    camera.setViewOffset(w, h, -(hx - 0.5) * w, -(hy - 0.5) * h, w, h);
    camera.updateProjectionMatrix();
    Object.assign(layout, { x: hx * w, y: hy * h, r: rPx, w, h });
    onLayout?.({ ...layout });
    if (drawn) draw();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  // Pointer: parallax, the wave lifts under it, the heart's edge reaches for it and its rate rises
  const pointer = new Vector2();
  const ptrTarget = new Vector3();
  const mouseTarget = new Vector3();
  let inside = false;
  let near = 0;
  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) {
      inside = false;
      return;
    }
    inside = true;
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    pointer.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1);
    mouseTarget.set(pointer.x * 12, 0, -1 - pointer.y * 3);
    const unit = layout.r;
    const lx = (px - layout.x) / unit;
    const ly = -(py - layout.y) / unit;
    const dist = Math.hypot(lx, ly);
    near = Math.max(0, 1 - (dist - 0.6) / 1.4);
    ptrTarget.set(lx, ly, Math.min(1, near) * (dist < 1.4 ? 1 : 0));
  }
  const onLeave = () => {
    inside = false;
    near = 0;
    ptrTarget.z = 0;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  let scroll = 0;
  let zoom = 0;
  const camAim = camBase.clone();

  // Loop
  let visible = true;
  let raf = 0;
  let last = performance.now();
  let t = 0;
  let pulseAt = -99;
  let beatPhase = 0.6;
  let lastBeat = -9;
  let bpm = 64;
  let tickAt = 0;
  let frames = 0;
  let slow = 0;
  let slowWindows = 0;
  let steps = 0;
  const bootAt = performance.now();
  const timeScale = reducedMotion ? 0.2 : 1;
  const gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
  const ecgJs = (ph) => {
    ph -= Math.floor(ph);
    return 0.12 * gauss(ph, 0.1, 0.028) - 0.15 * gauss(ph, 0.205, 0.01) + gauss(ph, 0.235, 0.013) - 0.28 * gauss(ph, 0.265, 0.012) + 0.24 * gauss(ph, 0.44, 0.045);
  };
  let covered = false;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  });
  io.observe(canvas);
  const onVis = () => !document.hidden && start();
  document.addEventListener('visibilitychange', onVis);

  function frame(now) {
    raf = 0;
    if (!visible || covered || document.hidden) return;
    const raw = Math.min((now - last) / 1000, 0.25);
    const dt = Math.min(raw, 0.05);
    last = now;
    t += dt * timeScale;
    uniforms.uTime.value = t;

    const age = now / 1000 - pulseAt;
    const excite = Math.max(near * 0.45, age < 6 ? Math.exp(-age * 0.45) : 0);
    bpm += (64 + excite * 56 - bpm) * (1 - Math.exp(-dt * 1.4));
    const before = beatPhase;
    beatPhase += (dt * timeScale * bpm) / 60;
    if (Math.floor(before - 0.235) !== Math.floor(beatPhase - 0.235)) {
      lastBeat = t;
      onBeat?.();
    }
    const ph = beatPhase - Math.floor(beatPhase);
    const beat = gauss(ph, 0.255, 0.05) + 0.45 * gauss(ph, 0.46, 0.055);
    uniforms.uBeatPhase.value = beatPhase;
    uniforms.uBeatAge.value = t - lastBeat;
    uniforms.uBeat.value = reducedMotion ? beat * 0.25 : beat;
    uniforms.uAppear.value = Math.min(1, uniforms.uAppear.value + raw * (heart ? 0.5 : 0));
    uniforms.uPulseAge.value = age;
    uniforms.uPulseAmp.value = age < 6 ? (reducedMotion ? 0.3 : 1) : 0;

    const kick = age < 2 ? Math.exp(-age * 2.4) : 0;
    bloom.strength = bloomBase + beat * 0.06 + kick * 0.2;
    shift.uniforms.amount.value = kick * 0.0035;
    shift.uniforms.angle.value = t * 0.4;

    const k = 1 - Math.exp(-dt * 4);
    const m = uniforms.uMouse.value;
    m.x += (mouseTarget.x - m.x) * k;
    m.z += (mouseTarget.z - m.z) * k;
    m.y += ((inside ? 1 : 0) - m.y) * (1 - Math.exp(-dt * 2.5));
    uniforms.uPtr.value.lerp(ptrTarget, 1 - Math.exp(-dt * 6));

    colors.forEach((c, i) => c.lerp(target[i], 1 - Math.exp(-dt * 2.2)));

    const par = reducedMotion ? 0 : 1;
    camAim.x += (camBase.x + pointer.x * 0.8 * par - camAim.x) * k;
    camAim.y += (camBase.y + pointer.y * 0.4 * par - camAim.y) * k;
    camAim.z = camBase.z;
    // scrolling down flies the camera in towards the heart, scrolling back pulls it out again
    zoom += (scroll * par - zoom) * (1 - Math.exp(-dt * 5));
    // the dive accelerates and ends inside the heart
    const dive = Math.pow(zoom, 1.5);
    camera.position.copy(camAim).sub(H).multiplyScalar(1 - dive * 0.965).add(H);
    camera.lookAt(H);
    // while diving, the heart slides from its place beside the copy to the centre of the screen
    if (Math.abs(zoom - view.z) > 1e-4) {
      view.z = zoom;
      const e = Math.min(1, zoom * 1.6);
      const cx = view.hx + (0.5 - view.hx) * e;
      const cy = view.hy + (0.5 - view.hy) * e;
      camera.setViewOffset(view.w, view.h, -(cx - 0.5) * view.w, -(cy - 0.5) * view.h, view.w, view.h);
      camera.updateProjectionMatrix();
    }
    if (flow) flow.step(dt * timeScale * (0.07 + beat * 0.55 + excite * 0.05) * (reducedMotion ? 0.3 : 1));
    if (heart) {
      heart.rotation.y = -0.35 + Math.sin(t * 0.3) * 0.45 + pointer.x * 0.5 * par + zoom * 0.8;
      heart.rotation.x = -0.1 - pointer.y * 0.25 * par;
      heart.rotation.z = Math.sin(t * 0.21) * 0.05;
    }

    draw();
    drawn = true;
    if (onFirstFrame) {
      onFirstFrame();
      onFirstFrame = null;
    }
    if (onTick && now - tickAt > 120) {
      tickAt = now;
      onTick({ bpm: Math.round(bpm), mv: ecgJs(beatPhase - 0.02), phase: ph, t });
    }

    // Adaptive resolution after warm-up
    frames++;
    if (dt > 0.024) slow++;
    if (frames === 60) {
      // two seconds of mostly slow frames → render at a lower resolution (down to 0.75)
      slowWindows = now - bootAt > 3000 && slow > 30 ? slowWindows + 1 : 0;
      if (slowWindows >= 1 && steps < 4 && dpr > 0.75) {
        dpr = Math.max(0.75, dpr - 0.25);
        steps++;
        slowWindows = 0;
        renderer.setPixelRatio(dpr);
        uniforms.uPixelRatio.value = dpr;
        resize(true);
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
      scroll = p;
    },
    // the page covers the canvas completely (the veil at the end of the dive): stop drawing
    setCovered(c) {
      if (c === covered) return;
      covered = c;
      if (!c) start();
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
