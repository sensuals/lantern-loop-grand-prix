// Tiny synthesized sound: engine hum, item chimes and a finish fanfare.
// No audio files, everything is WebAudio oscillators.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engine.start();
  }

  setEngine(speedRatio, boosting) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 40 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.015 + speedRatio * 0.035, t, 0.08);
  }

  blip(freq, dur = 0.12, type = 'sine', gain = 0.08, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  pickup() { this.blip(880, 0.1, 'sine', 0.09); this.blip(1320, 0.14, 'sine', 0.08, 0.07); }
  coin() { this.blip(1568, 0.08, 'square', 0.035); }
  boost() { this.blip(220, 0.35, 'sawtooth', 0.06); this.blip(440, 0.35, 'sawtooth', 0.05, 0.08); }
  bump() { this.blip(90, 0.16, 'triangle', 0.12); }
  count(final) { this.blip(final ? 1046 : 523, final ? 0.4 : 0.16, 'square', 0.07); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.blip(f, 0.24, 'triangle', 0.1, i * 0.14));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
