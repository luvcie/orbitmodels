# Orbitmodels

An interactive observatory of the AI model race: DeepSeek, Gemini, Claude, GPT,
Qwen (and its asteroid belt) and a Grok satellite, all slowly orbiting a central
"rotation" core while the eight phases of the race are written straight onto
the diagram as plain text next to the planet each one is about.

Built with Bun, Vite, TypeScript and Three.js. No images or audio files: every
icon, star, ring and sound is drawn or synthesised at runtime.

## Run

```sh
bun install
bun run dev        # http://localhost:5173
bun run build      # type-check + production bundle in dist/
bun run preview    # serve the production build on http://localhost:4173
```

## Controls

- **Drag** (left mouse / one finger) - orbits the camera around the system:
  horizontal drag turns the azimuth all the way round, vertical drag tilts the
  elevation between a near-horizon view (~8°) and almost straight down (~83°).
  A flick coasts on briefly; the fling is capped so it never whirls away.
- **Right-drag** or **Shift-drag** - pans the view across the orbital plane.
  On touch, drag with two fingers.
- **Wheel / pinch** - zooms in and out, clamped so the system stays reachable.
- **Double-click / double-tap / `R`** - eases back to the top-down home view.
- **Click a model or a station caption** - pins that station for 8 seconds
  and swings the red playhead dot on the ring to it. On narrow screens the
  eight station numbers under the active caption select a station.
- **Hover a model** - shows its name and a one-line verdict.
- **Space** or the **Pause** button - pauses / resumes the orbit and the clock.
- **Sound** button - toggles the generative ambient soundtrack. Browsers only
  allow audio after a gesture, so it starts on the first click or key press.
- `prefers-reduced-motion` is respected: inertia and glides stop, resets are
  instant and the orbit runs slower.

## How it fits together

| File | Role |
| --- | --- |
| `src/orbitSystem.ts` | Pure orbital mechanics and phase copy: geometry constants, the eight phases, body positions and the off-axis camera pose as functions of time. |
| `src/motion.ts` | Shared camera state (orbit angles, zoom depth, pan, pointer position, pause, reduced-motion). |
| `src/orbit.ts` | Input controller: orbit drag with bounded inertia, right/shift-drag and two-finger pan, wheel and pinch zoom, double-click/tap/`R` reset, touch pinch. |
| `src/scene.ts` | Three.js world: starfields, the rotation core, icon sprites with 3D spin frames (GPT uses the OpenAI mark and shares the Rotation ring with Claude), rings with arrowheads, the Qwen asteroid belt, the Grok satellite, label layout, the red playhead dot, hover picking. All eight station captions are plain text attached to their planets on desktop and orbit with them; the Qwen Asteroid Belt carries seven models from 0.5B to 397B (0.5B, 7B, 32B, 72B, 110B, 235B, 397B) with their sizes written beside each icon; narrow screens (1100px and below) collapse to one active caption plus an index. Camera framing uses a `setViewOffset` lens shift to centre the orbit in the free stage between masthead and footnote. |
| `src/audio.ts` | Live Web Audio soundscape: sub drones below 180 Hz, a dark breathing pad, brown-noise rumble and wind, rare sonar pulses, all through a long dark reverb. |
| `src/main.ts` | Wires the UI: station captions and index, pinned phase, tooltip, Pause/Sound switches, debug hook on `window.__orbit`. |
| `src/style.css` | "Observatory plate" chrome: Bricolage Grotesque Variable for headings, JetBrains Mono for labels and data, hairline rules, square plates, with portrait and narrow-screen layouts. |
| `src/generated/icons.json` | Simple Icons paths, produced by `bun run gen` (`src/gen/build.mjs`). |

The portrait layout flips the home azimuth 90° and uses a tall stage between
the masthead and the active caption at the bottom; the decorative loop plates
are hidden there, and body labels stay clear of their icons. Fog density scales
with viewing distance so zooming never washes the scene out.

## Verification

`scripts/verify.mjs` is an assertion suite (136 checks, non-zero exit on any
failure) driving the production build in Chromium through Playwright. It checks:

- desktop 1440×900 home framing: ring inside the free stage, all eight captions
  on screen beside their planets, no caption or label collisions, playhead dot
  on the ring, loaded fonts;
- hover tooltips and click-to-pin for bodies, caption clicks, and captions
  orbiting with their planets;
- real orbit drag (azimuth > 25°, elevation clamps at both limits, a restable
  intermediate tilt), bounded inertia, and that a drag starting on a body never
  pins it;
- right-drag and Shift-drag pan, suppressed context menu, wheel zoom clamps and
  persistence, double-click and `R` reset;
- Pause (Space and button) freezing the clock, Sound toggle and audio running;
- 1280×720, portrait 430×860 with CDP touch orbit / pinch / two-finger pan /
  tap-to-pin / double-tap reset, and reduced motion;
- zero console or page errors throughout.

Screenshots land in `shots/`.

```sh
bun run build
bun run preview &          # serves http://127.0.0.1:4173
bun run verify
```

Override the targets with `URL=...` and `CHROMIUM_PATH=...` if your Chromium
lives somewhere else.
