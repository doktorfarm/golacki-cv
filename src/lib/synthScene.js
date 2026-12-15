// Hero scene (style from the SYNTH landing in doktorfarm/stn-platform): a particle topography wave,
// neon ribbons pinching into "synapse" knots, travelling data nodes and dust, lit by UnrealBloomPass.
// Everything moves in the vertex shaders, so the CPU only updates a few uniforms per frame.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  LinearSRGBColorSpace,
  Mesh,
  PerspectiveCamera,
  Plane,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const SHARED = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMouse;      // xz = pointer on the y=0 plane, y = strength 0..1
  uniform float uPulseAge;  // seconds since the last pulse
  uniform float uPulseAmp;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;

  vec3 grad(float u) {
    u = clamp(u, 0.0, 1.0) * 3.0;
    if (u < 1.0) return mix(uC0, uC1, u);
    if (u < 2.0) return mix(uC1, uC2, u - 1.0);
    return mix(uC2, uC3, u - 2.0);
  }
  float pulseRing(vec2 p) {
    float r = uPulseAge * 7.0;
    float d = length(p - vec2(0.0, -1.5));
    return uPulseAmp * exp(-uPulseAge * 0.9) * exp(-pow(d - r, 2.0) * 0.6);
  }
  float mouseBump(vec2 p) {
    vec2 d = p - uMouse.xz;
    return uMouse.y * exp(-dot(d, d) * 0.35);
  }
  float waveH(vec2 p, float t) {
    float h = sin(p.x * 0.42 + t * 0.55) * 0.55;
    h += sin(p.x * 0.85 - p.y * 0.55 + t * 0.8) * 0.26;
    h += sin(p.y * 0.75 + p.x * 0.18 + t * 0.35) * 0.34;
    h += sin(length(p - vec2(4.0, -3.0)) * 1.1 - t * 0.9) * 0.14;
    return h;
  }
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  // Centre line of ribbon i at parameter u (0..1).
  vec3 ribbonPos(float u, float i, float t) {
    float x = mix(-16.0, 16.0, u);
    float ph = hash(i + 1.0) * 6.283;
    float ph2 = hash(i + 7.0) * 6.283;
    float f = 0.32 + hash(i + 3.0) * 0.35;
    // Ribbons pinch together at three drifting knots, like synapses, and fan out between them.
    float k1 = abs(x + 6.0 + sin(t * 0.11) * 0.8);
    float k2 = abs(x - 1.0 + sin(t * 0.09 + 2.0) * 0.8);
    float k3 = abs(x - 7.5 + sin(t * 0.13 + 4.0) * 0.8);
    float env = 0.06 + 1.1 * smoothstep(0.0, 4.2, min(k1, min(k2, k3)));
    env *= 0.55 + hash(i + 9.0) * 0.9;
    float z = -1.0 + sin(x * 0.17 + ph + t * 0.18) * 2.0 * env;
    float y = 0.55 + waveH(vec2(x, z), t) * 0.8 + sin(x * f + t * (0.5 + hash(i + 5.0) * 0.6) + ph) * 0.75 * env;
    y += mouseBump(vec2(x, z)) * 1.1 + pulseRing(vec2(x, z)) * 1.4;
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
    float ring = pulseRing(p.xz);
    p.y = h + bump * 1.35 + ring * 1.6;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float u = (p.x + 16.0) / 32.0;
    float crest = smoothstep(-0.3, 0.9, h);
    vec3 base = vec3(0.50, 0.51, 0.62);
    float depth = smoothstep(-11.0, 2.0, p.z);
    vColor = mix(base, grad(u), 0.2 + 0.5 * crest + 0.6 * bump) * (0.2 + 0.4 * crest + 1.4 * ring + 0.7 * bump) * (0.55 + 0.6 * depth);
    float edge = smoothstep(16.0, 11.0, abs(p.x)) * smoothstep(-11.0, -5.0, p.z) * smoothstep(6.0, 2.5, p.z);
    // Dots under ~2px shimmer as they cross pixel boundaries: keep them at 2px and dim them instead.
    float size = uSize * uPixelRatio * (1.0 + ring * 0.8 + bump * 0.5) / -mv.z;
    float minSize = 2.0 * uPixelRatio;
    // Where the surface is seen edge-on (silhouette of a crest) the rows stack into a shimmering
    // comb, so fade dots by how grazing the view is.
    float e = 0.12;
    float dx = (waveH(position.xz + vec2(e, 0.0), uTime) - waveH(position.xz - vec2(e, 0.0), uTime)) / (2.0 * e);
    float dz = (waveH(position.xz + vec2(0.0, e), uTime) - waveH(position.xz - vec2(0.0, e), uTime)) / (2.0 * e);
    vec3 nrm = normalize(vec3(-dx, 1.0, -dz));
    float facing = abs(dot(nrm, normalize(cameraPosition - p)));
    float comb = smoothstep(0.04, 0.3, facing);
    vAlpha = edge * comb * min(1.0, pow(size / minSize, 2.0));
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
    vec3 n = ribbonPos(min(u + 0.002, 1.0), aIdx, uTime) - ribbonPos(max(u - 0.002, 0.0), aIdx, uTime);
    vec3 side = normalize(cross(normalize(n), vec3(0.0, 0.0, 1.0)));
    float w = uWidth * (0.6 + hash(aIdx + 11.0) * 1.2) * (1.0 + pulseRing(c.xz) * 2.0);
    vec3 p = c + side * aSide * w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float glow = 0.75 + pulseRing(c.xz) * 2.5 + mouseBump(c.xz) * 0.6;
    vColor = grad(u + (hash(aIdx) - 0.5) * 0.25) * glow;
    vSide = aSide;
    vFade = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u);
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
    float big = step(0.0, -aSpeed + 0.0001);
    vColor = mix(grad(u), vec3(1.0), 0.5) * (1.1 + pulseRing(p.xz) * 3.0);
    vAlpha = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.9, u);
    gl_PointSize = (big > 0.5 ? 110.0 : 45.0) * uPixelRatio / -mv.z;
  }
