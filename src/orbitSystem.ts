// Orbital mechanics and exact spatial choreography for Orbitmodels.
// All positions are pure functions of time so the 3D scene, labels, picking,
// camera framing, and audio layer stay strictly in sync.
import type { MotionState } from './motion';

export type BodyId =
  | 'deepseek'
  | 'gemini'
  | 'claude'
  | 'gpt'
  | 'qwen'
  | 'asteroid'
  | 'satellite';

export type RingId = 'rotation' | 'revolution' | 'deepseek';

export interface OrbitBody {
  id: BodyId;
  label: string;
  blurb: string;
  accent: string;
}

export const BODIES: Record<BodyId, OrbitBody> = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    blurb: 'Sweeps the huge outer comet loop: reclaims the throne, then gets called garbage.',
    accent: '#6fa8ff',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    blurb: 'Stuns everyone on launch day, wakes the internet up, then quietly gets ignored.',
    accent: '#f4b350',
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    blurb: 'Widens its dominant lead once again while the inner GPT rotation keeps spinning.',
    accent: '#e5885e',
  },
  gpt: {
    id: 'gpt',
    label: 'GPT',
    blurb: 'Releases a stunning model, hits compute limits, secretly dumbs down, hastily updates.',
    accent: '#f0e8d8',
  },
  // unslop-ignore: Qwen brand violet, kept inside its logo and belt accents only
  qwen: {
    id: 'qwen',
    label: 'Qwen',
    blurb: '0.5B, 7B, 32B, 72B, 110B, 235B, 397B. Open weights drifting endlessly in every size.',
    accent: '#9d8eff',
  },
  asteroid: {
    id: 'asteroid',
    label: 'Qwen Asteroid Belt',
    blurb: 'An endless open-weight stream from 0.5B pocket models up to 397B flagships.',
    accent: '#9d8eff',
  },
  satellite: {
    id: 'satellite',
    label: 'Grok Observation Satellite',
    blurb: 'Keeps watch over the entire model race. @Grok is this true?',
    accent: '#e8e4da',
  },
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface StationDef {
  id: string;
  ring: RingId;
  body: BodyId;
  /** Angle along its ring (radians, 0 = +X right, -PI/2 = -Z top, +PI/2 = +Z bottom). */
  angle: number;
  /** Single-line plain text (for tooltips, accessibility, verification). */
  title: string;
  /** Explicit multi-line formatting matching the original meme's visual rhythm. */
  lines: readonly string[];
  /** World anchor for the text label. */
  textPos: Vec3;
  /** Optional static landmark icon on the ring (e.g. OpenAI x3, Claude, Gemini x2, DeepSeek x2). */
  landmark?: {
    icon: 'openai' | 'claude' | 'gemini' | 'deepseek';
    pos: Vec3;
    scale: number;
  };
  /** Visual emphasis tier. */
  size: 'inner' | 'mid' | 'outer';
}

// ---------------------------------------------------------------------------
// Geometry: faithful asymmetric layout matching the meme's exact topology
// ---------------------------------------------------------------------------

/** Left-center focal hub shared by the Rotation (inner) and Revolution (middle) rings. */
export const HUB_X = -40;
export const HUB_Z = 2;

export const ROTATION_RADIUS = 25;
export const REVOLUTION_RADIUS = 64;

/** Wide eccentric outer ellipse for the DeepSeek comet, enclosing everything. */
export const DEEPSEEK_CX = 10;
export const DEEPSEEK_CZ = 2;
export const DEEPSEEK_RX = 144;
export const DEEPSEEK_RZ = 90;

/** Backwards-compatible aliases for any inspection helper. */
export const CENTER_X = 0;
export const CENTER_Z = 2;
export const OUTER_RADIUS = DEEPSEEK_RX;
export const INNER_RADIUS = REVOLUTION_RADIUS;
export const ORBIT_Z = DEEPSEEK_RZ / DEEPSEEK_RX;

