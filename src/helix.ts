// 3D Helical Vortex layer: maps chronological AI history (2023 to Dec 2026)
// along an ascending golden frontier spine with 9 orbiting lab spirals and
// clickable sourced milestone beacons. Zero per-frame geometry allocation.
import * as THREE from 'three';
import {
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  YEAR_TICKS,
  smoothFrontierAt,
  type LabId,
  type TimedRelease,
} from './data/releases';
import { DEEPSEEK_CX, DEEPSEEK_CZ, type Vec3 } from './orbitSystem';

export type HelixGeometryMode = 'ascending' | 'straight';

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
  /** Normalized timeline position in [0.02, 1]. */
  t: number;
  geometry: HelixGeometryMode;
  selectedId: string;
  soloLab: LabId | null;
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
  dispose(): void;
}

const TAU = Math.PI * 2;
const SPINE_HALF_LEN = 114;
const SPINE_SEGS = 160;
const SPINE_RADIAL = 8;
const LAB_SEGS = 180;
const LAB_RADIAL = 5;

export function createHelixLayer(
  textures: Record<BrandIconKind, THREE.CanvasTexture>,
): HelixLayer {
  const group = new THREE.Group();
  group.visible = false;

  let geomMode: HelixGeometryMode = 'ascending';

  const corePositionAt = (u: number): Vec3 => {
    const t = Math.max(0, Math.min(1, u));
    const x = DEEPSEEK_CX + (t - 0.5) * SPINE_HALF_LEN * 2;
    const score = smoothFrontierAt(t);
    const y = geomMode === 'ascending' ? (score - 38) * 1.38 + 8 : 6;
    return { x, y, z: DEEPSEEK_CZ };
  };

  // Precompute each lab's release timestamps for SOTA tightening pulses along its helix
  const labReleaseTs: Record<LabId, number[]> = {
    openai: [],
    anthropic: [],
    google: [],
    deepseek: [],
    qwen: [],
    xai: [],
    kimi: [],
    glm: [],
    mistral: [],
  };
  for (const r of TIMED_RELEASES) {
    labReleaseTs[r.lab].push(r.t);
  }

  const labPositionAt = (labId: LabId, u: number): Vec3 => {
    const lab = LABS[labId];
    const c = corePositionAt(u);
    let pull = 0;
    for (const rt of labReleaseTs[labId]) {
      const d = (u - rt) / 0.065;
      pull = Math.max(pull, Math.exp(-d * d));
    }
    const r = lab.radius * (1 - 0.34 * pull);
    const angle = lab.phase + u * TAU * lab.turns;
    return {
      x: c.x,
      y: c.y + Math.sin(angle) * r,
      z: c.z + Math.cos(angle) * r,
    };
  };

  // 1) Golden Frontier Spine ("AI as a whole") + dashed future preview
  const spineMat = new THREE.MeshBasicMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const spineMesh = new THREE.Mesh(new THREE.BufferGeometry(), spineMat);
  spineMesh.renderOrder = 2;
  group.add(spineMesh);

  const spineFutureMat = new THREE.LineDashedMaterial({
    color: '#f5be67',
    transparent: true,
    opacity: 0.24,
    dashSize: 3.6,
    gapSize: 3.4,
    depthWrite: false,
  });
  const spineFutureLine = new THREE.Line(new THREE.BufferGeometry(), spineFutureMat);
  group.add(spineFutureLine);

  // 2) Year reference rings perpendicular to the X time spine (in the Y-Z plane)
  const yearRingsMat = new THREE.LineBasicMaterial({
    color: '#9db4df',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const yearRings = new THREE.LineSegments(new THREE.BufferGeometry(), yearRingsMat);
  group.add(yearRings);

  // 3) 9 Lab helical tubes + leading brand emblems at the wavefront
  const labMeshes = new Map<
    LabId,
    {
      tube: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      sprite: THREE.Sprite;
    }
  >();

  for (const id of LAB_ORDER) {
    const lab = LABS[id];
    const mat = new THREE.MeshBasicMaterial({
      color: lab.color,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const tube = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    tube.renderOrder = 2;
    group.add(tube);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures[lab.icon],
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      }),
    );
    sprite.scale.setScalar(9.4);
    sprite.renderOrder = 6;
    group.add(sprite);

    labMeshes.set(id, { tube, mat, sprite });
  }

  // 4) Clickable milestone beacons positioned along each lab's spiral
  const beaconGeo = new THREE.SphereGeometry(2.1, 14, 12);
  const beacons = TIMED_RELEASES.map((release) => {
    const mat = new THREE.MeshBasicMaterial({
      color: LABS[release.lab].color,
      transparent: true,
      opacity: 0.94,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    mesh.renderOrder = 5;
    group.add(mesh);
    return { release, mesh, mat };
  });

  // Selection halo ring around the active milestone beacon
  const selRingMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selRing = new THREE.Mesh(new THREE.RingGeometry(3.5, 4.4, 32), selRingMat);
  selRing.renderOrder = 6;
  group.add(selRing);

  const rebuildGeometries = (mode: HelixGeometryMode) => {
    geomMode = mode;

    // Spine tube + future line
    const spinePts: THREE.Vector3[] = [];
    for (let i = 0; i <= SPINE_SEGS; i++) {
      const p = corePositionAt(i / SPINE_SEGS);
      spinePts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const spineCurve = new THREE.CatmullRomCurve3(spinePts);
    spineMesh.geometry.dispose();
    spineMesh.geometry = new THREE.TubeGeometry(spineCurve, SPINE_SEGS, 1.05, SPINE_RADIAL, false);

    spineFutureLine.geometry.dispose();
    spineFutureLine.geometry = new THREE.BufferGeometry().setFromPoints(spinePts);
    spineFutureLine.computeLineDistances();

    // Year reference rings (in Y-Z plane around each year's core center)
    const ringVerts: number[] = [];
    const segs = 56;
    const ringR = 59;
    for (const yr of YEAR_TICKS) {
      const c = corePositionAt(yr.t);
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * TAU;
        const a1 = ((s + 1) / segs) * TAU;
        ringVerts.push(
          c.x,
          c.y + Math.sin(a0) * ringR,
          c.z + Math.cos(a0) * ringR,
          c.x,
          c.y + Math.sin(a1) * ringR,
          c.z + Math.cos(a1) * ringR,
        );
      }
    }
    yearRings.geometry.dispose();
    yearRings.geometry = new THREE.BufferGeometry();
    yearRings.geometry.setAttribute('position', new THREE.Float32BufferAttribute(ringVerts, 3));

    // Lab helical ribbons
    for (const id of LAB_ORDER) {
      const entry = labMeshes.get(id)!;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= LAB_SEGS; i++) {
        const p = labPositionAt(id, i / LAB_SEGS);
        pts.push(new THREE.Vector3(p.x, p.y, p.z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      entry.tube.geometry.dispose();
      entry.tube.geometry = new THREE.TubeGeometry(curve, LAB_SEGS, 0.44, LAB_RADIAL, false);
    }

    // Reposition milestone beacons onto the rebuilt spirals
    for (const b of beacons) {
      const p = labPositionAt(b.release.lab, b.release.t);
      b.mesh.position.set(p.x, p.y, p.z);
    }
  };

  rebuildGeometries('ascending');

  const tmpProj = new THREE.Vector3();

  return {
    group,
    corePositionAt,
    milestonePosition: (release) => labPositionAt(release.lab, release.t),
    yearAnchors: () =>
      YEAR_TICKS.map((yr) => {
        const c = corePositionAt(yr.t);
        return { label: yr.label, t: yr.t, pos: { x: c.x, y: c.y - 62, z: c.z } };
      }),
    update(state, simTime, visible, camera) {
      group.visible = visible;
      if (!visible) return;

      if (state.geometry !== geomMode) {
        rebuildGeometries(state.geometry);
      }

      const t = Math.max(0.015, Math.min(1, state.t));
      const spineDrawSegs = Math.max(1, Math.round(t * SPINE_SEGS));
      spineMesh.geometry.setDrawRange(0, spineDrawSegs * SPINE_RADIAL * 6);
      spineFutureLine.visible = t < 0.99;

      const selected = TIMED_RELEASES.find((r) => r.id === state.selectedId) ?? TIMED_RELEASES[TIMED_RELEASES.length - 1];
      const highlightLab = state.soloLab ?? selected.lab;

      const labDrawSegs = Math.max(1, Math.round(t * LAB_SEGS));
      const labDrawCount = labDrawSegs * LAB_RADIAL * 6;

      for (const id of LAB_ORDER) {
        const entry = labMeshes.get(id)!;
        entry.tube.geometry.setDrawRange(0, labDrawCount);
        const isHi = id === highlightLab;
        if (state.soloLab) {
          entry.mat.opacity = isHi ? 0.88 : 0.07;
          entry.sprite.material.opacity = isHi ? 1 : 0.16;
        } else {
          entry.mat.opacity = isHi ? 0.8 : 0.25;
          entry.sprite.material.opacity = isHi ? 1 : 0.84;
        }
        const p = labPositionAt(id, t);
        entry.sprite.position.set(p.x, p.y, p.z);
        entry.sprite.scale.setScalar(isHi ? 11.4 : 8.6);
      }

      const pulse = 1 + 0.14 * Math.sin(simTime * 3.8);
      for (const b of beacons) {
        const unlocked = b.release.t <= t + 0.012;
        const isSel = b.release.id === selected.id;
        const matchesSolo = !state.soloLab || state.soloLab === b.release.lab;
        b.mesh.visible = unlocked;
        if (!unlocked) continue;
        b.mat.color.set(isSel ? '#ffffff' : LABS[b.release.lab].color);
        b.mat.opacity = isSel ? 1 : matchesSolo ? 0.92 : 0.18;
        b.mesh.scale.setScalar(isSel ? 1.55 * pulse : matchesSolo ? 1.0 : 0.72);
        if (isSel) {
          selRing.visible = true;
          selRing.position.copy(b.mesh.position);
          selRing.lookAt(camera.position);
          selRing.scale.setScalar(0.95 + 0.18 * Math.sin(simTime * 3.8));
        }
      }
      if (selected.t > t + 0.012) {
        selRing.visible = false;
      }
    },
    pickMilestone(clientX, clientY, camera, canvasRect, state) {
      const t = Math.max(0.015, Math.min(1, state.t));
      let best: TimedRelease | null = null;
      let bestD = 22;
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
      spineFutureLine.geometry.dispose();
      spineFutureMat.dispose();
      yearRings.geometry.dispose();
      yearRingsMat.dispose();
      beaconGeo.dispose();
      for (const b of beacons) b.mat.dispose();
      selRing.geometry.dispose();
      selRingMat.dispose();
      for (const entry of labMeshes.values()) {
        entry.tube.geometry.dispose();
        entry.mat.dispose();
        entry.sprite.material.dispose();
      }
    },
  };
}
