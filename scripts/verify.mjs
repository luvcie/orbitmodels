// End-to-end verification for Orbitmodels.
// Run: bun run build && bun run preview &   then   node scripts/verify.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:4173/';
const EXE = process.env.CHROMIUM_PATH || '/home/lucie/.nix-profile/bin/chromium';
const SHOTS = 'shots';
mkdirSync(SHOTS, { recursive: true });

const ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-gpu-sandbox',
  '--no-sandbox',
];
const HOME_ELEV = 1.22;
const MIN_ELEV = 0.14;
const MAX_ELEV = 1.48;
const DEG = 180 / Math.PI;

let passed = 0;
const failures = [];
let section = '';
function group(name) {
  section = name;
  console.log(`\n== ${name}`);
}
function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}${detail ? '  - ' + detail : ''}`);
  } else {
    failures.push(`[${section}] ${name} - ${detail}`);
    console.log(`  FAIL  ${name}${detail ? '  - ' + detail : ''}`);
  }
}
const near = (a, b, eps) => Math.abs(a - b) <= eps;
const fmt = (n, d = 2) => (typeof n === 'number' ? n.toFixed(d) : String(n));
const overlap = (a, b, pad = 1) =>
  a.left + pad < b.right && a.right - pad > b.left && a.top + pad < b.bottom && a.bottom - pad > b.top;

const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
const allErrors = [];
function wire(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') allErrors.push(`${label} console: ${m.text()}`);
  });
  page.on('pageerror', (e) => allErrors.push(`${label} pageerror: ${e.message}`));
}

const snapshot = (page) =>
  page.evaluate(() => {
    const o = window.__orbit;
    const rect = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
    };
    const labels = [...document.querySelectorAll('.label')].map((el) => {
      const b = el.getBoundingClientRect();
      return {
        text: el.textContent.trim(),
        cls: el.className,
        visible: getComputedStyle(el).display !== 'none' && parseFloat(el.style.opacity || '1') > 0.5,
        left: b.left,
        top: b.top,
        right: b.right,
        bottom: b.bottom,
        w: b.width,
        h: b.height,
      };
    });
    const dbg = o.scene.debugStage();
    const firstCap = document.querySelector('.phase-step');
    const capRect = firstCap?.getBoundingClientRect();
    return {
      w: innerWidth,
      h: innerHeight,
      yaw: o.motion.yaw,
      elev: o.motion.elevation,
      depth: o.motion.depth,
      panX: o.motion.panX,
      panY: o.motion.panY,
      dragging: o.motion.dragging,
      reduced: o.motion.reduced,
      paused: o.motion.paused,
      cam: o.scene.cameraPosition(),
      ring: o.scene.ringBounds(),
      stage: dbg.stage,
      time: o.scene.time(),
      phase: o.phase,
      hovered: o.hovered,
      captions: dbg.captions,
      qwenTags: o.scene.qwenTagRects(),
      pinRect: rect(document.getElementById('pin')),
      pinText: document.querySelector('#pin .pin-label')?.textContent?.trim() ?? '',
      labels,
      mastRect: rect(document.querySelector('.masthead')),
      footRect: rect(document.querySelector('.footnote')),
      tipRect: rect(document.getElementById('tip')),
      tipVisible: document.getElementById('tip').classList.contains('is-visible'),
      tipText: document.getElementById('tip').textContent,
      pausePressed: document.getElementById('pause-toggle').getAttribute('aria-pressed'),
      soundPressed: document.getElementById('sound-toggle').getAttribute('aria-pressed'),
      soundOn: o.sound.isEnabled(),
      soundState: o.sound.state(),
      firstCapW: capRect?.width ?? 0,
      fonts: document.fonts.status,
      displayFont: getComputedStyle(document.querySelector('.phase-step .phase-text')).fontFamily,
    };
  });

function checkTextOverlaps(s) {
  const boxes = [
    ...s.captions.filter((c) => c.visible).map((c) => ({ name: `cap:${c.text.slice(0, 22)}`, ...c })),
    ...s.labels.filter((l) => l.visible).map((l) => ({ name: `lbl:${l.text.slice(0, 22)}`, ...l })),
  ];
  const hits = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i], boxes[j], 2)) {
        hits.push(`${boxes[i].name} x ${boxes[j].name}`);
      }
    }
  }
  return hits;
}

// ===========================================================================
// 1. Desktop 1440x900
// ===========================================================================
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
wire(page, 'desktop');
await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__orbit && window.__orbit.scene);
await page.waitForTimeout(900);

group('Desktop 1440x900 - home view');
let s = await snapshot(page);
check('no console errors', allErrors.length === 0, allErrors.join(' | '));
check('fonts loaded', s.fonts === 'loaded');
check('voice font is Bricolage Grotesque', /Bricolage/.test(s.displayFont), s.displayFont);
check('home elevation is top-down', near(s.elev, HOME_ELEV, 0.01), fmt(s.elev));
check('all 10 meme captions visible', s.captions.filter((c) => c.visible).length === 10, `${s.captions.filter((c) => c.visible).length}/10`);
check('GPT compute limits caption present', s.captions.some((c) => c.text.includes('secretly dumbs down')));
check('GPT hastily updates caption present', s.captions.some((c) => c.text.includes('widely mocked')));
check('Grok observation satellite + @Grok is this true? visible', s.labels.some((l) => l.visible && l.text.includes('@Grok is this true?')));
check('Qwen Asteroid Belt label visible', s.labels.some((l) => l.visible && l.text === 'Qwen Asteroid Belt'));
check(
  'all 7 Qwen model sizes visible',
  ['0.5B', '7B', '27B', '32B', '72B', '235B', '397B'].every((t) => s.qwenTags.some((q) => q.visible && q.label === t)),
  s.qwenTags.map((q) => q.label).join(', '),
);
check('You are here red pin starts docked bottom-right', s.pinText === 'You are here' && s.pinRect.right > s.w - 180 && s.pinRect.bottom > s.h - 60, `pos ${fmt(s.pinRect.left, 0)},${fmt(s.pinRect.top, 0)}`);
check('outer ring fits inside viewport', s.ring.left >= 0 && s.ring.right <= s.w && s.ring.top >= 0 && s.ring.bottom <= s.h, `${fmt(s.ring.left, 0)}..${fmt(s.ring.right, 0)}`);
const homeHits = checkTextOverlaps(s);
check('zero text overlaps at home (1440x900)', homeHits.length === 0, homeHits.join('; '));
await page.screenshot({ path: `${SHOTS}/01-home.png` });

// ---- Draggable "You are here" pin (bottom-right -> 3D diagram -> orbits in 3D -> double-click resets)
group('Draggable You are here pin');
{
  const beforeYaw = s.yaw;
  const px = (s.pinRect.left + s.pinRect.right) / 2;
  const py = (s.pinRect.top + s.pinRect.bottom) / 2;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(540, 380, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const placed = await page.evaluate(() => ({
    world: window.__orbit.scene.pinWorld(),
    hash: location.hash,
    yaw: window.__orbit.motion.yaw,
    rect: document.getElementById('pin').getBoundingClientRect(),
  }));
  check('dragging pin places it in 3D space without orbiting camera', !!placed.world && near(placed.yaw, beforeYaw, 0.001), placed.world ? `${fmt(placed.world.x, 1)},${fmt(placed.world.z, 1)}` : 'null');
  check('placed pin persists in URL hash', placed.hash.startsWith('#pin='), placed.hash);
  // Double-click pin returns it to bottom-right dock
  await page.mouse.dblclick(placed.rect.left + placed.rect.width / 2, placed.rect.top + placed.rect.height / 2);
  await page.waitForTimeout(200);
  const redocked = await page.evaluate(() => ({
    world: window.__orbit.scene.pinWorld(),
    hash: location.hash,
  }));
  check('double-clicking placed pin returns it to bottom-right dock', redocked.world === null && redocked.hash === '', `world=${redocked.world} hash=${redocked.hash}`);
}

// ---- Hover tooltip & click
group('Hover & Click interaction');
const gemPos = await page.evaluate(() => window.__orbit.scene.bodyScreenPosition('gemini'));
await page.mouse.move(gemPos.x, gemPos.y);
await page.waitForFunction(() => window.__orbit.hovered === 'gemini', null, { timeout: 2500 });
s = await snapshot(page);
check('hover picks Gemini', s.hovered === 'gemini' && s.tipVisible, `hovered=${s.hovered}`);
await page.screenshot({ path: `${SHOTS}/02-hover.png` });
await page.mouse.move(20, 20);
await page.waitForTimeout(200);

// ---- Orbit drag, low tilt, zoom scaling, pan, reset
group('Orbit, Tilt, Zoom text scaling, Reset');
const homeW = (await snapshot(page)).firstCapW;

// Orbit drag
await page.mouse.move(720, 450);
await page.mouse.down();
await page.mouse.move(900, 390, { steps: 14 });
await page.mouse.up();
await page.waitForTimeout(600);
s = await snapshot(page);
check('orbit drag changes yaw & elevation', Math.abs(s.yaw) > 0.35 && Math.abs(s.elev - HOME_ELEV) > 0.1, `yaw=${fmt(s.yaw * DEG, 1)}deg elev=${fmt(s.elev * DEG, 1)}deg`);
await page.screenshot({ path: `${SHOTS}/03-orbited.png` });

// Low elevation tilt
await page.evaluate(() => {
  window.__orbit.motion.yaw = 0.28;
  window.__orbit.motion.elevation = 0.28;
});
await page.waitForTimeout(200);
s = await snapshot(page);
check('low elevation tilt clamps cleanly', s.elev >= MIN_ELEV && s.elev <= MAX_ELEV, fmt(s.elev));
await page.screenshot({ path: `${SHOTS}/05-low-elevation.png` });

// Reset via R key
await page.keyboard.press('r');
await page.waitForFunction(
  (target) => Math.abs(window.__orbit.motion.elevation - target) < 0.02 && Math.abs(window.__orbit.motion.depth) < 0.02,
  HOME_ELEV,
  { timeout: 4000 },
);
s = await snapshot(page);
check('R resets back to home pose', near(s.elev, HOME_ELEV, 0.02) && near(s.depth, 0, 0.02), `elev=${fmt(s.elev)} depth=${fmt(s.depth)}`);

// Zoom in & check text scales UP
await page.mouse.move(720, 450);
for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -140);
await page.waitForTimeout(500);
const zoomedIn = await snapshot(page);
check('zoom in scales text bigger', zoomedIn.firstCapW > homeW * 1.25, `home=${fmt(homeW, 1)} -> in=${fmt(zoomedIn.firstCapW, 1)}`);
await page.screenshot({ path: `${SHOTS}/06b-zoomed-in.png` });

// Zoom out & check text scales DOWN
for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 160);
await page.waitForTimeout(550);
const zoomedOut = await snapshot(page);
check('zoom out scales text smaller', zoomedOut.firstCapW < homeW * 0.68, `home=${fmt(homeW, 1)} -> out=${fmt(zoomedOut.firstCapW, 1)}`);
await page.screenshot({ path: `${SHOTS}/06-zoomed.png` });

// Double click resets (click empty sky at top-left to avoid hitting a station button)
await page.mouse.dblclick(140, 140);
await page.waitForFunction(() => Math.abs(window.__orbit.motion.depth) < 0.03, null, { timeout: 4000 });
s = await snapshot(page);
check('double-click resets zoom & pose', near(s.depth, 0, 0.03), `depth=${fmt(s.depth)}`);

// Pause & Sound switches
await page.click('#pause-toggle');
await page.waitForTimeout(150);
const t1 = (await snapshot(page)).time;
await page.waitForTimeout(300);
const t2 = (await snapshot(page)).time;
check('pause stops orbital clock', near(t1, t2, 0.001), `t1=${fmt(t1)} t2=${fmt(t2)}`);
await page.click('#pause-toggle');
await page.click('#sound-toggle');
await page.waitForTimeout(150);
s = await snapshot(page);
check('sound toggle flips state and starts Web Audio', s.soundOn === false && s.soundState === 'running', `on=${s.soundOn} state=${s.soundState}`);
await page.click('#sound-toggle');
await page.waitForTimeout(150);
s = await snapshot(page);
check('sound toggles back on cleanly with zero console errors', s.soundOn === true && s.soundState === 'running' && allErrors.length === 0, `on=${s.soundOn} state=${s.soundState}`);

group('Web Audio DSP OfflineAudioContext Render');
const dsp = await page.evaluate(() => window.__orbit.renderOfflineDsp(16));
check(
  'offline 16s render has zero clipping (maxAbsSample < 0.85)',
  dsp.maxAbsSample < 0.85,
  `maxAbs=${fmt(dsp.maxAbsSample, 4)}`,
);
check(
  'offline 16s render has zero click/pop discontinuities (maxDelta < 0.06)',
  dsp.maxSampleToSampleDelta < 0.06,
  `maxDelta=${fmt(dsp.maxSampleToSampleDelta, 5)}`,
);
check(
  'offline 16s render produces warm audible signal (rms > 0.008)',
  dsp.rms > 0.008,
  `rms=${fmt(dsp.rms, 4)}`,
);
check(
  'offline 16s render leaks zero temporary audio nodes after voices end',
  dsp.leakedNodes === 0,
  `leaked=${dsp.leakedNodes}`,
);
await desktop.close();

// ===========================================================================
// 1c. Helix Research Mode (Present Orrery, 3D Wakes, 2017/2012, Cost Lens, Collapse, Speed, Full Helix)
// ===========================================================================
group('Helix Research Mode');
const helixCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const hPage = await helixCtx.newPage();
wire(hPage, 'helix');
await hPage.goto(URL, { waitUntil: 'load' });
await hPage.waitForFunction(() => window.__orbit && window.__orbit.scene);
await hPage.waitForTimeout(450);

// 1) Switch to Helix mode via top-right Cycle | Helix control (Dec 2026 present view)
await hPage.click('#mode-helix');
await hPage.waitForFunction(
  () =>
    window.__orbit.mode === 'helix' &&
    Math.abs(window.__orbit.motion.elevation - 1.05) < 0.04 &&
    parseFloat(getComputedStyle(document.getElementById('helix-ui')).opacity) > 0.98,
  null,
  { timeout: 6000 },
);
await hPage.evaluate(
  () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
);
await hPage.waitForTimeout(200);
const h1 = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const byModel = Object.fromEntries(active.map((m) => [m.release.model, m.release.index]));
  const byModelR = Object.fromEntries(active.map((m) => [m.release.model, m.radius]));
  const byModelOmega = Object.fromEntries(active.map((m) => [m.release.model, m.omega]));
  const yValues = active.map((m) => m.pos.y);
  const ySpan = yValues.length ? Math.max(...yValues) - Math.min(...yValues) : 0;
  const cardText = document.getElementById('helix-card')?.textContent ?? '';
  return {
    mode: window.__orbit.mode,
    view: window.__orbit.scene.helixState().view,
    elev: window.__orbit.motion.elevation,
    yaw: window.__orbit.motion.yaw,
    activeCount: active.length,
    byModel,
    byModelR,
    byModelOmega,
    ySpan,
    model: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
    subtitle: document.getElementById('helix-subtitle')?.textContent?.trim() ?? '',
    hasCostPt: cardText.includes('$/Intelligence pt') && /\$\d+\.\d+\s*\/\s*pt/.test(cardText),
    hasBlended: cardText.includes('Blended $/1M'),
    sources: [...document.querySelectorAll('.helix-source')].map((a) => a.getAttribute('href') || ''),
    legendCount: document.querySelectorAll('.helix-leg-btn').length,
    visibleModelLabels: [...document.querySelectorAll('.label-helix-model')].filter(
      (el) => parseFloat(el.style.opacity || '0') > 0.5,
    ).length,
    coreLabel: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
    lensCount: document.querySelectorAll('[data-lens]').length,
    viewCount: document.querySelectorAll('[data-view]').length,
    speedText: document.getElementById('helix-speed')?.textContent?.trim() ?? '',
    helixVisible: getComputedStyle(document.getElementById('helix-ui')).visibility === 'visible',
  };
});
check(
  'Helix toggle frames present-day Dec 2026 cleanly in Present view',
  h1.mode === 'helix' && h1.view === 'present' && h1.helixVisible && near(h1.elev, 1.05, 0.05),
  `view=${h1.view} elev=${fmt(h1.elev)} yaw=${fmt(h1.yaw)}`,
);
check(
  'Dec 2026 shows all 12 active orbiting models and 3D labels on exact primary-source AA v5.1 / normalized scores',
  h1.activeCount === 12 &&
    h1.visibleModelLabels === 12 &&
    h1.byModel['Claude Opus 5.6'] === 65 &&
    h1.byModel['GPT-6.3 Astra'] === 61 &&
    h1.byModel['Gemini 4 Neon'] === 59 &&
    h1.byModel['Muse Wonder Full'] === 46 &&
    h1.byModel['Kimi K3.2 Flash'] === 44 &&
    h1.byModel['MiniMax-M4'] === 43 &&
    h1.byModel['DeepSeek-V4.1 Flash'] === 40 &&
    h1.byModel['Qwen4-Max'] === 39 &&
    h1.byModel['GLM-5.4'] === 37 &&
    h1.byModel['Mistral 5 Flash'] === 37 &&
    h1.byModel['Nemotron 3 Ultra'] === 35 &&
    h1.byModel['Grok 4.7'] === 34,
  JSON.stringify(h1.byModel),
);
check(
  'Grok 4.7 (34) orbits outside DeepSeek-V4.1 Flash (40) in Intelligence lens',
  h1.byModelR['Grok 4.7'] > h1.byModelR['DeepSeek-V4.1 Flash'],
  `grokR=${fmt(h1.byModelR['Grok 4.7'], 1)} vs deepseekR=${fmt(h1.byModelR['DeepSeek-V4.1 Flash'], 1)}`,
);
check(
  'Kepler 3rd law: inner Claude Opus 5.6 angular velocity > 2.5x outer Grok 4.7',
  h1.byModelOmega['Claude Opus 5.6'] > 2.5 * h1.byModelOmega['Grok 4.7'],
  `claudeOmega=${fmt(h1.byModelOmega['Claude Opus 5.6'], 3)} vs grokOmega=${fmt(h1.byModelOmega['Grok 4.7'], 3)}`,
);
check(
  'Keplerian orbital inclinations span multiple 3D y heights',
  h1.ySpan > 4,
  `ySpan=${fmt(h1.ySpan, 2)}`,
);
check(
  'Redundant Tilt in 3D subtitle text is removed',
  h1.subtitle.startsWith('Closer to core = higher Intelligence Index') && !/Tilt in 3D/i.test(h1.subtitle),
  h1.subtitle,
);
check(
  'Frontier Core label shows live peak index (IDX 65.0)',
  h1.coreLabel.includes('FRONTIER') && h1.coreLabel.includes('65.0'),
  h1.coreLabel,
);
check(
  'Research Card displays Claude Opus 5.6, Blended $/1M, $/Intelligence pt, and permanent URLs',
  h1.model.includes('Opus 5.6') &&
    h1.hasBlended &&
    h1.hasCostPt &&
    h1.sources.length >= 2 &&
    h1.sources.every((u) => /claude-opus-5-6/.test(u)),
  h1.sources.join(', '),
);
check(
  'Toolbar has Present|Full Helix + Intelligence|Cost|Open Weights toggles, 12-lab legend, and 1x speed button',
  h1.viewCount === 2 && h1.lensCount === 3 && h1.legendCount === 12 && h1.speedText === '1x',
  `views=${h1.viewCount} lens=${h1.lensCount} labs=${h1.legendCount} speed=${h1.speedText}`,
);
await hPage.screenshot({ path: `${SHOTS}/10-helix-present.png` });

// 2) Tilt camera sideways (elev = 0.28) to reveal DjSadhu helical wakes
await hPage.evaluate(() => {
  window.__orbit.orbit.flyTo({ yaw: 0.24, elev: 0.28, depth: -0.02, panX: 30, panY: -8 }, 1, true);
});
await hPage.waitForTimeout(300);
const tilted = await hPage.evaluate(() => ({
  elev: window.__orbit.motion.elevation,
  activeCount: window.__orbit.scene.helixActiveModels().length,
}));
check(
  'Tilting sideways to elev=0.28 reveals 3D helical wakes cleanly',
  near(tilted.elev, 0.28, 0.03) && tilted.activeCount === 12,
  `elev=${fmt(tilted.elev)}`,
);
await hPage.screenshot({ path: `${SHOTS}/11-helix-tilted.png` });

// 3) Return to home angle and scrub back to 2017 Transformer paper (Attention Is All You Need)
await hPage.evaluate(() => {
  window.__orbit.orbit.reset(true);
  // 2017-06-12 Transformer: piecewise t ~ 0.1275
  window.__orbit.scene.setHelixState({ t: 0.1275, selectedId: 'transformer', soloLab: null });
  window.__orbit.syncHelix();
});
await hPage.evaluate(
  () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
);
await hPage.waitForTimeout(200);
const h2017 = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const cardText = document.getElementById('helix-card')?.textContent ?? '';
  return {
    date: document.getElementById('helix-date')?.textContent?.trim() ?? '',
    activeCount: active.length,
    onlyModel: active[0]?.release.model ?? '',
    cardModel: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
    hasAttention: cardText.includes('Attention Is All You Need'),
    coreLabel: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
  };
});
check(
  'Scrubbing to Jun 2017 shows Transformer paper (Google, Attention Is All You Need, IDX 4.0)',
  h2017.activeCount === 1 &&
    h2017.onlyModel === 'Transformer' &&
    h2017.cardModel === 'Transformer' &&
    h2017.hasAttention &&
    /2017/.test(h2017.date) &&
    h2017.coreLabel.includes('4.0'),
  `count=${h2017.activeCount} model=${h2017.onlyModel} date=${h2017.date} core=${h2017.coreLabel}`,
);
await hPage.screenshot({ path: `${SHOTS}/12-helix-2017.png` });

// 3b) Scrub all the way back to 2012 AlexNet (foundations academic genesis)
await hPage.evaluate(() => {
  window.__orbit.scene.setHelixState({ t: 0.0021, selectedId: 'alexnet', soloLab: null });
  window.__orbit.syncHelix();
});
await hPage.evaluate(
  () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
);
await hPage.waitForTimeout(180);
const h2012 = await hPage.evaluate(() => ({
  date: document.getElementById('helix-date')?.textContent?.trim() ?? '',
  activeCount: window.__orbit.scene.helixActiveModels().length,
  cardModel: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
  cardLab: document.querySelector('.helix-lab-tag')?.textContent?.trim() ?? '',
  coreLabel: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
  stepCount: document.getElementById('helix-step-count')?.textContent?.trim() ?? '',
}));
check(
  'Scrubbing to Sep 2012 shows AlexNet (Foundations, 1/42, IDX 1.0, zero commercial labs yet)',
  h2012.activeCount === 0 &&
    h2012.cardModel === 'AlexNet' &&
    /Foundations/i.test(h2012.cardLab) &&
    /2012/.test(h2012.date) &&
    h2012.coreLabel.includes('1.0') &&
    h2012.stepCount === '1/42',
  `step=${h2012.stepCount} model=${h2012.cardModel} lab=${h2012.cardLab} date=${h2012.date} core=${h2012.coreLabel}`,
);

// 4) Return to Dec 2026 and switch to Cost / Intelligence lens
await hPage.evaluate(() => {
  window.__orbit.scene.setHelixState({ t: 1, selectedId: 'claude-opus-5-6', soloLab: null });
  window.__orbit.syncHelix();
});
await hPage.click('[data-lens="cost"]');
await hPage.waitForTimeout(750);
const costLens = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const byModel = Object.fromEntries(active.map((m) => [m.release.model, m]));
  return {
    lens: window.__orbit.scene.helixState().lens,
    subtitle: document.getElementById('helix-subtitle')?.textContent?.trim() ?? '',
    readout: document.getElementById('helix-readout')?.textContent?.trim() ?? '',
    nanoR: byModel['Mistral 5 Nano']?.radius ?? 999,
    nanoMetric: byModel['Mistral 5 Nano']?.metricText ?? '',
    flashR: byModel['Mistral 5 Flash']?.radius ?? 999,
    flashMetric: byModel['Mistral 5 Flash']?.metricText ?? '',
    gptR: byModel['GPT-6.3 Astra']?.radius ?? 0,
    gptMetric: byModel['GPT-6.3 Astra']?.metricText ?? '',
    metaR: byModel['Muse Glimmer 1.5']?.radius ?? 999,
    metaMetric: byModel['Muse Glimmer 1.5']?.metricText ?? '',
    nvidiaMetric: byModel['Nemotron 3 Ultra']?.metricText ?? '',
    lightningMetric: byModel['Nemotron 3.5 Lightning']?.metricText ?? '',
    visibleLabels: [...document.querySelectorAll('.label-helix-model')].filter(
      (el) => parseFloat(el.style.opacity || '0') > 0.5,
    ).length,
  };
});
check(
  'Cost / Intelligence lens shows all 14 priced models including Mistral 5 Nano & Flash, Meta Muse Glimmer 1.5, and NVIDIA Nemotron 3 Ultra & 3.5 Lightning',
  costLens.lens === 'cost' &&
    costLens.nanoMetric.includes('$0.004') &&
    costLens.flashMetric.includes('$0.008') &&
    costLens.nanoR < costLens.flashR &&
    costLens.flashR < costLens.gptR - 40 &&
    costLens.metaMetric.includes('$0.017') &&
    costLens.metaR < costLens.gptR - 30 &&
    costLens.nvidiaMetric.includes('$0.030') &&
    costLens.lightningMetric.includes('$0.004') &&
    costLens.subtitle.startsWith('Closer to core = lower $/Intelligence (blended $/1M)') &&
    costLens.readout.includes('14 priced') &&
    costLens.readout.includes('vs GPT-4') &&
    costLens.visibleLabels === 14,
  `nanoR=${fmt(costLens.nanoR, 1)} (${costLens.nanoMetric}) flashR=${fmt(costLens.flashR, 1)} (${costLens.flashMetric}) meta=${costLens.metaMetric} lightning=${costLens.lightningMetric} vs gptR=${fmt(costLens.gptR, 1)} (${costLens.gptMetric}) readout="${costLens.readout}" labels=${costLens.visibleLabels}`,
);
await hPage.screenshot({ path: `${SHOTS}/13-helix-cost.png` });

// 4b) Switch Cost basis from $/1M to $/task (AA benchmark run cost including thinking tokens)
await hPage.click('[data-cost-basis="task"]');
await hPage.waitForTimeout(750);
const taskBasis = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const byModel = Object.fromEntries(active.map((m) => [m.release.model, m]));
  const cardText = document.getElementById('helix-card')?.textContent ?? '';
  return {
    basis: window.__orbit.scene.helixState().costBasis,
    readout: document.getElementById('helix-readout')?.textContent?.trim() ?? '',
    core: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
    nanoR: byModel['Mistral 5 Nano']?.radius ?? 999,
    nanoMetric: byModel['Mistral 5 Nano']?.metricText ?? '',
    gptR: byModel['GPT-6.3 Astra']?.radius ?? 999,
    gptMetric: byModel['GPT-6.3 Astra']?.metricText ?? '',
    opusR: byModel['Claude Opus 5.6']?.radius ?? 0,
    opusMetric: byModel['Claude Opus 5.6']?.metricText ?? '',
    grokR: byModel['Grok 4.7']?.radius ?? 0,
    grokMetric: byModel['Grok 4.7']?.metricText ?? '',
    hasTaskRow: cardText.includes('AA Index Task') && cardText.includes('$11.55'),
    visibleLabels: [...document.querySelectorAll('.label-helix-model')].filter(
      (el) => parseFloat(el.style.opacity || '0') > 0.5,
    ).length,
  };
});
check(
  'Cost / Intelligence $/task basis flips GPT-6.3 Astra inside Claude Opus 5.6 and pushes verbose Grok 4.7 outermost',
  taskBasis.basis === 'task' &&
    taskBasis.nanoMetric.includes('$0.48') &&
    taskBasis.gptMetric.includes('$8.71') &&
    taskBasis.opusMetric.includes('$11.55') &&
    taskBasis.grokMetric.includes('$16.07') &&
    taskBasis.nanoR < taskBasis.gptR &&
    taskBasis.gptR < taskBasis.opusR &&
    taskBasis.opusR < taskBasis.grokR &&
    taskBasis.core.includes('$0.48 / task') &&
    taskBasis.readout.includes('12 benchmarked') &&
    taskBasis.hasTaskRow &&
    taskBasis.visibleLabels === 12,
  `nanoR=${fmt(taskBasis.nanoR, 1)} (${taskBasis.nanoMetric}) gptR=${fmt(taskBasis.gptR, 1)} (${taskBasis.gptMetric}) opusR=${fmt(taskBasis.opusR, 1)} (${taskBasis.opusMetric}) grokR=${fmt(taskBasis.grokR, 1)} (${taskBasis.grokMetric}) core="${taskBasis.core}"`,
);
await hPage.screenshot({ path: `${SHOTS}/13b-helix-cost-task.png` });
await hPage.click('[data-cost-basis="token"]');
await hPage.waitForTimeout(250);

// 4c) Switch to Open Weights lens (Total vs Active params / Intelligence pt)
await hPage.click('[data-lens="open"]');
await hPage.waitForTimeout(750);
const openTotal = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const byModel = Object.fromEntries(active.map((m) => [m.release.model, m]));
  return {
    lens: window.__orbit.scene.helixState().lens,
    paramBasis: window.__orbit.scene.helixState().paramBasis,
    core: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
    readout: document.getElementById('helix-readout')?.textContent?.trim() ?? '',
    doryR: byModel['Dory 2.0 (4B)']?.radius ?? 999,
    qwen27R: byModel['Qwen3.6-27B']?.radius ?? 999,
    glimmerR: byModel['Muse Glimmer 1.5']?.radius ?? 999,
    kimiR: byModel['Kimi K3.1 Pro']?.radius ?? 0,
    hasClosed: Boolean(byModel['Claude Opus 5.6'] || byModel['GPT-6.3 Astra']),
    count: active.length,
  };
});
check(
  'Open Weights lens (Total) hides closed cloud models and brings compact Dory 2.0 (4B) & Qwen3.6-27B closest to core',
  openTotal.lens === 'open' &&
    openTotal.paramBasis === 'total' &&
    !openTotal.hasClosed &&
    openTotal.doryR < openTotal.qwen27R &&
    openTotal.qwen27R < openTotal.kimiR - 40 &&
    openTotal.core.includes('COMPACT KING') &&
    openTotal.readout.includes('open models') &&
    openTotal.count >= 10,
  `count=${openTotal.count} doryR=${fmt(openTotal.doryR, 1)} qwen27R=${fmt(openTotal.qwen27R, 1)} glimmerR=${fmt(openTotal.glimmerR, 1)} kimiR=${fmt(openTotal.kimiR, 1)} core="${openTotal.core}"`,
);
await hPage.screenshot({ path: `${SHOTS}/13c-helix-open-total.png` });

await hPage.click('[data-param-basis="active"]');
await hPage.waitForTimeout(750);
const openActive = await hPage.evaluate(() => {
  const active = window.__orbit.scene.helixActiveModels();
  const byModel = Object.fromEntries(active.map((m) => [m.release.model, m]));
  return {
    paramBasis: window.__orbit.scene.helixState().paramBasis,
    core: document.querySelector('.label-helix-core')?.textContent?.trim() ?? '',
    lightningR: byModel['Nemotron 3.5 Lightning']?.radius ?? 999,
    nanoR: byModel['Mistral 5 Nano']?.radius ?? 999,
    deepseekR: byModel['DeepSeek-V4.1 Flash']?.radius ?? 999,
    glimmerR: byModel['Muse Glimmer 1.5']?.radius ?? 0,
  };
});
check(
  'Open Weights lens (Active) pulls sparse MoEs (Nemotron 3.5 Lightning 3B, Mistral 5 Nano 6.7B, DeepSeek-V4.1 12B) inside dense 30B models',
  openActive.paramBasis === 'active' &&
    openActive.core.includes('SPARSE KING') &&
    openActive.lightningR < openActive.glimmerR - 30 &&
    openActive.nanoR < openActive.glimmerR - 20 &&
    openActive.deepseekR < openActive.glimmerR - 15,
  `lightningR=${fmt(openActive.lightningR, 1)} nanoR=${fmt(openActive.nanoR, 1)} deepseekR=${fmt(openActive.deepseekR, 1)} glimmerR=${fmt(openActive.glimmerR, 1)} core="${openActive.core}"`,
);
await hPage.screenshot({ path: `${SHOTS}/13d-helix-open-active.png` });
await hPage.click('[data-param-basis="total"]');
await hPage.waitForTimeout(200);

// 5) Cycle playback speed (1x -> 2x -> 4x -> 0.5x -> 1x) & collapse/expand bottom chart
await hPage.click('[data-lens="intelligence"]');
await hPage.waitForTimeout(200);
await hPage.click('#helix-speed');
const speed2x = await hPage.textContent('#helix-speed');
await hPage.click('#helix-speed');
const speed4x = await hPage.textContent('#helix-speed');
await hPage.click('#helix-speed');
const speedHalf = await hPage.textContent('#helix-speed');
await hPage.click('#helix-speed');
const speedBack = await hPage.textContent('#helix-speed');
check(
  'Playback speed cycles cleanly through 1x -> 2x -> 4x -> 0.5x -> 1x',
  speed2x?.trim() === '2x' &&
    speed4x?.trim() === '4x' &&
    speedHalf?.trim() === '0.5x' &&
    speedBack?.trim() === '1x',
  `${speed2x}, ${speed4x}, ${speedHalf}, ${speedBack}`,
);

await hPage.click('#helix-dock-hide');
await hPage.waitForTimeout(300);
const collapsedState = await hPage.evaluate(() => ({
  dockCollapsed: document.getElementById('helix-dock')?.classList.contains('is-collapsed') ?? false,
  miniVisible: document.getElementById('helix-dock-mini')?.classList.contains('is-visible') ?? false,
  miniDate: document.getElementById('helix-mini-date')?.textContent?.trim() ?? '',
}));
check(
  'Hide chart collapses bottom dock and reveals unobtrusive Show timeline pill',
  collapsedState.dockCollapsed && collapsedState.miniVisible && collapsedState.miniDate === 'DEC 2026',
  JSON.stringify(collapsedState),
);
await hPage.screenshot({ path: `${SHOTS}/14-helix-collapsed.png` });

await hPage.click('#helix-dock-show');
await hPage.waitForTimeout(250);
const expandedState = await hPage.evaluate(() => ({
  dockCollapsed: document.getElementById('helix-dock')?.classList.contains('is-collapsed') ?? true,
  miniVisible: document.getElementById('helix-dock-mini')?.classList.contains('is-visible') ?? true,
}));
check(
  'Show timeline expands bottom chart cleanly',
  !expandedState.dockCollapsed && !expandedState.miniVisible,
  JSON.stringify(expandedState),
);

// 6) Toggle Full Helix (smooth corkscrew spaghetti) and verify camera morph + return to Present
await hPage.click('[data-view="full"]');
await hPage.waitForFunction(
  () =>
    window.__orbit.scene.helixState().view === 'full' &&
    Math.abs(window.__orbit.motion.elevation - 0.24) < 0.04,
  null,
  { timeout: 4000 },
);
await hPage.waitForTimeout(450);
const fullState = await hPage.evaluate(() => ({
  view: window.__orbit.scene.helixState().view,
  elev: window.__orbit.motion.elevation,
  yaw: window.__orbit.motion.yaw,
  subtitle: document.getElementById('helix-subtitle')?.textContent?.trim() ?? '',
  lensHidden: document.getElementById('helix-lens-group')?.classList.contains('is-hidden') ?? false,
  visibleYearLabels: [...document.querySelectorAll('.label-helix-year')].filter(
    (el) => parseFloat(el.style.opacity || '0') > 0.2,
  ).length,
}));
check(
  'Full Helix toggle smoothly morphs to oblique corkscrew view and hides radius lens',
  fullState.view === 'full' &&
    near(fullState.elev, 0.24, 0.04) &&
    near(fullState.yaw, -0.56, 0.05) &&
    fullState.lensHidden &&
    fullState.subtitle.includes('2012-2026') &&
    fullState.visibleYearLabels >= 5,
  `elev=${fmt(fullState.elev)} yaw=${fmt(fullState.yaw)} years=${fullState.visibleYearLabels}`,
);
await hPage.screenshot({ path: `${SHOTS}/15-helix-full.png` });

// Return to Present view
await hPage.click('[data-view="present"]');
await hPage.waitForFunction(
  () =>
    window.__orbit.scene.helixState().view === 'present' &&
    Math.abs(window.__orbit.motion.elevation - 1.05) < 0.05,
  null,
  { timeout: 4000 },
);
await hPage.waitForTimeout(250);
const backPresent = await hPage.evaluate(() => ({
  view: window.__orbit.scene.helixState().view,
  elev: window.__orbit.motion.elevation,
  lensHidden: document.getElementById('helix-lens-group')?.classList.contains('is-hidden') ?? true,
}));
check(
  'Returning to Present restores top-down orrery pose and radius lens controls',
  backPresent.view === 'present' && near(backPresent.elev, 1.05, 0.05) && !backPresent.lensHidden,
  `elev=${fmt(backPresent.elev)}`,
);

// 7) Step with Prev / Next buttons (40 total milestones)
await hPage.click('#helix-prev');
await hPage.waitForTimeout(220);
const stepped = await hPage.evaluate(() => ({
  model: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
  count: document.getElementById('helix-step-count')?.textContent?.trim() ?? '',
}));
check(
  'Prev button steps chronologically to Kimi K3.2 Flash (41/42)',
  stepped.model.includes('Kimi K3.2 Flash') && stepped.count === '41/42',
  `${stepped.count}: ${stepped.model}`,
);
await hPage.click('#helix-next');
await hPage.waitForTimeout(200);
const steppedNext = await hPage.evaluate(() => ({
  model: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
  count: document.getElementById('helix-step-count')?.textContent?.trim() ?? '',
}));
check(
  'Next button steps forward to Claude Opus 5.6 (42/42)',
  steppedNext.model.includes('Opus 5.6') && steppedNext.count === '42/42',
  `${steppedNext.count}: ${steppedNext.model}`,
);

// 7b) Clicking empty space deselects the active model & closes Research Card; clicking a model re-selects
await hPage.mouse.click(90, 220);
await hPage.waitForTimeout(250);
const deselectedDesktop = await hPage.evaluate(() => ({
  selectedId: window.__orbit.scene.helixState().selectedId,
  soloLab: window.__orbit.scene.helixState().soloLab,
  cardCollapsed: document.getElementById('helix-card')?.classList.contains('is-collapsed') ?? false,
  selectedBadges: document.querySelectorAll('.label-helix-model.is-selected').length,
}));
check(
  'Clicking away on empty canvas deselects active model and collapses Research Card',
  deselectedDesktop.selectedId === null &&
    deselectedDesktop.soloLab === null &&
    deselectedDesktop.cardCollapsed &&
    deselectedDesktop.selectedBadges === 0,
  JSON.stringify(deselectedDesktop),
);

await hPage.click('.label-helix-model[data-lab="openai"]', { force: true });
await hPage.waitForTimeout(220);
const reselectedDesktop = await hPage.evaluate(() => ({
  selectedId: window.__orbit.scene.helixState().selectedId,
  cardCollapsed: document.getElementById('helix-card')?.classList.contains('is-collapsed') ?? true,
  selectedBadges: document.querySelectorAll('.label-helix-model.is-selected').length,
}));
check(
  'Clicking a model label after deselecting re-selects it and reopens Research Card',
  reselectedDesktop.selectedId === 'gpt-6-3-astra' &&
    !reselectedDesktop.cardCollapsed &&
    reselectedDesktop.selectedBadges === 1,
  JSON.stringify(reselectedDesktop),
);

// 7c) Methodology & shortcuts popover (?) opens cleanly and closes on Escape
await hPage.click('#info-toggle');
await hPage.waitForTimeout(180);
const infoOpen = await hPage.evaluate(() => ({
  hidden: document.getElementById('info-popover')?.hidden ?? true,
  expanded: document.getElementById('info-toggle')?.getAttribute('aria-expanded'),
  textLen: (document.getElementById('info-popover')?.textContent?.trim() ?? '').length,
}));
await hPage.keyboard.press('Escape');
await hPage.waitForTimeout(180);
const infoClosed = await hPage.evaluate(() => ({
  hidden: document.getElementById('info-popover')?.hidden ?? false,
  expanded: document.getElementById('info-toggle')?.getAttribute('aria-expanded'),
}));
check(
  'Methodology & shortcuts popover (?) opens with content and closes cleanly on Escape',
  !infoOpen.hidden &&
    infoOpen.expanded === 'true' &&
    infoOpen.textLen > 120 &&
    infoClosed.hidden &&
    infoClosed.expanded === 'false',
  JSON.stringify({ infoOpen, infoClosed }),
);

// 8) Switch back to Cycle mode cleanly
await hPage.click('#mode-cycle');
await hPage.waitForFunction(
  () => window.__orbit.mode === 'cycle' && Math.abs(window.__orbit.motion.elevation - 1.22) < 0.04,
  null,
  { timeout: 4000 },
);
await hPage.waitForTimeout(300);
const backToCycle = await snapshot(hPage);
check(
  'Returning to Cycle mode restores top-down view and all 10 captions',
  backToCycle.captions.filter((c) => c.visible).length === 10 && near(backToCycle.elev, HOME_ELEV, 0.04),
  `elev=${fmt(backToCycle.elev)}`,
);
await helixCtx.close();

// ===========================================================================
// 1b. Shared #pin=x,z URL in a fresh browser context
// ===========================================================================
group('Shared pin URL');
const sharedCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const sharedPage = await sharedCtx.newPage();
wire(sharedPage, 'shared-pin');
await sharedPage.goto(`${URL}#pin=-18.5,-15.0`, { waitUntil: 'load' });
await sharedPage.waitForFunction(() => window.__orbit && window.__orbit.scene);
await sharedPage.waitForTimeout(300);
const shared = await sharedPage.evaluate(() => ({
  world: window.__orbit.scene.pinWorld(),
  docked: document.getElementById('pin').classList.contains('is-docked'),
  placed: document.getElementById('pin').classList.contains('is-placed'),
}));
check(
  'opening shared #pin=-18.5,-15.0 link restores marker at exact 3D coordinates',
  !!shared.world && near(shared.world.x, -18.5, 0.05) && near(shared.world.z, -15.0, 0.05) && shared.placed && !shared.docked,
  shared.world ? `${shared.world.x},${shared.world.z}` : 'null',
);
await sharedCtx.close();

