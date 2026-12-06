import type { SoundProfileId } from '../types/typewriter';

type AudioKeyType = 'char' | 'space' | 'backspace' | 'return' | 'bell' | 'lamp' | 'ui';

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

class TypewriterSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as WebkitWindow).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
      } catch (_err) {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      try {
        this.ctx.resume();
      } catch (_err) {
        // Ignore resume rejection prior to user gesture
      }
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public play(
    type: AudioKeyType,
    profile: SoundProfileId,
    volume = 0.78
  ): void {
    if (profile === 'silent' || volume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.min(1, Math.max(0.05, volume)), now);
    masterGain.connect(ctx.destination);

    const jitter = 0.92 + Math.random() * 0.16;

    if (type === 'lamp') {
      this.playLampSwitch(ctx, masterGain, now);
      return;
    }

    if (type === 'ui') {
      this.playSoftTick(ctx, masterGain, now, 1100 * jitter, 0.14);
      return;
    }

    if (type === 'bell') {
      this.playBell(ctx, masterGain, now);
      return;
    }

    if (type === 'return') {
      this.playCarriageReturn(ctx, masterGain, now, profile);
      return;
    }

    if (profile === 'typewriter') {
      this.playVintageTypewriter(ctx, masterGain, now, type, jitter);
    } else if (profile === 'creamy') {
      this.playCreamyMechanical(ctx, masterGain, now, type, jitter);
    } else if (profile === 'clicky') {
      this.playCrispClicky(ctx, masterGain, now, type, jitter);
    }
  }

  private playVintageTypewriter(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    type: AudioKeyType,
    jitter: number
  ): void {
    // 1. Sharp metallic striker impact burst (bandpassed white noise)
    const strikeSrc = ctx.createBufferSource();
    strikeSrc.buffer = this.noiseBuffer;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(
      type === 'space' ? 1350 * jitter : type === 'backspace' ? 2100 * jitter : 2850 * jitter,
      now
    );
    band.Q.setValueAtTime(type === 'space' ? 1.8 : 2.6, now);

    const strikeGain = ctx.createGain();
    const strikeAmp = type === 'backspace' ? 0.32 : type === 'space' ? 0.55 : 0.62;
    strikeGain.gain.setValueAtTime(0.001, now);
    strikeGain.gain.exponentialRampToValueAtTime(strikeAmp, now + 0.0025);
    strikeGain.gain.exponentialRampToValueAtTime(0.001, now + (type === 'space' ? 0.06 : 0.038));

    strikeSrc.connect(band);
    band.connect(strikeGain);
    strikeGain.connect(dest);
    strikeSrc.start(now);
    strikeSrc.stop(now + 0.07);

    // 2. Platen rubber roller thud (low resonant sine/triangle)
    const thudOsc = ctx.createOscillator();
    thudOsc.type = 'triangle';
    const baseFreq = type === 'space' ? 118 * jitter : type === 'backspace' ? 185 * jitter : 165 * jitter;
    thudOsc.frequency.setValueAtTime(baseFreq, now);
    thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.048);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(type === 'space' ? 0.42 : 0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    thudOsc.connect(thudGain);
    thudGain.connect(dest);
    thudOsc.start(now);
    thudOsc.stop(now + 0.06);

    // 3. Secondary mechanical typebar return click (~24ms later)
    if (type === 'char') {
      const recoilTime = now + 0.022 + Math.random() * 0.008;
      const recoilOsc = ctx.createOscillator();
      recoilOsc.type = 'sine';
      recoilOsc.frequency.setValueAtTime(3400 * jitter, recoilTime);
      recoilOsc.frequency.exponentialRampToValueAtTime(1400, recoilTime + 0.015);

      const recoilGain = ctx.createGain();
      recoilGain.gain.setValueAtTime(0.075, recoilTime);
      recoilGain.gain.exponentialRampToValueAtTime(0.001, recoilTime + 0.018);

      recoilOsc.connect(recoilGain);
      recoilGain.connect(dest);
      recoilOsc.start(recoilTime);
      recoilOsc.stop(recoilTime + 0.022);
    }
  }

  private playCreamyMechanical(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    type: AudioKeyType,
    jitter: number
  ): void {
    // Deep damped PBT thock
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = type === 'space' ? 165 * jitter : type === 'backspace' ? 235 * jitter : 265 * jitter;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(type === 'space' ? 0.55 : 0.44, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.065);

    // Soft filtered tactile pop
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(type === 'space' ? 750 * jitter : 1150 * jitter, now);
    lp.Q.setValueAtTime(1.4, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.035);
  }

  private playCrispClicky(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    type: AudioKeyType,
    jitter: number
  ): void {
    // High click-jacket snap
    const snap = ctx.createOscillator();
    snap.type = 'square';
    snap.frequency.setValueAtTime((type === 'space' ? 2400 : 3900) * jitter, now);
    snap.frequency.exponentialRampToValueAtTime(980, now + 0.014);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, now);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.16, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);

    snap.connect(hp);
    hp.connect(sGain);
    sGain.connect(dest);
    snap.start(now);
    snap.stop(now + 0.02);

    // Bottom-out housing clack
    const clack = ctx.createBufferSource();
    clack.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900 * jitter, now + 0.006);
    bp.Q.setValueAtTime(2.0, now + 0.006);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.32, now + 0.006);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    clack.connect(bp);
    bp.connect(cGain);
    cGain.connect(dest);
    clack.start(now + 0.006);
    clack.stop(now + 0.04);
  }

  private playCarriageReturn(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    profile: SoundProfileId
  ): void {
    // Mechanical zip ratchet (5 micro ticks)
    const ticks = profile === 'typewriter' ? 6 : 3;
    for (let i = 0; i < ticks; i += 1) {
      const t = now + i * 0.022;
      this.playSoftTick(ctx, dest, t, 1400 + i * 160, 0.14 - i * 0.012);
    }

    // Classic typewriter bell chime on vintage profile
    if (profile === 'typewriter') {
      this.playBell(ctx, dest, now + 0.02);
    } else {
      // Deep enter thock
      this.playCreamyMechanical(ctx, dest, now, 'space', 0.92);
    }
  }

  private playBell(ctx: AudioContext, dest: AudioNode, now: number): void {
    const partials = [
      { freq: 2480, amp: 0.16, decay: 0.55 },
      { freq: 4960, amp: 0.06, decay: 0.34 },
      { freq: 7410, amp: 0.025, decay: 0.2 },
    ];
    for (let i = 0; i < partials.length; i += 1) {
      const p = partials[i];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.exponentialRampToValueAtTime(p.amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, now + p.decay);

      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + p.decay + 0.03);
    }
  }

  private playLampSwitch(ctx: AudioContext, dest: AudioNode, now: number): void {
    // Tactile toggle switch double-click
    this.playSoftTick(ctx, dest, now, 1850, 0.24);
    this.playSoftTick(ctx, dest, now + 0.028, 920, 0.2);
  }

  private playSoftTick(
    ctx: AudioContext,
    dest: AudioNode,
    at: number,
    freq: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, at + 0.015);

    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.01, amp), at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.018);

    osc.connect(g);
    g.connect(dest);
    osc.start(at);
    osc.stop(at + 0.022);
  }
}

export const soundEngine = new TypewriterSoundEngine();
