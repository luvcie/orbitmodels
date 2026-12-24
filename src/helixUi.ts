// Helix Research Mode UI: plain-English camera presets, 1-line visual key,
// step-by-step Prev/Next milestone navigation, legible Y-axis scaling chart
// with hover tooltips, 9-lab spotlight legend, and permanent-link research card.
import {
  LABS,
  LAB_ORDER,
  TIMED_RELEASES,
  YEAR_TICKS,
  formatIsoDate,
  frontierIndexAt,
  openIndexAt,
  tToDateLabel,
  type LabId,
  type TimedRelease,
} from './data/releases';
import type { HelixState } from './helix';

export type HelixCamPreset = 'vortex' | 'side' | 'headon';

export interface HelixUiHandle {
  sync(state: HelixState, activePreset: HelixCamPreset | null): void;
  setPlaying(on: boolean): void;
  isPlaying(): boolean;
  setCardOpen(open: boolean): void;
  redraw(): void;
  dispose(): void;
}

export function createHelixUi(
  root: HTMLElement,
  initial: HelixState,
  hooks: {
    onScrub(t: number, nearest: TimedRelease): void;
    onSelectRelease(release: TimedRelease): void;
    onStepRelease(delta: -1 | 1): void;
    onToggleSolo(lab: LabId | null): void;
    onCameraPreset(preset: HelixCamPreset): void;
    onTogglePlay(playing: boolean): void;
  },
): HelixUiHandle {
  root.innerHTML = `
    <div class="helix-toolbar">
      <div class="helix-group" role="group" aria-label="Helix camera angle">
        <button type="button" class="helix-pill is-active" data-cam="vortex">3D Helix</button>
        <button type="button" class="helix-pill" data-cam="side">Scaling Curve</button>
        <button type="button" class="helix-pill" data-cam="headon">SOTA Bullseye</button>
      </div>
      <div class="helix-key" aria-hidden="true">
        <span>Up: Intelligence Index</span>
        <span>Closer to gold core = closer to #1 SOTA</span>
      </div>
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
        <canvas id="helix-curve" aria-label="Intelligence Index scaling curve from 2023 to 2026"></canvas>
        <div class="helix-hover-tip" id="helix-hover-tip" aria-hidden="true"></div>
      </div>
      <div class="helix-legend-row">
        <div class="helix-legend" id="helix-legend"></div>
        <div class="helix-curve-key" aria-hidden="true">
          <span class="ck-gold"><i></i>Frontier</span>
          <span class="ck-teal"><i></i>Open weights</span>
        </div>
      </div>
    </section>
  `;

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
  const camBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-cam]')];

  const ctx = curveCanvas.getContext('2d')!;
  let state: HelixState = { ...initial };
  let playing = false;
  let lastCardKey = '';
  let hoveredReleaseId: string | null = null;

  const PAD_L = 34;
  const PAD_R = 12;
  const PAD_T = 10;
  const PAD_B = 18;
  const SCORE_MIN = 10;
  const SCORE_SPAN = 58;

  const nearestReleaseFor = (t: number, soloLab: LabId | null): TimedRelease => {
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
          <span>Architecture</span>
          <strong>${rel.params}</strong>
        </div>
        <div class="helix-metric">
          <span>Scale / Compute</span>
          <strong>${rel.compute}</strong>
        </div>
        <div class="helix-metric">
          <span>API / License</span>
          <strong>${rel.pricePerM}</strong>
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
    legendEl.innerHTML = LAB_ORDER.map((id) => {
      const lab = LABS[id];
      const dim = state.soloLab !== null && state.soloLab !== id;
      const active = state.soloLab === id;
      return `<button type="button" class="helix-leg-btn${dim ? ' is-dim' : ''}${active ? ' is-solo' : ''}" data-lab="${id}" title="Filter to ${lab.name}">
        <i style="background:${lab.color}"></i>${lab.name}
      </button>`;
    }).join('');
    legendEl.querySelectorAll<HTMLButtonElement>('.helix-leg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.lab as LabId;
        hooks.onToggleSolo(state.soloLab === id ? null : id);
      });
    });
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

  const drawCurve = () => {
    const { w, h } = resizeCanvas();
    ctx.clearRect(0, 0, w, h);

    const cw = w - PAD_L - PAD_R;
    const ch = h - PAD_T - PAD_B;
    const xOf = (t: number) => PAD_L + t * cw;
    const yOf = (score: number) => PAD_T + ch * (1 - (score - SCORE_MIN) / SCORE_SPAN);

    // Subtle horizontal Y-axis gridlines & labels (20, 40, 60 Intelligence Index)
    ctx.font = '9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (const tick of [20, 40, 60]) {
      const y = yOf(tick);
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
        const y = yOf(frontierIndexAt(t));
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
      const y = yOf(openIndexAt(t));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(70, 211, 190, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Closed / overall frontier area fill + gold curve
    ctx.beginPath();
    ctx.moveTo(xOf(0), PAD_T + ch);
    for (let i = 0; i <= 90; i++) {
      const t = (i / 90) * state.t;
      ctx.lineTo(xOf(t), yOf(frontierIndexAt(t)));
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
      const y = yOf(frontierIndexAt(t));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#f2b35f';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Playhead
    const px = xOf(state.t);
    ctx.beginPath();
    ctx.moveTo(px, PAD_T - 4);
    ctx.lineTo(px, PAD_T + ch + 2);
    ctx.strokeStyle = 'rgba(244, 238, 224, 0.8)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Milestone dots
    for (const rel of TIMED_RELEASES) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const x = xOf(rel.t);
      const y = yOf(rel.index);
      const isSel = rel.id === state.selectedId;
      const isHov = rel.id === hoveredReleaseId;
      ctx.beginPath();
      ctx.arc(x, y, isSel ? 5.2 : isHov ? 4.6 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#ffffff' : LABS[rel.lab].color;
      ctx.globalAlpha = rel.t <= state.t + 0.012 || isHov ? 1 : 0.3;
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
    stepCountEl.textContent = `${idx + 1}/${pool.length}`;
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= pool.length - 1;
    dateEl.textContent = tToDateLabel(state.t);
    headlineEl.textContent = `${rel.model} (${LABS[rel.lab].name})`;
    readoutEl.textContent = `Frontier ${frontierIndexAt(state.t).toFixed(0)} · Open ${openIndexAt(state.t).toFixed(0)}`;
  };

  const hitDot = (clientX: number, clientY: number): { rel: TimedRelease; x: number; y: number } | null => {
    const rect = curveCanvas.getBoundingClientRect();
    const cw = rect.width - PAD_L - PAD_R;
    const ch = rect.height - PAD_T - PAD_B;
    let best: { rel: TimedRelease; x: number; y: number } | null = null;
    let bestD = 16;
    for (const rel of TIMED_RELEASES) {
      if (state.soloLab && rel.lab !== state.soloLab) continue;
      const lx = PAD_L + rel.t * cw;
      const ly = PAD_T + ch * (1 - (rel.index - SCORE_MIN) / SCORE_SPAN);
      const d = Math.hypot(clientX - (rect.left + lx), clientY - (rect.top + ly));
      if (d < bestD) {
        bestD = d;
        best = { rel, x: lx, y: ly };
      }
    }
    return best;
  };

  // Pointer scrubbing & dot hover tooltips on the scaling curve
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
      hoverTipEl.textContent = `${formatIsoDate(hit.rel.date)} · ${hit.rel.model} · Index ${hit.rel.index}`;
      const clampedX = Math.max(84, Math.min(curveWrap.clientWidth - 84, hit.x));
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

  camBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hooks.onCameraPreset(btn.dataset.cam as HelixCamPreset);
    });
  });

  const onResize = () => drawCurve();
  window.addEventListener('resize', onResize);

  renderLegend();
  renderCard();
  syncHeader();
  drawCurve();

  return {
    sync(next, activePreset) {
      const soloChanged = next.soloLab !== state.soloLab;
      state = { ...next };
      if (soloChanged) renderLegend();
      renderCard();
      syncHeader();
      drawCurve();
      camBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.cam === activePreset));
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