// ===========================================================================
// 1c. Shared Helix deep-link URL (#helix&lens=cost&m=deepseek-v4-1-flash)
// ===========================================================================
group('Helix deep-link URL');
const deepCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const deepPage = await deepCtx.newPage();
wire(deepPage, 'deep-helix');
await deepPage.goto(`${URL}#helix&lens=cost&m=deepseek-v4-1-flash`, { waitUntil: 'load' });
await deepPage.waitForFunction(() => window.__orbit && window.__orbit.mode === 'helix');
await deepPage.waitForTimeout(450);
const deepState = await deepPage.evaluate(() => ({
  mode: window.__orbit.mode,
  lens: window.__orbit.scene.helixState().lens,
  selectedId: window.__orbit.scene.helixState().selectedId,
  cardModel: document.querySelector('.helix-card-model')?.textContent?.trim() ?? '',
}));
check(
  'opening shared #helix&lens=cost&m=deepseek-v4-1-flash restores exact Helix lens and model',
  deepState.mode === 'helix' &&
    deepState.lens === 'cost' &&
    deepState.selectedId === 'deepseek-v4-1-flash' &&
    deepState.cardModel.includes('DeepSeek-V4.1'),
  JSON.stringify(deepState),
);
await deepCtx.close();

// ===========================================================================
// 2. Desktop 1280x720
// ===========================================================================
group('Desktop 1280x720');
const hd = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const hdPage = await hd.newPage();
wire(hdPage, '1280x720');
await hdPage.goto(URL, { waitUntil: 'load' });
await hdPage.waitForFunction(() => window.__orbit && window.__orbit.scene);
await hdPage.waitForTimeout(700);
const hdSnap = await snapshot(hdPage);
const hdHits = checkTextOverlaps(hdSnap);
check('zero text overlaps at 1280x720', hdHits.length === 0, hdHits.join('; '));
await hdPage.screenshot({ path: `${SHOTS}/08-1280x720.png` });
await hd.close();

