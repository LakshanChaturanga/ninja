// Procedural Japanese Ninja-Style Background Music Engine (Web Audio API)
// Uses traditional Hirajoshi / In-Sen pentatonic scales with shamisen plucks,
// taiko war drums, wooden hyoshigi clappers, and moody shakuhachi bamboo flute phrases.

export type MusicMood = 'idle' | 'chase' | 'boss' | 'victory';

// D Hirajoshi / In-Sen frequencies (Hz)
const BASS_SCALE = [73.42, 77.78, 98.0, 110.0, 116.54, 146.83]; // D2, Eb2, G2, A2, Bb2, D3
const SHAMISEN_SCALE = [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0];
const FLUTE_SCALE = [293.66, 311.13, 392.0, 440.0, 523.25, 587.33, 622.25, 783.99];

const MENU_RIFF = [0, -1, 3, 2, 0, -1, 4, 3, 2, -1, 1, 0, 5, -1, 3, 2];
const MENU_FLUTE = [0, -1, -1, 2, 3, -1, 2, -1, 1, -1, 0, -1, 5, -1, 3, -1];
const CHASE_RIFF = [0, 3, 2, 0, 4, 3, 1, 0, 0, 5, 3, 2, 4, 3, 2, 1];
const BOSS_RIFF = [0, 0, 5, 4, 3, 0, 6, 5, 4, 3, 2, 0, 7, 5, 3, 1];
const FLUTE_PHRASE = [0, -1, 3, -1, 2, 1, 0, -1, 5, -1, 4, 3, 2, -1, 3, -1];
const BOSS_FLUTE = [5, -1, 6, 5, 3, -1, 2, 1, 0, -1, 3, 5, 6, 7, 5, -1];

