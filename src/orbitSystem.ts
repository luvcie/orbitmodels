// Orbital mechanics for the model diagram: a calm, slow two-body choreography.
// Positions are pure functions of time so the whole system can be evaluated at
// any phase for the playhead, labels, hit-testing and the audio layer.
import type { MotionState } from './motion';

export type BodyId =
  | 'deepseek'
  | 'gemini'
  | 'claude'
  | 'gpt'
  | 'qwen'
  | 'asteroid'
  | 'satellite';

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
    blurb: 'Reclaims the throne. Is called garbage. Repeat.',
    accent: '#86a6ff',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    blurb: 'Stuns everyone with one launch, then fades to a line item.',
    accent: '#f2b35f',
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    blurb: 'Quietly widens the lead while the rotation spins.',
    accent: '#e0855f',
  },
  gpt: {
    id: 'gpt',
    label: 'GPT',
    blurb: 'The inner rotation: release, mockery, compute limits, dumbing down.',
    accent: '#efe7d6',
  },
  // unslop-ignore: Qwen brand violet, kept inside its logo and belt cubes only
  qwen: {
    id: 'qwen',
    label: 'Qwen',
    blurb: '0.5B, 7B, 32B, 72B, 235B, 397B. The belt keeps drifting.',
    accent: '#b0a2ff',
  },
  asteroid: {
    id: 'asteroid',
    label: 'Qwen Asteroid Belt',
    blurb: 'Open weights in slow orbit. Every size, all at once.',
    accent: '#b0a2ff',
  },
  satellite: {
    id: 'satellite',
    label: 'Grok Observation Satellite',
    blurb: 'Watches the whole system. @Grok is this true?',
    accent: '#efe7d6',
  },
};

export const PHASES = [
  { id: 'p1', short: 'GPT releases', title: 'GPT releases a stunning new model' },
  {
    id: 'p2',
    short: 'Gemini stuns everyone',
    title: 'Gemini releases a new model, stunning everyone',
  },
  {
    id: 'p3',
    short: 'What is Google doing?',
    title: 'The internet wonders: what is Google actually doing?',
  },
  {
    id: 'p4',
    short: 'Google wakes up',
    title: 'The internet cheers: Google finally woke up!',
  },
  {
    id: 'p5',
    short: 'Claude takes the lead',
    title: 'Claude widens its dominant lead once again',
  },
  { id: 'p6', short: 'Gemini fades out', title: 'Gemini gradually gets ignored' },
  { id: 'p7', short: 'DeepSeek returns', title: 'DeepSeek reclaims the throne!' },
  { id: 'p8', short: 'DeepSeek is garbage', title: 'DeepSeek is garbage!' },
] as const;

export type PhaseId = (typeof PHASES)[number]['id'];

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

export const CENTER_X = 44;
export const CENTER_Z = -30;

export const OUTER_RADIUS = 76;
export const INNER_RADIUS = 56;
export const ROTATION_RADIUS = 16;

/** Depth/width ratio of the orbital plane. Close to a circle seen from above. */
export const ORBIT_Z = 0.82;

/** Camera: top-down home pose and the range the orbit drag can reach. */
export const CAMERA_FOV = 40;
export const HOME_ELEV = 1.115; // ~64 deg: a readable top-down cycle map
export const MIN_ELEV = 0.14; // ~8 deg: low, near-horizon view
export const MAX_ELEV = 1.45; // ~83 deg: almost straight down, never at the pole
export const ZOOM_BASE = 2.6; // depth -1..1 scales the camera distance by 0.38..2.6
export const PAN_LIMIT = 42; // world units the camera target can be pushed

/** Azimuth of the home view: landscape uses the wide axis, portrait the tall one. */
export function homeYaw(vp: { width: number; height: number }): number {
  return vp.width > vp.height ? 0 : Math.PI / 2;
}

/** Slow orbit: one full revolution every ~64 seconds. */
export const ORBIT_PERIOD = 64;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const TAU = Math.PI * 2;

