// Dark, melodic abyssal space soundscape synthesized live via Web Audio.
// Warm crossfaded D-minor / D-Dorian pads (no pitch-gliding mud), a deep calm
// sub-bass bed, distant solar-wind rumble, and chord-aware felt-piano motifs
// floating through a long dark stereo reverb and tape-like echo.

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

type LiveNode = OscillatorNode | AudioBufferSourceNode;

const MASTER = 0.52;
const FADE_IN = 1.1;
const FADE_TOGGLE = 0.28;
const REVERB_SECONDS = 5.5;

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

function makeDarkReverb(audio: AudioContext): ConvolverNode {
  const length = Math.floor(audio.sampleRate * REVERB_SECONDS);
  const impulse = audio.createBuffer(2, length, audio.sampleRate);
  let energy = 0;
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < length; i++) {
      const t = i / audio.sampleRate;
      const attack = Math.min(1, t / 0.25);
      const tail = Math.exp((-4.4 * t) / REVERB_SECONDS);
      const fadeOut = Math.min(1, (REVERB_SECONDS - t) / 0.5);
      const white = Math.random() * 2 - 1;
      // Dark two-pole filter keeps the tail velvety and warm, never harsh or metallic.
      lp1 += (white - lp1) * 0.055;
      lp2 += (lp1 - lp2) * 0.055;
      const v = lp2 * attack * tail * fadeOut;
      data[i] = v;
      energy += v * v;
    }
  }
  const scale = 0.85 / Math.sqrt(energy / 2);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] *= scale;
  }
  const conv = audio.createConvolver();
  conv.normalize = false;
  conv.buffer = impulse;
  return conv;
}

function makeBrownNoise(audio: AudioContext): AudioBuffer {
  const seconds = 10;
  const length = Math.floor(audio.sampleRate * seconds);
  const fade = Math.floor(audio.sampleRate * 0.4);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(length + fade);
    let last = 0;
    for (let i = 0; i < raw.length; i++) {
      last = (last + 0.018 * (Math.random() * 2 - 1)) / 1.018;
      raw[i] = last;
    }
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      raw[i] = raw[i] * w + raw[length + i] * (1 - w);
    }
    let peak = 0;
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(raw[i]));
    const scale = peak > 0 ? 0.65 / peak : 0;
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = raw[i] * scale;
  }
  return buffer;
}

