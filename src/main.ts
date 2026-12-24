import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './style.css';
import { createMotionState } from './motion';
import { createScene } from './scene';
import { createOrbit, type CameraTarget } from './orbit';
import { createSound } from './audio';
import { BODIES, phaseIndex, type BodyId } from './orbitSystem';
import { TIMED_RELEASES, type LabId, type TimedRelease } from './data/releases';
import { createHelixUi, type HelixCamPreset } from './helixUi';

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

const HELIX_CAM_PRESETS: Record<HelixCamPreset, CameraTarget> = {
  headon: { yaw: Math.PI / 2, elev: 0.05, depth: -0.1, panX: 0, panY: 0 },
  vortex: { yaw: -0.44, elev: 0.2, depth: 0.05, panX: 18, panY: -2 },
  side: { yaw: 0, elev: 0.04, depth: 0.03, panX: 16, panY: 0 },
};

let hovered: BodyId | null = null;
let frozenPhase = false;
let railLock = 0;
let lastPhase = -1;
let pinnedNow: number | null = null;
let activeHelixPreset: HelixCamPreset | null = 'vortex';
let lastFrameNow = performance.now();

// ------------------------------------------------------------ tooltip
let tipFor: BodyId | null = null;
function placeTip(x: number, y: number) {
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  const tx = Math.min(window.innerWidth - tw - 12, Math.max(12, x + 16));
  const ty = Math.min(window.innerHeight - th - 12, Math.max(12, y + 16));
  tip.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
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

function nearestRelease(t: number, soloLab: LabId | null): TimedRelease {
  const pool = soloLab ? TIMED_RELEASES.filter((r) => r.lab === soloLab) : TIMED_RELEASES;
  let best = pool[0] ?? TIMED_RELEASES[0];
  let bestD = Infinity;
  for (const r of pool) {
    const d = Math.abs(r.t - t);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

// ------------------------------------------------------------ scene
const scene = createScene(canvas, motion, {
  onBeforeFrame(now, simTime) {
    const dt = Math.min(0.1, Math.max(0, (now - lastFrameNow) / 1000));
    lastFrameNow = now;
    orbit.step(now);

    if (motion.mode === 'helix') {
      if (motion.dragging && activeHelixPreset !== null) {
        activeHelixPreset = null;
        helixUi.sync(scene.helixState(), null);
      }
      if (helixUi.isPlaying() && !motion.paused) {
        const cur = scene.helixState();
        let nextT = cur.t + dt * 0.085;
        if (nextT >= 1) {
          nextT = 1;
          helixUi.setPlaying(false);
        }
        const nearest = nearestRelease(nextT, cur.soloLab);
        scene.setHelixState({ t: nextT, selectedId: nearest.id });
        helixUi.sync(scene.helixState(), activeHelixPreset);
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
    if (!id) return;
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
    helixUi.sync(scene.helixState(), activeHelixPreset);
  },
});

function stepHelixMilestone(delta: -1 | 1) {
  helixUi.setPlaying(false);
  const cur = scene.helixState();
  const pool = cur.soloLab ? TIMED_RELEASES.filter((r) => r.lab === cur.soloLab) : TIMED_RELEASES;
  const idx = Math.max(0, pool.findIndex((r) => r.id === cur.selectedId));
  const next = pool[Math.max(0, Math.min(pool.length - 1, idx + delta))];
  if (!next) return;
  scene.setHelixState({ t: next.t, selectedId: next.id });
  helixUi.setCardOpen(true);
  helixUi.sync(scene.helixState(), activeHelixPreset);
  void sound.start();
  syncSoundUi();
  sound.chime(TIMED_RELEASES.indexOf(next));
}

// ------------------------------------------------------------ Helix UI & mode switch
const helixUi = createHelixUi(helixUiRoot, scene.helixState(), {
  onScrub(t, nearest) {
    helixUi.setPlaying(false);
    scene.setHelixState({ t, selectedId: nearest.id });
    helixUi.sync(scene.helixState(), activeHelixPreset);
  },
  onSelectRelease(release) {
    helixUi.setPlaying(false);
    scene.setHelixState({ t: release.t, selectedId: release.id });
    helixUi.sync(scene.helixState(), activeHelixPreset);
    void sound.start();
    syncSoundUi();
    sound.chime(TIMED_RELEASES.indexOf(release));
  },
  onStepRelease(delta) {
    stepHelixMilestone(delta);
  },
  onToggleSolo(lab) {
    const cur = scene.helixState();
    const sel = TIMED_RELEASES.find((r) => r.id === cur.selectedId);
    const nextSel = lab && sel && sel.lab !== lab ? nearestRelease(cur.t, lab).id : cur.selectedId;
    scene.setHelixState({ soloLab: lab, selectedId: nextSel });
    helixUi.sync(scene.helixState(), activeHelixPreset);
  },
  onCameraPreset(preset: HelixCamPreset) {
    activeHelixPreset = preset;
    orbit.flyTo(HELIX_CAM_PRESETS[preset], 560);
    helixUi.sync(scene.helixState(), activeHelixPreset);
  },
  onTogglePlay(on) {
    if (on && scene.helixState().t >= 0.99) {
      const first = nearestRelease(0.015, scene.helixState().soloLab);
      scene.setHelixState({ t: 0.015, selectedId: first.id });
    }
    if (on && motion.paused) {
      motion.paused = false;
      syncPauseUi();
    }
    helixUi.sync(scene.helixState(), activeHelixPreset);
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
    activeHelixPreset = 'vortex';
    orbit.setHomePose(HELIX_CAM_PRESETS.vortex);
    orbit.flyTo(HELIX_CAM_PRESETS.vortex, 720, instant);
    helixUi.sync(scene.helixState(), activeHelixPreset);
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
    if (hovered) placeTip(ev.clientX, ev.clientY);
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
  scene,
  orbit,
  setMode,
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
