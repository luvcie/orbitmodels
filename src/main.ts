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
  DEFAULT_INTELLIGENCE_ID,
  LABS,
  TIMED_RELEASES,
  activeReleasesAt,
  costPerIndex,
  formatCostPerPt,
  formatIsoDate,
  formatParamSize,
  formatParamsPerPt,
  formatTaskCost,
  labActiveReleaseAt,
  labFirstRelease,
  orgMeta,
  paramsPerIndex,
  releasesForLens,
  taskCostPerIndex,
  type LabId,
  type TimedRelease,
} from './data/releases';
import type { HelixCostBasis, HelixLens, HelixParamBasis, HelixView } from './helix';
import { createHelixUi } from './helixUi';

const app = document.getElementById('app')!;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const tip = document.getElementById('tip')!;
const soundBtn = document.getElementById('sound-toggle') as HTMLButtonElement;
const pauseBtn = document.getElementById('pause-toggle') as HTMLButtonElement;
const shareBtn = document.getElementById('share-link') as HTMLButtonElement | null;
const infoBtn = document.getElementById('info-toggle') as HTMLButtonElement | null;
const infoPopover = document.getElementById('info-popover') as HTMLElement | null;
const modeCycleBtn = document.getElementById('mode-cycle') as HTMLButtonElement;
const modeHelixBtn = document.getElementById('mode-helix') as HTMLButtonElement;
const helixUiRoot = document.getElementById('helix-ui')!;

const motion = createMotionState();
const sound = createSound();

function helixHomePose(): CameraTarget {
  const narrow = window.innerWidth <= 900;
  return narrow
    ? { yaw: 0.08, elev: 1.12, depth: 0.04, panX: 0, panY: 2 }
    : { yaw: 0.08, elev: 1.05, depth: 0.05, panX: 34, panY: -22 };
}