`;

const dustVert = /* glsl */ `
  ${SHARED}
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.3 + p.x * 0.7) * 0.25 + pulseRing(p.xz) * 0.8;
    p.x += sin(uTime * 0.15 + p.z) * 0.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = mix(vec3(0.7), grad((p.x + 16.0) / 32.0), 0.6) * 0.45;
    float size = 34.0 * uPixelRatio / -mv.z;
    float minSize = 2.0 * uPixelRatio;
    vAlpha = (0.65 + 0.35 * sin(uTime * 0.6 + p.z * 3.0 + p.x)) * min(1.0, pow(size / minSize, 2.0));
    gl_PointSize = max(size, minSize);
  }
`;

function quality(width) {
  if (width < 600) return { gx: 150, gz: 70, ribbons: 7, seg: 220, dust: 250 };
  if (width < 1100) return { gx: 220, gz: 95, ribbons: 9, seg: 300, dust: 400 };
  return { gx: 300, gz: 120, ribbons: 11, seg: 400, dust: 600 };
}

export function createScene(canvas, { palette, reducedMotion = false, onFirstFrame } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // Page background #070709. The clear colour passes through the composer's sRGB output twice,
  // so it is given pre-compensated in linear space (measured to land on ~#070709 on screen).
  renderer.setClearColor(new Color().setRGB(0.00016, 0.00016, 0.0002, LinearSRGBColorSpace), 1);
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 80);
  const lookAt = new Vector3(0, 2.1, -2);
  const camBase = new Vector3(0, 4.6, 15);

  const colors = palette.map((c) => new Color(c));
  const target = palette.map((c) => new Color(c));
  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: new Vector3(0, 0, 0) },
    uPulseAge: { value: 99 },
    uPulseAmp: { value: 0 },
    uC0: { value: colors[0] },
    uC1: { value: colors[1] },
    uC2: { value: colors[2] },
    uC3: { value: colors[3] },
    uPixelRatio: { value: dpr },
    uSize: { value: 36 },
    uWidth: { value: 0.03 },
  };
  const additive = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending };
  const q = quality(canvas.clientWidth || window.innerWidth);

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
  scene.add(wave);

  // Ribbons: one strip per ribbon, x holds the curve parameter u
  const verts = q.ribbons * q.seg * 2;
  const rPos = new Float32Array(verts * 3);
  const rSide = new Float32Array(verts);
  const rIdx = new Float32Array(verts);
  const index = [];
  for (let r = 0, v = 0; r < q.ribbons; r++) {
    for (let s = 0; s < q.seg; s++) {
      for (const side of [-1, 1]) {
        rPos[v * 3] = s / (q.seg - 1);
        rSide[v] = side;
        rIdx[v] = r;
        v++;
      }
      if (s < q.seg - 1) {
        const a = (r * q.seg + s) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const ribbonGeo = new BufferGeometry();
  ribbonGeo.setAttribute('position', new BufferAttribute(rPos, 3));
  ribbonGeo.setAttribute('aSide', new BufferAttribute(rSide, 1));
  ribbonGeo.setAttribute('aIdx', new BufferAttribute(rIdx, 1));
  ribbonGeo.setIndex(index);
  const ribbons = new Mesh(ribbonGeo, new ShaderMaterial({ ...additive, vertexShader: ribbonVert, fragmentShader: ribbonFrag }));
  ribbons.frustumCulled = false;
  scene.add(ribbons);

  // Nodes: a few fixed bright knots plus small travelling packets
  const nCount = q.ribbons * 4;
  const nPos = new Float32Array(nCount * 3);
  const nIdx = new Float32Array(nCount);
  const nSpeed = new Float32Array(nCount);
  for (let i = 0; i < nCount; i++) {
    // every 4th node sits still on a knot (x = -6, 1, 7.5), the rest travel along the ribbons
    const knot = [10 / 32, 17 / 32, 23.5 / 32][(i / 4) % 3 | 0];
    nPos[i * 3] = i % 4 === 0 ? knot : ((i * 0.618) % 1) * 0.8 + 0.1;
    nIdx[i] = i % q.ribbons;
    nSpeed[i] = i % 4 === 0 ? 0 : 0.012 + ((i * 37) % 10) / 400;
  }
  const nodeGeo = new BufferGeometry();
  nodeGeo.setAttribute('position', new BufferAttribute(nPos, 3));
  nodeGeo.setAttribute('aIdx', new BufferAttribute(nIdx, 1));
  nodeGeo.setAttribute('aSpeed', new BufferAttribute(nSpeed, 1));
  const nodes = new Points(nodeGeo, new ShaderMaterial({ ...additive, vertexShader: nodeVert, fragmentShader: dotFrag }));
  nodes.frustumCulled = false;
  scene.add(nodes);

  // Dust
  const dPos = new Float32Array(q.dust * 3);
  for (let i = 0; i < q.dust; i++) {
    dPos[i * 3] = (Math.random() - 0.5) * 30;
    dPos[i * 3 + 1] = Math.random() * 4.5 - 0.5;
    dPos[i * 3 + 2] = Math.random() * 14 - 10;
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new BufferAttribute(dPos, 3));
  const dust = new Points(dustGeo, new ShaderMaterial({ ...additive, vertexShader: dustVert, fragmentShader: dotFrag }));
  scene.add(dust);
  [wave, dust].forEach((o) => (o.frustumCulled = false));

  // Post-processing
  // Default composer target: a multisampled half-float target left some GPUs/browsers with a
  // blank canvas, so no MSAA here.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomBase = 0.8;
  const bloom = new UnrealBloomPass(new Vector2(256, 256), bloomBase, 0.45, 0.28);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Bloom path first; if it throws or the GPU reports an error, keep rendering without bloom.
  let useComposer = true;
  function draw() {
    if (useComposer) {
      try {
        composer.render();
        if (!drawn && renderer.getContext().getError() === 0) return;
        if (drawn) return;
      } catch (err) {
        console.warn('Hero: bloom disabled', err);
      }
      useComposer = false;
    }
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  // Sizing
  let size = '';
  let drawn = false;
  function resize(force = false) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (!force && size === `${w}x${h}`)) return;
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // Portrait screens see less width: pull back so the wave still spans the view.
    const pull = Math.max(1, 1.5 / camera.aspect);
    camBase.set(0, 4.6 + (pull - 1) * 0.6, 15 * Math.min(pull, 1.7));
    lookAt.y = 2.1 + Math.min(pull - 1, 2.2) * 1.9;
    camera.updateProjectionMatrix();
    // Resizing clears the canvas; draw straight away so the browser never shows an empty frame.
    if (drawn) draw();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  // Pointer → parallax + local lift of the wave
  const pointer = new Vector2(0, 0);
  const ndc = new Vector2();
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const hit = new Vector3();
  const mouseTarget = new Vector3(0, 0, 0);
  let inside = false;
  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) {
      inside = false;
      return;
    }
    inside = true;
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointer.copy(ndc);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(ground, hit)) mouseTarget.set(hit.x, 0, hit.z);
    else mouseTarget.set(ndc.x * 12, 0, 0);
  }
  const onLeave = () => (inside = false);
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  // Loop
  let visible = true;
  let raf = 0;
  let last = performance.now();
  let t = 0;
  let pulseAt = -99;
  let frames = 0;
  let slow = 0;
  let slowWindows = 0;
  let steps = 0;
  const bootAt = performance.now();
  const timeScale = reducedMotion ? 0.12 : 1;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
  });
  io.observe(canvas);
  const onVis = () => !document.hidden && start();
  document.addEventListener('visibilitychange', onVis);

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt * timeScale;
    uniforms.uTime.value = t;

    const age = now / 1000 - pulseAt;
    uniforms.uPulseAge.value = age;
    uniforms.uPulseAmp.value = age < 6 ? (reducedMotion ? 0.35 : 1) : 0;
    bloom.strength = bloomBase + (age < 3 ? 0.55 * Math.exp(-age * 1.6) : 0);

    const m = uniforms.uMouse.value;
    const k = 1 - Math.exp(-dt * 4);
    m.x += (mouseTarget.x - m.x) * k;
    m.z += (mouseTarget.z - m.z) * k;
    m.y += ((inside ? 1 : 0) - m.y) * (1 - Math.exp(-dt * 2.5));

    const ck = 1 - Math.exp(-dt * 2.2);
    colors.forEach((c, i) => c.lerp(target[i], ck));

    const par = reducedMotion ? 0 : 1;
    camera.position.x += (camBase.x + pointer.x * 1.1 * par - camera.position.x) * k;
    camera.position.y += (camBase.y + pointer.y * 0.5 * par - camera.position.y) * k;
    camera.position.z = camBase.z;
    camera.lookAt(lookAt);

    draw();
    drawn = true;
    if (onFirstFrame) {
      onFirstFrame();
      onFirstFrame = null;
    }

    // Adaptive resolution: only after a 3 s warm-up (shader compile, font load), only after two
    // slow 1.5 s windows in a row, at most two steps, so the picture never keeps jumping.
    frames++;
    if (dt > 0.024) slow++;
    if (frames === 90) {
      slowWindows = now - bootAt > 3000 && slow > 60 ? slowWindows + 1 : 0;
      if (slowWindows >= 2 && steps < 2 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.25);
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
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
      [waveGeo, ribbonGeo, nodeGeo, dustGeo].forEach((g) => g.dispose());
      [wave, ribbons, nodes, dust].forEach((o) => o.material.dispose());
      composer.dispose();
      renderer.dispose();
    },
  };
}
