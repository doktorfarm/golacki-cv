// The page behind the content after the dive into the heart: one cloud of points that changes
// shape as you scroll, so the whole page reads as one continuous piece.
//   stage 0  blood cells streaming through a vessel (we are still inside the heart)
//   stage 1  a DNA double helix ("Where I am heading")
//   stage 2  a network of neurons with signals running along it (About)
//   stage 3  a horizon arc with a light streak gliding along it (Contact)
// One draw call; every shape lives in its own attribute and the vertex shader blends between
// them, each point a little later than the last. No post-processing, no bloom.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, PerspectiveCamera, Points, Scene, ShaderMaterial, WebGLRenderer } from 'three';

const vert = /* glsl */ `
  attribute vec3 aA; attribute vec3 aB; attribute vec3 aC; attribute vec3 aD;
  attribute vec4 aInfo;   // x seed, y helix strand colour 0..1, z position along a neuron edge (-1 = soma), w edge seed
  uniform float uTime, uStage, uPR, uSize, uDim, uOffB, uFit;
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  varying vec3 vColor;
  vec3 grad(float u) {
    u = clamp(u, 0.0, 1.0) * 3.0;
    if (u < 1.0) return mix(uC0, uC1, u);
    if (u < 2.0) return mix(uC1, uC2, u - 1.0);
    return mix(uC2, uC3, u - 2.0);
  }
  vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  float step3(float i, float seed) { float k = clamp((uStage - i) * 1.5 - seed * 0.5, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
  void main() {
    float seed = aInfo.x;
    // 0: cells stream towards the camera through a tube
    vec3 a = aA;
    a.z = mod(aA.z + uTime * 1.4, 26.0) - 20.0;
    a.xy *= 1.0 + 0.04 * sin(uTime * 1.1 + a.z * 0.5);
    // 1: the helix turns slowly
    vec3 b = rotY(aB, uTime * 0.22);
    b = vec3(b.x * 0.96 + b.y * 0.28, b.y * 0.96 - b.x * 0.28, b.z) + vec3(uOffB, 0.0, 0.0);
    // 2: the network drifts and breathes
    vec3 c = rotY(aC, uTime * 0.04 + 0.4) * (1.0 + 0.015 * sin(uTime * 0.8 + seed * 6.0));
    c.x *= uFit;
    // 3: the arc shimmers a little
    vec3 d = aD + vec3(0.0, 0.02 * sin(uTime * 1.3 + seed * 20.0), 0.0);

    float t0 = step3(0.0, seed), t1 = step3(1.0, seed), t2 = step3(2.0, seed);
    vec3 p = mix(mix(mix(a, b, t0), c, t1), d, t2);

    vec3 colA = mix(uC2, uC3, seed) * 1.1 * smoothstep(7.5, 3.0, a.z) * smoothstep(-20.0, -12.0, a.z);
    vec3 colB = grad(aInfo.y) * (0.45 + 0.4 * smoothstep(-1.4, 1.2, b.z));
    float fire = 0.0;
    if (aInfo.z >= 0.0) fire = smoothstep(0.09, 0.0, abs(aInfo.z - fract(uTime * 0.32 + aInfo.w)));
    vec3 colC = mix(uC1, uC0, fire) * (aInfo.z < 0.0 ? 0.95 : 0.34 + 0.6 * fire);
    float u = clamp((aD.x + 9.0) / 18.0, 0.0, 1.0);
    float head = fract(uTime / 6.0) * 1.6 - 0.3;
    float streak = exp(-pow((u - head) * 14.0, 2.0)) * smoothstep(0.0, 0.35, aInfo.w);
    vec3 colD = mix(uC1, uC0, u) * (0.2 + 0.8 * aInfo.w) + uC0 * streak;
    vColor = mix(mix(mix(colA, colB, t0), colC, t1), colD, t2) * uDim;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = uSize * uPR * (0.6 + seed * 0.8) / -mv.z;
    gl_PointSize = clamp(size, 1.5 * uPR, 14.0 * uPR);
  }
`;
const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    gl_FragColor = vec4(vColor * smoothstep(0.25, 0.02, d), 1.0);
  }
