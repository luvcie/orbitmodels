// Three.js scene: a deep-space observatory with a slow orbital model diagram.
import * as THREE from 'three';
import icons from './generated/icons.json';
import type { MotionState } from './motion';
import {
  BODIES,
  CAMERA_FOV,
  CENTER_X,
  CENTER_Z,
  INNER_RADIUS,
  ORBIT_PERIOD,
  QWEN_COUNT,
  QWEN_MODELS,
  ORBIT_Z,
  OUTER_RADIUS,
  PHASES,
  ROTATION_RADIUS,
  ZOOM_BASE,
  beltPosition,
  cameraPose,
  cycleAngle,
  claudePosition,
  geminiOuterPosition,
  gptPosition,
  outerPosition,
  phaseIndex,
  qwenPosition,
  satellitePosition,
  wrap01,
  type BodyId,
  type Vec3,
} from './orbitSystem';

type IconKey = keyof typeof icons;

/** World-space diameters of the picking targets, matching LABEL_DEFS sizes. */
const BODY_SIZES: Record<BodyId, number> = {
  deepseek: 9.2,
  gemini: 9.6,
  claude: 8.2,
  gpt: 6.8,
  qwen: 5.8,
  asteroid: 4.4,
  satellite: 8.4,
};

const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface LabelEntry {
  id: BodyId;
  el: HTMLDivElement;
  world: () => Vec3;
  offsetX: number;
  offsetY: number;
  sprite?: THREE.Object3D;
  size: number;
  width: number;
}

interface OrbitRing {
  radius: number;
  zScale: number;
  y: number;
  phase: number;
  pulse: THREE.Mesh;
  index: number;
}

/** The body each station talks about, so its caption can sit beside it. */
const PHASE_BODY: BodyId[] = [
  'gpt',
  'gemini',
  'gemini',
  'gemini',
  'claude',
  'gemini',
  'deepseek',
  'deepseek',
];

const LABEL_DEFS: Array<{
  id: BodyId;
  offsetX: number;
  offsetY: number;
  caption: string;
  size: number;
}> = [
  { id: 'deepseek', offsetX: 0, offsetY: 0, caption: 'DeepSeek', size: 9.2 },
  { id: 'gemini', offsetX: 0, offsetY: 0, caption: 'Gemini', size: 8.4 },
  { id: 'claude', offsetX: 0, offsetY: 0, caption: 'Claude', size: 8.2 },
  { id: 'gpt', offsetX: 0, offsetY: 0, caption: 'GPT', size: 6.8 },
  { id: 'satellite', offsetX: 0, offsetY: 0, caption: 'Grok', size: 8.0 },
  { id: 'asteroid', offsetX: 0, offsetY: 0, caption: 'Qwen Asteroid Belt', size: 4 },
];

const ICON_COLORS: Record<IconKey, string> = {
  deepseek: '#86b0ff',
  claude: '#f09a72',
  gemini: '#ffcd6e',
  qwen: '#b0a2ff',
  x: '#f4f1e8',
  anthropic: '#e0855f',
  google: '#8ab4f8',
  openai: '#f4f1e8',
};

/** Fill the current 24-unit glyph box with `key`'s mark. */
function fillGlyph(ctx: CanvasRenderingContext2D, key: IconKey) {
  ctx.fill(new Path2D(icons[key].path));
}

/** Renders a simple-icons 24x24 path into a canvas, for use as a sprite. */
function iconCanvas(key: IconKey, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const scale = (size * 0.86) / 24;
  const ox = (size - 24 * scale) / 2;
  const oy = (size - 24 * scale) / 2;
  ctx.fillStyle = ICON_COLORS[key] ?? '#e8e4d8';
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  fillGlyph(ctx, key);
  ctx.restore();
  return c;
}

