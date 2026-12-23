// Three.js scene: faithful 3D cosmic visualization of the AI model orbit map.
// Features three independent Keplerian orbits (inner Rotation, middle Revolution,
// outer eccentric DeepSeek comet), the Grok Observation Satellite, and the
// flowing Qwen Asteroid Belt (0.5B -> 397B), with GPU-composited 3D-anchored labels.
import * as THREE from 'three';
import icons from './generated/icons.json';
import type { MotionState } from './motion';
import {
  CAMERA_FOV,
  DEEPSEEK_CX,
  DEEPSEEK_CZ,
  DEEPSEEK_PERIOD,
  HUB_X,
  HUB_Z,
  QWEN_COUNT,
  QWEN_MODELS,
  REVOLUTION_RADIUS,
  STATIONS,
  YOU_ARE_HERE_POS,
  beltCurvePoint,
  beltMidPosition,
  beltPosition,
  cameraPose,
  claudeAngle,
  claudePosition,
  deepseekAngle,
  deepseekPoint,
  geminiAngle,
  geminiLuminance,
  geminiOuterPosition,
  gptAngle,
  gptPosition,
  outerPosition,
  phaseIndex,
  qwenPosition,
  revolutionPoint,
  rotationPoint,
  satellitePosition,
  stationProximity,
  type BodyId,
  type Vec3,
} from './orbitSystem';

type IconKey = keyof typeof icons;
const TAU = Math.PI * 2;
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const BODY_PICK_RADIUS: Record<BodyId, number> = {
  deepseek: 12,
  gemini: 11,
  claude: 10.5,
  gpt: 10,
  qwen: 10,
  asteroid: 14,
  satellite: 11,
};

// ---------------------------------------------------------------------------
// High-DPI procedural textures (crisp logos, glow halos, solar panel grids)
// ---------------------------------------------------------------------------

function glowTexture(innerRgba: string, midRgba: string, size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.26, midRgba);
  g.addColorStop(0.62, midRgba.replace(/[\d.]+\)$/, '0.08)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBrandTexture(
  kind: 'openai' | 'claude' | 'gemini' | 'deepseek' | 'qwen' | 'grok',
  size = 256,
  isLandmark = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  // Subtle ambient halo baked softly behind the crisp glyph so it pops off deep space.
  const haloSpec: Record<typeof kind, [string, string]> = {
    openai: ['rgba(245,241,230,0.26)', 'rgba(210,220,245,0.06)'],
    claude: ['rgba(232,139,97,0.34)', 'rgba(217,119,87,0.08)'],
    gemini: ['rgba(155,114,203,0.34)', 'rgba(66,133,244,0.09)'],
    deepseek: ['rgba(94,160,255,0.36)', 'rgba(60,120,240,0.10)'],
    qwen: ['rgba(148,132,255,0.32)', 'rgba(105,80,239,0.08)'],
    grok: ['rgba(235,240,250,0.28)', 'rgba(140,170,220,0.06)'],
  };
  const [h0, h1] = haloSpec[kind];
  const halo = ctx.createRadialGradient(half, half, size * 0.05, half, half, half * 0.96);
  halo.addColorStop(0, h0);
  halo.addColorStop(0.55, h1);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.96, 0, TAU);
  ctx.fill();

  const drawSimpleIcon = (key: IconKey, fill: string | CanvasGradient, pad = 0.66) => {
    const scale = (size * pad) / 24;
    const ox = (size - 24 * scale) / 2;
    const oy = (size - 24 * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(icons[key].path));
    ctx.restore();
  };

  if (kind === 'openai') {
    // Crisp luminous dark medallion ring + ivory OpenAI knot (reads vividly on dark space).
    if (!isLandmark) {
      ctx.beginPath();
      ctx.arc(half, half, size * 0.37, 0, TAU);
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      ctx.fill();
      ctx.lineWidth = size * 0.015;
      ctx.strokeStyle = 'rgba(245, 241, 230, 0.35)';
      ctx.stroke();
    }
    drawSimpleIcon('openai', '#f5f1e6', isLandmark ? 0.6 : 0.56);
  } else if (kind === 'claude') {
    const g = ctx.createRadialGradient(half, half, size * 0.04, half, half, size * 0.38);
    g.addColorStop(0, '#ffba91');
    g.addColorStop(0.55, '#e88b61');
    g.addColorStop(1, '#d16b45');
    drawSimpleIcon('claude', g, 0.68);
  } else if (kind === 'gemini') {
    const R = size * 0.36;
    const r = size * 0.085;
    const sx = R * 0.3;
    const grad = ctx.createLinearGradient(half - R * 0.5, half - R, half + R * 0.5, half + R);
    grad.addColorStop(0, '#4285f4');
    grad.addColorStop(0.35, '#8e75e8');
    grad.addColorStop(0.68, '#de6b78');
    grad.addColorStop(1, '#f4b440');
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -R);
    ctx.quadraticCurveTo(sx, -r, R, 0);
    ctx.quadraticCurveTo(sx, r, 0, R);
    ctx.quadraticCurveTo(-sx, r, -R, 0);
    ctx.quadraticCurveTo(-sx, -r, 0, -R);
    ctx.closePath();
    ctx.fill();
    // Bright white star core
    const coreG = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.42);
    coreG.addColorStop(0, 'rgba(255,255,255,0.85)');
    coreG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.42, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (kind === 'deepseek') {
    const grad = ctx.createLinearGradient(half - size * 0.3, half - size * 0.3, half + size * 0.3, half + size * 0.3);
    grad.addColorStop(0, '#a6ceff');
    grad.addColorStop(0.45, '#5b96ff');
    grad.addColorStop(1, '#3d6fe6');
    drawSimpleIcon('deepseek', grad, 0.7);
  } else if (kind === 'qwen') {
    const grad = ctx.createLinearGradient(half - size * 0.3, half - size * 0.3, half + size * 0.3, half + size * 0.3);
    grad.addColorStop(0, '#c8bcff');
    grad.addColorStop(0.5, '#8f7aff');
    grad.addColorStop(1, '#6852e8');
    drawSimpleIcon('qwen', grad, 0.66);
  } else if (kind === 'grok') {
    // Authentic Grok black-hole slashed-circle emblem (matches the meme's satellite emblem).
    ctx.save();
    ctx.translate(half, half);
    // Dark chassis backing
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, TAU);
    ctx.fillStyle = '#0c101b';
    ctx.fill();
    // Glowing outer ring
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, TAU);
    ctx.lineWidth = size * 0.068;
    ctx.strokeStyle = '#f2f4fa';
    ctx.stroke();
    // Signature diagonal black-hole slash cutting cleanly across the ring
    ctx.beginPath();
    ctx.moveTo(-size * 0.27, size * 0.27);
    ctx.lineTo(size * 0.29, -size * 0.29);
    ctx.lineWidth = size * 0.068;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f2f4fa';
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSolarPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  g.addColorStop(0, '#1e3568');
  g.addColorStop(0.5, '#2b4f96');
  g.addColorStop(1, '#182b54');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(175, 205, 255, 0.42)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(225, 232, 248, 0.7)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// 3D curved tube arc helper (clean anti-aliased orbital tracks + arrows)
