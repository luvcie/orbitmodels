// Orbit camera controller: drag to swing the camera around the system, right-
// drag (or shift-drag) to pan, wheel / pinch to zoom, double-click or R to
// return home. Touch: one finger orbits, two fingers pinch-zoom and pan.
import type { MotionState } from './motion';
import {
  HELIX_MIN_ELEV,
  HOME_ELEV,
  MAX_ELEV,
  MIN_ELEV,
  PAN_LIMIT,
  homeYaw,
} from './orbitSystem';

export interface CameraTarget {
  yaw: number;
  elev: number;
  depth?: number;
  panX?: number;
  panY?: number;
}

export interface OrbitController {
  /** Ease (or snap, for reduced motion / instant) back to the active mode's home view. */
  reset(instant?: boolean): void;
  /** Smoothly fly the camera to a target pose (used for mode morphs & helix presets). */
  flyTo(target: CameraTarget, dur?: number, instant?: boolean): void;
  /** Override the home pose returned to by reset() (pass null for default Cycle home). */
  setHomePose(pose: CameraTarget | null): void;
  /** Advance inertia / zoom / pan easing by one frame (called by scene's single rAF). */
  step(now: number): void;
  dispose(): void;
}

type DragMode = 'orbit' | 'pan';

interface Drag {
  pointerId: number;
  mode: DragMode;
  touch: boolean;
  /** Event time when this drag / tap started. */
  downAt: number;
  lastX: number;
  lastY: number;
  lastT: number;
}

interface Tween {
  t0: number;
  dur: number;
  yaw: number;
  elev: number;
  depth: number;
  panX: number;
  panY: number;
  toYaw: number;
  toElev: number;
  toDepth: number;
  toPanX: number;
  toPanY: number;
}

const TAU = Math.PI * 2;
const YAW_PER_PX_MOUSE = 0.0055;
const YAW_PER_PX_TOUCH = 0.0075;
const ELEV_PER_PX_MOUSE = 0.0048;
const ELEV_PER_PX_TOUCH = 0.0058;
const WHEEL_ZOOM = 0.0016;
const PINCH_ZOOM = 0.0045;
const INERTIA_TAU = 0.32;
const MIN_SPIN = 0.05;
// Cap the fling so a hard swipe coasts at most ~35 degrees, never whirls away.
const MAX_SPIN_YAW = 2.0;
const MAX_SPIN_ELEV = 0.8;
const ZOOM_EASE = 12;
const ZOOM_SNAP = 0.0008;
const PAN_EASE = 16;
const PAN_SNAP = 0.002;
// At low elevation the ground plane is heavily foreshortened.
const MIN_PAN_SIN = 0.18;
const CLICK_SLOP = 5;
const TAP_SLOP = 5;
const DOUBLE_TAP_MS = 900;
const DOUBLE_TAP_PX = 36;
const RESET_MS = 480;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Event creation time on the performance clock, even when handled late. */
const stamp = (ev: Event) => (ev.timeStamp > 0 ? ev.timeStamp : performance.now());

