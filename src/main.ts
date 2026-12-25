import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './style.css';
import { createMotionState } from './motion';
import { createScene } from './scene';
import { createOrbit, type CameraTarget } from './orbit';
import { createSound, renderOfflineDsp } from './audio';
import { BODIES, phaseIndex, type BodyId } from './orbitSystem';
import {
  TIMED_RELEASES,
  labActiveReleaseAt,
  labFirstRelease,
  type LabId,
  type TimedRelease,
} from './data/releases';
import type { HelixLens, HelixView } from './helix';
import { createHelixUi } from './helixUi';

const app = document.getElementById('app')!;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const tip = document.getElementById('tip')!;
const soundBtn = document.getElementById('sound-toggle') as HTMLButtonElement;
const pauseBtn = document.getElementById('pause-toggle') as HTMLButtonElement;
const modeCycleBtn = document.getElementById('mode-cycle') as HTMLButtonElement;
const modeHelixBtn = document.getElementById('mode-helix') as HTMLButtonElement;
const helixUiRoot = document.getElementById('helix-ui')!;

const motion = createMotionState();
const sound = createSound();

function helixHomePose(): CameraTarget {
  const narrow = window.innerWidth <= 900;
  return narrow
    ? { yaw: 0.08, elev: 1.12, depth: 0.02, panX: 0, panY: -2 }
    : { yaw: 0.08, elev: 1.05, depth: 0.05, panX: 34, panY: -22 };
}

function helixFullPose(): CameraTarget {
  const narrow = window.innerWidth <= 900;
  return narrow
    ? { yaw: -0.56, elev: 0.24, depth: 0.22, panX: 0, panY: -8 }
    : { yaw: -0.56, elev: 0.24, depth: 0.08, panX: 14, panY: -6 };
}

function helixPoseFor(view: HelixView): CameraTarget {
  return view === 'full' ? helixFullPose() : helixHomePose();
}

let hovered: BodyId | null = null;
let frozenPhase = false;
let railLock = 0;
let lastPhase = -1;
let pinnedNow: number | null = null;
let lastFrameNow = performance.now();

// ------------------------------------------------------------ tooltip
let tipFor: BodyId | 'helix-core' | null = null;
function placeTip(x: number, y: number) {
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  const tx = Math.min(window.innerWidth - tw - 12, Math.max(12, x + 16));
  const ty = Math.min(window.innerHeight - th - 12, Math.max(12, y + 16));
  tip.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
}

function setHelixCoreTip(on: boolean) {
  if (!on) {
    if (tipFor === 'helix-core') {
      tipFor = null;
      app.classList.remove('is-hovering');
      tip.classList.remove('is-visible');
    }
    return;
  }
  app.classList.add('is-hovering');
  if (tipFor !== 'helix-core') {
    tipFor = 'helix-core';
    tip.style.setProperty('--tip-accent', '#f2b35f');
    tip.innerHTML =
      '<strong>Frontier Core</strong>Highest Intelligence Index achieved at this moment, climbing toward AGI &amp; ASI.';
  }
  placeTip(motion.pointerX, motion.pointerY);
  tip.classList.add('is-visible');
}

function setHoverState(id: BodyId | null) {
  hovered = id;
  app.classList.toggle('is-hovering', !!id);
  if (!id) {
    tipFor = null;
    tip.classList.remove('is-visible');
    return;
  }
  if (tipFor !== id) {
    tipFor = id;
    const body = BODIES[id];
    tip.style.setProperty('--tip-accent', body.accent);
    tip.innerHTML = `<strong>${body.label}</strong>${body.blurb}`;
  }
  placeTip(motion.pointerX, motion.pointerY);
  tip.classList.add('is-visible');
}

// ------------------------------------------------------------ stations
/** Pin a clicked station for 8 seconds, then return control to the orbits. */
function pinPhase(index: number) {
  frozenPhase = true;
  window.clearTimeout(railLock);
  railLock = window.setTimeout(() => {
    frozenPhase = false;
  }, 8000);
  pinnedNow = index;
  lastPhase = index;
  scene.setStation(index);
}

const orbit = createOrbit(motion);

function latestReleaseAt(t: number, soloLab: LabId | null): TimedRelease {
  const pool = soloLab ? TIMED_RELEASES.filter((r) => r.lab === soloLab) : TIMED_RELEASES;
  let best: TimedRelease | null = null;
  for (const r of pool) {
    if (r.t <= t + 0.005) best = r;
  }
  return best ?? pool[0] ?? TIMED_RELEASES[0];
}

