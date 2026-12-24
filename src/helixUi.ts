// Helix Research Mode UI: plain-English Intelligence vs. Cost/Intelligence lens toggle,
// step-by-step Prev/Next milestone navigation, dual-mode bottom chart (scaling curve
// or 100x+ log-scale cost collapse) with hover tooltips, clickable 9-lab legend,
// and permanent-link research card.
import {
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  YEAR_TICKS,
  activeReleasesAt,
  costPerIndex,
  formatBlendedPrice,
  formatCostPerPt,
  formatIsoDate,
  frontierIndexAt,
  labActiveReleaseAt,
  leaderCostPerIndexAt,
  minCostPerIndexAt,
  openIndexAt,
  tToDateLabel,
  type LabId,
  type TimedRelease,
} from './data/releases';
import type { HelixLens, HelixState } from './helix';

export interface HelixUiHandle {
  sync(state: HelixState): void;
  setPlaying(on: boolean): void;
  isPlaying(): boolean;
  setCardOpen(open: boolean): void;
  redraw(): void;
  dispose(): void;
}

const LENS_SUBTITLE: Record<HelixLens, string> = {
  intelligence: 'Closer to core = higher Intelligence Index · Tilt in 3D to see helical wakes',
  cost: 'Closer to core = lower $/Intelligence (best value) · Tilt in 3D to see helical wakes',
};

const BASELINE_COST_PT = costPerIndex(TIMED_RELEASES[0]); // GPT-4 Mar 2023 (~$2.34/pt)