// ===========================================================================
// 3. Mobile 430x860
// ===========================================================================
group('Mobile 430x860');
const mobile = await browser.newContext({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2, hasTouch: true });
const mPage = await mobile.newPage();
wire(mPage, 'mobile');
await mPage.goto(URL, { waitUntil: 'load' });
await mPage.waitForFunction(() => window.__orbit && window.__orbit.scene);
await mPage.waitForTimeout(700);
const mSnap = await snapshot(mPage);
check('mobile renders cleanly without console errors', allErrors.length === 0, allErrors.join(' | '));
check(
  'mobile 430x860 shows all 10 meme captions on 3D orbits',
  mSnap.captions.filter((c) => c.visible).length === 10 && mSnap.captions.some((c) => c.active),
  `${mSnap.captions.filter((c) => c.visible).length}/10`,
);
{
  const mBottomLimit = Math.min(mSnap.footRect?.top ?? 830, mSnap.pinRect?.top ?? 830);
  const mTopLimit = mSnap.mastRect?.bottom ?? 48;
  const mAllBoxes = [
    ...mSnap.captions.filter((c) => c.visible),
    ...mSnap.labels.filter((l) => l.visible),
  ];
  const mInBounds = mAllBoxes.every(
    (b) => b.left >= 0 && b.right <= 430 && b.top >= mTopLimit - 1 && b.bottom <= mBottomLimit + 1,
  );
  const mHits = checkTextOverlaps(mSnap);
  check(
    'mobile 430x860 all 10 captions + callouts + 7 Qwen tags fit inside viewport bounds',
    mInBounds && mSnap.qwenTags.filter((q) => q.visible).length === 7,
    `boxes=${mAllBoxes.length} inBounds=${mInBounds} qwen=${mSnap.qwenTags.filter((q) => q.visible).length}/7`,
  );
  check('zero text overlaps at mobile 430x860', mHits.length === 0, mHits.join('; '));
}
await mPage.screenshot({ path: `${SHOTS}/09-mobile.png` });
await mobile.close();

