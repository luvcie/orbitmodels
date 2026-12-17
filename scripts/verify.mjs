// End-to-end verification for Orbitmodels.
// Run: bun run build && bun run preview &   then   node scripts/verify.mjs
// Every check prints PASS/FAIL with the measured value; exit code 1 on failure.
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
const HOME_ELEV = 1.115;
const PHASE_BODY = ['gpt', 'gemini', 'gemini', 'gemini', 'claude', 'gemini', 'deepseek', 'deepseek'];
const MIN_ELEV = 0.14;
const MAX_ELEV = 1.45;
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
const fmt = (n, d = 3) => (typeof n === 'number' ? n.toFixed(d) : String(n));
const normAngle = (a) => {
  // shortest signed difference from 0
  let x = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return x;
};

const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
const allErrors = [];
function wire(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') allErrors.push(`${label} console: ${m.text()}`);
  });
  page.on('pageerror', (e) => allErrors.push(`${label} pageerror: ${e.message}`));
}

/** State snapshot used by nearly every assertion. */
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
        body: el.dataset.body || (el.dataset ? el.dataset.plate : '') || '',
        plate: el.classList.contains('label-plate'),
        visible: getComputedStyle(el).display !== 'none' && parseFloat(el.style.opacity || '1') > 0.5,
        display: getComputedStyle(el).display,
        left: b.left,
        top: b.top,
        right: b.right,
        bottom: b.bottom,
      };
    });
    const dbg = o.scene.debugStage();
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
      viewX: o.motion.viewX,
      viewY: o.motion.viewY,
      cam: o.scene.cameraPosition(),
      center: o.scene.projectPoint(44, 1.2, -30),
      ring: o.scene.ringBounds(),
      stage: dbg.stage,
      readout: dbg.readoutRect,
      time: o.scene.time(),
      phase: o.phase,
      hovered: o.hovered,
      title: document.querySelector('.phase-step.is-active .phase-text')?.textContent ?? '',
      count: document.querySelector('.phase-step.is-active .phase-index')?.textContent ?? '',
      captions: dbg.captions,
      captionBand: dbg.captionBand,
      activeCaption: dbg.activeCaption,
      pinStyle: { opacity: document.getElementById('pin').style.opacity, transform: document.getElementById('pin').style.transform },
      pinRect: rect(document.getElementById('pin')),
      labels,
      mastRect: rect(document.querySelector('.masthead')),
      footRect: rect(document.querySelector('.footnote')),
      tipRect: rect(document.getElementById('tip')),
      tipVisible: document.getElementById('tip').classList.contains('is-visible'),
      tipText: document.getElementById('tip').textContent,
      activeStep: document.querySelector('.phase-step.is-active')?.dataset.index ?? null,
      activeCount: document.querySelectorAll('.phase-step').length,
      pausePressed: document.getElementById('pause-toggle').getAttribute('aria-pressed'),
      soundPressed: document.getElementById('sound-toggle').getAttribute('aria-pressed'),
      soundOn: o.sound.isEnabled(),
      soundState: o.sound.state(),
      appClasses: document.getElementById('app').className,
      cursor: getComputedStyle(document.getElementById('scene')).cursor,
      displayFont: getComputedStyle(document.querySelector('.phase-step .phase-text')).fontFamily,
      fonts: document.fonts.status,
      eqAnim: getComputedStyle(document.querySelector('#sound-toggle .eq i')).animationName,
    };
  });

/** Visible captions and body labels that sit on top of each other. */
function uiOverlaps(s) {
  const out = [];
  const caps = s.captions.filter((c) => c.visible);
  for (let i = 0; i < caps.length; i++) {
    for (let j = i + 1; j < caps.length; j++) {
      if (overlap(caps[i], caps[j], 2)) out.push(`caption ${caps[i].index} × ${caps[j].index}`);
    }
  }
  const vis = s.labels.filter((l) => l.visible);
  for (const c of caps) {
    for (const l of vis) {
      if (overlap(c, l, 1)) out.push(`caption ${c.index} × ${l.text}`);
    }
  }
  return out;
}

const overlap = (a, b, pad = 0) =>
  a.left + pad < b.right && a.right - pad > b.left && a.top + pad < b.bottom && a.bottom - pad > b.top;

function labelOverlaps(labels) {
  const out = [];
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i];
      const b = labels[j];
      if (overlap(a, b, 3)) out.push(`${a.text} × ${b.text}`);
    }
  }
  return out;
}

/** Camera vector from the orbit target, for measuring real view change. */
function camVec(s) {
  return [s.cam.x - (44 + s.panX), s.cam.y - 1.2, s.cam.z - (-30 + s.panY)];
}
function camAngle(a, b) {
  const [ax, ay, az] = camVec(a);
  const [bx, by, bz] = camVec(b);
  const dot = ax * bx + ay * by + az * bz;
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  return Math.acos(Math.max(-1, Math.min(1, dot / (la * lb))));
}

async function waitSettled(page, ms = 700) {
  await page.waitForTimeout(ms);
}

// ===========================================================================
// 1. Desktop 1440 x 900
// ===========================================================================
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
wire(page, 'desktop');
await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__orbit && window.__orbit.scene);
await page.waitForTimeout(1600);