/** Independent Keplerian orbital periods (seconds per clockwise revolution). */
export const ROTATION_PERIOD = 24;
export const REVOLUTION_PERIOD = 44;
export const DEEPSEEK_PERIOD = 68;
export const ORBIT_PERIOD = DEEPSEEK_PERIOD;

/** Camera defaults and bounds. */
export const CAMERA_FOV = 38;
export const HOME_ELEV = 1.22; // ~70 deg: crisp top-down map with natural 3D depth
export const MIN_ELEV = 0.14; // ~8 deg: dramatic low near-horizon view
export const HELIX_MIN_ELEV = -0.35; // allow looking slightly upward at the climbing helix
export const MAX_ELEV = 1.48; // ~85 deg: nearly straight down, never hits gimbal pole
export const ZOOM_BASE = 2.8; // depth -1..1 scales distance by 0.36x..2.8x
export const PAN_LIMIT = 96; // generous pan across the full widescreen system

export function homeYaw(vp: { width: number; height: number }): number {
  return vp.width >= vp.height * 0.9 ? 0 : Math.PI / 2;
}

const TAU = Math.PI * 2;

export function wrap01(v: number): number {
  return ((v % 1) + 1) % 1;
}

export function angularDiff(a: number, b: number): number {
  return ((((a - b + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

/** Point on the inner Rotation ring at angle `a` (clockwise as `a` increases). */
export function rotationPoint(a: number, y = 1.6, radius = ROTATION_RADIUS): Vec3 {
  return {
    x: HUB_X + Math.cos(a) * radius,
    y,
    z: HUB_Z + Math.sin(a) * radius,
  };
}

/** Point on the middle Revolution ring at angle `a`. */
export function revolutionPoint(a: number, y = 1.6, radius = REVOLUTION_RADIUS): Vec3 {
  return {
    x: HUB_X + Math.cos(a) * radius,
    y,
    z: HUB_Z + Math.sin(a) * radius,
  };
}

/** Point on the outer eccentric DeepSeek comet ellipse at angle `a`. */
export function deepseekPoint(a: number, y = 2.4, scale = 1): Vec3 {
  return {
    x: DEEPSEEK_CX + Math.cos(a) * DEEPSEEK_RX * scale,
    y,
    z: DEEPSEEK_CZ + Math.sin(a) * DEEPSEEK_RZ * scale,
  };
}

// ---------------------------------------------------------------------------
// All 10 stations from the original meme (4 Rotation + 4 Revolution + 2 DeepSeek)
// ---------------------------------------------------------------------------

export const STATIONS: readonly StationDef[] = [
  // ---- Inner ring: Rotation (4 stations)
  {
    id: 'gpt-release',
    ring: 'rotation',
    body: 'gpt',
    angle: -Math.PI / 2,
    title: 'GPT releases stunning new model',
    lines: ['GPT releases', 'stunning new model'],
    textPos: { x: HUB_X, y: 0.5, z: HUB_Z - 14.2 },
    landmark: { icon: 'openai', pos: rotationPoint(-Math.PI / 2, 1.5), scale: 8.6 },
    size: 'inner',
  },
  {
    id: 'gpt-limits',
    ring: 'rotation',
    body: 'gpt',
    angle: 0,
    title: "GPT's compute hits limits, secretly dumbs down",
    lines: ["GPT's compute hits", 'limits, secretly', 'dumbs down'],
    textPos: { x: HUB_X + 24.5, y: 0.5, z: HUB_Z + 12.2 },
    landmark: { icon: 'openai', pos: rotationPoint(0, 1.5), scale: 8.6 },
    size: 'inner',
  },
  {
    id: 'claude-lead',
    ring: 'rotation',
    body: 'claude',
    angle: Math.PI / 2,
    title: 'Claude widens its dominant lead once again',
    lines: ['Claude widens its', 'dominant lead once again'],
    textPos: { x: HUB_X, y: 0.5, z: HUB_Z + 36.2 },
    landmark: { icon: 'claude', pos: rotationPoint(Math.PI / 2, 1.5), scale: 9.8 },
    size: 'inner',
  },
  {
    id: 'gpt-mocked',
    ring: 'rotation',
    body: 'gpt',
    angle: Math.PI,
    title: 'GPT hastily updates model, widely mocked',
    lines: ['GPT hastily updates', 'model, widely mocked'],
    textPos: { x: HUB_X - 24.5, y: 0.5, z: HUB_Z + 11.4 },
    landmark: { icon: 'openai', pos: rotationPoint(Math.PI, 1.5), scale: 8.6 },
    size: 'inner',
  },

  // ---- Middle ring: Revolution (4 Gemini / Google stations)
  {
    id: 'gemini-stuns',
    ring: 'revolution',
    body: 'gemini',
    angle: -Math.PI / 2,
    title: 'Gemini releases new model, stunning everyone',
    lines: ['Gemini releases new model,', 'stunning everyone'],
    textPos: { x: HUB_X, y: 0.5, z: HUB_Z - 51.5 },
    landmark: { icon: 'gemini', pos: revolutionPoint(-Math.PI / 2, 1.6), scale: 10.6 },
    size: 'mid',
  },
  {
    id: 'google-woke',
    ring: 'revolution',
    body: 'gemini',
    angle: 0,
    title: 'The internet cheers: Google finally woke up!',
    lines: ['The internet cheers:', 'Google finally', 'woke up!'],
    textPos: { x: HUB_X + 64, y: 0.5, z: HUB_Z + 1 },
    size: 'mid',
  },
  {
    id: 'gemini-ignored',
    ring: 'revolution',
    body: 'gemini',
    angle: Math.PI / 2,
    title: 'Gemini gradually gets ignored',
    lines: ['Gemini gradually gets ignored'],
    textPos: { x: HUB_X, y: 0.5, z: HUB_Z + 74.5 },
    landmark: { icon: 'gemini', pos: revolutionPoint(Math.PI / 2, 1.6), scale: 9.6 },
    size: 'mid',
  },
  {
    id: 'google-doing',
    ring: 'revolution',
    body: 'gemini',
    angle: Math.PI,
    title: 'The internet wonders: what is Google actually doing?',
    lines: ['The internet wonders:', 'what is Google', 'actually doing?'],
    textPos: { x: HUB_X - 64, y: 0.5, z: HUB_Z + 1 },
    size: 'mid',
  },

  // ---- Outer eccentric ellipse: DeepSeek comet (2 opposing stations)
  {
    id: 'deepseek-throne',
    ring: 'deepseek',
    body: 'deepseek',
    angle: -2.08,
    title: 'DeepSeek reclaims the throne!',
    lines: ['DeepSeek reclaims the throne!'],
    textPos: { x: -24, y: 0.6, z: -87.5 },
    landmark: { icon: 'deepseek', pos: deepseekPoint(-2.22, 2.2), scale: 11.4 },
    size: 'outer',
  },
  {
    id: 'deepseek-garbage',
    ring: 'deepseek',
    body: 'deepseek',
    angle: 0.06,
    title: 'DeepSeek is garbage!',
    lines: ['DeepSeek is garbage!'],
    textPos: { x: 146, y: 0.6, z: 12.5 },
    landmark: { icon: 'deepseek', pos: deepseekPoint(-0.08, 2.2), scale: 10.6 },
    size: 'outer',
  },
] as const;

export const PHASES = STATIONS;

/** Red "You are here" map pin sitting between GPT release and GPT compute limits. */
export const YOU_ARE_HERE_POS: Vec3 = rotationPoint(-0.78, 2.4, ROTATION_RADIUS + 4.5);

// ---------------------------------------------------------------------------
// Live orbiting bodies (Keplerian multi-speed motion)
// ---------------------------------------------------------------------------

/** Inner GPT orbiter angle (fast inner rotation, starts near top-right). */
export function gptAngle(time: number): number {
  return -Math.PI / 2 + 0.35 + (time / ROTATION_PERIOD) * TAU;
}

export function gptPosition(time: number): Vec3 {
  const a = gptAngle(time);
  return {
    x: HUB_X + Math.cos(a) * ROTATION_RADIUS,
    y: 2.8 + Math.sin(a * 2) * 0.4,
    z: HUB_Z + Math.sin(a) * ROTATION_RADIUS,
  };
}

/** Claude orbits the exact same inner Rotation ring opposite GPT. */
export function claudeAngle(time: number): number {
  return gptAngle(time) + Math.PI;
}

export function claudePosition(time: number): Vec3 {
  const a = claudeAngle(time);
  return {
    x: HUB_X + Math.cos(a) * ROTATION_RADIUS,
    y: 2.6 + Math.cos(a * 2) * 0.35,
    z: HUB_Z + Math.sin(a) * ROTATION_RADIUS,
  };
}

/** Gemini orbits the middle Revolution ring clockwise. */
export function geminiAngle(time: number): number {
  return -Math.PI / 2 + 0.25 + (time / REVOLUTION_PERIOD) * TAU;
}

export function geminiOuterPosition(time: number): Vec3 {
  const a = geminiAngle(time);
  return {
    x: HUB_X + Math.cos(a) * REVOLUTION_RADIUS,
    y: 2.8 + Math.sin(a * 2) * 0.5,
    z: HUB_Z + Math.sin(a) * REVOLUTION_RADIUS,
  };
}

/** Brightness factor 0..1 for Gemini: blazes at top ("stunning"), dims at bottom ("ignored"). */
export function geminiLuminance(time: number): number {
  const a = geminiAngle(time);
  // -sin(a) is +1 at top (-PI/2) and -1 at bottom (+PI/2)
  return 0.55 + 0.45 * -Math.sin(a);
}

/**
 * DeepSeek comet angle along the eccentric outer ellipse.
 * Subtle Keplerian speed: moves briskly near perihelion (reclaiming the throne)
 * and lingers slightly longer out at aphelion (garbage).
 */
export function deepseekAngle(time: number): number {
  const mean = -2.18 + (time / DEEPSEEK_PERIOD) * TAU;
  return mean + 0.14 * Math.sin(mean + 2.18);
}

export function outerPosition(time: number): Vec3 {
  const a = deepseekAngle(time);
  return {
    x: DEEPSEEK_CX + Math.cos(a) * DEEPSEEK_RX,
    y: 3.4 + Math.sin(a) * 0.7,
    z: DEEPSEEK_CZ + Math.sin(a) * DEEPSEEK_RZ,
  };
}

/** Grok Observation Satellite: top-right vantage point with gentle Lissajous station-keeping drift. */
export const SATELLITE_HOME: Vec3 = { x: 68, y: 8.5, z: -45 };

export function satellitePosition(time: number): Vec3 {
  return {
    x: SATELLITE_HOME.x + Math.cos(time * 0.22) * 2.4,
    y: SATELLITE_HOME.y + Math.sin(time * 0.37) * 1.1,
    z: SATELLITE_HOME.z + Math.sin(time * 0.19) * 1.8,
  };
}

// ---------------------------------------------------------------------------
// Qwen Asteroid Belt: sweeping diagonal open-weight stream (0.5B -> 397B)
// ---------------------------------------------------------------------------

export const QWEN_MODELS = [
  { size: '0.5B', scale: 4.4 },
  { size: '7B', scale: 5.4 },
  { size: '32B', scale: 6.5 },
  { size: '72B', scale: 7.6 },
  { size: '110B', scale: 8.6 },
  { size: '235B', scale: 9.6 },
  { size: '397B', scale: 10.8 },
] as const;

export const QWEN_COUNT = QWEN_MODELS.length;

/**
 * Quadratic Bezier spine for the Qwen Asteroid Belt, arcing gently from
 * lower-middle-right up toward upper-right between Revolution and DeepSeek.
 */
const BELT_P0 = { x: 22, z: 65 };
const BELT_P1 = { x: 72, z: 27 };
const BELT_P2 = { x: 114, z: -23 };

export function beltCurvePoint(u: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } {
  const t = Math.max(-0.08, Math.min(1.08, u));
  const mt = 1 - t;
  const x = mt * mt * BELT_P0.x + 2 * mt * t * BELT_P1.x + t * t * BELT_P2.x;
  const z = mt * mt * BELT_P0.z + 2 * mt * t * BELT_P1.z + t * t * BELT_P2.z;
  const dx = 2 * mt * (BELT_P1.x - BELT_P0.x) + 2 * t * (BELT_P2.x - BELT_P1.x);
  const dz = 2 * mt * (BELT_P1.z - BELT_P0.z) + 2 * t * (BELT_P2.z - BELT_P1.z);
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  // Lower-right outward normal (points toward +X, +Z)
  const nx = -tz;
  const nz = tx;
  return { x, z, tx, tz, nx, nz };
}

export function qwenPosition(which: number, time: number): Vec3 {
  const baseU = 0.05 + (which / (QWEN_COUNT - 1)) * 0.9;
  const drift = Math.sin(time * 0.24 + which * 0.95) * 0.012;
  const sway = Math.cos(time * 0.31 + which * 1.4) * 1.1;
  const pt = beltCurvePoint(baseU + drift);
  return {
    x: pt.x + pt.nx * sway,
    y: 1.8 + Math.sin(time * 0.45 + which * 0.8) * 0.65,
    z: pt.z + pt.nz * sway,
  };
}

/** Label anchor for "Qwen Asteroid Belt" right below-right of the diagonal stream. */
export function beltPosition(_time: number): Vec3 {
  return { x: 82, y: 0.8, z: 50 };
}

/** Center of the belt spine for hover picking. */
export function beltMidPosition(time: number): Vec3 {
  return qwenPosition(3, time);
}

/** Active station index for any given ring, based on the live orbiter's proximity. */
export function stationProximity(station: StationDef, time: number): number {
  let liveAngle: number;
  if (station.ring === 'rotation') {
    liveAngle = station.body === 'claude' ? claudeAngle(time) : gptAngle(time);
  } else if (station.ring === 'revolution') {
    liveAngle = geminiAngle(time);
  } else {
    liveAngle = deepseekAngle(time);
  }
  const d = Math.abs(angularDiff(liveAngle, station.angle));
  // Smooth bell curve: 1 when orbiter passes right through, 0 when > 0.85 rad away
  return Math.max(0, 1 - d / 0.9);
}

/** Dominant phase index (used for the compact mobile readout and pin defaults). */
export function phaseIndex(time: number): number {
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < STATIONS.length; i++) {
    const p = stationProximity(STATIONS[i], time);
    if (p > bestScore) {
      bestScore = p;
      best = i;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Exact Perspective Framing (frames the asymmetric diagram cleanly in the stage)
// ---------------------------------------------------------------------------

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  lx: number;
  ly: number;
  lz: number;
  dist: number;
  homeDist: number;
  yaw: number;
  elev: number;
  lensX: number;
  lensY: number;
}

export interface CameraViewport {
  width: number;
  height: number;
  stageX: number;
  stageY: number;
  stageHalfW: number;
  stageHalfH: number;
  compact?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Sample points covering the entire outer DeepSeek ellipse + its outer text
 * captions ("DeepSeek reclaims the throne!", "DeepSeek is garbage!").
 * Coordinates are relative to the diagram center (DEEPSEEK_CX, 1.2, DEEPSEEK_CZ).
 */
const FIT_CENTER_X = DEEPSEEK_CX;
const FIT_CENTER_Z = DEEPSEEK_CZ;

const FIT_SAMPLES: ReadonlyArray<readonly [number, number, number]> = (() => {
  const pts: Array<[number, number, number]> = [];
  const rx = DEEPSEEK_RX + 12;
  const rz = DEEPSEEK_RZ + 10;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU;
    pts.push([Math.cos(a) * rx, 1.5, Math.sin(a) * rz]);
  }
  // Include far-right text ("DeepSeek is garbage!") and top text margins
  pts.push([166 - FIT_CENTER_X, 1.0, 14 - FIT_CENTER_Z]);
  pts.push([-136 - FIT_CENTER_X, 1.0, 2 - FIT_CENTER_Z]);
  pts.push([-24 - FIT_CENTER_X, 1.0, -94 - FIT_CENTER_Z]);
  pts.push([10 - FIT_CENTER_X, 1.0, 96 - FIT_CENTER_Z]);
  return pts;
})();

function viewBasis(yaw: number, elev: number) {
  const ce = Math.cos(elev);
  const se = Math.sin(elev);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return {
    dir: [sy * ce, se, cy * ce] as const,
    right: [cy, 0, -sy] as const,
    up: [-sy * se, ce, -cy * se] as const,
  };
}

function frameOrbit(yaw: number, elev: number, vp: CameraViewport) {
  const focal = vp.height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const { dir, right, up } = viewBasis(yaw, elev);
  const allowW = Math.max(64, vp.stageHalfW - (vp.compact ? 8 : 14));
  const allowH = Math.max(64, vp.stageHalfH - (vp.compact ? 12 : 12));
  let dist = 1;
  for (const v of FIT_SAMPLES) {
    const dv = dir[0] * v[0] + dir[1] * v[1] + dir[2] * v[2];
    const rv = right[0] * v[0] + right[1] * v[1] + right[2] * v[2];
    const uv = up[0] * v[0] + up[1] * v[1] + up[2] * v[2];
    dist = Math.max(
      dist,
      dv + (focal * Math.abs(rv)) / allowW,
      dv + (focal * Math.abs(uv)) / allowH,
    );
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of FIT_SAMPLES) {
    const dv = dir[0] * v[0] + dir[1] * v[1] + dir[2] * v[2];
    const depth = Math.max(1, dist - dv);
    const px = (focal * (right[0] * v[0] + right[1] * v[1] + right[2] * v[2])) / depth;
    const py = (-focal * (up[0] * v[0] + up[1] * v[1] + up[2] * v[2])) / depth;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return {
    dist,
    lensX: vp.width / 2 - vp.stageX + (minX + maxX) / 2,
    lensY: vp.height / 2 - vp.stageY + (minY + maxY) / 2,
  };
}

let cachedFitKey = '';
let cachedFit = { dist: 420, lensX: 0, lensY: 0 };

function cachedFrameOrbit(vp: CameraViewport) {
  const key = `${vp.width}|${vp.height}|${vp.stageX}|${vp.stageY}|${vp.stageHalfW}|${vp.stageHalfH}|${vp.compact ? 1 : 0}`;
  if (key !== cachedFitKey) {
    cachedFitKey = key;
    cachedFit = frameOrbit(homeYaw(vp), HOME_ELEV, vp);
  }
  return cachedFit;
}

export function cameraFitDistance(vp: CameraViewport): number {
  return cachedFrameOrbit(vp).dist;
}

export function cameraPose(_time: number, motion: MotionState, vp: CameraViewport): CameraPose {
  const focal = vp.height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const yaw = motion.yaw;
  const minElev = motion.mode === 'helix' ? HELIX_MIN_ELEV : MIN_ELEV;
  const elev = clamp(motion.elevation, minElev, MAX_ELEV);

  const fit = cachedFrameOrbit(vp);
  const dist = fit.dist * Math.pow(ZOOM_BASE, motion.depth);

  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const ce = Math.cos(elev);
  const se = Math.sin(elev);

  const tx = FIT_CENTER_X + cy * motion.panX - sy * motion.panY;
  const ty = motion.mode === 'helix' ? 4.0 : 1.2;
  const tz = FIT_CENTER_Z - sy * motion.panX - cy * motion.panY;

  motion.worldPerPx = dist / focal;

  return {
    x: tx + sy * ce * dist,
    y: ty + se * dist,
    z: tz + cy * ce * dist,
    lx: tx,
    ly: ty,
    lz: tz,
    dist,
    homeDist: fit.dist,
    yaw,
    elev,
    lensX: fit.lensX,
    lensY: fit.lensY,
  };
}