// ===========================================================================
// 3b. Samsung S22 Mobile Cycle (360x780, dpr=3, touch)
// ===========================================================================
group('Mobile Cycle Samsung S22 (360x780)');
const s22Cycle = await browser.newContext({
  viewport: { width: 360, height: 780 },
  deviceScaleFactor: 3,
  hasTouch: true,
});
const s22CyclePage = await s22Cycle.newPage();
wire(s22CyclePage, 's22-cycle');
await s22CyclePage.goto(URL, { waitUntil: 'load' });
await s22CyclePage.waitForFunction(() => window.__orbit && window.__orbit.scene);
await s22CyclePage.waitForTimeout(700);
const s22Snap = await snapshot(s22CyclePage);
check(
  'Samsung S22 Cycle shows all 10 meme captions on 3D orbits',
  s22Snap.captions.filter((c) => c.visible).length === 10 && s22Snap.captions.some((c) => c.active),
  `${s22Snap.captions.filter((c) => c.visible).length}/10`,
);
{
  const s22BottomLimit = Math.min(s22Snap.footRect?.top ?? 750, s22Snap.pinRect?.top ?? 750);
  const s22TopLimit = s22Snap.mastRect?.bottom ?? 48;
  const s22AllBoxes = [
    ...s22Snap.captions.filter((c) => c.visible),
    ...s22Snap.labels.filter((l) => l.visible),
  ];
  const s22OutOfBounds = s22AllBoxes
    .filter((b) => b.left < 0 || b.right > 360 || b.top < s22TopLimit - 1 || b.bottom > s22BottomLimit + 1)
    .map((b) => `${(b.text || '').slice(0, 18)}(${fmt(b.left, 0)}..${fmt(b.right, 0)},${fmt(b.top, 0)}..${fmt(b.bottom, 0)})`);
  const s22Hits = checkTextOverlaps(s22Snap);
  check(
    'Samsung S22 Cycle all 10 captions + callouts + 7 Qwen tags fit inside 360x780 safe bounds',
    s22OutOfBounds.length === 0 && s22Snap.qwenTags.filter((q) => q.visible).length === 7,
    s22OutOfBounds.length
      ? `out=[${s22OutOfBounds.join('; ')}] limits=${fmt(s22TopLimit, 0)}..${fmt(s22BottomLimit, 0)}`
      : `all ${s22AllBoxes.length} labels clean in 0..360 x ${fmt(s22TopLimit, 0)}..${fmt(s22BottomLimit, 0)}`,
  );
  check(
    'zero text overlaps on Samsung S22 Cycle (360x780) across all 10 captions + Revolution + Grok + Qwen Belt + 7 Qwen tags',
    s22Hits.length === 0,
    s22Hits.join('; '),
  );
}
await s22CyclePage.screenshot({ path: `${SHOTS}/09b-mobile-s22-cycle.png` });
await s22Cycle.close();

