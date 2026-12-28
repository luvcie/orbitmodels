// Helix Research Mode UI: Present vs. Full Helix view toggle, Intelligence vs.
// Cost/Intelligence lens toggle, playback speed control, collapsible floor-line
// timeline scrubber with unobtrusive mini-bar, Prev/Next milestone stepping,
// dual-mode chart with hover tooltips, clickable 11-lab legend, and sharp
// editorial specimen column.
import {
  FIRST_OPEN_T,
  FIRST_PRICED_T,
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  TIMELINE_SPLIT_T,
  YEAR_TICKS,
  activeReleasesAt,
  costPerIndex,
  formatBlendedPrice,
  formatCostPerPt,
  formatIsoDate,
  formatParamSize,
  formatParamsPerPt,
  formatTaskCost,
  frontierIndexAt,
  labActiveReleaseAt,
  leaderCostPerIndexAt,
  minCostPerIndexAt,
  minParamsPerIndexAt,
  openIndexAt,
  orgMeta,
  paramsPerIndex,
  releasesForLens,
  tToDateLabel,
  tToMonthYear,
  taskCostPerIndex,
  type LabId,
  type TimedRelease,
} from './data/releases';
import type { HelixCostBasis, HelixLens, HelixParamBasis, HelixState, HelixView } from './helix';

export interface HelixUiHandle {
  sync(state: HelixState): void;
  setPlaying(on: boolean): void;
  togglePlay(): void;
  isPlaying(): boolean;
  playbackSpeed(): number;
  setCardOpen(open: boolean): void;
  isCardOpen(): boolean;
  setDockOpen(open: boolean): void;
  isDockOpen(): boolean;
  redraw(): void;
  dispose(): void;
}

const SPEED_STEPS = [0.5, 1, 2, 4] as const;

function subtitleFor(state: HelixState): string {
  if (state.view === 'full') return '2012-2026 ascending capability helix · Click any node';
  if (state.lens === 'intelligence') {
    return 'Closer to core = higher Intelligence Index · Drag to tilt';
  }
  if (state.lens === 'open') {
    return state.paramBasis === 'active'
      ? 'Closer to core = fewer active parameters per Intelligence pt (faster open-weight inference) · Drag to tilt'
      : 'Closer to core = fewer total parameters per Intelligence pt (runs on smaller local hardware) · Drag to tilt';
  }
  return state.costBasis === 'task'
    ? 'Closer to core = lower AA benchmark cost per Intelligence pt (includes thinking tokens) · Drag to tilt'
    : 'Closer to core = lower $/Intelligence (blended $/1M) · Drag to tilt';
}

const GPT4_ENTRY = TIMED_RELEASES.find((r) => r.id === 'gpt-4') ?? TIMED_RELEASES[0];
const BASELINE_COST_PT = costPerIndex(GPT4_ENTRY) ?? 2.68;
const LLAMA1_ENTRY = TIMED_RELEASES.find((r) => r.id === 'llama-1') ?? TIMED_RELEASES[0];
const BASELINE_PARAMS_PT = paramsPerIndex(LLAMA1_ENTRY, 'total') ?? 5.42;