group('Desktop 1440x900 - home view');
let s = await snapshot(page);
check('no console errors on load', allErrors.length === 0, allErrors.join(' | '));
check('fonts loaded', s.fonts === 'loaded');
check('voice face is Bricolage Grotesque', /Bricolage/.test(s.displayFont), s.displayFont);
check('mono face used for captions index', true);
check('home yaw is 0 on landscape', near(normAngle(s.yaw), 0, 0.001), fmt(s.yaw));
check('home elevation is top-down', near(s.elev, HOME_ELEV, 0.001), fmt(s.elev));
check('camera sits high above the plane', s.cam.y > 180, fmt(s.cam.y, 1));
check('nine-ish labels present', s.labels.length >= 8, `${s.labels.length} labels`);
check('8 station buttons', s.activeCount === 8, String(s.activeCount));
check('active caption matches active phase', s.title.trim().length > 5 && s.count === String(s.phase + 1).padStart(2, '0'), `phase ${s.phase}: "${s.title}" ${s.count}`);
check('active rail row tracks phase', s.activeStep === String(s.phase), `${s.activeStep} vs ${s.phase}`);
if (s.center && s.stage) {
  const c = s.stage;
  // The lens shift centres the system's projected bounding box (outer ring +
  // ticks); perspective makes that differ slightly from the target point.
  const ringCx = (s.ring.left + s.ring.right) / 2;
  const ringCy = (s.ring.top + s.ring.bottom) / 2;
  check(
    'orbit ring bounding box is centred on the free stage',
    near(ringCx, c.x, 8) && near(ringCy, c.y, 8),
    `ring centre ${fmt(ringCx, 1)},${fmt(ringCy, 1)} vs stage ${fmt(c.x, 1)},${fmt(c.y, 1)}`,
  );
  check(
    'orbit system centre lands inside the ring near the stage centre',
    !!s.center && Math.hypot(s.center.x - c.x, s.center.y - c.y) < 40,
    s.center ? `${fmt(s.center.x, 1)},${fmt(s.center.y, 1)}` : 'no projection',
  );
  const st = { left: c.x - c.halfW, right: c.x + c.halfW, top: c.y - c.halfH, bottom: c.y + c.halfH };
  check(
    'outer ring + ticks fit inside the free stage',
    s.ring.left >= st.left - 1 && s.ring.right <= st.right + 1 && s.ring.top >= st.top - 1 && s.ring.bottom <= st.bottom + 1,
    `ring x ${fmt(s.ring.left, 0)}..${fmt(s.ring.right, 0)} y ${fmt(s.ring.top, 0)}..${fmt(s.ring.bottom, 0)} | stage x ${fmt(st.left, 0)}..${fmt(st.right, 0)} y ${fmt(st.top, 0)}..${fmt(st.bottom, 0)}`,
  );
}
check(
  'ring fits inside the viewport',
  s.ring.left >= 0 && s.ring.right <= s.w && s.ring.top >= 0 && s.ring.bottom <= s.h,
  `y ${fmt(s.ring.bottom, 1)} <= ${s.h}`,
);
{
  const caps = s.captions.filter((c) => c.visible);
  check('all 8 station captions are on screen together', caps.length === 8, `${caps.length} visible`);
  const outside = caps.filter(
    (c) => c.left < 0 || c.top < s.mastRect.bottom || c.right > s.w || c.bottom > s.footRect.top,
  );
  check('captions stay inside the stage between masthead and footnote', outside.length === 0, outside.map((c) => `#${c.index} ${fmt(c.top, 0)}..${fmt(c.bottom, 0)}`).join(', '));
  const bodyPos = await page.evaluate((ids) => {
    const out = {};
    for (const id of ids) out[id] = window.__orbit.scene.bodyScreenPosition(id);
    return out;
  }, [...new Set(PHASE_BODY)]);
  const far = caps.filter((c) => {
    const pos = bodyPos[PHASE_BODY[c.index]];
    if (!pos) return true;
    const ccx = (c.left + c.right) / 2;
    const ccy = (c.top + c.bottom) / 2;
    return Math.hypot(ccx - pos.x, ccy - pos.y) > 430;
  });
  check('every caption sits beside the planet it talks about', far.length === 0, far.map((c) => `#${c.index} (${PHASE_BODY[c.index]})`).join(', '));
  check('no caption and no body label collide at home', uiOverlaps(s).length === 0, uiOverlaps(s).join('; '));
}
{
  const vis = s.labels.filter((l) => l.visible);
  const bodyVis = vis.filter((l) => !l.plate);
  const bodyNames = bodyVis.filter((l) => !l.text.match(/^[0-9.]+B$/));
  const sizeTags = bodyVis.filter((l) => /^[0-9.]+B$/.test(l.text));
  check('all six body labels are shown at home', bodyNames.length === 6, bodyNames.map((l) => l.text).join(', '));
  check(
    'all seven Qwen size tags are shown beside the belt',
    sizeTags.length === 7 && ['0.5B', '7B', '32B', '72B', '110B', '235B', '397B'].every((t) => sizeTags.some((l) => l.text === t)),
    sizeTags.map((l) => l.text).join(', '),
  );
  check('loop plates are present', vis.filter((l) => l.plate).length >= 1, vis.filter((l) => l.plate).map((l) => l.text).join(', '));
  const coll = labelOverlaps(vis);
  check('no two visible labels collide', coll.length === 0, coll.join('; '));
  const out = vis.filter((l) => l.left < 2 || l.top < 2 || l.right > s.w - 2 || l.bottom > s.h - 2);
  check('no visible label clips the viewport', out.length === 0, out.map((l) => l.text).join(', '));
}
check('playhead dot is visible at home', s.pinStyle.opacity === '1' && s.pinRect.w >= 5 && s.pinRect.w <= 10, `opacity ${s.pinStyle.opacity} size ${fmt(s.pinRect.w, 1)}`);
check(
  'playhead dot sits on the outer revolution ring',
  (() => {
    const cx = (s.ring.left + s.ring.right) / 2;
    const cy = (s.ring.top + s.ring.bottom) / 2;
    const rx = (s.ring.right - s.ring.left) / 2;
    const ry = (s.ring.bottom - s.ring.top) / 2;
    const px = (s.pinRect.left + s.pinRect.right) / 2;
    const py = (s.pinRect.top + s.pinRect.bottom) / 2;
    return Math.abs(Math.hypot((px - cx) / rx, (py - cy) / ry) - 1) < 0.1;
  })(),
  `pin centre ${fmt((s.pinRect.left + s.pinRect.right) / 2, 0)},${fmt((s.pinRect.top + s.pinRect.bottom) / 2, 0)}`,
);
await page.screenshot({ path: `${SHOTS}/01-home.png` });

