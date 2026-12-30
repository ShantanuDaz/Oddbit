/**
 * Zero-asset Web Audio API synthesizer for the game's soundscape:
 * - Soft ambient bus (lowpass <= 2400 Hz + subtle stereo delay reverb)
 * - Stereo pink/brown noise wind bed shaped by 11s & 19s LFOs + 12-25s breeze swells
 * - Sparse distant birdsong (5-14s, stereo panned -0.6..+0.6)
 * - Proximity stream trickle (within 4 units)
 * - Ultra-soft muffled footsteps & warm acoustic plucks for key events
 */
export const F_LYDIAN = {
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
} as const;

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private stereoNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.7;

  // Continuous woodland air + LFO-shaped wind & proximity stream nodes
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private lfoA: OscillatorNode | null = null;
  private lfoB: OscillatorNode | null = null;

  private streamSource: AudioBufferSourceNode | null = null;
  private streamGain: GainNode | null = null;

  private surfSource: AudioBufferSourceNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private surfGain: GainNode | null = null;
  private surfLfo: OscillatorNode | null = null;

  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  private jetpackSource: AudioBufferSourceNode | null = null;
  private jetpackFilter: BiquadFilterNode | null = null;
  private jetpackGain: GainNode | null = null;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.setupBuses(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupBuses(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Calm ambient bus (gain ~0.16, soft lowpass <= 2400 Hz)
    const ambBus = ctx.createGain();
    ambBus.gain.setValueAtTime(0.16, ctx.currentTime);
    const ambLp = ctx.createBiquadFilter();
    ambLp.type = 'lowpass';
    ambLp.frequency.setValueAtTime(2200, ctx.currentTime);
    ambBus.connect(ambLp);
    ambLp.connect(master);
    this.ambientBus = ambBus;

    // Subtle stereo delay reverb for birds & acoustic plucks
    const send = ctx.createGain();
    send.gain.setValueAtTime(0.28, ctx.currentTime);
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.29, ctx.currentTime);
    delayR.delayTime.setValueAtTime(0.37, ctx.currentTime);
    const fb = ctx.createGain();
    fb.gain.setValueAtTime(0.22, ctx.currentTime);
    const revLp = ctx.createBiquadFilter();
    revLp.type = 'lowpass';
    revLp.frequency.setValueAtTime(1800, ctx.currentTime);

    send.connect(delayL);
    send.connect(delayR);
    delayL.connect(revLp);
    delayR.connect(revLp);
    revLp.connect(fb);
    fb.connect(delayL);
    revLp.connect(master);
    this.reverbSend = send;

    // 6s stereo pink/brown noise buffer for seamless looping
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let brown = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        brown = (brown + 0.02 * white) / 1.02;
        data[i] = (b0 + b1 + b2 + brown * 1.4) * 0.35;
      }
    }
    this.stereoNoiseBuffer = buf;
  }

  public isReady(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (muted) {
      this.stopAmbience();
      this.stopAmbientBed();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime
      );
    }
  }

  /**
   * Starts the stereo woodland air/wind bed (11s & 19s LFOs) and proximity stream node.
   */
  public startAmbientBed(): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.ambientBus ||
      !this.stereoNoiseBuffer ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    if (this.windSource) return;

    const now = this.ctx.currentTime;

    // 1. Stereo woodland wind bed shaped by 11s and 19s LFOs
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.stereoNoiseBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.setValueAtTime(0.85, now);
    windFilter.frequency.setValueAtTime(340, now);

    const windGain = this.ctx.createGain();
    windGain.gain.setValueAtTime(0.03, now);

    // Two overlapping slow LFOs (11s and 19s periods) for organic breathing air
    const lfoA = this.ctx.createOscillator();
    lfoA.frequency.setValueAtTime(1 / 11, now);
    const lfoAGain = this.ctx.createGain();
    lfoAGain.gain.setValueAtTime(0.012, now);
    lfoA.connect(lfoAGain);
    lfoAGain.connect(windGain.gain);

    const lfoB = this.ctx.createOscillator();
    lfoB.frequency.setValueAtTime(1 / 19, now);
    const lfoBGain = this.ctx.createGain();
    lfoBGain.gain.setValueAtTime(0.01, now);
    lfoB.connect(lfoBGain);
    lfoBGain.connect(windGain.gain);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambientBus);

    windSrc.start(now);
    lfoA.start(now);
    lfoB.start(now);

    this.windSource = windSrc;
    this.windFilter = windFilter;
    this.windGain = windGain;
    this.lfoA = lfoA;
    this.lfoB = lfoB;

    // 2. Proximity stream murmur (800-1800 Hz filtered noise trickle, starts silent at 0)
    const streamSrc = this.ctx.createBufferSource();
    streamSrc.buffer = this.stereoNoiseBuffer;
    streamSrc.loop = true;

    const streamHp = this.ctx.createBiquadFilter();
    streamHp.type = 'highpass';
    streamHp.frequency.setValueAtTime(850, now);

    const streamLp = this.ctx.createBiquadFilter();
    streamLp.type = 'lowpass';
    streamLp.frequency.setValueAtTime(1800, now);

    const streamGain = this.ctx.createGain();
    streamGain.gain.setValueAtTime(0, now);

    streamSrc.connect(streamHp);
    streamHp.connect(streamLp);
    streamLp.connect(streamGain);
    streamGain.connect(this.ambientBus);
    streamSrc.start(now);

    this.streamSource = streamSrc;
    this.streamGain = streamGain;

    // 3. Coastal ocean surf wash (slow ~8.5s LFO-modulated lowpass noise, starts silent at 0)
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = this.stereoNoiseBuffer;
    surfSrc.loop = true;

    const surfLp = this.ctx.createBiquadFilter();
    surfLp.type = 'lowpass';
    surfLp.Q.setValueAtTime(0.65, now);
    surfLp.frequency.setValueAtTime(340, now);

    const surfGain = this.ctx.createGain();
    surfGain.gain.setValueAtTime(0, now);

    const surfLfo = this.ctx.createOscillator();
    surfLfo.frequency.setValueAtTime(1 / 8.5, now);
    const surfLfoDepth = this.ctx.createGain();
    surfLfoDepth.gain.setValueAtTime(210, now);
    surfLfo.connect(surfLfoDepth);
    surfLfoDepth.connect(surfLp.frequency);

    surfSrc.connect(surfLp);
    surfLp.connect(surfGain);
    surfGain.connect(this.ambientBus);
    surfSrc.start(now);
    surfLfo.start(now);

    this.surfSource = surfSrc;
    this.surfFilter = surfLp;
    this.surfGain = surfGain;
    this.surfLfo = surfLfo;
  }

  public stopAmbientBed(): void {
    try {
      this.windSource?.stop();
      this.lfoA?.stop();
      this.lfoB?.stop();
      this.streamSource?.stop();
      this.surfSource?.stop();
      this.surfLfo?.stop();
    } catch {
      // Ignore already stopped sources
    }
    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;
    this.lfoA = null;
    this.lfoB = null;
    this.streamSource = null;
    this.streamGain = null;
    this.surfSource = null;
    this.surfFilter = null;
    this.surfGain = null;
    this.surfLfo = null;
  }

  /**
   * Triggers a gentle 12-25s breeze swell (gain ~0.10, bandpass sweeping 280-650 Hz).
   */
  public triggerBreezeSwell(duration = 5.5): void {
    if (this.muted || !this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.1, now, duration * 0.25);
    this.windFilter.frequency.setTargetAtTime(620, now, duration * 0.25);
    this.windGain.gain.setTargetAtTime(0.03, now + duration * 0.55, duration * 0.3);
    this.windFilter.frequency.setTargetAtTime(320, now + duration * 0.55, duration * 0.3);
  }

  /**
   * Smoothly fades proximity stream trickle in when within 4 units of water, 0 otherwise.
   */
  public setStreamProximity(proximity01: number): void {
    if (!this.ctx || !this.streamGain) return;
    const target = this.muted ? 0 : Math.max(0, Math.min(1, proximity01)) * 0.085;
    this.streamGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  /**
   * Smoothly fades gentle coastal ocean surf waves in when approaching shoreline/pier water.
   */
  public setOceanProximity(proximity01: number): void {
    if (!this.ctx || !this.surfGain) return;
    const clamped = Math.max(0, Math.min(1, proximity01));
    const target = this.muted ? 0 : clamped * 0.14;
    this.surfGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    if (this.surfFilter) {
      this.surfFilter.frequency.setTargetAtTime(240 + clamped * 280, this.ctx.currentTime, 0.4);
    }
  }

  /**
   * Sparse, distant woodland birdsong (3 natural calls, stereo panned -0.6..+0.6).
   */
  public playDistantBirdCall(): void {
    if (this.muted || !this.ctx || !this.ambientBus || this.ctx.state !== 'running') return;
    const pan = (Math.random() * 1.2 - 0.6); // -0.6 to +0.6
    const style = Math.floor(Math.random() * 3);

    if (style === 0) {
      // Distant Two-Note Whistle (~1850 Hz -> 1550 Hz) with 0.3s pause & repeat
      this.playBirdNote(1850, 1550, 0.16, 0.055, pan, 0);
      this.playBirdNote(1820, 1520, 0.17, 0.05, pan, 0.46);
    } else if (style === 1) {
      // Quick Leaf Chirp (60ms upward chirp ~2200 Hz -> 2900 Hz)
      this.playBirdNote(2200, 2900, 0.06, 0.045, pan, 0);
    } else {
      // Soft Woodland Warble (3-4 gentle descending grace notes 2600 -> 2300 -> 2100 Hz)
      this.playBirdNote(2600, 2450, 0.075, 0.045, pan, 0);
      this.playBirdNote(2450, 2300, 0.075, 0.05, pan, 0.09);
      this.playBirdNote(2300, 2100, 0.09, 0.045, pan, 0.18);
      if (Math.random() > 0.45) {
        this.playBirdNote(2150, 1980, 0.11, 0.038, pan, 0.28);
      }
    }
  }

  private playBirdNote(
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    pan: number,
    delaySec: number
  ): void {
    if (!this.ctx || !this.ambientBus) return;
    const t0 = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(100, freqEnd), t0 + duration);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    panner.pan.setValueAtTime(pan, t0);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.ambientBus);
    if (this.reverbSend) panner.connect(this.reverbSend);

    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  /**
   * Ultra-soft muffled noise tap for footsteps (~0.04 gain).
   */
  public playFootstep(surface: 'grass' | 'stone' | 'wood'): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.masterGain ||
      !this.stereoNoiseBuffer ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.stereoNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      surface === 'stone' ? 680 : surface === 'wood' ? 540 : 420,
      now
    );

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 2.0, 0.075);
  }

  /**
   * Warm acoustic-like pluck (filtered triangle + sine, 1.5s decay) for key events.
   */
  private playAcousticPluck(freq: number, volume = 0.065): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const oscTri = this.ctx.createOscillator();
    const oscSin = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscTri.type = 'triangle';
    oscTri.frequency.setValueAtTime(freq, now);
    oscSin.type = 'sine';
    oscSin.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 1.4);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

    oscTri.connect(filter);
    oscSin.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbSend) gain.connect(this.reverbSend);

    oscTri.start(now);
    oscSin.start(now);
    oscTri.stop(now + 1.55);
    oscSin.stop(now + 1.55);
  }

  public playMedallionTone(activeCount: number): void {
    const tones = [F_LYDIAN.F4, F_LYDIAN.A4, F_LYDIAN.C5, F_LYDIAN.E5];
    const f = tones[Math.max(0, activeCount - 1) % tones.length];
    this.playAcousticPluck(f, 0.07);
  }

  public playTypeTick(): void {
    this.playTone(F_LYDIAN.C5, F_LYDIAN.D5, 0.03, 'sine', 0.015, false);
  }

  public startActAmbience(actIndex: number): void {
    this.stopAmbience();
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(
      actIndex === 0 ? F_LYDIAN.F3 * 0.75 : actIndex === 1 ? F_LYDIAN.F3 : F_LYDIAN.C4,
      now
    );
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.8);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    this.droneOsc = osc;
    this.droneGain = gain;
  }

  public playCinematicCue(cue: 'alive' | 'pulse' | 'lift'): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (cue === 'alive') {
      this.playAcousticPluck(F_LYDIAN.F4, 0.055);
      setTimeout(() => this.playAcousticPluck(F_LYDIAN.C5, 0.05), 140);
    } else if (cue === 'pulse') {
      this.playAcousticPluck(F_LYDIAN.G4, 0.05);
    } else {
      this.playEarthShatter();
      this.playAcousticPluck(F_LYDIAN.F4, 0.05);
    }
  }

  public playEarthShatter(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(58, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 1.6);
    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(140, now);
    subFilter.frequency.exponentialRampToValueAtTime(55, now + 1.6);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.12, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 1.75);
  }

  public stopAmbience(): void {
    if (this.droneOsc && this.droneGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
        this.droneOsc.stop(now + 0.18);
      } catch {
        // Ignore already stopped oscillator
      }
    }
    this.droneOsc = null;
    this.droneGain = null;
  }

  public playJump(): void {
    this.playTone(F_LYDIAN.F4, F_LYDIAN.C5, 0.11, 'sine', 0.04, true);
  }

  public playDodge(): void {
    this.playTone(F_LYDIAN.C4, F_LYDIAN.G4, 0.14, 'sine', 0.035, true);
  }

  public playBlasterShot(): void {
    this.playTone(F_LYDIAN.C5, F_LYDIAN.F5, 0.1, 'sine', 0.04, true);
  }

  public playBotCalmed(): void {
    this.playAcousticPluck(F_LYDIAN.A4, 0.055);
    setTimeout(() => this.playAcousticPluck(F_LYDIAN.F4, 0.05), 110);
  }

  public playAnimalFreed(): void {
    this.playAcousticPluck(F_LYDIAN.F4, 0.06);
    setTimeout(() => this.playAcousticPluck(F_LYDIAN.A4, 0.055), 90);
    setTimeout(() => this.playAcousticPluck(F_LYDIAN.C5, 0.05), 180);
  }

  public playShardPickup(): void {
    this.playAcousticPluck(F_LYDIAN.C5, 0.065);
  }

  public playStoryChime(step = 0): void {
    const notes = [F_LYDIAN.F4, F_LYDIAN.A4, F_LYDIAN.C5];
    this.playAcousticPluck(notes[step % notes.length], 0.05);
  }

  public playOnboardingChime(step = 0): void {
    const scale = [
      F_LYDIAN.F4,
      F_LYDIAN.G4,
      F_LYDIAN.A4,
      F_LYDIAN.B4,
      F_LYDIAN.C5,
      F_LYDIAN.F5,
    ];
    this.playAcousticPluck(scale[Math.min(step, scale.length - 1)], 0.06);
  }

  public playHit(): void {
    this.playTone(F_LYDIAN.B3, F_LYDIAN.F3, 0.16, 'triangle', 0.045, false);
  }

  public playJumpPad(): void {
    this.playTone(F_LYDIAN.C4, F_LYDIAN.F5, 0.26, 'triangle', 0.065, true);
    this.playTone(F_LYDIAN.G4, F_LYDIAN.C5, 0.18, 'sine', 0.045, true);
  }

  public playMagBoost(): void {
    this.playTone(F_LYDIAN.E4, F_LYDIAN.E5, 0.22, 'sawtooth', 0.025, true);
    this.playTone(F_LYDIAN.G4, F_LYDIAN.F5, 0.2, 'sine', 0.04, true);
  }

  public playBallBounce(): void {
    this.playTone(F_LYDIAN.G3, F_LYDIAN.D4, 0.12, 'sine', 0.06, false);
  }

  public playGoalFanfare(): void {
    this.playAcousticPluck(F_LYDIAN.C5, 0.08);
    setTimeout(() => this.playAcousticPluck(F_LYDIAN.E5, 0.08), 110);
    setTimeout(() => this.playAcousticPluck(F_LYDIAN.F5, 0.095), 240);
  }

  /**
   * Soft, pleasant whooshing thruster hum for the Hero's Jetpack.
   * Ramps pitch smoothly with flight intensity (forward speed or boost dash) and cuts cleanly on release.
   */
  public setJetpackThrust(active: boolean, intensity = 0): void {
    if (!this.ctx || !this.masterGain || !this.stereoNoiseBuffer || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.jetpackSource && active) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.stereoNoiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.1, now);
      filter.frequency.setValueAtTime(520, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);

      this.jetpackSource = src;
      this.jetpackFilter = filter;
      this.jetpackGain = gain;
    }
    if (this.jetpackGain && this.jetpackFilter) {
      const clamped = Math.max(0, Math.min(1, intensity));
      const targetGain = this.muted || !active ? 0.0001 : 0.088 + clamped * 0.036;
      const targetFreq = active ? 640 + clamped * 340 : 280;
      this.jetpackGain.gain.setTargetAtTime(targetGain, now, active ? 0.05 : 0.06);
      this.jetpackFilter.frequency.setTargetAtTime(targetFreq, now, 0.07);
    }
  }

  /** Joyful ascending pentatonic chime for Sunbit coin pickups. */
  public playSunbitChime(comboIndex = 0): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const base = scale[comboIndex % scale.length];
    this.playTone(base, base * 1.03, 0.13, 'triangle', 0.12, true);
    this.playTone(base * 1.5, base * 1.52, 0.18, 'sine', 0.06, true);
  }

  /** Soft bouncy bonk when hitting an obstacle in Sky-Rail Rush. */
  public playBonk(): void {
    this.playTone(210, 72, 0.16, 'triangle', 0.18, false);
    this.playTone(135, 55, 0.12, 'sawtooth', 0.07, false);
  }

  /** Crisp whoosh for lane switches & jumps. */
  public playWhoosh(high = false): void {
    this.playTone(high ? 320 : 210, high ? 620 : 120, 0.09, 'sine', 0.08, false);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    useReverb: boolean
  ): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    if (useReverb && this.reverbSend) {
      gain.connect(this.reverbSend);
    }
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }
}

export { AudioSynth as SoundSynth };