`;

function build(n) {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3), C = new Float32Array(n * 3), D = new Float32Array(n * 3);
  const info = new Float32Array(n * 4);

  // neuron network: nodes on a squashed shell, each linked to its 2 nearest neighbours
  const nodeN = n > 1500 ? 130 : 80;
  const nodes = [];
  for (let i = 0; i < nodeN; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 2 - 1), r = 0.55 + rnd() * 0.45;
    nodes.push([Math.sin(ph) * Math.cos(th) * 4.4 * r, Math.cos(ph) * 2.6 * r, Math.sin(ph) * Math.sin(th) * 2.2 * r]);
  }
  const edges = [];
  const seen = new Set();
  nodes.forEach((p, i) => {
    nodes
      .map((q, j) => [j, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2])
      .filter(([j]) => j !== i)
      .sort((x, y) => x[1] - y[1])
      .slice(0, 2)
      .forEach(([j]) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([i, j, rnd()]);
        }
      });
  });

  for (let i = 0; i < n; i++) {
    const k = i * 3;
    const seed = rnd();
    // 0: tube around the view axis
    const ang = rnd() * Math.PI * 2, rad = 2.0 + rnd() * 1.6;
    A[k] = Math.cos(ang) * rad;
    A[k + 1] = Math.sin(ang) * rad;
    A[k + 2] = rnd() * 26;
    // 1: helix, two strands and the rungs between them
    const y = (rnd() - 0.5) * 11;
    const phase = y * 1.15;
    const kind = rnd();
    let strand;
    if (kind < 0.78) {
      strand = rnd() < 0.5 ? 0 : 1;
      const a = phase + strand * Math.PI;
      B[k] = Math.cos(a) * 1.15 + (rnd() - 0.5) * 0.06;
      B[k + 1] = y;
      B[k + 2] = Math.sin(a) * 1.15 + (rnd() - 0.5) * 0.06;
    } else {
      const yr = Math.round(y / 0.42) * 0.42;
      const a = yr * 1.15;
      const f = rnd() * 2 - 1;
      strand = 0.5 + f * 0.5;
      B[k] = Math.cos(a) * 1.15 * f;
      B[k + 1] = yr;
      B[k + 2] = Math.sin(a) * 1.15 * f;
    }
    // 2: somas (bright clusters) or points along an edge
    let along = -1, eseed = 0;
    if (rnd() < 0.22) {
      const p = nodes[Math.floor(rnd() * nodes.length)];
      C[k] = p[0] + (rnd() - 0.5) * 0.12;
      C[k + 1] = p[1] + (rnd() - 0.5) * 0.12;
      C[k + 2] = p[2] + (rnd() - 0.5) * 0.12;
    } else {
      const [ia, ib, es] = edges[Math.floor(rnd() * edges.length)];
      const a = nodes[ia], b = nodes[ib];
      along = rnd();
      eseed = es;
      const bow = Math.sin(along * Math.PI) * 0.18 * (es - 0.5);
      C[k] = a[0] + (b[0] - a[0]) * along;
      C[k + 1] = a[1] + (b[1] - a[1]) * along + bow;
      C[k + 2] = a[2] + (b[2] - a[2]) * along;
    }
    // 3: a large arc low on the screen; most points on the line, the rest a soft haze under it
    const R = 9.5, th = (rnd() - 0.5) * 2.3;
    const onLine = rnd() < 0.72;
    const r = onLine ? R + (rnd() - 0.5) * 0.06 : R - Math.pow(rnd(), 2) * 1.6;
    D[k] = Math.sin(th) * r;
    D[k + 1] = -10.9 + Math.cos(th) * r;
    D[k + 2] = (rnd() - 0.5) * 0.6;

    info[i * 4] = seed;
    info[i * 4 + 1] = strand === 0 ? 0.05 + y * 0.01 : strand === 1 ? 0.95 - y * 0.01 : strand;
    info[i * 4 + 2] = along;
    info[i * 4 + 3] = along >= 0 ? eseed : onLine ? 1 : 0.25 * rnd();
  }
  // aInfo.w doubles as the edge seed (stage 2) and the arc brightness (stage 3): points that were
  // on an edge land on the arc with a random brightness, which reads as natural variation
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aA', new BufferAttribute(A, 3));
  geo.setAttribute('aB', new BufferAttribute(B, 3));
  geo.setAttribute('aC', new BufferAttribute(C, 3));
  geo.setAttribute('aD', new BufferAttribute(D, 3));
  geo.setAttribute('aInfo', new BufferAttribute(info, 4));
  return geo;
}

export function createChapters(canvas, { palette, reducedMotion = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const narrow = () => (canvas.clientWidth || window.innerWidth) < 760;
  const dpr = Math.min(window.devicePixelRatio || 1, narrow() ? 1.25 : 1.5);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 10);

  const n = narrow() ? 1400 : 2600;
  const geo = build(n);
  const uniforms = {
    uTime: { value: 0 },
    uStage: { value: 0 },
    uPR: { value: dpr },
    uSize: { value: 26 },
    uDim: { value: 1 },
    uOffB: { value: 2.6 },
    uFit: { value: 1 },
    uC0: { value: new Color(palette[0]) },
    uC1: { value: new Color(palette[1]) },
    uC2: { value: new Color(palette[2]) },
    uC3: { value: new Color(palette[3]) },
  };
  const points = new Points(geo, new ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending }));
  points.frustumCulled = false;
  scene.add(points);

  let size = '';
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = w >= 900;
    uniforms.uOffB.value = wide ? 2.9 * Math.min(1.4, camera.aspect / 1.6) : 0;
    uniforms.uFit.value = Math.min(1, camera.aspect / 1.4);
    uniforms.uDim.value = wide ? 1 : 0.7; // the helix sits behind the text on phones
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  let stage = 0, stageTarget = 0, dim = 1;
  let active = false, raf = 0, last = performance.now(), t = 0, idleSince = performance.now(), dirty = true, lastDraw = 0;
  resize();

  function frame(now) {
    raf = 0;
    if (!active || document.hidden) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // idle for 3 s → 30 fps is plenty for slow drift
    const idle = now - idleSince > 3000;
    if (idle && now - lastDraw < 31) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (!reducedMotion) t += dt;
    stage += (stageTarget - stage) * (1 - Math.exp(-dt * 6));
    if (Math.abs(stageTarget - stage) < 1e-4) stage = stageTarget;
    uniforms.uTime.value = t;
    uniforms.uStage.value = stage;
    uniforms.uPR.value = dpr;
    const base = narrow() ? 0.7 : 1;
    uniforms.uDim.value = base * dim;
    if (!reducedMotion || dirty || stage !== stageTarget) {
      renderer.render(scene, camera);
      lastDraw = now;
      dirty = false;
    }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (raf || !active) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  const onVis = () => !document.hidden && start();
  document.addEventListener('visibilitychange', onVis);

  return {
    // stage 0..3 (fractional while between sections), dim 0..1 for sections with dense content
    set(s, d = 1) {
      if (s !== stageTarget || d !== dim) idleSince = performance.now();
      stageTarget = s;
      dim = d;
      dirty = true;
    },
    setActive(a) {
      if (a === active) return;
      active = a;
      if (a) start();
    },
    dispose() {
      active = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      geo.dispose();
      points.material.dispose();
      renderer.dispose();
    },
  };
}
