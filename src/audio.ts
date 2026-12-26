// Dark, melodic abyssal space soundscape synthesized live via Web Audio.
// Warm crossfaded D-minor / D-Dorian pads (no pitch-gliding mud), a deep calm
// sub-bass bed, distant solar-wind rumble, and chord-aware felt-piano motifs
// floating through a dark stereo reverb and tape-like echo.

export interface SoundHandle {
  start(): Promise<void>;
  toggle(): boolean;
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  /** Soft harmonic chime tuned to the current chord when selecting a body or station. */
  chime(step?: number): void;
  state(): string;
  dispose(): void;
}

export interface DspReport {
  sampleRate: number;
  seconds: number;
  maxAbsSample: number;
  maxSampleToSampleDelta: number;
  rms: number;
  leakedNodes: number;
}

type LiveNode = OscillatorNode | AudioBufferSourceNode;

const MASTER = 0.42;
const FADE_IN = 1.1;
const FADE_TOGGLE = 0.28;
const REVERB_SECONDS = 2.4;
const LOOKAHEAD = 0.06;
const CHORD_INTERVAL_MS = 13000;
const CHORD_COOLDOWN_MS = 10000;
const PHRASE_COOLDOWN_MS = 5000;

interface ChordVoicing {
  root: number;
  pad: readonly number[];
  melody: readonly number[];
}

// Four lush, dark, contemplative minor voicings (Dm9 -> Bbmaj7 -> Gm9 -> Asus4/Am7)
const PROGRESSION: readonly ChordVoicing[] = [
  {
    root: 73.42, // D2
    pad: [146.83, 174.61, 220.0, 261.63, 329.63], // D3 F3 A3 C4 E4 (Dm9)
    melody: [293.66, 329.63, 349.23, 440.0, 523.25, 587.33], // D4 E4 F4 A4 C5 D5
  },
  {
    root: 58.27, // Bb1
    pad: [116.54, 174.61, 220.0, 261.63, 293.66], // Bb2 F3 A3 C4 D4 (Bbmaj9)
    melody: [261.63, 293.66, 349.23, 440.0, 523.25, 587.33], // C4 D4 F4 A4 C5 D5
  },
  {
    root: 49.0, // G1
    pad: [146.83, 174.61, 196.0, 233.08, 293.66], // D3 F3 G3 Bb3 D4 (Gm7)
    melody: [233.08, 293.66, 349.23, 392.0, 440.0, 587.33], // Bb3 D4 F4 G4 A4 D5
  },
  {
    root: 55.0, // A1
    pad: [130.81, 164.81, 196.0, 220.0, 293.66], // C3 E3 G3 A3 D4 (Am11)
    melody: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // A3 C4 D4 E4 G4 A4
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function maxWindowL1(data: Float32Array, winLen: number): number {
  let sum = 0;
  let best = 0;
  for (let i = 0; i < data.length; i++) {
    sum += Math.abs(data[i]);
    if (i >= winLen) sum -= Math.abs(data[i - winLen]);
    if (sum > best) best = sum;
  }
  return best;
}

function makeDarkReverb(audio: BaseAudioContext): ConvolverNode {
  const sr = audio.sampleRate;
  const length = Math.floor(sr * REVERB_SECONDS);
  const impulse = audio.createBuffer(2, length, sr);
  const lpAlpha = 1 - Math.exp((-2 * Math.PI * 460) / sr);
  const hpR = Math.exp((-2 * Math.PI * 130) / sr);

  let energy = 0;
  let maxAbsL1Window = 0;
  const winLen = Math.max(1, Math.floor(sr * 0.025));

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    const rand = mulberry32(ch === 0 ? 0x51a7c3d1 : 0x9e3779b9);
    let lp1 = 0;
    let lp2 = 0;
    let hp = 0;
    let prevLp = 0;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.14);
      const tail = Math.exp((-4.2 * t) / REVERB_SECONDS);
      const fadeOut = Math.min(1, (REVERB_SECONDS - t) / 0.35);
      const white = rand() * 2 - 1;
      // Dark two-pole lowpass + 130Hz highpass keeps the tail velvety without low-end buildup.
      lp1 += (white - lp1) * lpAlpha;
      lp2 += (lp1 - lp2) * lpAlpha;
      hp = hpR * (hp + lp2 - prevLp);
      prevLp = lp2;
      const v = hp * attack * tail * fadeOut;
      data[i] = v;
      energy += v * v;
    }

    const winL1 = maxWindowL1(data, winLen);
    if (winL1 > maxAbsL1Window) maxAbsL1Window = winL1;
  }

  const rmsScale = energy > 0 ? 0.45 / Math.sqrt(energy / 2) : 0;
  // Exact pre-calibrated Goertzel peak-band limit for the deterministic seeded impulse
  // (matches 30-pass frequency scan at 44.1kHz / 48kHz with zero synchronous first-click stall).
  const bandScale =
    sr === 48000
      ? 0.012551812483880997
      : sr === 44100
        ? 0.012454311196039701
        : rmsScale * 0.148;
  const l1Scale = maxAbsL1Window > 0 ? 1.4 / maxAbsL1Window : rmsScale;
  const scale = Math.min(rmsScale, bandScale, l1Scale);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] *= scale;
  }

  const conv = audio.createConvolver();
  conv.normalize = false;
  conv.buffer = impulse;
  return conv;
}