function helixFullPose(): CameraTarget {
  const narrow = window.innerWidth <= 900;
  return narrow
    ? { yaw: -0.56, elev: 0.24, depth: 0.22, panX: 0, panY: -8 }
    : { yaw: -0.56, elev: 0.24, depth: 0.14, panX: 22, panY: -2 };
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
let autoSwitchedFromId: string | null = null;

// ------------------------------------------------------------ tooltip
let tipFor: BodyId | 'helix-core' | string | null = null;
function placeTip(x: number, y: number) {
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  const tx = Math.min(window.innerWidth - tw - 12, Math.max(12, x + 16));
  const ty = Math.min(window.innerHeight - th - 12, Math.max(12, y + 16));
  tip.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
}

function setHelixCoreTip(on: boolean) {
  if (!on) {
    if (typeof tipFor === 'string' && tipFor.startsWith('helix-core')) {
      tipFor = null;
      app.classList.remove('is-hovering');
      tip.classList.remove('is-visible');
    }
    return;
  }
  app.classList.add('is-hovering');
  const cur = scene.helixState();
  const isCost = cur.view !== 'full' && cur.lens === 'cost';
  const isOpen = cur.view !== 'full' && cur.lens === 'open';
  const key = isCost
    ? `helix-core-cost:${cur.costBasis}`
    : isOpen
      ? `helix-core-open:${cur.paramBasis}`
      : 'helix-core';
  if (tipFor !== key) {
    tipFor = key;
    tip.style.setProperty('--tip-accent', '#f2b35f');
    if (isCost) {
      tip.innerHTML =
        cur.costBasis === 'task'
          ? '<strong>Best Task Value Core</strong>Lowest USD per AA v5.1 task per Intelligence point among active models.'
          : '<strong>Best Value Core</strong>Lowest cost per Intelligence Index point ($/pt) among active priced models.';
    } else if (isOpen) {
      tip.innerHTML =
        cur.paramBasis === 'active'
          ? '<strong>Sparse Efficiency Core</strong>Fewest active parameters per Intelligence point (B/pt), tracking MoE compute efficiency.'
          : '<strong>Compact Hardware Core</strong>Fewest total parameters per Intelligence point (B/pt), tracking local VRAM efficiency.';
    } else {
      tip.innerHTML =
        '<strong>Frontier Core</strong>Highest Intelligence Index achieved at this moment, climbing toward AGI &amp; ASI.';
    }
  }
  placeTip(motion.pointerX, motion.pointerY);
  tip.classList.add('is-visible');
}

function setHelixHoverTip(release: TimedRelease | null) {
  if (!release) {
    if (typeof tipFor === 'string' && tipFor.startsWith('helix:')) {
      tipFor = null;
      app.classList.remove('is-hovering');
      tip.classList.remove('is-visible');
    }
    return;
  }
  const cur = scene.helixState();
  const inCost = cur.view !== 'full' && cur.lens === 'cost';
  const inTask = inCost && cur.costBasis === 'task';
  const inOpen = cur.view !== 'full' && cur.lens === 'open';
  const cpt = inCost ? costPerIndex(release) : null;
  const ppi = inOpen ? paramsPerIndex(release, cur.paramBasis) : null;
  const key = `helix:${release.id}:${inTask ? 'task' : inCost ? 'cost' : inOpen ? `open-${cur.paramBasis}` : 'idx'}`;
  app.classList.add('is-hovering');
  if (tipFor !== key) {
    tipFor = key;
    tip.style.setProperty('--tip-accent', orgMeta(release.lab).color);
    let extraPart = '';
    if (inTask && release.costPerTaskUsd !== null && release.costPerTaskUsd !== undefined) {
      extraPart = ` · ${formatTaskCost(release.costPerTaskUsd)}/task`;
    } else if (cpt !== null) {
      extraPart = ` · ${formatCostPerPt(cpt)}/pt`;
    } else if (inOpen && ppi !== null) {
      const pVal = cur.paramBasis === 'active' ? release.activeParamsB : release.totalParamsB;
      const pLabel = pVal ? `${formatParamSize(pVal)}${cur.paramBasis === 'active' ? ' act' : ''}` : '';
      extraPart = pLabel ? ` · ${pLabel} (${formatParamsPerPt(ppi)})` : ` · ${formatParamsPerPt(ppi)}`;
    }
    tip.innerHTML = `<strong>${release.model}</strong>${formatIsoDate(release.date)} · IDX ${release.index}${extraPart}`;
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

function effectiveLensOf(cur: { view: HelixView; lens: HelixLens }): HelixLens {
  return cur.view === 'full' ? 'intelligence' : cur.lens;
}

function latestReleaseAt(
  t: number,
  soloLab: LabId | null,
  lens: HelixLens = 'intelligence',
): TimedRelease {
  const base = releasesForLens(lens);
  const pool = soloLab ? base.filter((r) => r.lab === soloLab) : base;
  let best: TimedRelease | null = null;
  for (const r of pool) {
    if (r.t <= t + 0.005) best = r;
  }
  return best ?? pool[0] ?? base[0];
}

// ------------------------------------------------------------ scene
let helixUiReady = false;
let syncingHelixUi = false;
function syncHelixUi() {
  if (!helixUiReady || syncingHelixUi) return;
  syncingHelixUi = true;
  try {
    helixUi.sync(scene.helixState());
  } finally {
    syncingHelixUi = false;
  }
}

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
        const latest = latestReleaseAt(nextT, cur.soloLab, effectiveLensOf(cur));
        scene.setHelixState({ t: nextT, selectedId: latest.id });
        helixUi.sync(scene.helixState());
        scheduleHashSync(false);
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
    autoSwitchedFromId = null;
    const idx = TIMED_RELEASES.findIndex((r) => r.id === release.id);
    sound.chime(Math.max(0, idx));
    scene.setHelixState({ selectedId: release.id });
    helixUi.setCardOpen(true);
    helixUi.sync(scene.helixState());
    scheduleHashSync(true);
  },
  onHelixEmptyClick() {
    autoSwitchedFromId = null;
    const cur = scene.helixState();
    if (cur.selectedId !== null || cur.soloLab !== null || helixUi.isCardOpen()) {
      scene.setHelixState({ selectedId: null, soloLab: null });
      helixUi.setCardOpen(false);
      helixUi.sync(scene.helixState());
      scheduleHashSync(true);
    }
  },
  onHelixHover(release) {
    setHelixHoverTip(release);
  },
  onHelixCoreHover(on) {
    setHelixCoreTip(on);
  },
  onHelixCoreClick() {
    const cur = scene.helixState();
    const effLens = effectiveLensOf(cur);
    const active = activeReleasesAt(cur.t, effLens, cur.paramBasis);
    let leader: TimedRelease | null = null;
    if (effLens === 'cost') {
      let bestCost = Infinity;
      for (const r of active) {
        const c = cur.costBasis === 'task' ? taskCostPerIndex(r) : costPerIndex(r);
        if (c !== null && c < bestCost) {
          bestCost = c;
          leader = r;
        }
      }
    } else if (effLens === 'open') {
      let bestPpi = Infinity;
      for (const r of active) {
        const p = paramsPerIndex(r, cur.paramBasis);
        if (p !== null && p < bestPpi) {
          bestPpi = p;
          leader = r;
        }
      }
    }
    if (!leader) {
      let bestIdx = -Infinity;
      for (const r of active) {
        if (r.index > bestIdx || (r.index === bestIdx && leader && r.t > leader.t)) {
          bestIdx = r.index;
          leader = r;
        }
      }
    }
    if (!leader) leader = latestReleaseAt(cur.t, null, effLens);
    if (!leader) return;
    autoSwitchedFromId = null;
    void sound.start();
    syncSoundUi();
    const idx = TIMED_RELEASES.findIndex((r) => r.id === leader.id);
    sound.chime(Math.max(0, idx));
    scene.setHelixState({ selectedId: leader.id, soloLab: null });
    helixUi.setCardOpen(true);
    syncHelixUi();
    scheduleHashSync(true);
  },
  onHelixStateChange() {
    syncHelixUi();
  },
});