export function createSound(): SoundHandle {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let reverb: ConvolverNode | null = null;
  let delayL: DelayNode | null = null;
  let delayR: DelayNode | null = null;
  let subOsc: OscillatorNode | null = null;
  let subFifth: OscillatorNode | null = null;

  let started = false;
  let enabled = true;
  let chordIdx = 0;

  const timeouts = new Set<number>();
  const live = new Set<LiveNode>();

  function later(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      fn();
    }, ms);
    timeouts.add(id);
    return id;
  }

  function fadeMaster(target: number, tc: number): void {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, tc);
  }

  /**
   * Blooms one warm chord pad voice that fades in over 4.5s, holds softly,
   * then dissolves over 6.5s. Overlapping chords crossfade seamlessly without
   * any dissonant oscillator pitch glides.
   */
  function bloomChord(voicing: ChordVoicing): void {
    const audio = ctx;
    if (!audio || !master || !reverb) return;

    const now = audio.currentTime;
    const dur = 18.0;

    // Gentle sub-bass root glides slowly an octave below the pad
    if (subOsc && subFifth) {
      subOsc.frequency.setTargetAtTime(voicing.root, now, 1.8);
      subFifth.frequency.setTargetAtTime(voicing.root * 1.5, now, 1.8);
    }

    const bus = audio.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.22, now + 4.8);
    bus.gain.setValueAtTime(0.22, now + dur - 6.5);
    bus.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.linearRampToValueAtTime(640, now + 8.0);
    lp.frequency.linearRampToValueAtTime(360, now + dur);
    lp.Q.value = 0.55;

    const dry = audio.createGain();
    dry.gain.value = 0.24;
    const wet = audio.createGain();
    wet.gain.value = 0.92;
    bus.connect(lp);
    lp.connect(dry).connect(master);
    lp.connect(wet).connect(reverb);

    voicing.pad.forEach((freq, i) => {
      const osc = audio.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i - 2) * 3.2;

      const g = audio.createGain();
      g.gain.value = [0.24, 0.21, 0.2, 0.16, 0.14][i] ?? 0.14;

      const pan = audio.createStereoPanner();
      pan.pan.value = ((i / (voicing.pad.length - 1)) - 0.5) * 0.72;

      osc.connect(g).connect(pan).connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.15);
      live.add(osc);
      osc.onended = () => live.delete(osc);
    });
  }

  /**
   * Soft felt-piano / electric-celesta note: warm sine body, subtle triangle
   * shimmer, gentle lowpass pluck envelope, stereo panned into reverb + echo.
   */
  function playNote(freq: number, when: number, vel: number, dur: number, panPos = 0): void {
    const audio = ctx;
    if (!audio || !started || !enabled || !master || !reverb) return;

    const core = audio.createOscillator();
    core.type = 'sine';
    core.frequency.value = freq;

    const over = audio.createOscillator();
    over.type = 'triangle';
    over.frequency.value = freq;
    over.detune.value = 4.5;
    const overGain = audio.createGain();
    overGain.gain.value = 0.18;

    const sub = audio.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq * 0.5;
    const subGain = audio.createGain();
    subGain.gain.value = 0.22;

    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, when);
    lp.frequency.exponentialRampToValueAtTime(520, when + dur + 1.2);
    lp.Q.value = 0.35;

    const env = audio.createGain();
    const peak = 0.115 * vel;
    const end = when + dur + 2.2;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peak, when + 0.045);
    env.gain.exponentialRampToValueAtTime(peak * 0.42, when + dur * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    const pan = audio.createStereoPanner();
    pan.pan.value = panPos;

    core.connect(lp);
    over.connect(overGain).connect(lp);
    sub.connect(subGain).connect(lp);
    lp.connect(env).connect(pan);

    const dry = audio.createGain();
    dry.gain.value = 0.34;
    const wet = audio.createGain();
    wet.gain.value = 0.96;
    pan.connect(dry).connect(master);
    pan.connect(wet).connect(reverb);
    if (delayL && delayR) {
      const send = audio.createGain();
      send.gain.value = 0.34;
      pan.connect(send);
      send.connect(panPos <= 0 ? delayL : delayR);
    }

    core.start(when);
    over.start(when);
    sub.start(when);
    core.stop(end + 0.1);
    over.stop(end + 0.1);
    sub.stop(end + 0.1);

    live.add(core);
    live.add(over);
    live.add(sub);
    core.onended = () => {
      live.delete(core);
      live.delete(over);
      live.delete(sub);
    };
  }

  /** Plays a slow, musical 4-6 note arpeggiated motif harmonically locked to the active chord. */
  function schedulePhrase(): void {
    if (!ctx) return;
    if (started && enabled) {
      const chord = PROGRESSION[chordIdx];
      const pool = chord.melody;
      const now = ctx.currentTime + 0.05;
      // Musical contour patterns (ascending, arch, descending call-and-response)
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
        const vel = i === 0 ? 0.95 : i === pat.length - 1 ? 0.72 : 0.6 + Math.random() * 0.22;
        const pan = (Math.random() - 0.5) * 0.85;
        playNote(freq, now + t, vel, 1.5 + Math.random() * 1.1, pan);
        t += 0.72 + (i === 2 ? 0.55 : 0.25) + Math.random() * 0.35;
      });
    }
    later(schedulePhrase, 6800 + Math.random() * 4400);
  }

  function scheduleChords(): void {
    if (!ctx) return;
    bloomChord(PROGRESSION[chordIdx]);
    later(() => {
      chordIdx = (chordIdx + 1) % PROGRESSION.length;
      scheduleChords();
    }, 13000);
  }

  function build(audio: AudioContext): void {
    const mix = audio.createGain();
    mix.gain.value = 0;
    master = mix;

    const hp = audio.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 28;
    hp.Q.value = 0.7;

    const warmth = audio.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.value = 2100;
    warmth.Q.value = 0.35;

    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 18;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.015;
    limiter.release.value = 0.45;

    mix.connect(hp).connect(warmth).connect(limiter).connect(audio.destination);

    reverb = makeDarkReverb(audio);
    const revGain = audio.createGain();
    revGain.gain.value = 0.78;
    reverb.connect(revGain).connect(mix);

    // Stereo ping-pong cosmic tape delay
    delayL = audio.createDelay(2.5);
    delayR = audio.createDelay(2.5);
    delayL.delayTime.value = 0.54;
    delayR.delayTime.value = 0.81;

    const fbL = audio.createGain();
    fbL.gain.value = 0.32;
    const fbR = audio.createGain();
    fbR.gain.value = 0.3;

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
    dFilterL.connect(panL).connect(reverb);
    dFilterR.connect(panR).connect(reverb);

    // Subtle abyssal sub-bass bed
    subOsc = audio.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = PROGRESSION[0].root;
    const subGain = audio.createGain();
    subGain.gain.value = 0.085;
    subOsc.connect(subGain).connect(mix);
    subOsc.start();
    live.add(subOsc);

    subFifth = audio.createOscillator();
    subFifth.type = 'sine';
    subFifth.frequency.value = PROGRESSION[0].root * 1.5;
    const fifthGain = audio.createGain();
    fifthGain.gain.value = 0.032;
    subFifth.connect(fifthGain).connect(mix);
    subFifth.start();
    live.add(subFifth);

    // Whisper-soft deep space brown-noise rumble
    const noise = audio.createBufferSource();
    noise.buffer = makeBrownNoise(audio);
    noise.loop = true;
    const rumble = audio.createBiquadFilter();
    rumble.type = 'lowpass';
    rumble.frequency.value = 135;
    const rumbleGain = audio.createGain();
    rumbleGain.gain.value = 0.055;
    noise.connect(rumble).connect(rumbleGain).connect(mix);
    noise.start();
    live.add(noise);

    scheduleChords();
    later(schedulePhrase, 1600);
  }

  async function start(): Promise<void> {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      build(ctx);
    }
    const audio = ctx;
    if (audio.state === 'running') {
      if (!started) {
        started = true;
        fadeMaster(enabled ? MASTER : 0, FADE_IN);
      }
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
    started = true;
    fadeMaster(enabled ? MASTER : 0, FADE_IN);
  }

  return {
    start,
    state: () => (ctx ? ctx.state : 'none'),
    toggle() {
      enabled = !enabled;
      fadeMaster(enabled ? MASTER : 0, FADE_TOGGLE);
      return enabled;
    },
    setEnabled(v: boolean) {
      enabled = v;
      fadeMaster(v ? MASTER : 0, FADE_TOGGLE);
    },
    isEnabled: () => enabled,
    chime(step = 0) {
      if (!ctx || !started || !enabled) return;
      const pool = PROGRESSION[chordIdx].melody;
      const note = pool[Math.abs(step) % pool.length];
      playNote(note, ctx.currentTime + 0.01, 0.55, 1.2, (Math.random() - 0.5) * 0.4);
    },
    dispose() {
      timeouts.forEach((id) => window.clearTimeout(id));
      timeouts.clear();
      live.forEach((n) => {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      });
      live.clear();
      const audio = ctx;
      ctx = null;
      master = null;
      reverb = null;
      delayL = null;
      delayR = null;
      subOsc = null;
      subFifth = null;
      started = false;
      void audio?.close();
    },
  };
}