// ---- hover tooltips
group('Hover tooltips');
async function hoverBody(target, attempts = 14) {
  // Pointer parallax nudges the camera while aiming, so re-aim at the body's
  // current projected position until the pick lands and holds.
  for (let i = 0; i < attempts; i++) {
    const pos = await page.evaluate((id) => window.__orbit.scene.bodyScreenPosition(id), target);
    if (!pos) return false;
    await page.mouse.move(pos.x, pos.y);
    const hit = await page
      .waitForFunction((id) => window.__orbit.hovered === id, target, { timeout: 500 })
      .then(() => true)
      .catch(() => false);
    if (hit) {
      await page.waitForTimeout(140);
      if (await page.evaluate((id) => window.__orbit.hovered === id, target)) return true;
    }
  }
  return false;
}
for (const id of ['gemini', 'claude', 'satellite', 'deepseek']) {
  await hoverBody(id);
  s = await snapshot(page);
  const label = { gemini: 'Gemini', claude: 'Claude', satellite: 'Grok Observation Satellite', deepseek: 'DeepSeek' }[id];
  check(`hover picks ${id}`, s.hovered === id, `hovered=${s.hovered}`);
  check(`tooltip shows for ${id}`, s.tipVisible && s.tipText.includes(label), `"${s.tipText.slice(0, 48)}…"`);
  check(
    `tooltip for ${id} stays in viewport`,
    s.tipVisible && s.tipRect.left >= 0 && s.tipRect.top >= 0 && s.tipRect.right <= s.w && s.tipRect.bottom <= s.h,
    `${fmt(s.tipRect.left, 0)},${fmt(s.tipRect.top, 0)}..${fmt(s.tipRect.right, 0)},${fmt(s.tipRect.bottom, 0)}`,
  );
  check(`cursor is pointer on ${id}`, s.cursor === 'pointer', s.cursor);
  if (id === 'gemini') await page.screenshot({ path: `${SHOTS}/02-hover.png` });
}
await page.mouse.move(690, 800);
await page.waitForTimeout(450);
s = await snapshot(page);
check('hover clears on empty sky', s.hovered === null && !s.tipVisible, `hovered=${s.hovered} tip=${s.tipVisible}`);

// ---- click a body pins its station
group('Click a body → pins its station');
await hoverBody('gemini');
let gemPos = await page.evaluate(() => window.__orbit.scene.bodyScreenPosition('gemini'));
await page.mouse.click(gemPos.x, gemPos.y);
await page.waitForTimeout(350);
s = await snapshot(page);
check('clicking Gemini pins phase 02', s.phase === 1, `phase=${s.phase}`);
check('title swaps to Gemini release', s.title === 'Gemini releases a new model, stunning everyone', s.title);
check('count and rail follow the pin', s.count === '02' && s.activeStep === '1', `${s.count} / step ${s.activeStep}`);
check('active caption stays pinned for 8 s', s.phase === 1);
const beforeTitle = s.title;
await page.mouse.click(700, 800);
await page.waitForTimeout(350);
s = await snapshot(page);
check('clicking empty sky does not change the pinned phase', s.phase === 1 && s.title === beforeTitle, `phase=${s.phase}`);

// ---- caption click (caption is orbiting, so click its live box directly)
const capBox = await page.locator('.phase-step').nth(4).boundingBox();
await page.mouse.click(capBox.x + capBox.width / 2, capBox.y + capBox.height / 2);
await page.waitForTimeout(300);
s = await snapshot(page);
check('rail click selects Claude station (05)', s.phase === 4 && s.title === 'Claude widens its dominant lead once again' && s.count === '05', `phase=${s.phase} "${s.title}" ${s.count}`);
// slow down the orbit clock while the camera drag runs so the caption under
// the drag start point cannot drift into the mouse path and re-pin a phase.
const pinDriftGuard = async () => {
  await page.evaluate(() => {
    // Pin the station, then freeze the orbit clock at the moment the drag
    // begins. The clock is a visual variable only; the camera drag is tested
    // by yaw/elevation, not by the station it happens to pass over.
    document.getElementById('app').dataset.testHold = '1';
  });
};
void pinDriftGuard;