// ===========================================================================
// 4. Samsung S22 Mobile Helix (360x780, dpr=3, touch)
// ===========================================================================
group('Mobile Helix Samsung S22 (360x780)');
const s22 = await browser.newContext({
  viewport: { width: 360, height: 780 },
  deviceScaleFactor: 3,
  hasTouch: true,
});
const s22Page = await s22.newPage();
wire(s22Page, 's22-helix');
await s22Page.goto(`${URL}#helix`, { waitUntil: 'load' });
await s22Page.waitForFunction(() => window.__orbit && window.__orbit.scene && window.__orbit.mode === 'helix');
await s22Page.waitForTimeout(700);

const mHelix = await s22Page.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
  };
  const toolbarItems = [
    ...document.querySelectorAll('.helix-toolbar .helix-pill'),
    document.getElementById('helix-card-reopen'),
  ]
    .filter(Boolean)
    .map((el) => ({
      name: el.id || el.textContent.trim(),
      ...box(el),
    }));
  const mastControls = box(document.querySelector('.masthead .controls'));
  const dockBox = box(document.getElementById('helix-dock'));
  const dockHeadItems = [
    document.getElementById('helix-play'),
    document.getElementById('helix-speed'),
    document.querySelector('.helix-stepper'),
    document.getElementById('helix-date'),
    document.getElementById('helix-dock-hide'),
  ]
    .filter(Boolean)
    .map((el) => ({
      name: el.id || el.className,
      text: el.textContent.trim(),
      ...box(el),
    }));
  const legendTops = [...document.querySelectorAll('.helix-leg-btn')].map((el) =>
    Math.round(el.getBoundingClientRect().top),
  );
  const modelLabels = [...document.querySelectorAll('.label-helix-model')]
    .map((el) => ({
      name: el.querySelector('.hm-name')?.textContent?.trim() ?? '',
      opacity: parseFloat(el.style.opacity || '0'),
      ...box(el),
    }))
    .filter((l) => l.opacity > 0.5);
  const coreEl = document.querySelector('.label-helix-core');
  const coreLabel = coreEl
    ? {
        name: 'FRONTIER',
        opacity: parseFloat(coreEl.style.opacity || '0'),
        ...box(coreEl),
      }
    : null;
  const toolbarBox = box(document.querySelector('.helix-toolbar'));
  return {
    mode: window.__orbit.mode,
    cardCollapsed: document.getElementById('helix-card')?.classList.contains('is-collapsed') ?? false,
    reopenVisible: document.getElementById('helix-card-reopen')?.classList.contains('is-visible') ?? false,
    reopenText: document.getElementById('helix-card-reopen')?.innerText?.trim() ?? '',
    mastControls,
    toolbarBox,
    toolbarItems,
    dockBox,
    dockHeadItems,
    legendTops,
    modelLabels,
    coreLabel,
  };
});

