# Orbitmodels

An interactive 3D space visualization of the AI model race, faithfully built
around the three-cycle meme diagram:

- **Inner GPT/Claude ring (24s orbit):** GPT (OpenAI) and Claude orbit a
  luminous golden solar core across the four inner stations, with the draggable
  red "You are here" map pin docked at the bottom-right so you can mark where
  we currently are in the cycle.
- **Middle Revolution ring (44s orbit):** Gemini orbits clockwise across all
  four Google/Gemini stages, blazing bright on launch and dimming as it gets
  ignored.
- **Outer eccentric DeepSeek orbit (68s orbit):** The DeepSeek whale comet
  sweeps an asymmetric outer ellipse with curved blue plasma trails, from
  "DeepSeek reclaims the throne!" to "DeepSeek is garbage!".
- **Grok Observation Satellite:** Station-keeping overhead with the Grok
  slashed-circle emblem, photovoltaic solar wings, and a parabolic radar dish
  that actively tracks the nearest passing model.
- **Qwen Asteroid Belt:** A diagonal cosmic stream of 260 tumbling 3D rocky
  asteroids and all seven growing Qwen weight tiers (`0.5B`, `7B`, `32B`,
  `72B`, `110B`, `235B`, `397B`).

Built with Bun, Vite, TypeScript, and Three.js. Every star, brand emblem,
orbital ribbon, and ambient note is generated at runtime with zero external
image or audio files.

## Run

```sh
bun install
bun run dev        # http://localhost:5173
bun run build      # type-check + production bundle in dist/
bun run preview    # serve dist/ on http://127.0.0.1:4173
```

## Controls

- **Drag** (left mouse / one finger): orbit freely around the system in 3D
  azimuth and elevation (8 deg near-horizon up to 85 deg top-down), with smooth
  bounded inertia.
- **Right-drag** or **Shift-drag** (two fingers on touch): pan across the
  orbital plane.
- **Scroll wheel / pinch**: zoom deeply in or far out; all diagram labels scale
  smoothly with true 3D perspective depth.
- **Double-click / double-tap / `R`**: smoothly reset to the top-down home view.
- **Drag "You are here"** (from the bottom-right corner): drop the red pin
  anywhere onto the 3D orbital plane to mark where the AI race currently stands.
  It stays anchored in 3D space as you orbit/zoom and persists in the URL hash
  (`#pin=x,z`) so you can share it. Drag it back to the bottom-right corner or
  double-click it to reset.
- **Click any model or station**: pin its highlight for 8 seconds and trigger a
  soft harmonic chime.
- **Space** or the top-right pause glyph: pause / resume orbital motion.
- **Sound glyph**: toggle the live generative dark melodic space soundtrack
  (starts on first click or key press).

## Verification

```sh
bun run build
bun run preview &
bun run verify
```

`scripts/verify.mjs` drives the production build in headless Chromium via
Playwright, asserting all 10 meme captions, Grok and Qwen belt labels, zero text
overlaps at 1440x900 and 1280x720, orbit/tilt/zoom text scaling, reset, pause,
Web Audio startup, and mobile layout. Fresh screenshots are saved to `shots/`.
