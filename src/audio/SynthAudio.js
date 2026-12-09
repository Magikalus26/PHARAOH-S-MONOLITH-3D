/**
 * SynthAudio — Zero-external-audio procedural Web Audio API synthesizer.
 * Generates metallic copper pickaxe clinks, tumbling limestone rock clacks,
 * stonemason chisel scrapes, wet-sand water splashes, heavy stone placement thuds,
 * subtle UI tablet taps, and golden Egyptian harp quest chimes.
 */
export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.7;
    this.noiseBuffer = null;
    this.lastRockClackTime = 0;
    this.lastWaterSplashTime = 0;
  }

  /**
   * Must be called inside a user gesture (touchstart / pointerdown / click)
   * to unlock AudioContext on iOS Safari.
   */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx) this.unlock();
    return !!(this.ctx && this.ctx.state === 'running');
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 1.3;
    }
    this.noiseBuffer = buffer;
  }

  /** Metallic copper pickaxe clink + limestone fracture crunch */
  playPickaxeStrike() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.18;

    // 1. Metallic copper ring (two inharmonic partials)
    const freqs = [1480 * pitchVar, 2740 * pitchVar, 4120 * pitchVar];
    const gains = [0.16, 0.10, 0.05];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.18);
      g.gain.setValueAtTime(gains[idx], t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.19 - idx * 0.03);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.21);
    });

    // 2. Rock impact transient burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620 * pitchVar, t);
      filter.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 0.8, 0.13);
    }
  }

  /** Tumbling limestone rock clack (rate-limited for rock piles) */
  playRockClack(intensity = 0.7) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastRockClackTime < 0.045) return;
    this.lastRockClackTime = t;

    const clamped = Math.max(0.15, Math.min(1, intensity));
    const freq = 220 + Math.random() * 260;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, t + 0.065);
    g.gain.setValueAtTime(0.22 * clamped, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950 + Math.random() * 500, t);
      bp.Q.value = 2.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18 * clamped, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t, Math.random() * 0.9, 0.07);
    }
  }

  /** Stonemason bronze chisel tap & sandstone scrape */
  playChiselScrape() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const p = 0.9 + Math.random() * 0.22;

    // Crisp mallet-on-chisel tap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950 * p, t);
    osc.frequency.exponentialRampToValueAtTime(1120 * p, t + 0.05);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);

    // Gritty stone chip scrape
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400 * p, t);
      hp.frequency.linearRampToValueAtTime(3600 * p, t + 0.08);
      hp.Q.value = 1.9;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.24, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t, Math.random() * 0.7, 0.1);
    }
  }

  /** Clay water jar splash onto hot desert sand */
  playWaterSplash() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastWaterSplashTime < 0.24) return;
    this.lastWaterSplashTime = t;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850, t);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.2);
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 0.5, 0.24);
    }

    // Subtle droplet bubble
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    const startF = 520 + Math.random() * 240;
    osc.frequency.setValueAtTime(startF, t + 0.02);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.45, t + 0.09);
    og.gain.setValueAtTime(0.06, t + 0.02);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(t + 0.02);
    osc.stop(t + 0.11);
  }

  /** Heavy 1.5m limestone block settling thud */
  playStoneThud(pitchScale = 1.0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Deep sub-bass weight impact
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 * pitchScale, t);
    osc.frequency.exponentialRampToValueAtTime(38 * pitchScale, t + 0.22);
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);

    // Stone-on-stone sandy cushion settle
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.26, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t, Math.random() * 0.6, 0.18);
    }
  }

  /** Soft stone/wood pickup pop */
  playPickup(pitchBoost = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const base = 320 + pitchBoost * 32;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.42, t + 0.08);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  /** Golden Egyptian harp arpeggio chime (Hijaz warm royal chord) */
  playQuestChime() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    // D4, F#4, G4, A4, C#5, D5 — warm Egyptian harp progression
    const notes = [293.66, 369.99, 392.00, 440.00, 554.37, 587.33];
    notes.forEach((freq, i) => {
      const start = t + i * 0.068;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq * 2, start);

      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.18, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.72);

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.25;

      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(this.masterGain);

      osc.start(start);
      osc2.start(start);
      osc.stop(start + 0.75);
      osc2.stop(start + 0.75);
    });
  }

  /** Crisp papyrus/wood UI button tap */
  playUiClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.04);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  /** Heavy Bronze Quarry Drill / Auger vibration + stone grind */
  playDrillAuger() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(105 + Math.random() * 18, t);
    osc.frequency.linearRampToValueAtTime(84, t + 0.17);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, t);
      bp.Q.value = 1.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t, Math.random() * 0.6, 0.18);
    }
  }

  /** Pneumatic / Ancient-Tech Jackhammer rapid percussion burst */
  playJackhammer() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Punchy pneumatic piston thump + high metallic chisel snap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.085);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(750, t);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.10);

    const ring = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(2150 + Math.random() * 300, t);
    rg.gain.setValueAtTime(0.11, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    ring.connect(rg);
    rg.connect(this.masterGain);
    ring.start(t);
    ring.stop(t + 0.07);
  }

  /** Swirling vortex turbine wind suction */
  playVacuumSuction() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (this._lastVacTime && t - this._lastVacTime < 0.16) return;
    this._lastVacTime = t;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, t);
      bp.frequency.exponentialRampToValueAtTime(1450, t + 0.16);
      bp.Q.value = 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.02, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 0.5, 0.2);
    }

    const whirr = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    whirr.type = 'sine';
    whirr.frequency.setValueAtTime(320, t);
    whirr.frequency.exponentialRampToValueAtTime(520, t + 0.15);
    wg.gain.setValueAtTime(0.06, t);
    wg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    whirr.connect(wg);
    wg.connect(this.masterGain);
    whirr.start(t);
    whirr.stop(t + 0.17);
  }

  /** Pressurized launcher cannon spit / eject thump */
  playVacuumSpit() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.12);
    g.gain.setValueAtTime(0.30, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1200, t);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t, Math.random() * 0.5, 0.1);
    }
  }

  /** Mechanical stone-sawing buzz for the Automatic Carving Machine */
  playAutoSaw(proximity = 1.0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (this._lastSawTime && t - this._lastSawTime < 0.24) return;
    this._lastSawTime = t;

    const vol = Math.max(0.03, Math.min(1, proximity)) * 0.14;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 + Math.random() * 35, t);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.Q.value = 2.2;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.23);
  }

  /** Subtle golden detent tick when sliding across Radial Tool Wheel wedges */
  playWheelTick(pitchOffset = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760 + pitchOffset * 55, t);
    osc.frequency.exponentialRampToValueAtTime(420 + pitchOffset * 35, t + 0.028);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  /** Mechanical door latch click + creak (metallic for truck, woody for village buildings) */
  playDoorOpen(isMetal = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // 1. Crisp latch click
    const click = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(isMetal ? 1280 : 620, t);
    click.frequency.exponentialRampToValueAtTime(isMetal ? 420 : 240, t + 0.04);
    cg.gain.setValueAtTime(0.18, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    click.connect(cg);
    cg.connect(this.masterGain);
    click.start(t);
    click.stop(t + 0.05);

    // 2. Subtle hinge creak sweep
    const creak = this.ctx.createOscillator();
    const kg = this.ctx.createGain();
    creak.type = 'sawtooth';
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isMetal ? 620 : 390, t + 0.04);
    bp.Q.value = 5.0;
    creak.frequency.setValueAtTime(isMetal ? 280 : 195, t + 0.04);
    creak.frequency.linearRampToValueAtTime(isMetal ? 355 : 235, t + 0.24);
    kg.gain.setValueAtTime(0.001, t + 0.04);
    kg.gain.linearRampToValueAtTime(0.065, t + 0.09);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    creak.connect(bp);
    bp.connect(kg);
    kg.connect(this.masterGain);
    creak.start(t + 0.04);
    creak.stop(t + 0.30);
  }

  /** Heavy door close thud (metallic cab slam or solid wooden door shut) */
  playDoorClose(isMetal = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(isMetal ? 135 : 108, t);
    thud.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    tg.gain.setValueAtTime(isMetal ? 0.38 : 0.28, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(t);
    thud.stop(t + 0.19);

    if (isMetal) {
      const clank = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      clank.type = 'triangle';
      clank.frequency.setValueAtTime(840, t);
      clank.frequency.exponentialRampToValueAtTime(290, t + 0.08);
      cg.gain.setValueAtTime(0.15, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      clank.connect(cg);
      cg.connect(this.masterGain);
      clank.start(t);
      clank.stop(t + 0.1);
    }
  }

  /** Realistic van side sliding door roller-track sound (pop-out -> rail roll -> stop/slam) */
  playSlidingDoor(opening = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // 1. Exterior handle unlatch pop
    const latch = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(1180, t);
    latch.frequency.exponentialRampToValueAtTime(340, t + 0.055);
    lg.gain.setValueAtTime(0.20, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    latch.connect(lg);
    lg.connect(this.masterGain);
    latch.start(t);
    latch.stop(t + 0.065);

    // 2. Steel roller-track glide (bandpass-filtered noise + subtle metallic rail resonance)
    const dur = 0.52;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(opening ? 420 : 680, t + 0.05);
      bp.frequency.linearRampToValueAtTime(opening ? 760 : 480, t + 0.30);
      bp.frequency.linearRampToValueAtTime(opening ? 520 : 340, t + 0.05 + dur);

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, t + 0.05);
      ng.gain.linearRampToValueAtTime(0.24, t + 0.12);
      ng.gain.linearRampToValueAtTime(0.18, t + 0.44);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + dur);

      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(t + 0.05);
      src.stop(t + 0.06 + dur);
    }

    // Metallic rail bearing hum
    const hum = this.ctx.createOscillator();
    const hg = this.ctx.createGain();
    hum.type = 'sawtooth';
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 540;
    hum.frequency.setValueAtTime(opening ? 130 : 185, t + 0.06);
    hum.frequency.linearRampToValueAtTime(opening ? 195 : 115, t + 0.50);
    hg.gain.setValueAtTime(0.001, t + 0.06);
    hg.gain.linearRampToValueAtTime(0.05, t + 0.14);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
    hum.connect(lpf);
    lpf.connect(hg);
    hg.connect(this.masterGain);
    hum.start(t + 0.06);
    hum.stop(t + 0.56);

    // 3. End-of-rail stop catch (open) or heavy panel-van shut thud (close)
    const endT = t + 0.52;
    const stopOsc = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    stopOsc.type = 'sine';
    stopOsc.frequency.setValueAtTime(opening ? 210 : 122, endT);
    stopOsc.frequency.exponentialRampToValueAtTime(opening ? 74 : 32, endT + 0.15);
    sg.gain.setValueAtTime(opening ? 0.22 : 0.42, endT);
    sg.gain.exponentialRampToValueAtTime(0.001, endT + 0.17);
    stopOsc.connect(sg);
    sg.connect(this.masterGain);
    stopOsc.start(endT);
    stopOsc.stop(endT + 0.18);
  }

  /** Wall light switch or dashboard toggle snap */
  playLightSwitch(on = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1520 : 1080, t);
    osc.frequency.exponentialRampToValueAtTime(on ? 680 : 480, t + 0.022);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  /** Handbrake ratchet pull/release clicks */
  playHandbrake(engaged = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const steps = engaged ? 4 : 2;
    for (let i = 0; i < steps; i++) {
      const st = t + i * 0.032;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((engaged ? 900 + i * 110 : 720 - i * 120), st);
      g.gain.setValueAtTime(0.11, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.025);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.028);
    }
  }

  /** Diesel ignition starter crank sound */
  playIgnitionCrank() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const st = t + i * 0.13;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, st);
      osc.frequency.linearRampToValueAtTime(145, st + 0.08);
      osc.frequency.linearRampToValueAtTime(78, st + 0.12);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.01, st + 0.125);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.13);
    }
  }

  /** Continuous smooth diesel truck engine oscillator (call every frame) */
  updateDieselEngine(running, speedRatio = 0, throttle = 0) {
    if (!this.ctx || this.muted || !running) {
      if (this._engGain && this.ctx) {
        this._engGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }
    if (this.ctx.state !== 'running') return;

    if (!this._engOsc) {
      this._engOsc = this.ctx.createOscillator();
      this._engSub = this.ctx.createOscillator();
      this._engFilter = this.ctx.createBiquadFilter();
      this._engGain = this.ctx.createGain();

      this._engOsc.type = 'sawtooth';
      this._engSub.type = 'triangle';
      this._engFilter.type = 'lowpass';
      this._engFilter.frequency.value = 220;
      this._engGain.gain.value = 0.0001;

      this._engOsc.connect(this._engFilter);
      this._engSub.connect(this._engFilter);
      this._engFilter.connect(this._engGain);
      this._engGain.connect(this.masterGain);
      this._engOsc.start();
      this._engSub.start();
    }

    const t = this.ctx.currentTime;
    const baseHz = 44 + Math.min(1, Math.abs(speedRatio)) * 56 + Math.abs(throttle) * 22;
    this._engOsc.frequency.setTargetAtTime(baseHz, t, 0.06);
    this._engSub.frequency.setTargetAtTime(baseHz * 0.5, t, 0.06);
    this._engFilter.frequency.setTargetAtTime(190 + Math.abs(speedRatio) * 320 + Math.abs(throttle) * 140, t, 0.06);
    this._engGain.gain.setTargetAtTime(0.085 + Math.abs(throttle) * 0.055, t, 0.08);
  }

  /** Expedition truck dual-tone horn */
  playTruckHorn() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    for (const f of [311.13, 392.0]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.025);
      g.gain.setValueAtTime(0.11, t + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  /** Liquid fuel pumping flow sound at the gas station */
  playFuelFlow() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (this._lastFuelSfx && t - this._lastFuelSfx < 0.14) return;
    this._lastFuelSfx = t;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920 + Math.random() * 180, t);
      bp.Q.value = 2.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 0.5, 0.15);
    }
  }
}