check(
  'opening /#helix on 360x780 starts with Research Card collapsed and Details pill visible',
  mHelix.mode === 'helix' && mHelix.cardCollapsed && mHelix.reopenVisible,
  `collapsed=${mHelix.cardCollapsed} reopenVisible=${mHelix.reopenVisible} text="${mHelix.reopenText}"`,
);

{
  const tbHits = [];
  for (let i = 0; i < mHelix.toolbarItems.length; i++) {
    if (mHelix.mastControls && overlap(mHelix.toolbarItems[i], mHelix.mastControls, 1)) {
      tbHits.push(`${mHelix.toolbarItems[i].name} x masthead`);
    }
    for (let j = i + 1; j < mHelix.toolbarItems.length; j++) {
      if (overlap(mHelix.toolbarItems[i], mHelix.toolbarItems[j], 1)) {
        tbHits.push(`${mHelix.toolbarItems[i].name} x ${mHelix.toolbarItems[j].name}`);
      }
    }
  }
  const tbInBounds = mHelix.toolbarItems.every((b) => b.left >= 0 && b.right <= 360);
  check(
    'zero overlap among toolbar buttons, Details pill, and masthead on 360x780',
    tbHits.length === 0 && tbInBounds,
    tbHits.length ? tbHits.join('; ') : `all ${mHelix.toolbarItems.length} buttons clean`,
  );
}