// ---------------------------------------------------------------------------

function addCurvedArc(
  parent: THREE.Object3D,
  sample: (a: number) => THREE.Vector3,
  a0: number,
  a1: number,
  tubeRadius: number,
  color: string,
  opacity: number,
  withArrowEnd = true,
  arrowSize = 1.6,
): THREE.Mesh {
  const steps = Math.max(24, Math.ceil(Math.abs(a1 - a0) * 28));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push(sample(a0 + (a1 - a0) * t));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, steps, tubeRadius, 8, false);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);

  if (withArrowEnd) {
    const end = sample(a1);
    const prev = sample(a1 - 0.04);
    const dir = new THREE.Vector3().subVectors(end, prev).normalize();
    const coneGeo = new THREE.ConeGeometry(arrowSize * 0.62, arrowSize * 1.9, 14);
    const coneMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: Math.min(1, opacity + 0.16),
      depthWrite: false,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.copy(end);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    parent.add(cone);
  }
  return mesh;
}

// ---------------------------------------------------------------------------
// Public handle & debug interfaces
// ---------------------------------------------------------------------------

export interface CaptionDebug {
  index: number;
  text: string;
  active: boolean;
  visible: boolean;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface StageDebug {
  stage: { x: number; y: number; halfW: number; halfH: number };
  narrow: boolean;
  width: number;
  height: number;
  captions: CaptionDebug[];
  captionBand: { left: number; top: number; right: number; bottom: number; visible: boolean };
  activeCaption: { left: number; top: number; right: number; bottom: number } | null;
}

export interface SceneHandle {
  dispose(): void;
  hoveredBody(): BodyId | null;
  cameraPosition(): Vec3;
  bodyScreenPosition(id: BodyId): { x: number; y: number } | null;
  ringBounds(): { left: number; right: number; top: number; bottom: number } | null;
  projectPoint(x: number, y: number, z: number): { x: number; y: number } | null;
  time(): number;
  setTime(time: number): void;
  setStation(index: number | null): void;
  debugStage(): StageDebug;
  qwenTagRects(): Array<{
    label: string;
    left: number;
    top: number;
    right: number;
    bottom: number;
    visible: boolean;
  }>;
}

// ---------------------------------------------------------------------------
// Scene Builder
// ---------------------------------------------------------------------------

export function createScene(
  canvas: HTMLCanvasElement,
  motion: MotionState,
  hooks: {
    onHover: (id: BodyId | null) => void;
    onSelect: (id: BodyId | null) => void;
    onStation: (index: number) => void;
  },
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#040710');
  scene.fog = new THREE.FogExp2('#040710', 0.0012);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 1, 3200);

  // ---- Lighting
  scene.add(new THREE.HemisphereLight('#a8c4ff', '#0b1020', 0.9));
  const keyLight = new THREE.DirectionalLight('#e6efff', 1.65);
  keyLight.position.set(-40, 120, 60);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#f4b468', 0.55);
  rimLight.position.set(110, 28, -90);
  scene.add(rimLight);