// ------------------------------------------------------------ scene
const scene = createScene(canvas, motion, {
  onBeforeFrame(now, simTime) {
    const dt = Math.min(0.1, Math.max(0, (now - lastFrameNow) / 1000));
    lastFrameNow = now;
    orbit.step(now);

    if (motion.mode === 'helix') {
      if (helixUi.isPlaying() && !motion.paused) {
        const cur = scene.helixState();
        let nextT = cur.t + dt * 0.075 * helixUi.playbackSpeed();
        if (nextT >= 1) {
          nextT = 1;
          helixUi.setPlaying(false);
        }
        const latest = latestReleaseAt(nextT, cur.soloLab);
        scene.setHelixState({ t: nextT, selectedId: latest.id });
        helixUi.sync(scene.helixState());
      }
      return;
    }

    const pinned = frozenPhase && lastPhase >= 0 ? lastPhase : null;
    const idx = pinned ?? phaseIndex(simTime);
    if (idx !== lastPhase || pinned !== pinnedNow) {
      lastPhase = idx;
      pinnedNow = pinned;
      scene.setStation(pinned);
    }
  },
  onHover(id) {
    setHoverState(id);
  },
  onSelect(id) {
    void sound.start();
    syncSoundUi();
    if (!id) {
      frozenPhase = false;
      window.clearTimeout(railLock);
      pinnedNow = null;
      scene.setStation(null);
      setHoverState(null);
      return;
    }
    setHoverState(id);
    const phaseFor: Partial<Record<BodyId, number>> = {
      gpt: 0,
      claude: 2,
      gemini: 4,
      deepseek: 8,
    };
    const idx = phaseFor[id];
    if (idx !== undefined) {
      sound.chime(idx);
      pinPhase(idx);
    } else {
      sound.chime(3);
    }
  },
  onStation(index) {
    void sound.start();
    syncSoundUi();
    sound.chime(index);
    pinPhase(index);
  },
  onHelixSelect(release) {
    void sound.start();
    syncSoundUi();
    const idx = TIMED_RELEASES.findIndex((r) => r.id === release.id);
    sound.chime(Math.max(0, idx));
    scene.setHelixState({ selectedId: release.id });
    helixUi.setCardOpen(true);
    helixUi.sync(scene.helixState());
  },
  onHelixEmptyClick() {
    const cur = scene.helixState();
    if (cur.selectedId !== null || cur.soloLab !== null || helixUi.isCardOpen()) {
      scene.setHelixState({ selectedId: null, soloLab: null });
      helixUi.setCardOpen(false);
      helixUi.sync(scene.helixState());
    }
  },
  onHelixCoreHover(on) {
    setHelixCoreTip(on);
  },
});

function stepHelixMilestone(delta: -1 | 1) {
  helixUi.setPlaying(false);
  const cur = scene.helixState();
  const pool = cur.soloLab ? TIMED_RELEASES.filter((r) => r.lab === cur.soloLab) : TIMED_RELEASES;
  const curId = cur.selectedId ?? latestReleaseAt(cur.t, cur.soloLab).id;
  const idx = Math.max(0, pool.findIndex((r) => r.id === curId));
  const next = pool[Math.max(0, Math.min(pool.length - 1, idx + delta))];
  if (!next) return;
  scene.setHelixState({ t: next.t, selectedId: next.id });
  if (window.innerWidth > 900) helixUi.setCardOpen(true);
  helixUi.sync(scene.helixState());
  void sound.start();
  syncSoundUi();
  sound.chime(TIMED_RELEASES.indexOf(next));
}

// ------------------------------------------------------------ Helix UI & mode switch
const helixUi = createHelixUi(helixUiRoot, scene.helixState(), {
  onScrub(t, nearest) {
    helixUi.setPlaying(false);
    scene.setHelixState({ t, selectedId: nearest.id });
    helixUi.sync(scene.helixState());
  },
  onSelectRelease(release) {
    helixUi.setPlaying(false);
    scene.setHelixState({ t: release.t, selectedId: release.id });
    helixUi.sync(scene.helixState());
    void sound.start();
    syncSoundUi();
    sound.chime(TIMED_RELEASES.indexOf(release));
  },
  onStepRelease(delta) {
    stepHelixMilestone(delta);
  },
  onClickLab(lab: LabId) {
    helixUi.setPlaying(false);
    const cur = scene.helixState();
    const activeRel = labActiveReleaseAt(lab, cur.t);
    if (!activeRel) {
      // Lab did not exist yet at date t: jump straight to its first release!
      const first = labFirstRelease(lab);
      if (!first) return;
      scene.setHelixState({ t: first.t, selectedId: first.id, soloLab: null });
      if (window.innerWidth > 900) helixUi.setCardOpen(true);
      helixUi.sync(scene.helixState());
      void sound.start();
      syncSoundUi();
      sound.chime(TIMED_RELEASES.indexOf(first));
      return;
    }
    if (cur.soloLab === lab) {
      scene.setHelixState({ soloLab: null });
    } else if (cur.selectedId === activeRel.id) {
      scene.setHelixState({ soloLab: lab });
    } else {
      scene.setHelixState({ selectedId: activeRel.id, soloLab: null });
      if (window.innerWidth > 900) helixUi.setCardOpen(true);
      void sound.start();
      syncSoundUi();
      sound.chime(TIMED_RELEASES.indexOf(activeRel));
    }
    helixUi.sync(scene.helixState());
  },
  onChangeLens(lens: HelixLens) {
    scene.setHelixState({ lens });
    helixUi.sync(scene.helixState());
  },
  onChangeView(view: HelixView) {
    scene.setHelixState({ view });
    const target = helixPoseFor(view);
    orbit.setHomePose(target);
    orbit.flyTo(target, 680, motion.reduced);
    helixUi.sync(scene.helixState());
  },
  onTogglePlay(on) {
    if (on && scene.helixState().t >= 0.99) {
      const first = latestReleaseAt(0, scene.helixState().soloLab);
      scene.setHelixState({ t: 0, selectedId: first.id });
    }
    if (on && motion.paused) {
      motion.paused = false;
      syncPauseUi();
    }
    helixUi.sync(scene.helixState());
  },
});