function stepHelixMilestone(delta: -1 | 1) {
  helixUi.setPlaying(false);
  autoSwitchedFromId = null;
  const cur = scene.helixState();
  const effLens = effectiveLensOf(cur);
  const base = releasesForLens(effLens);
  const pool = cur.soloLab ? base.filter((r) => r.lab === cur.soloLab) : base;
  const curId = cur.selectedId ?? latestReleaseAt(cur.t, cur.soloLab, effLens).id;
  const idx = Math.max(0, pool.findIndex((r) => r.id === curId));
  const next = pool[Math.max(0, Math.min(pool.length - 1, idx + delta))];
  if (!next) return;
  scene.setHelixState({ t: next.t, selectedId: next.id });
  if (window.innerWidth > 900) helixUi.setCardOpen(true);
  helixUi.sync(scene.helixState());
  scheduleHashSync(true);
  void sound.start();
  syncSoundUi();
  sound.chime(TIMED_RELEASES.indexOf(next));
}

// ------------------------------------------------------------ Helix UI & mode switch
const helixUi = createHelixUi(helixUiRoot, scene.helixState(), {
  onScrub(t, nearest) {
    helixUi.setPlaying(false);
    autoSwitchedFromId = null;
    scene.setHelixState({ t, selectedId: nearest.id });
    helixUi.sync(scene.helixState());
    scheduleHashSync(false);
  },
  onSelectRelease(release) {
    helixUi.setPlaying(false);
    autoSwitchedFromId = null;
    scene.setHelixState({ t: release.t, selectedId: release.id });
    helixUi.sync(scene.helixState());
    scheduleHashSync(true);
    void sound.start();
    syncSoundUi();
    sound.chime(TIMED_RELEASES.indexOf(release));
  },
  onStepRelease(delta) {
    stepHelixMilestone(delta);
  },
  onClickLab(lab: LabId) {
    helixUi.setPlaying(false);
    autoSwitchedFromId = null;
    const cur = scene.helixState();
    const effLens = effectiveLensOf(cur);
    const activeRel = labActiveReleaseAt(lab, cur.t, effLens, cur.paramBasis);
    if (!activeRel) {
      // Lab did not exist yet at date t (or has no open-weight releases in Open Weights lens)
      const first =
        effLens === 'open'
          ? releasesForLens('open').find((r) => r.lab === lab) ?? null
          : labFirstRelease(lab);
      if (!first) return;
      scene.setHelixState({ t: first.t, selectedId: first.id, soloLab: null });
      if (window.innerWidth > 900) helixUi.setCardOpen(true);
      helixUi.sync(scene.helixState());
      scheduleHashSync(true);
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
    scheduleHashSync(true);
  },
  onChangeLens(lens: HelixLens) {
    const cur = scene.helixState();
    let nextSelectedId = cur.selectedId;
    let nextSoloLab = cur.soloLab;
    if (lens === 'open' && nextSoloLab) {
      const hasOpen = releasesForLens('open').some((r) => r.lab === nextSoloLab);
      if (!hasOpen) nextSoloLab = null;
    }
    if (lens !== 'open' && autoSwitchedFromId) {
      const restored = TIMED_RELEASES.find((r) => r.id === autoSwitchedFromId);
      if (
        restored &&
        (lens === 'intelligence'
          ? restored.lensOnly === undefined
          : restored.blendedPricePerM !== null && restored.lensOnly !== 'open')
      ) {
        nextSelectedId = restored.id;
        autoSwitchedFromId = null;
      }
    }
    if (nextSelectedId && nextSelectedId === cur.selectedId) {
      const sel = TIMED_RELEASES.find((r) => r.id === cur.selectedId);
      if (sel) {
        if (lens === 'intelligence' && sel.lensOnly !== undefined) {
          nextSelectedId =
            (sel.lab !== 'foundations' ? labActiveReleaseAt(sel.lab, cur.t, 'intelligence')?.id : null) ??
            DEFAULT_INTELLIGENCE_ID;
        } else if (lens === 'cost' && (sel.blendedPricePerM === null || sel.lensOnly === 'open')) {
          const priced = sel.lab !== 'foundations' ? labActiveReleaseAt(sel.lab, cur.t, 'cost') : null;
          if (priced && priced.blendedPricePerM !== null) {
            nextSelectedId = priced.id;
          } else {
            const activePriced = activeReleasesAt(cur.t, 'cost').filter((r) => r.blendedPricePerM !== null);
            if (activePriced.length > 0) nextSelectedId = activePriced[activePriced.length - 1].id;
          }
          if (nextSelectedId !== cur.selectedId && !autoSwitchedFromId) {
            autoSwitchedFromId = cur.selectedId;
          }
        } else if (lens === 'open' && (!sel.openWeights || paramsPerIndex(sel, cur.paramBasis) === null)) {
          const labOpen =
            sel.lab !== 'foundations' ? labActiveReleaseAt(sel.lab, cur.t, 'open', cur.paramBasis) : null;
          if (labOpen) {
            nextSelectedId = labOpen.id;
          } else {
            const activeOpen = activeReleasesAt(cur.t, 'open', cur.paramBasis);
            let bestOpen: TimedRelease | null = null;
            let bestPpi = Infinity;
            for (const r of activeOpen) {
              const p = paramsPerIndex(r, cur.paramBasis);
              if (p !== null && p < bestPpi) {
                bestPpi = p;
                bestOpen = r;
              }
            }
            nextSelectedId = bestOpen?.id ?? latestReleaseAt(cur.t, null, 'open').id;
          }
          if (nextSelectedId !== cur.selectedId && !autoSwitchedFromId) {
            autoSwitchedFromId = cur.selectedId;
          }
        }
      }
    }
    scene.setHelixState({ lens, selectedId: nextSelectedId, soloLab: nextSoloLab });
    syncHelixUi();
    scheduleHashSync(true);
  },
  onChangeCostBasis(costBasis: HelixCostBasis) {
    scene.setHelixState({ costBasis });
    syncHelixUi();
    scheduleHashSync(true);
  },
  onChangeParamBasis(paramBasis: HelixParamBasis) {
    const cur = scene.helixState();
    let nextSelectedId = cur.selectedId;
    if (cur.lens === 'open' && cur.selectedId) {
      const activeOpen = activeReleasesAt(cur.t, 'open', paramBasis);
      if (!activeOpen.some((r) => r.id === cur.selectedId)) {
        const sel = TIMED_RELEASES.find((r) => r.id === cur.selectedId);
        const replacement =
          (sel && sel.lab !== 'foundations'
            ? labActiveReleaseAt(sel.lab, cur.t, 'open', paramBasis)
            : null) ?? activeOpen[0];
        if (replacement) nextSelectedId = replacement.id;
      }
    }
    scene.setHelixState({ paramBasis, selectedId: nextSelectedId });
    syncHelixUi();
    scheduleHashSync(true);
  },
  onChangeView(view: HelixView) {
    const cur = scene.helixState();
    let nextSelectedId = cur.selectedId;
    if (view === 'full' && autoSwitchedFromId) {
      const restored = TIMED_RELEASES.find((r) => r.id === autoSwitchedFromId);
      if (restored && restored.lensOnly === undefined) {
        nextSelectedId = restored.id;
        autoSwitchedFromId = null;
      }
    } else if (view === 'full' && cur.selectedId) {
      const sel = TIMED_RELEASES.find((r) => r.id === cur.selectedId);
      if (sel && sel.lensOnly !== undefined) {
        nextSelectedId =
          (sel.lab !== 'foundations' ? labActiveReleaseAt(sel.lab, cur.t, 'intelligence')?.id : null) ??
          DEFAULT_INTELLIGENCE_ID;
      }
    }
    scene.setHelixState({ view, selectedId: nextSelectedId });
    if (view === 'full') {
      helixUi.setCardOpen(false);
    } else if (window.innerWidth > 900 && scene.helixState().selectedId !== null) {
      helixUi.setCardOpen(true);
    }
    const target = helixPoseFor(view);
    orbit.setHomePose(target);
    orbit.flyTo(target, 680, motion.reduced);
    syncHelixUi();
    scheduleHashSync(true);
  },
  onTogglePlay(on) {
    if (on && scene.helixState().t >= 0.99) {
      const cur = scene.helixState();
      const first = latestReleaseAt(0, cur.soloLab, effectiveLensOf(cur));
      scene.setHelixState({ t: 0, selectedId: first.id });
    }
    if (on && motion.paused) {
      motion.paused = false;
      syncPauseUi();
    }
    syncHelixUi();
    if (!on) scheduleHashSync(true);
  },
});
helixUiReady = true;

// ------------------------------------------------------------ URL hash deep-linking
const DEFAULT_HELIX_ID = DEFAULT_INTELLIGENCE_ID;
let hashSyncTimer = 0;

interface ParsedHelixHash {
  view: HelixView;
  lens: HelixLens;
  costBasis: HelixCostBasis;
  paramBasis: HelixParamBasis;
  selectedId: string | null;
  soloLab: LabId | null;
  t: number;
  explicitModel: boolean;
}

function parseHelixHash(rawHash: string): ParsedHelixHash | null {
  if (!rawHash.startsWith('#helix')) return null;
  const rest = rawHash.slice('#helix'.length);
  if (rest.length > 0 && rest[0] !== '&' && rest[0] !== '?') return null;
  const params = new URLSearchParams(rest.replace(/^[&?]+/, ''));

  const view: HelixView = params.get('view') === 'full' ? 'full' : 'present';
  const modelParam = params.get('m');
  const matchedModel = modelParam
    ? TIMED_RELEASES.find((r) => r.id === modelParam) ?? null
    : null;
  const costBasis: HelixCostBasis = params.get('basis') === 'task' ? 'task' : 'token';
  const paramBasis: HelixParamBasis = params.get('params') === 'active' ? 'active' : 'total';
  const lensParam = params.get('lens');
  const lens: HelixLens =
    lensParam === 'open' || params.get('params') === 'active' || matchedModel?.lensOnly === 'open'
      ? 'open'
      : lensParam === 'cost' || costBasis === 'task' || matchedModel?.lensOnly === 'cost'
        ? 'cost'
        : 'intelligence';

  const soloParam = params.get('solo');
  const soloLab: LabId | null =
    soloParam && Object.prototype.hasOwnProperty.call(LABS, soloParam)
      ? (soloParam as LabId)
      : null;

  const tParam = params.get('t');
  const parsedT = tParam !== null ? Number.parseFloat(tParam) : Number.NaN;
  let t: number;
  if (Number.isFinite(parsedT)) {
    t = Math.max(0, Math.min(1, parsedT));
  } else if (matchedModel) {
    t = matchedModel.t;
  } else {
    t = 1;
  }

  const effLens: HelixLens = view === 'full' ? 'intelligence' : lens;
  let selectedId: string;
  if (matchedModel) {
    selectedId = matchedModel.id;
  } else if (effLens === 'open') {
    const activeOpen = activeReleasesAt(t, 'open', paramBasis);
    let bestOpen: TimedRelease | null = null;
    let bestPpi = Infinity;
    for (const r of activeOpen) {
      const p = paramsPerIndex(r, paramBasis);
      if (p !== null && p < bestPpi) {
        bestPpi = p;
        bestOpen = r;
      }
    }
    selectedId = bestOpen?.id ?? latestReleaseAt(t, soloLab, 'open').id;
  } else if (tParam !== null) {
    selectedId = latestReleaseAt(t, soloLab, effLens).id;
  } else {
    selectedId = DEFAULT_HELIX_ID;
  }

  return {
    view,
    lens,
    costBasis,
    paramBasis,
    selectedId,
    soloLab,
    t,
    explicitModel: matchedModel !== null,
  };
}

function buildHelixHash(): string {
  const cur = scene.helixState();
  const parts: string[] = [];
  if (cur.view !== 'present') parts.push(`view=${cur.view}`);
  if (cur.lens !== 'intelligence') parts.push(`lens=${cur.lens}`);
  if (cur.lens === 'cost' && cur.costBasis === 'task') parts.push('basis=task');
  if (cur.lens === 'open' && cur.paramBasis === 'active') parts.push('params=active');
  if (cur.soloLab) parts.push(`solo=${cur.soloLab}`);
  if (cur.t < 0.995) parts.push(`t=${cur.t.toFixed(2)}`);
  if (cur.selectedId && cur.selectedId !== DEFAULT_HELIX_ID) {
    parts.push(`m=${encodeURIComponent(cur.selectedId)}`);
  }
  return parts.length ? `#helix&${parts.join('&')}` : '#helix';
}

function writeHelixHashNow() {
  window.clearTimeout(hashSyncTimer);
  hashSyncTimer = 0;
  if (motion.mode !== 'helix') return;
  const nextHash = buildHelixHash();
  if (window.location.hash !== nextHash) {
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    } catch {
      /* history optional */
    }
  }
}