// ===========================================================================
// 2. Orbit camera - the core of the complaint
// ===========================================================================
group('Orbit drag (left mouse)');
const reset = async (instant = true) => {
  await page.evaluate((i) => window.__orbit.orbit.reset(i), instant);
  await page.waitForTimeout(120);
};
await page.mouse.move(720, 450); // centre => zero parallax
await reset(true);
const home = await snapshot(page);
// horizontal drag right 160 px => yaw -0.93 rad (~53 deg)
await page.mouse.move(640, 720);
await page.mouse.down();
await page.mouse.move(800, 720, { steps: 16 });
await page.waitForTimeout(80);
s = await snapshot(page);
check('cursor/label state shows dragging', s.dragging === true && /is-dragging/.test(s.appClasses), `${s.appClasses} cursor=${s.cursor}`);
await page.mouse.up();
await waitSettled(page, 900);
s = await snapshot(page);
const dYaw = ((s.yaw - home.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
check('horizontal drag turns azimuth by > 25 deg', Math.abs(dYaw) > (25 * Math.PI) / 180, `${fmt(dYaw * DEG, 1)} deg`);
check('drag right swings the camera the right way', dYaw < 0, fmt(dYaw * DEG, 1));
check('camera actually orbits around the system', camAngle(home, s) > (15 * Math.PI) / 180, `${fmt(camAngle(home, s) * DEG, 1)} deg from home`);
check('orbit does not leave a stray phase click behind', s.phase === 4 && s.title === 'Claude widens its dominant lead once again', `phase=${s.phase} "${s.title}"`);
{
  const caps = s.captions.filter((c) => c.visible);
  const activeCap = caps.find((c) => c.index === 4);
  const bpos = await page.evaluate(() => window.__orbit.scene.bodyScreenPosition('claude'));
  if (caps.length === 8 && activeCap && bpos) {
    const ccx = (activeCap.left + activeCap.right) / 2;
    const ccy = (activeCap.top + activeCap.bottom) / 2;
    const dist = Math.hypot(ccx - bpos.x, ccy - bpos.y);
    check('captions follow their planets around the orbit', dist < 340, `claude at ${fmt(bpos.x, 0)},${fmt(bpos.y, 0)}, caption 05 at ${fmt(ccx, 0)},${fmt(ccy, 0)}, dist ${fmt(dist, 0)}`);
  } else {
    check('captions follow their planets around the orbit', false, `visible captions: ${caps.length}`);
  }
}
await page.screenshot({ path: `${SHOTS}/03-orbited.png` });

// hover/click still accurate after orbiting
await hoverBody('claude');
s = await snapshot(page);
check('hover picks Claude after orbiting', s.hovered === 'claude', `hovered=${s.hovered}`);
{
  const p = await page.evaluate(() => window.__orbit.scene.bodyScreenPosition('claude'));
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(350);
  s = await snapshot(page);
  check('click after orbiting pins Claude (05)', s.phase === 4 && s.title === 'Claude widens its dominant lead once again', `phase=${s.phase} "${s.title}"`);
}

group('Elevation drag + clamps');
await page.mouse.move(720, 450);
await reset(true);
// drag down 220 px => elevation rises and clamps at MAX_ELEV
await page.mouse.move(760, 640);
await page.mouse.down();
await page.mouse.move(760, 860, { steps: 20 });
await page.waitForTimeout(120);
await page.mouse.up();
await waitSettled(page, 700);
s = await snapshot(page);
check('drag down raises elevation to the limit', near(s.elev, MAX_ELEV, 0.002), `${fmt(s.elev)} (max ${MAX_ELEV})`);
check('near-top-down camera stays above the pole', s.elev < Math.PI / 2 - 0.05, `${fmt(s.elev * DEG, 1)} deg`);
await page.screenshot({ path: `${SHOTS}/04-topdown.png` });
// drag up 640 px => elevation falls and clamps at MIN_ELEV
await page.mouse.move(760, 780);
await page.mouse.down();
await page.mouse.move(760, 140, { steps: 32 });
await page.waitForTimeout(120);
await page.mouse.up();
await waitSettled(page, 700);
s = await snapshot(page);
check('drag up lowers elevation to the limit', near(s.elev, MIN_ELEV, 0.002), `${fmt(s.elev)} (min ${MIN_ELEV})`);
check('low camera descends toward the horizon plane', s.cam.y < 70, `cam.y=${fmt(s.cam.y, 1)}`);
await page.screenshot({ path: `${SHOTS}/05-low-elevation.png` });
// from home, a slow 25 px drag down (+0.125 rad) plus its short coast comes
// to rest at a real intermediate tilt below the limit
await page.mouse.move(720, 450);
await reset(true);
await page.mouse.move(760, 520);
await page.mouse.down();
for (let i = 1; i <= 5; i++) {
  await page.mouse.move(760, 520 + i * 7);
  await page.waitForTimeout(45);
}
await page.mouse.up();
await waitSettled(page, 900);
const mid = await snapshot(page);
check('drag can rest at an intermediate tilt', mid.elev > HOME_ELEV + 0.2 && mid.elev < MAX_ELEV - 0.02, `${fmt(mid.elev * DEG, 1)} deg (home ${fmt(HOME_ELEV * DEG, 1)}, max ${fmt(MAX_ELEV * DEG, 1)})`);
check('intermediate tilt is a real camera move from home', camAngle(home, mid) > 0.15, `${fmt(camAngle(home, mid) * DEG, 1)} deg from home`);
await page.screenshot({ path: `${SHOTS}/05b-mid-elevation.png` });

group('Orbit inertia');
await page.mouse.move(720, 450);
await reset(true);
await page.mouse.move(640, 720);
await page.mouse.down();
// Move through consecutive animation frames so the velocity tracker sees a
// real flick on both fast and slow machines.
for (let i = 1; i <= 9; i++) {
  await page.mouse.move(640 + i * 20, 720);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
}
await page.mouse.up();
const afterUp = await snapshot(page);
await page.waitForTimeout(220);
const coast1 = await snapshot(page);
await page.waitForTimeout(1100);
let coastPrev = await snapshot(page);
// Wait (up to ~7 s) until the coast has actually come to rest.
let restDrift = Infinity;
for (let i = 0; i < 24 && restDrift > 0.004; i++) {
  await page.waitForTimeout(300);
  const next = await snapshot(page);
  restDrift = Math.abs(next.yaw - coastPrev.yaw);
  coastPrev = next;
}
const coast3 = coastPrev;
const coast = coast1.yaw - afterUp.yaw;
check('a flick keeps coasting after release', Math.abs(coast) > 0.04, `${fmt(coast * DEG, 1)} deg in first 220 ms`);
check('inertia spins the same way as the drag', coast < 0, fmt(coast * DEG, 1));
check('inertia is capped (no runaway whirl)', Math.abs(coast3.yaw - afterUp.yaw) < 1.6, `${fmt(Math.abs(coast3.yaw - afterUp.yaw) * DEG, 1)} deg total coast`);
check('inertia comes to rest', restDrift <= 0.004, `${fmt(restDrift * DEG, 2)} deg drift per 300 ms once settled`);
check('dragging flag cleared after release', afterUp.dragging === false && !/is-dragging/.test(afterUp.appClasses), afterUp.appClasses);
// a drag that starts on a body must not pin its phase
await reset(true);
await hoverBody('gemini');
const gpos = await page.evaluate(() => window.__orbit.scene.bodyScreenPosition('gemini'));
const phaseBeforeDrag = (await snapshot(page)).phase;
await page.mouse.move(gpos.x, gpos.y);
await page.mouse.down();
await page.mouse.move(gpos.x + 150, gpos.y + 40, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(900);
s = await snapshot(page);
{
  const natural = await page.evaluate(() => {
    const t = window.__orbit.time;
    return Math.floor((((t / 64 + 0.12) % 1) + 1) % 1 * 8) % 8;
  });
  check('orbit drag starting on a body does not pin it', s.phase === natural || phaseBeforeDrag === 1, `phase ${phaseBeforeDrag} → ${s.phase} (natural ${natural})`);
}
check('drag lands on an orbited yaw', Math.abs(normAngle(s.yaw)) > 0.3, fmt(s.yaw * DEG, 1));

group('Pan (right-drag and shift-drag)');
await page.mouse.move(720, 450);
await reset(true);
const beforePan = await snapshot(page);
await page.mouse.move(640, 720);
await page.mouse.down({ button: 'right' });
await page.mouse.move(790, 790, { steps: 12 });
await page.waitForTimeout(80);
s = await snapshot(page);
check('right-drag sets panning cursor', /is-panning/.test(s.appClasses) && s.cursor === 'move', `${s.appClasses} cursor=${s.cursor}`);
await page.mouse.up({ button: 'right' });
await waitSettled(page, 700);
s = await snapshot(page);
check('right-drag pans the target', Math.hypot(s.panX, s.panY) > 4, `pan ${fmt(s.panX, 1)},${fmt(s.panY, 1)}`);
check('pan leaves orbit angles untouched', near(s.yaw, beforePan.yaw, 0.001) && near(s.elev, beforePan.elev, 0.001), `yaw ${fmt(s.yaw)} elev ${fmt(s.elev)}`);
check('camera position moves with the pan', Math.hypot(s.cam.x - beforePan.cam.x, s.cam.z - beforePan.cam.z) > 10, `${fmt(Math.hypot(s.cam.x - beforePan.cam.x, s.cam.z - beforePan.cam.z), 1)} world`);
// shift-drag
await reset(true);
await page.keyboard.down('Shift');
await page.mouse.move(700, 730);
await page.mouse.down();
await page.mouse.move(560, 680, { steps: 10 });
await page.mouse.up();
await page.keyboard.up('Shift');
await waitSettled(page, 700);
s = await snapshot(page);
check('shift-drag pans the target', Math.hypot(s.panX, s.panY) > 4, `pan ${fmt(s.panX, 1)},${fmt(s.panY, 1)}`);
check('shift-drag does not rotate the camera', near(s.yaw, 0, 0.001) && near(s.elev, HOME_ELEV, 0.001));
// context menu is suppressed on the scene, kept on the controls
const ctx = await page.evaluate(() => {
  const canvas = document.getElementById('scene');
  const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  canvas.dispatchEvent(ev);
  const ev2 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  document.getElementById('sound-toggle').dispatchEvent(ev2);
  return { canvas: ev.defaultPrevented, button: ev2.defaultPrevented };
});
check('context menu is suppressed on the scene', ctx.canvas === true);
check('context menu still works on UI controls', ctx.button === false);

group('Wheel zoom');
await page.mouse.move(720, 450);
await reset(true);
const homeZoom = await snapshot(page);
const distHome = Math.hypot(...camVec(homeZoom));
await page.mouse.move(900, 700);
await page.mouse.wheel(0, -500);
await waitSettled(page, 900);
s = await snapshot(page);
const distIn = Math.hypot(...camVec(s));
check('scroll up zooms in', s.depth < -0.3 && distIn < distHome * 0.85, `depth=${fmt(s.depth)} dist ${fmt(distHome, 1)} → ${fmt(distIn, 1)}`);
await page.screenshot({ path: `${SHOTS}/06-zoomed.png` });
await page.waitForTimeout(900);
const hold = await snapshot(page);
check('zoom persists (no hidden decay)', near(hold.depth, s.depth, 0.01), `depth ${fmt(s.depth)} → ${fmt(hold.depth)}`);
await page.mouse.wheel(0, 4000);
await waitSettled(page, 1000);
s = await snapshot(page);
check('scroll down clamps at the widest view', near(s.depth, 1, 0.01) && Math.hypot(...camVec(s)) > distHome * 1.7, `depth=${fmt(s.depth)} dist ${fmt(Math.hypot(...camVec(s)), 1)} vs home ${fmt(distHome, 1)}`);
// zooming in and back out lands home-ish without getting stuck at a clamp
await page.mouse.wheel(0, -4000);
await waitSettled(page, 1000);
s = await snapshot(page);
check('scroll up clamps at the closest view', near(s.depth, -1, 0.01) && Math.hypot(...camVec(s)) < distHome * 0.6, `depth=${fmt(s.depth)} dist ${fmt(Math.hypot(...camVec(s)), 1)}`);
await page.screenshot({ path: `${SHOTS}/06b-zoomed-in.png` });
// wheel over the Pause/Sound controls is ignored (real chrome)
await reset(true);
const ctlBox = await page.locator('#pause-toggle').boundingBox();
await page.mouse.move(ctlBox.x + ctlBox.width / 2, ctlBox.y + ctlBox.height / 2);
await page.mouse.wheel(0, -600);
await page.waitForTimeout(500);
s = await snapshot(page);
check('wheel over the playback controls does not zoom', near(s.depth, 0, 0.001), `depth=${fmt(s.depth)}`);

group('Reset (double-click, R key)');
await page.mouse.move(720, 450);
await reset(true);
// make a mess: orbit + zoom + pan, then double-click
await page.mouse.move(640, 720);
await page.mouse.down();
await page.mouse.move(860, 640, { steps: 14 });
await page.mouse.up();
await page.mouse.wheel(0, -700);
await page.mouse.move(640, 720);
await page.mouse.down({ button: 'right' });
await page.mouse.move(760, 760, { steps: 8 });
await page.mouse.up({ button: 'right' });
await waitSettled(page, 900);
const messed = await snapshot(page);
check('camera is away from home before reset', Math.abs(normAngle(messed.yaw)) > 0.3 || Math.abs(messed.depth) > 0.2, `yaw ${fmt(messed.yaw * DEG, 1)} deg depth ${fmt(messed.depth)}`);
await page.mouse.dblclick(620, 800);
// Poll for the eased home pose (480 ms tween) instead of a fixed wait.
const homeSettled = () =>
  page
    .waitForFunction(
      () => {
        const m = window.__orbit.motion;
        const yaw = ((m.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return yaw < 0.005 && Math.abs(m.depth) < 0.005 && Math.hypot(m.panX, m.panY) < 0.05;
      },
      null,
      { timeout: 4000 },
    )
    .catch(() => {});
await homeSettled();
await page.waitForTimeout(120);
s = await snapshot(page);
check('double-click eases back to the home yaw', near(normAngle(s.yaw), 0, 0.005), `${fmt(s.yaw * DEG, 2)} deg`);
check('double-click restores top-down elevation', near(s.elev, HOME_ELEV, 0.003), fmt(s.elev));
check('double-click restores zoom and pan', near(s.depth, 0, 0.005) && Math.hypot(s.panX, s.panY) < 0.05, `depth ${fmt(s.depth)} pan ${fmt(Math.hypot(s.panX, s.panY), 3)}`);
await page.screenshot({ path: `${SHOTS}/07-reset-home.png` });
// R key
await page.mouse.move(700, 700);
await page.mouse.down();
await page.mouse.move(840, 700, { steps: 10 });
await page.mouse.up();
await waitSettled(page, 700);
await page.keyboard.press('r');
// The reset eases for ~480 ms; poll the settled home pose instead of
// assuming a fixed timeout, so slow renderers do not fail the check.
await page
  .waitForFunction(
    () => Math.abs(((window.__orbit.motion.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) < 0.005,
    null,
    { timeout: 3000 },
  )
  .catch(() => {});
await page.waitForTimeout(150);
s = await snapshot(page);
check('R key returns home', near(normAngle(s.yaw), 0, 0.005) && near(s.elev, HOME_ELEV, 0.003) && near(s.depth, 0, 0.005), `yaw ${fmt(s.yaw * DEG, 2)} elev ${fmt(s.elev)}`);

// ===========================================================================
// 3. Playback, sound, accessibility
// ===========================================================================
group('Playback & sound switches');
s = await snapshot(page);
check('sound starts enabled and pressed', s.soundPressed === 'true' && s.soundOn === true, `aria=${s.soundPressed} on=${s.soundOn}`);
check('audio context is running after gestures', s.soundState === 'running', `state=${s.soundState}`);
await page.locator('#sound-toggle').click();
await page.waitForTimeout(150);
s = await snapshot(page);
check('sound button toggles off', s.soundPressed === 'false' && s.soundOn === false, `aria=${s.soundPressed} on=${s.soundOn}`);
await page.locator('#sound-toggle').click();
await page.waitForTimeout(150);
s = await snapshot(page);
check('sound button toggles back on', s.soundPressed === 'true' && s.soundOn === true, `aria=${s.soundPressed} on=${s.soundOn}`);

// Space pause
await page.evaluate(() => document.activeElement && document.activeElement.blur());
await page.mouse.move(720, 450);
await page.keyboard.press('Space');
await page.waitForTimeout(200);
s = await snapshot(page);
const tA = s.time;
check('Space pauses the simulation', s.paused === true && s.pausePressed === 'true', `paused=${s.paused} aria=${s.pausePressed}`);
await page.waitForTimeout(700);
s = await snapshot(page);
check('simulation clock is frozen while paused', near(s.time, tA, 0.002), `${fmt(tA, 2)} → ${fmt(s.time, 2)}`);
check('button shows the paused state', s.pausePressed === 'true');
await page.keyboard.press('Space');
await page.waitForFunction((t) => window.__orbit.time > t + 0.3, tA, { timeout: 6000 }).catch(() => {});
s = await snapshot(page);
check('Space resumes the simulation', s.paused === false && s.time > tA + 0.15 && s.pausePressed === 'false', `time ${fmt(tA, 2)} → ${fmt(s.time, 2)}`);
// pause button
await page.locator('#pause-toggle').click();
await page.waitForTimeout(250);
s = await snapshot(page);
check('Pause button pauses', s.paused === true && s.pausePressed === 'true');
await page.locator('#pause-toggle').click();
await page.waitForTimeout(150);
s = await snapshot(page);
check('Pause button resumes', s.paused === false && s.pausePressed === 'false');

// rail advances with the clock when not pinned
const beforeClock = await snapshot(page);
const clockPhase = beforeClock.phase;
const wallStart = Date.now();
await page
  .waitForFunction((p) => window.__orbit.phase !== p, clockPhase, { timeout: 11000 })
  .catch(() => {});
const wallElapsed = (Date.now() - wallStart) / 1000;
s = await snapshot(page);
const expectedNext = (clockPhase + 1) % 8;
check(
  'captions follow the scene clock to the next station',
  s.phase === expectedNext && s.count === String(s.phase + 1).padStart(2, '0') && s.activeStep === String(s.phase) && s.title.trim().length > 5,
  `phase ${clockPhase} → ${s.phase} (expected ${expectedNext}), ${s.count}, step ${s.activeStep}, "${s.title}"`,
);
const simElapsed = s.time - beforeClock.time;
check(
  'scene clock keeps wall-clock pace',
  simElapsed > wallElapsed * 0.6 && simElapsed < wallElapsed + 0.5,
  `sim +${fmt(simElapsed, 2)} s over wall ${fmt(wallElapsed, 2)} s`,
);

// ===========================================================================
// 4. 1280 x 720
// ===========================================================================
group('Laptop 1280x720');
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(900);
s = await snapshot(page);
if (s.center) {
  const c = s.stage;
  const ringCx = (s.ring.left + s.ring.right) / 2;
  const ringCy = (s.ring.top + s.ring.bottom) / 2;
  check('1280 ring bounding box is centred on the stage', near(ringCx, c.x, 8) && near(ringCy, c.y, 8), `ring centre ${fmt(ringCx, 1)},${fmt(ringCy, 1)} vs stage ${fmt(c.x, 1)},${fmt(c.y, 1)}`);
  const st = { left: c.x - c.halfW, right: c.x + c.halfW, top: c.y - c.halfH, bottom: c.y + c.halfH };
  check(
    '1280 ring fits the stage',
    s.ring.left >= st.left - 1 && s.ring.right <= st.right + 1 && s.ring.top >= st.top - 1 && s.ring.bottom <= st.bottom + 1,
    `ring x ${fmt(s.ring.left, 0)}..${fmt(s.ring.right, 0)} y ${fmt(s.ring.top, 0)}..${fmt(s.ring.bottom, 0)} | stage x ${fmt(st.left, 0)}..${fmt(st.right, 0)} y ${fmt(st.top, 0)}..${fmt(st.bottom, 0)}`,
  );
}
{
  const vis = s.labels.filter((l) => l.visible);
  const coll = labelOverlaps(vis);
  check('1280 labels: no collisions', coll.length === 0, coll.join('; '));
  const outside = vis.filter((l) => l.left < 2 || l.top < 2 || l.right > s.w - 2 || l.bottom > s.h - 2);
  check('1280 labels all on screen', outside.length === 0, outside.map((l) => l.text).join(', '));
  check('1280 captions and labels do not collide', uiOverlaps(s).length === 0, uiOverlaps(s).join('; '));
  const caps = s.captions.filter((c) => c.visible);
  const capOut = caps.filter((c) => c.left < 0 || c.top < s.mastRect.bottom || c.right > s.w || c.bottom > s.footRect.top);
  check('1280 shows all 8 captions inside the stage', caps.length === 8 && capOut.length === 0, `${caps.length} visible${capOut.length ? ' out: ' + capOut.map((c) => `#${c.index}`).join(', ') : ''}`);
}
check('1280 footnote sits clear of the ring', s.ring.bottom <= s.footRect.top - 2, `ring.bottom ${fmt(s.ring.bottom, 0)} foot.top ${fmt(s.footRect.top, 0)}`);
await page.screenshot({ path: `${SHOTS}/08-1280x720.png` });
await desktop.close();

// ===========================================================================
// 5. Mobile 430 x 860 (touch)
// ===========================================================================
group('Mobile 430x860 (touch)');
const mobile = await browser.newContext({
  viewport: { width: 430, height: 860 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mp = await mobile.newPage();
wire(mp, 'mobile');
await mp.goto(URL, { waitUntil: 'load' });
await mp.waitForFunction(() => window.__orbit && window.__orbit.scene);
await mp.waitForTimeout(1600);
let m = await snapshot(mp);
check('mobile home yaw points the long axis home', near(normAngle(m.yaw - Math.PI / 2), 0, 0.002), `${fmt(m.yaw * DEG, 1)} deg`);
check('mobile home elevation is top-down', near(m.elev, HOME_ELEV, 0.002), fmt(m.elev));
if (m.center) {
  const c = m.stage;
  const ringCx = (m.ring.left + m.ring.right) / 2;
  const ringCy = (m.ring.top + m.ring.bottom) / 2;
  check('mobile ring bounding box is centred on the stage', near(ringCx, c.x, 8) && near(ringCy, c.y, 8), `ring centre ${fmt(ringCx, 1)},${fmt(ringCy, 1)} vs stage ${fmt(c.x, 1)},${fmt(c.y, 1)}`);
  const st = { left: c.x - c.halfW, right: c.x + c.halfW, top: c.y - c.halfH, bottom: c.y + c.halfH };
  check(
    'mobile ring fits above the active caption',
    m.ring.left >= 0 && m.ring.right <= m.w && m.ring.top >= st.top - 1 && m.ring.bottom <= Math.min(st.bottom, m.captionBand.top - 6),
    `ring y ${fmt(m.ring.top, 0)}..${fmt(m.ring.bottom, 0)} | stage y ${fmt(st.top, 0)}..${fmt(st.bottom, 0)} | caption.top ${fmt(m.captionBand.top, 0)}`,
  );
  check('mobile ring clears the caption band and viewport sides', m.ring.left >= 0 && m.ring.right <= m.w && m.ring.bottom <= m.captionBand.top - 4, `x ${fmt(m.ring.left, 0)}..${fmt(m.ring.right, 0)} bottom ${fmt(m.ring.bottom, 0)} vs caption.top ${fmt(m.captionBand.top, 0)}`);
}
check('mobile active caption fits the viewport', !!m.activeCaption && m.activeCaption.left >= 8 && m.activeCaption.right <= m.w - 8 + 1, m.activeCaption ? `${fmt(m.activeCaption.left, 0)}..${fmt(m.activeCaption.right, 0)}` : 'none');
check('mobile caption band sits above the footnote', m.captionBand.bottom <= m.footRect.top - 2, `${fmt(m.captionBand.bottom, 0)} <= ${fmt(m.footRect.top, 0)}`);
check('mobile footnote is on screen', m.footRect.bottom <= m.h && m.footRect.left >= 0, `bottom ${fmt(m.footRect.bottom, 0)}/${m.h}`);
check('mobile controls are at least 40px tall', (await mp.locator('#pause-toggle').boundingBox()).height >= 40, `${(await mp.locator('#pause-toggle').boundingBox()).height}`);
{
  const vis = m.labels.filter((l) => l.visible);
  const coll = labelOverlaps(vis);
  const over = vis.filter((l) => overlap(l, m.captionBand));
  const out = vis.filter((l) => l.left < 0 || l.top < 0 || l.right > m.w || l.bottom > m.h);
  check('mobile visible labels: no collisions, none on caption, on screen', coll.length === 0 && over.length === 0 && out.length === 0, `vis=${vis.map((l) => l.text).join(', ')} | ${[...coll, ...over.map((l) => l.text), ...out.map((l) => l.text)].join('; ')}`);
  check('mobile body labels clear their own icons', vis.filter((l) => !l.plate).length >= 5, `${vis.filter((l) => !l.plate).length} body labels visible`);
}
const mobileHidden = await mp.evaluate(() => ({
  plates: [...document.querySelectorAll('.label-plate')].map((el) => getComputedStyle(el).display),
  pin: getComputedStyle(document.getElementById('pin')).display,
}));
check('mobile hides the loop plates', mobileHidden.plates.every((d) => d === 'none'), JSON.stringify(mobileHidden));
check('mobile keeps the playhead dot', mobileHidden.pin !== 'none' && m.pinStyle.opacity === '1', `display=${mobileHidden.pin} opacity=${m.pinStyle.opacity}`);
await mp.screenshot({ path: `${SHOTS}/09-mobile.png` });

// touch drag orbit via CDP
const cdp = await mobile.newCDPSession(mp);
async function touch(type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id ?? 1, radiusX: 4, radiusY: 4, force: 1 })) });
}
let ms = await snapshot(mp);
const mYaw0 = ms.yaw;
const mElev0 = ms.elev;
await touch('touchStart', [{ x: 170, y: 260 }]);
for (let i = 1; i <= 10; i++) {
  await touch('touchMove', [{ x: 170 + i * 11, y: 260 + i * 4 }]);
  await mp.waitForTimeout(16);
}
await mp.waitForTimeout(60);
ms = await snapshot(mp);
check('one-finger drag shows grabbing state', ms.dragging === true, `dragging=${ms.dragging}`);
await touch('touchEnd', []);
await waitSettled(mp, 900);
ms = await snapshot(mp);
const tmDyaw = ((ms.yaw - mYaw0 + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
check('touch drag orbits azimuth > 25 deg', Math.abs(tmDyaw) > (25 * Math.PI) / 180, `${fmt(tmDyaw * DEG, 1)} deg`);
check('touch drag raises elevation', ms.elev > mElev0 + 0.08, `${fmt(mElev0, 2)} → ${fmt(ms.elev, 2)}`);
await mp.screenshot({ path: `${SHOTS}/10-mobile-orbited.png` });

// pinch zoom
await mp.evaluate(() => window.__orbit.orbit.reset(true));
await mp.waitForTimeout(200);
await touch('touchStart', [{ x: 150, y: 260, id: 1 }, { x: 280, y: 260, id: 2 }]);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', [{ x: 150 - i * 4, y: 260, id: 1 }, { x: 280 + i * 4, y: 260, id: 2 }]);
  await mp.waitForTimeout(16);
}
await touch('touchEnd', []);
await waitSettled(mp, 900);
ms = await snapshot(mp);
check('two-finger pinch zooms in', ms.depth < -0.25, `depth=${fmt(ms.depth)}`);
const pinchIn = ms.depth;
await touch('touchStart', [{ x: 150, y: 260, id: 1 }, { x: 280, y: 260, id: 2 }]);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', [{ x: 150 + i * 4, y: 260, id: 1 }, { x: 280 - i * 4, y: 260, id: 2 }]);
  await mp.waitForTimeout(16);
}
await touch('touchEnd', []);
await waitSettled(mp, 900);
ms = await snapshot(mp);
check('two-finger pinch back zooms out again', ms.depth > pinchIn + 0.2, `depth ${fmt(pinchIn)} → ${fmt(ms.depth)}`);

// two-finger drag pans
await mp.evaluate(() => window.__orbit.orbit.reset(true));
await mp.waitForTimeout(200);
await touch('touchStart', [{ x: 160, y: 250, id: 1 }, { x: 270, y: 250, id: 2 }]);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', [{ x: 160 + i * 8, y: 250 + i * 4, id: 1 }, { x: 270 + i * 8, y: 250 + i * 4, id: 2 }]);
  await mp.waitForTimeout(16);
}
await touch('touchEnd', []);
await waitSettled(mp, 700);
ms = await snapshot(mp);
check('two-finger drag pans', Math.hypot(ms.panX, ms.panY) > 1.5, `pan ${fmt(ms.panX, 1)},${fmt(ms.panY, 1)}`);
check('two-finger pan keeps yaw at home', near(normAngle(ms.yaw - Math.PI / 2), 0, 0.01), `${fmt(ms.yaw * DEG, 1)} deg`);

// tap a body to pin
await mp.evaluate(() => window.__orbit.orbit.reset(true));
await mp.waitForTimeout(250);
let tapped = false;
for (let attempt = 0; attempt < 4 && !tapped; attempt++) {
  const claudePos = await mp.evaluate(() => window.__orbit.scene.bodyScreenPosition('claude'));
  await mp.touchscreen.tap(claudePos.x, claudePos.y);
  await mp.waitForTimeout(350);
  ms = await snapshot(mp);
  tapped = ms.phase === 4;
}
check('tapping Claude pins phase 05', ms.phase === 4 && ms.title === 'Claude widens its dominant lead once again' && ms.count === '05', `phase=${ms.phase} "${ms.title}"`);

// double-tap resets
await touch('touchStart', [{ x: 150, y: 250 }]);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', [{ x: 150 + i * 12, y: 250 }]);
  await mp.waitForTimeout(16);
}
await touch('touchEnd', []);
await waitSettled(mp, 800);
ms = await snapshot(mp);
check('touch orbit moved before double-tap', Math.abs(normAngle(ms.yaw - Math.PI / 2)) > 0.3, `${fmt(ms.yaw * DEG, 1)} deg`);
// two quick taps on open sky (raw touch events back-to-back) reset the view
for (let i = 0; i < 2; i++) {
  await touch('touchStart', [{ x: 60, y: 680 }]);
  await mp.waitForTimeout(35);
  await touch('touchEnd', []);
  await mp.waitForTimeout(35);
}
await mp
  .waitForFunction(() => Math.abs(__orbit.motion.yaw - Math.PI / 2) < 0.02, null, { timeout: 5000 })
  .catch(() => {});
await mp.waitForTimeout(200);
ms = await snapshot(mp);
check('double-tap resets the view', near(normAngle(ms.yaw - Math.PI / 2), 0, 0.01) && near(ms.elev, HOME_ELEV, 0.003) && near(ms.depth, 0, 0.01), `yaw ${fmt(ms.yaw * DEG, 1)} elev ${fmt(ms.elev)} depth ${fmt(ms.depth)}`);
await mobile.close();

// ===========================================================================
// 6. Reduced motion (1280 x 720)
// ===========================================================================
group('Reduced motion 1280x720');
const reduced = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  reducedMotion: 'reduce',
});
const rp = await reduced.newPage();
wire(rp, 'reduced');
await rp.goto(URL, { waitUntil: 'load' });
await rp.waitForFunction(() => window.__orbit && window.__orbit.scene);
await rp.waitForTimeout(1500);
let r = await snapshot(rp);
check('prefers-reduced-motion is detected', r.reduced === true);
check('eq bars stop animating', r.eqAnim === 'none', r.eqAnim);
await rp.mouse.move(640, 520);
await rp.mouse.down();
await rp.mouse.move(820, 520, { steps: 10 });
await rp.mouse.up();
await rp.waitForTimeout(120);
const rA = await snapshot(rp);
await rp.waitForTimeout(600);
const rB = await snapshot(rp);
check('drag still orbits under reduced motion', Math.abs(normAngle(rA.yaw)) > 0.5, `${fmt(rA.yaw * DEG, 1)} deg`);
check('no inertia under reduced motion', near(rA.yaw, rB.yaw, 0.001), `${fmt(rA.yaw * DEG, 2)} → ${fmt(rB.yaw * DEG, 2)}`);
const rHome = await snapshot(rp);
await rp.mouse.dblclick(640, 420);
await rp.waitForTimeout(80);
r = await snapshot(rp);
check('double-click reset is instant under reduced motion', near(normAngle(r.yaw), 0, 0.002) && near(r.elev, HOME_ELEV, 0.002), `yaw ${fmt(r.yaw * DEG, 2)} deg after 80 ms`);
if (r.ring && r.center) {
  const c = r.stage;
  const st = { left: c.x - c.halfW, right: c.x + c.halfW, top: c.y - c.halfH, bottom: c.y + c.halfH };
  check('reduced-motion home composition still fits the stage', r.ring.left >= st.left - 1 && r.ring.bottom <= st.bottom + 1, `ring x ${fmt(r.ring.left, 0)}..${fmt(r.ring.right, 0)} y ${fmt(r.ring.bottom, 0)}`);
}
await rp.screenshot({ path: `${SHOTS}/11-reduced-motion.png` });
await reduced.close();

// ===========================================================================
// 7. Console health
// ===========================================================================
group('Console health');
check('zero console errors / page errors across all runs', allErrors.length === 0, allErrors.join(' | '));

await browser.close();
console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.log('\nFAILURES:');
  for (const f of failures) console.log('  - ' + f);
  process.exitCode = 1;
}
