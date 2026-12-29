import type { AmbientId, AudioSettings, SfxId } from '../types/room';
import { AMBIENT_ORDER, createDefaultAudioSettings } from './constants';

interface AmbientChannel {
  gain: GainNode;
  active: boolean;
  stopTimers: () => void;
  cleanup: () => void;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Pure Web Audio API synthesizer for Frosthaven War Room.
 * Generates all 8 dramatic SFX, tactile UI cues, and 5 real-time ambient
 * soundscapes procedurally with zero external audio files.
 */
class FrosthavenAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private settings: AudioSettings = createDefaultAudioSettings();
  private ambients: Partial<Record<AmbientId, AmbientChannel>> = {};
  private lastPlayedAt = new Map<SfxId, number>();

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = getAudioContextConstructor();
      if (!Ctor) return null;
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      const sfxGain = ctx.createGain();
      const ambientBus = ctx.createGain();

      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;

      masterGain.gain.value = this.settings.muted ? 0 : clamp01(this.settings.masterVolume);
      sfxGain.gain.value = clamp01(this.settings.sfxVolume);
      ambientBus.gain.value = 0.72;

      sfxGain.connect(compressor);
      ambientBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.ambientBus = ambientBus;
      this.noiseBuffer = this.buildWhiteNoiseBuffer(ctx, 3);
      this.pinkBuffer = this.buildPinkNoiseBuffer(ctx, 4);
      return ctx;
    } catch {
      return null;
    }
  }

  private buildWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private resumeIfSuspended(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      return null;
    }
    return ctx;
  }

  public unlock(): void {
    try {
      const ctx = this.resumeIfSuspended();
      if (!ctx) return;
      this.applyGains(ctx);
      this.syncAmbients(ctx);
    } catch {
      // Fail silently when audio is unavailable or blocked.
    }
  }

  public setSettings(settings: AudioSettings): void {
    this.settings = {
      ...settings,
      masterVolume: clamp01(settings.masterVolume),
      sfxVolume: clamp01(settings.sfxVolume),
      ambientVolumes: {
        blizzard: clamp01(settings.ambientVolumes?.blizzard ?? 0),
        hearth: clamp01(settings.ambientVolumes?.hearth ?? 0),
        cavern: clamp01(settings.ambientVolumes?.cavern ?? 0),
        war_drums: clamp01(settings.ambientVolumes?.war_drums ?? 0),
        meadow: clamp01(settings.ambientVolumes?.meadow ?? 0),
      },
    };

    try {
      if (!this.ctx) return;
      this.applyGains(this.ctx);
      this.syncAmbients(this.ctx);
    } catch {
      // Ignore audio errors.
    }
  }

  private applyGains(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const masterTarget = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain?.gain.setTargetAtTime(masterTarget, now, 0.06);
    this.sfxGain?.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
  }

  private syncAmbients(ctx: AudioContext): void {
    if (!this.ambientBus) return;
    const now = ctx.currentTime;

    for (const id of AMBIENT_ORDER) {
      const vol = this.settings.muted ? 0 : clamp01(this.settings.ambientVolumes[id] ?? 0);
      const existing = this.ambients[id];

      if (vol > 0.005) {
        if (!existing) {
          this.ambients[id] = this.createAmbientChannel(ctx, id, this.ambientBus, vol);
        } else {
          existing.gain.gain.setTargetAtTime(vol, now, 0.25);
          existing.active = true;
        }
      } else if (existing) {
        existing.gain.gain.setTargetAtTime(0, now, 0.22);
        existing.active = false;
      }
    }
  }

  private createAmbientChannel(
    ctx: AudioContext,
    id: AmbientId,
    destination: AudioNode,
    initialVolume: number,
  ): AmbientChannel {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setTargetAtTime(initialVolume, ctx.currentTime, 0.35);
    gain.connect(destination);

    switch (id) {
      case 'blizzard':
        return this.buildBlizzardChannel(ctx, gain, initialVolume);
      case 'hearth':
        return this.buildHearthChannel(ctx, gain, initialVolume);
      case 'cavern':
        return this.buildCavernChannel(ctx, gain, initialVolume);
      case 'war_drums':
        return this.buildWarDrumsChannel(ctx, gain, initialVolume);
      case 'meadow':
        return this.buildMeadowChannel(ctx, gain, initialVolume);
    }
  }

  private buildBlizzardChannel(
    ctx: AudioContext,
    gain: GainNode,
    _initialVolume: number,
  ): AmbientChannel {
    const nodes: AudioNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer ?? this.buildPinkNoiseBuffer(ctx, 4);
    noise.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 460;
    band.Q.value = 1.8;

    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 1100;

    // Gusting wind LFO
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 260;

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.05;
    const lfo2Depth = ctx.createGain();
    lfo2Depth.gain.value = 140;

    // Faint frost whistle layer
    const whistleNoise = ctx.createBufferSource();
    whistleNoise.buffer = this.noiseBuffer ?? this.buildWhiteNoiseBuffer(ctx, 3);
    whistleNoise.loop = true;
    const whistleFilter = ctx.createBiquadFilter();
    whistleFilter.type = 'bandpass';
    whistleFilter.frequency.value = 1450;
    whistleFilter.Q.value = 14;
    const whistleGain = ctx.createGain();
    whistleGain.gain.value = 0.09;

    const whistleLfo = ctx.createOscillator();
    whistleLfo.type = 'sine';
    whistleLfo.frequency.value = 0.09;
    const whistleLfoGain = ctx.createGain();
    whistleLfoGain.gain.value = 340;

    noise.connect(band);
    band.connect(low);
    low.connect(gain);

    lfo.connect(lfoDepth);
    lfoDepth.connect(band.frequency);
    lfo2.connect(lfo2Depth);
    lfo2Depth.connect(band.frequency);

    whistleNoise.connect(whistleFilter);
    whistleFilter.connect(whistleGain);
    whistleGain.connect(gain);
    whistleLfo.connect(whistleLfoGain);
    whistleLfoGain.connect(whistleFilter.frequency);

    noise.start();
    lfo.start();
    lfo2.start();
    whistleNoise.start();
    whistleLfo.start();

    sources.push(noise, lfo, lfo2, whistleNoise, whistleLfo);
    nodes.push(band, low, lfoDepth, lfo2Depth, whistleFilter, whistleGain, whistleLfoGain);

    return {
      gain,
      active: true,
      stopTimers: () => {},
      cleanup: () => {
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {}
        });
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {}
        });
        gain.disconnect();
      },
    };
  }

  private buildHearthChannel(
    ctx: AudioContext,
    gain: GainNode,
    _initialVolume: number,
  ): AmbientChannel {
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.pinkBuffer ?? this.buildPinkNoiseBuffer(ctx, 4);
    rumble.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 1.6;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.28;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 48;

    rumble.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(gain);
    lfo.connect(lfoDepth);
    lfoDepth.connect(lp.frequency);

    rumble.start();
    lfo.start();

    let stopped = false;
    let timerId: number | null = null;

    const channel: AmbientChannel = {
      gain,
      active: true,
      stopTimers: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
      },
      cleanup: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          rumble.stop();
          lfo.stop();
        } catch {}
        lp.disconnect();
        rumbleGain.disconnect();
        lfoDepth.disconnect();
        gain.disconnect();
      },
    };

    const scheduleCrackle = () => {
      if (stopped) return;
      const delay = 110 + Math.random() * 440;
      timerId = window.setTimeout(() => {
        if (stopped) return;
        if (channel.active && ctx.state === 'running' && this.noiseBuffer) {
          this.triggerHearthPop(ctx, gain);
        }
        scheduleCrackle();
      }, delay);
    };
    scheduleCrackle();

    return channel;
  }

  private triggerHearthPop(ctx: AudioContext, dest: AudioNode): void {
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const offset = Math.random() * Math.max(0.1, (this.noiseBuffer?.duration ?? 1) - 0.1);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 3200;
      bp.Q.value = 2.8 + Math.random() * 3;
      const env = ctx.createGain();
      const peak = 0.08 + Math.random() * 0.22;
      const dur = 0.014 + Math.random() * 0.032;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(peak, now + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(dest);
      src.start(now, offset, dur + 0.01);
    } catch {}
  }

  private buildCavernChannel(
    ctx: AudioContext,
    gain: GainNode,
    _initialVolume: number,
  ): AmbientChannel {
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 54;
    const drone2 = ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.value = 81;
    const droneLp = ctx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 140;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.14;

    const air = ctx.createBufferSource();
    air.buffer = this.pinkBuffer ?? this.buildPinkNoiseBuffer(ctx, 4);
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 240;
    airFilter.Q.value = 0.9;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.35;

    // Echo delay bus for water drips
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.34;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.44;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 1700;
    const dripBus = ctx.createGain();
    dripBus.gain.value = 0.45;

    dripBus.connect(gain);
    dripBus.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(gain);

    drone.connect(droneLp);
    drone2.connect(droneLp);
    droneLp.connect(droneGain);
    droneGain.connect(gain);

    air.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(gain);

    drone.start();
    drone2.start();
    air.start();

    let stopped = false;
    let timerId: number | null = null;

    const channel: AmbientChannel = {
      gain,
      active: true,
      stopTimers: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
      },
      cleanup: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          drone.stop();
          drone2.stop();
          air.stop();
        } catch {}
        droneLp.disconnect();
        droneGain.disconnect();
        airFilter.disconnect();
        airGain.disconnect();
        delay.disconnect();
        feedback.disconnect();
        echoFilter.disconnect();
        dripBus.disconnect();
        gain.disconnect();
      },
    };

    const scheduleDrip = () => {
      if (stopped) return;
      const wait = 900 + Math.random() * 2600;
      timerId = window.setTimeout(() => {
        if (stopped) return;
        if (channel.active && ctx.state === 'running') {
          this.triggerWaterDrip(ctx, dripBus);
        }
        scheduleDrip();
      }, wait);
    };
    scheduleDrip();

    return channel;
  }

  private triggerWaterDrip(ctx: AudioContext, dest: AudioNode): void {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const baseFreq = 680 + Math.random() * 760;
      osc.frequency.setValueAtTime(baseFreq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.065);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.16 + Math.random() * 0.14, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {}
  }

  private buildWarDrumsChannel(
    ctx: AudioContext,
    gain: GainNode,
    _initialVolume: number,
  ): AmbientChannel {
    // 8-step hypnotic Nordic taiko war-drum cadence (~74 BPM feel)
    const pattern: Array<{ amp: number; pitch: number; slap: number }> = [
      { amp: 0.75, pitch: 82, slap: 0.18 },
      { amp: 0.0, pitch: 0, slap: 0 },
      { amp: 0.48, pitch: 76, slap: 0.1 },
      { amp: 0.25, pitch: 112, slap: 0.08 },
      { amp: 0.62, pitch: 78, slap: 0.14 },
      { amp: 0.0, pitch: 0, slap: 0 },
      { amp: 0.36, pitch: 96, slap: 0.12 },
      { amp: 0.32, pitch: 118, slap: 0.1 },
    ];
    let step = 0;
    let stopped = false;

    const channel: AmbientChannel = {
      gain,
      active: true,
      stopTimers: () => {
        stopped = true;
        window.clearInterval(intervalId);
      },
      cleanup: () => {
        stopped = true;
        window.clearInterval(intervalId);
        gain.disconnect();
      },
    };

    const intervalId = window.setInterval(() => {
      if (stopped || !channel.active || ctx.state !== 'running') return;
      const beat = pattern[step % pattern.length];
      step += 1;
      if (beat.amp > 0) {
        this.triggerTaikoBeat(ctx, gain, beat.amp, beat.pitch, beat.slap);
      }
    }, 390);

    return channel;
  }

  private triggerTaikoBeat(
    ctx: AudioContext,
    dest: AudioNode,
    amp: number,
    pitch: number,
    slap: number,
  ): void {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch * 1.45, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, now + 0.24);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(amp * 0.55, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      osc.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + 0.4);

      if (slap > 0 && this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 320 + Math.random() * 140;
        bp.Q.value = 1.4;
        const ne = ctx.createGain();
        ne.gain.setValueAtTime(0.0001, now);
        ne.gain.exponentialRampToValueAtTime(slap, now + 0.006);
        ne.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        n.connect(bp);
        bp.connect(ne);
        ne.connect(dest);
        n.start(now, Math.random() * 1.5, 0.11);
      }
    } catch {}
  }

  private buildMeadowChannel(
    ctx: AudioContext,
    gain: GainNode,
    _initialVolume: number,
  ): AmbientChannel {
    const breeze = ctx.createBufferSource();
    breeze.buffer = this.pinkBuffer ?? this.buildPinkNoiseBuffer(ctx, 4);
    breeze.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 0.7;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.55;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 210;

    breeze.connect(bp);
    bp.connect(breezeGain);
    breezeGain.connect(gain);
    lfo.connect(lfoDepth);
    lfoDepth.connect(bp.frequency);

    breeze.start();
    lfo.start();

    const chimeNotes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    let stopped = false;
    let timerId: number | null = null;

    const channel: AmbientChannel = {
      gain,
      active: true,
      stopTimers: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
      },
      cleanup: () => {
        stopped = true;
        if (timerId !== null) window.clearTimeout(timerId);
        try {
          breeze.stop();
          lfo.stop();
        } catch {}
        bp.disconnect();
        breezeGain.disconnect();
        lfoDepth.disconnect();
        gain.disconnect();
      },
    };

    const scheduleChime = () => {
      if (stopped) return;
      const wait = 2400 + Math.random() * 3800;
      timerId = window.setTimeout(() => {
        if (stopped) return;
        if (channel.active && ctx.state === 'running') {
          this.triggerMeadowChime(ctx, gain, chimeNotes);
        }
        scheduleChime();
      }, wait);
    };
    scheduleChime();

    return channel;
  }

  private triggerMeadowChime(ctx: AudioContext, dest: AudioNode, notes: number[]): void {
    try {
      const now = ctx.currentTime;
      const freq = notes[Math.floor(Math.random() * notes.length)];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.value = freq * 2.0;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

      const overGain = ctx.createGain();
      overGain.gain.value = 0.2;

      osc.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);
      env.connect(dest);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 2.7);
      overtone.stop(now + 2.7);
    } catch {}
  }

  public playSfx(sfxId: SfxId, volume?: number): void {
    try {
      if (this.settings.muted) return;
      const nowMs = Date.now();
      const prev = this.lastPlayedAt.get(sfxId) ?? 0;
      // Guard only against accidental double-triggers within 80ms.
      if (nowMs - prev < 80) return;
      this.lastPlayedAt.set(sfxId, nowMs);

      const ctx = this.resumeIfSuspended();
      if (!ctx || !this.sfxGain) return;

      const gain = ctx.createGain();
      gain.gain.value = volume !== undefined ? clamp01(volume) : 1;
      gain.connect(this.sfxGain);

      switch (sfxId) {
        case 'crit_horn':
          this.synthCritHorn(ctx, gain);
          break;
        case 'null_groan':
          this.synthNullGroan(ctx, gain);
          break;
        case 'door_dread':
          this.synthDoorDread(ctx, gain);
          break;
        case 'coin_shower':
          this.synthCoinShower(ctx, gain);
          break;
        case 'exhaust_bell':
          this.synthExhaustBell(ctx, gain);
          break;
        case 'boss_roar':
          this.synthBossRoar(ctx, gain);
          break;
        case 'level_anvil':
          this.synthLevelAnvil(ctx, gain);
          break;
        case 'victory_fanfare':
          this.synthVictoryFanfare(ctx, gain);
          break;
      }
    } catch {
      // Fail silently.
    }
  }

  private synthCritHorn(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const notes = [196, 293.66, 392]; // G3, D4, G4 heroic fifth horn chord
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(2800, now + 0.18);
    lp.frequency.exponentialRampToValueAtTime(1100, now + 1.35);
    lp.Q.value = 1.6;
    lp.connect(dest);

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.985, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.08);
      osc.detune.value = (i - 1) * 6;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.24 - i * 0.04, now + 0.09);
      env.gain.exponentialRampToValueAtTime(0.18 - i * 0.03, now + 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      osc.connect(env);
      env.connect(lp);
      osc.start(now);
      osc.stop(now + 1.55);
    });
  }

  private synthNullGroan(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(170, now + 1.15);
    lp.connect(dest);

    const pairs = [
      { start: 155.56, end: 110 },
      { start: 146.83, end: 103.83 },
    ];
    pairs.forEach((p) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(p.start, now);
      osc.frequency.exponentialRampToValueAtTime(p.end, now + 1.05);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.24, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      osc.connect(env);
      env.connect(lp);
      osc.start(now);
      osc.stop(now + 1.3);
    });
  }

  private synthDoorDread(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    // Deep stone impact
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.9);
    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.exponentialRampToValueAtTime(0.65, now + 0.02);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    sub.connect(subEnv);
    subEnv.connect(dest);
    sub.start(now);
    sub.stop(now + 1.25);

    // Metallic creak
    const creak = ctx.createOscillator();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(290, now + 0.04);
    creak.frequency.exponentialRampToValueAtTime(195, now + 0.65);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now + 0.04);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.72);
    bp.Q.value = 6.5;
    const creakEnv = ctx.createGain();
    creakEnv.gain.setValueAtTime(0.0001, now + 0.04);
    creakEnv.gain.exponentialRampToValueAtTime(0.18, now + 0.12);
    creakEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    creak.connect(bp);
    bp.connect(creakEnv);
    creakEnv.connect(dest);
    creak.start(now + 0.04);
    creak.stop(now + 0.85);
  }

  private synthCoinShower(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const count = 9;
    for (let i = 0; i < count; i += 1) {
      const start = now + i * 0.055 + Math.random() * 0.03;
      const base = 1850 + Math.random() * 1650;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, start);
      const over = ctx.createOscillator();
      over.type = 'triangle';
      over.frequency.setValueAtTime(base * 2.41, start);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.16, start + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.28 + Math.random() * 0.16);
      const og = ctx.createGain();
      og.gain.value = 0.22;
      osc.connect(env);
      over.connect(og);
      og.connect(env);
      env.connect(dest);
      osc.start(start);
      over.start(start);
      osc.stop(start + 0.5);
      over.stop(start + 0.5);
    }
  }

  private synthExhaustBell(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const partials = [
      { ratio: 1.0, amp: 0.34, dur: 2.6 },
      { ratio: 2.0, amp: 0.18, dur: 2.1 },
      { ratio: 2.756, amp: 0.12, dur: 1.7 },
      { ratio: 4.07, amp: 0.08, dur: 1.2 },
    ];
    const base = 185; // F#3 somber toll
    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * p.ratio;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(p.amp, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
      osc.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + p.dur + 0.05);
    });
  }

  private synthBossRoar(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const growl = ctx.createOscillator();
    growl.type = 'sawtooth';
    growl.frequency.setValueAtTime(108, now);
    growl.frequency.exponentialRampToValueAtTime(52, now + 1.25);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 24;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(growl.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(840, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 1.35);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.45, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    growl.connect(lp);
    lp.connect(env);
    env.connect(dest);
    growl.start(now);
    lfo.start(now);
    growl.stop(now + 1.5);
    lfo.stop(now + 1.5);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(210, now + 1.2);
      bp.Q.value = 1.6;
      const ne = ctx.createGain();
      ne.gain.setValueAtTime(0.0001, now);
      ne.gain.exponentialRampToValueAtTime(0.32, now + 0.16);
      ne.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      n.connect(bp);
      bp.connect(ne);
      ne.connect(dest);
      n.start(now, 0, 1.35);
    }
  }

  private synthLevelAnvil(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const freqs = [980, 1740, 2610, 3490];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'square' : 'triangle';
      osc.frequency.value = f;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 8;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.26 / (idx + 1), now + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.95 - idx * 0.12);
      osc.connect(bp);
      bp.connect(env);
      env.connect(dest);
      osc.start(now);
      osc.stop(now + 1.0);
    });
  }

  private synthVictoryFanfare(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const seq = [
      { freq: 293.66, t: 0, d: 0.22 }, // D4
      { freq: 369.99, t: 0.16, d: 0.22 }, // F#4
      { freq: 440.0, t: 0.32, d: 0.22 }, // A4
      { freq: 587.33, t: 0.48, d: 1.5 }, // D5
      { freq: 440.0, t: 0.48, d: 1.5 }, // A4
      { freq: 293.66, t: 0.48, d: 1.5 }, // D4
    ];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(2800, now + 0.55);
    lp.frequency.exponentialRampToValueAtTime(1500, now + 2.0);
    lp.connect(dest);

    seq.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = n.freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + n.t);
      env.gain.exponentialRampToValueAtTime(0.18, now + n.t + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(env);
      env.connect(lp);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
    });
  }

  public playCountdownTick(num: number): void {
    try {
      if (this.settings.muted) return;
      const ctx = this.resumeIfSuspended();
      if (!ctx || !this.sfxGain) return;
      const now = ctx.currentTime;
      const isGo = num <= 0;
      const osc = ctx.createOscillator();
      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isGo ? 880 : num === 1 ? 660 : 440, now);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.14);
      }
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(isGo ? 0.34 : 0.22, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + (isGo ? 0.55 : 0.16));
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + (isGo ? 0.6 : 0.18));
    } catch {}
  }

  public playCardFlip(): void {
    try {
      if (this.settings.muted) return;
      const ctx = this.resumeIfSuspended();
      if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.09);
      bp.Q.value = 1.6;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      src.connect(bp);
      bp.connect(env);
      env.connect(this.sfxGain);
      src.start(now, Math.random() * 1.2, 0.14);
    } catch {}
  }

  public playTap(): void {
    try {
      if (this.settings.muted) return;
      const ctx = this.resumeIfSuspended();
      if (!ctx || !this.sfxGain) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.09, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {}
  }

  public playVictoryChord(): void {
    try {
      if (this.settings.muted) return;
      const ctx = this.resumeIfSuspended();
      if (!ctx || !this.sfxGain) return;
      const now = ctx.currentTime;
      const freqs = [261.63, 329.63, 392.0, 493.88, 523.25]; // Cmaj7 lush reveal chord
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now + idx * 0.03);
        env.gain.exponentialRampToValueAtTime(0.11, now + 0.12 + idx * 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
        osc.connect(env);
        env.connect(this.sfxGain as GainNode);
        osc.start(now + idx * 0.03);
        osc.stop(now + 1.9);
      });
    } catch {}
  }

  public dispose(): void {
    try {
      for (const id of AMBIENT_ORDER) {
        const ch = this.ambients[id];
        if (ch) {
          ch.stopTimers();
          ch.cleanup();
        }
      }
      this.ambients = {};
      if (this.ctx) {
        void this.ctx.close().catch(() => {});
        this.ctx = null;
      }
      this.masterGain = null;
      this.sfxGain = null;
      this.ambientBus = null;
    } catch {}
  }
}

export const audioEngine = new FrosthavenAudioEngine();
