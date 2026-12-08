// Procedural Web Audio API sound engine for BoundlessRNG
// Produces crystalline ethereal ticks, harmonic chimes, and cosmic rarity chords

class EtherealAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.055);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playRollTick(step: number, total: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ratio = total > 0 ? step / total : 0;
    const freq = 260 + ratio * 420;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.045);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playWheelTick(rarityIndex: number, progress: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isRareBait = rarityIndex >= 7;
    const baseFreq = isRareBait ? 760 + rarityIndex * 32 : 340 + progress * 240;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isRareBait ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isRareBait ? 1.25 : 0.72), now + 0.04);
    const vol = isRareBait ? 0.055 : 0.026 + progress * 0.014;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isRareBait ? 0.14 : 0.055));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isRareBait ? 0.15 : 0.06));
  }

  public playNearMiss(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.24);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playReveal(rarityIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Harmonic scales that ascend and widen with rarity tier
    const chords: number[][] = [
      [330, 440], // Starter
      [349.23, 440, 523.25], // Common
      [392, 493.88, 587.33], // Decent
      [440, 554.37, 659.25], // Uncommon
      [392, 493.88, 587.33, 739.99], // Rare
      [329.63, 415.3, 493.88, 659.25, 830.61], // Epic
      [293.66, 440, 587.33, 739.99, 880], // Legendary
      [261.63, 392, 493.88, 659.25, 783.99, 1046.5], // Mythical
      [293.66, 440, 554.37, 659.25, 880, 1174.66], // Divine
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.5], // Prismatic
      [220, 329.63, 493.88, 659.25, 830.61, 1318.5], // Celestial
      [196, 293.66, 440, 587.33, 783.99, 1174.66, 1567.98], // Astral
      [174.61, 261.63, 392, 523.25, 659.25, 987.77, 1567.98], // Transcendent
      [146.83, 220, 329.63, 440, 587.33, 880, 1318.5, 1760], // Godlike
      [110, 164.81, 246.94, 369.99, 554.37, 830.61, 1244.51, 1975.53], // ???
    ];

    const notes = chords[Math.min(chords.length - 1, Math.max(0, rarityIndex))];
    const duration = 0.45 + rarityIndex * 0.22;
    const stagger = rarityIndex >= 7 ? 0.065 : 0.028;

    // Sub-bass celestial drop for Epic+
    if (rarityIndex >= 5) {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(rarityIndex >= 10 ? 92 : 110, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + Math.min(2.2, duration * 0.8));
      subGain.gain.setValueAtTime(rarityIndex >= 7 ? 0.14 : 0.07, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(2.4, duration));
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + Math.min(2.5, duration + 0.05));
    }

    notes.forEach((freq, i) => {
      const t = now + i * stagger;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      if (rarityIndex >= 11) {
        osc.detune.setValueAtTime((i - notes.length / 2) * 5, t);
      }
      const vol = (0.045 / Math.sqrt(notes.length)) * (1 + rarityIndex * 0.05);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.06);
    });
  }

  public playUpgrade(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  public playEquip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 659.25].forEach((freq, i) => {
      const t = now + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.035, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playSell(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const t = now + i * 0.032;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.032, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playBooster(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      const t = now + i * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public playGlitchAnomaly(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep spacetime tear sub-drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 1.8);
    sg.gain.setValueAtTime(0.11, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 2.0);

    // Rapid glitched frequency shards
    const shards = [1840, 290, 2410, 412, 3120, 175, 1980, 620, 2890, 110];
    shards.forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.setValueAtTime(f * (i % 2 === 0 ? 0.45 : 1.8), t + 0.03);
      g.gain.setValueAtTime(0.024, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.072);
    });
  }

  public playImpactDrop(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Edit-style punchy sub-bass drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(heavy ? 165 : 130, now);
    sub.frequency.exponentialRampToValueAtTime(heavy ? 26 : 36, now + (heavy ? 0.95 : 0.45));
    sg.gain.setValueAtTime(heavy ? 0.22 : 0.12, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 1.05 : 0.5));
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + (heavy ? 1.1 : 0.55));

    // Crisp transient snap
    const snap = ctx.createOscillator();
    const snapG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(heavy ? 1900 : 1200, now);
    snap.frequency.exponentialRampToValueAtTime(140, now + 0.055);
    snapG.gain.setValueAtTime(heavy ? 0.1 : 0.055, now);
    snapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    snap.connect(snapG);
    snapG.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.08);
  }

  public playPrismaticChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 2093];
    scale.forEach((f, i) => {
      const t = now + i * 0.052;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.detune.setValueAtTime((i - 5) * 4, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  public playAnomalySymphony(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Slow ominous heartbeat (0.0s - 1.3s)
    [0, 0.42, 0.88].forEach((offset, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(78 - idx * 8, now + offset);
      o.frequency.exponentialRampToValueAtTime(28, now + offset + 0.34);
      g.gain.setValueAtTime(0.18, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.38);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + offset);
      o.stop(now + offset + 0.42);
    });

    // 2. Rising dimensional tension sweep (1.2s - 4.4s)
    const riser = ctx.createOscillator();
    const rg = ctx.createGain();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(65, now + 1.2);
    riser.frequency.exponentialRampToValueAtTime(880, now + 4.4);
    rg.gain.setValueAtTime(0.001, now + 1.2);
    rg.gain.linearRampToValueAtTime(0.06, now + 4.25);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 4.55);
    riser.connect(rg);
    rg.connect(ctx.destination);
    riser.start(now + 1.2);
    riser.stop(now + 4.6);

    // 3. Fractured static shards during impact frames (1.4s - 3.0s)
    const shards = [2100, 320, 2940, 180, 3400, 440, 1720, 260, 3900, 145];
    shards.forEach((f, i) => {
      const t = now + 1.4 + i * 0.14;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(f, t);
      o.frequency.setValueAtTime(f * (i % 2 === 0 ? 0.4 : 1.7), t + 0.035);
      g.gain.setValueAtTime(0.025, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.09);
    });

    // 4. Massive apotheosis drop + celestial choir chord at 4.65s
    const dropAt = now + 4.65;
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(170, dropAt);
    boom.frequency.exponentialRampToValueAtTime(22, dropAt + 2.8);
    bg.gain.setValueAtTime(0.24, dropAt);
    bg.gain.exponentialRampToValueAtTime(0.0001, dropAt + 3.0);
    boom.connect(bg);
    bg.connect(ctx.destination);
    boom.start(dropAt);
    boom.stop(dropAt + 3.1);

    const chord = [110, 164.81, 220, 329.63, 493.88, 659.25, 987.77, 1318.5, 1975.53];
    chord.forEach((freq, i) => {
      const t = dropAt + i * 0.04;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(freq, t);
      o.detune.setValueAtTime((i - 4) * 6, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.038, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 3.7);
    });
  }

  public playScreenCrack(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp crystalline white-noise fracture bursts
    const bufferSize = Math.floor(ctx.sampleRate * 0.55);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1650, now);
    hp.frequency.exponentialRampToValueAtTime(4200, now + 0.14);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);

    // Secondary brittle splinter pings
    const pings = [3120, 4480, 2690, 5210, 3840, 2140, 4920, 3550];
    pings.forEach((freq, i) => {
      const t = now + i * 0.042 + Math.random() * 0.015;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.09);
      g.gain.setValueAtTime(0.055, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });

    // Heavy glass-impact sub punch
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(185, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.72);
    sg.gain.setValueAtTime(0.26, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.82);
  }

  public playFuse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [329.63, 440, 554.37, 659.25, 880, 1108.73, 1318.5];
    notes.forEach((f, i) => {
      const t = now + i * 0.055;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.6);
    });
  }

  public playQuestClaim(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
      const t = now + i * 0.04;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.042, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.45);
    });
  }
}

export const audio = new EtherealAudio();