function scheduleHashSync(immediate = false) {
  if (motion.mode !== 'helix') return;
  if (immediate) {
    writeHelixHashNow();
    return;
  }
  window.clearTimeout(hashSyncTimer);
  hashSyncTimer = window.setTimeout(writeHelixHashNow, 180);
}

function setMode(next: 'cycle' | 'helix', instant = motion.reduced, forceCardOpen = false) {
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
    if (forceCardOpen) helixUi.setCardOpen(true);
    else if (window.innerWidth <= 900 || scene.helixState().view === 'full') helixUi.setCardOpen(false);
    const home = helixPoseFor(scene.helixState().view);
    orbit.setHomePose(home);
    orbit.flyTo(home, 680, instant);
    syncHelixUi();
    scheduleHashSync(true);
    requestAnimationFrame(() => helixUi.redraw());
  } else {
    window.clearTimeout(hashSyncTimer);
    hashSyncTimer = 0;
    setHelixCoreTip(false);
    setHelixHoverTip(null);
    helixUi.setPlaying(false);
    orbit.setHomePose(null);
    orbit.reset(instant);
    if (window.location.hash.startsWith('#helix')) {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      } catch {
        /* history optional */
      }
    }
  }
}

function applyHashFromLocation(instant: boolean) {
  const hash = window.location.hash;
  const parsed = parseHelixHash(hash);
  if (parsed) {
    scene.setHelixState({
      view: parsed.view,
      lens: parsed.lens,
      costBasis: parsed.costBasis,
      paramBasis: parsed.paramBasis,
      selectedId: parsed.selectedId,
      soloLab: parsed.soloLab,
      t: parsed.t,
    });
    if (motion.mode !== 'helix') {
      setMode('helix', instant, parsed.explicitModel);
    } else {
      const target = helixPoseFor(parsed.view);
      orbit.setHomePose(target);
      orbit.flyTo(target, 680, instant);
      if (parsed.explicitModel) helixUi.setCardOpen(true);
      else if (parsed.view === 'full') helixUi.setCardOpen(false);
      syncHelixUi();
    }
  } else if (motion.mode === 'helix' && (hash === '' || hash === '#' || hash.startsWith('#pin='))) {
    setMode('cycle', instant);
  }
}

