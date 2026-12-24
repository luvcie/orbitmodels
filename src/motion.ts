// Pointer / orbit-camera state shared by the 3D scene, the input controller and the UI.
export interface MotionState {
  /** Camera orbit azimuth in radians. 0 puts the camera on the +Z side. */
  yaw: number;
  /** Camera elevation above the orbital plane in radians. */
  elevation: number;
  /** Zoom exponent in [-1, 1]: distance = home distance * ZOOM_BASE^depth (negative = closer). */
  depth: number;
  /** Pan offset in world units along camera right / ground-forward. */
  panX: number;
  panY: number;
  /** World units per CSS pixel at the target depth; written by cameraPose. */
  worldPerPx: number;
  /** Raw pointer position in viewport pixels. */
  pointerX: number;
  pointerY: number;
  /** True while a drag gesture is in progress. */
  dragging: boolean;
  /** Pointer travel of the ongoing / most recent drag, in CSS pixels. */
  dragMoved: number;
  reduced: boolean;
  paused: boolean;
  mode: 'cycle' | 'helix';
}

export function createMotionState(): MotionState {
  const reduced =
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    yaw: 0,
    elevation: 1.22,
    depth: 0,
    panX: 0,
    panY: 0,
    worldPerPx: 0.1,
    pointerX: -1,
    pointerY: -1,
    dragging: false,
    dragMoved: 0,
    reduced,
    paused: false,
    mode: 'cycle',
  };
}
