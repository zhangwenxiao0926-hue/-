/**
 * Retro procedural Web Audio API sound effects & atmospheric BGM synthesizer.
 * Zero external audio assets required; unlocks automatically on first user gesture.
 */

export type BgmTrack = 'none' | 'town' | 'field' | 'cave' | 'siege';

class RetroAudioSystem {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmVolume = 0.32;
  private sfxVolume = 0.55;
  private muted = false;
  private currentTrack: BgmTrack = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applyVolumes();
      this.buildNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 1.2, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setVolumes(bgm: number, sfx: number, muted: boolean) {
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.bgmGain.gain.setTargetAtTime(this.muted ? 0 : this.bgmVolume * 0.28, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.45, now, 0.04);
  }

  public playBgm(track: BgmTrack) {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (track === 'none') return;
    this.bgmStep = 0;

    // Eastern pentatonic motifs matching classic 2003 Legend moods
    const townNotes = [293.66, 329.63, 440.0, 392.0, 329.63, 293.66, 220.0, 261.63, 293.66, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66];
    const fieldNotes = [220.0, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 220.0, 196.0, 220.0, 293.66, 261.63];
    const caveNotes = [110.0, 0, 116.54, 0, 98.0, 0, 146.83, 0, 103.83, 0, 82.41, 0];
    const siegeBass = [110.0, 110.0, 130.81, 110.0, 146.83, 130.81, 98.0, 110.0];

    const intervalMs = track === 'siege' ? 420 : track === 'cave' ? 1100 : track === 'town' ? 680 : 780;

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running' || this.muted || this.bgmVolume <= 0.01) return;
      const now = this.ctx.currentTime;

      if (track === 'town') {
        const freq = townNotes[this.bgmStep % townNotes.length];
        this.playPluck(freq, now, 1.35, 0.32, 'triangle', this.bgmGain);
        if (this.bgmStep % 4 === 0) {
          this.playPluck(freq * 0.5, now, 2.2, 0.22, 'sine', this.bgmGain);
        }
      } else if (track === 'field') {
        const freq = fieldNotes[this.bgmStep % fieldNotes.length];
        this.playPluck(freq, now, 1.4, 0.26, 'triangle', this.bgmGain);
        if (this.bgmStep % 6 === 0) {
          this.playPad(freq * 0.5, now, 3.2, 0.14);
        }
      } else if (track === 'cave') {
        const freq = caveNotes[this.bgmStep % caveNotes.length];
        if (freq > 0) this.playPad(freq, now, 2.4, 0.28);
        if (Math.random() < 0.28) {
          // Distant water drip
          const dripFreq = 880 + Math.random() * 520;
          this.playPluck(dripFreq, now + 0.15, 0.22, 0.08, 'sine', this.bgmGain);
        }
      } else if (track === 'siege') {
        // War drums + low bronze brass
        const beat = this.bgmStep % 8;
        if (beat === 0 || beat === 3 || beat === 4 || beat === 6) {
          this.playDrum(now, beat === 0 ? 0.55 : 0.34, this.bgmGain);
        }
        const bf = siegeBass[beat];
        if (beat % 2 === 0) {
          this.playPluck(bf, now, 0.72, 0.25, 'sawtooth', this.bgmGain);
        }
        if (this.bgmStep % 32 === 0) {
          this.playWarHorn(now, 0.22, this.bgmGain);
        }
      }
      this.bgmStep++;
    }, intervalMs);
  }

  private playPluck(freq: number, start: number, dur: number, vol: number, type: OscillatorType, dest: AudioNode) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' ? 420 : 1400, start);
    filter.frequency.exponentialRampToValueAtTime(220, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  private playPad(freq: number, start: number, dur: number, vol: number) {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bgmGain);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  private playDrum(start: number, vol: number, dest: AudioNode) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, start);
    osc.frequency.exponentialRampToValueAtTime(42, start + 0.24);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + 0.3);
  }

  private playWarHorn(start: number, vol: number, dest: AudioNode) {
    if (!this.ctx) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(146.83, start);
    osc1.frequency.linearRampToValueAtTime(164.81, start + 0.35);
    osc1.frequency.setValueAtTime(164.81, start + 1.5);
    osc2.frequency.setValueAtTime(220.0, start);
    osc2.frequency.linearRampToValueAtTime(246.94, start + 0.35);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.25);
    g.gain.setValueAtTime(vol * 0.85, start + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 2.2);
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + 2.25);
    osc2.stop(start + 2.25);
  }

  private playNoise(dur: number, filterFreq: number, filterType: BiquadFilterType, vol: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, filterFreq * 0.3), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // ==================== SFX ====================
  public playSword(heavy = false) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(heavy ? 0.22 : 0.12, heavy ? 1200 : 1850, 'bandpass', heavy ? 0.55 : 0.32);
    if (heavy) {
      this.playDrum(this.ctx.currentTime, 0.35, this.sfxGain);
    }
  }

  public playFireSlash() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(0.36, 900, 'lowpass', 0.65);
    this.playPluck(190, this.ctx.currentTime, 0.35, 0.4, 'sawtooth', this.sfxGain);
  }

  public playLightning() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoise(0.32, 3200, 'highpass', 0.55);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.28);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playFire() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(0.4, 720, 'bandpass', 0.45);
  }

  public playIce() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(0.42, 2600, 'bandpass', 0.42);
    this.playPluck(1320, this.ctx.currentTime, 0.3, 0.18, 'triangle', this.sfxGain);
    this.playPluck(1760, this.ctx.currentTime + 0.06, 0.3, 0.15, 'triangle', this.sfxGain);
  }

  public playPoison() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(0.28, 2200, 'highpass', 0.28);
  }

  public playHeal() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playPluck(f, now + i * 0.055, 0.42, 0.2, 'sine', this.sfxGain!);
    });
  }

  public playHit() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    this.playNoise(0.08, 650, 'lowpass', 0.25);
  }

  public playMonsterDeath() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.32);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playGoldPickup() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playPluck(1980, now, 0.14, 0.22, 'sine', this.sfxGain);
    this.playPluck(2640, now + 0.05, 0.18, 0.18, 'sine', this.sfxGain);
  }

  public playRareDrop() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66, 1760].forEach((f, i) => {
      this.playPluck(f, now + i * 0.075, 0.7, 0.32, 'triangle', this.sfxGain!);
    });
  }

  public playLevelUp() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      this.playPluck(f, now + i * 0.09, 0.85, 0.34, 'triangle', this.sfxGain!);
    });
  }

  public playSiegeHorn() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playWarHorn(now, 0.55, this.sfxGain);
    this.playDrum(now + 0.1, 0.55, this.sfxGain);
    this.playDrum(now + 0.45, 0.45, this.sfxGain);
  }

  public playPortal() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [330, 440, 660, 880].forEach((f, i) => {
      this.playPluck(f, now + i * 0.04, 0.32, 0.2, 'sine', this.sfxGain!);
    });
  }

  public playPotion() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playPluck(480, now, 0.12, 0.2, 'sine', this.sfxGain);
    this.playPluck(680, now + 0.06, 0.16, 0.18, 'sine', this.sfxGain);
  }
}

export const audio = new RetroAudioSystem();
