"use strict";
/* WebAudio: engine, wind, warnings, ring chime. No assets, no network. */
const AudioSys = {
  ctx: null, engine: null, engineGain: null, wind: null, windGain: null, muted: false,
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.engine = c.createOscillator(); this.engine.type = "sawtooth"; this.engine.frequency.value = 55;
      const sub = c.createOscillator(); sub.type = "square"; sub.frequency.value = 28;
      const filt = c.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 420;
      this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
      this.engine.connect(filt); sub.connect(filt); filt.connect(this.engineGain); this.engineGain.connect(c.destination);
      this.engine.start(); sub.start(); this.sub = sub;
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.wind = c.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
      const wf = c.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 700; wf.Q.value = 0.6;
      this.windGain = c.createGain(); this.windGain.gain.value = 0;
      this.wind.connect(wf); wf.connect(this.windGain); this.windGain.connect(c.destination);
      this.wind.start();
    } catch (e) { this.ctx = null; }
  },
  update(throttle, speed, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(45 + throttle * 95, t, 0.08);
    if (this.sub) this.sub.frequency.setTargetAtTime(23 + throttle * 48, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 2600) : 0, t, 0.15);
  },
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  ring() { this.tone(880, 0.35, "sine", 0.14); setTimeout(() => this.tone(1318, 0.45, "sine", 0.12), 90); },
  warn() { this.tone(220, 0.18, "square", 0.07); },
  hit() { this.tone(90, 0.4, "sawtooth", 0.18, 40); },
  good() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, "triangle", 0.13), i * 110)); },
  bad() { this.tone(320, 0.9, "sawtooth", 0.14, 70); }
};
