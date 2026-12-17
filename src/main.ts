import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './style.css';
import { createMotionState } from './motion';
import { createScene } from './scene';
import { createOrbit } from './orbit';
import { createSound } from './audio';
import { BODIES, phaseIndex, type BodyId } from './orbitSystem';

const app = document.getElementById('app')!;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const tip = document.getElementById('tip')!;
const soundBtn = document.getElementById('sound-toggle') as HTMLButtonElement;
const pauseBtn = document.getElementById('pause-toggle') as HTMLButtonElement;

const motion = createMotionState();
const sound = createSound();

let hovered: BodyId | null = null;
let frozenPhase = false;
let railLock = 0;
let lastPhase = -1;
let pinnedNow: number | null = null;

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
/** Hold a station for 8 s, then hand control back to the clock. */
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

// ------------------------------------------------------------ scene
const scene = createScene(canvas, motion, {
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
      gemini: 1,
      claude: 4,
      deepseek: 6,
    };
    const idx = phaseFor[id];
    if (idx !== undefined) pinPhase(idx);
  },
  onStation(index) {
    void sound.start();
    syncSoundUi();
    pinPhase(index);
  },
});

const orbit = createOrbit(motion);

window.addEventListener(
  'pointermove',
  (ev) => {
    motion.pointerX = ev.clientX;
    motion.pointerY = ev.clientY;
    if (hovered) placeTip(ev.clientX, ev.clientY);
  },
  { passive: true },
);

// ------------------------------------------------------------ phase playhead
function tickPhase() {
  // The captions follow the scene clock: they stop with Pause and slow under
  // reduced motion, staying in step with the orbit.
  const pinned = frozenPhase && lastPhase >= 0 ? lastPhase : null;
  const idx = pinned ?? phaseIndex(scene.time());
  if (idx !== lastPhase || pinned !== pinnedNow) {
    lastPhase = idx;
    pinnedNow = pinned;
    scene.setStation(pinned);
  }
  window.requestAnimationFrame(tickPhase);
}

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

// Browsers only allow audio after a real gesture; start on the first primary
// click or key press, and retry on later gestures until it is running.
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
  }
});

// ------------------------------------------------------------ boot
syncSoundUi();
syncPauseUi();
window.requestAnimationFrame(tickPhase);

// Small debug hook for the Playwright check and curious people.
(window as unknown as { __orbit?: unknown }).__orbit = {
  motion,
  sound,
  scene,
  orbit,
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