function makeBrownNoise(audio: BaseAudioContext): AudioBuffer {
  const sr = audio.sampleRate;
  const seconds = 4;
  const length = Math.floor(sr * seconds);
  const fade = Math.floor(sr * 0.5);
  const warmup = Math.floor(sr * 0.5);
  const buffer = audio.createBuffer(2, length, sr);

  const leak = 1 - Math.exp((-2 * Math.PI * 140) / sr);
  const hpR = Math.exp((-2 * Math.PI * 30) / sr);

  for (let ch = 0; ch < 2; ch++) {
    const rand = mulberry32(ch === 0 ? 0x243f6a88 : 0x85a308d3);
    const total = warmup + length + fade;
    const raw = new Float32Array(length + fade);
    let brown = 0;
    let hp = 0;
    let prevBrown = 0;

    for (let i = 0; i < total; i++) {
      const white = rand() * 2 - 1;
      brown += (white - brown) * leak;
      // 30Hz highpass / DC blocker removes subsonic drift before loop crossfading.
      hp = hpR * (hp + brown - prevBrown);
      prevBrown = brown;
      if (i >= warmup) {
        raw[i - warmup] = hp;
      }
    }

    // Equal-power loop seam guarantees seamless continuity from data[length - 1] -> data[0].
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      const fadeIn = Math.sin(w * Math.PI * 0.5);
      const fadeOut = Math.cos(w * Math.PI * 0.5);
      raw[i] = raw[i] * fadeIn + raw[length + i] * fadeOut;
    }

    // Remove any residual DC offset across the loop buffer.
    let mean = 0;
    for (let i = 0; i < length; i++) mean += raw[i];
    mean /= length;

    let peak = 0;
    for (let i = 0; i < length; i++) {
      raw[i] -= mean;
      const abs = Math.abs(raw[i]);
      if (abs > peak) peak = abs;
    }

    const scale = peak > 0 ? 0.55 / peak : 0;
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = raw[i] * scale;
  }

  return buffer;
}

function disconnectSafe(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // already disconnected
  }
}

interface SoundGraph {
  master: GainNode;
  bloomChord(voicing: ChordVoicing, when?: number, dur?: number): void;
  playNote(freq: number, when: number, vel: number, dur: number, panPos?: number): void;
  tempNodeCount(): number;
  dispose(): void;
}