export function wrap01(v: number): number {
  return ((v % 1) + 1) % 1;
}

/** Smooth ease for the subtle breathing of the outer orbit. */
function breath(t: number): number {
  return 1 + 0.012 * Math.sin(t * 0.05);
}

/** Angle travelled along the main cycle at `time` (radians). */
export function cycleAngle(time: number): number {
  return (time / ORBIT_PERIOD) * TAU;
}

export function outerPosition(time: number): Vec3 {
  const a = cycleAngle(time);
  const r = OUTER_RADIUS * breath(time);
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 2.4,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

export function geminiOuterPosition(time: number): Vec3 {
  const a = -Math.PI / 2 - 0.15 + cycleAngle(time);
  const r = INNER_RADIUS;
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 1.2,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

/** Qwen models sit in a belt arc trailing the DeepSeek orbit. */
export const QWEN_MODELS = [
  { size: '0.5B', scale: 3.6 },
  { size: '7B', scale: 4.4 },
  { size: '32B', scale: 5.2 },
  { size: '72B', scale: 6.0 },
  { size: '110B', scale: 6.8 },
  { size: '235B', scale: 7.6 },
  { size: '397B', scale: 8.4 },
] as const;

export const QWEN_COUNT = QWEN_MODELS.length;

/** Arc offset along the belt (radians) from the anchor at 1.0 rad. */
const QWEN_ARCS = [0.9, 0.66, 0.42, 0.18, -0.06, -0.3, -0.54];

export function qwenPosition(which: number, time: number): Vec3 {
  const a = 1.0 + cycleAngle(time);
  const arc = QWEN_ARCS[which] ?? 0;
  const r = 38.5 - which * 0.15;
  const phase = a + arc;
  return {
    x: CENTER_X + Math.cos(phase) * r,
    y: 1.0 + which * 0.2,
    z: CENTER_Z + Math.sin(phase) * r * ORBIT_Z,
  };
}

/** Centre of the belt arc: the mean angle of the Qwen models. */
export function beltPosition(time: number): Vec3 {
  const a = 1.0 + cycleAngle(time) - 0.02;
  const r = 37.2;
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 2.0,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

export function satellitePosition(time: number): Vec3 {
  const a = -0.45 + cycleAngle(time);
  const r = 62;
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 8.0 + Math.sin(time * 0.17) * 0.8,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

/** GPT orbits the "Rotation" centre in a tight ring. */
export function gptPosition(time: number): Vec3 {
  const a = -1.15 + cycleAngle(time);
  const r = ROTATION_RADIUS;
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 2.2 + Math.sin(a * 2) * 0.6,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

/** Claude rides the same Rotation ring as GPT, opposite it on the circle. */
export function claudePosition(time: number): Vec3 {
  const a = Math.PI / 2 + 1.0 + cycleAngle(time);
  const r = ROTATION_RADIUS;
  return {
    x: CENTER_X + Math.cos(a) * r,
    y: 1.8,
    z: CENTER_Z + Math.sin(a) * r * ORBIT_Z,
  };
}

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  lx: number;
  ly: number;
  lz: number;
  /** Camera-to-target distance. */
  dist: number;
  /** Orbit angles used for this pose. */
  yaw: number;
  elev: number;
  /** Fixed lens shift for camera.setViewOffset: frames the stage. */
  lensX: number;
  lensY: number;
}

/** Viewport and the free stage area (CSS px) the diagram is framed inside. */
export interface CameraViewport {
  width: number;
  height: number;
  stageX: number;
  stageY: number;
  stageHalfW: number;
  stageHalfH: number;
  /** Narrow layout: station captions collapse to one line under the diagram. */
  compact?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Sample points of everything drawn on the orbital plane, relative to the
 * orbit centre (y is measured from the camera target height of 1.2).
 * Outer ring + astrolabe ticks, the tops of outer-ring icons, satellite orbit.
 */
const FIT_SAMPLES: ReadonlyArray<readonly [number, number, number]> = (() => {
  const pts: Array<[number, number, number]> = [];
  const ring = OUTER_RADIUS + 9;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pts.push([ca * ring, 1.2, sa * ring * ORBIT_Z]);
    pts.push([ca * OUTER_RADIUS, 6.6, sa * OUTER_RADIUS * ORBIT_Z]);
    pts.push([ca * 60, 9.4, sa * 60 * ORBIT_Z]);
  }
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

/**
 * Exact perspective framing for a top-down orbit at (yaw, elev).
 * Solves the smallest camera distance that keeps the projected system inside
 * the free stage (with room for the station captions that ring it), then
 * returns the lens shift that centres the system's projected bounding box on
 * the stage. The shift is an off-axis projection, so the stage stays the
 * centre of perspective.
 */
function frameOrbit(yaw: number, elev: number, vp: CameraViewport) {
  const focal = vp.height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const { dir, right, up } = viewBasis(yaw, elev);
  // Desktop captions sit outside the ring; touch layouts show one caption
  // under the diagram instead, so the ring may use almost the full width.
  const allowW = Math.max(48, vp.stageHalfW - (vp.compact ? 14 : 150));
  const allowH = Math.max(48, vp.stageHalfH - (vp.compact ? 18 : 100));
  let dist = 1;
  for (const v of FIT_SAMPLES) {
    const dv = dir[0] * v[0] + dir[1] * v[1] + dir[2] * v[2];
    const rv = right[0] * v[0] + right[1] * v[1] + right[2] * v[2];
    const uv = up[0] * v[0] + up[1] * v[1] + up[2] * v[2];
    dist = Math.max(dist, dv + (focal * Math.abs(rv)) / allowW, dv + (focal * Math.abs(uv)) / allowH);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of FIT_SAMPLES) {
    const dv = dir[0] * v[0] + dir[1] * v[1] + dir[2] * v[2];
    const depth = Math.max(1, dist - dv);
    // Screen y grows downward: a positive up-axis offset is higher on screen.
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

/** Distance at which the home view fits the orbit system into the free stage. */
export function cameraFitDistance(vp: CameraViewport): number {
  return frameOrbit(homeYaw(vp), HOME_ELEV, vp).dist;
}

export function cameraPose(_time: number, motion: MotionState, vp: CameraViewport): CameraPose {
  const focal = vp.height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const yaw = motion.yaw;
  const elev = clamp(motion.elevation, MIN_ELEV, MAX_ELEV);

  // Frame once for the home view. Distance and lens shift stay fixed while
  // orbiting, so a drag turns the camera around the system like a turntable
  // instead of pushing and pulling the perspective every frame.
  const fit = frameOrbit(homeYaw(vp), HOME_ELEV, vp);
  const dist = fit.dist * Math.pow(ZOOM_BASE, motion.depth);

  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const ce = Math.cos(elev);
  const se = Math.sin(elev);

  // Orbit target: system centre plus the user's pan, expressed in the
  // camera's ground basis (right = (cy, 0, -sy), forward = (-sy, 0, -cy)).
  const tx = CENTER_X + cy * motion.panX - sy * motion.panY;
  const ty = 1.2;
  const tz = CENTER_Z - sy * motion.panX - cy * motion.panY;

  motion.worldPerPx = dist / focal;

  return {
    x: tx + sy * ce * dist,
    y: ty + se * dist,
    z: tz + cy * ce * dist,
    lx: tx,
    ly: ty,
    lz: tz,
    dist,
    yaw,
    elev,
    lensX: fit.lensX,
    lensY: fit.lensY,
  };
}

/** Which phase the playhead sits in, based on the time since page load. */
export function phaseIndex(time: number): number {
  return Math.floor(wrap01(time / ORBIT_PERIOD + 0.12) * PHASES.length) % PHASES.length;
}
