// Data-driven 3D Helical Observatory:
// - X axis: chronological time (Mar 2023 to Dec 2026)
// - Y axis: Frontier Intelligence Index (climbing golden scaling-law spine)
// - Radius from golden spine: each lab's REAL gap to #1 SOTA (0 = hugging the core)
// - Angle around spine: 9 dedicated radial lanes rotating through one slow, clean sweep
//   so tracks never tangle into spaghetti, and only the active lab spotlights cleanly.
import * as THREE from 'three';
import {
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  YEAR_TICKS,
  labFirstReleaseT,
  labGapToFrontierAt,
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
  | 'mistral';

export interface HelixState {
  /** Normalized timeline position in [0.015, 1]. */
  t: number;
  selectedId: string;
  soloLab: LabId | null;
}

export interface MilestoneLabelAnchor {
  id: string;
  text: string;
  lab: LabId;
  t: number;
  isSelected: boolean;
  isLandmark: boolean;
  pos: Vec3;
}

export interface HelixLayer {
  group: THREE.Group;
  corePositionAt(t: number): Vec3;
  milestonePosition(release: TimedRelease): Vec3;
  update(state: HelixState, simTime: number, visible: boolean, camera: THREE.Camera): void;
  pickMilestone(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    canvasRect: { left: number; top: number; width: number; height: number },
    state: HelixState,
  ): TimedRelease | null;
  yearAnchors(): ReadonlyArray<{ label: string; t: number; pos: Vec3 }>;
  scaleAnchors(): ReadonlyArray<{ label: string; pos: Vec3 }>;
  milestoneAnchors(state: HelixState): ReadonlyArray<MilestoneLabelAnchor>;
  dispose(): void;
}

const TAU = Math.PI * 2;
const SPINE_HALF_LEN = 114;
const SPINE_SEGS = 160;
const SPINE_RADIAL = 8;
const LAB_SEGS = 160;
const LAB_RADIAL = 5;
/** Single gentle helical sweep across 4 years (0.85 turns: legible vortex, zero hairball). */
const HELIX_SWEEP_TURNS = 0.85;

function scoreToY(score: number): number {
  return (score - 38) * 1.45 + 10;
}

function gapToRadius(gap: number): number {
  // #1 SOTA (gap = 0) hugs the golden spine at r = 7; trailing labs sit proportionally wider.
  return 7 + Math.min(28, gap) * 1.48;
}

export function createHelixLayer(
  textures: Record<BrandIconKind, THREE.CanvasTexture>,
): HelixLayer {
  const group = new THREE.Group();
  group.visible = false;

  const corePositionAt = (u: number): Vec3 => {
    const t = Math.max(0, Math.min(1, u));
    const x = DEEPSEEK_CX + (t - 0.5) * SPINE_HALF_LEN * 2;
    const y = scoreToY(smoothFrontierAt(t));
    return { x, y, z: DEEPSEEK_CZ };
  };

  const labPositionAt = (labId: LabId, u: number): Vec3 => {
    const lab = LABS[labId];
    const c = corePositionAt(u);
    const gap = labGapToFrontierAt(labId, u);
    const r = gapToRadius(gap);
    const angle = lab.laneAngle + u * TAU * HELIX_SWEEP_TURNS;
    return {
      x: c.x,
      y: c.y + Math.sin(angle) * r,
      z: c.z + Math.cos(angle) * r,
    };
  };

  // 1) Golden Frontier Spine ("AI as a whole") + dashed future trajectory
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= SPINE_SEGS; i++) {
    const p = corePositionAt(i / SPINE_SEGS);
    spinePts.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const spineCurve = new THREE.CatmullRomCurve3(spinePts);
  const spineMat = new THREE.MeshBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const spineMesh = new THREE.Mesh(
    new THREE.TubeGeometry(spineCurve, SPINE_SEGS, 1.2, SPINE_RADIAL, false),
    spineMat,
  );
  spineMesh.renderOrder = 3;
  group.add(spineMesh);

  const spineFutureMat = new THREE.LineDashedMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.22,
    dashSize: 3.6,
    gapSize: 3.4,
    depthWrite: false,
  });
  const spineFutureGeo = new THREE.BufferGeometry().setFromPoints(spinePts);
  const spineFutureLine = new THREE.Line(spineFutureGeo, spineFutureMat);
  spineFutureLine.computeLineDistances();
  group.add(spineFutureLine);

  // 2) Subtle reference grid: horizontal Intelligence Index lines (20, 40, 60) + Year rings
  const gridVerts: number[] = [];
  const xMin = DEEPSEEK_CX - SPINE_HALF_LEN;
  const xMax = DEEPSEEK_CX + SPINE_HALF_LEN;
  for (const score of [20, 40, 60]) {
    const y = scoreToY(score);
    gridVerts.push(xMin, y, DEEPSEEK_CZ, xMax, y, DEEPSEEK_CZ);
  }
  // Year reference rings (compact radius around spine so temporal scale reads cleanly)
  const ringSegs = 48;
  const ringR = 44;
  for (const yr of YEAR_TICKS) {
    const c = corePositionAt(yr.t);
    for (let s = 0; s < ringSegs; s++) {
      const a0 = (s / ringSegs) * TAU;
      const a1 = ((s + 1) / ringSegs) * TAU;
      gridVerts.push(
        c.x,
        c.y + Math.sin(a0) * ringR,
        c.z + Math.cos(a0) * ringR,
        c.x,
        c.y + Math.sin(a1) * ringR,
        c.z + Math.cos(a1) * ringR,
      );
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridVerts, 3));
  const gridMat = new THREE.LineBasicMaterial({
    color: '#95add8',
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  });
  const refGrid = new THREE.LineSegments(gridGeo, gridMat);
  group.add(refGrid);

  // 3) 9 Lab helical ribbons (whisper-quiet by default; active lab spotlights cleanly!)
  // Each lab ribbon starts at its first tracked milestone so labs that launched in 2025/2026
  // don't clutter 2023 with phantom tracks.
  const labMeshes = new Map<
    LabId,
    {
      tube: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      sprite: THREE.Sprite;
      startT: number;
    }
  >();

  for (const id of LAB_ORDER) {
    const lab = LABS[id];
    const startT = Math.max(0, labFirstReleaseT(id) - 0.04);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= LAB_SEGS; i++) {
      const u = startT + (1 - startT) * (i / LAB_SEGS);
      const p = labPositionAt(id, u);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = new THREE.MeshBasicMaterial({
      color: lab.color,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, LAB_SEGS, 0.56, LAB_RADIAL, false),
      mat,
    );
    tube.renderOrder = 2;
    group.add(tube);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures[lab.icon],
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    sprite.scale.setScalar(8.6);
    sprite.renderOrder = 6;
    group.add(sprite);

    labMeshes.set(id, { tube, mat, sprite, startT });
  }

  // 4) Milestone beacons positioned directly on each lab's helical trajectory
  const beaconGeo = new THREE.SphereGeometry(2.0, 14, 12);
  const beacons = TIMED_RELEASES.map((release) => {
    const mat = new THREE.MeshBasicMaterial({
      color: LABS[release.lab].color,
      transparent: true,
      opacity: 0.94,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    const p = labPositionAt(release.lab, release.t);
    mesh.position.set(p.x, p.y, p.z);
    mesh.renderOrder = 5;
    group.add(mesh);
    return { release, mesh, mat, pos: p };
  });

  // Selection halo + radial tether connecting the selected milestone back to the golden spine
  const selRingMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.3, 32), selRingMat);
  selRing.renderOrder = 6;
  group.add(selRing);

  const tetherArr = new Float32Array(6);
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherArr, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const tetherLine = new THREE.Line(tetherGeo, tetherMat);
  tetherLine.renderOrder = 4;
  group.add(tetherLine);

  const tmpProj = new THREE.Vector3();

  return {
    group,
    corePositionAt,
    milestonePosition: (release) => labPositionAt(release.lab, release.t),
    yearAnchors: () =>
      YEAR_TICKS.map((yr) => {
        const c = corePositionAt(yr.t);
        return { label: yr.label, t: yr.t, pos: { x: c.x, y: c.y - 50, z: c.z } };
      }),
    scaleAnchors: () =>
      [20, 40, 60].map((score) => ({
        label: `IDX ${score}`,
        pos: { x: xMin - 10, y: scoreToY(score), z: DEEPSEEK_CZ },
      })),
    milestoneAnchors: (state) => {
      const t = Math.max(0.015, Math.min(1, state.t));
      const out: MilestoneLabelAnchor[] = [];
      for (const b of beacons) {
        if (b.release.t > t + 0.012) continue;
        const isSelected = b.release.id === state.selectedId;
        const isLandmark = !!b.release.landmark;
        const inSolo = state.soloLab !== null && b.release.lab === state.soloLab;
        if (!isSelected && !isLandmark && !inSolo) continue;
        if (state.soloLab && !inSolo && !isSelected) continue;
        out.push({
          id: b.release.id,
          text: b.release.shortLabel ?? b.release.model,
          lab: b.release.lab,
          t: b.release.t,
          isSelected,
          isLandmark,
          pos: { x: b.pos.x, y: b.pos.y + 5.6, z: b.pos.z },
        });
      }
      return out;
    },
    update(state, simTime, visible, camera) {
      group.visible = visible;
      if (!visible) return;

      const t = Math.max(0.015, Math.min(1, state.t));
      const spineDrawSegs = Math.max(1, Math.round(t * SPINE_SEGS));
      spineMesh.geometry.setDrawRange(0, spineDrawSegs * SPINE_RADIAL * 6);
      spineFutureLine.visible = t < 0.99;

      const selected =
        TIMED_RELEASES.find((r) => r.id === state.selectedId) ??
        TIMED_RELEASES[TIMED_RELEASES.length - 1];
      const highlightLab = state.soloLab ?? selected.lab;

      for (const id of LAB_ORDER) {
        const entry = labMeshes.get(id)!;
        const activeNow = t >= entry.startT + 0.004;
        entry.tube.visible = activeNow;
        entry.sprite.visible = activeNow;
        if (!activeNow) continue;

        const frac = Math.max(0.01, Math.min(1, (t - entry.startT) / Math.max(0.001, 1 - entry.startT)));
        const drawSegs = Math.max(1, Math.round(frac * LAB_SEGS));
        entry.tube.geometry.setDrawRange(0, drawSegs * LAB_RADIAL * 6);

        const isHi = id === highlightLab;
        if (state.soloLab) {
          entry.mat.opacity = isHi ? 0.92 : 0.05;
          entry.sprite.material.opacity = isHi ? 1 : 0.14;
        } else {
          // Spotlight ONLY the active lab cleanly; keep the other 8 as subtle cosmic filaments
          entry.mat.opacity = isHi ? 0.88 : 0.12;
          entry.sprite.material.opacity = isHi ? 1 : 0.72;
        }
        const p = labPositionAt(id, t);
        entry.sprite.position.set(p.x, p.y, p.z);
        entry.sprite.scale.setScalar(isHi ? 11.2 : 7.8);
      }

      const pulse = 1 + 0.13 * Math.sin(simTime * 3.6);
      let selShown = false;
      for (const b of beacons) {
        const unlocked = b.release.t <= t + 0.012;
        const isSel = b.release.id === selected.id;
        const isHiLab = b.release.lab === highlightLab;
        const matchesSolo = !state.soloLab || state.soloLab === b.release.lab;
        b.mesh.visible = unlocked;
        if (!unlocked) continue;
        b.mat.color.set(isSel ? '#ffffff' : LABS[b.release.lab].color);
        b.mat.opacity = isSel ? 1 : isHiLab ? 0.95 : matchesSolo ? 0.58 : 0.14;
        b.mesh.scale.setScalar(
          isSel ? 1.5 * pulse : b.release.landmark || isHiLab ? 1.05 : 0.72,
        );
        if (isSel) {
          selShown = true;
          selRing.visible = true;
          selRing.position.copy(b.mesh.position);
          selRing.lookAt(camera.position);
          selRing.scale.setScalar(0.95 + 0.16 * Math.sin(simTime * 3.6));

          const c = corePositionAt(b.release.t);
          tetherArr[0] = c.x;
          tetherArr[1] = c.y;
          tetherArr[2] = c.z;
          tetherArr[3] = b.pos.x;
          tetherArr[4] = b.pos.y;
          tetherArr[5] = b.pos.z;
          tetherGeo.attributes.position.needsUpdate = true;
          tetherLine.visible = true;
        }
      }
      if (!selShown) {
        selRing.visible = false;
        tetherLine.visible = false;
      }
    },
    pickMilestone(clientX, clientY, camera, canvasRect, state) {
      const t = Math.max(0.015, Math.min(1, state.t));
      let best: TimedRelease | null = null;
      let bestD = 24;
      for (const b of beacons) {
        if (b.release.t > t + 0.012) continue;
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
    },
    dispose() {
      spineMesh.geometry.dispose();
      spineMat.dispose();
      spineFutureGeo.dispose();
      spineFutureMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      beaconGeo.dispose();
      for (const b of beacons) b.mat.dispose();
      selRing.geometry.dispose();
      selRingMat.dispose();
      tetherGeo.dispose();
      tetherMat.dispose();
      for (const entry of labMeshes.values()) {
        entry.tube.geometry.dispose();
        entry.mat.dispose();
        entry.sprite.material.dispose();
      }
    },
  };
}