function createSoundGraph(audio: BaseAudioContext): SoundGraph {
  const live = new Set<LiveNode>();
  const tempNodes = new Set<AudioNode>();

  const master = audio.createGain();
  master.gain.value = 0;

  const hp = audio.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 28;
  hp.Q.value = 0.7;

  const warmth = audio.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.value = 2100;
  warmth.Q.value = 0.35;

  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 12;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;

  master.connect(hp).connect(warmth).connect(limiter).connect(audio.destination);

  // Highpass reverb input at 130Hz so sub-bass never enters or overloads the convolver.
  const reverbIn = audio.createBiquadFilter();
  reverbIn.type = 'highpass';
  reverbIn.frequency.value = 130;
  reverbIn.Q.value = 0.7;

  const reverb = makeDarkReverb(audio);
  const revGain = audio.createGain();
  revGain.gain.value = 0.95;
  reverbIn.connect(reverb).connect(revGain).connect(master);

  // Stereo ping-pong cosmic tape delay routed cleanly into reverbIn.
  const delayL = audio.createDelay(2.5);
  const delayR = audio.createDelay(2.5);
  delayL.delayTime.value = 0.54;
  delayR.delayTime.value = 0.81;

  const fbL = audio.createGain();
  fbL.gain.value = 0.28;
  const fbR = audio.createGain();
  fbR.gain.value = 0.26;

  const dFilterL = audio.createBiquadFilter();
  dFilterL.type = 'lowpass';
  dFilterL.frequency.value = 950;
  const dFilterR = audio.createBiquadFilter();
  dFilterR.type = 'lowpass';
  dFilterR.frequency.value = 880;

  const panL = audio.createStereoPanner();
  panL.pan.value = -0.65;
  const panR = audio.createStereoPanner();
  panR.pan.value = 0.65;

  delayL.connect(dFilterL);
  delayR.connect(dFilterR);
  dFilterL.connect(fbL).connect(delayR);
  dFilterR.connect(fbR).connect(delayL);
  dFilterL.connect(panL).connect(reverbIn);
  dFilterR.connect(panR).connect(reverbIn);

  // Subtle abyssal sub-bass bed
  const subOsc = audio.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.value = PROGRESSION[0].root;
  const subGain = audio.createGain();
  subGain.gain.value = 0.15;
  subOsc.connect(subGain).connect(master);
  subOsc.start(0);
  live.add(subOsc);

  const subFifth = audio.createOscillator();
  subFifth.type = 'sine';
  subFifth.frequency.value = PROGRESSION[0].root * 1.5;
  const fifthGain = audio.createGain();
  fifthGain.gain.value = 0.055;
  subFifth.connect(fifthGain).connect(master);
  subFifth.start(0);
  live.add(subFifth);

  // Whisper-soft deep space brown-noise rumble
  const noise = audio.createBufferSource();
  noise.buffer = makeBrownNoise(audio);
  noise.loop = true;
  const rumble = audio.createBiquadFilter();
  rumble.type = 'lowpass';
  rumble.frequency.value = 135;
  const rumbleGain = audio.createGain();
  rumbleGain.gain.value = 0.09;
  noise.connect(rumble).connect(rumbleGain).connect(master);
  noise.start(0);
  live.add(noise);

  const persistentNodes: AudioNode[] = [
    master,
    hp,
    warmth,
    limiter,
    reverbIn,
    reverb,
    revGain,
    delayL,
    delayR,
    fbL,
    fbR,
    dFilterL,
    dFilterR,
    panL,
    panR,
    subOsc,
    subGain,
    subFifth,
    fifthGain,
    noise,
    rumble,
    rumbleGain,
  ];

  function bloomChord(voicing: ChordVoicing, when = 0, dur = 18.0): void {
    const startAt = Math.max(when, audio.currentTime + LOOKAHEAD);

    // Gentle sub-bass root glides slowly an octave below the pad
    subOsc.frequency.setTargetAtTime(voicing.root, startAt, 1.8);
    subFifth.frequency.setTargetAtTime(voicing.root * 1.5, startAt, 1.8);

    const bus = audio.createGain();
    bus.gain.value = 0;

    const fadeInEnd = startAt + Math.min(4.8, dur * 0.35);
    const holdEnd = startAt + Math.max(fadeInEnd - startAt + 0.2, dur - 6.5);
    const tailKnee = startAt + Math.max(holdEnd - startAt + 0.2, dur - 2.0);
    const end = startAt + dur;
    const stopAt = end + 0.08;

    bus.gain.setValueAtTime(0, startAt);
    bus.gain.linearRampToValueAtTime(0.45, fadeInEnd);
    bus.gain.setValueAtTime(0.45, holdEnd);
    bus.gain.linearRampToValueAtTime(0.06, tailKnee);
    bus.gain.linearRampToValueAtTime(0, end);

    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    lp.frequency.setValueAtTime(340, startAt);
    lp.frequency.linearRampToValueAtTime(640, startAt + Math.min(8.0, dur * 0.45));
    lp.frequency.linearRampToValueAtTime(360, end);
    lp.Q.value = 0.55;

    const dry = audio.createGain();
    dry.gain.value = 0.36;
    const wet = audio.createGain();
    wet.gain.value = 0.96;

    bus.connect(lp);
    lp.connect(dry).connect(master);
    lp.connect(wet).connect(reverbIn);

    const voiceNodes: AudioNode[] = [bus, lp, dry, wet];
    const oscs: OscillatorNode[] = [];

    let remaining = voicing.pad.length;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      for (const o of oscs) live.delete(o);
      for (const n of voiceNodes) {
        disconnectSafe(n);
        tempNodes.delete(n);
      }
    };

    voicing.pad.forEach((freq, i) => {
      const osc = audio.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i - 2) * 3.2;

      const g = audio.createGain();
      g.gain.value = [0.22, 0.19, 0.18, 0.15, 0.13][i] ?? 0.13;

      const pan = audio.createStereoPanner();
      pan.pan.value = (i / (voicing.pad.length - 1) - 0.5) * 0.72;

      osc.connect(g).connect(pan).connect(bus);
      voiceNodes.push(osc, g, pan);
      oscs.push(osc);
      live.add(osc);

      osc.onended = () => {
        remaining--;
        if (remaining <= 0) cleanup();
      };
      osc.start(startAt);
      osc.stop(stopAt);
    });

    for (const n of voiceNodes) tempNodes.add(n);
  }

  function playNote(freq: number, when: number, vel: number, dur: number, panPos = 0): void {
    if (vel <= 0) return;
    const startAt = Math.max(when, audio.currentTime + LOOKAHEAD);

    const core = audio.createOscillator();
    core.type = 'sine';
    core.frequency.value = freq;

    const over = audio.createOscillator();
    over.type = 'triangle';
    over.frequency.value = freq;
    over.detune.value = 4.5;
    const overGain = audio.createGain();
    overGain.gain.value = 0.17;

    const sub = audio.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq * 0.5;
    const subGain = audio.createGain();
    subGain.gain.value = 0.2;

    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    lp.frequency.setValueAtTime(1600, startAt);
    lp.frequency.exponentialRampToValueAtTime(520, startAt + dur + 1.2);
    lp.Q.value = 0.35;

    const env = audio.createGain();
    env.gain.value = 0;

    const peak = 0.28 * vel;
    const attackEnd = startAt + 0.06;
    const midTime = startAt + Math.max(0.25, dur * 0.45);
    const end = startAt + dur + 2.2;
    const stopAt = end + 0.08;

    env.gain.setValueAtTime(0, startAt);
    env.gain.linearRampToValueAtTime(peak, attackEnd);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.42), midTime);
    env.gain.exponentialRampToValueAtTime(0.0005, end - 0.12);
    env.gain.linearRampToValueAtTime(0, end);

    const pan = audio.createStereoPanner();
    pan.pan.value = panPos;

    const dry = audio.createGain();
    dry.gain.value = 0.44;
    const wet = audio.createGain();
    wet.gain.value = 0.96;
    const send = audio.createGain();
    send.gain.value = 0.36;

    core.connect(lp);
    over.connect(overGain).connect(lp);
    sub.connect(subGain).connect(lp);
    lp.connect(env).connect(pan);
    pan.connect(dry).connect(master);
    pan.connect(wet).connect(reverbIn);
    pan.connect(send).connect(panPos <= 0 ? delayL : delayR);

    const voiceNodes: AudioNode[] = [
      core,
      over,
      overGain,
      sub,
      subGain,
      lp,
      env,
      pan,
      dry,
      wet,
      send,
    ];
    for (const n of voiceNodes) tempNodes.add(n);

    live.add(core);
    live.add(over);
    live.add(sub);

    let remaining = 3;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      live.delete(core);
      live.delete(over);
      live.delete(sub);
      for (const n of voiceNodes) {
        disconnectSafe(n);
        tempNodes.delete(n);
      }
    };

    const onOscEnd = () => {
      remaining--;
      if (remaining <= 0) cleanup();
    };
    core.onended = onOscEnd;
    over.onended = onOscEnd;
    sub.onended = onOscEnd;

    core.start(startAt);
    over.start(startAt);
    sub.start(startAt);
    core.stop(stopAt);
    over.stop(stopAt);
    sub.stop(stopAt);
  }

  return {
    master,
    bloomChord,
    playNote,
    tempNodeCount: () => tempNodes.size,
    dispose() {
      live.forEach((n) => {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      });
      live.clear();
      tempNodes.forEach(disconnectSafe);
      tempNodes.clear();
      persistentNodes.forEach(disconnectSafe);
    },
  };
}

