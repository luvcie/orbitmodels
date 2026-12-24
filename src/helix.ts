// Present-Moment Solar-Helix Observatory (DjSadhu helical vortex):
// - Camera rides with the present moment `t`, centered on the golden solar core.
// - ONLY labs/models that actually existed at date `t` appear, orbiting cleanly
//   in the horizontal X-Z plane with evenly spaced angular lanes (zero pileups).
// - Behind every orbiting model (and the golden sun), a smooth 48-point helical
//   comet wake corkscrews downward along -Y, fading smoothly to zero:
//     * From top-down / 3/4 framing: crystal-clear, serene planetary orrery.
//     * When tilted sideways in 3D: silky helical corkscrew wakes reveal themselves!
// - Two plain-English radial lenses:
//     * 'intelligence': distance from core = gap to #1 Intelligence Index at date t.
//     * 'cost': distance from core = log-scaled $/Intelligence point (best value hugs core).
import * as THREE from 'three';
import {
  LABS,
  LAB_ORDER,
  activeReleasesAt,
  costPerIndex,
  formatCostPerPt,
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
  | 'mistral';

export type HelixLens = 'intelligence' | 'cost';

export interface HelixState {
  /** Normalized timeline position in [0.015, 1]. */
  t: number;
  selectedId: string;
  soloLab: LabId | null;
  lens: HelixLens;
}

export interface ActiveHelixModel {
  lab: LabId;
  release: TimedRelease;
  pos: Vec3;
  radius: number;
  targetRadius: number;
  metricText: string;
  isSelected: boolean;
  dimmed: boolean;
}

export interface HelixLayer {
  group: THREE.Group;
  corePosition(): Vec3;
  update(
    state: HelixState,
    simTime: number,
    dt: number,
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

const WAKE_PTS = 48;
const WAKE_SWEEP = 2.85; // ~163 deg smooth corkscrew arc behind each planet
const WAKE_DROP = 56; // world units trailing along -Y
const SUN_WAKE_DROP = 64;
const SUN_RAY_LEN = 32; // subtle forward vector along +Y toward AGI / ASI
const ORBIT_OMEGA = 0.16; // gentle clockwise Keplerian revolution (rad/s)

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

    // Forward tangent along spine
    const iPrev = Math.max(0, i - 1);
    const iNext = Math.min(count - 1, i + 1);
    let tx = spine[iNext * 3] - spine[iPrev * 3];
    let ty = spine[iNext * 3 + 1] - spine[iPrev * 3 + 1];
    let tz = spine[iNext * 3 + 2] - spine[iPrev * 3 + 2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;

    // View vector from point to camera
    const vx = camPos.x - px;
    const vy = camPos.y - py;
    const vz = camPos.z - pz;

    // Side vector = normalize(cross(tangent, view))
    let sx = ty * vz - tz * vy;
    let sy = tz * vx - tx * vz;
    let sz = tx * vy - ty * vx;
    const sLen = Math.hypot(sx, sy, sz) || 1;
    sx /= sLen;
    sy /= sLen;
    sz /= sLen;

    // Taper width cleanly from planet head to tail tip
    const hw = headHalfWidth * Math.pow(1 - u, 1.35) + 0.04;
    const idx0 = i * 6;
    posArr[idx0] = px + sx * hw;
    posArr[idx0 + 1] = py + sy * hw;
    posArr[idx0 + 2] = pz + sz * hw;
    posArr[idx0 + 3] = px - sx * hw;
    posArr[idx0 + 4] = py - sy * hw;
    posArr[idx0 + 5] = pz - sz * hw;

    // Smooth additive brightness fade (black = 0 alpha under AdditiveBlending)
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

  // 1) Whisper-quiet concentric orbital rings in the horizontal X-Z plane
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
    opacity: 0.14,
    depthWrite: false,
  });
  const guideRings = new THREE.LineSegments(guideGeo, guideMat);
  guideRings.renderOrder = 1;
  group.add(guideRings);

  // 2) Subtle fading golden wake trailing behind the sun along -Y
  //    + faint forward vector ray ahead along +Y hinting at the climb toward AGI & ASI
  const sunWake = createRibbonTrail(WAKE_PTS, 2);
  const sunForwardRay = createRibbonTrail(18, 2);
  const sunColor = new THREE.Color('#f5be67');
  const sunRayColor = new THREE.Color('#ffe0a8');
  group.add(sunWake.mesh, sunWake.line, sunForwardRay.mesh, sunForwardRay.line);

  // 3) Preallocated sprites + helical comet wakes for all 9 labs
  interface LabEntry {
    id: LabId;
    slot: number;
    color: THREE.Color;
    sprite: THREE.Sprite;
    wake: RibbonTrail;
    currentR: number;
    targetR: number;
    wasActive: boolean;
    pos: Vec3;
  }

  const labEntries = new Map<LabId, LabEntry>();
  LAB_ORDER.forEach((id, slot) => {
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
    group.add(sprite);

    const wake = createRibbonTrail(WAKE_PTS, 3);
    wake.mesh.visible = false;
    wake.line.visible = false;
    group.add(wake.mesh, wake.line);

    labEntries.set(id, {
      id,
      slot,
      color: new THREE.Color(lab.color),
      sprite,
      wake,
      currentR: INNER_R + slot * 8,
      targetR: INNER_R + slot * 8,
      wasActive: false,
      pos: { x: SUN_X, y: SUN_Y, z: SUN_Z },
    });
  });

  // 4) Selection halo ring + radial golden tether from sun to selected model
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
  group.add(selRing);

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
  group.add(tetherLine);

  const tmpProj = new THREE.Vector3();
  let lastActiveCache: ActiveHelixModel[] = [];

  function computeTargets(state: HelixState): Map<LabId, { release: TimedRelease; targetR: number }> {
    const active = activeReleasesAt(state.t);
    const map = new Map<LabId, { release: TimedRelease; targetR: number }>();
    if (!active.length) return map;

    if (state.lens === 'intelligence') {
      let topIdx = -Infinity;
      for (const r of active) {
        if (r.index > topIdx) topIdx = r.index;
      }
      for (const r of active) {
        const gap = Math.max(0, topIdx - r.index);
        const targetR = Math.min(MAX_R, INNER_R + gap * 3.05);
        map.set(r.lab, { release: r, targetR });
      }
    } else {
      let minC = Infinity;
      for (const r of active) {
        const c = costPerIndex(r);
        if (c < minC) minC = c;
      }
      const floor = Math.max(0.001, minC);
      for (const r of active) {
        const logRatio = Math.max(0, Math.log10(costPerIndex(r) / floor));
        const targetR = Math.min(MAX_R, INNER_R + logRatio * 48);
        map.set(r.lab, { release: r, targetR });
      }
    }
    return map;
  }

  return {
    group,
    corePosition: () => ({ x: SUN_X, y: SUN_Y, z: SUN_Z }),
    activeModels: () => lastActiveCache,
    update(state, simTime, dt, visible, camera) {
      group.visible = visible;
      if (!visible) return;

      const targets = computeTargets(state);
      const radiusLerp = 1 - Math.exp(-Math.min(0.1, Math.max(0.001, dt)) * 7.5);

      // How tilted is the camera? (0 when top-down, 1 when horizontal sideways)
      const camDx = camera.position.x - SUN_X;
      const camDy = camera.position.y - SUN_Y;
      const camDz = camera.position.z - SUN_Z;
      const camHoriz = Math.hypot(camDx, camDz);
      const tiltFactor = Math.min(1, camHoriz / Math.max(1, Math.hypot(camHoriz, camDy)));

      // Update soft golden sun wake trailing straight downward along -Y
      // (subtle from top-down, richer when tilted sideways in 3D)
      for (let i = 0; i < WAKE_PTS; i++) {
        const u = i / (WAKE_PTS - 1);
        sunWake.spine[i * 3] = SUN_X;
        sunWake.spine[i * 3 + 1] = SUN_Y - 4.0 - u * SUN_WAKE_DROP;
        sunWake.spine[i * 3 + 2] = SUN_Z;
      }
      const wakeVis = 0.18 + tiltFactor * 0.62;
      updateRibbonFromSpine(sunWake, WAKE_PTS, camera.position, sunColor, 1.9, wakeVis, 0.34);

      // Update whisper-faint forward vector ray pointing along +Y (path ahead toward AGI & ASI)
      for (let i = 0; i < 18; i++) {
        const u = i / 17;
        sunForwardRay.spine[i * 3] = SUN_X;
        sunForwardRay.spine[i * 3 + 1] = SUN_Y + 6.0 + u * SUN_RAY_LEN;
        sunForwardRay.spine[i * 3 + 2] = SUN_Z;
      }
      const rayVis = 0.08 + tiltFactor * 0.42;
      updateRibbonFromSpine(sunForwardRay, 18, camera.position, sunRayColor, 0.68, rayVis, 0.28);

      const nextActive: ActiveHelixModel[] = [];
      let selectedEntry: LabEntry | null = null;

      for (const id of LAB_ORDER) {
        const entry = labEntries.get(id)!;
        const info = targets.get(id);
        if (!info) {
          entry.wasActive = false;
          entry.sprite.visible = false;
          entry.wake.mesh.visible = false;
          entry.wake.line.visible = false;
          continue;
        }

        entry.targetR = info.targetR;
        if (!entry.wasActive) {
          entry.currentR = info.targetR;
          entry.wasActive = true;
        } else {
          entry.currentR += (entry.targetR - entry.currentR) * radiusLerp;
        }

        const lab = LABS[id];
        const thetaNow =
          lab.laneAngle +
          simTime * ORBIT_OMEGA +
          0.045 * Math.sin(simTime * 0.26 + entry.slot * 1.3);

        const px = SUN_X + Math.cos(thetaNow) * entry.currentR;
        const py = SUN_Y;
        const pz = SUN_Z + Math.sin(thetaNow) * entry.currentR;
        entry.pos = { x: px, y: py, z: pz };

        const isSelected = info.release.id === state.selectedId;
        const dimmed = state.soloLab !== null && state.soloLab !== id;

        entry.sprite.visible = true;
        entry.sprite.position.set(px, py, pz);
        entry.sprite.scale.setScalar(isSelected ? 12.6 : 10.2);
        entry.sprite.material.opacity = dimmed ? 0.2 : 1.0;

        // Build smooth 48-point helical corkscrew wake trailing along -Y
        const spine = entry.wake.spine;
        for (let i = 0; i < WAKE_PTS; i++) {
          const u = i / (WAKE_PTS - 1);
          const a = thetaNow - u * WAKE_SWEEP;
          const rk = entry.currentR * (1 - u * 0.03);
          spine[i * 3] = SUN_X + Math.cos(a) * rk;
          spine[i * 3 + 1] = SUN_Y - u * WAKE_DROP;
          spine[i * 3 + 2] = SUN_Z + Math.sin(a) * rk;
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
          pos: entry.pos,
          radius: entry.currentR,
          targetRadius: entry.targetR,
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
      for (const entry of labEntries.values()) {
        entry.sprite.material.dispose();
        entry.wake.geo.dispose();
        entry.wake.mat.dispose();
        entry.wake.lineGeo.dispose();
        entry.wake.lineMat.dispose();
      }
    },
  };
}
