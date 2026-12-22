// Procedural Web Audio chiptune sound effects (zero external audio files)

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastKeyTickAt = 0;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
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
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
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

  /** Backward-compatible alias */
  playAlert() {
    this.playDenied();
  }
}

export const soundFx = new SoundEngine();