window.addEventListener('hashchange', () => applyHashFromLocation(motion.reduced));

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
    if (hovered || tipFor !== null) placeTip(ev.clientX, ev.clientY);
  },
  { passive: true },
);

// ------------------------------------------------------------ playback switches
function syncSoundUi() {
  const on = sound.isEnabled();
  soundBtn.setAttribute('aria-pressed', String(on));
  const label = on ? 'Mute sound' : 'Unmute sound';
  soundBtn.setAttribute('aria-label', label);
  soundBtn.title = label;
}
soundBtn.addEventListener('click', () => {
  void sound.start();
  sound.toggle();
  syncSoundUi();
});

function syncPauseUi() {
  pauseBtn.setAttribute('aria-pressed', String(motion.paused));
  const label = motion.paused ? 'Resume orbits' : 'Pause orbits';
  pauseBtn.setAttribute('aria-label', label);
  pauseBtn.title = label;
}
function togglePause() {
  motion.paused = !motion.paused;
  if (motion.paused) {
    helixUi.setPlaying(false);
  }
  syncPauseUi();
}
pauseBtn.addEventListener('click', togglePause);

// One-click shareable URL copy
let copyResetTimer = 0;
async function copyCurrentUrl(): Promise<boolean> {
  if (motion.mode === 'helix') writeHelixHashNow();
  const url = window.location.href;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    /* fallback below */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

if (shareBtn) {
  shareBtn.addEventListener('click', () => {
    void copyCurrentUrl().then((ok) => {
      if (!ok) return;
      shareBtn.classList.add('is-copied');
      shareBtn.setAttribute('aria-label', 'Copied link');
      shareBtn.title = 'Copied link';
      window.clearTimeout(copyResetTimer);
      copyResetTimer = window.setTimeout(() => {
        shareBtn.classList.remove('is-copied');
        shareBtn.setAttribute('aria-label', 'Copy link to current view');
        shareBtn.title = 'Copy link to current view';
      }, 1400);
    });
  });
}

// ------------------------------------------------------------ Notes & Shortcuts popover
let infoOpen = false;
function setInfoOpen(open: boolean) {
  if (!infoPopover || !infoBtn) return;
  if (open && motion.mode === 'helix') {
    helixUi.setCardOpen(false);
  }
  infoOpen = open;
  app.classList.toggle('is-info-open', open);
  infoPopover.hidden = !open;
  infoBtn.setAttribute('aria-expanded', String(open));
  infoBtn.classList.toggle('is-active', open);
}

if (infoPopover) {
  infoPopover.innerHTML = `
    <div class="info-head">
      <h2 class="info-title">Notes &amp; Shortcuts</h2>
      <button type="button" id="info-close" class="info-close" aria-label="Close notes and shortcuts">&times;</button>
    </div>
    <section class="info-section">
      <p><strong>AA v5.1</strong> uses primary Artificial Analysis Intelligence Index v5.1 scores (late 2026); <strong>Normalized est.</strong> cross-walks 2012-early 2026 milestones onto the same scale.</p>
      <p><code>Blended $/1M</code> = (3 &times; input + output) &divide; 4. <code>$/pt</code> = Blended &divide; Index (<code>vs GPT-4</code> baseline at <code>$2.68/pt</code>). <code>AA Index Task</code> = weighted USD per AA v5.1 task, including thinking tokens and caching.</p>
      <p><strong>Open Weights</strong> ranks disclosed open-weight models by <code>B/pt</code> (parameters &divide; Index): <code>Total</code> tracks local VRAM footprint, while <code>Active</code> tracks sparse MoE inference compute.</p>
      <p>The time axis compresses 2012-Mar 2023 (28%) to preserve 2023-2026 release detail (72%).</p>
    </section>
    <section class="info-section">
      <h3>Sources</h3>
      <p>Artificial Analysis, Epoch AI, arXiv / NeurIPS / Nature papers, Hugging Face, and official lab announcements. Select any model to inspect specs and permanent primary source links.</p>
    </section>
    <section class="info-section">
      <h3>Shortcuts</h3>
      <ul class="info-keys">
        <li><kbd>H</kbd><span>Cycle / Helix</span></li>
        <li><kbd>Space</kbd><span>Play / Pause</span></li>
        <li><kbd>&larr;</kbd> <kbd>&rarr;</kbd><span>Step milestones</span></li>
        <li><kbd>R</kbd><span>Reset camera</span></li>
        <li><kbd>Esc</kbd><span>Deselect / Close</span></li>
        <li><kbd>?</kbd><span>Toggle guide</span></li>
      </ul>
      <p class="info-tip">Tip: click a lab twice in the legend to solo its timeline.</p>
    </section>
  `;

  infoPopover.querySelector('#info-close')?.addEventListener('click', () => {
    setInfoOpen(false);
    infoBtn?.focus();
  });
  infoPopover.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  infoPopover.addEventListener('wheel', (ev) => ev.stopPropagation());
  infoPopover.addEventListener('dblclick', (ev) => ev.stopPropagation());
}

if (infoBtn) {
  infoBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setInfoOpen(!infoOpen);
  });
}