function setMode(next: 'cycle' | 'helix', instant = motion.reduced) {
  if (motion.mode === next && app.classList.contains('is-helix') === (next === 'helix')) return;
  motion.mode = next;
  const isHelix = next === 'helix';
  app.classList.toggle('is-helix', isHelix);
  helixUiRoot.setAttribute('aria-hidden', String(!isHelix));
  modeCycleBtn.classList.toggle('is-active', !isHelix);
  modeCycleBtn.setAttribute('aria-pressed', String(!isHelix));
  modeHelixBtn.classList.toggle('is-active', isHelix);
  modeHelixBtn.setAttribute('aria-pressed', String(isHelix));

  if (isHelix) {
    setHoverState(null);
    if (window.innerWidth <= 900) helixUi.setCardOpen(false);
    const home = helixPoseFor(scene.helixState().view);
    orbit.setHomePose(home);
    orbit.flyTo(home, 680, instant);
    helixUi.sync(scene.helixState());
    requestAnimationFrame(() => helixUi.redraw());
  } else {
    helixUi.setPlaying(false);
    orbit.setHomePose(null);
    orbit.reset(instant);
  }
}

modeCycleBtn.addEventListener('click', () => {
  void sound.start();
  syncSoundUi();
  setMode('cycle');
});
modeHelixBtn.addEventListener('click', () => {
  void sound.start();
  syncSoundUi();
  setMode('helix');
});

window.addEventListener(
  'pointermove',
  (ev) => {
    motion.pointerX = ev.clientX;
    motion.pointerY = ev.clientY;
    if (hovered || tipFor === 'helix-core') placeTip(ev.clientX, ev.clientY);
  },
  { passive: true },
);

// ------------------------------------------------------------ playback switches
function syncSoundUi() {
  soundBtn.setAttribute('aria-pressed', String(sound.isEnabled()));
}
soundBtn.addEventListener('click', () => {
  void sound.start();
  sound.toggle();
  syncSoundUi();
});

function syncPauseUi() {
  pauseBtn.setAttribute('aria-pressed', String(motion.paused));
}
function togglePause() {
  motion.paused = !motion.paused;
  syncPauseUi();
}
pauseBtn.addEventListener('click', togglePause);

window.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0) return;
  void sound.start();
  syncSoundUi();
});
window.addEventListener('keydown', () => {
  void sound.start();
  syncSoundUi();
});

window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Space' && !(ev.target instanceof HTMLButtonElement)) {
    ev.preventDefault();
    togglePause();
  } else if ((ev.key === 'h' || ev.key === 'H') && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
    const target = ev.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    setMode(motion.mode === 'helix' ? 'cycle' : 'helix');
  } else if (motion.mode === 'helix' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
    const target = ev.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    ev.preventDefault();
    stepHelixMilestone(ev.key === 'ArrowLeft' ? -1 : 1);
  } else if (ev.key === 'Escape') {
    if (motion.mode === 'helix') {
      const cur = scene.helixState();
      if (cur.selectedId !== null || cur.soloLab !== null || helixUi.isCardOpen()) {
        scene.setHelixState({ selectedId: null, soloLab: null });
        helixUi.setCardOpen(false);
        helixUi.sync(scene.helixState());
      }
    } else if (frozenPhase || pinnedNow !== null) {
      frozenPhase = false;
      window.clearTimeout(railLock);
      pinnedNow = null;
      scene.setStation(null);
      setHoverState(null);
    }
  }
});

// ------------------------------------------------------------ boot
syncSoundUi();
syncPauseUi();
if (window.location.hash === '#helix') {
  setMode('helix', true);
}

(window as unknown as { __orbit?: unknown }).__orbit = {
  motion,
  sound,
  renderOfflineDsp,
  scene,
  orbit,
  setMode,
  syncHelix: () => helixUi.sync(scene.helixState()),
  get mode() {
    return motion.mode;
  },
  get phase() {
    return lastPhase;
  },
  get hovered() {
    return hovered;
  },
  get time() {
    return scene.time();
  },
};