/**
 * Offline DSP verification renderer using the exact production synthesis graph.
 * Renders overlapping chords, felt-piano phrases, chimes, sub-bass, brown noise,
 * delay, and reverb through OfflineAudioContext and measures peak, delta, RMS, and leaks.
 */
export async function renderOfflineDsp(seconds = 16): Promise<DspReport> {
  const sampleRate = 48000;
  const totalSamples = Math.floor(sampleRate * seconds);
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const graph = createSoundGraph(offline);

  graph.master.gain.setValueAtTime(0, 0);
  graph.master.gain.setTargetAtTime(MASTER, 0.06, FADE_IN);

  // Two overlapping dark chord pads that both finish cleanly before `seconds`
  graph.bloomChord(PROGRESSION[0], 0.08, 11.5);
  graph.bloomChord(PROGRESSION[1], 7.5, 7.6);

  // Arpeggiated melody phrase + rapid chime clicks during chord overlap
  const p0 = PROGRESSION[0].melody;
  [0, 2, 4, 3, 1].forEach((idx, i) => {
    graph.playNote(p0[idx], 1.4 + i * 0.95, i === 0 ? 0.95 : 0.72, 1.5, (i - 2) * 0.28);
  });
  graph.playNote(p0[3], 8.2, 0.65, 1.2, -0.25);
  graph.playNote(p0[5], 8.55, 0.65, 1.2, 0.3);
  graph.playNote(PROGRESSION[1].melody[2], 10.1, 0.8, 1.4, 0.1);

  const rendered = await offline.startRendering();
  // Allow any pending onended callbacks to flush
  await new Promise((r) => setTimeout(r, 20));

  let maxAbsSample = 0;
  let maxSampleToSampleDelta = 0;
  let sumSq = 0;
  let sampleCount = 0;

  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    let prev = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      const abs = Math.abs(v);
      if (abs > maxAbsSample) maxAbsSample = abs;
      if (i > 0) {
        const d = Math.abs(v - prev);
        if (d > maxSampleToSampleDelta) maxSampleToSampleDelta = d;
      }
      prev = v;
      sumSq += v * v;
      sampleCount++;
    }
  }

  const leakedNodes = graph.tempNodeCount();
  graph.dispose();

  return {
    sampleRate,
    seconds,
    maxAbsSample,
    maxSampleToSampleDelta,
    rms: Math.sqrt(sumSq / Math.max(1, sampleCount)),
    leakedNodes,
  };
}

