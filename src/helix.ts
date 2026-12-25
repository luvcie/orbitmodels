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
  isCommercialLab,
  orgMeta,
  smoothFrontierAt,
  type LabId,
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
  | 'minimax';

export type HelixLens = 'intelligence' | 'cost';
export type HelixView = 'present' | 'full';

export interface HelixState {
  /** Normalized timeline position in [0, 1]. */
  t: number;
  selectedId: string | null;
  soloLab: LabId | null;
  lens: HelixLens;
  view: HelixView;
}

export interface ActiveHelixModel {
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

export interface HelixLayer {
  group: THREE.Group;
  corePosition(state: HelixState): Vec3;
  yearAnchors(): ReadonlyArray<HelixYearAnchor>;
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

const INNER_R = 26;
const MAX_R = 102;
const GUIDE_RADII = [26, 51, 76, 102] as const;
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
  deepseek:  { ecc: 0, inc:  0.07,  node: 3.80, peri: 2.40, phase0: 1.25 },
  qwen:      { ecc: 0, inc: -0.045, node: 4.90, peri: 4.20, phase0: 3.30 },
  glm:       { ecc: 0, inc:  0.06,  node: 5.50, peri: 5.00, phase0: 0.15 },
  mistral:   { ecc: 0, inc: -0.075, node: 2.10, peri: 1.30, phase0: 4.75 },
  xai:       { ecc: 0, inc:  0.095, node: 4.20, peri: 3.70, phase0: 1.45 },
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

interface RibbonTrail {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshBasicMaterial;
  posArr: Float32Array;
  colArr: Float32Array;
  spine: Float32Array;
  line: THREE.Line;
  lineGeo: THREE.BufferGeometry;
  lineCol: Float32Array;
  lineMat: THREE.LineBasicMaterial;
}

function createRibbonTrail(count: number, renderOrder: number): RibbonTrail {
  const posArr = new Float32Array(count * 2 * 3);
  const colArr = new Float32Array(count * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;

  const spine = new Float32Array(count * 3);
  const lineCol = new Float32Array(count * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(spine, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(lineGeo, lineMat);
  line.frustumCulled = false;
  line.renderOrder = renderOrder + 1;

  return { mesh, geo, mat, posArr, colArr, spine, line, lineGeo, lineCol, lineMat };
}

function updateRibbonFromSpine(
  ribbon: RibbonTrail,
  count: number,
  camPos: THREE.Vector3,
  baseColor: THREE.Color,
  headHalfWidth: number,
  brightness: number,
  lineStrength = 0.92,
) {
  const { spine, posArr, colArr, lineCol } = ribbon;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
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

    const hw = headHalfWidth * Math.pow(1 - u, 1.35) + 0.04;
    const idx0 = i * 6;
    posArr[idx0] = px + sx * hw;
    posArr[idx0 + 1] = py + sy * hw;
    posArr[idx0 + 2] = pz + sz * hw;
    posArr[idx0 + 3] = px - sx * hw;
    posArr[idx0 + 4] = py - sy * hw;
    posArr[idx0 + 5] = pz - sz * hw;

    const fadeRibbon = Math.pow(1 - u, 1.85) * brightness * 0.62;
    const rr = baseColor.r * fadeRibbon;
    const rg = baseColor.g * fadeRibbon;
    const rb = baseColor.b * fadeRibbon;
    colArr[idx0] = rr;
    colArr[idx0 + 1] = rg;
    colArr[idx0 + 2] = rb;
    colArr[idx0 + 3] = rr;
    colArr[idx0 + 4] = rg;
    colArr[idx0 + 5] = rb;

    const fadeLine = Math.pow(1 - u, 1.6) * brightness * lineStrength;
    lineCol[i * 3] = baseColor.r * fadeLine;
    lineCol[i * 3 + 1] = baseColor.g * fadeLine;
    lineCol[i * 3 + 2] = baseColor.b * fadeLine;
  }

  ribbon.geo.attributes.position.needsUpdate = true;
  ribbon.geo.attributes.color.needsUpdate = true;
  ribbon.lineGeo.attributes.position.needsUpdate = true;
  ribbon.lineGeo.attributes.color.needsUpdate = true;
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

  // 4 clean subtle horizontal concentric guide rings for clear top-down radial reading
  const ringVerts: number[] = [];
  const ringSegs = 96;
  for (const r of GUIDE_RADII) {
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
    }
  }
  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringVerts, 3));
  const guideMat = new THREE.LineBasicMaterial({
    color: '#95add8',
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
  const guideRings = new THREE.LineSegments(guideGeo, guideMat);
  guideRings.renderOrder = 1;
  presentGroup.add(guideRings);

  const sunWake = createRibbonTrail(WAKE_PTS, 2);
  const sunForwardRay = createRibbonTrail(18, 2);
  const sunColor = new THREE.Color('#f5be67');
  const sunRayColor = new THREE.Color('#ffe0a8');
  presentGroup.add(sunWake.mesh, sunWake.line, sunForwardRay.mesh, sunForwardRay.line);

  interface PresentLabEntry {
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

  const presentLabs = new Map<LabId, PresentLabEntry>();
  LAB_ORDER.forEach((id, slot) => {
    const lab = LABS[id];
    const orbit = LAB_ORBITS[id];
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
    wake.line.visible = false;
    presentGroup.add(wake.mesh, wake.line);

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

    presentLabs.set(id, {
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
    });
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
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherArr, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.36,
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

  const fullLabPosAt = (labId: LabId, u: number): Vec3 => {
    const lab = LABS[labId];
    const c = fullCoreAt(u);
    const r = lab.helixRadius;
    const angle = lab.helixPhase + u * TAU * lab.helixTurns;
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
  const spineMat = new THREE.MeshBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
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
      mat: THREE.MeshBasicMaterial;
      sprite: THREE.Sprite;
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
    const mat = new THREE.MeshBasicMaterial({
      color: lab.color,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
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

    fullLabs.set(id, { tube, mat, sprite });
  }

  // 4) Glowing clickable milestone beacons + selection halo ring
  const beaconGeo = new THREE.SphereGeometry(1.75, 14, 14);
  const beacons = TIMED_RELEASES.map((release) => {
    const meta = orgMeta(release.lab);
    const mat = new THREE.MeshBasicMaterial({
      color: meta.color,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    const p = fullMilestonePos(release);
    mesh.position.set(p.x, p.y, p.z);
    mesh.renderOrder = 5;
    fullGroup.add(mesh);
    return { release, mesh, mat };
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
    return { label: yr.label, t: yr.t, pos: { x: c.x, y: c.y - 52, z: c.z } };
  });

  const tmpProj = new THREE.Vector3();
  const tmpPt: Vec3 = { x: 0, y: 0, z: 0 };
  let lastActiveCache: ActiveHelixModel[] = [];

  function computePresentTargets(
    state: HelixState,
  ): Map<LabId, { release: TimedRelease; targetR: number }> {
    const active = activeReleasesAt(state.t);
    const map = new Map<LabId, { release: TimedRelease; targetR: number }>();
    if (!active.length) return map;

    if (state.lens === 'intelligence') {
      let topIdx = -Infinity;
      for (const r of active) {
        if (r.index > topIdx) topIdx = r.index;
      }
      for (const r of active) {
        if (!isCommercialLab(r.lab)) continue;
        const gap = Math.max(0, topIdx - r.index);
        const targetR = Math.min(MAX_R, INNER_R + gap * 2.95);
        map.set(r.lab, { release: r, targetR });
      }
    } else {
      // Skip academic papers with null blendedPricePerM in Cost / Intelligence lens
      const priced = active.filter((r) => costPerIndex(r) !== null);
      if (!priced.length) return map;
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
        map.set(r.lab, { release: r, targetR });
      }
    }
    return map;
  }

  return {
    group,
    corePosition: (state) =>
      state.view === 'full' ? fullCoreAt(state.t) : { x: SUN_X, y: SUN_Y, z: SUN_Z },
    yearAnchors: () => yearAnchorsCache,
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

        const labDrawSegs = Math.max(1, Math.round(t * FULL_LAB_SEGS));
        const labDrawCount = labDrawSegs * FULL_LAB_RADIAL * 6;

        for (const id of LAB_ORDER) {
          const entry = fullLabs.get(id)!;
          entry.tube.geometry.setDrawRange(0, labDrawCount);
          const isHi = id === highlightLab;
          if (state.soloLab) {
            entry.mat.opacity = isHi ? 0.88 : 0.08;
            entry.sprite.material.opacity = isHi ? 1 : 0.16;
          } else if (highlightLab) {
            entry.mat.opacity = isHi ? 0.82 : 0.28;
            entry.sprite.material.opacity = isHi ? 1 : 0.86;
          } else {
            entry.mat.opacity = 0.42;
            entry.sprite.material.opacity = 0.92;
          }
          const p = fullLabPosAt(id, t);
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
          const meta = orgMeta(b.release.lab);
          b.mat.color.set(isSel ? '#ffffff' : meta.color);
          b.mat.opacity = isSel ? 1 : matchesSolo ? 0.92 : 0.18;
          b.mesh.scale.setScalar(isSel ? 1.55 * pulse : b.release.landmark ? 1.15 : matchesSolo ? 0.95 : 0.7);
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

      for (let i = 0; i < WAKE_PTS; i++) {
        const u = i / (WAKE_PTS - 1);
        sunWake.spine[i * 3] = SUN_X;
        sunWake.spine[i * 3 + 1] = SUN_Y - 4.0 - u * SUN_WAKE_DROP;
        sunWake.spine[i * 3 + 2] = SUN_Z;
      }
      const wakeVis = 0.18 + tiltFactor * 0.62;
      updateRibbonFromSpine(sunWake, WAKE_PTS, camera.position, sunColor, 1.9, wakeVis, 0.34);

      for (let i = 0; i < 18; i++) {
        const u = i / 17;
        sunForwardRay.spine[i * 3] = SUN_X;
        sunForwardRay.spine[i * 3 + 1] = SUN_Y + 6.0 + u * SUN_RAY_LEN;
        sunForwardRay.spine[i * 3 + 2] = SUN_Z;
      }
      const rayVis = 0.08 + tiltFactor * 0.42;
      updateRibbonFromSpine(sunForwardRay, 18, camera.position, sunRayColor, 0.68, rayVis, 0.28);

      const nextActive: ActiveHelixModel[] = [];
      let selectedEntry: PresentLabEntry | null = null;

      for (const id of LAB_ORDER) {
        const entry = presentLabs.get(id)!;
        const info = targets.get(id);
        if (!info) {
          entry.wasActive = false;
          entry.sprite.visible = false;
          entry.wake.mesh.visible = false;
          entry.wake.line.visible = false;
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
        entry.wake.line.visible = true;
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
            ? `IDX ${info.release.index}`
            : `${formatCostPerPt(costPerIndex(info.release))} / pt`;

        nextActive.push({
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

        tetherArr[0] = SUN_X;
        tetherArr[1] = SUN_Y;
        tetherArr[2] = SUN_Z;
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
      sunWake.lineGeo.dispose();
      sunWake.lineMat.dispose();
      sunForwardRay.geo.dispose();
      sunForwardRay.mat.dispose();
      sunForwardRay.lineGeo.dispose();
      sunForwardRay.lineMat.dispose();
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
        entry.wake.lineGeo.dispose();
        entry.wake.lineMat.dispose();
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
