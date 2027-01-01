import { NinjaMusicEngine, type MusicMood } from './music';
import type { Platform } from './types';

export type FoleySurface = Platform['style'] | 'puddle';

const PLAYER_VOICE_URL = '/assets/aistudio/Pavitra_si______________________f630862b.mp3';
const ENEMY_VOICE_URLS: readonly [string, string] = [
  '/assets/aistudio/Venkat_si_______________________1__f7842b5c.mp3',
  '/assets/aistudio/Venkat_si______________________0dc7ab1c.mp3',
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  private whiteBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private highRainGain: GainNode | null = null;
  private highRainSource: AudioBufferSourceNode | null = null;

  private ambientTimer: number | null = null;
  private nextThunderAt = 0;
  private isPlayingState = false;
  private music = new NinjaMusicEngine();

  private muted = false;
  private baseRainGain = 0.068;
  private unlocked = false;

  private playerVoiceBuffer: AudioBuffer | null = null;
  private enemyVoiceBuffers: Array<AudioBuffer | null> = [null, null];
  private voiceLoadStarted = false;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private lastPlayerVoiceAt = -10;
  private lastEnemyVoiceAt = -10;
  private lastAnyVoiceAt = -10;
  private nextEnemyVoiceVariant: 0 | 1 = 0;
  private pendingPlayerVoice = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.music.setGlobalMuted(muted);
    if (muted) {
      this.stopVoices();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, this.ctx.currentTime, 0.06);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public toggleMusicMute(): boolean {
    const next = !this.music.isMuted();
    this.music.setMuted(next);
    return next;
  }

  public isMusicMuted(): boolean {
    return this.music.isMuted();
  }

  public setMusicMood(mood: MusicMood): void {
    this.music.setMood(mood);
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Master dynamics glue compressor + volume trim so heavy clashes & thunder never clip
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.92;

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1.0;

      // Nocturnal rooftop city slapback impulse-response reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createCityImpulseResponse(this.ctx);

      this.reverbBus = this.ctx.createGain();
      this.reverbBus.gain.value = 0.36;

      this.dryBus.connect(this.compressor);
      this.reverbBus.connect(this.reverbNode);
      this.reverbNode.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-synthesize white, pink, and brown noise buffers (zero GC during play)
      this.whiteBuffer = this.createNoiseBuffer(this.ctx, 2.5, 'white');
      this.pinkBuffer = this.createNoiseBuffer(this.ctx, 3.0, 'pink');
      this.brownBuffer = this.createNoiseBuffer(this.ctx, 3.5, 'brown');

      this.unlocked = true;
      this.music.setGlobalMuted(this.muted);
      this.music.attach(this.ctx);
      this.startRainBed();
      this.startAmbientLoop();
      this.preloadVoices();
    } catch {
      // Audio unavailable in this environment
    }
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    seconds: number,
    color: 'white' | 'pink' | 'brown'
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (color === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else if (color === 'pink') {
      // Paul Kellet refined pink-noise filter
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      // Warm brownian noise for thunder & wind displacement
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.025 * white) / 1.025;
        lastOut = data[i];
        data[i] *= 3.4;
      }
    }

    return buffer;
  }

  private createCityImpulseResponse(ctx: AudioContext): AudioBuffer {
    const duration = 0.95;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const ir = ctx.createBuffer(2, len, rate);

    // Distinct rooftop building slapback early-reflection taps
    const taps = [
      { t: 0.028, g: 0.38, ch: 0 },
      { t: 0.044, g: 0.32, ch: 1 },
      { t: 0.079, g: 0.24, ch: 0 },
      { t: 0.118, g: 0.22, ch: 1 },
      { t: 0.174, g: 0.14, ch: 0 },
      { t: 0.232, g: 0.11, ch: 1 },
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const env = Math.pow(1 - t / duration, 2.7);
        const n = (Math.random() * 2 - 1) * env * 0.22;
        // Progressive high-frequency air damping
        lp = lp * 0.65 + n * 0.35;
        data[i] = lp;
      }
      for (const tap of taps) {
        if (tap.ch !== ch) continue;
        const idx = Math.floor(tap.t * rate);
        if (idx < len - 2) {
          data[idx] += tap.g;
          data[idx + 1] -= tap.g * 0.35;
        }
      }
    }

    return ir;
  }

  // Route a sound node with stereo panning + independent dry & reverb sends
  private route(node: AudioNode, pan = 0, wet = 0.25): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const clampedPan = Math.max(-0.92, Math.min(0.92, pan));

    let out: AudioNode = node;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      node.connect(panner);
      out = panner;
    }

    out.connect(this.dryBus);
    if (wet > 0.005) {
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = wet;
      out.connect(wetGain);
      wetGain.connect(this.reverbBus);
    }
  }

  private startRainBed(): void {
    if (!this.ctx || !this.pinkBuffer || !this.whiteBuffer || this.rainSource) return;

    // Layer 1: Warm distant city rainfall wash (modulated by fBm wind gusts)
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1120;
    bp.Q.value = 0.42;

    const gain = this.ctx.createGain();
    gain.gain.value = this.baseRainGain;

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.dryBus!);
    src.start();

    this.rainSource = src;
    this.rainFilter = bp;
    this.rainGain = gain;

    // Layer 2: Crisp close-range rain drizzle hiss on wet rooftops
    const hiSrc = this.ctx.createBufferSource();
    hiSrc.buffer = this.whiteBuffer;
    hiSrc.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 4600;
    hp.Q.value = 0.6;

    const hiGain = this.ctx.createGain();
    hiGain.gain.value = this.baseRainGain * 0.24;

    hiSrc.connect(hp);
    hp.connect(hiGain);
    hiGain.connect(this.dryBus!);
    hiSrc.start();

    this.highRainSource = hiSrc;
    this.highRainGain = hiGain;
  }

  private startAmbientLoop(): void {
    if (this.ambientTimer !== null || !this.ctx) return;
    this.nextThunderAt = this.ctx.currentTime + 11 + Math.random() * 10;

    this.ambientTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      // Subtle organic close-range rooftop rain droplet plinks
      const drops = this.isPlayingState ? 2 : 1;
      for (let i = 0; i < drops; i++) {
        if (Math.random() < 0.72) {
          this.spawnRainDroplet();
        }
      }
      // Occasional distant nocturnal rolling thunder
      if (this.isPlayingState && this.ctx.currentTime >= this.nextThunderAt) {
        this.playThunder();
        this.nextThunderAt = this.ctx.currentTime + 16 + Math.random() * 15;
      }
    }, 180);
  }

  private spawnRainDroplet(): void {
    if (!this.ctx || !this.whiteBuffer) return;
    const now = this.ctx.currentTime + Math.random() * 0.14;
    const pan = (Math.random() * 2 - 1) * 0.85;
    const freq = 1600 + Math.random() * 3400;
    this.playNoise(this.whiteBuffer, 0.018 + Math.random() * 0.02, 'bandpass', freq, freq * 0.72, 0.012 + Math.random() * 0.014, 3.2, now, pan, 0.18);
  }

  public setRainIntensity(playing: boolean): void {
    this.isPlayingState = playing;
    this.baseRainGain = playing ? 0.072 : 0.036;
    if (!this.rainGain || !this.ctx) return;
    this.rainGain.gain.setTargetAtTime(this.baseRainGain, this.ctx.currentTime, 0.25);
    this.highRainGain?.gain.setTargetAtTime(this.baseRainGain * 0.26, this.ctx.currentTime, 0.25);
  }

  public setWindGust(gust: number): void {
    if (this.muted || !this.ctx || !this.rainFilter || !this.rainGain) return;
    const g = Math.max(0, Math.min(1, gust));
    this.rainFilter.frequency.setTargetAtTime(780 + g * 980, this.ctx.currentTime, 0.18);
    this.rainGain.gain.setTargetAtTime(this.baseRainGain * (0.8 + g * 0.48), this.ctx.currentTime, 0.22);
    this.highRainGain?.gain.setTargetAtTime(this.baseRainGain * (0.18 + g * 0.2), this.ctx.currentTime, 0.22);
  }

  private playNoise(
    buffer: AudioBuffer | null,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    volume: number,
    q = 1,
    startTime?: number,
    pan = 0,
    wet = 0.22
  ): void {
    if (this.muted || !this.ctx || !buffer) return;
    const now = startTime ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(30, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.008, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(gain);
    this.route(gain, pan, wet);

    const maxOffset = Math.max(0, buffer.duration - duration - 0.05);
    src.start(now, Math.random() * maxOffset, duration + 0.03);
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0,
    pan = 0,
    wet = 0.28,
    attack = 0.004
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    osc.connect(gain);
    this.route(gain, pan, wet);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  // Real-life distant rolling thunder rumble across night rooftops
  public playThunder(): void {
    if (this.muted || !this.ctx || !this.brownBuffer || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() * 2 - 1) * 0.55;
    // Initial distant pressure crack
    this.playNoise(this.pinkBuffer, 0.55, 'lowpass', 360, 110, 0.14, 0.7, now, pan, 0.65);
    // Rolling sub-bass echo swells
    this.playNoise(this.brownBuffer, 2.4, 'lowpass', 180, 62, 0.24, 0.5, now + 0.08, -pan * 0.5, 0.8);
    this.playNoise(this.brownBuffer, 1.8, 'lowpass', 140, 48, 0.16, 0.6, now + 0.62, pan * 0.8, 0.75);
  }

  // Surface-aware multi-layered footsteps clearly audible while walking and sprinting
  public playFootstep(wet = false, surface: FoleySurface = 'concrete', pan = 0, volumeScale = 1): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const pJitter = 0.88 + Math.random() * 0.24;
    const v = Math.max(0.25, Math.min(1.4, volumeScale));

    if (wet) {
      // Wet puddle slap + sparkling water droplet scatter
      this.playNoise(this.whiteBuffer, 0.09, 'bandpass', 2100 * pJitter, 680, 0.14 * v, 1.0, now, pan, 0.22);
      this.playNoise(this.pinkBuffer, 0.065, 'lowpass', 540 * pJitter, 160, 0.11 * v, 0.8, now, pan, 0.16);
      for (let i = 0; i < 3; i++) {
        const dt = 0.015 + Math.random() * 0.065;
        const df = 2200 + Math.random() * 2800;
        this.playNoise(this.whiteBuffer, 0.028, 'bandpass', df, df * 0.75, 0.04 * v, 3.0, now + dt, pan + (Math.random() - 0.5) * 0.2, 0.2);
      }
      return;
    }

    if (surface === 'timber_deck') {
      // Hollow resonant wooden plank knock
      this.playTone('sine', 165 * pJitter, 94, 0.075, 0.155 * v, 0, pan, 0.18, 0.002);
      this.playTone('triangle', 390 * pJitter, 230, 0.05, 0.068 * v, 0.002, pan, 0.15, 0.002);
      this.playNoise(this.whiteBuffer, 0.036, 'bandpass', 1400 * pJitter, 600, 0.055 * v, 1.4, now, pan, 0.14);
    } else if (surface === 'slate_pagoda') {
      // Crisp ceramic Kawara slate tile clack
      this.playTone('triangle', 1040 * pJitter, 470, 0.032, 0.068 * v, 0, pan, 0.22, 0.001);
      this.playNoise(this.whiteBuffer, 0.038, 'bandpass', 2400 * pJitter, 900, 0.095 * v, 1.8, now, pan, 0.18);
      this.playTone('sine', 122 * pJitter, 62, 0.058, 0.1 * v, 0, pan, 0.12, 0.002);
    } else if (surface === 'palace_stone' || surface === 'palace_floor' || surface === 'bridge_stone') {
      // Solid chiseled stone / royal polished courtyard heel-toe clack + subtle echo
      this.playTone('sine', 148 * pJitter, 68, 0.058, 0.135 * v, 0, pan, 0.34, 0.002);
      this.playTone('triangle', 760 * pJitter, 340, 0.03, 0.058 * v, 0.002, pan, 0.36, 0.001);
      this.playNoise(this.whiteBuffer, 0.034, 'bandpass', 2600 * pJitter, 950, 0.08 * v, 1.5, now + 0.008, pan, 0.32);
    } else if (surface === 'industrial') {
      // Hollow steel deck ring
      this.playTone('sine', 240 * pJitter, 185, 0.1, 0.095 * v, 0, pan, 0.26, 0.002);
      this.playTone('triangle', 580 * pJitter, 540, 0.075, 0.042 * v, 0.002, pan, 0.28, 0.002);
      this.playNoise(this.whiteBuffer, 0.038, 'bandpass', 2800 * pJitter, 1100, 0.072 * v, 1.3, now, pan, 0.2);
    } else {
      // Solid damp rooftop concrete heel-toe thud + fine grit scatter
      this.playTone('sine', 114 * pJitter, 52, 0.06, 0.14 * v, 0, pan, 0.16, 0.002);
      this.playNoise(this.pinkBuffer, 0.048, 'lowpass', 820 * pJitter, 240, 0.12 * v, 0.9, now, pan, 0.16);
      this.playNoise(this.whiteBuffer, 0.028, 'highpass', 3000, 1700, 0.042 * v, 1.2, now + 0.014, pan, 0.12);
    }
  }

  // Heavy armored Samurai Boss footstep thud + faint plate armor rattle
  public playHeavyStep(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.92 + Math.random() * 0.16;
    this.playTone('sine', 82 * j, 34, 0.16, 0.24, 0, pan, 0.38, 0.003);
    this.playNoise(this.brownBuffer, 0.13, 'lowpass', 340, 95, 0.18, 0.7, now, pan, 0.35);
    this.playNoise(this.whiteBuffer, 0.038, 'highpass', 3600, 2100, 0.035, 2.0, now + 0.015, pan, 0.3);
  }

  // Steel grappling hook kunai launch *CLINK-ZIPPP* + metallic ledge anchor latch
  public playGrappleHook(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Rapid chain zip-whoosh upward
    this.playNoise(this.whiteBuffer, 0.19, 'bandpass', 1800, 4800, 0.2, 2.1, now, 0, 0.28);
    this.playTone('sine', 420, 1380, 0.16, 0.05, 0, 0, 0.24, 0.004);
    // Sharp steel hook biting into stone/wood ledge
    this.playTone('sine', 2150, 1720, 0.12, 0.09, 0.075, 0, 0.36, 0.001);
    this.playTone('triangle', 3400, 2850, 0.08, 0.055, 0.078, 0, 0.38, 0.001);
    this.playNoise(this.whiteBuffer, 0.04, 'highpass', 3200, 1800, 0.16, 1.3, now + 0.075, 0, 0.28);
  }

  // Rising Sky Leap vertical wind-spiral launch burst
  public playSkyLeap(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone('sine', 120, 480, 0.24, 0.12, 0, 0, 0.3, 0.005);
    this.playNoise(this.pinkBuffer, 0.28, 'bandpass', 480, 2800, 0.24, 0.9, now, 0, 0.34);
    this.playNoise(this.whiteBuffer, 0.16, 'highpass', 2400, 1200, 0.1, 1.2, now + 0.04, 0, 0.28);
  }

  // Hollow steel fire-escape rung or bamboo ladder clack + leather glove scuff
  public playLadderRung(style: 'steel' | 'bamboo' = 'steel', pan = 0): void {
    if (this.muted || !this.ctx) return;
    const j = 0.92 + Math.random() * 0.16;
    if (style === 'bamboo') {
      this.playTone('triangle', 510 * j, 340 * j, 0.055, 0.06, 0, pan, 0.2, 0.002);
      this.playTone('sine', 820 * j, 620 * j, 0.045, 0.028, 0.004, pan, 0.18, 0.002);
    } else {
      // Metallic tubular pipe partials
      this.playTone('sine', 640 * j, 610 * j, 0.11, 0.038, 0, pan, 0.28, 0.002);
      this.playTone('triangle', 1420 * j, 1380 * j, 0.085, 0.022, 0.001, pan, 0.28, 0.002);
      this.playNoise(this.whiteBuffer, 0.028, 'highpass', 2400, 1500, 0.028, 1.4, undefined, pan, 0.18);
    }
    // Subtle leather grip rustle
    this.playNoise(this.pinkBuffer, 0.045, 'bandpass', 1200, 620, 0.024, 1.0, undefined, pan, 0.12);
  }

  public playJump(isDouble = false): void {
    if (this.muted || !this.ctx) return;
    const j = 0.94 + Math.random() * 0.12;
    if (isDouble) {
      // Mid-air tuck cloth snap + tight spinning vortex whoosh
      this.playNoise(this.pinkBuffer, 0.17, 'bandpass', 620 * j, 2100 * j, 0.14, 0.95, undefined, 0, 0.24);
      this.playNoise(this.whiteBuffer, 0.055, 'highpass', 2600, 1400, 0.048, 1.1, undefined, 0, 0.18);
      this.playTone('sine', 190 * j, 410 * j, 0.11, 0.038, 0, 0, 0.18);
    } else {
      // Crisp boot push-off + robe rustle
      this.playTone('sine', 118 * j, 68, 0.07, 0.075, 0, 0, 0.14, 0.002);
      this.playNoise(this.pinkBuffer, 0.13, 'bandpass', 480 * j, 1420 * j, 0.11, 0.85, undefined, 0, 0.18);
    }
  }

  public playLand(heavy = false, wet = false, surface: FoleySurface = 'concrete'): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.9 + Math.random() * 0.2;

    // Two-beat heel+ball rooftop drop foley
    this.playTone('sine', (heavy ? 94 : 112) * j, 36, heavy ? 0.18 : 0.1, heavy ? 0.2 : 0.11, 0, 0, heavy ? 0.34 : 0.2, 0.002);
    this.playNoise(this.brownBuffer, heavy ? 0.19 : 0.1, 'lowpass', heavy ? 420 : 540, 95, heavy ? 0.2 : 0.11, 0.7, now, 0, heavy ? 0.3 : 0.18);

    if (wet) {
      this.playNoise(this.whiteBuffer, heavy ? 0.18 : 0.1, 'bandpass', 2200 * j, 580, heavy ? 0.14 : 0.09, 0.9, now, 0, 0.26);
      for (let i = 0; i < (heavy ? 6 : 3); i++) {
        const dt = 0.01 + Math.random() * 0.09;
        const df = 1800 + Math.random() * 3200;
        this.playNoise(this.whiteBuffer, 0.025, 'bandpass', df, df * 0.7, 0.032, 2.8, now + dt, (Math.random() - 0.5) * 0.4, 0.22);
      }
    } else if (surface === 'timber_deck') {
      this.playTone('triangle', 210 * j, 118, 0.12, heavy ? 0.12 : 0.075, 0.01, 0, 0.26, 0.002);
    } else if (surface === 'slate_pagoda') {
      this.playNoise(this.whiteBuffer, 0.065, 'bandpass', 2200 * j, 820, 0.085, 1.5, now, 0, 0.24);
    } else {
      // Concrete grit scatter on hard drop
      this.playNoise(this.whiteBuffer, heavy ? 0.12 : 0.06, 'bandpass', 2600, 900, heavy ? 0.08 : 0.045, 1.1, now + 0.012, 0, 0.2);
    }
  }

  public playVault(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Wet palm slap + crisp forward kick-over wind whoosh
    this.playTone('sine', 190, 88, 0.06, 0.095, 0, 0, 0.2, 0.002);
    this.playNoise(this.whiteBuffer, 0.045, 'bandpass', 1800, 800, 0.095, 1.3, now, 0, 0.18);
    this.playNoise(this.pinkBuffer, 0.16, 'bandpass', 640, 2250, 0.13, 0.9, now + 0.02, 0, 0.26);
  }

  public playSlide(): void {
    if (this.muted || !this.ctx) return;
    // Sustained gravelly wet rooftop boot-slide scrape + spray hiss
    this.playNoise(this.pinkBuffer, 0.34, 'bandpass', 1100, 420, 0.12, 0.9, undefined, 0, 0.22);
    this.playNoise(this.whiteBuffer, 0.28, 'highpass', 2800, 1400, 0.055, 1.1, undefined, 0, 0.2);
  }

  public playDash(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy sub-bass air displacement + tearing wind swoosh + trailing cloth snap
    this.playTone('sine', 145, 42, 0.19, 0.16, 0, 0, 0.3, 0.003);
    this.playNoise(this.brownBuffer, 0.22, 'lowpass', 620, 140, 0.2, 0.7, now, 0, 0.28);
    this.playNoise(this.pinkBuffer, 0.24, 'bandpass', 2400, 460, 0.19, 0.85, now, 0, 0.34);
    this.playNoise(this.whiteBuffer, 0.09, 'highpass', 3600, 1800, 0.075, 1.2, now + 0.03, 0, 0.26);
  }

  // Real-life forged katana air-cleave (*shing* + cloth snap) and heavy roundhouse kick whip!
  public playSlash(combo = 0, pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.94 + Math.random() * 0.12;

    if (combo === 2) {
      // High roundhouse kick: sharp cloth whipcrack + heavy low aerodynamic thump!
      this.playTone('sine', 176 * j, 42, 0.19, 0.28, 0, pan, 0.3, 0.003);
      this.playNoise(this.brownBuffer, 0.21, 'lowpass', 520, 120, 0.25, 0.8, now, pan, 0.28);
      this.playNoise(this.pinkBuffer, 0.2, 'bandpass', 1880 * j, 410, 0.26, 0.9, now, pan, 0.28);
      this.playNoise(this.whiteBuffer, 0.065, 'highpass', 3200, 1600, 0.14, 1.5, now + 0.035, pan, 0.24);
      return;
    }

    // Real katana blade slicing rain-heavy air: metallic shimmer + high-velocity whistle + cloth snap
    const pitch = combo === 0 ? 1.0 : 1.18;
    this.playNoise(this.pinkBuffer, 0.18, 'bandpass', 2700 * pitch * j, 620 * pitch, 0.25, 1.4, now, pan, 0.3);
    this.playNoise(this.whiteBuffer, 0.14, 'bandpass', 5800 * pitch * j, 2200 * pitch, 0.14, 2.6, now + 0.01, pan, 0.34);
    // Crisp steel blade edge whistle
    this.playTone('sine', 1980 * pitch * j, 1220 * pitch, 0.13, 0.036, 0.006, pan, 0.36, 0.006);
    // Haori/cloth sleeve snap
    this.playNoise(this.brownBuffer, 0.13, 'lowpass', 540, 180, 0.12, 0.7, now, pan, 0.18);
  }

  // Authentic forged-steel katana deflect clash (inharmonic modal bell partials + spark crack)
  public playParry(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.97 + Math.random() * 0.06;

    // Sharp instantaneous steel impact transient crack
    this.playNoise(this.whiteBuffer, 0.055, 'highpass', 3400, 1900, 0.22, 1.4, now, pan, 0.45);
    this.playTone('sine', 220, 95, 0.055, 0.09, 0, pan, 0.25, 0.001);

    // 7 inharmonic forged steel blade partials creating realistic shimmering ring!
    const partials: Array<[number, number, number]> = [
      [1480 * j, 0.44, 0.075],
      [2190 * j, 0.52, 0.065],
      [2845 * j, 0.48, 0.052],
      [3410 * j, 0.38, 0.044],
      [4280 * j, 0.34, 0.036],
      [5120 * j, 0.26, 0.028],
      [6040 * j, 0.2, 0.02],
    ];
    for (const [freq, dur, vol] of partials) {
      this.playTone('sine', freq, freq * 0.994, dur, vol, 0.001, pan, 0.55, 0.001);
    }
  }

  // Crisp steel wrist flick + rhythmic Doppler spin-whir
  public playShurikenThrow(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.93 + Math.random() * 0.14;

    // Metallic fingertip release glint
    this.playTone('sine', 3400 * j, 2200 * j, 0.035, 0.028, 0, pan, 0.24, 0.001);
    // Spinning air-slice pulses
    this.playNoise(this.whiteBuffer, 0.095, 'bandpass', 4800 * j, 1500, 0.1, 2.2, now, pan, 0.26);
    this.playNoise(this.pinkBuffer, 0.08, 'bandpass', 2400 * j, 1100, 0.065, 1.8, now + 0.045, pan, 0.22);
  }

  // Visceral flesh/armor shear impact + low-end punch
  public playHit(isSword = true, pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.9 + Math.random() * 0.2;

    if (isSword) {
      // Meaty shear + heavy chest thump + steel follow-through
      this.playTone('sine', 156 * j, 42, 0.17, 0.27, 0, pan, 0.28, 0.002);
      this.playNoise(this.pinkBuffer, 0.14, 'bandpass', 1800 * j, 340, 0.27, 1.0, now, pan, 0.26);
      this.playNoise(this.whiteBuffer, 0.055, 'highpass', 3200, 1400, 0.14, 1.4, now, pan, 0.24);
    } else {
      // Sharp shuriken impact *thwip-thunk*
      this.playTone('sine', 196 * j, 58, 0.1, 0.17, 0, pan, 0.2, 0.002);
      this.playNoise(this.whiteBuffer, 0.068, 'bandpass', 2600 * j, 750, 0.18, 1.5, now, pan, 0.22);
    }
  }

  public playEnemyDefeat(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Deep dramatic taiko body collapse + fading wind puff + faint dropped steel clink
    this.playTone('sine', 124, 38, 0.34, 0.2, 0, pan, 0.45, 0.004);
    this.playNoise(this.brownBuffer, 0.32, 'lowpass', 540, 120, 0.18, 0.7, now, pan, 0.4);
    this.playNoise(this.pinkBuffer, 0.24, 'bandpass', 1500, 420, 0.1, 1.1, now + 0.04, pan, 0.35);
    this.playTone('sine', 2680, 2610, 0.16, 0.02, 0.12, pan, 0.5, 0.001);
  }

  public playHurt(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone('sine', 118, 36, 0.28, 0.26, 0, 0, 0.34, 0.002);
    this.playNoise(this.brownBuffer, 0.24, 'lowpass', 480, 95, 0.22, 0.8, now, 0, 0.3);
    this.playNoise(this.whiteBuffer, 0.08, 'bandpass', 2400, 680, 0.11, 1.3, now, 0, 0.25);
  }

  // Delicate Japanese bronze wind-chime (fūrin) ring on pickups
  public playPickup(): void {
    if (this.muted || !this.ctx) return;
    this.playTone('sine', 1175, 1170, 0.36, 0.058, 0, 0, 0.52, 0.002);
    this.playTone('sine', 2350, 2342, 0.28, 0.03, 0.004, 0, 0.52, 0.002);
    this.playTone('sine', 1568, 1562, 0.42, 0.048, 0.07, 0, 0.56, 0.002);
  }

  // Deep hammered Japanese temple bronze bell (bonsho) with wooden striker mallet thud
  public playStartGong(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Wooden striker thud
    this.playNoise(this.brownBuffer, 0.11, 'lowpass', 420, 110, 0.22, 0.8, now, 0, 0.42);
    // Authentic inharmonic temple bell partials decaying into city night air
    const bell: Array<[number, number, number, number]> = [
      [110, 1.75, 0.2, 0],
      [221.4, 1.45, 0.09, 0.003],
      [294.2, 1.2, 0.055, 0.005],
      [443.1, 1.0, 0.038, 0.008],
      [622.5, 0.78, 0.022, 0.012],
    ];
    for (const [f, d, v, delay] of bell) {
      this.playTone('sine', f, f * 0.996, d, v, delay, 0, 0.68, 0.006);
    }
  }

  public playGameOver(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playNoise(this.brownBuffer, 0.65, 'lowpass', 320, 80, 0.16, 0.7, now, 0, 0.5);
    this.playTone('sine', 165, 162, 0.95, 0.14, 0, 0, 0.62, 0.008);
    this.playTone('sine', 130.8, 127, 1.25, 0.15, 0.28, 0, 0.68, 0.01);
    this.playTone('sine', 98, 92, 1.65, 0.18, 0.62, 0, 0.72, 0.012);
  }

  // Heavy twin-katana METAL-ON-METAL sword clash (*CLANG-SHIIING* + rattling steel harmonics!)
  public playSwordClash(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.96 + Math.random() * 0.08;

    // Massive impact transient crack
    this.playNoise(this.whiteBuffer, 0.085, 'highpass', 2400, 1100, 0.3, 1.2, now, pan, 0.52);
    this.playTone('sine', 175, 62, 0.12, 0.18, 0, pan, 0.35, 0.001);

    // Rich twin forged steel inharmonic resonance ringing into the palace courtyard
    const steel: Array<[number, number, number, number]> = [
      [880 * j, 0.62, 0.085, 0],
      [1318 * j, 0.68, 0.08, 0.002],
      [1872 * j, 0.58, 0.072, 0.001],
      [2510 * j, 0.54, 0.06, 0.004],
      [3290 * j, 0.48, 0.052, 0.002],
      [4120 * j, 0.38, 0.044, 0.003],
      [5340 * j, 0.32, 0.036, 0.005],
      [6480 * j, 0.24, 0.028, 0.002],
    ];
    for (const [f, d, v, delay] of steel) {
      this.playTone('sine', f, f * 0.992, d, v, delay, pan, 0.65, 0.001);
    }
    // Slight secondary rattle scrape as blades slide off each other
    this.playNoise(this.whiteBuffer, 0.14, 'bandpass', 4600, 1900, 0.12, 2.2, now + 0.05, pan, 0.45);
  }

  // Splintering hardwood crack for tables, chairs, and wooden crates
  public playWoodBreak(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.88 + Math.random() * 0.24;

    // Initial dry wood snap + low body hollow thump
    this.playTone('triangle', 220 * j, 78, 0.14, 0.19, 0, pan, 0.3, 0.002);
    this.playNoise(this.brownBuffer, 0.14, 'lowpass', 720, 160, 0.2, 0.8, now, pan, 0.28);
    this.playNoise(this.whiteBuffer, 0.09, 'bandpass', 1800 * j, 520, 0.22, 1.5, now, pan, 0.26);

    // Clustered splinter crackles
    for (let i = 0; i < 4; i++) {
      const dt = 0.02 + Math.random() * 0.09;
      const f = 920 + Math.random() * 1400;
      this.playNoise(this.whiteBuffer, 0.032, 'bandpass', f, f * 0.55, 0.11, 2.4, now + dt, pan + (Math.random() - 0.5) * 0.25, 0.22);
    }
  }

  // Sparkling crystalline glass shattering for palace shoji/glass windows & vases
  public playGlassBreak(pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Sharp brittle shatter burst
    this.playNoise(this.whiteBuffer, 0.11, 'highpass', 3600, 1800, 0.24, 1.2, now, pan, 0.42);
    // Cascading twinkling glass shards
    for (let i = 0; i < 9; i++) {
      const dt = Math.random() * 0.22;
      const f = 2600 + Math.random() * 4800;
      this.playTone('sine', f, f * 0.96, 0.06 + Math.random() * 0.11, 0.038 + Math.random() * 0.022, dt, pan + (Math.random() - 0.5) * 0.35, 0.48, 0.001);
    }
  }

  // Subtle floor bounce clack for flying wood planks or tumbling glass shards
  public playDebrisBounce(kind: 'wood' | 'glass' | 'ceramic', pan = 0): void {
    if (this.muted || !this.ctx) return;
    if (kind === 'glass' || kind === 'ceramic') {
      const f = 2800 + Math.random() * 3400;
      this.playTone('sine', f, f * 0.97, 0.045, 0.018, 0, pan, 0.3, 0.001);
    } else {
      const f = 260 + Math.random() * 220;
      this.playTone('triangle', f, f * 0.65, 0.045, 0.028, 0, pan, 0.18, 0.001);
    }
  }

  // Majestic golden royal chime chord upon reclaiming the stolen Crown
  public playCrownClaim(): void {
    if (this.muted || !this.ctx) return;
    const chord = [587.33, 880.0, 1174.66, 1760.0];
    chord.forEach((f, idx) => {
      this.playTone('sine', f, f * 0.999, 1.45 - idx * 0.18, 0.1 - idx * 0.016, idx * 0.065, 0, 0.72, 0.012);
    });
    this.playNoise(this.brownBuffer, 0.35, 'lowpass', 320, 90, 0.16, 0.8, undefined, 0, 0.45);
  }

  // Massive palace-roof-to-river plunge water splash fountain!
  public playRiverDive(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy body impact boom
    this.playTone('sine', 135, 36, 0.42, 0.3, 0, 0, 0.52, 0.004);
    // Huge roaring foaming splash crest
    this.playNoise(this.brownBuffer, 0.85, 'lowpass', 680, 140, 0.32, 0.6, now, 0, 0.6);
    this.playNoise(this.pinkBuffer, 1.15, 'bandpass', 1800, 320, 0.28, 0.7, now + 0.02, 0, 0.65);
    this.playNoise(this.whiteBuffer, 0.72, 'highpass', 2600, 900, 0.16, 0.9, now + 0.03, 0, 0.55);
    // Bubbling churning water tail
    for (let i = 0; i < 8; i++) {
      const dt = 0.14 + Math.random() * 0.75;
      const f = 420 + Math.random() * 980;
      this.playTone('sine', f, f * 1.45, 0.085, 0.032, dt, (Math.random() - 0.5) * 0.7, 0.45, 0.004);
    }
  }

  private preloadVoices(): void {
    if (this.voiceLoadStarted || !this.ctx) return;
    this.voiceLoadStarted = true;
    const ctx = this.ctx;

    const loadBuffer = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    void loadBuffer(PLAYER_VOICE_URL).then((buf) => {
      if (!buf || !this.ctx) return;
      this.playerVoiceBuffer = buf;
      if (this.pendingPlayerVoice && !this.muted && this.isPlayingState) {
        this.pendingPlayerVoice = false;
        this.playPlayerVoice(true);
      }
    });

    ENEMY_VOICE_URLS.forEach((url, idx) => {
      void loadBuffer(url).then((buf) => {
        if (!buf) return;
        this.enemyVoiceBuffers[idx] = buf;
      });
    });
  }

  public stopVoices(): void {
    this.pendingPlayerVoice = false;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // already ended
      }
      this.activeVoiceSource = null;
    }
  }

  private playVoiceBuffer(
    buffer: AudioBuffer,
    volume: number,
    pan: number,
    reverbSend: number,
    playbackRate = 1,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || !this.dryBus) return;
    this.stopVoices();

    const ctx = this.ctx;
    const startAt = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startAt);

    src.connect(gain);

    let outNode: AudioNode = gain;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      gain.connect(panner);
      outNode = panner;
    }

    outNode.connect(this.dryBus);
    if (this.reverbBus && reverbSend > 0) {
      const wet = ctx.createGain();
      wet.gain.value = reverbSend;
      outNode.connect(wet);
      wet.connect(this.reverbBus);
    }

    this.activeVoiceSource = src;
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
    };
    src.start(startAt);
  }

  // Main character voice line (Pavitra)
  public playPlayerVoice(force = false, delay = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!force) {
      if (now - this.lastPlayerVoiceAt < 8.5 || now - this.lastAnyVoiceAt < 3.6) return;
    }
    if (!this.playerVoiceBuffer) {
      if (force) this.pendingPlayerVoice = true;
      return;
    }
    this.pendingPlayerVoice = false;
    this.lastPlayerVoiceAt = now + delay;
    this.lastAnyVoiceAt = now + delay;
    this.playVoiceBuffer(this.playerVoiceBuffer, 0.92, 0, 0.16, 1.0, delay);
  }

  // Enemy / Samurai voice line (Venkat clips 0 & 1)
  public playEnemyVoice(pan = 0, variant?: 0 | 1, force = false, playbackRate = 1): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!force) {
      if (now - this.lastEnemyVoiceAt < 8.2 || now - this.lastAnyVoiceAt < 3.8) return;
    }
    const chosen: 0 | 1 = variant ?? this.nextEnemyVoiceVariant;
    const alt: 0 | 1 = chosen === 0 ? 1 : 0;
    const buf = this.enemyVoiceBuffers[chosen] ?? this.enemyVoiceBuffers[alt];
    if (!buf) return;

    this.nextEnemyVoiceVariant = alt;
    this.lastEnemyVoiceAt = now;
    this.lastAnyVoiceAt = now;
    this.playVoiceBuffer(buf, 0.88, pan, 0.22, playbackRate, 0);
  }

  public playSwimStroke(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.9 + Math.random() * 0.2;
    this.playNoise(this.pinkBuffer, 0.28, 'bandpass', 720 * j, 320, 0.16, 0.9, now, (Math.random() - 0.5) * 0.25, 0.28);
    this.playNoise(this.whiteBuffer, 0.16, 'bandpass', 2100 * j, 900, 0.08, 1.4, now + 0.04, 0, 0.22);
    this.playTone('sine', 160 * j, 95, 0.12, 0.032, 0, 0, 0.16);
  }

  public dispose(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    this.stopVoices();
    this.music.dispose();
    try {
      this.rainSource?.stop();
      this.highRainSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.rainSource = null;
    this.highRainSource = null;
    this.rainGain = null;
    this.rainFilter = null;
    this.highRainGain = null;
    this.playerVoiceBuffer = null;
    this.enemyVoiceBuffers = [null, null];
    this.voiceLoadStarted = false;
    this.unlocked = false;
  }
}
