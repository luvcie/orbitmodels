// Dark, slow melodic soundscape: a low sub bed and brown-noise rumble, a warm
// minor-key pad, and a sparse felt-piano-like melody that wanders through a
// D-minor pentatonic pool over a long dark reverb. Everything is synthesized
// at runtime, so there are no assets. Browsers require a gesture before audio
// can start, so the UI calls start() on the first click or key press.

export interface SoundHandle {
  start(): Promise<void>;
  toggle(): boolean;
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  /** Current AudioContext state ('none' before the first gesture). */
  state(): string;
  dispose(): void;
}

type LiveNode = OscillatorNode | AudioBufferSourceNode;

const MASTER = 0.55;
const FADE_IN = 0.9;
const FADE_TOGGLE = 0.3;
const REVERB_SECONDS = 8.5;

// Low bed: kept quiet so it supports the harmony instead of being the whole mix.
const SUB_FREQS = [36.71, 55.0, 73.42, 87.31]; // D1, A1, D2, F2
const SUB_DETUNE = [-5, 4, -3, 6];
const SUB_GAIN = [0.05, 0.05, 0.036, 0.03];
const SUB_SWAY = [0.018, 0.018, 0.015, 0.015];

// D minor progression, voiced around the middle register so the harmony is
// actually heard: Dm7, Bbmaj7, Gm7, Am7.
const CHORDS = [
  [146.83, 174.61, 220.0, 261.63, 293.66], // D3 F3 A3 C4 D4
  [116.54, 146.83, 174.61, 220.0, 233.08], // Bb2 D3 F3 A3 Bb3
  [98.0, 116.54, 146.83, 174.61, 196.0], // G2 Bb2 D3 F3 G3
  [110.0, 130.81, 164.81, 196.0, 220.0], // A2 C3 E3 G3 A3
];
const PAD_GAIN = [0.06, 0.055, 0.055, 0.045, 0.038];
const PAD_DETUNE = [3, -4, 2, -3, 5];

// D minor pentatonic across two octaves: the melody stays in the dark mode
// without ever sounding chromatic or tense.
const MELODY_POOL = [220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33];

function makeReverb(audio: AudioContext): ConvolverNode {
  const seconds = REVERB_SECONDS;
  const length = Math.floor(audio.sampleRate * seconds);
  const impulse = audio.createBuffer(2, length, audio.sampleRate);
  let energy = 0;
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    // Two cascaded one-poles smear the noise into a dark, airless wash.
    let a = 0;
    let b = 0;
    for (let i = 0; i < length; i++) {
      const t = i / audio.sampleRate;
      const fadeIn = Math.min(1, t / 0.4);
      const fadeOut = Math.min(1, (seconds - t) / 0.6);
      const env = Math.exp((-4.2 * t) / seconds) * fadeIn * fadeOut;
      a += (Math.random() * 2 - 1 - a) * 0.045;
      b += (a - b) * 0.045;
      const v = b * env;
      data[i] = v;
      energy += v * v;
    }
  }
  const scale = 0.8 / Math.sqrt(energy / 2);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] *= scale;
  }
  const conv = audio.createConvolver();
  conv.normalize = false;
  conv.buffer = impulse;
  return conv;
}

function makeNoise(audio: AudioContext): AudioBuffer {
  const seconds = 8;
  const length = Math.floor(audio.sampleRate * seconds);
  const fade = Math.floor(audio.sampleRate * 0.3);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(length + fade);
    let last = 0;
    for (let i = 0; i < raw.length; i++) {
      // Leaky integrator: brown-ish noise with all its weight far below 1 kHz.
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      raw[i] = last;
    }
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      raw[i] = raw[i] * w + raw[length + i] * (1 - w);
    }
    let peak = 0;
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(raw[i]));
    const scale = peak > 0 ? 0.7 / peak : 0;
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = raw[i] * scale;
  }
  return buffer;
}

