// Procedural Web Audio chiptune sound effects (zero external audio files)

export const AUDIO_PREFS_STORAGE_KEY = 'fisios_n0_audio_v1';

interface AudioPrefs {
  muted: boolean;
  volume: number; // 0..1
}

function loadAudioPrefs(): AudioPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { muted: false, volume: 0.7 };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return { muted: false, volume: 0.7 };
    const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
    const vol =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : 0.7;
    return {
      muted: Boolean(parsed.muted),
      volume: vol,
    };
  } catch {
    return { muted: false, volume: 0.7 };
  }
}

function saveAudioPrefs(prefs: AudioPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors gracefully
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private _muted = false;
  private _volume = 0.7;
  private lastKeyTickAt = 0;

  constructor() {
    const prefs = loadAudioPrefs();
    this._muted = prefs.muted;
    this._volume = prefs.volume;
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this._muted = Boolean(value);
    saveAudioPrefs({ muted: this._muted, volume: this._volume });
  }

  get volume(): number {
    return this._volume;
  }

  setVolume(value: number) {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0.7));
    this._volume = clamped;
    if (clamped > 0 && this._muted) {
      this._muted = false;
    }
    saveAudioPrefs({ muted: this._muted, volume: this._volume });
  }

  setMuted(value: boolean) {
    this.muted = value;
  }

  private ensureCtx(): AudioContext | null {
    if (this._muted || this._volume <= 0 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainVal = 0.035,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const effectiveGain = Math.max(0.0002, gainVal * this._volume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(effectiveGain, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Crisp UI / object inspection click */
  playClick() {
    this.tone(587.33, 0.038, 'square', 0.022, 0, 740);
  }

  /** Soft chiptune keystroke tick for V1-Terminal typing (throttled) */
  playKeyTick() {
    const now = performance.now();
    if (now - this.lastKeyTickAt < 38) return;
    this.lastKeyTickAt = now;
    const jitter = 880 + Math.random() * 140;
    this.tone(jitter, 0.018, 'triangle', 0.012);
  }

  /** Two-step chiptune chime when transitioning between clinic rooms */
  playRoomSwitch() {
    this.tone(329.63, 0.055, 'square', 0.022, 0);
    this.tone(440, 0.07, 'square', 0.022, 0.05);
  }

  /** Short positive confirmation chime */
  playSuccess() {
    this.tone(523.25, 0.07, 'square', 0.026, 0);
    this.tone(659.25, 0.08, 'square', 0.026, 0.065);
    this.tone(783.99, 0.13, 'triangle', 0.035, 0.13);
  }

  /** Chiptune mission-complete mini-fanfare */
  playMissionFanfare() {
    this.tone(523.25, 0.075, 'square', 0.028, 0);
    this.tone(659.25, 0.075, 'square', 0.028, 0.075);
    this.tone(783.99, 0.075, 'square', 0.028, 0.15);
    this.tone(1046.5, 0.22, 'square', 0.03, 0.225);
    this.tone(523.25, 0.22, 'triangle', 0.025, 0.225);
  }

  /** Low double-buzz alert for Permission denied / sudoers / auth failure */
  playDenied() {
    this.tone(196, 0.085, 'sawtooth', 0.03, 0, 155);
    this.tone(146.83, 0.13, 'sawtooth', 0.032, 0.095, 110);
  }

  /** Dramatic descending alert for live clinic incidents (blackout / RJ45 intrusion) */
  playIncidentAlert() {
    this.tone(440, 0.09, 'sawtooth', 0.032, 0, 330);
    this.tone(330, 0.11, 'sawtooth', 0.032, 0.1, 220);
    this.tone(220, 0.18, 'square', 0.03, 0.22, 146.83);
  }

  /** Backward-compatible alias */
  playAlert() {
    this.playDenied();
  }
}

export const soundFx = new SoundEngine();
