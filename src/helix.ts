// Dual-View Solar-Helix Observatory:
// 1) 'present' (default): Present-Moment Keplerian Solar Orrery (DjSadhu helical vortex):
//    - Camera rides with present moment `t`, centered on the golden Frontier Core.
//    - ONLY commercial labs that existed at date `t` appear, orbiting on gently
//      inclined circular Keplerian tracks (Kepler's 3rd law speeds, exact radial distance).
//    - Smooth 48-point helical comet wakes trace backwards along each inclined orbit
//      while drifting downward along -Y behind the advancing Frontier Core.
//    - Orbital radius driven by Intelligence Index gap or Cost/Intelligence ($/pt).
// 2) 'full': Full 2012-2026 Ascending Corkscrew Helix:
//    - Smooth constant-radius sinusoidal TubeGeometry spirals per lab orbiting cleanly
//      around a smooth ascending golden frontier spine from 2012 to 2026, sliced cleanly
//      via setDrawRange at `t`, with glowing clickable milestone beacons, transparent
//      brand logos at the wavefront, and the golden sun riding at the tip of the spine.
import * as THREE from 'three';
import {
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  YEAR_TICKS,
  activeReleasesAt,
  costPerIndex,
  formatCostPerPt,
  formatParamSize,
  formatParamsPerPt,
  formatTaskCost,
  isCommercialLab,
  labFirstReleaseT,
  orgMeta,
  paramsPerIndex,
  releasesForLens,
  smoothFrontierAt,
  taskCostPerIndex,
  type LabId,
  type ParamBasis,
  type TimedRelease,
} from './data/releases';
import { DEEPSEEK_CX, DEEPSEEK_CZ, type Vec3 } from './orbitSystem';

export type BrandIconKind =
  | 'openai'
  | 'claude'
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'grok'
  | 'kimi'
  | 'glm'
  | 'mistral'
  | 'meta'
  | 'minimax'
  | 'nvidia';

export type HelixLens = 'intelligence' | 'cost' | 'open';
export type HelixCostBasis = 'token' | 'task';
export type HelixParamBasis = ParamBasis;
export type HelixView = 'present' | 'full';

export interface HelixState {
  /** Normalized timeline position in [0, 1]. */
  t: number;
  selectedId: string | null;
  soloLab: LabId | null;
  lens: HelixLens;
  costBasis: HelixCostBasis;
  paramBasis: HelixParamBasis;
  view: HelixView;
}

export interface ActiveHelixModel {
  slotKey: string;
  lab: LabId;
  release: TimedRelease;
  pos: Vec3;
  radius: number;
  targetRadius: number;
  omega: number;
  metricText: string;
  isSelected: boolean;
  dimmed: boolean;
}

export interface HelixYearAnchor {
  label: string;
  t: number;
  pos: Vec3;
}

export interface HelixEpochAnchor {
  id: string;
  label: string;
  t: number;
  pos: Vec3;
}

export interface HelixLayer {
  group: THREE.Group;
  corePosition(state: HelixState): Vec3;
  yearAnchors(): ReadonlyArray<HelixYearAnchor>;
  epochAnchors(): ReadonlyArray<HelixEpochAnchor>;
  update(
    state: HelixState,
    simTime: number,
    dt: number,
    simDt: number,
    visible: boolean,
    camera: THREE.Camera,
  ): void;
  activeModels(state: HelixState): ReadonlyArray<ActiveHelixModel>;
  pickActive(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    canvasRect: { left: number; top: number; width: number; height: number },
    state: HelixState,
  ): TimedRelease | null;
  dispose(): void;
}

const TAU = Math.PI * 2;
const SUN_X = DEEPSEEK_CX;
const SUN_Y = 1.2;
const SUN_Z = DEEPSEEK_CZ;

const INNER_R = 29;
const MAX_R = 102;
const GUIDE_RADII = [29, 53, 77, 102] as const;
const ORBIT_SEGS = 72;

const WAKE_PTS = 48;
const WAKE_DROP = 56;
const SUN_WAKE_DROP = 64;
const SUN_RAY_LEN = 32;
const KEPLER_OMEGA_BASE = 0.56;

interface OrbitalElements {
  ecc: number;
  inc: number;
  node: number;
  peri: number;
  phase0: number;
}

const LAB_ORBITS: Record<LabId, OrbitalElements> = {
  anthropic: { ecc: 0, inc:  0.02,  node: 0.30, peri: 0.40, phase0: 0.35 },
  openai:    { ecc: 0, inc: -0.035, node: 1.40, peri: 1.90, phase0: 2.20 },
  google:    { ecc: 0, inc:  0.045, node: 2.60, peri: 3.10, phase0: 4.10 },
  meta:      { ecc: 0, inc: -0.04,  node: 1.85, peri: 2.55, phase0: 4.36 },
  kimi:      { ecc: 0, inc: -0.055, node: 0.90, peri: 0.80, phase0: 5.20 },
  minimax:   { ecc: 0, inc:  0.05,  node: 3.25, peri: 1.65, phase0: 0.35 },
  deepseek:  { ecc: 0, inc:  0.07,  node: 3.80, peri: 2.40, phase0: 1.85 },
  qwen:      { ecc: 0, inc: -0.045, node: 4.90, peri: 4.20, phase0: 3.30 },
  glm:       { ecc: 0, inc:  0.06,  node: 5.50, peri: 5.00, phase0: 0.15 },
  mistral:   { ecc: 0, inc: -0.075, node: 2.10, peri: 1.30, phase0: 0.35 },
  xai:       { ecc: 0, inc:  0.095, node: 4.20, peri: 3.70, phase0: 0.65 },
  nvidia:    { ecc: 0, inc: -0.065, node: 0.55, peri: 0.50, phase0: 0.25 },
};