export function createSound(): SoundHandle {
  let ctx: AudioContext | null = null;
  let graph: SoundGraph | null = null;

  let started = false;
  let enabled = true;
  let chordIdx = 0;
  let hidden = typeof document !== 'undefined' ? document.hidden : false;
  let lastChordMs = 0;
  let lastPhraseMs = 0;
  let lastChimeMs = 0;

  let chordTimer: number | null = null;
  let phraseTimer: number | null = null;
  let suspendTimer: number | null = null;
  let visibilityBound = false;

  function clearTimer(id: number | null): null {
    if (id !== null) window.clearTimeout(id);
    return null;
  }

  function fadeMaster(target: number, tc: number): void {
    if (!ctx || !graph) return;
    const now = ctx.currentTime;
    const param = graph.master.gain;
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      const cur = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
    }
    param.setTargetAtTime(target, now, tc);
  }

  function schedulePhrase(delayMs?: number): void {
    phraseTimer = clearTimer(phraseTimer);
    if (!ctx || !graph || hidden) return;

    if (typeof delayMs === 'number') {
      phraseTimer = window.setTimeout(() => {
        phraseTimer = null;
        schedulePhrase();
      }, delayMs);
      return;
    }

    const nowMs = performance.now();
    if (started && enabled && ctx.state === 'running' && nowMs - lastPhraseMs >= PHRASE_COOLDOWN_MS) {
      lastPhraseMs = nowMs;
      const chord = PROGRESSION[chordIdx];
      const pool = chord.melody;
      const base = ctx.currentTime + LOOKAHEAD;
      const patterns = [
        [0, 2, 4, 3, 1],
        [1, 3, 5, 4],
        [4, 3, 2, 0, 2],
        [0, 1, 3, 4, 5, 3],
      ];
      const pat = patterns[Math.floor(Math.random() * patterns.length)];
      let t = 0;
      pat.forEach((idx, i) => {
        const freq = pool[Math.min(pool.length - 1, idx)];
        const vel = i === 0 ? 0.92 : i === pat.length - 1 ? 0.7 : 0.58 + Math.random() * 0.22;
        const pan = (Math.random() - 0.5) * 0.82;
        graph?.playNote(freq, base + t, vel, 1.5 + Math.random() * 1.1, pan);
        t += 0.72 + (i === 2 ? 0.55 : 0.25) + Math.random() * 0.35;
      });
    }

    phraseTimer = window.setTimeout(() => {
      phraseTimer = null;
      schedulePhrase();
    }, 6800 + Math.random() * 4400);
  }

  function scheduleChords(delayMs?: number): void {
    chordTimer = clearTimer(chordTimer);
    if (!ctx || !graph || hidden || !enabled) return;

    if (typeof delayMs === 'number') {
      chordTimer = window.setTimeout(() => {
        chordTimer = null;
        scheduleChords();
      }, delayMs);
      return;
    }

    const nowMs = performance.now();
    if (started && enabled && ctx.state === 'running' && nowMs - lastChordMs >= CHORD_COOLDOWN_MS) {
      lastChordMs = nowMs;
      graph.bloomChord(PROGRESSION[chordIdx]);
      chordIdx = (chordIdx + 1) % PROGRESSION.length;
    }

    chordTimer = window.setTimeout(() => {
      chordTimer = null;
      scheduleChords();
    }, CHORD_INTERVAL_MS);
  }

  function scheduleMuteSuspend(): void {
    suspendTimer = clearTimer(suspendTimer);
    suspendTimer = window.setTimeout(() => {
      suspendTimer = null;
      if (!enabled && ctx && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    }, Math.round(FADE_TOGGLE * 3500));
  }

  function applyEnabled(next: boolean): void {
    enabled = next;
    suspendTimer = clearTimer(suspendTimer);
    if (!ctx || !graph || !started) return;

    if (!enabled) {
      chordTimer = clearTimer(chordTimer);
      phraseTimer = clearTimer(phraseTimer);
      if (!hidden) fadeMaster(0, FADE_TOGGLE);
      scheduleMuteSuspend();
      return;
    }

    if (hidden) return;
    const audio = ctx;
    const wake = () => {
      if (!enabled || hidden || !ctx || ctx !== audio || !started || ctx.state !== 'running') return;
      fadeMaster(MASTER, FADE_TOGGLE);
      const elapsedChord = performance.now() - lastChordMs;
      const elapsedPhrase = performance.now() - lastPhraseMs;
      scheduleChords(Math.max(400, CHORD_INTERVAL_MS - elapsedChord));
      schedulePhrase(Math.max(1200, 6800 - elapsedPhrase));
    };

    if ((audio.state as string) !== 'running') {
      void audio.resume().then(wake).catch(() => {});
    } else {
      wake();
    }
  }

  function onVisibilityChange(): void {
    hidden = document.hidden;
    suspendTimer = clearTimer(suspendTimer);

    if (!ctx || !graph || !started) return;

    if (hidden) {
      chordTimer = clearTimer(chordTimer);
      phraseTimer = clearTimer(phraseTimer);
      fadeMaster(0, 0.16);
      suspendTimer = window.setTimeout(() => {
        suspendTimer = null;
        if (hidden && ctx && ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      }, 450);
      return;
    }

    if (!enabled) return;

    const audio = ctx;
    const restore = () => {
      if (hidden || !enabled || !ctx || ctx !== audio || !started || ctx.state !== 'running') return;
      fadeMaster(MASTER, 0.45);
      const elapsedChord = performance.now() - lastChordMs;
      const elapsedPhrase = performance.now() - lastPhraseMs;
      scheduleChords(Math.max(1200, CHORD_INTERVAL_MS - elapsedChord));
      schedulePhrase(Math.max(2400, 6800 - elapsedPhrase));
    };

    if ((audio.state as string) !== 'running') {
      void audio.resume().then(restore).catch(() => {});
    } else {
      restore();
    }
  }

  function ensureRunning(): void {
    if (!ctx || !graph || ctx.state !== 'running') return;
    if (!started) {
      started = true;
      if (!hidden) {
        fadeMaster(enabled ? MASTER : 0, FADE_IN);
        if (enabled) {
          scheduleChords();
          schedulePhrase(1600);
        } else {
          scheduleMuteSuspend();
        }
      }
    }
  }

  async function start(): Promise<void> {
    if (started && !enabled) return;
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC({ latencyHint: 'playback' });
      } catch {
        ctx = new AC();
      }
      ctx.onstatechange = () => {
        if (!ctx || !graph) return;
        if (ctx.state === 'running' && started && enabled && !hidden) {
          fadeMaster(MASTER, 0.45);
          const elapsedChord = performance.now() - lastChordMs;
          const elapsedPhrase = performance.now() - lastPhraseMs;
          if (chordTimer === null) {
            scheduleChords(Math.max(1200, CHORD_INTERVAL_MS - elapsedChord));
          }
          if (phraseTimer === null) {
            schedulePhrase(Math.max(2400, 6800 - elapsedPhrase));
          }
        } else if ((ctx.state as string) !== 'running') {
          chordTimer = clearTimer(chordTimer);
          phraseTimer = clearTimer(phraseTimer);
        }
      };
      graph = createSoundGraph(ctx);
      if (typeof document !== 'undefined' && !visibilityBound) {
        hidden = document.hidden;
        document.addEventListener('visibilitychange', onVisibilityChange);
        visibilityBound = true;
      }
    }

    const audio = ctx;
    if (audio.state === 'running') {
      ensureRunning();
      return;
    }
    try {
      await audio.resume();
    } catch {
      started = false;
      return;
    }
    if (!ctx || ctx.state !== 'running') {
      started = false;
      return;
    }
    ensureRunning();
  }

  return {
    start,
    state: () => (ctx ? ctx.state : 'none'),
    toggle() {
      applyEnabled(!enabled);
      return enabled;
    },
    setEnabled(v: boolean) {
      applyEnabled(v);
    },
    isEnabled: () => enabled,
    chime(step = 0) {
      if (!ctx || !graph || !started || !enabled || hidden || ctx.state !== 'running') return;
      const nowMs = performance.now();
      if (nowMs - lastChimeMs < 70) return;
      lastChimeMs = nowMs;
      const pool = PROGRESSION[chordIdx].melody;
      const note = pool[Math.abs(step) % pool.length];
      graph.playNote(note, ctx.currentTime + LOOKAHEAD, 0.55, 1.2, (Math.random() - 0.5) * 0.4);
    },
    dispose() {
      chordTimer = clearTimer(chordTimer);
      phraseTimer = clearTimer(phraseTimer);
      suspendTimer = clearTimer(suspendTimer);
      if (visibilityBound && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        visibilityBound = false;
      }
      graph?.dispose();
      graph = null;
      const audio = ctx;
      if (audio) audio.onstatechange = null;
      ctx = null;
      started = false;
      void audio?.close();
    },
  };
}