document.addEventListener('pointerdown', (ev) => {
  if (!infoOpen) return;
  const target = ev.target;
  if (target instanceof Node && (infoPopover?.contains(target) || infoBtn?.contains(target))) {
    return;
  }
  setInfoOpen(false);
});

// Clean self-removing iOS Safari / desktop audio unlock
const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
function removeAudioUnlock() {
  for (const evt of UNLOCK_EVENTS) {
    window.removeEventListener(evt, unlockAudio);
  }
}
function unlockAudio(ev: Event) {
  if (!sound.isEnabled()) return;
  if (ev instanceof PointerEvent && ev.type === 'pointerdown' && ev.button !== 0) return;
  void sound.start().then(() => {
    syncSoundUi();
    if (sound.state() === 'running') {
      removeAudioUnlock();
    }
  });
  if (sound.state() === 'running') {
    removeAudioUnlock();
  }
}
for (const evt of UNLOCK_EVENTS) {
  window.addEventListener(evt, unlockAudio, { passive: true });
}

window.addEventListener('keydown', (ev) => {
  const target = ev.target;
  const inTextField =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable);

  if (ev.code === 'Space' && !(target instanceof HTMLButtonElement) && !(target instanceof HTMLAnchorElement)) {
    if (inTextField) return;
    ev.preventDefault();
    if (motion.mode === 'helix') {
      helixUi.togglePlay();
    } else {
      togglePause();
    }
  } else if ((ev.key === 'h' || ev.key === 'H') && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
    if (inTextField) return;
    setMode(motion.mode === 'helix' ? 'cycle' : 'helix');
  } else if (ev.key === '?' && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
    if (inTextField) return;
    ev.preventDefault();
    setInfoOpen(!infoOpen);
  } else if (motion.mode === 'helix' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
    if (inTextField) return;
    ev.preventDefault();
    stepHelixMilestone(ev.key === 'ArrowLeft' ? -1 : 1);
  } else if (ev.key === 'Escape') {
    if (infoOpen) {
      setInfoOpen(false);
      return;
    }
    if (motion.mode === 'helix') {
      const cur = scene.helixState();
      if (cur.selectedId !== null || cur.soloLab !== null || helixUi.isCardOpen()) {
        scene.setHelixState({ selectedId: null, soloLab: null });
        helixUi.setCardOpen(false);
        helixUi.sync(scene.helixState());
        scheduleHashSync(true);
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
applyHashFromLocation(true);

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