export class NinjaMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timer: number | null = null;
  private step = 0;
  private mood: MusicMood = 'idle';
  private muted = false;
  private globalMuted = false;

  public attach(ctx: AudioContext): void {
    if (this.ctx === ctx) return;
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.getEffectiveGain();
    this.masterGain.connect(ctx.destination);

    // Short noise burst buffer for taiko skin & shakuhachi breath
    const len = Math.floor(ctx.sampleRate * 0.4);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = Math.random() * 2 - 1;
    }

    this.restartSequencer();
  }

  private getEffectiveGain(): number {
    if (this.muted || this.globalMuted) return 0;
    if (this.mood === 'idle') return 0.24;
    if (this.mood === 'victory') return 0.2;
    if (this.mood === 'boss') return 0.28;
    return 0.23;
  }

  public setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), this.ctx.currentTime, 0.25);
    }
    this.restartSequencer();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), this.ctx.currentTime, 0.08);
    }
  }

  public setGlobalMuted(muted: boolean): void {
    this.globalMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private restartSequencer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.ctx) return;

    // 16th-note step duration based on dramatic mood tempo
    const stepMs =
      this.mood === 'boss' ? 142 : this.mood === 'chase' ? 168 : this.mood === 'victory' ? 240 : 215;

    // Kick off beat 0 right away when context is already running so menu music feels instant
    if (this.ctx.state === 'running' && !this.muted && !this.globalMuted) {
      this.tick(this.step);
      this.step = (this.step + 1) % 32;
    }

    this.timer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      if (this.muted || this.globalMuted) return;
      this.tick(this.step);
      this.step = (this.step + 1) % 32;
    }, stepMs);
  }

  private tick(s: number): void {
    const idx = s % 16;
    const isBoss = this.mood === 'boss';
    const isChase = this.mood === 'chase';
    const isVictory = this.mood === 'victory';

    if (isVictory) {
      // Serene heroic Japanese flute & koto arpeggio by the moonlit river
      if (idx % 4 === 0) {
        const note = SHAMISEN_SCALE[(idx / 4) % 5 + 2];
        this.playShamisen(note, 0.45, 0.14);
      }
      if (idx % 8 === 0) {
        this.playFlute(FLUTE_SCALE[s < 16 ? 3 : 5], 1.35, 0.11);
      }
      if (s === 0) {
        this.playTaiko(74, 0.18, true);
      }
      return;
    }

    if (this.mood === 'idle') {
      // Iconic nocturnal Japanese ninja menu theme: shamisen riff, taiko pulse, hyoshigi & shakuhachi
      if (idx === 0 || idx === 8 || idx === 14) {
        this.playTaiko(idx === 0 ? 68 : 88, idx === 0 ? 0.25 : 0.16, idx === 0);
      }
      if (idx === 4 || idx === 12) {
        this.playHyoshigi(0.065);
      }
      const mDeg = MENU_RIFF[idx];
      if (mDeg >= 0) {
        this.playShamisen(SHAMISEN_SCALE[mDeg], 0.34, 0.16);
      }
      if (idx === 0) {
        this.playBassDrone(BASS_SCALE[s < 16 ? 0 : 2], 2.2, 0.14);
      }
      const fDeg = MENU_FLUTE[idx];
      if (fDeg >= 0) {
        this.playFlute(FLUTE_SCALE[fDeg], 0.72, 0.105);
      }
      return;
    }

    // Active CHASE or BOSS Battle
    // 1. Driving Taiko war drums
    if (isBoss) {
      if (idx === 0 || idx === 3 || idx === 6 || idx === 8 || idx === 11 || idx === 14) {
        this.playTaiko(idx % 8 === 0 ? 70 : 92, idx % 8 === 0 ? 0.34 : 0.22, idx % 8 === 0);
      }
      // Crisp wooden hyoshigi clapper syncopation
      if (idx === 4 || idx === 12 || idx === 15) {
        this.playHyoshigi(0.11);
      }
    } else if (isChase) {
      if (idx === 0 || idx === 6 || idx === 8 || idx === 13) {
        this.playTaiko(idx === 0 || idx === 8 ? 72 : 96, idx === 0 || idx === 8 ? 0.28 : 0.18, idx === 0);
      }
      if (idx === 4 || idx === 12) {
        this.playHyoshigi(0.085);
      }
    }

    // 2. Plucking rhythmic Shamisen ostinato riff
    const riff = isBoss ? BOSS_RIFF : CHASE_RIFF;
    const playPluck = isBoss || idx % 2 === 0 || idx === 7 || idx === 15;
    if (playPluck) {
      const note = SHAMISEN_SCALE[riff[idx]];
      this.playShamisen(note, isBoss ? 0.24 : 0.29, isBoss ? 0.19 : 0.15);
    }

    // 3. Sub bass root drone every bar
    if (idx === 0) {
      const root = BASS_SCALE[s < 16 ? 0 : isBoss ? 1 : 2];
      this.playBassDrone(root, isBoss ? 1.8 : 2.1, 0.15);
    }

    // 4. Expressive Shakuhachi bamboo flute melody over bar 2
    if (s >= 16 || isBoss) {
      const melody = isBoss ? BOSS_FLUTE : FLUTE_PHRASE;
      const deg = melody[idx];
      if (deg >= 0) {
        this.playFlute(FLUTE_SCALE[deg], isBoss ? 0.42 : 0.62, isBoss ? 0.11 : 0.095);
      }
    }
  }

  // Sharp plucked wooden shamisen string synthesis
  private playShamisen(freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    // Authentic shamisen slight downward pitch-snap on attack
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 4.2, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.15, now + dur * 0.85);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Breathy traditional shakuhachi bamboo flute tone
  private playFlute(freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    // Expressive Japanese slide into pitch
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + Math.min(0.11, dur * 0.3));

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = freq * 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);

    // Subtle breathy air noise chiff on flute attack
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.2;
      bp.Q.value = 3.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(vol * 0.35, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + dur * 0.65);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now, Math.random() * 0.15, Math.min(0.38, dur));
    }

    lfo.start(now);
    osc.start(now);
    osc.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);
  }

  // Deep resonant Japanese Taiko drum hit
  private playTaiko(freq: number, vol: number, big: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = big ? 0.56 : 0.28;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.48, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + dur * 0.7);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);

    // Crisp skin slap transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = big ? 420 : 680;
      lp.Q.value = 1.1;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(vol * 0.32, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.masterGain);
      n.start(now, Math.random() * 0.2, 0.1);
    }
  }

  // Crisp wooden hyoshigi percussion click
  private playHyoshigi(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2150, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.04);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  private playBassDrone(freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  public dispose(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.ctx = null;
    this.masterGain = null;
  }
}