export function createHelixUi(
  root: HTMLElement,
  initial: HelixState,
  hooks: {
    onScrub(t: number, nearest: TimedRelease): void;
    onSelectRelease(release: TimedRelease): void;
    onStepRelease(delta: -1 | 1): void;
    onClickLab(lab: LabId): void;
    onChangeLens(lens: HelixLens): void;
    onChangeCostBasis(basis: HelixCostBasis): void;
    onChangeParamBasis(basis: HelixParamBasis): void;
    onChangeView(view: HelixView): void;
    onTogglePlay(playing: boolean): void;
  },
): HelixUiHandle {
  root.innerHTML = `
    <div class="helix-toolbar" id="helix-toolbar">
      <div class="helix-toolbar-row">
        <div class="helix-group" role="group" aria-label="Helix view">
          <button type="button" class="helix-pill" data-view="present" aria-pressed="false">Present</button>
          <button type="button" class="helix-pill" data-view="full" aria-pressed="false">Full Helix</button>
        </div>
        <span class="helix-divider" id="helix-divider" aria-hidden="true"></span>
        <div class="helix-group" id="helix-lens-group" role="group" aria-label="Orbital radius lens">
          <button type="button" class="helix-pill" data-lens="intelligence" aria-pressed="false">Intelligence</button>
          <button type="button" class="helix-pill" data-lens="cost" aria-pressed="false"><span class="lens-full">Cost / Intelligence</span><span class="lens-short">Cost</span></button>
          <button type="button" class="helix-pill" data-lens="open" aria-pressed="false"><span class="lens-full">Open Weights</span><span class="lens-short">Open</span></button>
        </div>
        <span class="helix-divider helix-basis-divider is-hidden" id="helix-basis-divider" aria-hidden="true"></span>
        <div class="helix-group helix-basis-group is-hidden" id="helix-basis-group" role="group" aria-label="Cost metric basis">
          <button type="button" class="helix-pill helix-basis-btn" data-cost-basis="token" aria-pressed="true" title="Blended API price per 1M tokens">$/1M</button>
          <button type="button" class="helix-pill helix-basis-btn" data-cost-basis="task" aria-pressed="false" title="Real USD per Artificial Analysis Intelligence Index v5.1 task (includes thinking tokens)">$/task</button>
        </div>
        <div class="helix-group helix-basis-group is-hidden" id="helix-param-group" role="group" aria-label="Open-weight parameter basis">
          <button type="button" class="helix-pill helix-basis-btn" data-param-basis="total" aria-pressed="true" title="Total parameters / Intelligence pt (VRAM & local hardware footprint)">Total</button>
          <button type="button" class="helix-pill helix-basis-btn" data-param-basis="active" aria-pressed="false" title="Active parameters per token / Intelligence pt (inference compute efficiency)">Active</button>
        </div>
        <button type="button" class="helix-card-reopen" id="helix-card-reopen" aria-label="Show specimen details">
          <span class="reopen-full">Specimen</span>
          <span class="reopen-short">Details</span>
        </button>
      </div>
      <div class="helix-subtitle" id="helix-subtitle">${subtitleFor(initial)}</div>
    </div>

    <aside class="helix-card" id="helix-card" aria-label="Selected model specimen"></aside>

    <section class="helix-dock" id="helix-dock" aria-label="Chronological scaling timeline">
      <div class="helix-dock-head">
        <div class="helix-dock-left">
          <button type="button" class="helix-play" id="helix-play" aria-label="Play timeline" aria-pressed="false" title="Play timeline">
            <span class="helix-play-glyph" aria-hidden="true"></span>
          </button>
          <button type="button" class="helix-speed" id="helix-speed" aria-label="Playback speed" title="Cycle playback speed">1x</button>
          <div class="helix-stepper" role="group" aria-label="Step milestones">
            <button type="button" class="helix-step-btn" id="helix-prev" aria-label="Previous milestone" title="Previous milestone (Left arrow)">&larr;</button>
            <span class="helix-step-count" id="helix-step-count"></span>
            <button type="button" class="helix-step-btn" id="helix-next" aria-label="Next milestone" title="Next milestone (Right arrow)">&rarr;</button>
          </div>
          <span class="helix-date" id="helix-date"></span>
          <span class="helix-headline" id="helix-headline"></span>
        </div>
        <div class="helix-dock-right">
          <div class="helix-readout" id="helix-readout"></div>
          <button type="button" class="helix-dock-toggle" id="helix-dock-hide" aria-label="Hide timeline chart" title="Hide timeline chart"><span class="dock-hide-full">Hide chart &#x25BE;</span><span class="dock-hide-short">Hide &#x25BE;</span></button>
        </div>
      </div>
      <div class="helix-curve-wrap" id="helix-curve-wrap">
        <canvas id="helix-curve" aria-label="AI capability and cost timeline from 2012 to 2026"></canvas>
        <div class="helix-hover-tip" id="helix-hover-tip" aria-hidden="true"></div>
      </div>
      <div class="helix-legend-row">
        <div class="helix-legend" id="helix-legend"></div>
        <div class="helix-curve-key" id="helix-curve-key" aria-hidden="true"></div>
      </div>
    </section>

    <div class="helix-dock-mini" id="helix-dock-mini" aria-hidden="true">
      <button type="button" class="helix-play helix-play-sm" id="helix-mini-play" aria-label="Play timeline" aria-pressed="false" title="Play timeline">
        <span class="helix-play-glyph" aria-hidden="true"></span>
      </button>
      <button type="button" class="helix-step-btn" id="helix-mini-prev" aria-label="Previous milestone" title="Previous milestone">&larr;</button>
      <button type="button" class="helix-step-btn" id="helix-mini-next" aria-label="Next milestone" title="Next milestone">&rarr;</button>
      <button type="button" class="helix-mini-expand" id="helix-dock-show" aria-label="Show timeline chart">
        <span>Show timeline</span>
        <span class="helix-mini-sep" aria-hidden="true">&middot;</span>
        <span class="helix-mini-date" id="helix-mini-date">DEC 2026</span>
      </button>
    </div>
  `;

  const subtitleEl = root.querySelector<HTMLElement>('#helix-subtitle')!;
  const dividerEl = root.querySelector<HTMLElement>('#helix-divider')!;
  const lensGroupEl = root.querySelector<HTMLElement>('#helix-lens-group')!;
  const basisDividerEl = root.querySelector<HTMLElement>('#helix-basis-divider')!;
  const basisGroupEl = root.querySelector<HTMLElement>('#helix-basis-group')!;
  const paramGroupEl = root.querySelector<HTMLElement>('#helix-param-group')!;
  const cardEl = root.querySelector<HTMLElement>('#helix-card')!;
  const reopenBtn = root.querySelector<HTMLButtonElement>('#helix-card-reopen')!;
  const dockEl = root.querySelector<HTMLElement>('#helix-dock')!;
  const dockHideBtn = root.querySelector<HTMLButtonElement>('#helix-dock-hide')!;
  const dockMiniEl = root.querySelector<HTMLElement>('#helix-dock-mini')!;
  const dockShowBtn = root.querySelector<HTMLButtonElement>('#helix-dock-show')!;
  const miniDateEl = root.querySelector<HTMLElement>('#helix-mini-date')!;
  const miniPlayBtn = root.querySelector<HTMLButtonElement>('#helix-mini-play')!;
  const miniPrevBtn = root.querySelector<HTMLButtonElement>('#helix-mini-prev')!;
  const miniNextBtn = root.querySelector<HTMLButtonElement>('#helix-mini-next')!;
  const playBtn = root.querySelector<HTMLButtonElement>('#helix-play')!;
  const speedBtn = root.querySelector<HTMLButtonElement>('#helix-speed')!;
  const prevBtn = root.querySelector<HTMLButtonElement>('#helix-prev')!;
  const nextBtn = root.querySelector<HTMLButtonElement>('#helix-next')!;
  const stepCountEl = root.querySelector<HTMLElement>('#helix-step-count')!;
  const dateEl = root.querySelector<HTMLElement>('#helix-date')!;
  const headlineEl = root.querySelector<HTMLElement>('#helix-headline')!;
  const readoutEl = root.querySelector<HTMLElement>('#helix-readout')!;
  const curveWrap = root.querySelector<HTMLElement>('#helix-curve-wrap')!;
  const curveCanvas = root.querySelector<HTMLCanvasElement>('#helix-curve')!;
  const hoverTipEl = root.querySelector<HTMLElement>('#helix-hover-tip')!;
  const legendEl = root.querySelector<HTMLElement>('#helix-legend')!;
  const curveKeyEl = root.querySelector<HTMLElement>('#helix-curve-key')!;
  const lensBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-lens]')];
  const basisBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-cost-basis]')];
  const paramBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-param-basis]')];
  const viewBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-view]')];

  const ctx = curveCanvas.getContext('2d')!;
  let state: HelixState = { ...initial };
  let playing = false;
  let speedIdx = 1; // 1x default
  let cardOpen = window.innerWidth > 900;
  let dockOpen = true;
  let lastCardKey = '';
  let lastLegendKey = '';
  let lastCurveKeyLens: HelixLens | '' = '';
  let hoveredReleaseId: string | null = null;

  const PAD_L = 40;
  const PAD_R = 18;
  const PAD_T = 10;
  const PAD_B = 18;
  const SCORE_MIN = 0;
  const SCORE_SPAN = 68;
  const LOG_COST_MIN = -2.55;
  const LOG_COST_MAX = 0.62;
  const LOG_COST_SPAN = LOG_COST_MAX - LOG_COST_MIN;
  const LOG_PARAM_MIN = -0.95;
  const LOG_PARAM_MAX = 1.92;
  const LOG_PARAM_SPAN = LOG_PARAM_MAX - LOG_PARAM_MIN;

  const effectiveChartLens = (): HelixLens => (state.view === 'full' ? 'intelligence' : state.lens);

  const chartDomainStart = (): number => {
    const lens = effectiveChartLens();
    if (lens === 'cost') return FIRST_PRICED_T;
    if (lens === 'open') return FIRST_OPEN_T;
    return 0;
  };

  const tToX = (t: number, cw: number): number => {
    const t0 = chartDomainStart();
    const u = (t - t0) / Math.max(1e-4, 1 - t0);
    return PAD_L + Math.max(0, Math.min(1, u)) * cw;
  };

  const xToT = (localX: number, cw: number): number => {
    const t0 = chartDomainStart();
    const u = Math.max(0, Math.min(1, (localX - PAD_L) / Math.max(1, cw)));
    return t0 + u * (1 - t0);
  };

  const nearestReleaseFor = (t: number, soloLab: LabId | null): TimedRelease => {
    const base = releasesForLens(effectiveChartLens());
    const pool = soloLab ? base.filter((r) => r.lab === soloLab) : base;
    let best: TimedRelease | null = null;
    for (const r of pool) {
      if (r.t <= t + 0.005) best = r;
    }
    return best ?? pool[0] ?? base[0];
  };

  const syncButtons = () => {
    lensBtns.forEach((b) => {
      const active = b.dataset.lens === state.lens;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    basisBtns.forEach((b) => {
      const active = b.dataset.costBasis === state.costBasis;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    paramBtns.forEach((b) => {
      const active = b.dataset.paramBasis === state.paramBasis;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    viewBtns.forEach((b) => {
      const active = b.dataset.view === state.view;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };

  const setCardOpen = (open: boolean) => {
    cardOpen = open;
    root.classList.toggle('is-card-open', open);
    cardEl.classList.toggle('is-collapsed', !open);
    cardEl.setAttribute('aria-hidden', String(!open));
    reopenBtn.classList.toggle('is-visible', !open);
  };

  const setDockOpen = (open: boolean) => {
    dockOpen = open;
    root.classList.toggle('is-dock-collapsed', !open);
    dockEl.classList.toggle('is-collapsed', !open);
    dockEl.setAttribute('aria-hidden', String(!open));
    dockMiniEl.classList.toggle('is-visible', !open);
    dockMiniEl.setAttribute('aria-hidden', String(open));
    if (open) {
      requestAnimationFrame(() => {
        measureWrap();
        drawCurve();
      });
    }
  };

  const syncPlayButtons = () => {
    const label = playing ? 'Pause timeline' : 'Play timeline';
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.setAttribute('aria-label', label);
    playBtn.title = label;
    miniPlayBtn.setAttribute('aria-pressed', String(playing));
    miniPlayBtn.setAttribute('aria-label', label);
    miniPlayBtn.title = label;
  };

  const renderCard = () => {
    const rel =
      (state.selectedId ? TIMED_RELEASES.find((r) => r.id === state.selectedId) : null) ??
      nearestReleaseFor(state.t, state.soloLab);
    const chartLens = effectiveChartLens();
    const basis =
      chartLens === 'cost' ? state.costBasis : chartLens === 'open' ? state.paramBasis : 'token';
    const cardKey = `${rel.id}|${chartLens}|${basis}`;
    if (cardKey === lastCardKey) return;
    lastCardKey = cardKey;

    const meta = orgMeta(rel.lab);
    const tag = rel.kind === 'paper' ? 'Paper' : rel.openWeights ? 'Open weights' : 'Closed';
    const shortTag = rel.kind === 'paper' ? 'Paper' : rel.openWeights ? 'Open' : 'Closed';
    const cptVal = costPerIndex(rel);
    const cpt = cptVal === null ? 'N/A' : `${formatCostPerPt(cptVal)} / pt`;
    const taskUsd = rel.costPerTaskUsd ?? null;
    const taskPtVal = taskCostPerIndex(rel);
    const totalPpt = paramsPerIndex(rel, 'total');
    const activePpt = paramsPerIndex(rel, 'active');
    const taskRowHtml =
      taskUsd !== null
        ? `<div class="helix-spec-row"><dt>AA Index Task</dt><dd>${formatTaskCost(taskUsd)} / task</dd></div>`
        : '';
    const paramRowHtml =
      totalPpt !== null
        ? `<div class="helix-spec-row"><dt>Param Density</dt><dd>${formatParamsPerPt(totalPpt)}${activePpt !== null && Math.abs(activePpt - totalPpt) > 0.01 ? ` · ${formatParamsPerPt(activePpt)} act` : ''}</dd></div>`
        : '';
    const blendedStr =
      rel.blendedPricePerM !== null
        ? rel.pricePerM && !/^n\/a/i.test(rel.pricePerM)
          ? `${formatBlendedPrice(rel.blendedPricePerM)} · ${rel.pricePerM}`
          : formatBlendedPrice(rel.blendedPricePerM)
        : rel.pricePerM || 'N/A';
    const computeHtml = rel.compute.replace(/10\^(\d+)/g, '10<sup>$1</sup>');

    const heroHtml =
      chartLens === 'open'
        ? `
          <div class="helix-hero-datum is-cost">
            <span class="helix-hero-val">${formatParamSize(state.paramBasis === 'active' ? rel.activeParamsB : rel.totalParamsB)}</span>
            <div class="helix-hero-caption">
              <span>${state.paramBasis === 'active' ? 'active params' : 'total params'} · ${formatParamsPerPt(state.paramBasis === 'active' ? activePpt : totalPpt)}</span>
              <span>${rel.index} ${rel.indexBasis}${rel.totalParamsB && rel.activeParamsB && rel.activeParamsB !== rel.totalParamsB ? ` · ${formatParamSize(rel.totalParamsB)} total` : ''}</span>
            </div>
          </div>
        `
        : chartLens === 'cost' && basis === 'task'
          ? `
            <div class="helix-hero-datum is-cost">
              <span class="helix-hero-val">${formatTaskCost(taskUsd)}</span>
              <div class="helix-hero-caption">
                <span>per AA Index task</span>
                <span>${rel.index} ${rel.indexBasis}${taskPtVal !== null ? ` · ${formatCostPerPt(taskPtVal)}/pt` : ''}</span>
              </div>
            </div>
          `
          : chartLens === 'cost'
            ? `
              <div class="helix-hero-datum is-cost">
                <span class="helix-hero-val">${cptVal === null ? 'N/A' : formatCostPerPt(cptVal)}</span>
                <div class="helix-hero-caption">
                  <span>per Intelligence pt</span>
                  <span>${rel.index} ${rel.indexBasis}</span>
                </div>
              </div>
            `
            : `
              <div class="helix-hero-datum">
                <span class="helix-hero-val">${rel.index}</span>
                <div class="helix-hero-caption">
                  <span>${rel.indexBasis} Index</span>
                  <span>${tag}</span>
                </div>
              </div>
            `;

    const firstRowHtml =
      chartLens === 'cost' || chartLens === 'open'
        ? `<div class="helix-spec-row"><dt>Index (${rel.indexBasis})</dt><dd>${rel.index} (${shortTag})</dd></div>`
        : `<div class="helix-spec-row"><dt>$/Intelligence pt</dt><dd>${cpt}</dd></div>`;

    cardEl.innerHTML = `
      <div class="helix-card-head">
        <span class="helix-lab-tag" style="--lab-color:${meta.color}">
          <i></i>${meta.name}
        </span>
        <div class="helix-card-meta">
          <span class="helix-card-date">${formatIsoDate(rel.date)}</span>
          <button type="button" class="helix-card-close" aria-label="Hide specimen">&times;</button>
        </div>
      </div>
      <div class="helix-card-model">${rel.model}</div>
      ${heroHtml}
      <p class="helix-card-summary">${rel.summary}</p>
      <dl class="helix-specs">
        ${firstRowHtml}
        ${paramRowHtml}
        <div class="helix-spec-row"><dt>Blended $/1M</dt><dd>${blendedStr}</dd></div>
        ${taskRowHtml}
        <div class="helix-spec-row"><dt>Architecture</dt><dd>${rel.params}</dd></div>
        <div class="helix-spec-row"><dt>Compute</dt><dd>${computeHtml}</dd></div>
      </dl>
      <div class="helix-sources">
        ${rel.sources
          .map(
            (s) =>
              `<a class="helix-source" href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label} ↗</a>`,
          )
          .join('')}
      </div>
    `;
    cardEl.querySelector('.helix-card-close')?.addEventListener('click', () => setCardOpen(false));
  };

  const renderLegend = () => {
    const chartLens = effectiveChartLens();
    const isCostLens = chartLens === 'cost';
    const isOpenLens = chartLens === 'open';
    const activeRels = LAB_ORDER.map((id) =>
      labActiveReleaseAt(id, state.t, chartLens, state.paramBasis),
    );
    const activeFlags = activeRels
      .map((rel) => (!rel ? '0' : isCostLens && costPerIndex(rel) === null ? 'u' : '1'))
      .join('');
    const sel = state.selectedId ? TIMED_RELEASES.find((r) => r.id === state.selectedId) : null;
    const key = `${chartLens}|${state.paramBasis}|${activeFlags}|${state.soloLab ?? ''}|${sel?.lab ?? ''}`;
    if (key === lastLegendKey) return;
    lastLegendKey = key;

    legendEl.innerHTML = LAB_ORDER.map((id, i) => {
      const lab = LABS[id];
      const activeRel = activeRels[i];
      const existsNow = activeRel !== null;
      const unpricedInCost = isCostLens && activeRel !== null && costPerIndex(activeRel) === null;
      const isSolo = state.soloLab === id;
      const isSelectedLab = sel?.lab === id && state.soloLab === null;
      const dim = !existsNow || unpricedInCost || (state.soloLab !== null && !isSolo);
      let title: string;
      if (!existsNow) {
        title = isOpenLens
          ? `${lab.name}: closed weights (no disclosed open-weight release)`
          : `Jump to ${lab.name} first release`;
      } else if (isSolo) {
        title = 'Click to show all labs';
      } else if (unpricedInCost) {
        title = `${lab.name}: no public API pricing at this date`;
      } else if (isSelectedLab) {
        title = `Click again to solo ${lab.name}`;
      } else {
        title = `Select ${lab.name} at this date`;
      }
      return `<button type="button" class="helix-leg-btn${dim ? ' is-dim' : ''}${isSolo ? ' is-solo' : ''}${isSelectedLab ? ' is-picked' : ''}" data-lab="${id}" title="${title}">
        <i style="background:${lab.color}"></i>${lab.name}
      </button>`;
    }).join('');
    legendEl.querySelectorAll<HTMLButtonElement>('.helix-leg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        hooks.onClickLab(btn.dataset.lab as LabId);
      });
    });
  };

  const renderCurveKey = () => {
    const effectiveLens = effectiveChartLens();
    if (lastCurveKeyLens === effectiveLens) return;
    lastCurveKeyLens = effectiveLens;
    if (effectiveLens === 'intelligence') {
      curveKeyEl.innerHTML =
        '<span class="ck-gold"><i></i>Frontier</span><span class="ck-teal"><i></i>Open weights</span>';
    } else if (effectiveLens === 'open') {
      curveKeyEl.innerHTML =
        '<span class="ck-teal"><i></i>Best Total B/pt</span><span class="ck-gold"><i></i>Best Active B/pt</span>';
    } else {
      curveKeyEl.innerHTML =
        '<span class="ck-teal"><i></i>Best $/pt</span><span class="ck-gold"><i></i>Frontier $/pt</span>';
    }
  };

  let wrapW = 0;
  let wrapH = 0;
  const measureWrap = () => {
    const rect = curveWrap.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      wrapW = Math.max(200, Math.round(rect.width));
      wrapH = Math.max(48, Math.round(rect.height));
    }
  };

  const resizeCanvas = () => {
    if (wrapW === 0 || wrapH === 0) measureWrap();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = wrapW || 200;
    const h = wrapH || 56;
    if (curveCanvas.width !== Math.round(w * dpr) || curveCanvas.height !== Math.round(h * dpr)) {
      curveCanvas.width = Math.round(w * dpr);
      curveCanvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  };

  const yForRelease = (rel: TimedRelease, ch: number): number | null => {
    const lens = effectiveChartLens();
    if (lens === 'intelligence') {
      return PAD_T + ch * (1 - (rel.index - SCORE_MIN) / SCORE_SPAN);
    }
    if (lens === 'open') {
      const p = paramsPerIndex(rel, state.paramBasis);
      if (p === null) return null;
      const lv = Math.log10(Math.max(1e-2, p));
      return PAD_T + ch * (1 - (lv - LOG_PARAM_MIN) / LOG_PARAM_SPAN);
    }
    const c = costPerIndex(rel);
    if (c === null) return null;
    const lv = Math.log10(Math.max(1e-4, c));
    return PAD_T + ch * (1 - (lv - LOG_COST_MIN) / LOG_COST_SPAN);
  };

  const drawCurve = () => {
    if (!dockOpen) return;
    const { w, h } = resizeCanvas();
    ctx.clearRect(0, 0, w, h);

    const cw = w - PAD_L - PAD_R;
    const ch = h - PAD_T - PAD_B;
    const xOf = (t: number) => tToX(t, cw);
    const yOfScore = (score: number) => PAD_T + ch * (1 - (score - SCORE_MIN) / SCORE_SPAN);
    const yOfCost = (val: number) => {
      const lv = Math.log10(Math.max(1e-4, val));
      return PAD_T + ch * (1 - (lv - LOG_COST_MIN) / LOG_COST_SPAN);
    };
    const yOfParam = (val: number) => {
      const lv = Math.log10(Math.max(1e-2, val));
      return PAD_T + ch * (1 - (lv - LOG_PARAM_MIN) / LOG_PARAM_SPAN);
    };
    const chartLens = effectiveChartLens();

    ctx.font = '9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';

    if (chartLens === 'intelligence') {
      for (const tick of [20, 40, 60]) {
        const y = yOfScore(tick);
        ctx.beginPath();
        ctx.moveTo(PAD_L, y);
        ctx.lineTo(w - PAD_R, y);
        ctx.strokeStyle = 'rgba(244, 238, 224, 0.06)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(150, 162, 188, 0.56)';
        ctx.fillText(String(tick), PAD_L - 7, y + 3);
      }

      if (state.t < 0.995) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const t = state.t + (i / 48) * (1 - state.t);
          const x = xOf(t);
          const y = yOfScore(frontierIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(242, 179, 95, 0.18)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (state.t > 0.001) {
        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = (i / 90) * state.t;
          const x = xOf(t);
          const y = yOfScore(openIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(70, 211, 190, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(xOf(0), PAD_T + ch);
        for (let i = 0; i <= 90; i++) {
          const t = (i / 90) * state.t;
          ctx.lineTo(xOf(t), yOfScore(frontierIndexAt(t)));
        }
        ctx.lineTo(xOf(state.t), PAD_T + ch);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + ch);
        fill.addColorStop(0, 'rgba(242, 179, 95, 0.2)');
        fill.addColorStop(1, 'rgba(242, 179, 95, 0.01)');
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = (i / 90) * state.t;
          const x = xOf(t);
          const y = yOfScore(frontierIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#f2b35f';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    } else if (chartLens === 'open') {
      const paramTicks: ReadonlyArray<[number, string]> = [
        [20, '20B'],
        [2, '2B'],
        [0.2, '0.2B'],
      ];
      for (const [val, lbl] of paramTicks) {
        const y = yOfParam(val);
        ctx.beginPath();
        ctx.moveTo(PAD_L, y);
        ctx.lineTo(w - PAD_R, y);
        ctx.strokeStyle = 'rgba(244, 238, 224, 0.06)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(150, 162, 188, 0.6)';
        ctx.fillText(lbl, PAD_L - 6, y + 3);
      }

      const futureStart = Math.max(FIRST_OPEN_T, state.t);
      if (futureStart < 0.995) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const t = futureStart + (i / 48) * (1 - futureStart);
          const x = xOf(t);
          const y = yOfParam(minParamsPerIndexAt(t, state.paramBasis));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(70, 211, 190, 0.2)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (state.t > FIRST_OPEN_T) {
        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_OPEN_T + (i / 90) * (state.t - FIRST_OPEN_T);
          const x = xOf(t);
          const y = yOfParam(minParamsPerIndexAt(t, 'active'));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(242, 179, 95, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(xOf(FIRST_OPEN_T), PAD_T + ch);
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_OPEN_T + (i / 90) * (state.t - FIRST_OPEN_T);
          ctx.lineTo(xOf(t), yOfParam(minParamsPerIndexAt(t, 'total')));
        }
        ctx.lineTo(xOf(state.t), PAD_T + ch);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + ch);
        fill.addColorStop(0, 'rgba(70, 211, 190, 0.2)');
        fill.addColorStop(1, 'rgba(70, 211, 190, 0.01)');
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_OPEN_T + (i / 90) * (state.t - FIRST_OPEN_T);
          const x = xOf(t);
          const y = yOfParam(minParamsPerIndexAt(t, 'total'));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#46d3be';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    } else {
      const costTicks: ReadonlyArray<[number, string]> = [
        [1, '$1'],
        [0.1, '$0.10'],
        [0.01, '$0.01'],
      ];
      for (const [val, lbl] of costTicks) {
        const y = yOfCost(val);
        ctx.beginPath();
        ctx.moveTo(PAD_L, y);
        ctx.lineTo(w - PAD_R, y);
        ctx.strokeStyle = 'rgba(244, 238, 224, 0.06)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(150, 162, 188, 0.6)';
        ctx.fillText(lbl, PAD_L - 6, y + 3);
      }

      const futureStart = Math.max(FIRST_PRICED_T, state.t);
      if (futureStart < 0.995) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const t = futureStart + (i / 48) * (1 - futureStart);
          const x = xOf(t);
          const y = yOfCost(minCostPerIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(70, 211, 190, 0.2)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (state.t > FIRST_PRICED_T) {
        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_PRICED_T + (i / 90) * (state.t - FIRST_PRICED_T);
          const x = xOf(t);
          const y = yOfCost(leaderCostPerIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(242, 179, 95, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(xOf(FIRST_PRICED_T), PAD_T + ch);
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_PRICED_T + (i / 90) * (state.t - FIRST_PRICED_T);
          ctx.lineTo(xOf(t), yOfCost(minCostPerIndexAt(t)));
        }
        ctx.lineTo(xOf(state.t), PAD_T + ch);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + ch);
        fill.addColorStop(0, 'rgba(70, 211, 190, 0.2)');
        fill.addColorStop(1, 'rgba(70, 211, 190, 0.01)');
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const t = FIRST_PRICED_T + (i / 90) * (state.t - FIRST_PRICED_T);
          const x = xOf(t);
          const y = yOfCost(minCostPerIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#46d3be';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // Playhead
    const px = xOf(state.t);
    ctx.beginPath();
    ctx.moveTo(px, PAD_T - 4);
    ctx.lineTo(px, PAD_T + ch + 2);
    ctx.strokeStyle = 'rgba(244, 238, 224, 0.82)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Milestone dots (unselected first, hovered/selected on top for crisp separation)
    const drawDot = (rel: TimedRelease, y: number, isSel: boolean, isHov: boolean) => {
      const x = xOf(rel.t);
      const r = isSel ? 4.5 : isHov ? 4.0 : 2.6;
      const alpha = rel.t <= state.t + 0.012 || isHov || isSel ? 1 : 0.28;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = isSel ? '#ffffff' : orgMeta(rel.lab).color;
      ctx.fill();
      if (rel.t >= 0.85 || isSel || isHov) {
        ctx.strokeStyle = 'rgba(4, 7, 16, 0.85)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const topDots: Array<{ rel: TimedRelease; y: number; isSel: boolean; isHov: boolean }> = [];
    for (const rel of releasesForLens(chartLens)) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const y = yForRelease(rel, ch);
      if (y === null) continue;
      const isSel = state.selectedId !== null && rel.id === state.selectedId;
      const isHov = rel.id === hoveredReleaseId;
      if (isSel || isHov) {
        topDots.push({ rel, y, isSel, isHov });
      } else {
        drawDot(rel, y, false, false);
      }
    }
    for (const d of topDots) {
      drawDot(d.rel, d.y, d.isSel, d.isHov);
    }

    // Subtle // compression break tick at Mar 2023 (2012-2023 compressed to 28% of axis)
    const domainStart = chartDomainStart();
    if (TIMELINE_SPLIT_T > domainStart + 0.01) {
      const splitX = xOf(TIMELINE_SPLIT_T);
      const axisY = PAD_T + ch;
      ctx.beginPath();
      ctx.moveTo(splitX - 3.5, axisY + 3);
      ctx.lineTo(splitX - 0.5, axisY - 3);
      ctx.moveTo(splitX + 0.5, axisY + 3);
      ctx.lineTo(splitX + 3.5, axisY - 3);
      ctx.strokeStyle = 'rgba(150, 162, 188, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Year axis labels (skip colliding ticks on very narrow viewports)
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(150, 162, 188, 0.68)';
    ctx.textAlign = 'center';
    const ticks =
      chartLens === 'cost'
        ? [
            { label: '2020', t: FIRST_PRICED_T },
            ...YEAR_TICKS.filter((yr) => yr.t > FIRST_PRICED_T + 0.01),
          ]
        : chartLens === 'open'
          ? [
              { label: '2023', t: FIRST_OPEN_T },
              ...YEAR_TICKS.filter((yr) => yr.t > FIRST_OPEN_T + 0.02),
            ]
          : YEAR_TICKS;
    let lastYrX = -999;
    for (const yr of ticks) {
      const x = Math.max(PAD_L + 13, Math.min(w - PAD_R - 13, xOf(yr.t)));
      if (x - lastYrX < 38) continue;
      lastYrX = x;
      ctx.fillText(yr.label, x, h - 3);
    }
  };

  const syncHeader = () => {
    const chartLens = effectiveChartLens();
    const basePool = releasesForLens(chartLens);
    const pool = state.soloLab ? basePool.filter((r) => r.lab === state.soloLab) : basePool;
    const selectedRel = state.selectedId ? pool.find((r) => r.id === state.selectedId) ?? null : null;
    const refRel = selectedRel ?? nearestReleaseFor(state.t, state.soloLab);
    const idx = Math.max(0, pool.findIndex((r) => r.id === refRel.id));
    const activeAtT = activeReleasesAt(state.t, chartLens, state.paramBasis);
    const activeCount = activeAtT.length;
    const atStart = idx <= 0;
    const atEnd = idx >= pool.length - 1;

    stepCountEl.textContent = `${idx + 1}/${pool.length}`;
    prevBtn.disabled = atStart;
    nextBtn.disabled = atEnd;
    miniPrevBtn.disabled = atStart;
    miniNextBtn.disabled = atEnd;

    dateEl.textContent =
      window.innerWidth <= 900 ? tToMonthYear(state.t) : tToDateLabel(state.t);
    miniDateEl.textContent = tToMonthYear(state.t);
    headlineEl.textContent = selectedRel
      ? `${selectedRel.model} (${orgMeta(selectedRel.lab).name})`
      : '';
    subtitleEl.textContent = subtitleFor(state);
    const hideLens = state.view === 'full';
    const hideCostBasis = hideLens || state.lens !== 'cost';
    const hideParamBasis = hideLens || state.lens !== 'open';
    lensGroupEl.classList.toggle('is-hidden', hideLens);
    dividerEl.classList.toggle('is-hidden', hideLens);
    basisGroupEl.classList.toggle('is-hidden', hideCostBasis);
    paramGroupEl.classList.toggle('is-hidden', hideParamBasis);
    basisDividerEl.classList.toggle('is-hidden', hideCostBasis && hideParamBasis);

    if (effectiveChartLens() === 'intelligence') {
      readoutEl.innerHTML = `<strong>${activeCount}</strong> active · Frontier <strong>${frontierIndexAt(state.t).toFixed(0)}</strong> · Open <strong>${openIndexAt(state.t).toFixed(0)}</strong>`;
    } else if (effectiveChartLens() === 'open') {
      if (state.t < FIRST_OPEN_T) {
        readoutEl.innerHTML = `<strong>Open Weights</strong> modern era begins Feb 2023 (LLaMA)`;
      } else {
        const bestP = minParamsPerIndexAt(state.t, state.paramBasis);
        const factor = Math.round(BASELINE_PARAMS_PT / Math.max(0.05, bestP));
        const unitLabel = state.paramBasis === 'active' ? 'active' : 'total';
        readoutEl.innerHTML =
          factor >= 2
            ? `<strong>${activeCount}</strong> open models · Best <strong>${formatParamsPerPt(bestP)}</strong> ${unitLabel} (${factor}x leaner vs LLaMA '23)`
            : `<strong>${activeCount}</strong> open models · Best <strong>${formatParamsPerPt(bestP)}</strong> ${unitLabel}`;
      }
    } else if (state.costBasis === 'task') {
      const benchmarked = activeAtT.filter((r) => taskCostPerIndex(r) !== null);
      if (!benchmarked.length) {
        readoutEl.innerHTML = `<strong>AA v5.1</strong> task cost tracked from late 2026`;
      } else {
        let bestTask = benchmarked[0];
        let bestRatio = taskCostPerIndex(bestTask) ?? Infinity;
        for (const r of benchmarked) {
          const ratio = taskCostPerIndex(r) ?? Infinity;
          if (ratio < bestRatio) {
            bestRatio = ratio;
            bestTask = r;
          }
        }
        readoutEl.innerHTML = `<strong>${benchmarked.length}</strong> benchmarked · Best <strong>${formatTaskCost(bestTask.costPerTaskUsd)}/task</strong> (incl. thinking tokens)`;
      }
    } else if (state.t < FIRST_PRICED_T) {
      readoutEl.innerHTML = `<strong>${activeCount}</strong> active · Pre-API academic era`;
    } else {
      const pricedCount = activeAtT.filter((r) => costPerIndex(r) !== null).length;
      const bestPt = minCostPerIndexAt(state.t);
      const factor = Math.round(BASELINE_COST_PT / Math.max(0.001, bestPt));
      readoutEl.innerHTML =
        state.t >= GPT4_ENTRY.t && factor >= 2
          ? `<strong>${pricedCount}</strong> priced · Best <strong>${formatCostPerPt(bestPt)}/pt</strong> (${factor}x cheaper vs GPT-4)`
          : `<strong>${pricedCount}</strong> priced · Best <strong>${formatCostPerPt(bestPt)}/pt</strong>`;
    }
  };

  const hitDot = (
    clientX: number,
    clientY: number,
  ): { rel: TimedRelease; x: number; y: number } | null => {
    const rect = curveCanvas.getBoundingClientRect();
    const cw = rect.width - PAD_L - PAD_R;
    const ch = rect.height - PAD_T - PAD_B;
    let best: { rel: TimedRelease; x: number; y: number } | null = null;
    let bestD = 16;
    for (const rel of releasesForLens(effectiveChartLens())) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const ly = yForRelease(rel, ch);
      if (ly === null) continue;
      const lx = tToX(rel.t, cw);
      const d = Math.hypot(clientX - (rect.left + lx), clientY - (rect.top + ly));
      if (d < bestD) {
        bestD = d;
        best = { rel, x: lx, y: ly };
      }
    }
    return best;
  };

  let scrubbing = false;
  const scrubAt = (clientX: number, clientY: number, isClick: boolean) => {
    const rect = curveCanvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width - PAD_L - PAD_R);
    const t = xToT(clientX - rect.left, cw);
    if (isClick) {
      const hit = hitDot(clientX, clientY);
      if (hit) {
        hooks.onSelectRelease(hit.rel);
        if (window.innerWidth > 900) setCardOpen(true);
        return;
      }
    }
    hooks.onScrub(t, nearestReleaseFor(t, state.soloLab));
  };

  const onCurveDown = (ev: PointerEvent) => {
    ev.stopPropagation();
    scrubbing = true;
    curveWrap.setPointerCapture(ev.pointerId);
    scrubAt(ev.clientX, ev.clientY, true);
  };
  const onCurveMove = (ev: PointerEvent) => {
    if (scrubbing) {
      ev.stopPropagation();
      scrubAt(ev.clientX, ev.clientY, false);
      hoverTipEl.classList.remove('is-visible');
      return;
    }
    const hit = hitDot(ev.clientX, ev.clientY);
    const nextId = hit?.rel.id ?? null;
    if (nextId !== hoveredReleaseId) {
      hoveredReleaseId = nextId;
      drawCurve();
    }
    if (hit) {
      const metric =
        effectiveChartLens() === 'intelligence'
          ? `IDX ${hit.rel.index}`
          : `${formatCostPerPt(costPerIndex(hit.rel))}/pt`;
      hoverTipEl.textContent = `${formatIsoDate(hit.rel.date)} · ${hit.rel.model} · ${metric}`;
      const maxWrapW = wrapW || curveWrap.clientWidth;
      const clampedX = Math.max(94, Math.min(maxWrapW - 94, hit.x));
      hoverTipEl.style.transform = `translate3d(${clampedX.toFixed(0)}px, ${Math.max(4, hit.y - 26).toFixed(0)}px, 0) translateX(-50%)`;
      hoverTipEl.classList.add('is-visible');
    } else {
      hoverTipEl.classList.remove('is-visible');
    }
  };
  const onCurveLeave = () => {
    if (hoveredReleaseId !== null) {
      hoveredReleaseId = null;
      drawCurve();
    }
    hoverTipEl.classList.remove('is-visible');
  };
  const onCurveUp = (ev: PointerEvent) => {
    if (!scrubbing) return;
    scrubbing = false;
    try {
      curveWrap.releasePointerCapture(ev.pointerId);
    } catch {
      /* released */
    }
  };

  curveWrap.addEventListener('pointerdown', onCurveDown);
  curveWrap.addEventListener('pointermove', onCurveMove);
  curveWrap.addEventListener('pointerleave', onCurveLeave);
  curveWrap.addEventListener('pointerup', onCurveUp);
  curveWrap.addEventListener('pointercancel', onCurveUp);

  reopenBtn.addEventListener('click', () => setCardOpen(true));
  dockHideBtn.addEventListener('click', () => setDockOpen(false));
  dockShowBtn.addEventListener('click', () => setDockOpen(true));
  prevBtn.addEventListener('click', () => hooks.onStepRelease(-1));
  nextBtn.addEventListener('click', () => hooks.onStepRelease(1));
  miniPrevBtn.addEventListener('click', () => hooks.onStepRelease(-1));
  miniNextBtn.addEventListener('click', () => hooks.onStepRelease(1));

  const togglePlay = () => {
    playing = !playing;
    syncPlayButtons();
    hooks.onTogglePlay(playing);
  };
  playBtn.addEventListener('click', togglePlay);
  miniPlayBtn.addEventListener('click', togglePlay);

  speedBtn.addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEED_STEPS.length;
    speedBtn.textContent = `${SPEED_STEPS[speedIdx]}x`;
  });

  lensBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLens = btn.dataset.lens as HelixLens;
      state = { ...state, lens: nextLens };
      syncButtons();
      hooks.onChangeLens(nextLens);
    });
  });

  basisBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextBasis = btn.dataset.costBasis as HelixCostBasis;
      state = { ...state, costBasis: nextBasis };
      syncButtons();
      hooks.onChangeCostBasis(nextBasis);
    });
  });

  paramBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextParam = btn.dataset.paramBasis as HelixParamBasis;
      state = { ...state, paramBasis: nextParam };
      syncButtons();
      hooks.onChangeParamBasis(nextParam);
    });
  });

  viewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextView = btn.dataset.view as HelixView;
      state = { ...state, view: nextView };
      syncButtons();
      hooks.onChangeView(nextView);
    });
  });

  const onResize = () => {
    measureWrap();
    syncHeader();
    drawCurve();
  };
  window.addEventListener('resize', onResize);

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr && cr.width > 0 && cr.height > 0) {
        wrapW = Math.max(200, Math.round(cr.width));
        wrapH = Math.max(48, Math.round(cr.height));
        drawCurve();
      }
    });
    ro.observe(curveWrap);
  }

  measureWrap();
  setCardOpen(cardOpen);
  root.classList.toggle('is-dock-collapsed', !dockOpen);
  syncButtons();
  renderLegend();
  renderCurveKey();
  renderCard();
  syncHeader();
  drawCurve();

  return {
    sync(next) {
      state = { ...next };
      syncButtons();
      renderLegend();
      renderCurveKey();
      renderCard();
      syncHeader();
      drawCurve();
    },
    setPlaying(on) {
      playing = on;
      syncPlayButtons();
    },
    togglePlay,
    isPlaying: () => playing,
    playbackSpeed: () => SPEED_STEPS[speedIdx],
    setCardOpen,
    isCardOpen: () => cardOpen,
    setDockOpen,
    isDockOpen: () => dockOpen,
    redraw() {
      measureWrap();
      drawCurve();
    },
    dispose() {
      curveWrap.removeEventListener('pointerdown', onCurveDown);
      curveWrap.removeEventListener('pointermove', onCurveMove);
      curveWrap.removeEventListener('pointerleave', onCurveLeave);
      curveWrap.removeEventListener('pointerup', onCurveUp);
      curveWrap.removeEventListener('pointercancel', onCurveUp);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    },
  };
}