export function createHelixUi(
  root: HTMLElement,
  initial: HelixState,
  hooks: {
    onScrub(t: number, nearest: TimedRelease): void;
    onSelectRelease(release: TimedRelease): void;
    onStepRelease(delta: -1 | 1): void;
    onClickLab(lab: LabId): void;
    onChangeLens(lens: HelixLens): void;
    onTogglePlay(playing: boolean): void;
  },
): HelixUiHandle {
  root.innerHTML = `
    <div class="helix-toolbar">
      <div class="helix-group" role="group" aria-label="Orbital radius lens">
        <button type="button" class="helix-pill is-active" data-lens="intelligence" aria-pressed="true">Intelligence</button>
        <button type="button" class="helix-pill" data-lens="cost" aria-pressed="false">Cost / Intelligence</button>
      </div>
      <div class="helix-subtitle" id="helix-subtitle">${LENS_SUBTITLE[initial.lens]}</div>
    </div>

    <aside class="helix-card" id="helix-card" aria-label="Selected model research card"></aside>
    <button type="button" class="helix-card-reopen" id="helix-card-reopen" aria-label="Show research card">Research card</button>

    <section class="helix-dock" aria-label="Chronological scaling timeline">
      <div class="helix-dock-head">
        <div class="helix-dock-left">
          <button type="button" class="helix-play" id="helix-play" aria-label="Play timeline" aria-pressed="false" title="Play timeline">
            <span class="helix-play-glyph" aria-hidden="true"></span>
          </button>
          <div class="helix-stepper" role="group" aria-label="Step milestones">
            <button type="button" class="helix-step-btn" id="helix-prev" aria-label="Previous milestone" title="Previous milestone (Left arrow)">&larr;</button>
            <span class="helix-step-count" id="helix-step-count"></span>
            <button type="button" class="helix-step-btn" id="helix-next" aria-label="Next milestone" title="Next milestone (Right arrow)">&rarr;</button>
          </div>
          <span class="helix-date" id="helix-date"></span>
          <span class="helix-headline" id="helix-headline"></span>
        </div>
        <div class="helix-readout" id="helix-readout"></div>
      </div>
      <div class="helix-curve-wrap" id="helix-curve-wrap">
        <canvas id="helix-curve" aria-label="AI capability and cost timeline from 2023 to 2026"></canvas>
        <div class="helix-hover-tip" id="helix-hover-tip" aria-hidden="true"></div>
      </div>
      <div class="helix-legend-row">
        <div class="helix-legend" id="helix-legend"></div>
        <div class="helix-curve-key" id="helix-curve-key" aria-hidden="true"></div>
      </div>
    </section>
  `;

  const subtitleEl = root.querySelector<HTMLElement>('#helix-subtitle')!;
  const cardEl = root.querySelector<HTMLElement>('#helix-card')!;
  const reopenBtn = root.querySelector<HTMLButtonElement>('#helix-card-reopen')!;
  const playBtn = root.querySelector<HTMLButtonElement>('#helix-play')!;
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

  const ctx = curveCanvas.getContext('2d')!;
  let state: HelixState = { ...initial };
  let playing = false;
  let lastCardKey = '';
  let lastLegendKey = '';
  let lastCurveKeyLens: HelixLens | '' = '';
  let hoveredReleaseId: string | null = null;

  const PAD_L = 40;
  const PAD_R = 12;
  const PAD_T = 10;
  const PAD_B = 18;
  const SCORE_MIN = 10;
  const SCORE_SPAN = 58;
  const LOG_COST_MIN = -2.32; // ~$0.0048/pt
  const LOG_COST_MAX = 0.56; // ~$3.63/pt
  const LOG_COST_SPAN = LOG_COST_MAX - LOG_COST_MIN;

  const nearestReleaseFor = (t: number, soloLab: LabId | null): TimedRelease => {
    const pool = soloLab ? TIMED_RELEASES.filter((r) => r.lab === soloLab) : TIMED_RELEASES;
    // Prefer latest release on or before t so scrubbing to a date shows the frontier at that moment
    let best: TimedRelease | null = null;
    for (const r of pool) {
      if (r.t <= t + 0.005) best = r;
    }
    return best ?? pool[0] ?? TIMED_RELEASES[0];
  };

  const setCardOpen = (open: boolean) => {
    cardEl.classList.toggle('is-collapsed', !open);
    reopenBtn.classList.toggle('is-visible', !open);
  };

  const renderCard = () => {
    const rel =
      TIMED_RELEASES.find((r) => r.id === state.selectedId) ??
      TIMED_RELEASES[TIMED_RELEASES.length - 1];
    if (rel.id === lastCardKey) return;
    lastCardKey = rel.id;
    const lab = LABS[rel.lab];
    const tag = rel.openWeights ? 'Open' : 'Closed';
    const cpt = formatCostPerPt(costPerIndex(rel));
    cardEl.innerHTML = `
      <div class="helix-card-head">
        <span class="helix-lab-tag" style="--lab-color:${lab.color}">
          <i></i>${lab.name}
        </span>
        <div class="helix-card-meta">
          <span class="helix-card-date">${formatIsoDate(rel.date)}</span>
          <button type="button" class="helix-card-close" aria-label="Hide research card">&times;</button>
        </div>
      </div>
      <div class="helix-card-model">${rel.model}</div>
      <p class="helix-card-summary">${rel.summary}</p>
      <div class="helix-metrics">
        <div class="helix-metric">
          <span>Index (${rel.indexBasis})</span>
          <strong>${rel.index} (${tag})</strong>
        </div>
        <div class="helix-metric">
          <span>$/Intelligence pt</span>
          <strong>${cpt} / pt</strong>
        </div>
        <div class="helix-metric">
          <span>Blended $/1M</span>
          <strong>${formatBlendedPrice(rel.blendedPricePerM)}</strong>
        </div>
        <div class="helix-metric">
          <span>API / License</span>
          <strong>${rel.pricePerM}</strong>
        </div>
        <div class="helix-metric">
          <span>Architecture</span>
          <strong>${rel.params}</strong>
        </div>
        <div class="helix-metric">
          <span>Scale / Compute</span>
          <strong>${rel.compute}</strong>
        </div>
      </div>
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
    const activeFlags = LAB_ORDER.map((id) => (labActiveReleaseAt(id, state.t) ? '1' : '0')).join('');
    const sel = TIMED_RELEASES.find((r) => r.id === state.selectedId);
    const key = `${activeFlags}|${state.soloLab ?? ''}|${sel?.lab ?? ''}`;
    if (key === lastLegendKey) return;
    lastLegendKey = key;

    legendEl.innerHTML = LAB_ORDER.map((id) => {
      const lab = LABS[id];
      const existsNow = labActiveReleaseAt(id, state.t) !== null;
      const isSolo = state.soloLab === id;
      const isSelectedLab = sel?.lab === id && state.soloLab === null;
      const dim = !existsNow || (state.soloLab !== null && !isSolo);
      const title = existsNow
        ? `Select ${lab.name} at this date`
        : `Jump to ${lab.name} first release`;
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
    if (lastCurveKeyLens === state.lens) return;
    lastCurveKeyLens = state.lens;
    if (state.lens === 'intelligence') {
      curveKeyEl.innerHTML =
        '<span class="ck-gold"><i></i>Frontier</span><span class="ck-teal"><i></i>Open weights</span>';
    } else {
      curveKeyEl.innerHTML =
        '<span class="ck-teal"><i></i>Best $/pt</span><span class="ck-gold"><i></i>Frontier $/pt</span>';
    }
  };

  const resizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = curveWrap.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(60, Math.round(rect.height));
    if (curveCanvas.width !== Math.round(w * dpr) || curveCanvas.height !== Math.round(h * dpr)) {
      curveCanvas.width = Math.round(w * dpr);
      curveCanvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  };

  const yForRelease = (rel: TimedRelease, ch: number): number => {
    if (state.lens === 'intelligence') {
      return PAD_T + ch * (1 - (rel.index - SCORE_MIN) / SCORE_SPAN);
    }
    const lv = Math.log10(Math.max(1e-4, costPerIndex(rel)));
    return PAD_T + ch * (1 - (lv - LOG_COST_MIN) / LOG_COST_SPAN);
  };

  const drawCurve = () => {
    const { w, h } = resizeCanvas();
    ctx.clearRect(0, 0, w, h);

    const cw = w - PAD_L - PAD_R;
    const ch = h - PAD_T - PAD_B;
    const xOf = (t: number) => PAD_L + t * cw;
    const yOfScore = (score: number) => PAD_T + ch * (1 - (score - SCORE_MIN) / SCORE_SPAN);
    const yOfCost = (val: number) => {
      const lv = Math.log10(Math.max(1e-4, val));
      return PAD_T + ch * (1 - (lv - LOG_COST_MIN) / LOG_COST_SPAN);
    };

    ctx.font = '9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';

    if (state.lens === 'intelligence') {
      // Horizontal Intelligence Index gridlines (20, 40, 60)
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

      // Faint future frontier preview beyond playhead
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

      // Open-weight frontier curve (teal)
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

      // Overall frontier area fill + gold curve
      ctx.beginPath();
      ctx.moveTo(xOf(0), PAD_T + ch);
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * state.t;
        ctx.lineTo(xOf(t), yOfScore(frontierIndexAt(t)));
      }
      ctx.lineTo(xOf(state.t), PAD_T + ch);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + ch);
      fill.addColorStop(0, 'rgba(242, 179, 95, 0.22)');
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
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      // Log-scale Cost / Intelligence gridlines ($1, $0.10, $0.01)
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

      // Faint future preview beyond playhead
      if (state.t < 0.995) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const t = state.t + (i / 48) * (1 - state.t);
          const x = xOf(t);
          const y = yOfCost(minCostPerIndexAt(t));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(70, 211, 190, 0.2)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // #1 Frontier leader $/pt curve (warm gold)
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * state.t;
        const x = xOf(t);
        const y = yOfCost(leaderCostPerIndexAt(t));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(242, 179, 95, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Best-value $/Intelligence pt area fill + vivid teal curve (100x+ collapse)
      ctx.beginPath();
      ctx.moveTo(xOf(0), PAD_T + ch);
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * state.t;
        ctx.lineTo(xOf(t), yOfCost(minCostPerIndexAt(t)));
      }
      ctx.lineTo(xOf(state.t), PAD_T + ch);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + ch);
      fill.addColorStop(0, 'rgba(70, 211, 190, 0.22)');
      fill.addColorStop(1, 'rgba(70, 211, 190, 0.01)');
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const t = (i / 90) * state.t;
        const x = xOf(t);
        const y = yOfCost(minCostPerIndexAt(t));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#46d3be';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Playhead
    const px = xOf(state.t);
    ctx.beginPath();
    ctx.moveTo(px, PAD_T - 4);
    ctx.lineTo(px, PAD_T + ch + 2);
    ctx.strokeStyle = 'rgba(244, 238, 224, 0.82)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Milestone dots
    for (const rel of TIMED_RELEASES) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const x = xOf(rel.t);
      const y = yForRelease(rel, ch);
      const isSel = rel.id === state.selectedId;
      const isHov = rel.id === hoveredReleaseId;
      ctx.beginPath();
      ctx.arc(x, y, isSel ? 5.2 : isHov ? 4.6 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#ffffff' : LABS[rel.lab].color;
      ctx.globalAlpha = rel.t <= state.t + 0.012 || isHov ? 1 : 0.28;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Year axis labels
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(150, 162, 188, 0.68)';
    ctx.textAlign = 'center';
    for (const yr of YEAR_TICKS) {
      ctx.fillText(yr.label, xOf(yr.t), h - 3);
    }
  };

  const syncHeader = () => {
    const pool = state.soloLab
      ? TIMED_RELEASES.filter((r) => r.lab === state.soloLab)
      : TIMED_RELEASES;
    const idx = Math.max(0, pool.findIndex((r) => r.id === state.selectedId));
    const rel = pool[idx] ?? TIMED_RELEASES[TIMED_RELEASES.length - 1];
    const activeCount = activeReleasesAt(state.t).length;
    stepCountEl.textContent = `${idx + 1}/${pool.length}`;
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= pool.length - 1;
    dateEl.textContent = tToDateLabel(state.t);
    headlineEl.textContent = `${rel.model} (${LABS[rel.lab].name})`;
    subtitleEl.textContent = LENS_SUBTITLE[state.lens];

    if (state.lens === 'intelligence') {
      readoutEl.textContent = `${activeCount} active · Frontier ${frontierIndexAt(state.t).toFixed(0)} · Open ${openIndexAt(state.t).toFixed(0)}`;
    } else {
      const bestPt = minCostPerIndexAt(state.t);
      const factor = Math.round(BASELINE_COST_PT / Math.max(0.001, bestPt));
      readoutEl.textContent =
        factor >= 2
          ? `${activeCount} active · Best ${formatCostPerPt(bestPt)}/pt (${factor}x cheaper)`
          : `${activeCount} active · Best ${formatCostPerPt(bestPt)}/pt`;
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
    for (const rel of TIMED_RELEASES) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const lx = PAD_L + rel.t * cw;
      const ly = yForRelease(rel, ch);
      const d = Math.hypot(clientX - (rect.left + lx), clientY - (rect.top + ly));
      if (d < bestD) {
        bestD = d;
        best = { rel, x: lx, y: ly };
      }
    }
    return best;
  };

  // Pointer scrubbing & dot hover tooltips on the timeline chart
  let scrubbing = false;
  const scrubAt = (clientX: number, clientY: number, isClick: boolean) => {
    const rect = curveCanvas.getBoundingClientRect();
    const t = Math.max(
      0.015,
      Math.min(1, (clientX - rect.left - PAD_L) / Math.max(1, rect.width - PAD_L - PAD_R)),
    );
    if (isClick) {
      const hit = hitDot(clientX, clientY);
      if (hit) {
        hooks.onSelectRelease(hit.rel);
        setCardOpen(true);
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
        state.lens === 'intelligence'
          ? `IDX ${hit.rel.index}`
          : `${formatCostPerPt(costPerIndex(hit.rel))}/pt`;
      hoverTipEl.textContent = `${formatIsoDate(hit.rel.date)} · ${hit.rel.model} · ${metric}`;
      const clampedX = Math.max(94, Math.min(curveWrap.clientWidth - 94, hit.x));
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
  prevBtn.addEventListener('click', () => hooks.onStepRelease(-1));
  nextBtn.addEventListener('click', () => hooks.onStepRelease(1));
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.setAttribute('aria-pressed', String(playing));
    hooks.onTogglePlay(playing);
  });

  lensBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLens = btn.dataset.lens as HelixLens;
      hooks.onChangeLens(nextLens);
    });
  });

  const onResize = () => drawCurve();
  window.addEventListener('resize', onResize);

  renderLegend();
  renderCurveKey();
  renderCard();
  syncHeader();
  drawCurve();

  return {
    sync(next) {
      state = { ...next };
      renderLegend();
      renderCurveKey();
      renderCard();
      syncHeader();
      drawCurve();
      lensBtns.forEach((b) => {
        const active = b.dataset.lens === state.lens;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    },
    setPlaying(on) {
      playing = on;
      playBtn.setAttribute('aria-pressed', String(on));
    },
    isPlaying: () => playing,
    setCardOpen,
    redraw: drawCurve,
    dispose() {
      curveWrap.removeEventListener('pointerdown', onCurveDown);
      curveWrap.removeEventListener('pointermove', onCurveMove);
      curveWrap.removeEventListener('pointerleave', onCurveLeave);
      curveWrap.removeEventListener('pointerup', onCurveUp);
      curveWrap.removeEventListener('pointercancel', onCurveUp);
      window.removeEventListener('resize', onResize);
    },
  };
}