{
  const dhHits = [];
  for (let i = 0; i < mHelix.dockHeadItems.length; i++) {
    for (let j = i + 1; j < mHelix.dockHeadItems.length; j++) {
      if (overlap(mHelix.dockHeadItems[i], mHelix.dockHeadItems[j], 1)) {
        dhHits.push(`${mHelix.dockHeadItems[i].name} x ${mHelix.dockHeadItems[j].name}`);
      }
    }
  }
  const dhInBounds = mHelix.dockHeadItems.every(
    (b) => b.left >= mHelix.dockBox.left && b.right <= mHelix.dockBox.right + 1,
  );
  check(
    'zero overlap in bottom dock header (Play, Speed, Stepper, Date, Hide) on 360x780',
    dhHits.length === 0 && dhInBounds,
    dhHits.length
      ? dhHits.join('; ')
      : mHelix.dockHeadItems.map((b) => `${b.name}(${fmt(b.left, 0)}..${fmt(b.right, 0)})`).join(', '),
  );
}

{
  const minTop = Math.min(...mHelix.legendTops);
  const maxTop = Math.max(...mHelix.legendTops);
  check(
    'bottom legend stays single-row horizontally scrollable on 360x780',
    mHelix.legendTops.length === 12 && maxTop - minTop <= 4,
    `tops=${minTop}..${maxTop} dockH=${fmt(mHelix.dockBox.h, 0)}px`,
  );
}