function keplerPoint(
  a: number,
  e: number,
  M: number,
  inc: number,
  node: number,
  peri: number,
  out: Vec3,
): void {
  let m = M % TAU;
  if (m > Math.PI) m -= TAU;
  else if (m < -Math.PI) m += TAU;

  // Solve Kepler's equation M = E - e * sin(E) in 3 Newton steps when eccentric
  let E = m;
  if (e !== 0) {
    E = m + e * Math.sin(m);
    for (let k = 0; k < 3; k++) {
      E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    }
  }

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const ox = a * (cosE - e);
  const oz = a * Math.sqrt(1 - e * e) * sinE;

  // Rotate in-plane by argument of periapsis (peri)
  const cp = Math.cos(peri);
  const sp = Math.sin(peri);
  const x1 = ox * cp - oz * sp;
  const z1 = ox * sp + oz * cp;

  // Tilt around X by orbital inclination (inc)
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const y2 = z1 * si;
  const z2 = z1 * ci;

  // Rotate around Y by longitude of ascending node (node)
  const cn = Math.cos(node);
  const sn = Math.sin(node);
  out.x = SUN_X + (x1 * cn - z2 * sn);
  out.y = SUN_Y + y2;
  out.z = SUN_Z + (x1 * sn + z2 * cn);
}

// Full Helix smooth corkscrew constants (faithful to clean sinusoidal geometry)
const SPINE_HALF_LEN = 116;
const SPINE_SEGS = 180;
const SPINE_RADIAL = 8;
const FULL_LAB_SEGS = 260;
const FULL_LAB_RADIAL = 5;

const RIBBON_TAPER_CACHE = new Map<number, Float32Array>();

function getRibbonTaper(count: number): Float32Array {
  let arr = RIBBON_TAPER_CACHE.get(count);
  if (!arr) {
    arr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      arr[i] = Math.pow(1 - u, 1.35);
    }
    RIBBON_TAPER_CACHE.set(count, arr);
  }
  return arr;
}

const RIBBON_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAG = `
  uniform vec3 uColor;
  uniform float uBrightness;
  varying vec2 vUv;
  void main() {
    float c = clamp(1.0 - abs(vUv.y * 2.0 - 1.0), 0.0, 1.0);
    float crossProfile = pow(c, 1.8) * 0.55 + pow(c, 5.2) * 0.90;
    float headIn = smoothstep(0.0, 0.08, vUv.x);
    float tailFade = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.75);
    float energy = crossProfile * headIn * tailFade * uBrightness;
    if (energy < 0.002) discard;
    float alpha = clamp(energy, 0.0, 1.0);
    float boost = max(1.0, energy);
    gl_FragColor = vec4(uColor * boost, alpha);
  }
`;

const TUBE_VERT = `
  varying vec3 vNormal;
  varying float vViewZ;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewZ = mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const TUBE_FRAG = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying float vViewZ;
  void main() {
    float rim = 0.55 + 0.45 * abs(normalize(vNormal).z);
    float depthT = 1.0 - smoothstep(220.0, 520.0, -vViewZ);
    float depth = mix(0.45, 1.0, depthT);
    gl_FragColor = vec4(uColor * rim * depth, uOpacity);
  }
`;

function createTubeFresnelMaterial(color: string, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: TUBE_VERT,
    fragmentShader: TUBE_FRAG,
    transparent: true,
    depthWrite: false,
  });
}

const BEACON_SELECTED_COLOR = new THREE.Color('#ffffff');

interface RibbonTrail {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  posArr: Float32Array;
  spine: Float32Array;
  taper: Float32Array;
}

function createRibbonTrail(count: number, renderOrder: number): RibbonTrail {
  const posArr = new Float32Array(count * 2 * 3);
  const uvArr = new Float32Array(count * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const uvIdx = i * 4;
    uvArr[uvIdx] = u;
    uvArr[uvIdx + 1] = 0;
    uvArr[uvIdx + 2] = u;
    uvArr[uvIdx + 3] = 1;
  }
  for (let i = 0; i < count - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#ffffff') },
      uBrightness: { value: 1 },
    },
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;

  const spine = new Float32Array(count * 3);
  const taper = getRibbonTaper(count);

  return { mesh, geo, mat, posArr, spine, taper };
}