export function createSound(): SoundHandle {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let reverbNode: ConvolverNode | null = null;
  let delayNode: DelayNode | null = null;
  let started = false;
  let enabled = true;
  let sonarVoices = 0;
  let sonarTimer = 0;
  let melodyTimer = 0;
  let chordIndex = 0;

  const intervals: number[] = [];
  const timeouts = new Set<number>();
  const live = new Set<LiveNode>();
  const subOscs: OscillatorNode[] = [];
  const padOscs: OscillatorNode[] = [];

  function track(node: LiveNode): void {
    live.add(node);
  }

  function later(fn: () => void, delay: number): number {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      fn();
    }, delay);
    timeouts.add(id);
    return id;
  }

  function fade(target: number, time: number): void {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, time);
  }

  // One soft, rounded note: sine core, quiet triangle warmth and a half-volume
  // sub octave. Slow attack, long decay, mostly wet so it reads as far away.
  function playNote(freq: number, when: number, vel: number, dur: number): void {
    const audio = ctx;
    if (!audio || !started || !enabled || !master || !reverbNode) return;

    const osc = audio.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const warm = audio.createOscillator();
    warm.type = 'triangle';
    warm.frequency.value = freq;
    warm.detune.value = 5;
    const warmGain = audio.createGain();
    warmGain.gain.value = 0.22;

    const sub = audio.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq / 2;
    const subGain = audio.createGain();
    subGain.gain.value = 0.28;

    const tone = audio.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1500;
    tone.Q.value = 0.4;

    const env = audio.createGain();
    const peak = 0.115 * vel;
    const end = when + dur + 2.4;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(peak, when + 0.12);
    env.gain.exponentialRampToValueAtTime(peak * 0.55, when + dur * 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(tone);
    warm.connect(warmGain).connect(tone);
    sub.connect(subGain).connect(tone);
    tone.connect(env);

    const dry = audio.createGain();
    dry.gain.value = 0.3;
    const wet = audio.createGain();
    wet.gain.value = 1.0;
    env.connect(dry).connect(master);
    env.connect(wet).connect(reverbNode);
    if (delayNode) env.connect(delayNode);

    osc.start(when);
    warm.start(when);
    sub.start(when);
    osc.stop(end + 0.1);
    warm.stop(end + 0.1);
    sub.stop(end + 0.1);

    live.add(osc);
    live.add(warm);
    live.add(sub);
    warm.onended = () => {
      live.delete(osc);
      live.delete(warm);
      live.delete(sub);
    };
  }

  // A slow phrase of 4-7 notes that steps gently up and down the pentatonic
  // pool, then leaves room for the reverb before the next phrase.
  function playPhrase(): void {
    if (!ctx || !started) return;
    const now = ctx.currentTime;
    const count = 4 + Math.floor(Math.random() * 4);
    let step = 1 + Math.floor(Math.random() * 5);
    let t = 0;
    for (let i = 0; i < count; i++) {
      if (i > 0 && Math.random() < 0.16) {
        t += 0.8 + Math.random() * 0.8;
      }
      const moves = [-2, -1, -1, 0, 1, 1, 2];
      step = Math.max(0, Math.min(MELODY_POOL.length - 1, step + moves[Math.floor(Math.random() * moves.length)]));
      const accent = i === 0 ? 1 : i === count - 1 ? 0.78 : 0.62 + Math.random() * 0.2;
      playNote(MELODY_POOL[step], now + t, accent, 1.4 + Math.random() * 1.6);
      t += 0.95 + Math.random() * 1.0;
    }
    melodyTimer = later(playPhrase, 3800 + Math.random() * 5200);
  }

  // A distant pressure pulse: slow glide down a few semitones, soft attack,
  // long release, and a quiet octave below for weight.
  function playSonar(): void {
    const audio = ctx;
    if (!audio || !started || !enabled || !master || !reverbNode || !delayNode) return;
    if (sonarVoices >= 2) return;

    const now = audio.currentTime;
    const base = 80 + Math.random() * 95;
    const ratio = Math.pow(2, -(2 + Math.random() * 3) / 12);
    const glide = 1.2 + Math.random() * 2.4;
    const attack = 0.6 + Math.random() * 0.9;
    const release = 3 + Math.random() * 2.5;
    const peak = 0.04 + Math.random() * 0.025;
    const stopAt = now + attack + release + 0.2;

    const osc = audio.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * ratio, now + glide);

    const sub = audio.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(base * 0.5, now);
    sub.frequency.exponentialRampToValueAtTime(base * 0.5 * ratio, now + glide);

    const subGain = audio.createGain();
    subGain.gain.value = 0.35;

    const env = audio.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

    osc.connect(env);
    sub.connect(subGain).connect(env);
    env.connect(master);
    env.connect(reverbNode);
    env.connect(delayNode);

    osc.start(now);
    sub.start(now);
    osc.stop(stopAt);
    sub.stop(stopAt);

    sonarVoices++;
    live.add(osc);
    live.add(sub);
    osc.onended = () => {
      sonarVoices = Math.max(0, sonarVoices - 1);
      live.delete(osc);
      live.delete(sub);
    };
  }

  function scheduleSonar(delay: number): void {
    sonarTimer = later(() => {
      sonarTimer = 0;
      playSonar();
      if (ctx) scheduleSonar(6000 + Math.random() * 8000);
    }, delay);
  }

  function build(audio: AudioContext): void {
    const mix = audio.createGain();
    mix.gain.value = 0;
    master = mix;

    // Keep inaudible sub energy from eating headroom; leave enough top for the
    // melody to read clearly without any glassy highs.
    const lowCut = audio.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 26;
    lowCut.Q.value = 0.7;

    const tone = audio.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1800;
    tone.Q.value = 0.4;

    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 18;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.02;
    limiter.release.value = 0.5;

    mix.connect(lowCut).connect(tone).connect(limiter).connect(audio.destination);

    reverbNode = makeReverb(audio);
    const wet = audio.createGain();
    wet.gain.value = 0.8;
    reverbNode.connect(wet).connect(mix);

    // --- pad: warm minor chords, mostly wet, drifting through the progression
    const padBus = audio.createGain();
    padBus.gain.value = 0.85;
    const padFilter = audio.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    padFilter.Q.value = 0.6;
    padBus.connect(padFilter);
    const padWet = audio.createGain();
    padWet.gain.value = 0.9;
    const padDry = audio.createGain();
    padDry.gain.value = 0.2;
    padFilter.connect(padWet).connect(reverbNode);
    padFilter.connect(padDry).connect(mix);

    CHORDS[0].forEach((freq, k) => {
      const osc = audio.createOscillator();
      osc.type = k % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = PAD_DETUNE[k];
      const gain = audio.createGain();
      gain.gain.value = PAD_GAIN[k];
      osc.connect(gain).connect(padBus);
      osc.start();
      track(osc);
      padOscs.push(osc);
    });

    const padSweep = audio.createOscillator();
    padSweep.frequency.value = 0.017;
    const padSweepDepth = audio.createGain();
    padSweepDepth.gain.value = 150;
    padSweep.connect(padSweepDepth).connect(padFilter.frequency);
    padSweep.start();
    track(padSweep);

    const padSwell = audio.createOscillator();
    padSwell.frequency.value = 0.023;
    const padSwellDepth = audio.createGain();
    padSwellDepth.gain.value = 0.12;
    padSwell.connect(padSwellDepth).connect(padBus.gain);
    padSwell.start();
    track(padSwell);

    // --- sub drone: dry, centered, beating slowly against itself
    const subGains: GainNode[] = [];
    SUB_FREQS.forEach((freq, k) => {
      const osc = audio.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = SUB_DETUNE[k];
      const gain = audio.createGain();
      gain.gain.value = SUB_GAIN[k];
      osc.connect(gain).connect(mix);
      osc.start();
      track(osc);
      subOscs.push(osc);
      subGains.push(gain);
    });

    const swayA = audio.createOscillator();
    swayA.frequency.value = 0.027;
    const swayADepth = audio.createGain();
    swayADepth.gain.value = SUB_SWAY[0];
    swayA.connect(swayADepth);
    swayADepth.connect(subGains[0].gain);
    swayADepth.connect(subGains[1].gain);
    swayA.start();
    track(swayA);

    const swayB = audio.createOscillator();
    swayB.frequency.value = 0.0185;
    const swayBDepth = audio.createGain();
    swayBDepth.gain.value = SUB_SWAY[2];
    swayB.connect(swayBDepth);
    swayBDepth.connect(subGains[2].gain);
    swayBDepth.connect(subGains[3].gain);
    swayB.start();
    track(swayB);

    // --- rumble and wind: one brown-noise loop, two very different filters
    const noise = audio.createBufferSource();
    noise.buffer = makeNoise(audio);
    noise.loop = true;

    const rumble = audio.createBiquadFilter();
    rumble.type = 'lowpass';
    rumble.frequency.value = 140;
    rumble.Q.value = 0.5;
    const rumbleGain = audio.createGain();
    rumbleGain.gain.value = 0.07;
    noise.connect(rumble).connect(rumbleGain).connect(mix);

    const rumbleSweep = audio.createOscillator();
    rumbleSweep.frequency.value = 0.017;
    const rumbleSweepDepth = audio.createGain();
    rumbleSweepDepth.gain.value = 45;
    rumbleSweep.connect(rumbleSweepDepth).connect(rumble.frequency);
    rumbleSweep.start();
    track(rumbleSweep);

    const rumbleSwell = audio.createOscillator();
    rumbleSwell.frequency.value = 0.021;
    const rumbleSwellDepth = audio.createGain();
    rumbleSwellDepth.gain.value = 0.022;
    rumbleSwell.connect(rumbleSwellDepth).connect(rumbleGain.gain);
    rumbleSwell.start();
    track(rumbleSwell);

    const wind = audio.createBiquadFilter();
    wind.type = 'bandpass';
    wind.frequency.value = 300;
    wind.Q.value = 0.6;
    const windGain = audio.createGain();
    windGain.gain.value = 0.02;
    noise.connect(wind).connect(windGain).connect(mix);

    const windSwell = audio.createOscillator();
    windSwell.frequency.value = 0.014;
    const windSwellDepth = audio.createGain();
    windSwellDepth.gain.value = 0.008;
    windSwell.connect(windSwellDepth).connect(windGain.gain);
    windSwell.start();
    track(windSwell);

    noise.start();
    track(noise);

    // --- long delayed tail for both the melody and the sonar
    delayNode = audio.createDelay(3);
    delayNode.delayTime.value = 0.68;
    const feedback = audio.createGain();
    feedback.gain.value = 0.32;
    const delayWet = audio.createGain();
    delayWet.gain.value = 0.35;
    delayNode.connect(feedback).connect(delayNode);
    delayNode.connect(delayWet).connect(reverbNode);

    intervals.push(
      window.setInterval(() => {
        if (!ctx) return;
        chordIndex = (chordIndex + 1) % CHORDS.length;
        const chord = CHORDS[chordIndex];
        const now = ctx.currentTime;
        padOscs.forEach((osc, k) => {
          osc.frequency.setTargetAtTime(chord[k], now, 4.5);
        });
      }, 20000),
    );

    intervals.push(
      window.setInterval(() => {
        if (!ctx) return;
        const now = ctx.currentTime;
        subOscs.forEach((osc, k) => {
          osc.detune.setTargetAtTime(SUB_DETUNE[k] + (Math.random() * 6 - 3), now, 4);
        });
      }, 9000),
    );

    scheduleSonar(3000 + Math.random() * 2500);
    melodyTimer = later(playPhrase, 2500);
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
        fade(enabled ? MASTER : 0, FADE_IN);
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
    fade(enabled ? MASTER : 0, FADE_IN);
  }

  return {
    start,
    state: () => (ctx ? ctx.state : 'none'),
    toggle() {
      enabled = !enabled;
      fade(enabled ? MASTER : 0, FADE_TOGGLE);
      return enabled;
    },
    setEnabled(v: boolean) {
      enabled = v;
      fade(v ? MASTER : 0, FADE_TOGGLE);
    },
    isEnabled: () => enabled,
    dispose() {
      intervals.forEach((id) => window.clearInterval(id));
      intervals.length = 0;
      if (sonarTimer) {
        window.clearTimeout(sonarTimer);
        sonarTimer = 0;
      }
      if (melodyTimer) {
        window.clearTimeout(melodyTimer);
        melodyTimer = 0;
      }
      timeouts.forEach((id) => window.clearTimeout(id));
      timeouts.clear();
      live.forEach((node) => {
        try {
          node.stop();
        } catch {
          // already stopped
        }
      });
      live.clear();
      padOscs.length = 0;
      subOscs.length = 0;
      const audio = ctx;
      ctx = null;
      master = null;
      reverbNode = null;
      delayNode = null;
      started = false;
      sonarVoices = 0;
      void audio?.close();
    },
  };
}