export function createOrbit(motion: MotionState): OrbitController {
  const app = document.getElementById('app');
  const canvas = document.getElementById('scene');
  const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');

  // Targets that ease toward the live state.
  let depthTarget = 0;
  let panXTarget = 0;
  let panYTarget = 0;

  // Orbit inertia (radians / second).
  let velYaw = 0;
  let velElev = 0;

  let touched = false;
  let drag: Drag | null = null;
  let tween: Tween | null = null;
  let customHome: CameraTarget | null = null;

  // Active touch points, for one-finger orbit and two-finger pinch-zoom.
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { d0: number; depth0: number; cx: number; cy: number } | null = null;
  let touchMulti = false;
  let gestureDownAt = 0;
  let lastTap = { t: 0, x: 0, y: 0 };

  const homeYawNow = () => homeYaw({ width: window.innerWidth, height: window.innerHeight });
  const minElevNow = () => (motion.mode === 'helix' ? HELIX_MIN_ELEV : MIN_ELEV);

  // Captions are buttons that sit right on the diagram. A drag that starts on
  // one must still move the camera, so only real chrome (Pause / Sound / Helix UI)
  // blocks the pointer. A click after a real drag is swallowed below.
  const isUi = (target: EventTarget | null): boolean =>
    target instanceof Element && !!target.closest('.controls, .pin, .helix-ui, .info-popover, a');
  const isControl = (target: EventTarget | null): boolean =>
    target instanceof Element && !!target.closest('.controls, .helix-ui, .info-popover');

  const syncCursor = () => {
    if (!app) return;
    app.classList.toggle('is-dragging', drag?.mode === 'orbit');
    app.classList.toggle('is-panning', drag?.mode === 'pan');
  };

  const cancelTween = () => {
    if (!tween) return;
    tween = null;
    depthTarget = motion.depth;
    panXTarget = motion.panX;
    panYTarget = motion.panY;
  };

  const releaseInertia = (upAt?: number) => {
    // If the pointer rested before lifting, most of the momentum is gone.
    // Use the event clock or the wall clock, whichever is later in its own
    // frame: on slow frames the input timestamp can land well before the
    // last rAF tick, and that gap must not be read as "the pointer rested".
    if (drag && !motion.reduced) {
      const now = upAt !== undefined ? upAt : performance.now();
      const idleEv = Math.max(0, now - drag.lastT) / 1000;
      const idleWall = Math.max(0, performance.now() - drag.lastT) / 1000;
      const idle = Math.min(idleEv, idleWall);
      const cool = Math.exp(-idle / INERTIA_TAU);
      velYaw *= cool;
      velElev *= cool;
    }
    if (motion.reduced || Math.hypot(velYaw, velElev) < MIN_SPIN) {
      velYaw = 0;
      velElev = 0;
    }
  };

  const panBy = (dx: number, dy: number) => {
    const wpp = motion.worldPerPx || 0.1;
    // Content follows the cursor: screen dx moves the target opposite camera
    // right, screen dy moves it along ground-forward, foreshortened by
    // sin(elevation) rather than cos(elevation).
    const forward = (dy * wpp) / Math.max(MIN_PAN_SIN, Math.sin(motion.elevation));
    panXTarget = clamp(panXTarget - dx * wpp, -PAN_LIMIT, PAN_LIMIT);
    panYTarget = clamp(panYTarget + forward, -PAN_LIMIT, PAN_LIMIT);
    if (motion.reduced) {
      motion.panX = panXTarget;
      motion.panY = panYTarget;
    }
  };

  const beginDrag = (ev: PointerEvent, mode: DragMode, touch: boolean) => {
    cancelTween();
    velYaw = 0;
    velElev = 0;
    drag = {
      pointerId: ev.pointerId,
      mode,
      touch,
      downAt: stamp(ev),
      lastX: ev.clientX,
      lastY: ev.clientY,
      lastT: stamp(ev),
    };
    motion.dragging = true;
    motion.dragMoved = 0;
    syncCursor();
  };

  const endDrag = () => {
    drag = null;
    pinch = null;
    motion.dragging = false;
    syncCursor();
  };

  const startPinch = () => {
    const pts = [...touches.values()];
    if (pts.length < 2) {
      pinch = null;
      return;
    }
    const a = pts[0];
    const b = pts[1];
    pinch = {
      d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      depth0: depthTarget,
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
    };
    velYaw = 0;
    velElev = 0;
    drag = null;
    motion.dragging = true;
    syncCursor();
  };

  const onDown = (ev: PointerEvent) => {
    if (isUi(ev.target)) return;

    if (ev.pointerType === 'touch') {
      if (touches.size === 0) {
        touchMulti = false;
        gestureDownAt = stamp(ev);
      }
      touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (touches.size === 1) {
        beginDrag(ev, 'orbit', true);
      } else {
        if (!touchMulti) {
          touchMulti = true;
          cancelTween();
        }
        if (touches.size === 2) startPinch();
        syncCursor();
      }
      return;
    }

    const wantsOrbit = ev.button === 0 && !ev.shiftKey;
    const wantsPan = ev.button === 2 || (ev.button === 0 && ev.shiftKey);
    if (!wantsOrbit && !wantsPan) return;
    // Captions and 3D model labels are buttons: keep the click target intact so a
    // plain click selects them while dragging still works via window listeners.
    const onCaption =
      ev.target instanceof Element && !!ev.target.closest('.phase-step, .label-helix-model');
    if (!onCaption) {
      try {
        canvas?.setPointerCapture(ev.pointerId);
      } catch {
        /* capture is best-effort */
      }
    }
    beginDrag(ev, wantsOrbit ? 'orbit' : 'pan', false);
  };

  const onMove = (ev: PointerEvent) => {
    if (ev.pointerType === 'touch') {
      const t = touches.get(ev.pointerId);
      if (!t) return;
      const mx = ev.clientX - t.x;
      const my = ev.clientY - t.y;
      t.x = ev.clientX;
      t.y = ev.clientY;
      if (touches.size >= 2 && pinch) {
        const [a, b] = [...touches.values()];
        const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        // Fingers apart (larger spread) pulls the camera closer: depth falls.
        depthTarget = clamp(pinch.depth0 - (d - pinch.d0) * PINCH_ZOOM, -1, 1);
        if (motion.reduced) motion.depth = depthTarget;
        panBy(cx - pinch.cx, cy - pinch.cy);
        pinch.cx = cx;
        pinch.cy = cy;
        motion.dragMoved += Math.hypot(mx, my);
        touched = true;
        return;
      }
    } else if (!drag) {
      return;
    }

    if (!drag || ev.pointerId !== drag.pointerId) return;
    if (ev.pointerType !== 'touch' && ev.buttons === 0) {
      // The button was released somewhere we never heard about.
      releaseInertia(stamp(ev));
      endDrag();
      return;
    }

    const now = stamp(ev);
    const dx = ev.clientX - drag.lastX;
    const dy = ev.clientY - drag.lastY;
    const dt = clamp((now - drag.lastT) / 1000, 0.008, 0.06);
    drag.lastX = ev.clientX;
    drag.lastY = ev.clientY;
    drag.lastT = now;
    motion.dragMoved += Math.hypot(dx, dy);
    touched = true;

    if (drag.mode === 'pan') {
      panBy(dx, dy);
      return;
    }

    const ky = drag.touch ? YAW_PER_PX_TOUCH : YAW_PER_PX_MOUSE;
    const ke = drag.touch ? ELEV_PER_PX_TOUCH : ELEV_PER_PX_MOUSE;
    // Grab the turntable: dragging right swings the world right (camera left),
    // dragging down tilts the top of the system toward the viewer.
    const dYaw = -dx * ky;
    const minElev = minElevNow();
    const rawElev = motion.elevation + dy * ke;
    const nextElev = clamp(rawElev, minElev, MAX_ELEV);
    const dElev = nextElev - motion.elevation;
    motion.yaw += dYaw;
    motion.elevation = nextElev;
    // Velocity tracker for release inertia (smoothed, in rad/s).
    velYaw = clamp(velYaw * 0.4 + (dYaw / dt) * 0.6, -MAX_SPIN_YAW, MAX_SPIN_YAW);
    velElev = clamp(velElev * 0.4 + (dElev / dt) * 0.6, -MAX_SPIN_ELEV, MAX_SPIN_ELEV);
    if (nextElev <= minElev || nextElev >= MAX_ELEV) {
      if (Math.sign(velElev) === Math.sign(dElev) || dElev === 0) velElev = 0;
    }
  };

  const onUp = (ev: PointerEvent) => {
    if (ev.pointerType === 'touch') {
      if (!touches.has(ev.pointerId)) return;
      touches.delete(ev.pointerId);
      if (touches.size >= 2) {
        startPinch();
        return;
      }
      if (touches.size === 1) {
        const [id, p] = [...touches.entries()][0];
        pinch = null;
        drag = {
          pointerId: id,
          mode: 'orbit',
          touch: true,
          downAt: gestureDownAt,
          lastX: p.x,
          lastY: p.y,
          lastT: stamp(ev),
        };
        motion.dragging = true;
        velYaw = 0;
        velElev = 0;
        syncCursor();
        return;
      }
      // Last finger lifted.
      const now = stamp(ev);
      const wasUp = ev.type === 'pointerup';
      const isTap = wasUp && !touchMulti && motion.dragMoved <= TAP_SLOP;
      if (isTap) {
        // Compare when the second tap went down with when the first lifted,
        // so a slow lift on the second tap never breaks a double-tap.
        const gap = gestureDownAt - lastTap.t;
        const near =
          Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < DOUBLE_TAP_PX;
        if (lastTap.t > 0 && gap >= 0 && gap < DOUBLE_TAP_MS && near) {
          lastTap.t = 0;
          reset();
        } else {
          lastTap = { t: now, x: ev.clientX, y: ev.clientY };
          velYaw = 0;
          velElev = 0;
        }
      } else if (wasUp) {
        releaseInertia(now);
      } else {
        velYaw = 0;
        velElev = 0;
      }
      endDrag();
      return;
    }
    if (!drag || ev.pointerId !== drag.pointerId) return;
    try {
      canvas?.releasePointerCapture(ev.pointerId);
    } catch {
      /* already released */
    }
    if (ev.type === 'pointercancel') {
      velYaw = 0;
      velElev = 0;
    } else if (motion.dragMoved > CLICK_SLOP) {
      releaseInertia(stamp(ev));
    } else {
      velYaw = 0;
      velElev = 0;
    }
    endDrag();
  };

  const onWheel = (ev: WheelEvent) => {
    if (isControl(ev.target)) return;
    ev.preventDefault();
    cancelTween();
    const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? window.innerHeight : 1;
    const pinchBoost = ev.ctrlKey ? 5 : 1;
    // Scroll up (deltaY < 0) lowers depth, moving the camera closer.
    depthTarget = clamp(depthTarget + ev.deltaY * unit * pinchBoost * WHEEL_ZOOM, -1, 1);
    if (motion.reduced) motion.depth = depthTarget;
    touched = true;
  };

  const onDblClick = (ev: MouseEvent) => {
    if (isUi(ev.target)) return;
    reset();
  };

  const onClickCapture = (ev: MouseEvent) => {
    // A drag lets go over the element it started on, which fires a click; do
    // not let that pin a station or toggle anything.
    if (motion.dragMoved > CLICK_SLOP && !isControl(ev.target)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  };

  const onContextMenu = (ev: MouseEvent) => {
    if (!isUi(ev.target)) ev.preventDefault();
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key !== 'r' && ev.key !== 'R') return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const target = ev.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    reset();
  };

  const abort = () => {
    velYaw = 0;
    velElev = 0;
    touches.clear();
    pinch = null;
    if (drag) endDrag();
    else {
      motion.dragging = false;
      syncCursor();
    }
  };

  const onVisibility = () => {
    if (document.hidden) abort();
  };

  const onReducedChange = () => {
    motion.reduced = reducedMq.matches;
    if (motion.reduced) {
      velYaw = 0;
      velElev = 0;
      motion.depth = depthTarget;
      motion.panX = panXTarget;
      motion.panY = panYTarget;
    }
  };

  const onResize = () => {
    if (!touched && !drag && !tween && !pinch) {
      const target = customHome ?? { yaw: homeYawNow(), elev: HOME_ELEV, depth: 0, panX: 0, panY: 0 };
      depthTarget = target.depth ?? 0;
      panXTarget = target.panX ?? 0;
      panYTarget = target.panY ?? 0;
      motion.yaw = target.yaw;
      motion.elevation = target.elev;
      motion.depth = depthTarget;
      motion.panX = panXTarget;
      motion.panY = panYTarget;
    }
  };

  function flyTo(target: CameraTarget, dur = RESET_MS, instant = motion.reduced) {
    const toYaw = target.yaw;
    const toElev = clamp(target.elev, minElevNow(), MAX_ELEV);
    const toDepth = clamp(target.depth ?? 0, -1, 1);
    const toPanX = clamp(target.panX ?? 0, -PAN_LIMIT, PAN_LIMIT);
    const toPanY = clamp(target.panY ?? 0, -PAN_LIMIT, PAN_LIMIT);
    velYaw = 0;
    velElev = 0;
    pinch = null;
    depthTarget = toDepth;
    panXTarget = toPanX;
    panYTarget = toPanY;
    if (instant) {
      tween = null;
      motion.yaw = toYaw;
      motion.elevation = toElev;
      motion.depth = toDepth;
      motion.panX = toPanX;
      motion.panY = toPanY;
      return;
    }
    tween = {
      t0: performance.now(),
      dur,
      yaw: motion.yaw,
      elev: motion.elevation,
      depth: motion.depth,
      panX: motion.panX,
      panY: motion.panY,
      // Unwind by the short way round.
      toYaw: toYaw + Math.round((motion.yaw - toYaw) / TAU) * TAU,
      toElev,
      toDepth,
      toPanX,
      toPanY,
    };
  }

  function setHomePose(pose: CameraTarget | null) {
    customHome = pose;
  }

  function reset(instant = motion.reduced) {
    touched = false;
    const target = customHome ?? { yaw: homeYawNow(), elev: HOME_ELEV, depth: 0, panX: 0, panY: 0 };
    flyTo(target, RESET_MS, instant);
  }

  // --------------------------------------------------------------- frame tick
  // Driven directly by scene.ts's single requestAnimationFrame loop so camera
  // physics and WebGL rendering stay locked to the exact same frame.
  let last = performance.now();
  const step = (now: number) => {
    const dt = Math.min(0.5, Math.max(0.001, (now - last) / 1000));
    last = now;
    const reduced = motion.reduced;

    if (tween) {
      const t = reduced ? 1 : clamp((now - tween.t0) / tween.dur, 0, 1);
      const k = ease(t);
      motion.yaw = tween.yaw + (tween.toYaw - tween.yaw) * k;
      motion.elevation = tween.elev + (tween.toElev - tween.elev) * k;
      motion.depth = tween.depth + (tween.toDepth - tween.depth) * k;
      motion.panX = tween.panX + (tween.toPanX - tween.panX) * k;
      motion.panY = tween.panY + (tween.toPanY - tween.panY) * k;
      if (t >= 1) {
        motion.yaw = ((tween.toYaw % TAU) + TAU) % TAU;
        if (motion.yaw > Math.PI) motion.yaw -= TAU;
        motion.elevation = tween.toElev;
        motion.depth = tween.toDepth;
        motion.panX = tween.toPanX;
        motion.panY = tween.toPanY;
        tween = null;
      }
    } else {
      const orbiting = drag?.mode === 'orbit' || pinch !== null;
      if (!orbiting && !reduced && (Math.abs(velYaw) > 0.001 || Math.abs(velElev) > 0.001)) {
        const decay = Math.exp(-dt / INERTIA_TAU);
        const travel = (1 - decay) * INERTIA_TAU;
        motion.yaw += velYaw * travel;
        const minElev = minElevNow();
        const rawElev = motion.elevation + velElev * travel;
        const nextElev = clamp(rawElev, minElev, MAX_ELEV);
        if (nextElev !== rawElev) velElev = 0;
        motion.elevation = nextElev;
        velYaw *= decay;
        velElev *= decay;
        if (Math.hypot(velYaw, velElev) < MIN_SPIN) {
          velYaw = 0;
          velElev = 0;
        }
      } else if (reduced) {
        velYaw = 0;
        velElev = 0;
      }

      const kd = reduced ? 1 : 1 - Math.exp(-dt * ZOOM_EASE);
      const kp = reduced ? 1 : 1 - Math.exp(-dt * PAN_EASE);
      motion.depth += (depthTarget - motion.depth) * kd;
      if (Math.abs(depthTarget - motion.depth) < ZOOM_SNAP) motion.depth = depthTarget;
      motion.panX += (panXTarget - motion.panX) * kp;
      motion.panY += (panYTarget - motion.panY) * kp;
      if (Math.abs(panXTarget - motion.panX) < PAN_SNAP) motion.panX = panXTarget;
      if (Math.abs(panYTarget - motion.panY) < PAN_SNAP) motion.panY = panYTarget;
    }
  };

  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('dblclick', onDblClick);
  window.addEventListener('click', onClickCapture, true);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('blur', abort);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  reducedMq.addEventListener('change', onReducedChange);

  // Start on the home pose for the current viewport.
  motion.yaw = homeYawNow();
  motion.elevation = HOME_ELEV;

  return {
    reset,
    flyTo,
    setHomePose,
    step,
    dispose() {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', abort);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMq.removeEventListener('change', onReducedChange);
    },
  };
}
