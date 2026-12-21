window.FS = window.FS || {};

FS.Audio = (function () {
  let ctx = null;
  let muted = false;
  let masterVol = 0.85;
  let unlocked = false;
  let rainNode = null;
  let rainGain = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.08, endFreq = null, delay = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain * masterVol, t + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, filterFreq = 900, gain = 0.06, q = 1.2) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = filterFreq;
    filt.Q.value = q;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(gain * masterVol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(c.destination);
    src.start(t);
  }

  let harvestCombo = 0;
  let lastHarvestTime = 0;

  return {
    unlock() { ensure(); },
    setMuted(m) {
      muted = !!m;
      if (rainGain && ctx) {
        rainGain.gain.setTargetAtTime(muted ? 0 : 0.025 * masterVol, ctx.currentTime, 0.2);
      }
    },
    setVolume(v) {
      masterVol = Math.max(0, Math.min(1, Number(v)));
      if (rainGain && ctx) {
        rainGain.gain.setTargetAtTime(muted ? 0 : 0.025 * masterVol, ctx.currentTime, 0.2);
      }
    },
    getVolume() { return masterVol; },
    isMuted() { return muted; },
    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },
    setRain(active) {
      if (!unlocked || !ctx) return;
      if (active && !rainNode) {
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6;
        rainNode = ctx.createBufferSource();
        rainNode.buffer = buf;
        rainNode.loop = true;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 1200;
        rainGain = ctx.createGain();
        rainGain.gain.value = 0;
        rainNode.connect(filt);
        filt.connect(rainGain);
        rainGain.connect(ctx.destination);
        rainNode.start();
      }
      if (rainGain) {
        rainGain.gain.setTargetAtTime(active && !muted ? 0.022 : 0, ctx.currentTime, 0.4);
      }
    },
    till() {
      noiseBurst(0.11, 240, 0.14, 0.8);
      tone(125, 0.1, 'triangle', 0.11, 68);
    },
    water() {
      noiseBurst(0.18, 1650, 0.055, 1.5);
      tone(520, 0.1, 'sine', 0.035, 780);
    },
    plant() {
      tone(340, 0.09, 'triangle', 0.08, 490);
      tone(510, 0.08, 'sine', 0.05, 620, 0.05);
    },
    harvest(quality = 0) {
      const now = performance.now();
      if (now - lastHarvestTime < 1400) harvestCombo = Math.min(8, harvestCombo + 1);
      else harvestCombo = 0;
      lastHarvestTime = now;
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 880, 987.77];
      const base = scale[harvestCombo] || 523.25;
      tone(base, 0.16, 'triangle', 0.09, base * 1.12);
      if (quality >= 2) {
        tone(base * 1.5, 0.24, 'sine', 0.07, base * 1.5, 0.06);
      }
    },
    coin() {
      tone(988, 0.09, 'sine', 0.07, 988);
      tone(1319, 0.22, 'sine', 0.075, 1319, 0.06);
    },
    build() {
      noiseBurst(0.08, 520, 0.11, 1.1);
      tone(190, 0.12, 'square', 0.04, 140);
      tone(420, 0.14, 'triangle', 0.07, 560, 0.07);
    },
    pet() {
      tone(440, 0.09, 'sine', 0.07, 587);
      tone(587, 0.13, 'sine', 0.06, 740, 0.07);
    },
    animal(type) {
      if (type === 'chicken') {
        tone(620, 0.06, 'triangle', 0.045, 760);
        tone(540, 0.07, 'triangle', 0.04, 650, 0.07);
      } else {
        tone(140, 0.28, 'sawtooth', 0.035, 118);
      }
    },
    compost() {
      noiseBurst(0.14, 380, 0.08, 0.9);
      tone(290, 0.14, 'sine', 0.06, 420);
    },
    dawn() {
      tone(523.25, 0.4, 'sine', 0.06, 523.25, 0);
      tone(659.25, 0.45, 'sine', 0.055, 659.25, 0.12);
      tone(783.99, 0.6, 'sine', 0.05, 783.99, 0.24);
    },
    click() {
      tone(680, 0.045, 'sine', 0.04, 520);
    },
    error() {
      tone(200, 0.12, 'triangle', 0.065, 155);
    },
    unlockTech() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, 0.26, 'triangle', 0.07, f * 1.01, i * 0.07);
      });
    },
    cast() {
      noiseBurst(0.18, 920, 0.08, 1.0);
      tone(320, 0.16, 'sine', 0.05, 190, 0.06);
    },
    bite() {
      tone(780, 0.09, 'triangle', 0.1, 1040);
      tone(1040, 0.12, 'triangle', 0.1, 1280, 0.08);
    },
    fishCatch() {
      [587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
        tone(f, 0.22, 'sine', 0.085, f * 1.02, i * 0.06);
      });
    },
    hello() {
      tone(493.88, 0.09, 'sine', 0.055, 659.25);
      tone(659.25, 0.12, 'sine', 0.05, 740, 0.07);
    },
    thunder() {
      noiseBurst(0.65, 130, 0.12, 0.6);
      tone(65, 0.55, 'sawtooth', 0.04, 38);
    }
  };
})();