  // ---- Deep-space abyssal sky dome (subtle cold indigo dust + faint amber warmth)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec3(1,0,0)), c = hash(i + vec3(0,1,0)), d = hash(i + vec3(1,1,0));
        float e = hash(i + vec3(0,0,1)), g = hash(i + vec3(1,0,1)), h = hash(i + vec3(0,1,1)), k = hash(i + vec3(1,1,1));
        return mix(mix(mix(a,b,f.x), mix(c,d,f.x), f.y), mix(mix(e,g,f.x), mix(h,k,f.x), f.y), f.z);
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float band = exp(-pow(d.x * 0.5 + d.z * 0.72 + 0.15, 2.0) * 3.8);
        float n1 = fbm(d * 2.8 + vec3(0.0, uTime * 0.004, 0.0));
        float n2 = fbm(d * 5.2 + vec3(3.2, -1.4, 0.8));
        vec3 base = vec3(0.014, 0.022, 0.044);
        vec3 abyssBlue = vec3(0.032, 0.072, 0.175) * pow(n1, 2.4) * (0.55 + 0.75 * band);
        vec3 ember = vec3(0.075, 0.042, 0.020) * pow(n2, 3.6) * 0.45;
        gl_FragColor = vec4(base + abyssBlue + ember, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 18), skyMat);
  scene.add(skyDome);

  // ---- Per-star twinkling starfield (custom ShaderMaterial for realistic stars)
  const buildStarLayer = (count: number, minR: number, maxR: number, sizeScale: number, seed0: number) => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    let s = seed0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const starPalette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#d2e4ff'),
      new THREE.Color('#a4c2ff'),
      new THREE.Color('#fff0d6'),
      new THREE.Color('#ffd3a8'),
    ];
    for (let i = 0; i < count; i++) {
      const theta = rnd() * TAU;
      const phi = Math.acos(2 * rnd() - 1);
      const r = minR + (maxR - minR) * Math.pow(rnd(), 0.45);
      pos[i * 3] = DEEPSEEK_CX + Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r * 0.75;
      pos[i * 3 + 2] = DEEPSEEK_CZ + Math.sin(phi) * Math.sin(theta) * r;
      const c = starPalette[Math.floor(rnd() * starPalette.length)];
      const lum = 0.45 + Math.pow(rnd(), 1.6) * 0.55;
      col[i * 3] = c.r * lum;
      col[i * 3 + 1] = c.g * lum;
      col[i * 3 + 2] = c.b * lum;
      sizes[i] = sizeScale * (0.65 + Math.pow(rnd(), 2.2) * 2.1);
      phases[i] = rnd() * TAU;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDpr: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        uniform float uDpr;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.72 + 0.28 * sin(uTime * (0.9 + fract(aPhase) * 1.4) + aPhase * 6.2831);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uDpr * (360.0 / max(40.0, -mv.z)), 1.2, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float core = exp(-d * d * 26.0);
          float halo = exp(-d * d * 6.5) * 0.42;
          float alpha = (core + halo) * vTwinkle;
          gl_FragColor = vec4(vColor * (1.0 + core * 0.45), alpha);
        }
      `,
    });
    return { points: new THREE.Points(geo, mat), mat };
  };

  const starFar = buildStarLayer(1900, 420, 1150, 2.2, 13);
  const starMid = buildStarLayer(580, 190, 460, 2.9, 47);
  scene.add(starFar.points, starMid.points);

  // Subtle ambient shooting star streaking occasionally across deep background.
  const meteorGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-22, 0, -6),
  ]);
  const meteorMat = new THREE.LineBasicMaterial({
    color: '#c8ddff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const meteor = new THREE.Line(meteorGeo, meteorMat);
  scene.add(meteor);

  // ---- Subtle gravitational core behind "Rotation"
  const coreGroup = new THREE.Group();
  coreGroup.position.set(HUB_X, 0.2, HUB_Z);
  scene.add(coreGroup);

  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(248, 198, 128, 0.44)', 'rgba(220, 145, 72, 0.16)', 256),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.36,
    }),
  );
  coreGlow.scale.setScalar(28);
  coreGroup.add(coreGlow);

  // ---- Orbital rings with faithful meme broken-arc flow & directional arrowheads
  const tracksGroup = new THREE.Group();
  scene.add(tracksGroup);

  // 1) Inner Rotation Ring (4 clockwise curved arcs connecting N -> E -> S -> W)
  const rotSample = (a: number) => {
    const p = rotationPoint(a, 1.0);
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  const rotArcs: Array<[number, number]> = [
    [-Math.PI / 2 + 0.34, -0.34],
    [0.52, Math.PI / 2 - 0.36],
    [Math.PI / 2 + 0.36, Math.PI - 0.52],
    [Math.PI + 0.34, Math.PI * 1.5 - 0.34],
  ];
  for (const [a0, a1] of rotArcs) {
    addCurvedArc(tracksGroup, rotSample, a0, a1, 0.26, '#d6cfbe', 0.52, true, 1.35);
  }
  // Faint continuous ghost guide circle under the 4 arcs
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) pts.push(rotSample((i / 128) * TAU));
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#9ca8c4', transparent: true, opacity: 0.14, depthWrite: false }),
    );
    tracksGroup.add(guide);
  }

  // 2) Middle Revolution Ring (4 clockwise curved arcs leaving clean space for text)
  const revSample = (a: number) => {
    const p = revolutionPoint(a, 1.0);
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  const revArcs: Array<[number, number]> = [
    [-Math.PI / 2 + 0.38, -0.26],
    [0.28, Math.PI / 2 - 0.34],
    [Math.PI / 2 + 0.34, Math.PI - 0.28],
    [Math.PI + 0.26, Math.PI * 1.5 - 0.38],
  ];
  for (const [a0, a1] of revArcs) {
    addCurvedArc(tracksGroup, revSample, a0, a1, 0.34, '#b8c8ec', 0.56, true, 1.75);
  }
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 160; i++) pts.push(revSample((i / 160) * TAU));
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#8ba4da', transparent: true, opacity: 0.13, depthWrite: false }),
    );
    tracksGroup.add(guide);
  }

  // 3) Outer Eccentric DeepSeek Comet Orbit (sweeping blue-silver arcs enclosing everything)
  const dsSample = (a: number) => {
    const p = deepseekPoint(a, 1.4);
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  const dsArcs: Array<[number, number]> = [
    [-1.64, -0.22], // top-left -> far-right (above Grok)
    [0.24, Math.PI / 2 + 0.12], // far-right -> bottom (below Qwen belt)
    [Math.PI / 2 + 0.18, TAU - 2.38], // bottom -> left -> top-left
  ];
  for (const [a0, a1] of dsArcs) {
    addCurvedArc(tracksGroup, dsSample, a0, a1, 0.44, '#79a6ff', 0.62, true, 2.25);
  }
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 200; i++) pts.push(dsSample((i / 200) * TAU));
    const guide = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#5f8ff0', transparent: true, opacity: 0.14, depthWrite: false }),
    );
    tracksGroup.add(guide);
  }

  // (Asteroid belt uses 260 rocky asteroids + 240 stardust motes for an organic cosmic stream.)

  // ---- Station landmarks (crisp brand emblems anchored at meme stations)
  const texCache = {
    openai: makeBrandTexture('openai', 256, false),
    openaiMark: makeBrandTexture('openai', 256, true),
    claude: makeBrandTexture('claude', 256, false),
    gemini: makeBrandTexture('gemini', 256, false),
    deepseek: makeBrandTexture('deepseek', 256, false),
    qwen: makeBrandTexture('qwen', 256, false),
    grok: makeBrandTexture('grok', 256, false),
  };

  const landmarkSprites: Array<{ stationIndex: number; sprite: THREE.Sprite; baseScale: number; kind: string }> = [];
  STATIONS.forEach((st, idx) => {
    if (!st.landmark) return;
    const isSoftGhost = st.ring === 'deepseek' || st.ring === 'revolution';
    const map =
      st.landmark.icon === 'openai'
        ? texCache.openaiMark
        : st.landmark.icon === 'claude'
          ? texCache.claude
          : st.landmark.icon === 'gemini'
            ? texCache.gemini
            : texCache.deepseek;
    const mat = new THREE.SpriteMaterial({
      map,
      transparent: true,
      opacity: isSoftGhost ? 0.62 : 0.92,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(st.landmark.pos.x, st.landmark.pos.y, st.landmark.pos.z);
    sp.scale.setScalar(st.landmark.scale);
    sp.renderOrder = 3;
    scene.add(sp);
    landmarkSprites.push({ stationIndex: idx, sprite: sp, baseScale: st.landmark.scale, kind: st.landmark.icon });
  });

  // ---- Live Orbiting Bodies + Luminous Trails
  function buildTrail(count: number, colorHex: string, size: number, opacity: number) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const baseCol = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const f = Math.pow(1 - i / count, 1.55);
      col[i * 3] = baseCol.r * f;
      col[i * 3 + 1] = baseCol.g * f;
      col[i * 3 + 2] = baseCol.b * f;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size,
      map: glowTexture('rgba(255,255,255,1)', 'rgba(210,230,255,0.65)', 64),
      transparent: true,
      opacity,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 2;
    scene.add(points);
    return { points, pos, geo, count };
  }

  // DeepSeek live comet (large radiant whale + sweeping multi-stream comet tail!)
  const dsLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.deepseek, transparent: true, depthWrite: false }),
  );
  dsLive.scale.setScalar(15.5);
  dsLive.renderOrder = 6;
  scene.add(dsLive);

  const dsComa = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(155, 206, 255, 0.9)', 'rgba(72, 138, 255, 0.35)', 256),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.72,
    }),
  );
  dsComa.scale.setScalar(26);
  dsComa.renderOrder = 5;
  scene.add(dsComa);

  const dsTrailMain = buildTrail(90, '#7eb8ff', 4.6, 0.92);
  const dsTrailDust = buildTrail(80, '#d2e8ff', 2.6, 0.58);

  // Three iconic curved plasma speed streaks trailing behind the DeepSeek whale comet!
  const dsStreakSpecs = [
    { offset: 0, color: '#9cc8ff', opacity: 0.82 },
    { offset: 2.3, color: '#68a2ff', opacity: 0.55 },
    { offset: -2.3, color: '#68a2ff', opacity: 0.55 },
  ];
  const dsStreaks = dsStreakSpecs.map((sp) => {
    const segs = 28;
    const arr = new Float32Array(segs * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({
        color: sp.color,
        transparent: true,
        opacity: sp.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    line.renderOrder = 4;
    scene.add(line);
    return { geo, arr, segs, offset: sp.offset };
  });

  // Gemini live orbiter (radiant 4-color star + golden-indigo stardust ribbon)
  const gemLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.gemini, transparent: true, depthWrite: false }),
  );
  gemLive.scale.setScalar(13.8);
  gemLive.renderOrder = 6;
  scene.add(gemLive);

  const gemComa = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255, 214, 148, 0.85)', 'rgba(156, 114, 215, 0.32)', 256),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.65,
    }),
  );
  gemComa.scale.setScalar(24);
  gemComa.renderOrder = 5;
  scene.add(gemComa);

  const gemTrail = buildTrail(64, '#f5c074', 3.6, 0.82);

  // Inner Rotation live orbiters (sleek luminous GPT & Claude energy comets circling the inner ring)
  const gptLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.openai, transparent: true, depthWrite: false }),
  );
  gptLive.scale.setScalar(10.2);
  gptLive.renderOrder = 6;
  scene.add(gptLive);
  const gptTrail = buildTrail(34, '#f2ead8', 2.2, 0.56);

  const claudeLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.claude, transparent: true, depthWrite: false }),
  );
  claudeLive.scale.setScalar(11.4);
  claudeLive.renderOrder = 6;
  scene.add(claudeLive);
  const claudeTrail = buildTrail(34, '#f09468', 2.4, 0.62);

  // ---- Qwen Asteroid Belt (7 growing Qwen icons + 260 flowing 3D rocky asteroids + violet dust)
  const qwenSprites: THREE.Sprite[] = [];
  for (let i = 0; i < QWEN_COUNT; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texCache.qwen, transparent: true, depthWrite: false }),
    );
    sp.scale.setScalar(QWEN_MODELS[i].scale);
    sp.renderOrder = 5;
    scene.add(sp);
    qwenSprites.push(sp);
  }

  // 260 faceted 3D asteroids streaming continuously along the entire curved diagonal belt!
  const rockCount = 260;
  const rockGeo = new THREE.DodecahedronGeometry(0.68, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#9b96c8',
    roughness: 0.84,
    metalness: 0.18,
    flatShading: true,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const rockData: Array<{
    u0: number;
    across: number;
    yOff: number;
    speed: number;
    sx: number;
    sy: number;
    sz: number;
    rx: number;
    ry: number;
    rz: number;
    phase: number;
  }> = [];
  let rSeed = 2026;
  const rrnd = () => {
    rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
    return rSeed / 4294967296;
  };
  const rockColor = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const u0 = rrnd();
    // Spread smoothly across a belt width of ~14 world units (denser near spine)
    const across = (rrnd() + rrnd() - 1) * 9.5;
    const yOff = (rrnd() - 0.5) * 4.4;
    const baseS = 0.28 + Math.pow(rrnd(), 1.8) * 1.15;
    rockData.push({
      u0,
      across,
      yOff,
      speed: 0.008 + rrnd() * 0.011,
      sx: baseS * (0.75 + rrnd() * 0.55),
      sy: baseS * (0.65 + rrnd() * 0.5),
      sz: baseS * (0.75 + rrnd() * 0.55),
      rx: (rrnd() - 0.5) * 1.4,
      ry: (rrnd() - 0.5) * 1.4,
      rz: (rrnd() - 0.5) * 1.4,
      phase: rrnd() * TAU,
    });
    // Natural rocky mineral tint: basalt charcoal-slate with subtle Qwen amethyst highlights
    const mix = rrnd();
    rockColor.setRGB(
      0.42 + mix * 0.22,
      0.40 + mix * 0.16,
      0.52 + mix * 0.34,
    );
    rocks.setColorAt(i, rockColor);
  }
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);
  const dummy = new THREE.Object3D();

  // Belt stardust motes
  const beltDustCount = 240;
  const beltDustPos = new Float32Array(beltDustCount * 3);
  for (let i = 0; i < beltDustCount; i++) {
    const p = beltCurvePoint(-0.04 + rrnd() * 1.08);
    const across = (rrnd() + rrnd() - 1) * 11.5;
    beltDustPos[i * 3] = p.x + p.nx * across;
    beltDustPos[i * 3 + 1] = (rrnd() - 0.5) * 4.0 + 1.2;
    beltDustPos[i * 3 + 2] = p.z + p.nz * across;
  }
  const beltDustGeo = new THREE.BufferGeometry();
  beltDustGeo.setAttribute('position', new THREE.BufferAttribute(beltDustPos, 3));
  const beltDust = new THREE.Points(
    beltDustGeo,
    new THREE.PointsMaterial({
      color: '#b2a6ff',
      size: 1.45,
      map: glowTexture('rgba(220,210,255,0.9)', 'rgba(130,115,240,0.2)', 64),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(beltDust);

  // ---- Grok Observation Satellite (authentic Grok emblem + solar arrays + tracking radar dish)
  const satellite = new THREE.Group();
  const dishPivot = new THREE.Group();
  const radarRingMat = new THREE.MeshBasicMaterial({
    color: '#9fc4ff',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const radarRing = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.2, 32), radarRingMat);
  let satBeaconMat: THREE.MeshBasicMaterial;
  {
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 5.2, 4.0),
      new THREE.MeshStandardMaterial({
        color: '#1b2234',
        roughness: 0.34,
        metalness: 0.78,
        emissive: '#121a2d',
        emissiveIntensity: 0.55,
      }),
    );
    satellite.add(chassis);

    const grokSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texCache.grok,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    grokSprite.scale.setScalar(8.4);
    grokSprite.position.set(0, 0.3, 0);
    grokSprite.renderOrder = 7;
    satellite.add(grokSprite);

    const panelTex = makeSolarPanelTexture();
    const panelMat = new THREE.MeshStandardMaterial({
      map: panelTex,
      roughness: 0.24,
      metalness: 0.65,
      emissive: '#132856',
      emissiveIntensity: 0.55,
    });
    const strutMat = new THREE.MeshStandardMaterial({ color: '#c4cad8', metalness: 0.82, roughness: 0.28 });
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 0.22), panelMat);
      wing.position.set(side * 7.2, 0, 0);
      satellite.add(wing);

      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.8, 8), strutMat);
      strut.rotation.z = Math.PI / 2;
      strut.position.set(side * 3.4, 0, 0);
      satellite.add(strut);
    }

    // Parabolic radar dish on top mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 8), strutMat);
    mast.position.set(0, 3.4, 0);
    satellite.add(mast);

    dishPivot.position.set(0, 4.5, 0);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(2.5, 1.35, 22, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#dde2ee',
        side: THREE.DoubleSide,
        roughness: 0.4,
        metalness: 0.55,
      }),
    );
    dish.rotation.x = Math.PI / 2;
    dishPivot.add(dish);

    const feed = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#b4d2ff' }),
    );
    feed.position.set(0, 0, 0.85);
    dishPivot.add(feed);

    radarRing.position.set(0, 0, 1.4);
    dishPivot.add(radarRing);
    satellite.add(dishPivot);

    satBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff5240' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), satBeaconMat);
    beacon.position.set(-2.4, 2.4, 2.1);
    satellite.add(beacon);
  }
  scene.add(satellite);

  // ---------------------------------------------------------------------------
  // DOM Overlay Elements (3D-anchored, GPU-composited, zero reflow per frame!)
  // ---------------------------------------------------------------------------

  const labelLayer = document.getElementById('label-layer')!;
  const railEl = document.getElementById('phase-rail')!;
  const pinEl = document.getElementById('pin')!;

  // Red "You are here" teardrop map pin (matches the meme!)
  pinEl.innerHTML =
    '<svg class="pin-svg" viewBox="0 0 20 26" aria-hidden="true"><path d="M10 0C4.48 0 0 4.48 0 10c0 6.8 10 16 10 16s10-9.2 10-16C20 4.48 15.52 0 10 0zm0 13.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" fill="currentColor"/></svg><span class="pin-label">You are here</span>';

  // Station captions (all 10 meme captions)
  const captions = STATIONS.map((st, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `phase-step is-${st.size}`;
    el.dataset.index = String(i);
    el.dataset.body = st.body;
    el.dataset.ring = st.ring;
    const htmlLines = st.lines.map((l) => `<span class="phase-line">${l}</span>`).join('');
    el.innerHTML = `<span class="phase-index">${String(i + 1).padStart(2, '0')}</span><span class="phase-text">${htmlLines}</span>`;
    el.addEventListener('click', () => hooks.onStation(i));
    railEl.appendChild(el);
    return { i, st, el };
  });

  // Architectural / cosmic diagram labels inked directly in 3D space
  interface WorldLabel {
    id: string;
    body?: BodyId;
    el: HTMLDivElement;
    world: () => Vec3;
    isPlate?: boolean;
    isSize?: boolean;
    baseScale?: number;
  }

  const worldLabels: WorldLabel[] = [];

  const addWorldLabel = (cfg: {
    id: string;
    body?: BodyId;
    className: string;
    html: string;
    world: () => Vec3;
    isPlate?: boolean;
    isSize?: boolean;
    baseScale?: number;
  }) => {
    const el = document.createElement('div');
    el.className = cfg.className;
    if (cfg.body) el.dataset.body = cfg.body;
    el.innerHTML = cfg.html;
    labelLayer.appendChild(el);
    worldLabels.push({
      id: cfg.id,
      body: cfg.body,
      el,
      world: cfg.world,
      isPlate: cfg.isPlate,
      isSize: cfg.isSize,
      baseScale: cfg.baseScale ?? 1,
    });
  };

  // "Rotation" in the center of the inner ring
  addWorldLabel({
    id: 'plate-rotation',
    className: 'label label-plate is-rotation',
    html: 'Rotation',
    world: () => ({ x: HUB_X, y: 0.6, z: HUB_Z }),
    isPlate: true,
  });

  // "Revolution" along the upper-left arc of the middle ring (exact meme placement!)
  addWorldLabel({
    id: 'plate-revolution',
    className: 'label label-plate is-revolution',
    html: 'Revolution',
    world: () => revolutionPoint(-2.34, 0.8, REVOLUTION_RADIUS + 10.5),
    isPlate: true,
  });

  // "Grok observation satellite / @Grok is this true?" directly under the satellite
  addWorldLabel({
    id: 'grok-label',
    body: 'satellite',
    className: 'label label-callout is-grok',
    html: '<span class="callout-main">Grok observation satellite</span><span class="callout-sub">@Grok is this true?</span>',
    world: () => {
      const s = satellitePosition(time);
      return narrow
        ? { x: s.x + 15.5, y: s.y - 2.0, z: s.z }
        : { x: s.x, y: s.y - 2.0, z: s.z + 11.5 };
    },
  });

  // "Qwen Asteroid Belt" below-right of the belt
  addWorldLabel({
    id: 'qwen-belt-label',
    body: 'asteroid',
    className: 'label label-callout is-belt',
    html: '<span class="callout-main">Qwen Asteroid Belt</span>',
    world: () => (narrow ? { x: 96, y: 0.8, z: 62 } : beltPosition(time)),
  });

  // 7 Qwen model weight tags ("0.5B" .. "397B") tucked cleanly beside each Qwen icon
  const qwenTagEntries: Array<{ el: HTMLDivElement; idx: number }> = [];
  QWEN_MODELS.forEach((m, idx) => {
    const el = document.createElement('div');
    el.className = 'label label-size';
    el.dataset.body = 'qwen';
    el.textContent = m.size;
    labelLayer.appendChild(el);
    qwenTagEntries.push({ el, idx });
    worldLabels.push({
      id: `qwen-size-${m.size}`,
      body: 'qwen',
      el,
      isSize: true,
      world: () => {
        const p = qwenPosition(idx, time);
        const u = 0.05 + (idx / (QWEN_COUNT - 1)) * 0.9;
        const curve = beltCurvePoint(u);
        const offset = m.scale * 0.56 + 6.4;
        return {
          x: p.x + curve.nx * offset,
          y: p.y,
          z: p.z + curve.nz * offset,
        };
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Stage & Resize
  // ---------------------------------------------------------------------------

  let width = 1;
  let height = 1;
  let narrow = false;
  let stage = { x: 0, y: 0, halfW: 1, halfH: 1 };
  let captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };

  const mastheadEl = document.querySelector<HTMLElement>('.masthead');
  const footnoteEl = document.querySelector<HTMLElement>('.footnote');

  function measureUi() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    narrow = w <= 900;
    const mast = mastheadEl?.getBoundingClientRect();
    const foot = footnoteEl?.getBoundingClientRect();
    let left: number;
    let right: number;
    let top: number;
    let bottom: number;
    if (!narrow) {
      left = 20;
      right = w - 20;
      top = Math.max(24, (mast?.bottom ?? 52) - 8);
      bottom = (foot?.top ?? h - 36) - 8;
      captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };
    } else {
      left = 10;
      right = w - 10;
      top = (mast?.bottom ?? 48) + 8;
      const active = railEl.querySelector<HTMLElement>('.phase-step.is-active');
      const rect = active?.getBoundingClientRect();
      const visible = !!rect && rect.height > 0;
      captionBand = {
        left: rect?.left ?? 0,
        top: rect?.top ?? h - 96,
        right: rect?.right ?? 0,
        bottom: rect?.bottom ?? h - 96,
        visible,
      };
      bottom = (visible ? rect!.top : h - 104) - 12;
      for (const c of captions) {
        c.el.style.transform = '';
        c.el.style.opacity = '';
      }
    }
    stage = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      halfW: Math.max(80, (right - left) / 2),
      halfH: Math.max(80, (bottom - top) / 2),
    };
  }

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    measureUi();
  };
  resize();
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------------------
  // Picking & Hover
  // ---------------------------------------------------------------------------

  const bodyPositions = new Map<BodyId, Vec3>();
  const tmpV = new THREE.Vector3();
  const tmpW = new THREE.Vector3();
  const focalPx = () => height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);

  const setHover = (id: BodyId | null) => {
    for (const wl of worldLabels) {
      if (wl.body) wl.el.classList.toggle('is-hover', wl.body === id);
    }
    hooks.onHover(id);
  };

  const pick = (clientX: number, clientY: number): BodyId | null => {
    const rect = canvas.getBoundingClientRect();
    const focal = focalPx();
    let best: BodyId | null = null;
    let bestScore = Infinity;
    for (const [id, p] of bodyPositions) {
      tmpW.set(p.x, p.y, p.z).project(camera);
      if (tmpW.z > 1 || tmpW.z < -1) continue;
      const sx = (tmpW.x * 0.5 + 0.5) * rect.width + rect.left;
      const sy = (-tmpW.y * 0.5 + 0.5) * rect.height + rect.top;
      const dCam = camera.position.distanceTo(tmpV.set(p.x, p.y, p.z));
      const iconR = (BODY_PICK_RADIUS[id] * 0.5 * focal) / Math.max(1, dCam);
      const tol = clampN(iconR * 1.35, 20, 74);
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d > tol) continue;
      const score = d / tol + (tmpW.z + 1) * 0.08;
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best;
  };

  // ---------------------------------------------------------------------------
  // Main Animation Loop
  // ---------------------------------------------------------------------------

  let raf = 0;
  let last = performance.now();
  let time = 2; // clean starting state where DeepSeek is soaring near top-left & Gemini near top
  let hoveredId: BodyId | null = null;
  let pinStation: number | null = null;
  let captionActive = -1;

  const applyActiveStation = (idx: number) => {
    if (idx === captionActive) return;
    captionActive = idx;
    for (const c of captions) {
      const on = c.i === idx;
      c.el.classList.toggle('is-active', on);
      if (on) c.el.setAttribute('aria-current', 'true');
      else c.el.removeAttribute('aria-current');
    }
    if (narrow) measureUi();
  };

  const project3D = (p: Vec3, homeDist: number) => {
    tmpV.set(p.x, p.y, p.z).project(camera);
    const sx = (tmpV.x * 0.5 + 0.5) * width;
    const sy = (-tmpV.y * 0.5 + 0.5) * height;
    const dCam = camera.position.distanceTo(tmpW.set(p.x, p.y, p.z));
    // Viewport-proportional scale so 1280x720, 1440x900, and 4K keep exact ring-to-text proportions.
    const vpFit = narrow ? 1 : clampN(Math.min(width / 1420, height / 860), 0.78, 1.12);
    const rawScale = (homeDist / Math.max(20, dCam)) * vpFit;
    const scale = motion.reduced ? vpFit : clampN(Math.pow(rawScale, 0.88), 0.34, 1.85);
    const onScreen =
      tmpV.z > -1 && tmpV.z < 1 && sx > -180 && sx < width + 180 && sy > -120 && sy < height + 120;
    return { sx, sy, scale, onScreen, ndcZ: tmpV.z };
  };

  const animate = (now: number) => {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.5, Math.max(0, (now - last) / 1000));
    last = now;
    if (!motion.paused) time += dt * (motion.reduced ? 0.3 : 1);

    const activeIdx = pinStation ?? phaseIndex(time);
    applyActiveStation(activeIdx);

    const pose = cameraPose(time, motion, {
      width,
      height,
      stageX: stage.x,
      stageY: stage.y,
      stageHalfW: stage.halfW,
      stageHalfH: stage.halfH,
      compact: narrow,
    });

    camera.setViewOffset(width, height, pose.lensX, pose.lensY, width, height);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.lookAt(pose.lx, pose.ly, pose.lz);
    camera.updateMatrixWorld();

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = 0.24 / pose.dist;
    }

    // ---- Sky & twinkling stars
    skyMat.uniforms.uTime.value = time;
    starFar.mat.uniforms.uTime.value = time;
    starMid.mat.uniforms.uTime.value = time;
    starFar.points.rotation.y = time * 0.0022;
    starMid.points.rotation.y = -time * 0.004;

    // Occasional distant shooting star
    const meteorCycle = (time * 0.09) % 1;
    if (!motion.reduced && meteorCycle < 0.08) {
      const mT = meteorCycle / 0.08;
      meteor.position.set(-220 + mT * 260, -45 + mT * 18, -160 + mT * 95);
      meteorMat.opacity = Math.sin(mT * Math.PI) * 0.52;
    } else {
      meteorMat.opacity = 0;
    }

    // ---- Rotation core subtle breathing
    const corePulse = 0.5 + 0.5 * Math.sin(time * 0.9);
    coreGlow.material.opacity = 0.32 + corePulse * 0.08;
    coreGlow.scale.setScalar(26 + corePulse * 2.5);

    // ---- DeepSeek live comet + multi-stream plasma tail
    const dsPos = outerPosition(time);
    dsLive.position.set(dsPos.x, dsPos.y, dsPos.z);
    dsComa.position.set(dsPos.x, dsPos.y - 0.1, dsPos.z);
    bodyPositions.set('deepseek', dsPos);
    // Coma glows brightest near "reclaims the throne!", cools slightly near "is garbage!"
    const dsAng = deepseekAngle(time);
    const dsHype = 0.55 + 0.45 * Math.cos(dsAng + 2.1);
    dsComa.material.opacity = 0.42 + dsHype * 0.44;
    dsComa.scale.setScalar(20 + dsHype * 11);

    for (let i = 0; i < dsTrailMain.count; i++) {
      const p = outerPosition(time - i * 0.14);
      dsTrailMain.pos[i * 3] = p.x;
      dsTrailMain.pos[i * 3 + 1] = p.y - 0.15;
      dsTrailMain.pos[i * 3 + 2] = p.z;
    }
    dsTrailMain.geo.attributes.position.needsUpdate = true;

    for (let i = 0; i < dsTrailDust.count; i++) {
      const p = outerPosition(time - i * 0.2);
      const spread = (i / dsTrailDust.count) * 4.5;
      dsTrailDust.pos[i * 3] = p.x + Math.sin(i * 3.7 + time * 0.6) * spread;
      dsTrailDust.pos[i * 3 + 1] = p.y + Math.cos(i * 2.3) * spread * 0.35;
      dsTrailDust.pos[i * 3 + 2] = p.z + Math.cos(i * 4.1 + time * 0.5) * spread;
    }
    dsTrailDust.geo.attributes.position.needsUpdate = true;

    // Update the 3 iconic curved blue speed streaks trailing behind DeepSeek
    for (const sk of dsStreaks) {
      for (let i = 0; i < sk.segs; i++) {
        const p = outerPosition(time - i * 0.28);
        const pNext = outerPosition(time - i * 0.28 - 0.12);
        const tx = p.x - pNext.x;
        const tz = p.z - pNext.z;
        const len = Math.hypot(tx, tz) || 1;
        const nx = -tz / len;
        const nz = tx / len;
        const spread = sk.offset * (1 + (i / sk.segs) * 0.75);
        sk.arr[i * 3] = p.x + nx * spread;
        sk.arr[i * 3 + 1] = p.y - 0.1;
        sk.arr[i * 3 + 2] = p.z + nz * spread;
      }
      sk.geo.attributes.position.needsUpdate = true;
    }

    // ---- Gemini live orbiter (dynamically brightens on launch, dims when ignored!)
    const gemPos = geminiOuterPosition(time);
    const gemLum = geminiLuminance(time);
    gemLive.position.set(gemPos.x, gemPos.y, gemPos.z);
    gemLive.scale.setScalar(11.6 + gemLum * 3.6);
    gemLive.material.opacity = 0.62 + gemLum * 0.38;
    gemLive.material.rotation = Math.sin(time * 0.6) * 0.12;
    gemComa.position.set(gemPos.x, gemPos.y - 0.1, gemPos.z);
    gemComa.material.opacity = 0.24 + gemLum * 0.58;
    gemComa.scale.setScalar(16 + gemLum * 14);
    bodyPositions.set('gemini', gemPos);

    for (let i = 0; i < gemTrail.count; i++) {
      const p = geminiOuterPosition(time - i * 0.12);
      gemTrail.pos[i * 3] = p.x;
      gemTrail.pos[i * 3 + 1] = p.y - 0.2;
      gemTrail.pos[i * 3 + 2] = p.z;
    }
    gemTrail.geo.attributes.position.needsUpdate = true;

    // ---- Inner Rotation live orbiters (GPT + Claude orbiting opposite on the same ring!)
    const gp = gptPosition(time);
    gptLive.position.set(gp.x, gp.y, gp.z);
    gptLive.material.rotation = -time * 0.22; // smooth in-plane rotation, never disappears edge-on
    bodyPositions.set('gpt', gp);
    for (let i = 0; i < gptTrail.count; i++) {
      const p = gptPosition(time - i * 0.1);
      gptTrail.pos[i * 3] = p.x;
      gptTrail.pos[i * 3 + 1] = p.y - 0.2;
      gptTrail.pos[i * 3 + 2] = p.z;
    }
    gptTrail.geo.attributes.position.needsUpdate = true;

    const cl = claudePosition(time);
    claudeLive.position.set(cl.x, cl.y, cl.z);
    claudeLive.material.rotation = time * 0.16;
    bodyPositions.set('claude', cl);
    for (let i = 0; i < claudeTrail.count; i++) {
      const p = claudePosition(time - i * 0.1);
      claudeTrail.pos[i * 3] = p.x;
      claudeTrail.pos[i * 3 + 1] = p.y - 0.2;
      claudeTrail.pos[i * 3 + 2] = p.z;
    }
    claudeTrail.geo.attributes.position.needsUpdate = true;

    // ---- Landmark illumination as orbiters sweep past
    for (const lm of landmarkSprites) {
      const st = STATIONS[lm.stationIndex];
      const prox = stationProximity(st, time);
      const pinned = pinStation === lm.stationIndex ? 1 : 0;
      const boost = Math.max(prox, pinned);
      const isGhost = st.ring === 'deepseek' || st.ring === 'revolution';
      lm.sprite.material.opacity = isGhost ? 0.52 + boost * 0.44 : 0.78 + boost * 0.22;
      lm.sprite.scale.setScalar(lm.baseScale * (1 + boost * 0.14));
      if (lm.kind === 'claude') {
        lm.sprite.material.rotation = time * 0.1;
      } else if (lm.kind === 'openai') {
        lm.sprite.material.rotation = -time * 0.08;
      }
    }

    // ---- Qwen Asteroid Belt (7 icons + 260 streaming 3D asteroids)
    for (let i = 0; i < QWEN_COUNT; i++) {
      const qp = qwenPosition(i, time);
      qwenSprites[i].position.set(qp.x, qp.y, qp.z);
      qwenSprites[i].material.rotation = Math.sin(time * 0.35 + i) * 0.16;
      if (i === 3) bodyPositions.set('qwen', qp);
    }
    bodyPositions.set('asteroid', beltMidPosition(time));

    for (let i = 0; i < rockCount; i++) {
      const rd = rockData[i];
      const u = ((rd.u0 + time * rd.speed) % 1.08) - 0.04;
      const pt = beltCurvePoint(u);
      const sway = Math.sin(time * 0.5 + rd.phase) * 0.7;
      dummy.position.set(
        pt.x + pt.nx * (rd.across + sway),
        1.2 + rd.yOff + Math.cos(time * 0.4 + rd.phase) * 0.45,
        pt.z + pt.nz * (rd.across + sway),
      );
      dummy.rotation.set(time * rd.rx + rd.phase, time * rd.ry, time * rd.rz);
      // Taper gently at the two ends of the belt so asteroids fade into space smoothly
      const edgeFade = Math.min(1, Math.min((u + 0.04) * 9, (1.04 - u) * 9));
      dummy.scale.set(rd.sx * edgeFade, rd.sy * edgeFade, rd.sz * edgeFade);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;

    // ---- Grok Observation Satellite (station-keeping + tracking dish + radar ping)
    const satPos = satellitePosition(time);
    satellite.position.set(satPos.x, satPos.y, satPos.z);
    satellite.rotation.set(
      -0.38 + Math.sin(time * 0.25) * 0.06,
      Math.sin(time * 0.17) * 0.18,
      Math.sin(time * 0.32) * 0.05,
    );
    bodyPositions.set('satellite', satPos);

    // Point Grok's parabolic dish smoothly toward DeepSeek or Gemini (whichever is closer)
    const dDs = Math.hypot(dsPos.x - satPos.x, dsPos.z - satPos.z);
    const dGm = Math.hypot(gemPos.x - satPos.x, gemPos.z - satPos.z);
    const trackTarget = dDs < dGm ? dsPos : gemPos;
    dishPivot.lookAt(trackTarget.x, trackTarget.y, trackTarget.z);

    // Expanding subtle radar pulse ring
    const ping = (time * 0.45) % 1;
    radarRing.scale.setScalar(0.5 + ping * 3.4);
    radarRing.position.z = 1.1 + ping * 4.5;
    radarRingMat.opacity = (1 - ping) * (1 - ping) * 0.45;

    // Blinking crimson beacon
    satBeaconMat.color.setHex(Math.sin(time * 3.6) > 0.15 ? 0xff5240 : 0x441612);

    // -----------------------------------------------------------------------
    // Place all 3D-anchored DOM captions, pin, and labels via GPU transforms
    // -----------------------------------------------------------------------

    // 1) Red "You are here" pin (sits cleanly on Rotation's top-right arc)
    {
      const pinPos =
        pinStation !== null
          ? {
              x: STATIONS[pinStation].textPos.x,
              y: 2.4,
              z: STATIONS[pinStation].textPos.z - 8.5,
            }
          : YOU_ARE_HERE_POS;
      const proj = project3D(pinPos, pose.homeDist);
      const bob = motion.reduced ? 0 : Math.sin(time * 2.4) * 2.2;
      pinEl.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${(proj.sy + bob).toFixed(1)}px, 0) translate(-16%, -75%) scale(${proj.scale.toFixed(3)})`;
      pinEl.style.opacity = proj.onScreen ? '1' : '0';
    }

    // 2) Station captions (desktop: all 10 anchored in 3D space; narrow: bottom readout)
    if (!narrow) {
      for (const c of captions) {
        const proj = project3D(c.st.textPos, pose.homeDist);
        const prox = stationProximity(c.st, time);
        const pinned = pinStation === c.i;
        c.el.classList.toggle('is-lit', prox > 0.48 || pinned);
        c.el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${proj.scale.toFixed(3)})`;
        c.el.style.opacity = proj.onScreen ? '1' : '0';
      }
    }

    // 3) Diagram plates, Grok callout, Qwen Asteroid Belt, and 7 Qwen weight tags
    for (const wl of worldLabels) {
      const proj = project3D(wl.world(), pose.homeDist);
      const s = proj.scale * (wl.baseScale ?? 1);
      // Slight tilt for "Revolution" along the upper-left arc (matches meme!)
      const rot = wl.id === 'plate-revolution' && Math.abs(motion.yaw) < 0.45 ? ' rotate(-33deg)' : '';
      wl.el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${s.toFixed(3)})${rot}`;
      wl.el.style.opacity = proj.onScreen ? '1' : '0';
    }

    // Keep unused references clean
    void gptAngle;
    void claudeAngle;
    void geminiAngle;
    void DEEPSEEK_PERIOD;

    renderer.render(scene, camera);

    // Hover pick every frame
    if (!motion.dragging && motion.pointerX >= 0 && motion.pointerY >= 0) {
      const id = pick(motion.pointerX, motion.pointerY);
      if (id !== hoveredId) {
        hoveredId = id;
        setHover(id);
      }
    } else if (hoveredId !== null) {
      hoveredId = null;
      setHover(null);
    }
  };

  const onPointerMove = (ev: PointerEvent) => {
    motion.pointerX = ev.clientX;
    motion.pointerY = ev.clientY;
  };
  const onPointerLeave = () => {
    motion.pointerX = -1;
    motion.pointerY = -1;
    if (hoveredId !== null) {
      hoveredId = null;
      setHover(null);
    }
  };
  const onClick = (ev: PointerEvent) => {
    if (motion.dragging || motion.dragMoved > 5) return;
    const id = pick(ev.clientX, ev.clientY);
    hooks.onSelect(id);
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);

  raf = requestAnimationFrame((n) => {
    last = n;
    animate(n);
  });

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      renderer.dispose();
    },
    hoveredBody: () => hoveredId,
    cameraPosition: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
    bodyScreenPosition: (id: BodyId) => {
      const p = bodyPositions.get(id);
      if (!p) return null;
      const rect = canvas.getBoundingClientRect();
      tmpW.set(p.x, p.y, p.z).project(camera);
      if (tmpW.z > 1 || tmpW.z < -1) return null;
      return {
        x: rect.left + (tmpW.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-tmpW.y * 0.5 + 0.5) * rect.height,
      };
    },
    ringBounds: () => {
      const rect = canvas.getBoundingClientRect();
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU;
        const p = deepseekPoint(a, 1.4);
        tmpW.set(p.x, p.y, p.z).project(camera);
        if (tmpW.z > 1 || tmpW.z < -1) return null;
        const x = rect.left + (tmpW.x * 0.5 + 0.5) * rect.width;
        const y = rect.top + (-tmpW.y * 0.5 + 0.5) * rect.height;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      return { left, right, top, bottom };
    },
    projectPoint: (x: number, y: number, z: number) => {
      const rect = canvas.getBoundingClientRect();
      tmpW.set(x, y, z).project(camera);
      if (tmpW.z > 1 || tmpW.z < -1) return null;
      return {
        x: rect.left + (tmpW.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-tmpW.y * 0.5 + 0.5) * rect.height,
      };
    },
    time: () => time,
    setTime: (t: number) => {
      time = t;
    },
    setStation: (index: number | null) => {
      pinStation = index;
      applyActiveStation(index ?? phaseIndex(time));
    },
    qwenTagRects: () =>
      qwenTagEntries.map((t) => {
        const b = t.el.getBoundingClientRect();
        return {
          label: t.el.textContent?.trim() ?? '',
          left: b.left,
          top: b.top,
          right: b.right,
          bottom: b.bottom,
          visible: getComputedStyle(t.el).display !== 'none' && parseFloat(t.el.style.opacity || '1') > 0.5,
        };
      }),
    debugStage: () => {
      const box = (el: Element) => {
        const b = el.getBoundingClientRect();
        return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
      };
      const activeEl = captions.find((c) => c.el.classList.contains('is-active'))?.el;
      return {
        stage,
        narrow,
        width,
        height,
        captions: captions.map((c) => {
          const b = box(c.el);
          const cs = getComputedStyle(c.el);
          return {
            index: c.i,
            text: c.st.title,
            active: c.el.classList.contains('is-active'),
            visible: cs.display !== 'none' && parseFloat(c.el.style.opacity || '1') > 0.5,
            left: b.left,
            top: b.top,
            right: b.right,
            bottom: b.bottom,
          };
        }),
        captionBand,
        activeCaption: activeEl ? box(activeEl) : null,
      };
    },
  };
}