function updateRibbonFromSpine(
  ribbon: RibbonTrail,
  count: number,
  camPos: THREE.Vector3,
  baseColor: THREE.Color,
  headHalfWidth: number,
  brightness: number,
) {
  const { spine, posArr, taper } = ribbon;
  ribbon.mat.uniforms.uColor.value.copy(baseColor);
  ribbon.mat.uniforms.uBrightness.value = brightness;

  for (let i = 0; i < count; i++) {
    const px = spine[i * 3];
    const py = spine[i * 3 + 1];
    const pz = spine[i * 3 + 2];

    const iPrev = Math.max(0, i - 1);
    const iNext = Math.min(count - 1, i + 1);
    let tx = spine[iNext * 3] - spine[iPrev * 3];
    let ty = spine[iNext * 3 + 1] - spine[iPrev * 3 + 1];
    let tz = spine[iNext * 3 + 2] - spine[iPrev * 3 + 2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;

    const vx = camPos.x - px;
    const vy = camPos.y - py;
    const vz = camPos.z - pz;

    let sx = ty * vz - tz * vy;
    let sy = tz * vx - tx * vz;
    let sz = tx * vy - ty * vx;
    const sLen = Math.hypot(sx, sy, sz) || 1;
    sx /= sLen;
    sy /= sLen;
    sz /= sLen;

    const hw = headHalfWidth * taper[i] + 0.04;
    const idx0 = i * 6;
    posArr[idx0] = px + sx * hw;
    posArr[idx0 + 1] = py + sy * hw;
    posArr[idx0 + 2] = pz + sz * hw;
    posArr[idx0 + 3] = px - sx * hw;
    posArr[idx0 + 4] = py - sy * hw;
    posArr[idx0 + 5] = pz - sz * hw;
  }

  ribbon.geo.attributes.position.needsUpdate = true;
}

export function createHelixLayer(
  textures: Record<BrandIconKind, THREE.CanvasTexture>,
): HelixLayer {
  const group = new THREE.Group();
  group.visible = false;

  const presentGroup = new THREE.Group();
  const fullGroup = new THREE.Group();
  fullGroup.visible = false;
  group.add(presentGroup, fullGroup);

  // =========================================================================
  // PART A: PRESENT-MOMENT KEPLERIAN SOLAR ORRERY (default view)
  // =========================================================================

  // 4 clean subtle horizontal concentric guide rings + 8 compass ticks for clear top-down radial reading
  const ringVerts: number[] = [];
  const ringCols: number[] = [];
  const innerGuideCol = new THREE.Color('#f5be67');
  const outerGuideCol = new THREE.Color('#95add8');
  const ringSegs = 96;
  for (const r of GUIDE_RADII) {
    const c = r === INNER_R ? innerGuideCol : outerGuideCol;
    for (let s = 0; s < ringSegs; s++) {
      const a0 = (s / ringSegs) * TAU;
      const a1 = ((s + 1) / ringSegs) * TAU;
      ringVerts.push(
        SUN_X + Math.cos(a0) * r,
        SUN_Y,
        SUN_Z + Math.sin(a0) * r,
        SUN_X + Math.cos(a1) * r,
        SUN_Y,
        SUN_Z + Math.sin(a1) * r,
      );
      ringCols.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ringVerts.push(
      SUN_X + ca * MAX_R,
      SUN_Y,
      SUN_Z + sa * MAX_R,
      SUN_X + ca * (MAX_R + 3.5),
      SUN_Y,
      SUN_Z + sa * (MAX_R + 3.5),
    );
    ringCols.push(
      outerGuideCol.r,
      outerGuideCol.g,
      outerGuideCol.b,
      outerGuideCol.r,
      outerGuideCol.g,
      outerGuideCol.b,
    );
  }
  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringVerts, 3));
  guideGeo.setAttribute('color', new THREE.Float32BufferAttribute(ringCols, 3));
  const guideMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const guideRings = new THREE.LineSegments(guideGeo, guideMat);
  guideRings.renderOrder = 1;
  presentGroup.add(guideRings);

  const sunWake = createRibbonTrail(WAKE_PTS, 2);
  const sunForwardRay = createRibbonTrail(18, 2);
  const sunColor = new THREE.Color('#f5be67');
  const sunRayColor = new THREE.Color('#ffe0a8');
  for (let i = 0; i < WAKE_PTS; i++) {
    const u = i / (WAKE_PTS - 1);
    sunWake.spine[i * 3] = SUN_X;
    sunWake.spine[i * 3 + 1] = SUN_Y - 5.5 - u * SUN_WAKE_DROP;
    sunWake.spine[i * 3 + 2] = SUN_Z;
  }
  for (let i = 0; i < 18; i++) {
    const u = i / 17;
    sunForwardRay.spine[i * 3] = SUN_X;
    sunForwardRay.spine[i * 3 + 1] = SUN_Y + 6.0 + u * SUN_RAY_LEN;
    sunForwardRay.spine[i * 3 + 2] = SUN_Z;
  }
  presentGroup.add(sunWake.mesh, sunForwardRay.mesh);

  interface PresentLabEntry {
    slotKey: string;
    id: LabId;
    slot: number;
    orbit: OrbitalElements;
    color: THREE.Color;
    sprite: THREE.Sprite;
    wake: RibbonTrail;
    orbitLine: THREE.LineLoop;
    orbitGeo: THREE.BufferGeometry;
    orbitMat: THREE.LineBasicMaterial;
    orbitPos: Float32Array;
    orbitBuiltR: number;
    meanAnom: number;
    omega: number;
    currentR: number;
    targetR: number;
    wasActive: boolean;
    pos: Vec3;
  }

  const presentLabs = new Map<string, PresentLabEntry>();
  const createPresentEntry = (
    slotKey: string,
    id: LabId,
    slot: number,
    orbit: OrbitalElements,
  ): PresentLabEntry => {
    const lab = LABS[id];
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures[lab.icon],
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    );
    sprite.scale.setScalar(10.5);
    sprite.renderOrder = 7;
    sprite.visible = false;
    presentGroup.add(sprite);

    const wake = createRibbonTrail(WAKE_PTS, 3);
    wake.mesh.visible = false;
    presentGroup.add(wake.mesh);

    const orbitPos = new Float32Array(ORBIT_SEGS * 3);
    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPos, 3));
    const orbitMat = new THREE.LineBasicMaterial({
      color: lab.color,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const orbitLine = new THREE.LineLoop(orbitGeo, orbitMat);
    orbitLine.frustumCulled = false;
    orbitLine.renderOrder = 1;
    orbitLine.visible = false;
    presentGroup.add(orbitLine);

    const entry: PresentLabEntry = {
      slotKey,
      id,
      slot,
      orbit,
      color: new THREE.Color(lab.color),
      sprite,
      wake,
      orbitLine,
      orbitGeo,
      orbitMat,
      orbitPos,
      orbitBuiltR: -1,
      meanAnom: orbit.phase0,
      omega: KEPLER_OMEGA_BASE,
      currentR: INNER_R + slot * 8,
      targetR: INNER_R + slot * 8,
      wasActive: false,
      pos: { x: SUN_X, y: SUN_Y, z: SUN_Z },
    };
    presentLabs.set(slotKey, entry);
    return entry;
  };

  LAB_ORDER.forEach((id, slot) => {
    createPresentEntry(id, id, slot, LAB_ORBITS[id]);
  });

  const selRingMat = new THREE.MeshBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selRing = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.6, 40), selRingMat);
  selRing.renderOrder = 6;
  selRing.visible = false;
  presentGroup.add(selRing);

  const tetherArr = new Float32Array(6);
  const tetherGold = new THREE.Color('#f5be67');
  const tetherCol = new Float32Array([
    tetherGold.r * 0.14,
    tetherGold.g * 0.14,
    tetherGold.b * 0.14,
    tetherGold.r,
    tetherGold.g,
    tetherGold.b,
  ]);
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherArr, 3));
  tetherGeo.setAttribute('color', new THREE.BufferAttribute(tetherCol, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tetherLine = new THREE.Line(tetherGeo, tetherMat);
  tetherLine.renderOrder = 4;
  tetherLine.visible = false;
  presentGroup.add(tetherLine);

  // =========================================================================
  // PART B: FULL HELIX (smooth sweeping 2012-2026 sinusoidal corkscrew)
  // =========================================================================

  const fullCoreAt = (u: number): Vec3 => {
    const t = Math.max(0, Math.min(1, u));
    const x = DEEPSEEK_CX + (t - 0.5) * SPINE_HALF_LEN * 2;
    const score = smoothFrontierAt(t);
    const y = (score - 24) * 1.06 + 14;
    return { x, y, z: DEEPSEEK_CZ };
  };

  // Gentle late-helix radial & phase fan (u > 0.72) so the 11 wavefront emblems at 2026
  // separate cleanly around the Frontier Core without overlapping each other or the spine.
  const FULL_WAVEFRONT_SPREAD: Record<LabId, { dr: number; dp: number }> = {
    deepseek:  { dr: 8,  dp: -0.05 },
    kimi:      { dr: 11, dp: 0.68 },
    google:    { dr: 2,  dp: -0.02 },
    openai:    { dr: 8,  dp: 0.25 },
    glm:       { dr: 8,  dp: -0.52 },
    anthropic: { dr: 10, dp: 0.88 },
    qwen:      { dr: 6,  dp: 0.18 },
    meta:      { dr: 8,  dp: -0.65 },
    mistral:   { dr: 8,  dp: -0.42 },
    minimax:   { dr: 8,  dp: -0.15 },
    xai:       { dr: 10, dp: -0.35 },
    nvidia:    { dr: 9,  dp: 0.42 },
  };

  const fullLabPosAt = (labId: LabId, u: number): Vec3 => {
    const lab = LABS[labId];
    const c = fullCoreAt(u);
    const fanRaw = u <= 0.72 ? 0 : Math.min(1, (u - 0.72) / 0.28);
    const fan = fanRaw * fanRaw * (3 - 2 * fanRaw);
    const sp = FULL_WAVEFRONT_SPREAD[labId];
    const r = lab.helixRadius + sp.dr * fan;
    const angle = lab.helixPhase + u * TAU * lab.helixTurns + sp.dp * fan;
    return {
      x: c.x,
      y: c.y + Math.sin(angle) * r,
      z: c.z + Math.cos(angle) * r,
    };
  };

  const fullMilestonePos = (r: TimedRelease): Vec3 =>
    isCommercialLab(r.lab) ? fullLabPosAt(r.lab, r.t) : fullCoreAt(r.t);

  // 1) Golden Frontier Spine tube + dashed future preview
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= SPINE_SEGS; i++) {
    const p = fullCoreAt(i / SPINE_SEGS);
    spinePts.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const spineCurve = new THREE.CatmullRomCurve3(spinePts);
  const spineGeo = new THREE.TubeGeometry(spineCurve, SPINE_SEGS, 1.05, SPINE_RADIAL, false);
  const spineMat = createTubeFresnelMaterial('#f5be67', 0.92);
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.renderOrder = 2;
  fullGroup.add(spineMesh);

  const spineFutureGeo = new THREE.BufferGeometry().setFromPoints(spinePts);
  const spineFutureMat = new THREE.LineDashedMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.24,
    dashSize: 3.6,
    gapSize: 3.4,
    depthWrite: false,
  });
  const spineFutureLine = new THREE.Line(spineFutureGeo, spineFutureMat);
  spineFutureLine.computeLineDistances();
  fullGroup.add(spineFutureLine);

  // 2) Subtle Y-Z year reference rings at major years
  const fullRingTicks = YEAR_TICKS.filter((yr) => yr.label !== '2022');
  const yrRingVerts: number[] = [];
  const yrSegs = 56;
  const yrRingR = 58;
  for (const yr of fullRingTicks) {
    const c = fullCoreAt(yr.t);
    for (let s = 0; s < yrSegs; s++) {
      const a0 = (s / yrSegs) * TAU;
      const a1 = ((s + 1) / yrSegs) * TAU;
      yrRingVerts.push(
        c.x,
        c.y + Math.sin(a0) * yrRingR,
        c.z + Math.cos(a0) * yrRingR,
        c.x,
        c.y + Math.sin(a1) * yrRingR,
        c.z + Math.cos(a1) * yrRingR,
      );
    }
  }
  const yearRingsGeo = new THREE.BufferGeometry();
  yearRingsGeo.setAttribute('position', new THREE.Float32BufferAttribute(yrRingVerts, 3));
  const yearRingsMat = new THREE.LineBasicMaterial({
    color: '#9db4df',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const yearRings = new THREE.LineSegments(yearRingsGeo, yearRingsMat);
  fullGroup.add(yearRings);

  // 3) 11 smooth constant-radius sinusoidal TubeGeometry spirals + leading brand emblems
  const fullLabs = new Map<
    LabId,
    {
      tube: THREE.Mesh;
      mat: THREE.ShaderMaterial;
      sprite: THREE.Sprite;
      firstT: number;
      startSeg: number;
    }
  >();

  for (const id of LAB_ORDER) {
    const lab = LABS[id];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= FULL_LAB_SEGS; i++) {
      const p = fullLabPosAt(id, i / FULL_LAB_SEGS);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, FULL_LAB_SEGS, 0.44, FULL_LAB_RADIAL, false);
    const mat = createTubeFresnelMaterial(lab.color, 0.34);
    const tube = new THREE.Mesh(tubeGeo, mat);
    tube.renderOrder = 2;
    fullGroup.add(tube);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures[lab.icon],
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      }),
    );
    sprite.scale.setScalar(9.6);
    sprite.renderOrder = 7;
    fullGroup.add(sprite);

    const firstT = labFirstReleaseT(id);
    const startSeg = Math.floor(firstT * FULL_LAB_SEGS);
    fullLabs.set(id, { tube, mat, sprite, firstT, startSeg });
  }

  // 4) Glowing clickable milestone beacons + selection halo ring (Intelligence trajectory only)
  const beaconGeo = new THREE.SphereGeometry(1.75, 14, 14);
  const beacons = releasesForLens('intelligence').map((release) => {
    const meta = orgMeta(release.lab);
    const baseColor = new THREE.Color(meta.color);
    if (release.landmark) {
      baseColor.lerp(BEACON_SELECTED_COLOR, 0.16);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: baseColor.clone(),
      transparent: true,
      opacity: release.landmark ? 0.98 : 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    const p = fullMilestonePos(release);
    mesh.position.set(p.x, p.y, p.z);
    mesh.renderOrder = 5;
    fullGroup.add(mesh);
    return { release, mesh, mat, baseColor, wasSelected: false };
  });

  const fullSelRingMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fullSelRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.3, 32), fullSelRingMat);
  fullSelRing.renderOrder = 6;
  fullSelRing.visible = false;
  fullGroup.add(fullSelRing);

  const yearAnchorsCache: HelixYearAnchor[] = fullRingTicks.map((yr) => {
    const c = fullCoreAt(yr.t);
    const yDrop = yr.label === '2012' ? 54 : yr.label === '2017' ? 58 : 62;
    return { label: yr.label, t: yr.t, pos: { x: c.x, y: c.y - yDrop, z: c.z } };
  });

  const EPOCH_SPECS: ReadonlyArray<{ id: string; label: string; dy: number; dx?: number }> = [
    { id: 'alexnet', label: "AlexNet '12", dy: 12 },
    { id: 'transformer', label: "Transformer '17", dy: 13 },
    { id: 'gpt-3', label: "GPT-3 '20", dy: -13 },
    { id: 'gpt-4', label: "GPT-4 '23", dy: 15 },
    { id: 'deepseek-r1', label: "DeepSeek-R1 '25", dy: 15 },
    { id: 'claude-opus-5-6', label: "Frontier '26", dy: 12 },
  ];

  const epochAnchorsCache: HelixEpochAnchor[] = [];
  for (const spec of EPOCH_SPECS) {
    const rel = TIMED_RELEASES.find((r) => r.id === spec.id);
    if (!rel) continue;
    const p = fullMilestonePos(rel);
    epochAnchorsCache.push({
      id: spec.id,
      label: spec.label,
      t: rel.t,
      pos: { x: p.x + (spec.dx ?? 0), y: p.y + spec.dy, z: p.z },
    });
  }

  const tmpProj = new THREE.Vector3();
  const tmpPt: Vec3 = { x: 0, y: 0, z: 0 };
  let lastActiveCache: ActiveHelixModel[] = [];
  let cachedTargetsKey = '';
  let cachedTargets = new Map<string, { lab: LabId; release: TimedRelease; targetR: number }>();

  function computePresentTargets(
    state: HelixState,
  ): Map<string, { lab: LabId; release: TimedRelease; targetR: number }> {
    const key = `${state.t.toFixed(4)}|${state.lens}|${state.costBasis}|${state.paramBasis}`;
    if (key === cachedTargetsKey) return cachedTargets;
    const active = activeReleasesAt(state.t, state.lens, state.paramBasis);
    const map = new Map<string, { lab: LabId; release: TimedRelease; targetR: number }>();
    if (!active.length) {
      cachedTargetsKey = key;
      cachedTargets = map;
      return map;
    }

    const slotKeyFor = (lab: LabId, releaseId: string) => (map.has(lab) ? `${lab}:${releaseId}` : lab);

    if (state.lens === 'intelligence') {
      let topIdx = -Infinity;
      for (const r of active) {
        if (r.index > topIdx) topIdx = r.index;
      }
      for (const r of active) {
        if (!isCommercialLab(r.lab)) continue;
        const gap = Math.max(0, topIdx - r.index);
        const targetR = Math.min(MAX_R, INNER_R + gap * 2.45);
        map.set(slotKeyFor(r.lab, r.id), { lab: r.lab, release: r, targetR });
      }
    } else if (state.lens === 'open') {
      const disclosed = active.filter((r) => paramsPerIndex(r, state.paramBasis) !== null);
      if (!disclosed.length) {
        cachedTargetsKey = key;
        cachedTargets = map;
        return map;
      }
      let minP = Infinity;
      for (const r of disclosed) {
        const p = paramsPerIndex(r, state.paramBasis)!;
        if (p < minP) minP = p;
      }
      const floor = Math.max(0.05, minP);
      const radialGain = state.paramBasis === 'active' ? 54 : 28.5;
      for (const r of disclosed) {
        if (!isCommercialLab(r.lab)) continue;
        const logRatio = Math.max(0, Math.log10(paramsPerIndex(r, state.paramBasis)! / floor));
        const targetR = Math.min(MAX_R, INNER_R + logRatio * radialGain);
        map.set(slotKeyFor(r.lab, r.id), { lab: r.lab, release: r, targetR });
      }
    } else if (state.costBasis === 'task') {
      const benchmarked = active.filter((r) => taskCostPerIndex(r) !== null);
      if (!benchmarked.length) {
        cachedTargetsKey = key;
        cachedTargets = map;
        return map;
      }
      let minC = Infinity;
      for (const r of benchmarked) {
        const c = taskCostPerIndex(r)!;
        if (c < minC) minC = c;
      }
      const floor = Math.max(0.001, minC);
      for (const r of benchmarked) {
        if (!isCommercialLab(r.lab)) continue;
        const logRatio = Math.max(0, Math.log10(taskCostPerIndex(r)! / floor));
        const targetR = Math.min(MAX_R, INNER_R + logRatio * 48);
        map.set(slotKeyFor(r.lab, r.id), { lab: r.lab, release: r, targetR });
      }
    } else {
      // Skip academic papers with null blendedPricePerM in Cost / Intelligence lens
      const priced = active.filter((r) => costPerIndex(r) !== null);
      if (!priced.length) {
        cachedTargetsKey = key;
        cachedTargets = map;
        return map;
      }
      let minC = Infinity;
      for (const r of priced) {
        const c = costPerIndex(r)!;
        if (c < minC) minC = c;
      }
      const floor = Math.max(0.001, minC);
      for (const r of priced) {
        if (!isCommercialLab(r.lab)) continue;
        const logRatio = Math.max(0, Math.log10(costPerIndex(r)! / floor));
        const targetR = Math.min(MAX_R, INNER_R + logRatio * 48);
        map.set(slotKeyFor(r.lab, r.id), { lab: r.lab, release: r, targetR });
      }
    }
    cachedTargetsKey = key;
    cachedTargets = map;
    return map;
  }

  return {
    group,
    corePosition: (state) =>
      state.view === 'full' ? fullCoreAt(state.t) : { x: SUN_X, y: SUN_Y, z: SUN_Z },
    yearAnchors: () => yearAnchorsCache,
    epochAnchors: () => epochAnchorsCache,
    activeModels: () => lastActiveCache,
    update(state, simTime, dt, simDt, visible, camera) {
      group.visible = visible;
      if (!visible) return;

      const isFull = state.view === 'full';
      presentGroup.visible = !isFull;
      fullGroup.visible = isFull;

      if (isFull) {
        const t = Math.max(0, Math.min(1, state.t));
        const spineDrawSegs = Math.max(1, Math.round(t * SPINE_SEGS));
        spineGeo.setDrawRange(0, spineDrawSegs * SPINE_RADIAL * 6);
        spineFutureLine.visible = t < 0.99;

        const selected = state.selectedId
          ? TIMED_RELEASES.find((r) => r.id === state.selectedId) ?? null
          : null;
        const highlightLab =
          state.soloLab ?? (selected && isCommercialLab(selected.lab) ? selected.lab : null);

        const endSeg = Math.round(t * FULL_LAB_SEGS);

        for (const id of LAB_ORDER) {
          const entry = fullLabs.get(id)!;
          if (t < entry.firstT - 0.005) {
            entry.tube.visible = false;
            entry.sprite.visible = false;
            continue;
          }
          const segCount = Math.max(0, endSeg - entry.startSeg);
          entry.tube.visible = segCount > 0;
          if (segCount > 0) {
            const startIdx = entry.startSeg * FULL_LAB_RADIAL * 6;
            const drawCount = segCount * FULL_LAB_RADIAL * 6;
            entry.tube.geometry.setDrawRange(startIdx, drawCount);
          }
          entry.sprite.visible = true;
          const isHi = id === highlightLab;
          if (state.soloLab) {
            entry.mat.uniforms.uOpacity.value = isHi ? 0.88 : 0.08;
            entry.sprite.material.opacity = isHi ? 1 : 0.16;
          } else if (highlightLab) {
            entry.mat.uniforms.uOpacity.value = isHi ? 0.82 : 0.28;
            entry.sprite.material.opacity = isHi ? 1 : 0.86;
          } else {
            entry.mat.uniforms.uOpacity.value = 0.42;
            entry.sprite.material.opacity = 0.92;
          }
          const p = fullLabPosAt(id, Math.max(entry.firstT, t));
          entry.sprite.position.set(p.x, p.y, p.z);
          entry.sprite.scale.setScalar(isHi ? 11.4 : 8.8);
        }

        const pulse = 1 + 0.14 * Math.sin(simTime * 3.8);
        let ringPlaced = false;
        for (const b of beacons) {
          const unlocked = b.release.t <= t + 0.01;
          const isSel = selected !== null && b.release.id === selected.id;
          const matchesSolo = !state.soloLab || state.soloLab === b.release.lab;
          b.mesh.visible = unlocked;
          if (!unlocked) continue;
          if (b.wasSelected !== isSel) {
            b.mat.color.copy(isSel ? BEACON_SELECTED_COLOR : b.baseColor);
            b.wasSelected = isSel;
          }
          b.mat.opacity = isSel ? 1 : matchesSolo ? (b.release.landmark ? 0.98 : 0.88) : 0.18;
          b.mesh.scale.setScalar(
            isSel ? 1.55 * pulse : !matchesSolo ? 0.7 : b.release.landmark ? 1.2 : 0.95,
          );
          if (isSel) {
            fullSelRing.visible = true;
            fullSelRing.position.copy(b.mesh.position);
            fullSelRing.lookAt(camera.position);
            fullSelRing.scale.setScalar(0.95 + 0.16 * Math.sin(simTime * 3.8));
            ringPlaced = true;
          }
        }
        if (!ringPlaced) fullSelRing.visible = false;
        lastActiveCache = [];
        return;
      }

      // ---- PRESENT-MOMENT SOLAR ORRERY UPDATE ----
      const targets = computePresentTargets(state);
      const radiusLerp = 1 - Math.exp(-Math.min(0.1, Math.max(0.001, dt)) * 7.5);

      const camDx = camera.position.x - SUN_X;
      const camDy = camera.position.y - SUN_Y;
      const camDz = camera.position.z - SUN_Z;
      const camHoriz = Math.hypot(camDx, camDz);
      const tiltFactor = Math.min(1, camHoriz / Math.max(1, Math.hypot(camHoriz, camDy)));

      const wakeVis = 0.14 + tiltFactor * 0.54;
      updateRibbonFromSpine(sunWake, WAKE_PTS, camera.position, sunColor, 1.45, wakeVis);

      const rayVis = 0.08 + tiltFactor * 0.42;
      updateRibbonFromSpine(sunForwardRay, 18, camera.position, sunRayColor, 0.68, rayVis);

      const nextActive: ActiveHelixModel[] = [];
      let selectedEntry: PresentLabEntry | null = null;

      // Ensure any co-orbiting sibling slot (e.g. Mistral 5 Flash alongside Mistral 5 Nano in Cost lens) exists
      for (const [slotKey, info] of targets) {
        if (!presentLabs.has(slotKey)) {
          const base = LAB_ORBITS[info.lab];
          createPresentEntry(slotKey, info.lab, presentLabs.size, {
            ...base,
            phase0: base.phase0 + 2.25,
            inc: -base.inc,
            node: base.node + 1.8,
          });
        }
      }

      for (const [slotKey, entry] of presentLabs) {
        const id = entry.id;
        const info = targets.get(slotKey);
        if (!info) {
          entry.wasActive = false;
          entry.sprite.visible = false;
          entry.wake.mesh.visible = false;
          entry.orbitLine.visible = false;
          continue;
        }

        entry.targetR = info.targetR;
        if (!entry.wasActive) {
          entry.currentR = info.targetR;
          entry.wasActive = true;
        } else {
          entry.currentR += (entry.targetR - entry.currentR) * radiusLerp;
        }

        const orb = entry.orbit;
        const omega = KEPLER_OMEGA_BASE * Math.pow(INNER_R / Math.max(20, entry.currentR), 1.5);
        entry.omega = omega;
        entry.meanAnom += omega * simDt;

        keplerPoint(entry.currentR, orb.ecc, entry.meanAnom, orb.inc, orb.node, orb.peri, entry.pos);

        const isSelected = state.selectedId !== null && info.release.id === state.selectedId;
        const dimmed = state.soloLab !== null && state.soloLab !== id;

        const showOrbit = isSelected || state.soloLab === id;
        entry.orbitLine.visible = showOrbit;
        if (showOrbit) {
          if (Math.abs(entry.currentR - entry.orbitBuiltR) > 0.03) {
            const buf = entry.orbitPos;
            for (let s = 0; s < ORBIT_SEGS; s++) {
              const sampleM = (s / ORBIT_SEGS) * TAU;
              keplerPoint(entry.currentR, orb.ecc, sampleM, orb.inc, orb.node, orb.peri, tmpPt);
              buf[s * 3] = tmpPt.x;
              buf[s * 3 + 1] = tmpPt.y;
              buf[s * 3 + 2] = tmpPt.z;
            }
            entry.orbitGeo.attributes.position.needsUpdate = true;
            entry.orbitBuiltR = entry.currentR;
          }
          entry.orbitMat.opacity = 0.36;
        }

        entry.sprite.visible = true;
        entry.sprite.position.set(entry.pos.x, entry.pos.y, entry.pos.z);
        entry.sprite.scale.setScalar(isSelected ? 12.6 : 10.2);
        entry.sprite.material.opacity = dimmed ? 0.2 : 1.0;

        const sweep = 1.65 * Math.pow(INNER_R / Math.max(20, entry.currentR), 0.35);
        const spine = entry.wake.spine;
        for (let i = 0; i < WAKE_PTS; i++) {
          const u = i / (WAKE_PTS - 1);
          keplerPoint(
            entry.currentR,
            orb.ecc,
            entry.meanAnom - u * sweep,
            orb.inc,
            orb.node,
            orb.peri,
            tmpPt,
          );
          spine[i * 3] = tmpPt.x;
          spine[i * 3 + 1] = tmpPt.y - u * WAKE_DROP;
          spine[i * 3 + 2] = tmpPt.z;
        }

        const wakeBright = dimmed ? 0.16 : isSelected ? 1.05 : 0.72;
        const wakeWidth = isSelected ? 1.45 : 0.96;
        entry.wake.mesh.visible = true;
        updateRibbonFromSpine(
          entry.wake,
          WAKE_PTS,
          camera.position,
          entry.color,
          wakeWidth,
          wakeBright,
        );

        if (isSelected) selectedEntry = entry;

        const metricText =
          state.lens === 'intelligence'
            ? `${info.release.index}`
            : state.lens === 'open'
              ? state.paramBasis === 'active'
                ? `${formatParamSize(info.release.activeParamsB)} act · ${formatParamsPerPt(paramsPerIndex(info.release, 'active'))}`
                : `${formatParamSize(info.release.totalParamsB)} · ${formatParamsPerPt(paramsPerIndex(info.release, 'total'))}`
              : state.costBasis === 'task'
                ? `${formatTaskCost(info.release.costPerTaskUsd)} / task`
                : `${formatCostPerPt(costPerIndex(info.release))} / pt`;

        nextActive.push({
          slotKey,
          lab: id,
          release: info.release,
          pos: { x: entry.pos.x, y: entry.pos.y, z: entry.pos.z },
          radius: entry.currentR,
          targetRadius: entry.targetR,
          omega,
          metricText,
          isSelected,
          dimmed,
        });
      }

      lastActiveCache = nextActive;

      if (selectedEntry) {
        const pulse = 1 + 0.08 * Math.sin(simTime * 3.2);
        selRing.visible = true;
        selRing.position.set(selectedEntry.pos.x, selectedEntry.pos.y, selectedEntry.pos.z);
        selRing.lookAt(camera.position);
        selRing.scale.setScalar(pulse);

        const dx = selectedEntry.pos.x - SUN_X;
        const dy = selectedEntry.pos.y - SUN_Y;
        const dz = selectedEntry.pos.z - SUN_Z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const startScale = Math.min(6, dist) / dist;
        tetherArr[0] = SUN_X + dx * startScale;
        tetherArr[1] = SUN_Y + dy * startScale;
        tetherArr[2] = SUN_Z + dz * startScale;
        tetherArr[3] = selectedEntry.pos.x;
        tetherArr[4] = selectedEntry.pos.y;
        tetherArr[5] = selectedEntry.pos.z;
        tetherGeo.attributes.position.needsUpdate = true;
        tetherLine.visible = true;
      } else {
        selRing.visible = false;
        tetherLine.visible = false;
      }
    },
    pickActive(clientX, clientY, camera, canvasRect, state) {
      if (state.view === 'full') {
        const t = Math.max(0, Math.min(1, state.t));
        let best: TimedRelease | null = null;
        let bestD = 24;
        for (const b of beacons) {
          if (b.release.t > t + 0.01) continue;
          if (state.soloLab && b.release.lab !== state.soloLab) continue;
          tmpProj.copy(b.mesh.position).project(camera);
          if (tmpProj.z < -1 || tmpProj.z > 1) continue;
          const sx = canvasRect.left + (tmpProj.x * 0.5 + 0.5) * canvasRect.width;
          const sy = canvasRect.top + (-tmpProj.y * 0.5 + 0.5) * canvasRect.height;
          const d = Math.hypot(sx - clientX, sy - clientY);
          if (d < bestD) {
            bestD = d;
            best = b.release;
          }
        }
        return best;
      }

      let best: TimedRelease | null = null;
      let bestD = 30;
      for (const item of lastActiveCache) {
        if (state.soloLab && item.lab !== state.soloLab) continue;
        tmpProj.set(item.pos.x, item.pos.y, item.pos.z).project(camera);
        if (tmpProj.z < -1 || tmpProj.z > 1) continue;
        const sx = canvasRect.left + (tmpProj.x * 0.5 + 0.5) * canvasRect.width;
        const sy = canvasRect.top + (-tmpProj.y * 0.5 + 0.5) * canvasRect.height;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < bestD) {
          bestD = d;
          best = item.release;
        }
      }
      return best;
    },
    dispose() {
      guideGeo.dispose();
      guideMat.dispose();
      sunWake.geo.dispose();
      sunWake.mat.dispose();
      sunForwardRay.geo.dispose();
      sunForwardRay.mat.dispose();
      selRing.geometry.dispose();
      selRingMat.dispose();
      tetherGeo.dispose();
      tetherMat.dispose();
      for (const entry of presentLabs.values()) {
        entry.sprite.material.dispose();
        entry.orbitGeo.dispose();
        entry.orbitMat.dispose();
        entry.wake.geo.dispose();
        entry.wake.mat.dispose();
      }
      spineGeo.dispose();
      spineMat.dispose();
      spineFutureGeo.dispose();
      spineFutureMat.dispose();
      yearRingsGeo.dispose();
      yearRingsMat.dispose();
      beaconGeo.dispose();
      for (const b of beacons) b.mat.dispose();
      fullSelRing.geometry.dispose();
      fullSelRingMat.dispose();
      for (const entry of fullLabs.values()) {
        entry.tube.geometry.dispose();
        entry.mat.dispose();
        entry.sprite.material.dispose();
      }
    },
  };
}