{
  const lblBoxes = [...mHelix.modelLabels];
  if (mHelix.coreLabel && mHelix.coreLabel.opacity > 0.5) lblBoxes.push(mHelix.coreLabel);
  const lblHits = [];
  for (let i = 0; i < lblBoxes.length; i++) {
    for (let j = i + 1; j < lblBoxes.length; j++) {
      if (overlap(lblBoxes[i], lblBoxes[j], 1)) {
        lblHits.push(`${lblBoxes[i].name} x ${lblBoxes[j].name}`);
      }
    }
  }
  const inSafeZone = mHelix.modelLabels.every(
    (l) =>
      l.left >= 0 &&
      l.right <= 360 &&
      l.top >= mHelix.toolbarBox.bottom - 2 &&
      l.bottom <= mHelix.dockBox.top + 2,
  );
  check(
    'all 12 3D Helix labels visible with zero pairwise or Frontier Core overlaps at 360x780',
    mHelix.modelLabels.length === 12 && lblHits.length === 0 && inSafeZone,
    `visible=${mHelix.modelLabels.length}/12 hits=[${lblHits.join('; ')}] inSafeZone=${inSafeZone}`,
  );
}

await s22Page.screenshot({ path: `${SHOTS}/16-mobile-helix.png` });

// Measure frame-to-frame label stability over ~2.2s while Keplerian planets orbit around FRONTIER
const stability = await s22Page.evaluate(
  () =>
    new Promise((resolve) => {
      const prev = new Map();
      let maxJump = 0;
      let maxJumpLab = '';
      let frames = 0;
      let overlapFrames = 0;
      const start = performance.now();
      const sample = () => {
        const els = [...document.querySelectorAll('.label-helix-model')];
        const boxes = [];
        for (const el of els) {
          const op = parseFloat(el.style.opacity || '0');
          if (op <= 0.5) continue;
          const b = el.getBoundingClientRect();
          const cx = (b.left + b.right) / 2;
          const cy = (b.top + b.bottom) / 2;
          const lab = el.dataset.lab || '';
          const last = prev.get(lab);
          if (last) {
            const d = Math.hypot(cx - last.cx, cy - last.cy);
            if (d > maxJump) {
              maxJump = d;
              maxJumpLab = lab;
            }
          }
          prev.set(lab, { cx, cy });
          boxes.push({ left: b.left, right: b.right, top: b.top, bottom: b.bottom });
        }
        const coreEl = document.querySelector('.label-helix-core');
        if (coreEl && parseFloat(coreEl.style.opacity || '0') > 0.5) {
          const cb = coreEl.getBoundingClientRect();
          boxes.push({ left: cb.left, right: cb.right, top: cb.top, bottom: cb.bottom });
        }
        let hasOverlap = false;
        for (let i = 0; i < boxes.length && !hasOverlap; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            if (
              boxes[i].left < boxes[j].right - 1 &&
              boxes[i].right > boxes[j].left + 1 &&
              boxes[i].top < boxes[j].bottom - 1 &&
              boxes[i].bottom > boxes[j].top + 1
            ) {
              hasOverlap = true;
              break;
            }
          }
        }
        if (hasOverlap) overlapFrames++;
        frames++;
        if (performance.now() - start >= 2200 && frames >= 24) {
          resolve({ frames, maxJump, maxJumpLab, overlapFrames });
          return;
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }),
);
check(
  'mobile 3D Helix labels glide smoothly with zero teleport jumps or overlaps over 2.2s orbit',
  stability.frames >= 24 && stability.maxJump < 22 && stability.overlapFrames === 0,
  `frames=${stability.frames} maxJump=${fmt(stability.maxJump, 1)}px (${stability.maxJumpLab}) overlapFrames=${stability.overlapFrames}`,
);

// Tap Details reopen button -> Specimen sheet opens cleanly at bottom of 360x780 viewport while dock tucks away
await s22Page.tap('#helix-card-reopen');
await s22Page.waitForTimeout(420);
const cardOpenState = await s22Page.evaluate(() => {
  const card = document.getElementById('helix-card');
  const b = card?.getBoundingClientRect();
  const dockTop = document.getElementById('helix-dock')?.getBoundingClientRect().top ?? 780;
  const uiOpen = document.getElementById('helix-ui')?.classList.contains('is-card-open') ?? false;
  return {
    collapsed: card?.classList.contains('is-collapsed') ?? true,
    uiOpen,
    rect: b ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom, h: b.height } : null,
    dockTop,
  };
});
check(
  'tapping Details opens Specimen sheet cleanly inside 360x780 viewport while dock tucks away',
  !cardOpenState.collapsed &&
    cardOpenState.uiOpen &&
    cardOpenState.rect &&
    cardOpenState.rect.left >= 0 &&
    cardOpenState.rect.right <= 360 &&
    cardOpenState.rect.top >= 0 &&
    cardOpenState.rect.bottom <= 781 &&
    cardOpenState.dockTop >= 770,
  JSON.stringify(cardOpenState),
);
await s22Page.screenshot({ path: `${SHOTS}/17-mobile-helix-card.png` });

await s22Page.tap('.helix-card-close');
await s22Page.waitForTimeout(250);
const cardClosedAgain = await s22Page.evaluate(() => ({
  collapsed: document.getElementById('helix-card')?.classList.contains('is-collapsed') ?? false,
  reopenVisible: document.getElementById('helix-card-reopen')?.classList.contains('is-visible') ?? false,
}));
check(
  'tapping close X collapses mobile Research Card again',
  cardClosedAgain.collapsed && cardClosedAgain.reopenVisible,
  JSON.stringify(cardClosedAgain),
);

// Tap Details again, then tap empty canvas to confirm outside-tap dismisses card and deselects model
await s22Page.tap('#helix-card-reopen');
await s22Page.waitForTimeout(250);
await s22Page.mouse.click(24, 175);
await s22Page.waitForTimeout(250);
const outsideTapState = await s22Page.evaluate(() => ({
  collapsed: document.getElementById('helix-card')?.classList.contains('is-collapsed') ?? false,
  selectedId: window.__orbit.scene.helixState().selectedId,
  selectedBadges: document.querySelectorAll('.label-helix-model.is-selected').length,
}));
check(
  'tapping outside on empty canvas dismisses mobile Research Card and deselects model',
  outsideTapState.collapsed &&
    outsideTapState.selectedId === null &&
    outsideTapState.selectedBadges === 0,
  JSON.stringify(outsideTapState),
);

await s22.close();

await browser.close();

console.log(`\nSummary: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('Failures:\n  ' + failures.join('\n  '));
  process.exit(1);
}