function glowTexture(color: string, size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.22, color.replace('1)', '0.55)'));
  g.addColorStop(0.5, color.replace('1)', '0.18)'));
  g.addColorStop(1, color.replace('1)', '0)'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a 72-frame spinner strip of a 2D icon around its vertical axis. */
function spinFrames(key: IconKey, frames = 72, size = 192): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  const scale = (size * 0.84) / 24;
  const ox = (size - 24 * scale) / 2;
  const oy = (size - 24 * scale) / 2;
  for (let f = 0; f < frames; f++) {
    const angle = (f / frames) * Math.PI * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    // soft halo, brighter on the face and dim behind
    const halo = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.5,
    );
    const face = 0.5 + 0.5 * Math.cos(angle);
    halo.addColorStop(0, `rgba(72,128,240,${0.12 + face * 0.2})`);
    halo.addColorStop(0.6, `rgba(34,72,160,${0.04 + face * 0.09})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // back face: dim, mirrored and squashed
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(-Math.cos(angle), 1);
    ctx.translate(-size / 2, -size / 2);
    ctx.fillStyle = ICON_COLORS[key];
    ctx.globalAlpha = 0.16 + 0.1 * (1 - Math.abs(Math.cos(angle)));
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    fillGlyph(ctx, key);
    ctx.restore();
    ctx.restore();

    // front face
    ctx.save();
    ctx.translate(size / 2, size / 2);
    const faceScale = Math.abs(Math.cos(angle));
    ctx.scale(faceScale, 1);
    ctx.translate(-size / 2, -size / 2);
    ctx.globalAlpha = 0.25 + 0.75 * faceScale;
    ctx.fillStyle = ICON_COLORS[key];
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    fillGlyph(ctx, key);
    ctx.restore();
    ctx.restore();
    out.push(c);
  }
  return out;
}

/** Creates a THREE.Sprite whose material animates through the frames. */
function spinSprite(key: IconKey, size: number, frames = 72): THREE.Sprite {
  const canvases = spinFrames(key, frames, 192);
  const textures = canvases.map((cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const mat = new THREE.SpriteMaterial({
    map: textures[0],
    transparent: true,
    depthWrite: false,
    alphaTest: 0.04,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(size);
  sprite.userData.frames = textures;
  sprite.userData.frameIndex = 0;
  return sprite;
}

export interface SceneHandle {
  dispose(): void;
  /** The body currently under the pointer, if any. */
  hoveredBody(): BodyId | null;
  /** Current camera position, for debugging and the Playwright check. */
  cameraPosition(): Vec3;
  /** Projected screen position of a body's centre, or null before first frame. */
  bodyScreenPosition(id: BodyId): { x: number; y: number } | null;
  /** Projected bounding box of the outer ring (plus icons), for the test suite. */
  ringBounds(): { left: number; right: number; top: number; bottom: number } | null;
  /** Projects a world point to viewport pixels (null when behind the camera). */
  projectPoint(x: number, y: number, z: number): { x: number; y: number } | null;
  /** Simulation clock in seconds (stops with Pause, slows under reduced motion). */
  time(): number;
  /** Jump the orbit clock to a time, used by the verification sweep. */
  setTime(time: number): void;
  /** Active station and pin target; null lets both follow the scene clock. */
  setStation(index: number | null): void;
  debugStage(): StageDebug;
  /** Live screen rect of each Qwen model tag, for the verification suite. */
  qwenTagRects(): Array<{ label: string; left: number; top: number; right: number; bottom: number; visible: boolean }>;
}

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
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#05070d');
  scene.fog = new THREE.FogExp2('#05070d', 0.002);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 2600);

  // ---------------------------------------------------------------- lights
  scene.add(new THREE.HemisphereLight('#a9c0ff', '#0a0d18', 0.75));
  const key = new THREE.DirectionalLight('#dfe8ff', 1.5);
  key.position.set(-30, 60, 40);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffb46b', 0.5);
  rim.position.set(50, 10, -60);
  scene.add(rim);

  // ---------------------------------------------------------------- starfield
  function buildStars(
    count: number,
    radius: number,
    size: number,
    opacity: number,
    seed: number,
  ): THREE.Points {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    let s = seed;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cfe0ff'),
      new THREE.Color('#ffe6c4'),
      new THREE.Color('#9fb8ff'),
    ];
    for (let i = 0; i < count; i++) {
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(2 * rnd() - 1);
      const r = radius * (0.35 + 0.65 * Math.pow(rnd(), 0.35));
      pos[i * 3] = CENTER_X + Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r * 0.9;
      pos[i * 3 + 2] = CENTER_Z + Math.sin(phi) * Math.sin(theta) * r;
      const c = palette[Math.floor(rnd() * palette.length)];
      const bright = 0.55 + rnd() * 0.45;
      col[i * 3] = c.r * bright;
      col[i * 3 + 1] = c.g * bright;
      col[i * 3 + 2] = c.b * bright;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size,
      map: glowTexture('rgba(255,255,255,1)', 64),
      transparent: true,
      opacity,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    return new THREE.Points(geo, mat);
  }

  const starFar = buildStars(1700, 760, 1.9, 0.8, 7);
  const starMid = buildStars(520, 360, 2.6, 0.9, 23);
  starMid.position.y = 6;
  scene.add(starFar, starMid);

  // Big deep-space backdrop wash: soft colour clouds behind the field.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        float noise(vec3 p){
          vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          float a=hash(i), b=hash(i+vec3(1,0,0)), c=hash(i+vec3(0,1,0)), d=hash(i+vec3(1,1,0));
          float e=hash(i+vec3(0,0,1)), g=hash(i+vec3(1,0,1)), h=hash(i+vec3(0,1,1)), k=hash(i+vec3(1,1,1));
          return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y), mix(mix(e,g,f.x),mix(h,k,f.x),f.y), f.z);
        }
        void main(){
          vec3 d = normalize(vDir);
          float n = noise(d*2.6 + vec3(0.0, 0.0, uTime*0.01));
          float n2 = noise(d*5.0 + vec3(4.0, 1.0, 0.0));
          vec3 base = vec3(0.014, 0.020, 0.040);
          vec3 blue = vec3(0.045, 0.10, 0.25) * pow(n, 3.0);
          vec3 warm = vec3(0.10, 0.055, 0.025) * pow(n2, 4.0) * 0.35;
          vec3 col = base + blue + warm;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  scene.add(sky);

  // Tiny far "galaxy" clusters that drift slowly to sell depth.
  const dust = buildStars(260, 190, 1.1, 0.3, 41);
  (dust.material as THREE.PointsMaterial).fog = false;
  dust.rotation.x = 0.3;
  scene.add(dust);

  // ---------------------------------------------------------------- the ROTATION core
  const coreGroup = new THREE.Group();
  coreGroup.position.set(CENTER_X, 0.6, CENTER_Z - 1);
  scene.add(coreGroup);

  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,204,140,1)', 512),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.34,
    }),
  );
  coreGlow.scale.setScalar(13);
  coreGlow.renderOrder = 1;
  coreGroup.add(coreGlow);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.4, 5),
    new THREE.MeshStandardMaterial({
      color: '#f2ead8',
      roughness: 0.32,
      metalness: 0.5,
      emissive: '#4a3a22',
      emissiveIntensity: 0.6,
    }),
  );
  coreGroup.add(core);

  const coreHalo = new THREE.Mesh(
    new THREE.TorusGeometry(5.2, 0.055, 8, 110),
    new THREE.MeshBasicMaterial({ color: '#f4c98a', transparent: true, opacity: 0.5 }),
  );
  coreHalo.rotation.x = Math.PI / 2 - 0.03;
  coreGroup.add(coreHalo);

  const coreHalo2 = new THREE.Mesh(
    new THREE.TorusGeometry(8.2, 0.03, 8, 128),
    new THREE.MeshBasicMaterial({ color: '#8fa9ff', transparent: true, opacity: 0.26 }),
  );
  coreHalo2.rotation.x = Math.PI / 2 - 0.02;
  coreGroup.add(coreHalo2);

  // ---------------------------------------------------------------- orbit rings
  const rings: OrbitRing[] = [];
  const ringDefs = [
    { radius: OUTER_RADIUS, zScale: ORBIT_Z, y: 2.2, phase: -Math.PI / 2, opacity: 0.62, tint: '#86a6ff' },
    { radius: INNER_RADIUS, zScale: ORBIT_Z, y: 1.0, phase: -Math.PI / 2, opacity: 0.4 },
    { radius: ROTATION_RADIUS, zScale: ORBIT_Z, y: 2.1, phase: -Math.PI / 2, opacity: 0.36 },
  ];

  ringDefs.forEach((d, index) => {
    const pts: THREE.Vector3[] = [];
    const segments = 180;
    for (let i = 0; i <= segments; i++) {
      const a = d.phase + (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * d.radius, 0, Math.sin(a) * d.radius * d.zScale));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: d.tint ?? '#9fb2d6',
      transparent: true,
      opacity: d.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    const group = new THREE.Group();
    group.position.set(CENTER_X, d.y, CENTER_Z);
    group.add(line);
    scene.add(group);

    // a small bright bead that runs around each ring to show direction
    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(index === 0 ? 0.58 : 0.3, 10, 8),
      new THREE.MeshBasicMaterial({
        color: index === 0 ? '#ffe2b0' : '#9fb2d6',
        transparent: true,
        opacity: index === 0 ? 0.85 : 0.28,
      }),
    );
    scene.add(pulse);
    rings.push({
      radius: d.radius,
      zScale: d.zScale,
      y: d.y,
      phase: d.phase,
      pulse,
      index,
    });
  });

  // Revolution arrowheads: four cones on the outer ring, pointing the way
  // the field travels (clockwise from the home camera).
  {
    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#86a6ff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const arrowGeo = new THREE.ConeGeometry(0.95, 2.7, 14);
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
      const cone = new THREE.Mesh(arrowGeo, arrowMat);
      cone.position.set(
        CENTER_X + Math.cos(a) * OUTER_RADIUS,
        2.5,
        CENTER_Z + Math.sin(a) * OUTER_RADIUS * ORBIT_Z,
      );
      tangent.set(-Math.sin(a), 0, Math.cos(a) * ORBIT_Z).normalize();
      cone.quaternion.setFromUnitVectors(up, tangent);
      scene.add(cone);
    }
  }

  // A dotted lane for the Qwen belt. The old clock-like station ticks around
  // the outer ring are gone on purpose.
  {
    const laneVerts: number[] = [];
    const dashes = 180;
    for (let i = 0; i < dashes; i++) {
      const a0 = (i / dashes) * Math.PI * 2;
      const a1 = a0 + ((Math.PI * 2) / dashes) * 0.42;
      // Slightly wider and outward of the belt centre so the longer arc fits.
      const r = 37.6;
      laneVerts.push(
        CENTER_X + Math.cos(a0) * r, 1.7, CENTER_Z + Math.sin(a0) * r * ORBIT_Z,
        CENTER_X + Math.cos(a1) * r, 1.7, CENTER_Z + Math.sin(a1) * r * ORBIT_Z,
      );
    }
    const laneGeo = new THREE.BufferGeometry();
    laneGeo.setAttribute('position', new THREE.Float32BufferAttribute(laneVerts, 3));
    const laneMat = new THREE.LineBasicMaterial({
      color: '#8ea4d8',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(laneGeo, laneMat));
  }

  // ---------------------------------------------------------------- asteroid belt (Qwen)
  const beltCount = 110;
  const beltGeo = new THREE.IcosahedronGeometry(0.55, 1);
  const beltMat = new THREE.MeshStandardMaterial({
    color: '#7c7fd6',
    roughness: 0.9,
    metalness: 0.12,
    flatShading: true,
  });
  const beltInstanced = new THREE.InstancedMesh(beltGeo, beltMat, beltCount);
  beltInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const beltData: Array<{
    u: number;
    v: number;
    rad: number;
    speed: number;
    phase: number;
    size: number;
    tx: number;
    ty: number;
    tz: number;
  }> = [];
  let seed = 991;
  const brnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < beltCount; i++) {
    beltData.push({
      u: brnd() * Math.PI * 2,
      v: (brnd() - 0.5) * 5.5,
      rad: 2.6 + brnd() * 5.2,
      speed: 0.55 + brnd() * 0.4,
      phase: brnd() * Math.PI * 2,
      size: 0.26 + brnd() * 0.62,
      tx: (brnd() - 0.5) * 2,
      ty: (brnd() - 0.5) * 2,
      tz: (brnd() - 0.5) * 2,
    });
  }
  scene.add(beltInstanced);
  const dummy = new THREE.Object3D();

  // ---------------------------------------------------------------- model sprites
  const iconGroup = new THREE.Group();
  scene.add(iconGroup);

  const deepseek = spinSprite('deepseek', 9.2);
  const claude = spinSprite('claude', 8.2);
  const gpt = spinSprite('openai', 6.8);
  iconGroup.add(deepseek, claude, gpt);
  // DeepSeek sweeps a faint comet tail behind it along the outer ring.
  const tailCount = 26;
  const tailGeo = new THREE.BufferGeometry();
  const tailPos = new Float32Array(tailCount * 3);
  tailGeo.setAttribute('position', new THREE.BufferAttribute(tailPos, 3));
  const tailMat = new THREE.PointsMaterial({
    color: '#5f8fe0',
    size: 1.1,
    map: glowTexture('rgba(190,220,255,1)', 64),
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const deepseekTail = new THREE.Points(tailGeo, tailMat);
  scene.add(deepseekTail);


  // Gemini gets a custom four-point star, rendered as a 72-frame spritesheet
  // so it also spins like the rest of the field.
  const starFrames = (frames = 72, size = 192): HTMLCanvasElement[] => {
    const out: HTMLCanvasElement[] = [];
    for (let f = 0; f < frames; f++) {
      const angle = (f / frames) * Math.PI * 2;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      const face = 0.5 + 0.5 * Math.cos(angle);
      const halo = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
      halo.addColorStop(0, `rgba(255,206,120,${0.2 + face * 0.26})`);
      halo.addColorStop(0.6, `rgba(210,120,60,${0.05 + face * 0.08})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.scale(Math.abs(Math.cos(angle)) * 0.92 + 0.08, 1);
      ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.cos(angle));
      const R = size * 0.42;
      const r = size * 0.11;
      const sx = R * 0.34;
      const grad = ctx.createLinearGradient(0, -R, 0, R);
      // Gemini's real four-colour sparkle.
      grad.addColorStop(0, '#4285f4');
      grad.addColorStop(0.36, '#9b72cb');
      grad.addColorStop(0.66, '#d96570');
      grad.addColorStop(1, '#f2a33c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -R);
      ctx.quadraticCurveTo(sx, -r, R, 0);
      ctx.quadraticCurveTo(sx, r, 0, R);
      ctx.quadraticCurveTo(-sx, r, -R, 0);
      ctx.quadraticCurveTo(-sx, -r, 0, -R);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      out.push(c);
    }
    return out;
  };
  const geminiTextures = starFrames().map((cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const gemini = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: geminiTextures[0],
      transparent: true,
      depthWrite: false,
      alphaTest: 0.04,
    }),
  );
  gemini.scale.setScalar(9.2);
  gemini.userData.frames = geminiTextures;
  gemini.userData.frameIndex = 0;
  iconGroup.add(gemini);

  const qwenIcons: THREE.Sprite[] = [];
  for (let i = 0; i < QWEN_COUNT; i++) {
    const s = spinSprite('qwen', QWEN_MODELS[i].scale);
    iconGroup.add(s);
    qwenIcons.push(s);
  }

  // Model sizes written beside each Qwen icon ("0.5B", "7B", ... "397B").
  // They share the belt's rigid rotation, so they never slide against the
  // icons or the body labels.
  const labelLayerEl = document.getElementById('label-layer')!;
  const qwenTags: Array<{ el: HTMLDivElement; world: () => Vec3; size: number; w: number; h: number }> = [];
  QWEN_MODELS.forEach((m, mIndex) => {
    const el = document.createElement('div');
    el.className = 'label label-size';
    el.dataset.body = 'qwen';
    el.innerHTML = `<span class="label-name">${m.size}</span>`;
    labelLayerEl.appendChild(el);
    qwenTags.push({
      el,
      world: () => qwenPosition(mIndex, time),
      size: m.scale,
      w: m.size.length * 7.4 + 6,
      h: 16,
    });
  });

  // Grok satellite: an X logo inside a satellite body with solar panels.
  const satellite = new THREE.Group();
  {
    const xTex = new THREE.CanvasTexture(iconCanvas('x', 192));
    xTex.colorSpace = THREE.SRGBColorSpace;
    const xSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: xTex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        alphaTest: 0.05,
      }),
    );
    xSprite.scale.setScalar(8.0);
    satellite.add(xSprite);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 3.2, 2.4),
      new THREE.MeshStandardMaterial({
        color: '#161a26',
        roughness: 0.3,
        metalness: 0.8,
        emissive: '#1a2238',
        emissiveIntensity: 0.5,
      }),
    );
    satellite.add(body);
    const panelMat = new THREE.MeshStandardMaterial({
      color: '#3a63d8',
      roughness: 0.22,
      metalness: 0.75,
      emissive: '#10295e',
      emissiveIntensity: 0.7,
    });
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.9, 0.14), panelMat);
      panel.position.x = side * 4.3;
      satellite.add(panel);
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 2.0, 6),
        new THREE.MeshStandardMaterial({ color: '#c9c6bc', metalness: 0.8, roughness: 0.3 }),
      );
      strut.rotation.z = Math.PI / 2;
      strut.position.x = side * 1.9;
      satellite.add(strut);
    }
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(1.7, 1.2, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#d8d4c8',
        side: THREE.DoubleSide,
        roughness: 0.45,
        metalness: 0.5,
      }),
    );
    dish.position.set(0, 2.9, 0.4);
    dish.rotation.x = Math.PI;
    satellite.add(dish);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6),
      new THREE.MeshStandardMaterial({ color: '#c9c6bc', metalness: 0.8, roughness: 0.3 }),
    );
    mast.position.set(0, 2.1, 0.4);
    satellite.add(mast);
    // blinking beacon
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ff5a3c' }),
    );
    beacon.position.set(-3.0, 1.4, 1.2);
    beacon.name = 'beacon';
    satellite.add(beacon);
  }
  iconGroup.add(satellite);

  // ---------------------------------------------------------------- labels
  const labelLayer = document.getElementById('label-layer')!;
  const labels: LabelEntry[] = LABEL_DEFS.map((def) => {
    const el = document.createElement('div');
    el.className = 'label';
    el.dataset.body = def.id;
    el.innerHTML = `<span class="label-name"><span class="label-dot"></span>${def.caption}</span>`;
    (el.querySelector('.label-dot') as HTMLElement).style.background = BODIES[def.id].accent;
    labelLayer.appendChild(el);
    let world: () => Vec3;
    switch (def.id) {
      case 'deepseek':
        world = () => outerPosition(time);
        break;
      case 'gemini':
        world = () => geminiOuterPosition(time);
        break;
      case 'claude':
        world = () => claudePosition(time);
        break;
      case 'gpt':
        world = () => gptPosition(time);
        break;
      case 'qwen':
        world = () => qwenPosition(1, time);
        break;
      case 'satellite':
        world = () => satellitePosition(time);
        break;
      case 'asteroid':
        world = () => beltPosition(time);
        break;
    }
    const entry: LabelEntry = {
      id: def.id,
      el,
      world,
      offsetX: def.offsetX,
      offsetY: def.offsetY,
      size: def.size,
      width: def.caption.length * 7 + 34,
    };
    return entry;
  });
  // Bind labels to their live sprites so they follow the animated bodies.
  const bindLabel = (id: BodyId, sprite: THREE.Object3D) => {
    const l = labels.find((x) => x.id === id);
    if (l) l.sprite = sprite;
  };
  bindLabel('deepseek', deepseek);
  bindLabel('gemini', gemini);
  bindLabel('claude', claude);
  bindLabel('gpt', gpt);
  // (satellite is bound after its sprite is created below)
  bindLabel('satellite', satellite);
  for (const l of labels) {
    if (!l.sprite && l.id === 'asteroid') {
      // transient belt label follows a virtual sprite at the belt anchor
      l.sprite = new THREE.Sprite(new THREE.SpriteMaterial());
      l.sprite.scale.setScalar(4);
    }
  }

  // Measure label boxes once so placement and collision use real widths.
  const measureLabels = () => {
    for (const l of labels) {
      const w = l.el.offsetWidth;
      if (w > 0) l.width = w;
    }
  };
  measureLabels();
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      measureLabels();
      measureUi();
    });
  }

  // ---------------------------------------------------------------- station captions
  // Each station's line is written beside its place on the revolution ring
  // instead of in a side panel. Narrow layouts show the active line under the
  // diagram with the eight station numbers as a quiet index beneath it.
  const railEl = document.getElementById('phase-rail')!;
  const captions = PHASES.map((phase, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'phase-step';
    el.dataset.index = String(i);
    el.dataset.body = PHASE_BODY[i] ?? 'gpt';
    el.dataset.align = 'center';
    el.innerHTML = `<span class="phase-index">${String(i + 1).padStart(2, '0')}</span><span class="phase-text">${phase.title}</span>`;
    el.addEventListener('click', () => hooks.onStation(i));
    railEl.appendChild(el);
    return {
      i,
      text: phase.title,
      // Station centre: middle of the eighth of the revolution it owns.
      a: ((i + 0.5) / PHASES.length) * Math.PI * 2,
      el,
      w: 160,
      h: 44,
    };
  });
  const measureCaptions = () => {
    for (const c of captions) {
      const w = c.el.offsetWidth;
      const h = c.el.offsetHeight;
      if (w > 0) c.w = w;
      if (h > 0) c.h = h;
    }
  };
  measureCaptions();

  // ---------------------------------------------------------------- interaction helpers
  const bodyPositions = new Map<BodyId, Vec3>();
  const tmpV = new THREE.Vector3();
  const tmpW = new THREE.Vector3();
  const focalPx = () => height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);

  const setHover = (id: BodyId | null) => {
    for (const l of labels) l.el.classList.toggle('is-hover', l.id === id);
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
      const iconR = (BODY_SIZES[id] * 0.5 * focal) / Math.max(1, dCam);
      const tol = clampN(iconR * 1.15, 18, 64);
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d > tol) continue;
      // Prefer the body nearest the pointer; break ties by camera depth.
      const score = d / tol + (tmpW.z + 1) * 0.12;
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- resize & stage
  let width = 1;
  let height = 1;
  const mastheadEl = document.querySelector<HTMLElement>('.masthead');
  const footnoteEl = document.querySelector<HTMLElement>('.footnote');
  // The free stage: the part of the viewport the diagram is framed inside.
  // Desktop captions ring the diagram inside it; on narrow screens the active
  // caption sits below it and the eight station numbers form an index.
  let stage = { x: 0, y: 0, halfW: 1, halfH: 1 };
  let narrow = false;
  let captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };

  function measureUi() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    narrow = w <= 1100;
    const mast = mastheadEl?.getBoundingClientRect();
    const foot = footnoteEl?.getBoundingClientRect();
    measureCaptions();
    let left: number;
    let top: number;
    let right: number;
    let bottom: number;
    if (!narrow) {
      left = 24;
      top = (mast?.bottom ?? 58) + 10;
      right = w - 24;
      bottom = (foot?.top ?? h - 40) - 8;
      captionBand = { left: 0, top: 0, right: 0, bottom: 0, visible: false };
    } else {
      left = 8;
      right = w - 8;
      top = (mast?.bottom ?? 48) + 8;
      const active = railEl.querySelector<HTMLElement>('.phase-step.is-active');
      const rect = active?.getBoundingClientRect();
      const visible = !!rect && rect.height > 0;
      captionBand = {
        left: rect?.left ?? 0,
        top: rect?.top ?? h - 84,
        right: rect?.right ?? 0,
        bottom: rect?.bottom ?? h - 84,
        visible,
      };
      bottom = (visible ? rect!.top : h - 84) - 14;
      // The narrow layout is pure CSS; drop the desktop inline placement.
      for (const c of captions) {
        c.el.style.transform = '';
        c.el.style.opacity = '';
        c.el.style.pointerEvents = '';
      }
    }
    if (right - left < 140 || bottom - top < 140) {
      left = Math.min(left, w * 0.2);
      right = Math.max(right, w * 0.8);
      top = Math.min(top, h * 0.15);
      bottom = Math.max(bottom, h * 0.6);
    }
    stage = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      halfW: Math.max(60, (right - left) / 2),
      halfH: Math.max(60, (bottom - top) / 2),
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
  const uiObserver =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => measureUi())
      : null;
  for (const el of [mastheadEl, footnoteEl, railEl]) {
    if (el) uiObserver?.observe(el);
  }

  // ---------------------------------------------------------------- loop
  let raf = 0;
  let last = performance.now();
  let time = 18; // start where the cycle is mid-stride and the pin sits on GPT
  let hoveredId: BodyId | null = null;
  const pinEl = document.getElementById('pin');
  let pinStation: number | null = null;
  let captionActive = -1;
  let pinAngle = (time / ORBIT_PERIOD) * Math.PI * 2;

  const applyCaption = (idx: number) => {
    if (idx === captionActive) return;
    captionActive = idx;
    for (const c of captions) {
      const on = c.i === idx;
      c.el.classList.toggle('is-active', on);
      if (on) c.el.setAttribute('aria-current', 'true');
      else c.el.removeAttribute('aria-current');
    }
    const focusBody = PHASE_BODY[idx] ?? null;
    for (const l of labels) l.el.classList.toggle('is-active', l.id === focusBody);
    // The narrow caption band sizes to the active line, so re-measure it.
    if (narrow) measureUi();
  };

  // Loop names inked on the rings: REVOLUTION travels with the outer cycle,
  // ROTATION sits inside the inner ring beside the core.
  const plates = [
    { text: 'REVOLUTION', cls: 'label-plate', a: -2.2, r: OUTER_RADIUS + 7, follow: false, pad: 52 },
    { text: 'ROTATION', cls: 'label-plate is-inner', a: Math.PI - 0.5, r: 15.5, follow: false, pad: 32 },
  ].map((d) => {
    const el = document.createElement('span');
    el.className = `label ${d.cls}`;
    el.textContent = d.text;
    labelLayer.appendChild(el);
    return { ...d, el };
  });

  const spin = (s: THREE.Sprite, speed: number, phaseOffset: number) => {
    const frames = s.userData.frames as THREE.Texture[];
    const idx = Math.floor(wrap01(time * speed + phaseOffset) * frames.length) % frames.length;
    if (s.userData.frameIndex !== idx) {
      s.userData.frameIndex = idx;
      (s.material as THREE.SpriteMaterial).map = frames[idx];
      (s.material as THREE.SpriteMaterial).needsUpdate = true;
    }
  };

  const animate = (now: number) => {
    raf = requestAnimationFrame(animate);
    // Cap only long stalls (hidden tab): the cycle should keep wall-clock
    // pace on slow machines instead of dilating with the frame time.
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (!motion.paused) time += dt * (motion.reduced ? 0.35 : 1);

    const activeIdx = pinStation ?? phaseIndex(time);
    applyCaption(activeIdx);

    const pose = cameraPose(time, motion, {
      width,
      height,
      stageX: stage.x,
      stageY: stage.y,
      stageHalfW: stage.halfW,
      stageHalfH: stage.halfH,
      compact: narrow,
    });
    // Text scales with the zoom so captions and labels shrink when the camera
    // pulls back and grow when it pushes in, instead of staying a fixed pixel
    // size while the diagram changes around them. The home pose (depth 0)
    // keeps the design size of 1.
    // Under reduced motion the text keeps its CSS size, like the rest of the
    // page, so it never jumps with the zoom.
    const textScale = motion.reduced
      ? 1
      : clampN(Math.pow(ZOOM_BASE, -motion.depth * 0.78), 0.55, Math.min(1.28, width >= 1360 ? 1.28 : 1.12));

    // Lens shift: off-axis projection that centres the diagram's bounding box
    // on the free stage. It is solved once for the home view and reused for
    // every orbit angle, so dragging never nudges the projection around.
    camera.setViewOffset(width, height, pose.lensX, pose.lensY, width, height);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.lookAt(pose.lx, pose.ly, pose.lz);
    camera.updateMatrixWorld();

    // Fog is proportional to the viewing distance so zooming never washes the
    // system out and a portrait fit keeps the same gentle depth as desktop.
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = 0.36 / pose.dist;
    }

    // stars drift almost imperceptibly
    starFar.rotation.y = time * 0.0035;
    starMid.rotation.y = -time * 0.006;
    dust.rotation.z = time * 0.008;
    // A slow twinkle: the two star shells breathe out of step.
    starFar.rotation.x = Math.sin(time * 0.05) * 0.02;
    (starFar.material as THREE.PointsMaterial).opacity = 0.68 + 0.14 * Math.sin(time * 0.9);
    (starMid.material as THREE.PointsMaterial).opacity = 0.78 + 0.14 * Math.sin(time * 1.3 + 1.1);

    // core pulse
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.7);
    coreGlow.material.opacity = 0.3 + pulse * 0.05;
    coreGlow.scale.setScalar(13 + pulse);
    core.rotation.y = time * 0.12;
    core.rotation.x = Math.sin(time * 0.07) * 0.2;
    coreHalo.rotation.z = time * 0.06;
    coreHalo2.rotation.z = -time * 0.04;
    (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = time;

    // The core breathes with the clock and flares briefly when a station
    // becomes active (a pinned station stays lit while it holds).
    const sinceStation = pinStation !== null ? 0 : wrap01(time / ORBIT_PERIOD + 0.12) * PHASES.length;
    const bloom = pinStation !== null ? 0.4 : Math.pow(1 - Math.min(1, sinceStation - Math.floor(sinceStation)), 2.2);
    coreGlow.material.opacity += bloom * 0.16;
    coreGlow.scale.setScalar(13 + pulse + bloom * 3.5);
    coreHalo.material.opacity = 0.42 + bloom * 0.3;
    coreHalo.scale.setScalar(1 + bloom * 0.12);
    coreHalo2.material.opacity = 0.2 + bloom * 0.16;

    // orbit ring beads
    for (const ring of rings) {
      const u = wrap01(time / ORBIT_PERIOD + ring.index * 0.21);
      const a = ring.phase + u * Math.PI * 2;
      ring.pulse.position.set(
        CENTER_X + Math.cos(a) * ring.radius,
        ring.y + 0.25,
        CENTER_Z + Math.sin(a) * ring.radius * ring.zScale,
      );
      (ring.pulse.material as THREE.MeshBasicMaterial).opacity =
        0.4 + 0.2 * Math.sin(time * 2 + ring.index);
    }

    const ds = outerPosition(time);
    deepseek.position.set(ds.x, ds.y, ds.z);
    bodyPositions.set('deepseek', ds);
    for (let i = 0; i < tailCount; i++) {
      const t2 = outerPosition(time - (i + 1) * 0.22);
      tailPos[i * 3] = t2.x;
      tailPos[i * 3 + 1] = t2.y + 0.15;
      tailPos[i * 3 + 2] = t2.z;
    }
    tailGeo.attributes.position.needsUpdate = true;

    const gm = geminiOuterPosition(time);
    gemini.position.set(gm.x, gm.y, gm.z);
    bodyPositions.set('gemini', gm);

    const cl = claudePosition(time);
    claude.position.set(cl.x, cl.y, cl.z);
    bodyPositions.set('claude', cl);

    const gp = gptPosition(time);
    gpt.position.set(gp.x, gp.y, gp.z);
    bodyPositions.set('gpt', gp);

    const bp = beltPosition(time);
    for (let i = 0; i < QWEN_COUNT; i++) {
      const p = qwenPosition(i, time);
      qwenIcons[i].position.set(p.x, p.y + 0.4, p.z);
      if (i === 3) bodyPositions.set('qwen', p);
    }
    bodyPositions.set('asteroid', bp);
    const asteroidLabel = labels.find((l) => l.id === 'asteroid');
    if (asteroidLabel?.sprite) asteroidLabel.sprite.position.set(bp.x, bp.y, bp.z);

    // asteroid instanced field swirling around the belt anchor
    const beltPhase = time * 0.06;
    for (let i = 0; i < beltCount; i++) {
      const d = beltData[i];
      const a = d.u + beltPhase * d.speed;
      const ry = Math.sin(a * 2 + d.phase) * 1.4 + d.v * 0.25;
      // Spread the rock field along the whole belt arc instead of a tight clump:
      // a long thin stream along the tangent at the belt anchor.
      const ta = 1.0 + cycleAngle(time) - 0.02;
      const tx = -Math.sin(ta);
      const tz = Math.cos(ta) * ORBIT_Z;
      const along = ((d.u % 1) - 0.5) * 1.25 + d.v * 0.05;
      const across = (((d.u * 7) % 1) - 0.5) * 5.0 + d.v * 0.3;
      dummy.position.set(
        bp.x + tx * along + Math.cos(ta) * across,
        bp.y + ry,
        bp.z + tz * along + Math.sin(ta) * across * ORBIT_Z,
      );
      dummy.rotation.set(time * 0.25 * d.tx, time * 0.3 * d.ty, time * 0.2 * d.tz);
      dummy.scale.setScalar(d.size * (0.8 + 0.2 * Math.sin(time * 0.8 + d.phase)));
      dummy.updateMatrix();
      beltInstanced.setMatrixAt(i, dummy.matrix);
    }
    beltInstanced.instanceMatrix.needsUpdate = true;

    // satellite: tilted so the body, panels and dish read from above
    const st = satellitePosition(time);
    satellite.position.set(st.x, st.y, st.z);
    satellite.rotation.set(
      -0.62 + Math.sin(time * 0.2) * 0.05,
      Math.sin(time * 0.11) * 0.3,
      Math.sin(time * 0.3) * 0.07,
    );
    bodyPositions.set('satellite', st);
    const beacon = satellite.getObjectByName('beacon') as THREE.Mesh | undefined;
    if (beacon) {
      (beacon.material as THREE.MeshBasicMaterial).color.setHex(
        Math.sin(time * 3.2) > 0.2 ? 0xff5a3c : 0x3a1a14,
      );
    }

    const focal = focalPx();
    const iconK = (size: number) => size * 0.5 * focal;

    spin(deepseek, 0.14, 0);
    spin(gemini, 0.11, 0.2);
    spin(claude, 0.12, 0.4);
    spin(gpt, 0.18, 0.6);
    qwenIcons.forEach((s, i) => spin(s, 0.09 + i * 0.01, i * 0.17));

    tmpV.set(CENTER_X, 2.0, CENTER_Z).project(camera);
    const cX = (tmpV.x * 0.5 + 0.5) * width;
    const cY = (-tmpV.y * 0.5 + 0.5) * height;
    const stageL = stage.x - stage.halfW;
    const stageR = stage.x + stage.halfW;
    const stageT = stage.y - stage.halfH;
    const stageB = stage.y + stage.halfH;

    if (!narrow && captions.length) {
      // Font size follows the zoom, then the measured boxes match the new size.
      const baseZoom = clampN(Math.pow(ZOOM_BASE, -motion.depth * 0.78), 0.55, Math.min(1.28, width >= 1360 ? 1.28 : 1.12));
      for (const c of captions) {
        const base = c.el.dataset.body === 'gpt' || c.el.dataset.body === 'claude' ? 12 : 15;
        const span = c.el.querySelector<HTMLElement>('.phase-text');
        if (span) span.style.fontSize = `${(base * baseZoom).toFixed(2)}px`;
      }
    }
    measureCaptions();

    // Model-size tags beside the Qwen belt icons. Each tag sits on the
    // outer side of the arc, just past its icon, so the row follows the
    // belt like the labels in the source diagram.
    const qwenFoot: Array<{ x: number; y: number; r: number }> = [];
    const tagPlaced: Array<{ el: HTMLDivElement; x: number; y: number; show: boolean }> = [];
    const tagInfo = qwenTags.map((t) => {
      const p = t.world();
      if (!narrow) {
        // World offset along the orbit normal at this model's angle.
        const ang = Math.atan2(p.z - CENTER_Z, p.x - CENTER_X);
        const off = t.size * 0.5 + 4.2;
        const wx = CENTER_X + Math.cos(ang) * Math.hypot(p.x - CENTER_X, (p.z - CENTER_Z) / ORBIT_Z);
        const wz = CENTER_Z + Math.sin(ang) * Math.hypot(p.x - CENTER_X, (p.z - CENTER_Z) / ORBIT_Z) * ORBIT_Z;
        tmpV.set(wx + Math.cos(ang) * off, p.y + 0.6, wz + Math.sin(ang) * off * ORBIT_Z).project(camera);
      } else {
        tmpV.set(p.x, p.y, p.z).project(camera);
      }
      const px = (tmpV.x * 0.5 + 0.5) * width;
      const py = (-tmpV.y * 0.5 + 0.5) * height;
      const dCam = camera.position.distanceTo(tmpW.set(p.x, p.y, p.z));
      const iconR = clampN((iconK(t.size) / Math.max(1, dCam)) * 0.92, 4, 80);
      const ndcZ = tmpV.z;
      return { px, py, iconR, ndcZ, show: ndcZ < 1 && ndcZ > -1 && px > -30 && px < width + 30 && py > -30 && py < height + 30 };
    });
    tagInfo.forEach((info) => {
      qwenFoot.push({ x: info.px, y: info.py, r: info.iconR });
    });
    if (!narrow) {
      // Desktop: each label sits on the outer side of the belt, just past
      // its icon. Fan them out along the arc tangent (direction from the
      // belt centre) and ease any pair that still touches apart. Both use
      // only the current frame, so the labels never jump when the orbit
      // nears an edge.
      const placedTags: Array<{ el: HTMLDivElement; x: number; y: number; show: boolean }> = [];
      const scratch: Array<{ i: number; x: number; y: number; hw: number; hh: number }> = [];
      const tangent = (i: number) => {
        const info = tagInfo[i];
        let dx = info.px - cX;
        let dy = info.py - cY;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        let tx = -dy;
        let ty = dx;
        if (tx < 0) {
          tx = -tx;
          ty = -ty;
        }
        return { dx, dy, tx, ty };
      };
      tagInfo.forEach((info, i) => {
        const t = qwenTags[i];
        const { tx, ty } = tangent(i);
        const hw = t.w / 2;
        const hh = 8;
        let x = clampN(info.px, stageL + hw + 2, stageR - hw - 2);
        let y = clampN(info.py, stageT + hh + 2, stageB - hh - 2);
        // First pass: keep clear of the other icons around the belt.
        for (let iter = 0; iter < 3; iter++) {
          let moved = false;
          qwenFoot.forEach((q, j) => {
            if (j === i) return;
            const ox = hw + q.r + 4 - Math.abs(x - q.x);
            const oy = hh + q.r + 4 - Math.abs(y - q.y);
            if (ox > 0 && oy > 0) {
              const push = Math.min(ox, oy) + 0.6;
              x += tx * push * (tx >= 0 ? 1 : 1) * 0.8;
              y += ty * push * 0.8;
              moved = true;
            }
          });
          x = clampN(x, stageL + hw + 2, stageR - hw - 2);
          y = clampN(y, stageT + hh + 2, stageB - hh - 2);
          if (!moved) break;
        }
        scratch.push({ i, x, y, hw, hh });
      });
      for (let iter = 0; iter < 14; iter++) {
        for (let a = 0; a < scratch.length; a++) {
          for (let b = a + 1; b < scratch.length; b++) {
            const A = scratch[a];
            const B = scratch[b];
            const ox = A.hw + B.hw + 5 - Math.abs(A.x - B.x);
            const oy = A.hh + B.hh + 3 - Math.abs(A.y - B.y);
            if (ox <= 0 || oy <= 0) continue;
            const ta = tangent(A.i);
            const tb = tangent(B.i);
            const push = Math.min(ox, oy) / 2 + 0.5;
            // Push each away along its own arc tangent, away from the other.
            const dirA = (A.x - B.x) * ta.tx + (A.y - B.y) * ta.ty >= 0 ? 1 : -1;
            const dirB = (B.x - A.x) * tb.tx + (B.y - A.y) * tb.ty >= 0 ? 1 : -1;
            A.x += ta.tx * push * dirA;
            A.y += ta.ty * push * dirA;
            B.x += tb.tx * push * dirB;
            B.y += tb.ty * push * dirB;
            // If the tangents are too parallel to separate them, step apart
            // on the vertical axis instead.
            if (iter > 5) {
              const stillX = A.hw + B.hw + 5 - Math.abs(A.x - B.x);
              const stillY = A.hh + B.hh + 3 - Math.abs(A.y - B.y);
              if (stillX > 0 && stillY > 0) {
                const dy = (stillY / 2 + 0.4) * (A.y <= B.y ? -1 : 1);
                A.y += dy;
                B.y -= dy;
              }
            }
          }
          for (const A of scratch) {
            A.x = clampN(A.x, stageL + A.hw + 2, stageR - A.hw - 2);
            A.y = clampN(A.y, stageT + A.hh + 2, stageB - A.hh - 2);
          }
        }
      }
      for (const A of scratch) {
        const info = tagInfo[A.i];
        placedTags.push({ el: qwenTags[A.i].el, x: A.x, y: A.y, show: info.show });
      }
      tagPlaced.push(...placedTags);
    } else {
      tagInfo.forEach((info, i) => {
        const t = qwenTags[i];
        let dx = info.px - cX;
        let dy = info.py - cY;
        const len = Math.hypot(dx, dy);
        if (len < 2) {
          dx = 0;
          dy = -1;
        } else {
          dx /= len;
          dy /= len;
        }
        const off = info.iconR + 11;
        const tx = clampN(info.px + dx * off, stageL + t.w / 2 + 2, stageR - t.w / 2 - 2);
        const ty = clampN(info.py + dy * off, stageT + 8 + 2, stageB - 8 - 2);
        tagPlaced.push({ el: t.el, x: tx, y: ty, show: info.show });
      });
    }

    // Body names. Desktop: fixed offsets from each body so nothing jumps:
    // tangential beside the icon (opposite the caption for GPT/Claude), or
    // radially outward for the Qwen belt. Narrow: radial with collision nudge.
    // Labels and size tags follow the same zoom factor as captions.
    for (const l of labels) {
      l.el.style.fontSize = narrow ? '' : `${(10.5 * textScale).toFixed(2)}px`;
    }
    for (const t of qwenTags) {
      t.el.style.fontSize = narrow ? '' : `${(10.5 * textScale).toFixed(2)}px`;
    }
    measureLabels();
    for (const t of qwenTags) {
      const w = t.el.offsetWidth;
      if (w > 0) t.w = w + 4;
    }

    const gap = narrow ? 9 : 18;
    const placed: Array<{
      l: LabelEntry;
      x: number;
      y: number;
      hw: number;
      hh: number;
      show: boolean;
    }> = [];
    for (const l of labels) {
      const sp = l.sprite;
      const p = sp ? sp.position : l.world();
      tmpV.set(p.x, p.y, p.z).project(camera);
      const ndcZ = tmpV.z;
      const rawX = (tmpV.x * 0.5 + 0.5) * width;
      const rawY = (-tmpV.y * 0.5 + 0.5) * height;
      const dCam = camera.position.distanceTo(tmpW.set(p.x, p.y, p.z));
      const sizeW =
        l.id === 'satellite' ? l.size : ((sp as THREE.Sprite | undefined)?.scale?.x ?? l.size);
      const iconR = clampN((iconK(sizeW) / Math.max(1, dCam)) * 0.92, 5, 110);
      let dx = rawX - cX;
      let dy = rawY - cY;
      const len = Math.hypot(dx, dy);
      if (len < 2) {
        dx = 0;
        dy = -1;
      } else {
        dx /= len;
        dy /= len;
      }
      const hw = Math.min(l.width || 80, 200) * 0.5;
      const hh = 9;
      let ux = dx;
      let uy = dy;
      if (!narrow) {
        if (l.id === 'asteroid') {
          // Belt name sits on the inner side of the arc so the size tags
          // keep the outer side to themselves.
          ux = -dx;
          uy = -dy;
        } else if (l.id === 'gemini') {
          // Gemini's name sits on the side away from the GPT caption.
          ux = dy;
          uy = -dx;
        } else {
          ux = -dy;
          uy = dx;
        }
      }
      const support = hw * Math.abs(ux) + hh * Math.abs(uy);
      const reach = iconR + gap + support + (l.id === 'asteroid' ? 22 : 0);
      const lx = clampN(rawX + ux * reach, stageL + hw + 2, stageR - hw - 2);
      const ly = clampN(rawY + uy * reach, stageT + hh + 2, stageB - hh - 2);
      const onScreen =
        ndcZ < 1 && ndcZ > -1 && rawX > 0 && rawX < width && rawY > 0 && rawY < height;
      const hidden =
        !onScreen || Math.hypot(lx - cX, ly - cY) < Math.max(30, iconR + 12);
      placed.push({ l, x: lx, y: ly, hw, hh, show: !hidden });
    }

    // Station captions (desktop): all eight are on screen at once, each one
    // attached to the body its station talks about and orbiting with it.
    // Captions for the same body fan out around it, then every box is pushed
    // clear of icons, other captions and the stage edges.
    const capPlaced: Array<{
      c: (typeof captions)[number];
      left: number;
      top: number;
      align: string;
      visible: boolean;
    }> = [];
    if (!narrow) {
      const bodyObs: Array<{ id: BodyId; x: number; y: number; r: number }> = [];
      for (const l of labels) {
        const sp = l.sprite;
        const p = sp ? sp.position : l.world();
        tmpV.set(p.x, p.y, p.z).project(camera);
        if (tmpV.z > 1 || tmpV.z < -1) continue;
        const bx = (tmpV.x * 0.5 + 0.5) * width;
        const by = (-tmpV.y * 0.5 + 0.5) * height;
        const dCam = camera.position.distanceTo(tmpW.set(p.x, p.y, p.z));
        const sizeW =
          l.id === 'satellite' ? l.size : ((sp as THREE.Sprite | undefined)?.scale?.x ?? l.size);
        const r = clampN((iconK(sizeW) / Math.max(1, dCam)) * 0.92, 5, 110);
        bodyObs.push({ id: l.id, x: bx, y: by, r: l.id === 'asteroid' ? Math.max(r, 46) : r });
      }
      const groups = new Map<BodyId, number[]>();
      captions.forEach((c) => {
        const b = PHASE_BODY[c.i] ?? 'gpt';
        const arr = groups.get(b) ?? [];
        arr.push(c.i);
        groups.set(b, arr);
      });
      const capPos = new Map<number, { left: number; top: number }>();
      const groupList = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
      for (const [bodyId, idxs] of groupList) {
        const own = bodyObs.find((o) => o.id === bodyId);
        if (!own) continue;
        let dx = own.x - cX;
        let dy = own.y - cY;
        const len = Math.hypot(dx, dy);
        if (len < 2) {
          dx = 0;
          dy = -1;
        } else {
          dx /= len;
          dy /= len;
        }
        if (idxs.length === 1) {
          const c = captions[idxs[0]];
          // Single-caption bodies put their line radially outward, like the
          // text sitting next to the planet in the source diagram.
          const ux = dx;
          const uy = dy;
          const support = (c.w / 2) * Math.abs(ux) + (c.h / 2) * Math.abs(uy);
          const off = own.r + 12 + support;
          let left = clampN(own.x + ux * off - c.w / 2, 8, Math.max(8, width - c.w - 8));
          let top = clampN(own.y + uy * off - c.h / 2, stageT, Math.max(stageT, stageB - c.h));
          // A planet that passes near the long Qwen belt can have its caption
          // pushed over a belt icon or a size tag. Slide it around its own
          // planet along a few fallback directions until it is clear.
          const hitsBelt = (l: number, t: number) => {
            const bx = l + c.w / 2;
            const by = t + c.h / 2;
            const pad = 6;
            for (const q of qwenFoot) {
              if (Math.abs(bx - q.x) < c.w / 2 + q.r + pad && Math.abs(by - q.y) < c.h / 2 + q.r + pad)
                return true;
            }
            for (const q of tagPlaced) {
              const tw = q.el.offsetWidth / 2;
              const th = q.el.offsetHeight / 2;
              if (Math.abs(bx - q.x) < c.w / 2 + tw + pad && Math.abs(by - q.y) < c.h / 2 + th + pad)
                return true;
            }
            for (const q of placed) {
              if (q.show && q.l.id === 'asteroid') {
                if (Math.abs(bx - q.x) < c.w / 2 + Math.max(q.hw, 70) + pad && Math.abs(by - q.y) < c.h / 2 + q.hh + pad)
                  return true;
              }
            }
            for (const [oi, op] of capPos) {
              if (oi === c.i) continue;
              const oc = captions[oi];
              if (
                Math.abs(bx - (op.left + oc.w / 2)) < c.w / 2 + oc.w / 2 + 6 &&
                Math.abs(by - (op.top + oc.h / 2)) < c.h / 2 + oc.h / 2 + 5
              )
                return true;
            }
            // Never park a caption on top of its own planet's name.
            for (const p of placed) {
              if (!p.show) continue;
              if (
                Math.abs(bx - p.x) < c.w / 2 + p.hw + 5 &&
                Math.abs(by - p.y) < c.h / 2 + p.hh + 4
              )
                return true;
            }
            return false;
          };
          if (hitsBelt(left, top)) {
            const base = Math.atan2(uy, ux);
            const dirs = [0.4, -0.4, 0.8, -0.8, 1.15, -1.15, 1.5, -1.5, 1.9, -1.9, 2.4, -2.4, 2.9, -2.9, Math.PI];
            let found = false;
            for (const extra of [0, 0.5, 1, 1.5]) {
              for (const d of dirs) {
                const a = base + d;
                const sx = Math.cos(a);
                const sy = Math.sin(a);
                const sup = (c.w / 2) * Math.abs(sx) + (c.h / 2) * Math.abs(sy);
                const o2 = own.r + 12 + extra * (own.r + sup) + sup;
                const nl = clampN(own.x + sx * o2 - c.w / 2, 8, Math.max(8, width - c.w - 8));
                const nt = clampN(own.y + sy * o2 - c.h / 2, stageT, Math.max(stageT, stageB - c.h));
                if (!hitsBelt(nl, nt)) {
                  left = nl;
                  top = nt;
                  found = true;
                  break;
                }
              }
              if (found) break;
            }
          }
          if (bodyId === 'asteroid' && hitsBelt(left, top)) {
            // The belt name has no room to slide around; tuck it inward to
            // the clean side of the arc if a size tag drifts into it.
            const base = Math.atan2(uy, ux);
            let found = false;
            for (const extra of [0, 0.6, 1.2, 1.8]) {
              for (const d of [0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, Math.PI]) {
                const a = base + d;
                const sx = Math.cos(a);
                const sy = Math.sin(a);
                const sup = (c.w / 2) * Math.abs(sx) + (c.h / 2) * Math.abs(sy);
                const o2 = own.r + 12 + extra * (own.r + sup) + sup;
                const nl = clampN(own.x + sx * o2 - c.w / 2, 8, Math.max(8, width - c.w - 8));
                const nt = clampN(own.y + sy * o2 - c.h / 2, stageT, Math.max(stageT, stageB - c.h));
                if (!hitsBelt(nl, nt)) {
                  left = nl;
                  top = nt;
                  found = true;
                  break;
                }
              }
              if (found) break;
            }
          }
          capPos.set(c.i, { left, top });
        } else {
          // Shared bodies (Gemini x4, DeepSeek x2) get a tidy grid placed
          // outward from the icon: 2x2 for Gemini, a 2-row stack for DeepSeek.
          const cols = idxs.length >= 4 ? 2 : 1;
          const rows = Math.ceil(idxs.length / cols);
          // Cells must cover the widest line plus a real gap between columns
          // and rows, otherwise a tall wrapped caption can spill into the next
          // column of the grid.
          const cellW = Math.max(...idxs.map((i) => captions[i].w)) + 20;
          const cellH = Math.max(...idxs.map((i) => captions[i].h)) + 14;
          const halfW = (cols * cellW) / 2;
          const halfH = (rows * cellH) / 2;
          const support = halfW * Math.abs(dx) + halfH * Math.abs(dy);
          const off = own.r + 16 + support;
          // Clamp the whole grid, not each caption, so rows and columns stay
          // rigid and can never collapse onto each other near a stage edge.
          const gcx = clampN(
            own.x + dx * off,
            8 + halfW,
            Math.max(8 + halfW, width - 8 - halfW),
          );
          let gcy = clampN(
            own.y + dy * off,
            stageT + halfH,
            Math.max(stageT + halfH, stageB - halfH),
          );
          // The grid must also stay clear of the body names (Gemini's own
          // name and neighbours) when zoomed in and the text grows. Slide the
          // whole grid vertically to the nearest clear lane; its rows stay rigid.
          const gridBox = (cy: number) => {
            const bx = gcx;
            const by = cy;
            const l = bx - halfW;
            const r = bx + halfW;
            const t = by - halfH;
            const b = by + halfH;
            const hitAny = (x: number, y: number, hw: number, hh: number) =>
              l < x + hw + 4 && r > x - hw - 4 && t < y + hh + 4 && b > y - hh - 4;
            for (const p of placed) {
              if (p.show && hitAny(p.x, p.y, p.hw, p.hh)) return true;
            }
            for (const q of qwenFoot) {
              // The belt's own icons (this grid belongs to Gemini or
              // DeepSeek) should not sit under the grid either.
              if (hitAny(q.x, q.y, q.r, q.r)) return true;
            }
            for (const q of tagPlaced) {
              if (hitAny(q.x, q.y, q.el.offsetWidth / 2, q.el.offsetHeight / 2)) return true;
            }
            for (const [oi, op] of capPos) {
              const oc = captions[oi];
              if (
                l < op.left + oc.w + 6 &&
                r + 6 > op.left &&
                t < op.top + oc.h + 5 &&
                b + 5 > op.top
              )
                return true;
            }
            return false;
          };
          if (gridBox(gcy)) {
            const lo = stageT + halfH + 2;
            const hi = Math.max(lo, stageB - halfH - 2);
            const step = 6;
            let best: number | null = null;
            for (let d = step; d <= hi - lo; d += step) {
              if (gcy - d >= lo && !gridBox(gcy - d)) {
                best = gcy - d;
                break;
              }
              if (gcy + d <= hi && !gridBox(gcy + d)) {
                best = gcy + d;
                break;
              }
            }
            if (best !== null) gcy = best;
          }
          // Lay the grid out, then verify no two cells overlap (wrapped captions
          // can be taller or wider than the measured cell). Grow the cell
          // spacing until every pair is clear.
          let cw = cellW;
          let ch = cellH;
          let hw2 = halfW;
          let hh2 = halfH;
          let cx2 = gcx;
          let cy2 = gcy;
          for (let attempt = 0; attempt < 4; attempt++) {
            let clash = false;
            const boxes: Array<[number, number, number, number]> = [];
            for (let k = 0; k < idxs.length; k++) {
              const c = captions[idxs[k]];
              const col = k % cols;
              const row = Math.floor(k / cols);
              const left = cx2 + (col - (cols - 1) / 2) * cw - c.w / 2;
              const top = cy2 + (row - (rows - 1) / 2) * ch - c.h / 2;
              boxes.push([left, top, left + c.w, top + c.h]);
            }
            for (let a = 0; a < boxes.length && !clash; a++) {
              for (let b = a + 1; b < boxes.length; b++) {
                const A = boxes[a];
                const B = boxes[b];
                if (A[0] < B[2] + 4 && A[2] + 4 > B[0] && A[1] < B[3] + 4 && A[3] + 4 > B[1]) {
                  clash = true;
                  break;
                }
              }
            }
            if (!clash) break;
            cw += 8;
            ch += 8;
            hw2 = (cols * cw) / 2;
            hh2 = (rows * ch) / 2;
            cx2 = clampN(own.x + dx * (own.r + 16 + hw2 * Math.abs(dx) + hh2 * Math.abs(dy)), 8 + hw2, Math.max(8 + hw2, width - 8 - hw2));
            cy2 = clampN(own.y + dy * (own.r + 16 + hw2 * Math.abs(dx) + hh2 * Math.abs(dy)), stageT + hh2, Math.max(stageT + hh2, stageB - hh2));
          }
          idxs.forEach((ci, k) => {
            const c = captions[ci];
            const col = k % cols;
            const row = Math.floor(k / cols);
            const left = cx2 + (col - (cols - 1) / 2) * cw - c.w / 2;
            const top = cy2 + (row - (rows - 1) / 2) * ch - c.h / 2;
            capPos.set(ci, { left, top });
          });
        }
      }
      // Zoom-driven scale: captions shrink when zoomed out and grow when
      // zoomed in. Their measured boxes (c.w, c.h) already include this because
      // the font size is set from the same zoom value before placement.
      for (const c of captions) {
        const pos = capPos.get(c.i) ?? { left: width / 2 - c.w / 2, top: height / 2 - c.h / 2 };
        capPlaced.push({ c, left: pos.left, top: pos.top, align: 'center', visible: true });
        if (c.el.dataset.align !== 'center') c.el.dataset.align = 'center';
        c.el.style.transform = `translate3d(${pos.left.toFixed(1)}px, ${pos.top.toFixed(1)}px, 0)`;
        c.el.style.opacity = '1';
        c.el.style.pointerEvents = '';
      }
    }

    if (narrow) {
      const fixed: Array<{ x: number; y: number; hw: number; hh: number }> = [];
      if (captionBand.visible) {
        fixed.push({
          x: (captionBand.left + captionBand.right) / 2,
          y: (captionBand.top + captionBand.bottom) / 2,
          hw: (captionBand.right - captionBand.left) / 2 + 6,
          hh: (captionBand.bottom - captionBand.top) / 2 + 6,
        });
      }
      for (let pass = 0; pass < 5; pass++) {
        for (let i = 0; i < placed.length; i++) {
          const a = placed[i];
          if (!a.show) continue;
          for (const b of fixed) {
            const ox = a.hw + b.hw - Math.abs(a.x - b.x);
            const oy = a.hh + b.hh - Math.abs(a.y - b.y);
            if (ox <= 0 || oy <= 0) continue;
            a.y = clampN(
              a.y + (a.y <= b.y ? -(oy + 0.5) : oy + 0.5),
              stageT + a.hh + 2,
              stageB - a.hh - 2,
            );
          }
          for (let j = i + 1; j < placed.length; j++) {
            const b = placed[j];
            if (!b.show) continue;
            const ox = a.hw + b.hw + 8 - Math.abs(a.x - b.x);
            const oy = a.hh + b.hh + 4 - Math.abs(a.y - b.y);
            if (ox <= 0 || oy <= 0) continue;
            const push = oy / 2 + 0.5;
            if (a.y <= b.y) {
              a.y -= push;
              b.y += push;
            } else {
              a.y += push;
              b.y -= push;
            }
            a.y = clampN(a.y, stageT + a.hh + 2, stageB - a.hh - 2);
            b.y = clampN(b.y, stageT + b.hh + 2, stageB - b.hh - 2);
          }
        }
      }
      const hitsFixed = (p: (typeof placed)[number]) =>
        fixed.some(
          (b) => p.hw + b.hw - Math.abs(p.x - b.x) > 1 && p.hh + b.hh - Math.abs(p.y - b.y) > 1,
        );
      for (const p of placed) {
        p.show = p.show && !hitsFixed(p);
        p.l.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        p.l.el.style.opacity = p.show ? '1' : '0';
      }
      // Keep the belt tags out of the way of the stacked labels on narrow screens.
      for (const t of tagPlaced) {
        const tw = t.el.offsetWidth / 2;
        const th = t.el.offsetHeight / 2;
        for (const p of placed) {
          if (!p.show) continue;
          const ox = tw + p.hw + 5 - Math.abs(t.x - p.x);
          const oy = th + p.hh + 4 - Math.abs(t.y - p.y);
          if (ox > 0 && oy > 0) {
            t.y += t.y <= p.y ? -(oy + 0.5) : oy + 0.5;
          }
        }
        t.y = clampN(t.y, stageT + th + 2, stageB - th - 2);
      }
    } else {
      for (const p of placed) {
        p.l.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        p.l.el.style.opacity = p.show ? '1' : '0';
      }
      // The belt name sits in the busy middle of the diagram. If it would
      // land on top of a caption (possible at the closest zoom on a 1280
      // screen), slide it out of the caption's box along y.
      const beltLabel = placed.find((p) => p.l.id === 'asteroid');
      if (beltLabel && beltLabel.show) {
        const labelHitsCaption = (bx: number, by: number) => {
          for (const pc of capPlaced) {
            if (!pc.visible) continue;
            const cx = pc.left + pc.c.w / 2;
            const cy = pc.top + pc.c.h / 2;
            if (
              Math.abs(bx - cx) < beltLabel.hw + pc.c.w / 2 + 6 &&
              Math.abs(by - cy) < beltLabel.hh + pc.c.h / 2 + 5
            )
              return true;
          }
          return false;
        };
        if (labelHitsCaption(beltLabel.x, beltLabel.y)) {
          let guard = 0;
          while (labelHitsCaption(beltLabel.x, beltLabel.y) && guard < 12) {
            beltLabel.y += beltLabel.hh + 8;
            beltLabel.y = clampN(beltLabel.y, stageT + beltLabel.hh + 2, stageB - beltLabel.hh - 2);
            if (labelHitsCaption(beltLabel.x, beltLabel.y)) {
              beltLabel.y -= 2 * (beltLabel.hh + 8);
              beltLabel.y = clampN(beltLabel.y, stageT + beltLabel.hh + 2, stageB - beltLabel.hh - 2);
            }
            guard++;
          }
          beltLabel.l.el.style.transform = `translate3d(${beltLabel.x.toFixed(1)}px, ${beltLabel.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }
      // Keep the Qwen size tags clear of every label, including the other
      // body names. Each tag only moves a few pixels at most; if it would
      // have to travel far, hide it for that frame rather than let it sit
      // on top of a name.
      for (const t of tagPlaced) {
        const tw = t.el.offsetWidth / 2;
        const th = t.el.offsetHeight / 2;
        const startX = t.x;
        const startY = t.y;
        const hitsLabel = (x: number, y: number) => {
          for (const p of placed) {
            if (!p.show) continue;
            if (
              Math.abs(x - p.x) < tw + p.hw + 5 &&
              Math.abs(y - p.y) < th + p.hh + 4
            )
              return true;
          }
          return false;
        };
        // First try small nudges; if the tag would have to move far (or
        // runs into another name), hide it for the frame instead of sitting
        // on top of a label.
        for (let pass = 0; pass < 4; pass++) {
          for (const p of placed) {
            if (!p.show) continue;
            const ox = tw + p.hw + 5 - Math.abs(t.x - p.x);
            const oy = th + p.hh + 4 - Math.abs(t.y - p.y);
            if (ox <= 0 || oy <= 0) continue;
            if (oy <= ox) {
              t.y += t.y <= p.y ? -oy : oy;
            } else {
              t.x += t.x <= p.x ? -ox : ox;
            }
          }
        }
        t.x = clampN(t.x, stageL + tw + 2, stageR - tw - 2);
        t.y = clampN(t.y, stageT + th + 2, stageB - th - 2);
        // Safety net: if a tag is still parked on a label box, slide it the
        // shortest way out (vertical when possible); it should be rare.
        if (hitsLabel(t.x, t.y)) {
          let guard = 0;
          while (hitsLabel(t.x, t.y) && guard < 10) {
            t.y += th + 6;
            t.y = clampN(t.y, stageT + th + 2, stageB - th - 2);
            if (hitsLabel(t.x, t.y)) {
              t.y -= 2 * (th + 6);
              t.y = clampN(t.y, stageT + th + 2, stageB - th - 2);
            }
            guard++;
          }
        }
        void startX;
        void startY;
      }
    }
    if (!narrow) {
      // Final tag-vs-tag pass: keep the seven size labels from touching
      // when the arc is tight.
      for (let pass = 0; pass < 6; pass++) {
        for (let a = 0; a < tagPlaced.length; a++) {
          for (let b = a + 1; b < tagPlaced.length; b++) {
            const A = tagPlaced[a];
            const B = tagPlaced[b];
            if (!A.show || !B.show) continue;
            const aw = A.el.offsetWidth / 2;
            const ah = A.el.offsetHeight / 2;
            const bw = B.el.offsetWidth / 2;
            const bh = B.el.offsetHeight / 2;
            const ox = aw + bw + 5 - Math.abs(A.x - B.x);
            const oy = ah + bh + 4 - Math.abs(A.y - B.y);
            if (ox <= 0 || oy <= 0) continue;
            if (oy <= ox) {
              const d = oy / 2 + 0.5;
              if (A.y <= B.y) {
                A.y -= d;
                B.y += d;
              } else {
                A.y += d;
                B.y -= d;
              }
            } else {
              const d = ox / 2 + 0.5;
              if (A.x <= B.x) {
                A.x -= d;
                B.x += d;
              } else {
                A.x += d;
                B.x -= d;
              }
            }
          }
        }
        for (const t of tagPlaced) {
          const tw = t.el.offsetWidth / 2;
          const th = t.el.offsetHeight / 2;
          t.x = clampN(t.x, stageL + tw + 2, stageR - tw - 2);
          t.y = clampN(t.y, stageT + th + 2, stageB - th - 2);
        }
      }
    }
    for (const t of tagPlaced) {
      t.el.style.transform = `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      t.el.style.opacity = t.show ? '1' : '0';
    }

    // Playhead mark rides the outer revolution ring, or glides to the station
    // the user pinned. It is a plain dot, so it never competes with a caption.
    if (pinEl) {
      const stations = PHASES.length;
      const tA = ((activeIdx + 0.5) / stations) * Math.PI * 2;
      // shortest-arc ease so the pin never unwinds the long way
      const dA = ((tA - pinAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      pinAngle = motion.reduced || Math.abs(dA) < 0.002 ? tA : pinAngle + dA * 0.14;
      const pinR = OUTER_RADIUS + 1.2;
      tmpV.set(
        CENTER_X + Math.cos(pinAngle) * pinR,
        2.6,
        CENTER_Z + Math.sin(pinAngle) * pinR * ORBIT_Z,
      ).project(camera);
      const px = (tmpV.x * 0.5 + 0.5) * width;
      const py = (-tmpV.y * 0.5 + 0.5) * height;
      const showPin = tmpV.z < 1 && px > 30 && px < width - 30 && py > 24 && py < height - 24;
      pinEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
      pinEl.style.opacity = showPin ? '1' : '0';
    }
    // REVOLUTION sits outside the outer ring; ROTATION sits left of the core.
    // Both are decorative and step aside whenever a caption or body name sits
    // on top of them.
    for (const plate of plates) {
      const a = plate.a + (plate.follow ? (time / ORBIT_PERIOD) * Math.PI * 2 : 0);
      tmpV.set(
        CENTER_X + Math.cos(a) * plate.r,
        2.4,
        CENTER_Z + Math.sin(a) * plate.r * ORBIT_Z,
      ).project(camera);
      const px = (tmpV.x * 0.5 + 0.5) * width;
      const py = (-tmpV.y * 0.5 + 0.5) * height;
      let vis =
        tmpV.z < 1 && px > 14 && px < width - 14 && py > stageT && py < stageB;
      if (vis) {
        const pw = (plate.el.offsetWidth || 70) / 2 + 4;
        const ph = (plate.el.offsetHeight || 12) / 2 + 4;
        const hit = (x: number, y: number, hw: number, hh: number) =>
          Math.abs(px - x) < pw + hw && Math.abs(py - y) < ph + hh;
        if (narrow) {
          if (
            captionBand.visible &&
            hit(
              (captionBand.left + captionBand.right) / 2,
              (captionBand.top + captionBand.bottom) / 2,
              (captionBand.right - captionBand.left) / 2,
              (captionBand.bottom - captionBand.top) / 2,
            )
          )
            vis = false;
        } else {
          for (const pc of capPlaced) {
            if (pc.visible && hit(pc.left + pc.c.w / 2, pc.top + pc.c.h / 2, pc.c.w / 2, pc.c.h / 2)) {
              vis = false;
              break;
            }
          }
        }
        if (vis) {
          for (const p of placed) {
            if (p.show && hit(p.x, p.y, p.hw, p.hh)) {
              vis = false;
              break;
            }
          }
        }
      }
      plate.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
      plate.el.style.opacity = vis ? '1' : '0';
    }

    renderer.render(scene, camera);

    // Hover pick every frame: projection of ~7 bodies is cheap, and moving
    // bodies must stay hoverable while the pointer rests on them.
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
    // A drag that started on a body must never pin its phase.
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
      uiObserver?.disconnect();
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
      const R = OUTER_RADIUS + 6;
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        tmpW.set(CENTER_X + Math.cos(a) * R, 2.4, CENTER_Z + Math.sin(a) * R * ORBIT_Z).project(camera);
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
      // Reflect the choice immediately; the pin itself eases there on the
      // following frames.
      applyCaption(index ?? phaseIndex(time));
    },
    qwenTagRects: () =>
      qwenTags.map((t) => {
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
            text: c.text,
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
