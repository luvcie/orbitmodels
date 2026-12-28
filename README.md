# ORBITMODELS

**Live Observatory:** [luvcie.github.io/orbitmodels](https://luvcie.github.io/orbitmodels/)

An interactive 3D space observatory of the AI model race with two complementary
views: the viral **Cycle** hype-cycle meme orrery and a **2012-2026 Helix**
historical time machine across **12 frontier labs** and **48 source-cited
milestones**.

Built with Bun, Vite 8, TypeScript, and Three.js. Every starfield, orbital
ribbon, 3D lab emblem, and dark ambient synth voice is generated procedurally
at runtime with zero external media dependencies.

---

## Two Modes

### 1. Cycle Mode (Meme Orrery)

A faithful 3D orbital realization of the three-cycle AI model race diagram:

- **Inner GPT / Claude Ring (24s orbit):** OpenAI and Anthropic orbit a
  luminous golden solar core across the four inner hype-cycle stations. A
  draggable red **"You are here"** pin sits in the bottom-right corner so you
  can drop it onto the 3D orbital plane and share the exact coordinates via URL
  hash (`#pin=x,z`).
- **Middle Gemini Revolution Ring (44s orbit):** Google Gemini orbits clockwise
  across all four stations, flaring bright on release and dimming between
  cycles.
- **Outer Eccentric DeepSeek Comet (68s orbit):** The DeepSeek whale sweeps a
  long asymmetric outer ellipse with curved blue plasma trails from "DeepSeek
  reclaims the throne!" to "DeepSeek is garbage!".
- **Grok Observation Satellite:** Station-keeping overhead with solar arrays
  and a parabolic dish that tracks the nearest passing model.
- **Qwen Asteroid Belt:** A diagonal stream of 260 tumbling 3D rocky asteroids
  spanning seven Qwen weight tiers (`0.5B`, `7B`, `27B`, `32B`, `72B`, `235B`,
  `397B`).

### 2. Helix Mode (2012-2026 Time Machine)

Press `H` or click **Helix** in the top-right switcher to enter a chronological
3D observatory spanning AlexNet (2012) through late 2026 across **12 commercial
frontier labs** (OpenAI, Anthropic, Google DeepMind, Meta AI, DeepSeek, Alibaba
Qwen, xAI, Moonshot Kimi, MiniMax, Z.ai GLM, Mistral AI, NVIDIA) plus academic
**Foundations** milestones:

- **Present vs. Full Helix Views:**
  - **Present** projects the active frontier at any chosen date onto a clean
    top-down orbital plane around the golden Frontier Core. Closer to the core
    means closer to the leading score.
  - **Full Helix** lifts the entire 2012-2026 history into a 3D corkscrew
    trajectory so you can orbit the vertical ascent of each lab over time.
- **Intelligence, Cost / Intelligence, and Open Weights Lenses:**
  - **Intelligence** orders labs by capability score on the Intelligence Index.
  - **Cost / Intelligence** re-orbits models by dollars per intelligence point
    using 3:1 blended API pricing (`$/1M`) or verified Artificial Analysis task
    cost (`$/task`), exposing how open-weights and efficiency releases compress
    frontier inference cost.
  - **Open Weights** hides closed cloud models and ranks disclosed open-weight
    releases by parameters per Intelligence point (`B/pt`), with a `Total`
    (VRAM footprint) vs. `Active` (sparse MoE compute) toggle.
- **Timeline Scrubber & Frontier Chart:** Scrub continuously across 48
  milestones, hit Play (`1x` / speed toggle) to watch labs enter and leapfrog,
  compare the overall frontier curve against the open-weights frontier curve,
  and click any lab pill to inspect or solo its trajectory.
- **Deep-Link URLs:** Use the link button in the top-right controls (or share
  URL hashes such as `#helix` and `#pin=x,z`) to copy a direct link to the
  current view, date, lens, and selected milestone.

---

## Methodology & Data Sources

All 48 milestones live in [`src/data/releases.ts`](src/data/releases.ts):

- **Capability Scale:** Scores are aligned to the **Artificial Analysis
  Intelligence Index v5.1** scale. Contemporary benchmarked releases are tagged
  `AA v5.1`; historical pre-benchmark milestones (2012 through early 2026
  cross-walks) are explicitly tagged `Normalized est.` in both the dataset and
  the model inspector card.
- **Pricing Basis:** API cost uses a **3:1 input-to-output blended USD per 1M
  tokens** figure (`blendedPricePerM`) for commercial API models, and `null`
  for academic foundation papers. Cost-efficiency orbits rank models by
  `blendedPricePerM / index`.
- **Source Citations:** Every release entry includes verified permanent
  permalinks (NeurIPS, Nature, and arXiv papers, official lab release posts,
  Hugging Face model repositories, Epoch AI datasets, and Artificial Analysis
  model pages). Click any node in Helix mode to open its inspection card and
  source links.

---

## Controls & Shortcuts

| Input | Action |
| --- | --- |
| **Left-drag** (or 1-finger drag) | Orbit freely in 3D azimuth and elevation (8 deg horizon to 85 deg top-down) |
| **Right-drag / Shift-drag** (or 2-finger drag) | Pan across the orbital plane |
| **Scroll wheel / Pinch** | Zoom smoothly with perspective-scaled 3D typography |
| **Double-click / Double-tap / `R`** | Smoothly reset camera to the current mode's home pose |
| **`H`** | Toggle between **Cycle** mode and **Helix** mode |
| **`Space`** (or pause button) | Pause or resume orbital motion / playback |
| **`Left` / `Right` arrows** | Step backward or forward through milestones in Helix mode |
| **`?`** (or `?` button) | Open or close the methodology, sources, and shortcuts popover |
| **`Escape`** | Clear active selection / solo filter or close open cards |
| **Copy Link button** | Copy a shareable deep link to the current mode and view state |
| **Sound button** | Toggle the live procedural dark space Web Audio soundtrack |
| **Drag "You are here"** (Cycle mode) | Drop the 3D red map pin onto the orbital plane (`#pin=x,z`); double-click to reset |

---

## Run & Verify

```sh
bun install
bun run dev        # local dev server on http://localhost:5173
bun run build      # TypeScript check + Vite 8 production build in dist/
bun run preview    # serve dist/ on http://127.0.0.1:4173
bun run gen        # regenerate vector emblem geometry from simple-icons
```

### Automated Verification

```sh
bun run build
bun run preview &
bun run verify
```

`scripts/verify.mjs` drives the production bundle in headless Chromium via
Playwright across desktop (`1440x900`, `1280x720`) and mobile viewports,
checking Cycle mode labels, zero label collisions, orbit/tilt/zoom scaling,
Helix mode views, lenses, timeline scrubbing, audio startup, and saving fresh
screenshots to `shots/`.

---

## Contributing Data PRs

Missing a landmark release, updated API price, or newly published benchmark
score? Data PRs to [`src/data/releases.ts`](src/data/releases.ts) are welcome!

When adding or updating a milestone:

1. Provide the exact ISO release date (`YYYY-MM-DD`) and lab ID.
2. Tag `indexBasis` honestly (`'AA v5.1'` for directly scored Artificial
   Analysis v5.1 entries, `'Normalized est.'` for cross-walked historical
   estimates).
3. Include 3:1 blended pricing (`blendedPricePerM`) where publicly listed, or
   `null` for non-API papers.
4. Attach at least one permanent, verifiable source permalink (paper, official
   announcement, Hugging Face repo, Epoch AI entry, or AA model page).
5. Run `bun run build` to verify TypeScript types before opening your PR.
