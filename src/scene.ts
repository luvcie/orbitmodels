// Three.js scene: faithful 3D cosmic visualization of the AI model orbit map.
// Features three independent Keplerian orbits (inner Rotation, middle Revolution,
// outer eccentric DeepSeek comet), the Grok Observation Satellite, and the
// flowing Qwen Asteroid Belt (0.5B -> 397B), with GPU-composited 3D-anchored labels.
import * as THREE from 'three';
import icons from './generated/icons.json';
import type { MotionState } from './motion';
import {
  DEFAULT_INTELLIGENCE_ID,
  LAB_ORDER,
  costPerIndex,
  formatCostPerPt,
  formatParamsPerPt,
  formatTaskCost,
  frontierIndexAt,
  paramsPerIndex,
  taskCostPerIndex,
  type LabId,
  type TimedRelease,
} from './data/releases';
import {
  createHelixLayer,
  type ActiveHelixModel,
  type BrandIconKind,
  type HelixState,
} from './helix';
import {
  CAMERA_FOV,
  DEEPSEEK_CX,
  DEEPSEEK_CZ,
  HUB_X,
  HUB_Z,
  QWEN_COUNT,
  QWEN_MODELS,
  REVOLUTION_RADIUS,
  STATIONS,
  angularDiff,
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
  kind: BrandIconKind,
  size = 256,
  isLandmark = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  // Subtle ambient halo baked softly behind the crisp glyph so it pops off deep space.
  const haloSpec: Record<BrandIconKind, [string, string]> = {
    openai: ['rgba(245,241,230,0.26)', 'rgba(210,220,245,0.06)'],
    claude: ['rgba(232,139,97,0.34)', 'rgba(217,119,87,0.08)'],
    gemini: ['rgba(155,114,203,0.34)', 'rgba(66,133,244,0.09)'],
    deepseek: ['rgba(94,160,255,0.36)', 'rgba(60,120,240,0.10)'],
    qwen: ['rgba(148,132,255,0.32)', 'rgba(105,80,239,0.08)'],
    grok: ['rgba(235,240,250,0.28)', 'rgba(140,170,220,0.06)'],
    kimi: ['rgba(70,211,190,0.34)', 'rgba(38,166,154,0.09)'],
    glm: ['rgba(242,193,78,0.34)', 'rgba(210,152,44,0.08)'],
    mistral: ['rgba(255,111,76,0.36)', 'rgba(245,158,11,0.09)'],
    meta: ['rgba(46,168,255,0.34)', 'rgba(4,103,223,0.09)'],
    minimax: ['rgba(242,85,122,0.34)', 'rgba(231,53,98,0.09)'],
    nvidia: ['rgba(130,201,30,0.36)', 'rgba(118,185,0,0.10)'],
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
    drawSimpleIcon('openai', '#f5f1e6', isLandmark ? 0.62 : 0.68);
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
    // Official xAI Grok black-hole singularity emblem on a clean transparent background.
    drawSimpleIcon('grok', '#f5f6fa', 0.68);
  } else if (kind === 'kimi') {
    const grad = ctx.createLinearGradient(half - size * 0.3, half - size * 0.3, half + size * 0.3, half + size * 0.3);
    grad.addColorStop(0, '#9bf5e6');
    grad.addColorStop(0.5, '#46d3be');
    grad.addColorStop(1, '#259d90');
    drawSimpleIcon('kimi', grad, 0.66);
  } else if (kind === 'glm') {
    const grad = ctx.createLinearGradient(half - size * 0.3, half - size * 0.3, half + size * 0.3, half + size * 0.3);
    grad.addColorStop(0, '#ffe399');
    grad.addColorStop(0.5, '#e7c454');
    grad.addColorStop(1, '#c48f2a');
    drawSimpleIcon('glm', grad, 0.64);
  } else if (kind === 'mistral') {
    const grad = ctx.createLinearGradient(half, half - size * 0.32, half, half + size * 0.32);
    grad.addColorStop(0, '#ffd452');
    grad.addColorStop(0.5, '#ff8a3d');
    grad.addColorStop(1, '#e84830');
    drawSimpleIcon('mistral', grad, 0.66);
  } else if (kind === 'meta') {
    const grad = ctx.createLinearGradient(half - size * 0.34, half - size * 0.24, half + size * 0.34, half + size * 0.24);
    grad.addColorStop(0, '#7dd3fc');
    grad.addColorStop(0.5, '#2ea8ff');
    grad.addColorStop(1, '#0467df');
    drawSimpleIcon('meta', grad, 0.7);
  } else if (kind === 'minimax') {
    const grad = ctx.createLinearGradient(half - size * 0.3, half - size * 0.3, half + size * 0.3, half + size * 0.3);
    grad.addColorStop(0, '#ff8fab');
    grad.addColorStop(0.5, '#f2557a');
    grad.addColorStop(1, '#d92658');
    drawSimpleIcon('minimax', grad, 0.68);
  } else if (kind === 'nvidia') {
    const grad = ctx.createLinearGradient(half - size * 0.34, half - size * 0.24, half + size * 0.34, half + size * 0.24);
    grad.addColorStop(0, '#b2f252');
    grad.addColorStop(0.5, '#82c91e');
    grad.addColorStop(1, '#5d9b00');
    drawSimpleIcon('nvidia', grad, 0.72);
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
// Static orbital track builder: merges all curved tubes & arrowheads into ONE
// single indexed BufferGeometry (1 WebGL draw call instead of 25).
// ---------------------------------------------------------------------------

interface TrackBuilder {
  pos: number[];
  col: number[];
  idx: number[];
}

function appendGeometryColored(
  tb: TrackBuilder,
  geo: THREE.BufferGeometry,
  colorHex: string,
  alpha: number,
  matrix?: THREE.Matrix4,
  alphaFn?: (u: number) => number,
) {
  const pAttr = geo.getAttribute('position');
  const uvAttr = alphaFn ? geo.getAttribute('uv') : null;
  const iAttr = geo.getIndex();
  const base = tb.pos.length / 3;
  const c = new THREE.Color(colorHex);
  const v = new THREE.Vector3();
  for (let i = 0; i < pAttr.count; i++) {
    v.fromBufferAttribute(pAttr, i);
    if (matrix) v.applyMatrix4(matrix);
    tb.pos.push(v.x, v.y, v.z);
    const a = uvAttr && alphaFn ? alphaFn(uvAttr.getX(i)) : alpha;
    tb.col.push(c.r, c.g, c.b, a);
  }
  if (iAttr) {
    for (let i = 0; i < iAttr.count; i++) tb.idx.push(base + iAttr.getX(i));
  } else {
    for (let i = 0; i < pAttr.count; i++) tb.idx.push(base + i);
  }
  geo.dispose();
}

function addMergedArc(
  tb: TrackBuilder,
  sample: (a: number) => THREE.Vector3,
  a0: number,
  a1: number,
  tubeRadius: number,
  color: string,
  opacity: number,
  arrowSize = 1.6,
) {
  const steps = Math.max(20, Math.ceil(Math.abs(a1 - a0) * 24));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(sample(a0 + (a1 - a0) * (i / steps)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  appendGeometryColored(
    tb,
    new THREE.TubeGeometry(curve, steps, tubeRadius, 6, false),
    color,
    opacity,
    undefined,
    (u) => opacity * (0.18 + 0.82 * u),
  );

  const end = sample(a1);
  const prev = sample(a1 - 0.04);
  const dir = new THREE.Vector3().subVectors(end, prev).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const m = new THREE.Matrix4().compose(end, q, new THREE.Vector3(1, 1, 1));
  appendGeometryColored(
    tb,
    new THREE.ConeGeometry(arrowSize * 0.62, arrowSize * 1.9, 10),
    color,
    Math.min(1, opacity + 0.16),
    m,
  );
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
  /** Current 3D world position of the user-placed "You are here" pin, or null if docked bottom-right. */
  pinWorld(): Vec3 | null;
  /** Place the pin at a 3D world point, or pass null to return it to the bottom-right dock. */
  setPinWorld(pos: Vec3 | null): void;
  helixState(): HelixState;
  setHelixState(patch: Partial<HelixState>): void;
  helixActiveModels(): ReadonlyArray<ActiveHelixModel>;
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

export interface SceneHooks {
  onBeforeFrame?: (now: number, simTime: number) => void;
  onHover: (id: BodyId | null) => void;
  onSelect: (id: BodyId | null) => void;
  onStation: (index: number) => void;
  onHelixSelect?: (release: TimedRelease) => void;
  onHelixHover?: (release: TimedRelease | null) => void;
  onHelixEmptyClick?: () => void;
  onHelixCoreHover?: (hovering: boolean) => void;
  onHelixCoreClick?: () => void;
  onHelixStateChange?: (state: HelixState) => void;
}

export function createScene(
  canvas: HTMLCanvasElement,
  motion: MotionState,
  hooks: SceneHooks,
): SceneHandle {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });
  } catch {
    const appEl = document.getElementById('app');
    if (appEl) {
      const msg = document.createElement('div');
      msg.setAttribute('role', 'alert');
      msg.style.cssText =
        'position:fixed;inset:0;z-index:999;display:grid;place-items:center;padding:24px;background:#060913;color:#e6eaf4;font:500 15px/1.55 system-ui,sans-serif;text-align:center;';
      msg.textContent =
        'WebGL is required to view Orbitmodels. Enable hardware acceleration or close unused WebGL tabs and reload.';
      appEl.appendChild(msg);
    }
    const fallbackHelix: HelixState = {
      t: 1,
      selectedId: DEFAULT_INTELLIGENCE_ID,
      soloLab: null,
      lens: 'intelligence',
      costBasis: 'token',
      paramBasis: 'total',
      view: 'present',
    };
    return {
      dispose() {},
      hoveredBody: () => null,
      cameraPosition: () => ({ x: 0, y: 0, z: 0 }),
      bodyScreenPosition: () => null,
      ringBounds: () => null,
      projectPoint: () => null,
      time: () => 0,
      setTime() {},
      setStation() {},
      pinWorld: () => null,
      setPinWorld() {},
      helixState: () => ({ ...fallbackHelix }),
      setHelixState(patch) {
        Object.assign(fallbackHelix, patch);
        hooks.onHelixStateChange?.({ ...fallbackHelix });
      },
      helixActiveModels: () => [],
      qwenTagRects: () => [],
      debugStage: () => ({
        stage: { x: 0, y: 0, halfW: 1, halfH: 1 },
        narrow: false,
        width: window.innerWidth,
        height: window.innerHeight,
        captions: [],
        captionBand: { left: 0, top: 0, right: 0, bottom: 0, visible: false },
        activeCaption: null,
      }),
    };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 1, 3200);

  // ---- Lighting (only used by Grok satellite meshes)
  scene.add(new THREE.HemisphereLight('#a8c4ff', '#0b1020', 0.95));
  const keyLight = new THREE.DirectionalLight('#e6efff', 1.55);
  keyLight.position.set(-40, 120, 60);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#f4b468', 0.5);
  rimLight.position.set(110, 28, -90);
  scene.add(rimLight);

  // Deep-space nebula wash is rendered in CSS on .app (0 WebGL fillrate cost).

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
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r2 = dot(uv, uv);
          if (r2 > 0.25) discard;
          float f = 1.0 - r2 * 4.0;
          float halo = f * f * 0.45;
          float core = halo * f * f * 2.4;
          gl_FragColor = vec4(vColor * (1.0 + core * 0.45), (core + halo) * vTwinkle);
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

  // ---- Pure glowing 3D solar core at the center of the inner GPT/Claude orbit
  const coreGroup = new THREE.Group();
  coreGroup.position.set(HUB_X, 1.2, HUB_Z);
  scene.add(coreGroup);

  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255, 232, 178, 0.88)', 'rgba(232, 146, 62, 0.34)', 256),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.86,
    }),
  );
  coreGlow.scale.setScalar(28);
  coreGlow.renderOrder = 1;
  coreGroup.add(coreGlow);

  const coreInnerCorona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255, 250, 228, 0.96)', 'rgba(255, 206, 118, 0.44)', 256),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.9,
    }),
  );
  coreInnerCorona.scale.setScalar(13);
  coreInnerCorona.renderOrder = 2;
  coreGroup.add(coreInnerCorona);

  // Subtle concentric astrolabe corona ring gently rotating in the orbital plane
  const coreCoronaRing = new THREE.Mesh(
    new THREE.RingGeometry(8.2, 8.55, 72),
    new THREE.MeshBasicMaterial({
      color: '#f6c880',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  coreCoronaRing.rotation.x = -Math.PI / 2;
  coreGroup.add(coreCoronaRing);

  // Volumetric photosphere orb with 2-octave domain-warped plasma granulation & Fresnel limb
  const sunMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;
      float gyroid(vec3 p) {
        return dot(sin(p), cos(p.yzx));
      }
      void main() {
        float ndv = clamp(abs(vNormal.z), 0.0, 1.0);
        vec3 p = normalize(vPos) * 4.2;
        vec3 warp = vec3(
          gyroid(p * 0.85 + vec3(uTime * 0.28, -uTime * 0.19, uTime * 0.14)),
          gyroid(p * 0.85 + vec3(-uTime * 0.22, uTime * 0.25, -uTime * 0.17)),
          gyroid(p * 0.85 + vec3(uTime * 0.16, uTime * 0.21, -uTime * 0.24))
        );
        vec3 wp = p + warp * 0.42;
        float oct1 = 0.5 + 0.5 * (gyroid(wp * 1.15 + uTime * 0.32) / 1.5);
        float oct2 = 0.5 + 0.5 * (gyroid(wp * 2.45 - uTime * 0.48) / 1.5);
        float gran = clamp(oct1 * 0.65 + oct2 * 0.35, 0.0, 1.0);
        vec3 rim = vec3(0.84, 0.42, 0.14);
        vec3 mid = vec3(0.99, 0.76, 0.38);
        vec3 hot = vec3(1.00, 0.98, 0.91);
        vec3 col = mix(rim, mid, smoothstep(0.0, 0.62, ndv));
        col = mix(col, hot, smoothstep(0.52, 0.96, ndv));
        col += mix(vec3(-0.07, -0.04, -0.02), vec3(0.14, 0.09, 0.03), gran);
        col += pow(1.0 - ndv, 2.3) * vec3(1.15, 0.56, 0.16);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(4.2, 36, 28), sunMat);
  coreGroup.add(sunOrb);

  // ---- Orbital rings: ALL 11 curved tubes + 11 arrowheads merged into 1 draw call,
  // and all 3 faint continuous guide rings merged into 1 LineSegments draw call.
  // All Cycle-only 3D objects live under cycleGroup so switching to Helix mode
  // cleanly hides them in one call while keeping the starfield and golden core alive.
  const cycleGroup = new THREE.Group();
  scene.add(cycleGroup);

  const tracksGroup = new THREE.Group();
  cycleGroup.add(tracksGroup);
  const trackBuilder: TrackBuilder = { pos: [], col: [], idx: [] };
  const guideVerts: number[] = [];
  const guideColors: number[] = [];

  const pushGuideLoop = (sample: (a: number) => THREE.Vector3, segs: number, colorHex: string) => {
    const c = new THREE.Color(colorHex);
    let prev = sample(0);
    for (let i = 1; i <= segs; i++) {
      const next = sample((i / segs) * TAU);
      guideVerts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
      guideColors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      prev = next;
    }
  };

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
    addMergedArc(trackBuilder, rotSample, a0, a1, 0.26, '#d6cfbe', 0.52, 1.35);
  }
  pushGuideLoop(rotSample, 96, '#9ca8c4');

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
    addMergedArc(trackBuilder, revSample, a0, a1, 0.34, '#b8c8ec', 0.56, 1.75);
  }
  pushGuideLoop(revSample, 128, '#8ba4da');

  // 3) Outer Eccentric DeepSeek Comet Orbit (sweeping blue-silver arcs enclosing everything)
  const dsSample = (a: number) => {
    const p = deepseekPoint(a, 1.4);
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  const dsArcs: Array<[number, number]> = [
    [-1.64, -0.22],
    [0.24, Math.PI / 2 + 0.12],
    [Math.PI / 2 + 0.18, TAU - 2.38],
  ];
  for (const [a0, a1] of dsArcs) {
    addMergedArc(trackBuilder, dsSample, a0, a1, 0.44, '#79a6ff', 0.62, 2.25);
  }
  pushGuideLoop(dsSample, 160, '#5f8ff0');

  {
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.Float32BufferAttribute(trackBuilder.pos, 3));
    mergedGeo.setAttribute('color', new THREE.Float32BufferAttribute(trackBuilder.col, 4));
    mergedGeo.setIndex(trackBuilder.idx);
    const mergedMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    tracksGroup.add(new THREE.Mesh(mergedGeo, mergedMat));

    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(guideVerts, 3));
    guideGeo.setAttribute('color', new THREE.Float32BufferAttribute(guideColors, 3));
    tracksGroup.add(
      new THREE.LineSegments(
        guideGeo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
      ),
    );
  }

  // (Asteroid belt uses 260 rocky asteroids + 240 stardust motes for an organic cosmic stream.)

  // ---- Station landmarks (crisp brand emblems anchored at meme stations)
  const texCache: Record<BrandIconKind, THREE.CanvasTexture> & { openaiMark: THREE.CanvasTexture } = {
    openai: makeBrandTexture('openai', 256, false),
    openaiMark: makeBrandTexture('openai', 256, true),
    claude: makeBrandTexture('claude', 256, false),
    gemini: makeBrandTexture('gemini', 256, false),
    deepseek: makeBrandTexture('deepseek', 256, false),
    qwen: makeBrandTexture('qwen', 256, false),
    grok: makeBrandTexture('grok', 256, false),
    kimi: makeBrandTexture('kimi', 256, false),
    glm: makeBrandTexture('glm', 256, false),
    mistral: makeBrandTexture('mistral', 256, false),
    meta: makeBrandTexture('meta', 256, false),
    minimax: makeBrandTexture('minimax', 256, false),
    nvidia: makeBrandTexture('nvidia', 256, false),
  };

  // ---- 3D Helical Vortex layer (hidden in Cycle mode, unfurls smoothly in Helix mode)
  const helixLayer = createHelixLayer(texCache);
  scene.add(helixLayer.group);
  const helixState: HelixState = {
    t: 1,
    selectedId: DEFAULT_INTELLIGENCE_ID,
    soloLab: null,
    lens: 'intelligence',
    costBasis: 'token',
    paramBasis: 'total',
    view: 'present',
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
    cycleGroup.add(sp);
    landmarkSprites.push({ stationIndex: idx, sprite: sp, baseScale: st.landmark.scale, kind: st.landmark.icon });
  });

  // ---- Live Orbiting Bodies + Luminous Trails
  const trailGlowTex = glowTexture('rgba(255,255,255,1)', 'rgba(210,230,255,0.65)', 64);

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
      map: trailGlowTex,
      transparent: true,
      opacity,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 2;
    cycleGroup.add(points);
    return { points, pos, geo, count };
  }

  // DeepSeek live comet (large radiant whale + sweeping multi-stream comet tail!)
  const dsLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.deepseek, transparent: true, depthWrite: false }),
  );
  dsLive.scale.setScalar(15.5);
  dsLive.renderOrder = 6;
  cycleGroup.add(dsLive);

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
  cycleGroup.add(dsComa);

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
    const col = new Float32Array(segs * 3);
    const baseCol = new THREE.Color(sp.color);
    for (let i = 0; i < segs; i++) {
      const fade = 1 - i / (segs - 1);
      const w = fade * fade;
      col[i * 3] = baseCol.r * w;
      col[i * 3 + 1] = baseCol.g * w;
      col[i * 3 + 2] = baseCol.b * w;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: sp.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    line.renderOrder = 4;
    cycleGroup.add(line);
    return { geo, arr, segs, offset: sp.offset };
  });

  // Gemini live orbiter (radiant 4-color star + golden-indigo stardust ribbon)
  const gemLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.gemini, transparent: true, depthWrite: false }),
  );
  gemLive.scale.setScalar(13.8);
  gemLive.renderOrder = 6;
  cycleGroup.add(gemLive);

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
  cycleGroup.add(gemComa);

  const gemTrail = buildTrail(64, '#f5c074', 3.6, 0.82);

  // Inner Rotation live orbiters (sleek luminous GPT & Claude energy comets circling the inner ring)
  const gptLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.openai, transparent: true, depthWrite: false }),
  );
  gptLive.scale.setScalar(10.2);
  gptLive.renderOrder = 6;
  cycleGroup.add(gptLive);
  const gptTrail = buildTrail(34, '#f2ead8', 2.2, 0.56);

  const claudeLive = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texCache.claude, transparent: true, depthWrite: false }),
  );
  claudeLive.scale.setScalar(11.4);
  claudeLive.renderOrder = 6;
  cycleGroup.add(claudeLive);
  const claudeTrail = buildTrail(34, '#f09468', 2.4, 0.62);

  // ---- Qwen Asteroid Belt (7 growing Qwen icons + 260 flowing 3D rocky asteroids + violet dust)
  const qwenSprites: THREE.Sprite[] = [];
  for (let i = 0; i < QWEN_COUNT; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texCache.qwen, transparent: true, depthWrite: false }),
    );
    sp.scale.setScalar(QWEN_MODELS[i].scale);
    sp.renderOrder = 5;
    cycleGroup.add(sp);
    qwenSprites.push(sp);
  }

  // 260 faceted 3D asteroids animated 100% on the GPU via custom InstancedBufferAttributes
  // (0 CPU loops, 0 matrix uploads, 0 heap allocations per frame).
  const rockCount = 260;
  const baseRockGeo = new THREE.DodecahedronGeometry(0.68, 0).toNonIndexed();
  baseRockGeo.computeVertexNormals();
  const rockGeo = new THREE.InstancedBufferGeometry();
  rockGeo.setAttribute('position', baseRockGeo.getAttribute('position'));
  rockGeo.setAttribute('normal', baseRockGeo.getAttribute('normal'));

  const aBelt = new Float32Array(rockCount * 4); // u0, across, yOff, speed
  const aSpin = new Float32Array(rockCount * 4); // rx, ry, rz, phase
  const aScale = new Float32Array(rockCount * 3); // sx, sy, sz
  const aCol = new Float32Array(rockCount * 3); // r, g, b
  let rSeed = 2026;
  const rrnd = () => {
    rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
    return rSeed / 4294967296;
  };
  for (let i = 0; i < rockCount; i++) {
    const baseS = 0.28 + Math.pow(rrnd(), 1.8) * 1.15;
    aBelt[i * 4] = rrnd();
    aBelt[i * 4 + 1] = (rrnd() + rrnd() - 1) * 9.5;
    aBelt[i * 4 + 2] = (rrnd() - 0.5) * 4.4;
    aBelt[i * 4 + 3] = 0.008 + rrnd() * 0.011;
    aSpin[i * 4] = (rrnd() - 0.5) * 1.4;
    aSpin[i * 4 + 1] = (rrnd() - 0.5) * 1.4;
    aSpin[i * 4 + 2] = (rrnd() - 0.5) * 1.4;
    aSpin[i * 4 + 3] = rrnd() * TAU;
    aScale[i * 3] = baseS * (0.75 + rrnd() * 0.55);
    aScale[i * 3 + 1] = baseS * (0.65 + rrnd() * 0.5);
    aScale[i * 3 + 2] = baseS * (0.75 + rrnd() * 0.55);
    const mix = rrnd();
    aCol[i * 3] = 0.44 + mix * 0.24;
    aCol[i * 3 + 1] = 0.42 + mix * 0.18;
    aCol[i * 3 + 2] = 0.56 + mix * 0.36;
  }
  rockGeo.setAttribute('aBelt', new THREE.InstancedBufferAttribute(aBelt, 4));
  rockGeo.setAttribute('aSpin', new THREE.InstancedBufferAttribute(aSpin, 4));
  rockGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 3));
  rockGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  rockGeo.instanceCount = rockCount;

  const rockMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute vec4 aBelt;
      attribute vec4 aSpin;
      attribute vec3 aScale;
      attribute vec3 aCol;
      uniform float uTime;
      varying vec3 vColor;
      mat3 rotXYZ(vec3 r) {
        vec3 c = cos(r), s = sin(r);
        return mat3(
          c.y*c.z, -c.y*s.z, s.y,
          c.x*s.z + s.x*s.y*c.z, c.x*c.z - s.x*s.y*s.z, -s.x*c.y,
          s.x*s.z - c.x*s.y*c.z, s.x*c.z + c.x*s.y*s.z, c.x*c.y
        );
      }
      void main() {
        float u = mod(aBelt.x + uTime * aBelt.w, 1.08) - 0.04;
        float t = clamp(u, -0.08, 1.08);
        float mt = 1.0 - t;
        vec2 p0 = vec2(22.0, 65.0);
        vec2 p1 = vec2(72.0, 27.0);
        vec2 p2 = vec2(114.0, -23.0);
        vec2 spine = mt * mt * p0 + 2.0 * mt * t * p1 + t * t * p2;
        vec2 tang = normalize(2.0 * mt * (p1 - p0) + 2.0 * t * (p2 - p1));
        vec2 norm2 = vec2(-tang.y, tang.x);
        float edgeFade = min(1.0, min((u + 0.04) * 9.0, (1.04 - u) * 9.0));
        float sway = sin(uTime * 0.5 + aSpin.w) * 0.7;
        vec3 center = vec3(
          spine.x + norm2.x * (aBelt.y + sway),
          1.2 + aBelt.z + cos(uTime * 0.4 + aSpin.w) * 0.45,
          spine.y + norm2.y * (aBelt.y + sway)
        );
        mat3 R = rotXYZ(vec3(uTime * aSpin.x + aSpin.w, uTime * aSpin.y, uTime * aSpin.z));
        float sizeGrad = 0.62 + clamp(u, 0.0, 1.0) * 0.78;
        vec3 localPos = R * (position * aScale * sizeGrad * edgeFade);
        vec3 n = normalize(R * normal);
        float ndl = max(0.0, dot(n, normalize(vec3(-0.35, 0.85, 0.4))));
        float rim = max(0.0, dot(n, normalize(vec3(0.7, 0.25, -0.65)))) * 0.35;
        vColor = aCol * (0.42 + ndl * 0.85 + rim);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(center + localPos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 1.0);
      }
    `,
  });
  const rocks = new THREE.Mesh(rockGeo, rockMat);
  rocks.frustumCulled = false;
  cycleGroup.add(rocks);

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
  cycleGroup.add(beltDust);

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
    grokSprite.scale.setScalar(8.6);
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
  cycleGroup.add(satellite);

  // ---------------------------------------------------------------------------
  // DOM Overlay Elements (3D-anchored, GPU-composited, zero reflow per frame!)
  // ---------------------------------------------------------------------------

  const labelLayer = document.getElementById('label-layer')!;
  const railEl = document.getElementById('phase-rail')!;
  const pinEl = document.getElementById('pin')!;

  // Red "You are here" teardrop map pin: starts docked at bottom-right so the
  // user can drag it anywhere onto the 3D orbital plane (persisted in URL hash
  // and localStorage; drag back to bottom-right or double-click to return).
  pinEl.className = 'pin is-docked';
  pinEl.removeAttribute('aria-hidden');
  pinEl.setAttribute('role', 'button');
  pinEl.tabIndex = 0;
  pinEl.setAttribute('aria-label', 'You are here map pin. Drag onto map or press Enter to reset.');
  pinEl.title = 'Drag onto the map to mark where we are (double-click to reset)';
  pinEl.innerHTML =
    '<span class="pin-hint" aria-hidden="true">drag onto map →</span><span class="pin-body"><svg class="pin-svg" viewBox="0 0 20 26" aria-hidden="true"><path d="M10 0C4.48 0 0 4.48 0 10c0 6.8 10 16 10 16s10-9.2 10-16C20 4.48 15.52 0 10 0zm0 13.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" fill="currentColor"/></svg><span class="pin-label">You are here</span></span>';

  // Subtle 3D crimson drop-target ring visible on the orbital plane while dragging the pin.
  const dropRing = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.4, 36),
    new THREE.MeshBasicMaterial({
      color: '#ff5d4f',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dropRing.rotation.x = -Math.PI / 2;
  dropRing.visible = false;
  cycleGroup.add(dropRing);

  const PIN_STORAGE_KEY = 'orbitmodels.pin.v1';
  const raycaster = new THREE.Raycaster();
  const orbitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.0);
  const rayNdc = new THREE.Vector2();
  const rayHit = new THREE.Vector3();

  const parsePinCoords = (raw: string | null): Vec3 | null => {
    if (!raw) return null;
    const m = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!m) return null;
    const x = parseFloat(m[1]);
    const z = parseFloat(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return { x: clampN(x, -190, 210), y: 2.0, z: clampN(z, -140, 140) };
  };

  const parsePinFromLocation = (): Vec3 | null => {
    const hash = window.location.hash;
    if (hash.startsWith('#pin=')) {
      const parsed = parsePinCoords(decodeURIComponent(hash.slice(5)));
      if (parsed) return parsed;
    }
    const qPin = new URLSearchParams(window.location.search).get('pin');
    if (qPin) {
      const parsed = parsePinCoords(qPin);
      if (parsed) return parsed;
    }
    return null;
  };

  const loadInitialPin = (): Vec3 | null => {
    const fromUrl = parsePinFromLocation();
    if (fromUrl) return fromUrl;
    try {
      return parsePinCoords(window.localStorage.getItem(PIN_STORAGE_KEY));
    } catch {
      return null;
    }
  };

  let pinWorldPos: Vec3 | null = loadInitialPin();
  let pinDrag: { pointerId: number; x: number; y: number; moved: number } | null = null;

  const persistPin = (pos: Vec3 | null) => {
    try {
      if (pos) {
        const val = `${pos.x.toFixed(1)},${pos.z.toFixed(1)}`;
        window.localStorage.setItem(PIN_STORAGE_KEY, val);
        window.history.replaceState(null, '', `${window.location.pathname}#pin=${val}`);
      } else {
        window.localStorage.removeItem(PIN_STORAGE_KEY);
        if (window.location.hash.startsWith('#pin=') || window.location.search.includes('pin=')) {
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
    } catch {
      /* storage/history optional */
    }
  };

  const onHashChange = () => {
    if (window.location.hash.startsWith('#helix')) return;
    pinWorldPos = parsePinFromLocation();
    syncPinClasses();
  };
  window.addEventListener('hashchange', onHashChange);

  const syncPinClasses = () => {
    const dragging = pinDrag !== null;
    const docked = !dragging && pinWorldPos === null;
    pinEl.classList.toggle('is-docked', docked);
    pinEl.classList.toggle('is-placed', !dragging && pinWorldPos !== null);
    pinEl.classList.toggle('is-dragging', dragging);
    if (docked) {
      delete pinEl.dataset._tf;
      delete pinEl.dataset._op;
      pinEl.style.transform = '';
      pinEl.style.opacity = '1';
    }
  };

  const screenToOrbitPlane = (clientX: number, clientY: number): Vec3 | null => {
    rayNdc.set(((clientX - canvasLeft) / canvasW) * 2 - 1, -((clientY - canvasTop) / canvasH) * 2 + 1);
    raycaster.setFromCamera(rayNdc, camera);
    if (!raycaster.ray.intersectPlane(orbitPlane, rayHit)) return null;
    return {
      x: clampN(rayHit.x, -190, 210),
      y: 2.0,
      z: clampN(rayHit.z, -140, 140),
    };
  };

  const isInDockZone = (clientX: number, clientY: number) =>
    clientX > width - 165 && clientY > height - 74;

  const setPinWorld = (pos: Vec3 | null) => {
    pinWorldPos = pos ? { x: clampN(pos.x, -190, 210), y: 2.0, z: clampN(pos.z, -140, 140) } : null;
    persistPin(pinWorldPos);
    syncPinClasses();
  };

  const onPinDown = (ev: PointerEvent) => {
    if (ev.pointerType !== 'touch' && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    pinDrag = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: 0 };
    try {
      pinEl.setPointerCapture(ev.pointerId);
    } catch {
      /* best-effort capture */
    }
    syncPinClasses();
  };

  const onPinMove = (ev: PointerEvent) => {
    if (!pinDrag || ev.pointerId !== pinDrag.pointerId) return;
    ev.stopPropagation();
    pinDrag.moved += Math.hypot(ev.clientX - pinDrag.x, ev.clientY - pinDrag.y);
    pinDrag.x = ev.clientX;
    pinDrag.y = ev.clientY;
  };

  const onPinUp = (ev: PointerEvent) => {
    if (!pinDrag || ev.pointerId !== pinDrag.pointerId) return;
    ev.stopPropagation();
    const { x, y, moved } = pinDrag;
    pinDrag = null;
    dropRing.visible = false;
    try {
      pinEl.releasePointerCapture(ev.pointerId);
    } catch {
      /* already released */
    }
    if (moved > 4) {
      if (isInDockZone(x, y)) {
        setPinWorld(null);
      } else {
        const hit = screenToOrbitPlane(x, y);
        if (hit) setPinWorld(hit);
      }
    }
    syncPinClasses();
  };

  const onPinDblClick = (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (pinWorldPos !== null) setPinWorld(null);
  };

  const onPinKeyDown = (ev: KeyboardEvent) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    ev.stopPropagation();
    if (pinWorldPos !== null) setPinWorld(null);
  };

  pinEl.addEventListener('pointerdown', onPinDown);
  pinEl.addEventListener('pointermove', onPinMove);
  pinEl.addEventListener('pointerup', onPinUp);
  pinEl.addEventListener('pointercancel', onPinUp);
  pinEl.addEventListener('dblclick', onPinDblClick);
  pinEl.addEventListener('keydown', onPinKeyDown);
  syncPinClasses();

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
    return { i, st, el, baseW: 0, baseH: 0 };
  });

  // Portrait-oriented 3D anchors for narrow mobile screens (home yaw = PI/2,
  // where -X is up, +X is down, -Z is right, +Z is left) so all 10 captions
  // distribute cleanly around their rings before the 2D zero-overlap solver runs.
  const NARROW_STATION_POS: Record<string, Vec3> = {
    'gpt-release': { x: HUB_X - 15, y: 0.5, z: HUB_Z - 26 },
    'gpt-limits': { x: HUB_X + 41, y: 0.5, z: HUB_Z - 14 },
    'claude-lead': { x: HUB_X + 18, y: 0.5, z: HUB_Z + 38 },
    'gpt-mocked': { x: HUB_X - 38, y: 0.5, z: HUB_Z + 22 },
    'gemini-stuns': { x: HUB_X + 14, y: 0.5, z: HUB_Z - 66 },
    'google-woke': { x: HUB_X + 68, y: 0.5, z: HUB_Z - 18 },
    'gemini-ignored': { x: HUB_X - 10, y: 0.5, z: HUB_Z + 70 },
    'google-doing': { x: HUB_X - 68, y: 0.5, z: HUB_Z + 12 },
    'deepseek-throne': { x: -146, y: 0.6, z: 2 },
    'deepseek-garbage': { x: 164, y: 0.6, z: 2 },
  };

  // Architectural / cosmic diagram labels inked directly in 3D space
  interface WorldLabel {
    id: string;
    body?: BodyId;
    el: HTMLDivElement;
    world: () => Vec3;
    isPlate?: boolean;
    isSize?: boolean;
    baseScale?: number;
    baseW: number;
    baseH: number;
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
    el.setAttribute('aria-hidden', 'true');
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
      baseW: 0,
      baseH: 0,
    });
  };

  // "Revolution" along the upper-left arc (DeepSeek shaking up the scene)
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

  // "Qwen Asteroid Belt" below-right of the belt (and cleanly lower-left on portrait mobile)
  addWorldLabel({
    id: 'qwen-belt-label',
    body: 'asteroid',
    className: 'label label-callout is-belt',
    html: '<span class="callout-main">Qwen Asteroid Belt</span>',
    world: () => (narrow ? { x: 118, y: 0.8, z: 48 } : beltPosition(time)),
  });

  // 7 Qwen model weight tags ("0.5B" .. "397B") tucked cleanly beside each Qwen icon
  const qwenTagEntries: Array<{ el: HTMLDivElement; idx: number }> = [];
  QWEN_MODELS.forEach((m, idx) => {
    const el = document.createElement('div');
    el.className = 'label label-size';
    el.setAttribute('aria-hidden', 'true');
    el.dataset.body = 'qwen';
    el.textContent = m.size;
    labelLayer.appendChild(el);
    qwenTagEntries.push({ el, idx });
    worldLabels.push({
      id: `qwen-size-${m.size}`,
      body: 'qwen',
      el,
      isSize: true,
      baseW: 0,
      baseH: 0,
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

  const invalidateCycleLabelMetrics = () => {
    for (const c of captions) {
      c.baseW = 0;
      c.baseH = 0;
    }
    for (const wl of worldLabels) {
      wl.baseW = 0;
      wl.baseH = 0;
    }
  };
  document.fonts?.ready.then(invalidateCycleLabelMetrics);

  // 3D-anchored active model labels (Helix mode: reusable button per active orbital slot, clickable)
  const labPriority = new Map<LabId, number>(LAB_ORDER.map((lab, idx) => [lab, idx]));
  let wasHelix = false;
  type HelixModelElEntry = {
    el: HTMLButtonElement;
    nameEl: HTMLSpanElement;
    metricEl: HTMLSpanElement;
    release: TimedRelease | null;
    lastKey: string;
    baseW: number;
    baseH: number;
    offX: number;
    offY: number;
    hasPos: boolean;
  };
  const helixModelEls = new Map<string, HelixModelElEntry>();
  const ensureHelixModelEl = (slotKey: string, lab: LabId): HelixModelElEntry => {
    const existing = helixModelEls.get(slotKey);
    if (existing) return existing;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'label-helix-model';
    el.dataset.lab = lab;
    el.dataset.slot = slotKey;
    const nameEl = document.createElement('span');
    nameEl.className = 'hm-name';
    const metricEl = document.createElement('span');
    metricEl.className = 'hm-metric';
    el.append(nameEl, metricEl);
    const entry: HelixModelElEntry = {
      el,
      nameEl,
      metricEl,
      release: null,
      lastKey: '',
      baseW: 0,
      baseH: 0,
      offX: 0,
      offY: 0,
      hasPos: false,
    };
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (entry.release) hooks.onHelixSelect?.(entry.release);
    });
    labelLayer.appendChild(el);
    helixModelEls.set(slotKey, entry);
    return entry;
  };
  for (const lab of LAB_ORDER) {
    ensureHelixModelEl(lab, lab);
  }

  // Whisper-clean 3D-anchored label right under the golden Frontier Core (Helix mode only)
  const helixCoreLabel = document.createElement('div');
  helixCoreLabel.className = 'label-helix-core';
  helixCoreLabel.setAttribute('aria-hidden', 'true');
  const helixCoreTitle = document.createElement('span');
  helixCoreTitle.className = 'hc-title';
  helixCoreTitle.textContent = 'FRONTIER';
  const helixCoreScore = document.createElement('span');
  helixCoreScore.className = 'hc-score';
  helixCoreLabel.append(helixCoreTitle, helixCoreScore);
  labelLayer.appendChild(helixCoreLabel);
  let lastCoreScoreText = '';
  let coreBaseW = 68;
  let coreBaseH = 26;
  let coreAboveBlend = 0;
  let helixCoreHovered = false;

  // 3D-anchored year labels along the ascending spine (Full Helix view only)
  const helixYearEls = helixLayer.yearAnchors().map((anchor) => {
    const el = document.createElement('div');
    el.className = 'label-helix-year';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = anchor.label;
    labelLayer.appendChild(el);
    return { anchor, el };
  });

  // 6 pinned epoch callout labels along the Full Helix trajectory
  const helixEpochEls = helixLayer.epochAnchors().map((anchor) => {
    const el = document.createElement('div');
    el.className = 'label-helix-epoch';
    el.setAttribute('aria-hidden', 'true');
    el.dataset.epoch = anchor.id;
    el.textContent = anchor.label;
    labelLayer.appendChild(el);
    return { anchor, el, baseW: 0, baseH: 0 };
  });

  // ---------------------------------------------------------------------------
  // Stage & Resize
  // ---------------------------------------------------------------------------

  let width = 1;
  let height = 1;
  let canvasLeft = 0;
  let canvasTop = 0;
  let canvasW = 1;
  let canvasH = 1;
  let narrow = false;
  let stage = { x: 0, y: 0, halfW: 1, halfH: 1 };
  let captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };
  let stageTopBound = 54;
  let stageBottomBound = 740;

  const mastheadEl = document.querySelector<HTMLElement>('.masthead');
  const footnoteEl = document.querySelector<HTMLElement>('.footnote');
  let dockEl: HTMLElement | null = null;
  let toolbarEl: HTMLElement | null = null;
  let cachedDockCollapsed = false;
  let cachedDockTop = 0;
  let cachedToolbarBottom = 0;
  let uiResizeObserver: ResizeObserver | null = null;
  let dockClassObserver: MutationObserver | null = null;

  const measureHelixChrome = () => {
    cachedDockCollapsed = dockEl?.classList.contains('is-collapsed') ?? false;
    cachedDockTop = !cachedDockCollapsed && dockEl ? dockEl.getBoundingClientRect().top : 0;
    cachedToolbarBottom = toolbarEl ? toolbarEl.getBoundingClientRect().bottom : 0;
  };

  const ensureHelixChromeObserved = () => {
    let foundNew = false;
    if (!dockEl) {
      dockEl = document.getElementById('helix-dock');
      if (dockEl) {
        foundNew = true;
        if (typeof ResizeObserver !== 'undefined') {
          uiResizeObserver ??= new ResizeObserver(measureHelixChrome);
          uiResizeObserver.observe(dockEl);
        }
        if (typeof MutationObserver !== 'undefined') {
          dockClassObserver = new MutationObserver(measureHelixChrome);
          dockClassObserver.observe(dockEl, { attributes: true, attributeFilter: ['class'] });
        }
      }
    }
    if (!toolbarEl) {
      toolbarEl = document.querySelector<HTMLElement>('.helix-toolbar');
      if (toolbarEl) {
        foundNew = true;
        if (typeof ResizeObserver !== 'undefined') {
          uiResizeObserver ??= new ResizeObserver(measureHelixChrome);
          uiResizeObserver.observe(toolbarEl);
        }
      }
    }
    if (foundNew) measureHelixChrome();
  };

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
      top = (mast?.bottom ?? 48) + 6;
      const pinDocked = pinEl.classList.contains('is-docked') ? pinEl.getBoundingClientRect() : null;
      const footTop = foot && foot.height > 0 ? foot.top : h - 34;
      const pinTop = pinDocked && pinDocked.height > 0 ? pinDocked.top : h - 34;
      bottom = Math.min(footTop, pinTop) - 8;
      captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };
    }
    stageTopBound = top;
    stageBottomBound = bottom;
    stage = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      halfW: Math.max(80, (right - left) / 2),
      halfH: Math.max(80, (bottom - top) / 2),
    };
    ensureHelixChromeObserved();
    measureHelixChrome();
    invalidateCycleLabelMetrics();
  }

  let lastViewW = -1;
  let lastViewH = -1;
  let lastLensX = NaN;
  let lastLensY = NaN;

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    starFar.mat.uniforms.uDpr.value = dpr;
    starMid.mat.uniforms.uDpr.value = dpr;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    lastViewW = -1;
    const cr = canvas.getBoundingClientRect();
    canvasLeft = cr.left;
    canvasTop = cr.top;
    canvasW = cr.width || width;
    canvasH = cr.height || height;
    measureUi();
  };
  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);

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
    const focal = focalPx();
    let best: BodyId | null = null;
    let bestScore = Infinity;
    for (const [id, p] of bodyPositions) {
      tmpW.set(p.x, p.y, p.z).project(camera);
      if (tmpW.z > 1 || tmpW.z < -1) continue;
      const sx = (tmpW.x * 0.5 + 0.5) * canvasW + canvasLeft;
      const sy = (-tmpW.y * 0.5 + 0.5) * canvasH + canvasTop;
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
  let time = 12.2; // clean starting state with all live orbiters in open arcs clear of landmarks & captions
  let hoveredId: BodyId | null = null;
  let hoveredHelixId: string | null = null;
  let pinStation: number | null = null;
  let captionActive = -1;
  let helixMix = motion.mode === 'helix' ? 1 : 0;
  let trailsBuilt = false;
  let contextLost = false;
  const lastCoreHit = { sx: 0, sy: 0, r: 0, onScreen: false };

  const applyActiveStation = (idx: number) => {
    if (idx === captionActive) return;
    captionActive = idx;
    for (const c of captions) {
      const on = c.i === idx;
      c.el.classList.toggle('is-active', on);
      if (on) c.el.setAttribute('aria-current', 'true');
      else c.el.removeAttribute('aria-current');
    }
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
    const simDt = motion.paused ? 0 : dt * (motion.reduced ? 0.3 : 1);
    time += simDt;

    hooks.onBeforeFrame?.(now, time);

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

    if (
      width !== lastViewW ||
      height !== lastViewH ||
      Math.abs(pose.lensX - lastLensX) > 1e-4 ||
      Math.abs(pose.lensY - lastLensY) > 1e-4
    ) {
      lastViewW = width;
      lastViewH = height;
      lastLensX = pose.lensX;
      lastLensY = pose.lensY;
      camera.setViewOffset(width, height, pose.lensX, pose.lensY, width, height);
    }
    camera.position.set(pose.x, pose.y, pose.z);
    camera.lookAt(pose.lx, pose.ly, pose.lz);
    camera.updateMatrixWorld();

    // ---- Twinkling stars & GPU asteroid belt clock
    starFar.mat.uniforms.uTime.value = time;
    starMid.mat.uniforms.uTime.value = time;
    rockMat.uniforms.uTime.value = time;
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

    // ---- Solar core subtle breathing, growth with Frontier Index, and starfield flight
    const isHelix = motion.mode === 'helix';
    const targetMix = isHelix ? 1 : 0;
    if (motion.reduced) {
      helixMix = targetMix;
    } else if (helixMix !== targetMix) {
      const mixStep = dt / 0.35;
      helixMix =
        targetMix > helixMix ? Math.min(1, helixMix + mixStep) : Math.max(0, helixMix - mixStep);
    }
    const mixEase = helixMix * helixMix * (3 - 2 * helixMix);
    cycleGroup.visible = helixMix < 0.45;
    cycleGroup.scale.setScalar(1 - 0.08 * mixEase);
    helixLayer.group.scale.setScalar(0.88 + 0.12 * mixEase);

    const coreTarget = isHelix ? helixLayer.corePosition(helixState) : { x: HUB_X, y: 1.2, z: HUB_Z };
    const coreLerp = motion.reduced ? 1 : 1 - Math.exp(-dt * 11);
    coreGroup.position.x += (coreTarget.x - coreGroup.position.x) * coreLerp;
    coreGroup.position.y += (coreTarget.y - coreGroup.position.y) * coreLerp;
    coreGroup.position.z += (coreTarget.z - coreGroup.position.z) * coreLerp;

    const starTargetMidY = isHelix ? -(helixState.t - 0.5) * 140 : 0;
    const starTargetFarY = isHelix ? -(helixState.t - 0.5) * 55 : 0;
    const starLerp = motion.reduced ? 1 : 1 - Math.exp(-dt * 6);
    starMid.points.position.y += (starTargetMidY - starMid.points.position.y) * starLerp;
    starFar.points.position.y += (starTargetFarY - starFar.points.position.y) * starLerp;

    const frontierFrac = isHelix ? clampN((frontierIndexAt(helixState.t) - 1) / 63.8, 0, 1) : 0.45;
    const targetSunScale = isHelix ? 0.52 + frontierFrac * 0.86 : 1.0;
    sunOrb.scale.setScalar(sunOrb.scale.x + (targetSunScale - sunOrb.scale.x) * coreLerp);

    const corePulse = 0.5 + 0.5 * Math.sin(time * 1.1);
    sunMat.uniforms.uTime.value = time;
    sunOrb.rotation.y = time * 0.14;
    coreGlow.material.opacity = (isHelix ? 0.62 + frontierFrac * 0.34 : 0.78) + corePulse * 0.08;
    coreGlow.scale.setScalar((isHelix ? 15 + frontierFrac * 28 : 27) + corePulse * 3.0);
    coreInnerCorona.material.opacity = (isHelix ? 0.7 + frontierFrac * 0.26 : 0.88) + corePulse * 0.08;
    coreInnerCorona.scale.setScalar((isHelix ? 7.5 + frontierFrac * 12 : 13) + corePulse * 1.1);
    coreCoronaRing.visible = !isHelix;
    coreCoronaRing.rotation.z = time * 0.12;
    coreCoronaRing.scale.setScalar(1 + corePulse * 0.045);

    helixLayer.update(helixState, time, dt, simDt, isHelix || helixMix > 0.01, camera);

    const setLayerStyle = (el: HTMLElement, xform: string, op: string) => {
      if (el.dataset._tf !== xform) {
        el.dataset._tf = xform;
        el.style.transform = xform;
      }
      if (el.dataset._op !== op) {
        el.dataset._op = op;
        el.style.opacity = op;
      }
    };

    const enteredHelix = isHelix && !wasHelix;
    if (!isHelix && wasHelix) {
      for (const entry of helixModelEls.values()) {
        entry.hasPos = false;
      }
      for (const ep of helixEpochEls) {
        setLayerStyle(ep.el, ep.el.dataset._tf ?? 'translate3d(-999px,-999px,0)', '0');
      }
    }
    wasHelix = isHelix;

    if (isHelix) {
      if (!dockEl || !toolbarEl) ensureHelixChromeObserved();
      const curDockCollapsed = dockEl?.classList.contains('is-collapsed') ?? false;
      if (enteredHelix || curDockCollapsed !== cachedDockCollapsed) {
        measureHelixChrome();
      }
      const activeModels = helixLayer.activeModels(helixState);
      const seenLabs = new Set<string>();
      const dockCollapsed = cachedDockCollapsed;
      const dockTop = cachedDockTop;
      const toolbarBottom = cachedToolbarBottom;
      const topCutoffY = narrow
        ? Math.max(60, toolbarBottom > 40 ? toolbarBottom + 10 : 124)
        : 52;
      const dockCutoffY = dockCollapsed
        ? height - 54
        : dockTop > 200
          ? dockTop - 10
          : height - (narrow ? 148 : 182);

      // Update Frontier Core 3D-anchored label right under the golden solar orb
      const isFullHelix = helixState.view === 'full';
      const isCostCore = !isFullHelix && helixState.lens === 'cost';
      const isOpenCore = !isFullHelix && helixState.lens === 'open';
      let coreTitleText: string;
      let coreScoreText: string;
      if (isOpenCore) {
        let bestP = Infinity;
        for (const m of activeModels) {
          const p = paramsPerIndex(m.release, helixState.paramBasis);
          if (p !== null && p < bestP) bestP = p;
        }
        if (Number.isFinite(bestP)) {
          coreTitleText = helixState.paramBasis === 'active' ? 'SPARSE KING' : 'COMPACT KING';
          coreScoreText = formatParamsPerPt(bestP);
        } else {
          coreTitleText = 'OPEN WEIGHTS';
          coreScoreText = '2023+';
        }
      } else if (isCostCore && helixState.costBasis === 'task') {
        let bestTaskCost = Infinity;
        let bestTaskRatio = Infinity;
        for (const m of activeModels) {
          const ratio = taskCostPerIndex(m.release);
          const taskUsd = m.release.costPerTaskUsd;
          if (ratio !== null && taskUsd !== null && taskUsd !== undefined && ratio < bestTaskRatio) {
            bestTaskRatio = ratio;
            bestTaskCost = taskUsd;
          }
        }
        if (Number.isFinite(bestTaskCost)) {
          coreTitleText = 'BEST VALUE';
          coreScoreText = `${formatTaskCost(bestTaskCost)} / task`;
        } else {
          coreTitleText = 'AA v5.1';
          coreScoreText = 'LATE 2026';
        }
      } else if (isCostCore) {
        let bestCpt = Infinity;
        for (const m of activeModels) {
          const c = costPerIndex(m.release);
          if (c !== null && c < bestCpt) bestCpt = c;
        }
        if (Number.isFinite(bestCpt)) {
          coreTitleText = 'BEST VALUE';
          coreScoreText = `${formatCostPerPt(bestCpt)} / pt`;
        } else {
          coreTitleText = 'PRE-API';
          coreScoreText = 'N/A';
        }
      } else {
        let peakIdx = frontierIndexAt(helixState.t);
        if (activeModels.length) {
          peakIdx = Math.max(peakIdx, ...activeModels.map((m) => m.release.index));
        }
        coreTitleText = 'FRONTIER';
        coreScoreText = `IDX ${peakIdx.toFixed(1)}`;
      }
      const coreTextKey = `${coreTitleText}|${coreScoreText}|${narrow ? 'n' : 'w'}`;
      if (coreTextKey !== lastCoreScoreText) {
        lastCoreScoreText = coreTextKey;
        helixCoreTitle.textContent = coreTitleText;
        helixCoreScore.textContent = coreScoreText;
        coreBaseW = helixCoreLabel.offsetWidth || (narrow ? 56 : 68);
        coreBaseH = helixCoreLabel.offsetHeight || (narrow ? 22 : 26);
      }
      const coreProj = project3D(coreTarget, pose.homeDist);
      const coreScale = narrow
        ? clampN(coreProj.scale * 0.94, 0.72, 1.05)
        : clampN(coreProj.scale, 0.75, 1.3);
      const coreW = coreBaseW * coreScale;
      const coreH = coreBaseH * coreScale;
      const coreYOff = (narrow ? 12 + frontierFrac * 4 : 21 + frontierFrac * 9) * coreScale;
      const coreBelowY = coreProj.sy + coreYOff;
      const coreAboveY = coreProj.sy - (narrow ? 18 + frontierFrac * 5 : 24 + frontierFrac * 8) * coreScale - coreH;

      // In Present view, smoothly glide FRONTIER/BEST VALUE above the golden Sun if the inner orbiter swings underneath it
      let innerUnderCore = false;
      if (!isFullHelix && coreProj.onScreen) {
        const padX = coreW * 0.5 + (narrow ? 26 : 32) * coreScale;
        const padYTop = coreProj.sy - 6 * coreScale;
        const padYBot = coreBelowY + coreH + (narrow ? 22 : 26) * coreScale;
        for (const m of activeModels) {
          if (m.radius > 44) continue;
          const mp = project3D(m.pos, pose.homeDist);
          if (mp.onScreen && Math.abs(mp.sx - coreProj.sx) < padX && mp.sy > padYTop && mp.sy < padYBot) {
            innerUnderCore = true;
            break;
          }
        }
      }
      const targetCoreBlend = innerUnderCore && coreAboveY >= topCutoffY ? 1 : 0;
      coreAboveBlend = motion.reduced
        ? targetCoreBlend
        : coreAboveBlend + (targetCoreBlend - coreAboveBlend) * (1 - Math.exp(-dt * 10));
      const coreY = coreBelowY + (coreAboveY - coreBelowY) * coreAboveBlend;
      const coreClear =
        coreProj.onScreen && coreY >= topCutoffY && coreY + coreH <= dockCutoffY;
      setLayerStyle(
        helixCoreLabel,
        `translate3d(${coreProj.sx.toFixed(1)}px, ${coreY.toFixed(1)}px, 0) translate(-50%, 0) scale(${coreScale.toFixed(3)})`,
        coreClear ? '0.92' : '0',
      );

      // Year anchor labels in Full Helix view only (smoothly clamped so 2012 never clips below dock)
      const visibleYearBoxes: Array<{ cx: number; cy: number; halfW: number; halfH: number }> = [];
      for (const yr of helixYearEls) {
        if (!isFullHelix) {
          setLayerStyle(yr.el, yr.el.dataset._tf ?? 'translate3d(-999px,-999px,0)', '0');
          continue;
        }
        const yp = project3D(yr.anchor.pos, pose.homeDist);
        const yScale = clampN(yp.scale, 0.72, 1.2);
        const clampedSy = clampN(yp.sy, topCutoffY + 8, dockCutoffY - 10);
        const yClear =
          yp.onScreen &&
          yp.sy > topCutoffY - 24 &&
          yp.sy < dockCutoffY + 40 &&
          yp.sx > 20 &&
          yp.sx < width - 20;
        const unlocked = yr.anchor.t <= helixState.t + 0.02;
        setLayerStyle(
          yr.el,
          `translate3d(${yp.sx.toFixed(1)}px, ${clampedSy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${yScale.toFixed(3)})`,
          yClear ? (unlocked ? '0.78' : '0.26') : '0',
        );
        if (yClear) {
          visibleYearBoxes.push({ cx: yp.sx, cy: clampedSy, halfW: 20 * yScale, halfH: 9 * yScale });
        }
      }

      // Build candidate label boxes and run iterative 2D AABB collision resolution
      const coreBox = coreClear
        ? {
            l: coreProj.sx - coreW / 2,
            r: coreProj.sx + coreW / 2,
            t: coreY,
            b: coreY + coreH,
            cx: coreProj.sx,
            cy: coreY + coreH / 2,
          }
        : null;
      const sunHalf = (18 + frontierFrac * 7) * coreScale;
      const sunBox = coreProj.onScreen
        ? {
            cx: coreProj.sx,
            cy: coreProj.sy,
            halfW: sunHalf,
            halfH: sunHalf,
          }
        : null;

      // 6 pinned epoch callout labels in Full Helix view with pairwise overlap nudging
      if (!isFullHelix) {
        for (const ep of helixEpochEls) {
          setLayerStyle(ep.el, ep.el.dataset._tf ?? 'translate3d(-999px,-999px,0)', '0');
        }
      } else {
        const epPadX = narrow ? 10 : 18;
        const epMinX = epPadX;
        const epMaxX = width - epPadX;
        const epMinY = topCutoffY + 8;
        const epMaxY = dockCutoffY - 8;
        const epItems: Array<{
          ep: (typeof helixEpochEls)[number];
          cx: number;
          cy: number;
          w: number;
          h: number;
          s: number;
          show: boolean;
        }> = [];
        for (const ep of helixEpochEls) {
          const unlocked = ep.anchor.t <= helixState.t + 0.02;
          const proj = project3D(ep.anchor.pos, pose.homeDist);
          if (ep.baseW === 0 || ep.baseH === 0) {
            ep.baseW = ep.el.offsetWidth || Math.max(58, ep.anchor.label.length * 6.5 + 8);
            ep.baseH = ep.el.offsetHeight || 16;
          }
          const s = narrow
            ? clampN(proj.scale * 0.9, 0.72, 1.05)
            : clampN(proj.scale, 0.76, 1.18);
          const w = ep.baseW * s;
          const h = ep.baseH * s;
          const show =
            unlocked &&
            proj.onScreen &&
            proj.sx > -20 &&
            proj.sx < width + 20 &&
            proj.sy > topCutoffY - 24 &&
            proj.sy < dockCutoffY + 24;
          epItems.push({
            ep,
            cx: clampN(proj.sx, epMinX + w / 2, epMaxX - w / 2),
            cy: clampN(proj.sy, epMinY + h / 2, epMaxY - h / 2),
            w,
            h,
            s,
            show,
          });
        }
        const visEp = epItems.filter((it) => it.show);
        const clampEp = (it: (typeof visEp)[number]) => {
          it.cx = clampN(it.cx, epMinX + it.w / 2, epMaxX - it.w / 2);
          it.cy = clampN(it.cy, epMinY + it.h / 2, epMaxY - it.h / 2);
        };
        const fixedEpObs: Array<{ cx: number; cy: number; halfW: number; halfH: number }> = [
          ...visibleYearBoxes,
        ];
        if (sunBox) fixedEpObs.push(sunBox);
        if (coreBox) {
          fixedEpObs.push({
            cx: coreBox.cx,
            cy: coreBox.cy,
            halfW: (coreBox.r - coreBox.l) / 2,
            halfH: (coreBox.b - coreBox.t) / 2,
          });
        }
        for (let iter = 0; iter < 10; iter++) {
          let moved = false;
          for (const obs of fixedEpObs) {
            for (const it of visEp) {
              const dx = it.cx - obs.cx;
              const dy = it.cy - obs.cy;
              const minDx = it.w / 2 + obs.halfW + 6;
              const minDy = it.h / 2 + obs.halfH + 4;
              const ox = minDx - Math.abs(dx);
              const oy = minDy - Math.abs(dy);
              if (ox <= 0 || oy <= 0) continue;
              moved = true;
              if (oy <= ox * 1.3) {
                it.cy += (dy >= 0 ? 1 : -1) * (oy + 0.5);
              } else {
                it.cx += (dx >= 0 ? 1 : -1) * (ox + 0.5);
              }
              clampEp(it);
            }
          }
          for (let i = 0; i < visEp.length; i++) {
            const a = visEp[i];
            for (let j = i + 1; j < visEp.length; j++) {
              const b = visEp[j];
              const dx = b.cx - a.cx;
              const dy = b.cy - a.cy;
              const minDx = (a.w + b.w) / 2 + 8;
              const minDy = (a.h + b.h) / 2 + 5;
              const ox = minDx - Math.abs(dx);
              const oy = minDy - Math.abs(dy);
              if (ox <= 0 || oy <= 0) continue;
              moved = true;
              if (oy <= ox * 1.4) {
                const dir = dy >= 0 ? 1 : -1;
                a.cy -= dir * (oy * 0.5 + 0.5);
                b.cy += dir * (oy * 0.5 + 0.5);
              } else {
                const dir = dx >= 0 ? 1 : -1;
                a.cx -= dir * (ox * 0.5 + 0.5);
                b.cx += dir * (ox * 0.5 + 0.5);
              }
              clampEp(a);
              clampEp(b);
            }
          }
          if (!moved) break;
        }
        for (const it of epItems) {
          setLayerStyle(
            it.ep.el,
            `translate3d(${it.cx.toFixed(1)}px, ${it.cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${it.s.toFixed(3)})`,
            it.show ? '0.9' : '0',
          );
        }
      }

      // Stable priority: selected model first, then fixed lab order (never flips on depth crossings)
      const projectedModels = activeModels.map((m) => ({
        m,
        proj: project3D(m.pos, pose.homeDist),
      }));
      projectedModels.sort((a, b) => {
        if (a.m.isSelected !== b.m.isSelected) return a.m.isSelected ? -1 : 1;
        return (labPriority.get(a.m.lab) ?? 0) - (labPriority.get(b.m.lab) ?? 0);
      });

      const padEdgeX = narrow ? 8 : 16;
      const minBoundX = padEdgeX;
      const maxBoundX = width - padEdgeX;
      const gapX = narrow ? 5 : 6;
      const gapY = narrow ? 4 : 4;
      const returnPull = motion.reduced ? 1 : 1 - Math.exp(-dt * 5.5);

      interface ResolvedLabel {
        m: ActiveHelixModel;
        entry: {
          el: HTMLButtonElement;
          nameEl: HTMLSpanElement;
          metricEl: HTMLSpanElement;
          release: TimedRelease | null;
          lastKey: string;
          baseW: number;
          baseH: number;
          offX: number;
          offY: number;
          hasPos: boolean;
        };
        s: number;
        w: number;
        h: number;
        cx: number;
        cy: number;
        prevCx: number;
        prevCy: number;
        anchorX: number;
        anchorY: number;
        belowFits: boolean;
        onScreen: boolean;
      }

      const resolved: ResolvedLabel[] = [];

      for (const { m, proj } of projectedModels) {
        const entry = ensureHelixModelEl(m.slotKey, m.lab);
        seenLabs.add(m.slotKey);
        entry.release = m.release;
        const displayName =
          narrow && m.release.shortLabel
            ? m.release.shortLabel
            : m.release.shortLabel && m.release.model.length > 15
              ? m.release.shortLabel
              : m.release.model;
        const textKey = `${m.release.id}|${displayName}|${m.metricText}|${narrow ? 'n' : 'w'}`;
        if (entry.lastKey !== textKey) {
          entry.lastKey = textKey;
          entry.nameEl.textContent = displayName;
          entry.metricEl.textContent = m.metricText;
          entry.baseW = 0;
          entry.baseH = 0;
        }
        entry.el.classList.toggle('is-selected', m.isSelected);
        entry.el.classList.toggle('is-dim', m.dimmed);
        if (entry.baseW === 0 || entry.baseH === 0) {
          entry.baseW =
            entry.el.offsetWidth ||
            Math.max(narrow ? 54 : 66, displayName.length * (narrow ? 6.0 : 7.2) + 12);
          entry.baseH = entry.el.offsetHeight || (narrow ? 26 : 33);
        }

        const s = narrow
          ? clampN(proj.scale * 0.94, 0.72, 1.04)
          : clampN(proj.scale, 0.72, 1.32);
        const w = entry.baseW * s;
        const h = entry.baseH * s;
        const yOff = (m.isSelected ? (narrow ? 21 : 27) : narrow ? 16 : 21) * s;

        const clampCx = (x: number) => clampN(x, minBoundX + w / 2, maxBoundX - w / 2);
        const clampCy = (y: number) => clampN(y, topCutoffY + h / 2, dockCutoffY - h / 2);
        const homeCx = clampCx(proj.sx);
        const belowFits = proj.sy + yOff + h <= dockCutoffY - 4;
        const rawHomeCy = belowFits
          ? proj.sy + yOff + h / 2
          : proj.sy - (narrow ? 22 : 26) * s - h / 2;
        const homeCy = clampCy(rawHomeCy);

        const onScreen = proj.onScreen && proj.sx > -40 && proj.sx < width + 40;
        let startCx = homeCx;
        let startCy = homeCy;
        let prevCx = homeCx;
        let prevCy = homeCy;
        if (onScreen && entry.hasPos && !motion.reduced) {
          // Warm-start from last frame's smoothed anchor-relative offset and gently pull toward home
          prevCx = clampCx(proj.sx + entry.offX);
          prevCy = clampCy(proj.sy + entry.offY);
          startCx = clampCx(prevCx + (homeCx - prevCx) * returnPull);
          startCy = clampCy(prevCy + (homeCy - prevCy) * returnPull);
        }

        resolved.push({
          m,
          entry,
          s,
          w,
          h,
          cx: startCx,
          cy: startCy,
          prevCx,
          prevCy,
          anchorX: proj.sx,
          anchorY: proj.sy,
          belowFits,
          onScreen,
        });
      }

      // Continuous boundary-projection AABB solver: slides smoothly around corners without axis-flip jumps
      const visibleItems = resolved.filter((r) => r.onScreen);
      const halfSpanY = Math.max(10, dockCutoffY - topCutoffY);
      const clampItem = (it: ResolvedLabel) => {
        it.cx = clampN(it.cx, minBoundX + it.w / 2, maxBoundX - it.w / 2);
        it.cy = clampN(it.cy, topCutoffY + it.h / 2, topCutoffY + halfSpanY - it.h / 2);
      };

      const pushVector = (
        dx: number,
        dy: number,
        minDx: number,
        minDy: number,
        fallbackDirY: number,
      ): [number, number] | null => {
        const ox = minDx - Math.abs(dx);
        const oy = minDy - Math.abs(dy);
        if (ox <= 0 || oy <= 0) return null;
        const u = dx / minDx;
        let v = dy / minDy;
        const maxUV = Math.max(Math.abs(u), Math.abs(v));
        if (maxUV < 0.14) {
          return [0, fallbackDirY * (oy + 0.5)];
        }
        if (Math.abs(v) < 0.08 && Math.abs(u) > 0.72) {
          v = fallbackDirY * 0.08;
        }
        const m = Math.max(Math.abs(u), Math.abs(v));
        const scale = 1 / m - 1 + 0.015;
        return [u * minDx * scale, v * minDy * scale];
      };

      const maxIter = narrow ? 18 : 12;
      for (let iter = 0; iter < maxIter; iter++) {
        let moved = false;

        // 1) Keep every label clear of the fixed Frontier Core label and golden Sun orb
        if (coreBox) {
          const coreHalfW = (coreBox.r - coreBox.l) / 2;
          const coreHalfH = (coreBox.b - coreBox.t) / 2;
          for (const it of visibleItems) {
            const minDx = it.w / 2 + coreHalfW + gapX;
            const minDy = it.h / 2 + coreHalfH + gapY;
            const dirY = it.anchorY >= coreBox.cy ? 1 : -1;
            const push = pushVector(it.cx - coreBox.cx, it.cy - coreBox.cy, minDx, minDy, dirY);
            if (push) {
              moved = true;
              it.cx += push[0];
              it.cy += push[1];
              clampItem(it);
            }
          }
        }
        if (sunBox) {
          for (const it of visibleItems) {
            const minDx = it.w / 2 + sunBox.halfW + gapX;
            const minDy = it.h / 2 + sunBox.halfH + gapY;
            const dirY = it.anchorY >= sunBox.cy ? 1 : -1;
            const push = pushVector(it.cx - sunBox.cx, it.cy - sunBox.cy, minDx, minDy, dirY);
            if (push) {
              moved = true;
              it.cx += push[0];
              it.cy += push[1];
              clampItem(it);
            }
          }
        }

        // 1b) Keep every label clear of ALL other active model sprites (and its own emblem)
        for (let i = 0; i < visibleItems.length; i++) {
          const it = visibleItems[i];
          for (let j = 0; j < visibleItems.length; j++) {
            const obs = visibleItems[j];
            const isOwn = i === j;
            const spriteHalf = isOwn
              ? (narrow ? 9 : 12) * obs.s
              : (narrow ? 11 : 14) * obs.s;
            const padX = isOwn ? 2 : gapX;
            const padY = isOwn ? 2 : gapY;
            const minDx = it.w / 2 + spriteHalf + padX;
            const minDy = it.h / 2 + spriteHalf + padY;
            const dirY = it.prevCy >= obs.anchorY ? 1 : -1;
            const push = pushVector(it.cx - obs.anchorX, it.cy - obs.anchorY, minDx, minDy, dirY);
            if (push) {
              moved = true;
              const damp = isOwn ? 0.65 : 0.45;
              it.cx += push[0] * damp;
              it.cy += push[1] * damp;
              clampItem(it);
            }
          }
        }

        // 2) Separate every overlapping pair of model labels smoothly
        for (let i = 0; i < visibleItems.length; i++) {
          const a = visibleItems[i];
          for (let j = i + 1; j < visibleItems.length; j++) {
            const b = visibleItems[j];
            const minDx = (a.w + b.w) / 2 + gapX;
            const minDy = (a.h + b.h) / 2 + gapY;
            const dirY = b.anchorY === a.anchorY ? 1 : b.anchorY > a.anchorY ? 1 : -1;
            const push = pushVector(b.cx - a.cx, b.cy - a.cy, minDx, minDy, dirY);
            if (push) {
              moved = true;
              const weightA = a.m.isSelected && !b.m.isSelected ? 0.25 : 0.5;
              const weightB = 1 - weightA;
              a.cx -= push[0] * weightA;
              a.cy -= push[1] * weightA;
              b.cx += push[0] * weightB;
              b.cy += push[1] * weightB;
              clampItem(a);
              clampItem(b);
            }
          }
        }

        if (!moved) break;
      }

      // Smoothly rate-limit per-frame label offset displacement so orbiting planets never cause 1-frame teleport jumps
      if (!motion.reduced) {
        const maxStep = narrow ? 10 : 16;
        for (const it of visibleItems) {
          if (!it.entry.hasPos) continue;
          const dx = it.cx - it.prevCx;
          const dy = it.cy - it.prevCy;
          const dist = Math.hypot(dx, dy);
          if (dist > maxStep) {
            const k = maxStep / dist;
            it.cx = it.prevCx + dx * k;
            it.cy = it.prevCy + dy * k;
            clampItem(it);
          }
        }
        // Final lightweight own-sprite, coreBox & label-vs-label separation pass so overlapFrames stays 0 and no label sits on its own emblem
        for (let pass = 0; pass < 4; pass++) {
          let guardMoved = false;
          for (const it of visibleItems) {
            const ownHalf = (narrow ? 11 : 15) * it.s;
            const minDx = it.w / 2 + ownHalf + 2;
            const minDy = it.h / 2 + ownHalf + 3;
            const dirY = it.belowFits ? 1 : -1;
            const push = pushVector(it.cx - it.anchorX, it.cy - it.anchorY, minDx, minDy, dirY);
            if (push) {
              guardMoved = true;
              it.cx += push[0];
              it.cy += push[1];
              clampItem(it);
            }
          }
          if (coreBox) {
            const coreHalfW = (coreBox.r - coreBox.l) / 2;
            const coreHalfH = (coreBox.b - coreBox.t) / 2;
            for (const it of visibleItems) {
              const minDx = it.w / 2 + coreHalfW + gapX;
              const minDy = it.h / 2 + coreHalfH + gapY;
              const dirY = it.prevCy >= coreBox.cy ? 1 : -1;
              const push = pushVector(it.cx - coreBox.cx, it.cy - coreBox.cy, minDx, minDy, dirY);
              if (push) {
                guardMoved = true;
                it.cx += push[0];
                it.cy += push[1];
                clampItem(it);
              }
            }
          }
          for (let i = 0; i < visibleItems.length; i++) {
            const a = visibleItems[i];
            for (let j = i + 1; j < visibleItems.length; j++) {
              const b = visibleItems[j];
              const minDx = (a.w + b.w) / 2 + gapX;
              const minDy = (a.h + b.h) / 2 + gapY;
              const dirY = b.anchorY === a.anchorY ? 1 : b.anchorY > a.anchorY ? 1 : -1;
              const push = pushVector(b.cx - a.cx, b.cy - a.cy, minDx, minDy, dirY);
              if (push) {
                guardMoved = true;
                const weightA = a.m.isSelected && !b.m.isSelected ? 0.25 : 0.5;
                const weightB = 1 - weightA;
                a.cx -= push[0] * weightA;
                a.cy -= push[1] * weightA;
                b.cx += push[0] * weightB;
                b.cy += push[1] * weightB;
                clampItem(a);
                clampItem(b);
              }
            }
          }
          if (!guardMoved) break;
        }
      }

      for (const it of resolved) {
        if (it.onScreen) {
          it.entry.offX = it.cx - it.anchorX;
          it.entry.offY = it.cy - it.anchorY;
          it.entry.hasPos = true;
        } else {
          it.entry.hasPos = false;
        }
        const finalTop = it.cy - it.h / 2;
        const clear =
          it.onScreen &&
          finalTop >= topCutoffY - 1 &&
          finalTop + it.h <= dockCutoffY + 1 &&
          it.cx - it.w / 2 >= minBoundX - 1 &&
          it.cx + it.w / 2 <= maxBoundX + 1;
        const op = !clear ? '0' : it.m.dimmed ? '0.26' : it.m.isSelected ? '1' : '0.92';
        setLayerStyle(
          it.entry.el,
          `translate3d(${it.cx.toFixed(1)}px, ${finalTop.toFixed(1)}px, 0) translate(-50%, 0) scale(${it.s.toFixed(3)})`,
          op,
        );
        it.entry.el.style.pointerEvents = clear ? 'auto' : 'none';
      }

      for (const [lab, entry] of helixModelEls) {
        if (!seenLabs.has(lab)) {
          entry.release = null;
          entry.hasPos = false;
          setLayerStyle(entry.el, entry.el.dataset._tf ?? 'translate3d(-999px,-999px,0)', '0');
          entry.el.style.pointerEvents = 'none';
        }
      }

      renderer.render(scene, camera);

      // Hover check on the golden Frontier Core and active models in Helix mode
      const coreHitR = (18 + frontierFrac * 10) * clampN(coreProj.scale, 0.75, 1.3);
      lastCoreHit.sx = coreProj.sx + canvasLeft;
      lastCoreHit.sy = coreProj.sy + canvasTop;
      lastCoreHit.r = coreHitR;
      lastCoreHit.onScreen = coreProj.onScreen;

      const overCore =
        !motion.dragging &&
        motion.pointerX >= 0 &&
        motion.pointerY >= 0 &&
        coreProj.onScreen &&
        Math.hypot(motion.pointerX - lastCoreHit.sx, motion.pointerY - lastCoreHit.sy) < coreHitR;
      if (overCore !== helixCoreHovered) {
        helixCoreHovered = overCore;
        hooks.onHelixCoreHover?.(overCore);
      }

      let nextHelixHit: TimedRelease | null = null;
      if (!motion.dragging && motion.pointerX >= 0 && motion.pointerY >= 0 && !overCore) {
        nextHelixHit = helixLayer.pickActive(
          motion.pointerX,
          motion.pointerY,
          camera,
          { left: canvasLeft, top: canvasTop, width: canvasW, height: canvasH },
          helixState,
        );
      }
      const nextHelixId = nextHelixHit?.id ?? null;
      if (nextHelixId !== hoveredHelixId) {
        hoveredHelixId = nextHelixId;
        hooks.onHelixHover?.(nextHelixHit);
      }

      if (hoveredId !== null) {
        hoveredId = null;
        setHover(null);
      }
      return;
    } else {
      if (helixCoreHovered) {
        helixCoreHovered = false;
        hooks.onHelixCoreHover?.(false);
      }
      if (hoveredHelixId !== null) {
        hoveredHelixId = null;
        hooks.onHelixHover?.(null);
      }
    }

    const rebuildTrails = simDt > 0 || !trailsBuilt;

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

    if (rebuildTrails) {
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
      // Sample the trail spine once (29 points) instead of 2*3*28 = 168 redundant calls.
      const streakSegs = dsStreaks[0].segs;
      for (let i = 0; i < streakSegs; i++) {
        const p = outerPosition(time - i * 0.28);
        const pNext = outerPosition(time - i * 0.28 - 0.12);
        const tx = p.x - pNext.x;
        const tz = p.z - pNext.z;
        const len = Math.hypot(tx, tz) || 1;
        const nx = -tz / len;
        const nz = tx / len;
        const tSpread = 1 + (i / streakSegs) * 0.75;
        for (let s = 0; s < dsStreaks.length; s++) {
          const sk = dsStreaks[s];
          const spread = sk.offset * tSpread;
          sk.arr[i * 3] = p.x + nx * spread;
          sk.arr[i * 3 + 1] = p.y - 0.1;
          sk.arr[i * 3 + 2] = p.z + nz * spread;
        }
      }
      for (let s = 0; s < dsStreaks.length; s++) {
        dsStreaks[s].geo.attributes.position.needsUpdate = true;
      }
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

    if (rebuildTrails) {
      for (let i = 0; i < gemTrail.count; i++) {
        const p = geminiOuterPosition(time - i * 0.12);
        gemTrail.pos[i * 3] = p.x;
        gemTrail.pos[i * 3 + 1] = p.y - 0.2;
        gemTrail.pos[i * 3 + 2] = p.z;
      }
      gemTrail.geo.attributes.position.needsUpdate = true;
    }

    // ---- Inner Rotation live orbiters (GPT + Claude orbiting opposite on the same ring!)
    const gp = gptPosition(time);
    gptLive.position.set(gp.x, gp.y, gp.z);
    gptLive.material.rotation = -time * 0.22; // smooth in-plane rotation, never disappears edge-on
    bodyPositions.set('gpt', gp);
    if (rebuildTrails) {
      for (let i = 0; i < gptTrail.count; i++) {
        const p = gptPosition(time - i * 0.1);
        gptTrail.pos[i * 3] = p.x;
        gptTrail.pos[i * 3 + 1] = p.y - 0.2;
        gptTrail.pos[i * 3 + 2] = p.z;
      }
      gptTrail.geo.attributes.position.needsUpdate = true;
    }

    const cl = claudePosition(time);
    claudeLive.position.set(cl.x, cl.y, cl.z);
    claudeLive.material.rotation = time * 0.16;
    bodyPositions.set('claude', cl);
    if (rebuildTrails) {
      for (let i = 0; i < claudeTrail.count; i++) {
        const p = claudePosition(time - i * 0.1);
        claudeTrail.pos[i * 3] = p.x;
        claudeTrail.pos[i * 3 + 1] = p.y - 0.2;
        claudeTrail.pos[i * 3 + 2] = p.z;
      }
      claudeTrail.geo.attributes.position.needsUpdate = true;
      trailsBuilt = true;
    }

    // ---- Landmark illumination as orbiters sweep past (attenuated when live orbiter overlaps)
    const gAng = gptAngle(time);
    const cAng = claudeAngle(time);
    const gemAng = geminiAngle(time);
    for (const lm of landmarkSprites) {
      const st = STATIONS[lm.stationIndex];
      const prox = stationProximity(st, time);
      const pinned = pinStation === lm.stationIndex ? 1 : 0;
      const boost = Math.max(prox, pinned);
      const isGhost = st.ring === 'deepseek' || st.ring === 'revolution';
      let ringDist: number;
      if (st.ring === 'rotation') {
        ringDist = Math.min(
          Math.abs(angularDiff(gAng, st.angle)),
          Math.abs(angularDiff(cAng, st.angle)),
        );
      } else if (st.ring === 'revolution') {
        ringDist = Math.abs(angularDiff(gemAng, st.angle));
      } else {
        ringDist = Math.abs(angularDiff(dsAng, st.angle));
      }
      const liveOverlap = clampN(1 - ringDist / 0.32, 0, 1);
      const baseOp = isGhost ? 0.52 + boost * 0.44 : 0.78 + boost * 0.22;
      lm.sprite.material.opacity = baseOp * (1 - 0.55 * liveOverlap);
      lm.sprite.scale.setScalar(lm.baseScale * (1 + boost * 0.14));
      if (lm.kind === 'claude') {
        lm.sprite.material.rotation = time * 0.1;
      } else if (lm.kind === 'openai') {
        lm.sprite.material.rotation = -time * 0.08;
      }
    }

    // ---- Qwen Asteroid Belt (7 icons; 260 3D asteroids animate 100% on GPU via rockMat uTime)
    for (let i = 0; i < QWEN_COUNT; i++) {
      const qp = qwenPosition(i, time);
      qwenSprites[i].position.set(qp.x, qp.y, qp.z);
      qwenSprites[i].material.rotation = Math.sin(time * 0.35 + i) * 0.16;
      if (i === 3) bodyPositions.set('qwen', qp);
    }
    bodyPositions.set('asteroid', beltMidPosition(time));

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
    // (dirty-checked so stationary labels skip redundant DOM style writes)
    // -----------------------------------------------------------------------

    // 1) Draggable red "You are here" pin (bottom-right dock, dragging, or anchored in 3D space)
    if (pinDrag) {
      const hoverHit = isInDockZone(pinDrag.x, pinDrag.y)
        ? null
        : screenToOrbitPlane(pinDrag.x, pinDrag.y);
      if (hoverHit) {
        dropRing.visible = true;
        dropRing.position.set(hoverHit.x, 1.8, hoverHit.z);
        const pulse = 0.92 + 0.14 * Math.sin(time * 8);
        dropRing.scale.setScalar(pulse);
      } else {
        dropRing.visible = false;
      }
      setLayerStyle(
        pinEl,
        `translate3d(${pinDrag.x.toFixed(1)}px, ${pinDrag.y.toFixed(1)}px, 0) translate(-13px, -22px) scale(1.12)`,
        '1',
      );
    } else if (pinWorldPos) {
      dropRing.visible = false;
      const proj = project3D(pinWorldPos, pose.homeDist);
      const bob = motion.reduced ? 0 : Math.sin(time * 2.4) * 2.2;
      setLayerStyle(
        pinEl,
        `translate3d(${proj.sx.toFixed(1)}px, ${(proj.sy + bob).toFixed(1)}px, 0) translate(-13px, -20px) scale(${proj.scale.toFixed(3)})`,
        proj.onScreen ? '1' : '0',
      );
    } else {
      dropRing.visible = false;
    }

    // 2) Station captions + 3) Diagram plates, Grok callout, Qwen Asteroid Belt, and 7 Qwen tags
    if (!narrow) {
      for (const c of captions) {
        const proj = project3D(c.st.textPos, pose.homeDist);
        const prox = stationProximity(c.st, time);
        const pinned = pinStation === c.i;
        c.el.classList.toggle('is-lit', prox > 0.48 || pinned);
        setLayerStyle(
          c.el,
          `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${proj.scale.toFixed(3)})`,
          proj.onScreen ? '1' : '0',
        );
      }

      for (const wl of worldLabels) {
        const proj = project3D(wl.world(), pose.homeDist);
        const s = proj.scale * (wl.baseScale ?? 1);
        // Slight tilt for "Revolution" along the upper-left arc (matches meme!)
        const rot = wl.id === 'plate-revolution' && Math.abs(motion.yaw) < 0.45 ? ' rotate(-33deg)' : '';
        setLayerStyle(
          wl.el,
          `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${s.toFixed(3)})${rot}`,
          proj.onScreen ? '1' : '0',
        );
      }
    } else {
      interface CycleNarrowItem {
        el: HTMLElement;
        cx: number;
        cy: number;
        w: number;
        h: number;
        s: number;
        rot: string;
        fixed: boolean;
        onScreen: boolean;
      }

      const narrowItems: CycleNarrowItem[] = [];
      const minX = 6;
      const maxX = width - 6;
      const minY = stageTopBound;
      const maxY = stageBottomBound;
      const clampNarrow = (it: CycleNarrowItem) => {
        const halfW = it.w / 2;
        const halfH = it.h / 2;
        it.cx = clampN(it.cx, minX + halfW, Math.max(minX + halfW, maxX - halfW));
        it.cy = clampN(it.cy, minY + halfH, Math.max(minY + halfH, maxY - halfH));
      };

      for (const c of captions) {
        const anchor = NARROW_STATION_POS[c.st.id] ?? c.st.textPos;
        const proj = project3D(anchor, pose.homeDist);
        const prox = stationProximity(c.st, time);
        const pinned = pinStation === c.i;
        c.el.classList.toggle('is-lit', prox > 0.48 || pinned);
        if (c.baseW === 0 || c.baseH === 0) {
          c.baseW = c.el.offsetWidth || 84;
          c.baseH = c.el.offsetHeight || 20;
        }
        const s = clampN(proj.scale, 0.68, 1.55);
        const item: CycleNarrowItem = {
          el: c.el,
          cx: proj.sx,
          cy: proj.sy,
          w: c.baseW * s,
          h: c.baseH * s,
          s,
          rot: '',
          fixed: false,
          onScreen: proj.onScreen,
        };
        if (item.onScreen) clampNarrow(item);
        narrowItems.push(item);
      }

      for (const wl of worldLabels) {
        const proj = project3D(wl.world(), pose.homeDist);
        if (wl.baseW === 0 || wl.baseH === 0) {
          wl.baseW = wl.el.offsetWidth || (wl.isSize ? 22 : 76);
          wl.baseH = wl.el.offsetHeight || (wl.isSize ? 11 : 16);
        }
        const s = clampN(proj.scale * (wl.baseScale ?? 1), 0.68, 1.55);
        const rot = wl.id === 'plate-revolution' && Math.abs(motion.yaw) < 0.45 ? ' rotate(-33deg)' : '';
        const item: CycleNarrowItem = {
          el: wl.el,
          cx: proj.sx,
          cy: proj.sy,
          w: wl.baseW * s,
          h: wl.baseH * s,
          s,
          rot,
          fixed: !!wl.isSize,
          onScreen: proj.onScreen,
        };
        if (item.onScreen) clampNarrow(item);
        narrowItems.push(item);
      }

      const visibleNarrow = narrowItems.filter((it) => it.onScreen);
      const fixedObstacles = visibleNarrow.filter((it) => it.fixed);
      const movableLabels = visibleNarrow.filter((it) => !it.fixed);
      const gapX = 4;
      const gapY = 4;

      for (let iter = 0; iter < 32; iter++) {
        let moved = false;

        // Keep movable captions & callouts clear of the 7 Qwen size tags
        for (const obs of fixedObstacles) {
          for (const mv of movableLabels) {
            const dx = mv.cx - obs.cx;
            const dy = mv.cy - obs.cy;
            const minDx = (mv.w + obs.w) / 2 + gapX;
            const minDy = (mv.h + obs.h) / 2 + gapY;
            const ox = minDx - Math.abs(dx);
            const oy = minDy - Math.abs(dy);
            if (ox <= 0 || oy <= 0) continue;
            moved = true;
            if (oy <= ox * 1.25) {
              mv.cy += (dy >= 0 ? 1 : -1) * (oy + 0.5);
            } else {
              mv.cx += (dx >= 0 ? 1 : -1) * (ox + 0.5);
            }
            clampNarrow(mv);
          }
        }

        // Separate any overlapping pair of movable Cycle labels cleanly
        for (let i = 0; i < movableLabels.length; i++) {
          const a = movableLabels[i];
          for (let j = i + 1; j < movableLabels.length; j++) {
            const b = movableLabels[j];
            const dx = b.cx - a.cx;
            const dy = b.cy - a.cy;
            const minDx = (a.w + b.w) / 2 + gapX;
            const minDy = (a.h + b.h) / 2 + gapY;
            const ox = minDx - Math.abs(dx);
            const oy = minDy - Math.abs(dy);
            if (ox <= 0 || oy <= 0) continue;
            moved = true;
            const tightX = a.w + b.w + gapX * 2 > maxX - minX - 24;
            if (tightX || oy <= ox * 1.35) {
              const dir = dy === 0 ? (j % 2 === 0 ? 1 : -1) : dy > 0 ? 1 : -1;
              const push = (oy + 0.5) * 0.5;
              a.cy -= dir * push;
              b.cy += dir * push;
            } else {
              const dir = dx === 0 ? (j % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
              const push = (ox + 0.5) * 0.5;
              a.cx -= dir * push;
              b.cx += dir * push;
            }
            clampNarrow(a);
            clampNarrow(b);
          }
        }

        if (!moved) break;
      }

      for (const it of narrowItems) {
        setLayerStyle(
          it.el,
          `translate3d(${it.cx.toFixed(1)}px, ${it.cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${it.s.toFixed(3)})${it.rot}`,
          it.onScreen ? '1' : '0',
        );
      }
    }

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
    if (hoveredHelixId !== null) {
      hoveredHelixId = null;
      hooks.onHelixHover?.(null);
    }
    if (helixCoreHovered) {
      helixCoreHovered = false;
      hooks.onHelixCoreHover?.(false);
    }
  };
  const onClick = (ev: PointerEvent) => {
    if (motion.dragging || motion.dragMoved > 5) return;
    if (motion.mode === 'helix') {
      const hitCore =
        lastCoreHit.onScreen &&
        Math.hypot(ev.clientX - lastCoreHit.sx, ev.clientY - lastCoreHit.sy) < lastCoreHit.r;
      if (hitCore) {
        hooks.onHelixCoreClick?.();
        return;
      }
      const hit = helixLayer.pickActive(
        ev.clientX,
        ev.clientY,
        camera,
        { left: canvasLeft, top: canvasTop, width: canvasW, height: canvasH },
        helixState,
      );
      if (hit) hooks.onHelixSelect?.(hit);
      else hooks.onHelixEmptyClick?.();
      return;
    }
    const id = pick(ev.clientX, ev.clientY);
    hooks.onSelect(id);
  };

  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    contextLost = true;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const onContextRestored = () => {
    contextLost = false;
    if (!document.hidden && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(animate);
    }
  };
  const onVisibilityChange = () => {
    if (document.hidden) {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    } else if (!contextLost && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(animate);
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  document.addEventListener('visibilitychange', onVisibilityChange);

  raf = requestAnimationFrame((n) => {
    last = n;
    animate(n);
  });

  return {
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      pinEl.removeEventListener('pointerdown', onPinDown);
      pinEl.removeEventListener('pointermove', onPinMove);
      pinEl.removeEventListener('pointerup', onPinUp);
      pinEl.removeEventListener('pointercancel', onPinUp);
      pinEl.removeEventListener('dblclick', onPinDblClick);
      pinEl.removeEventListener('keydown', onPinKeyDown);
      window.removeEventListener('hashchange', onHashChange);
      uiResizeObserver?.disconnect();
      dockClassObserver?.disconnect();
      helixLayer.dispose();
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
      trailsBuilt = false;
    },
    setStation: (index: number | null) => {
      pinStation = index;
      applyActiveStation(index ?? phaseIndex(time));
    },
    pinWorld: () => (pinWorldPos ? { ...pinWorldPos } : null),
    setPinWorld,
    helixState: () => ({ ...helixState }),
    setHelixState: (patch: Partial<HelixState>) => {
      Object.assign(helixState, patch);
      hooks.onHelixStateChange?.({ ...helixState });
    },
    helixActiveModels: () => helixLayer.activeModels(helixState),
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
