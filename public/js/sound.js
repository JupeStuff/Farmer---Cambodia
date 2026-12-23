/**
 * Kampong Day — Cozy Web Audio Sound Effects & Ambience Engine
 * (Zero speaking/voice audio — crisp playful farm SFX only!)
 */
window.KD_SOUND = (function () {
  let ctx = null;
  let masterVol = 0.8;
  let sfxOn = true;
  let ambOn = true;
  let rainNode = null, rainGain = null, birdTimer = null;

  try {
    const saved = JSON.parse(localStorage.getItem('kd_settings') || '{}');
    if (typeof saved.volume === 'number') masterVol = saved.volume;
    if (typeof saved.sfx === 'boolean') sfxOn = saved.sfx;
    if (typeof saved.ambience === 'boolean') ambOn = saved.ambience;
  } catch {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(f1, dur, type = 'triangle', gain = 0.10, f2 = null, delay = 0) {
    if (!sfxOn || masterVol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain * masterVol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise(dur, freq = 900, gain = 0.06, q = 1.2) {
    if (!sfxOn || masterVol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const filt = c.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = freq; filt.Q.value = q;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(gain * masterVol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(g); g.connect(c.destination);
    src.start(t);
  }

  function setRainAmbience(active) {
    const c = ensure(); if (!c) return;
    if (active && ambOn && masterVol > 0.01) {
      if (!rainNode) {
        const len = c.sampleRate * 2;
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        rainNode = c.createBufferSource(); rainNode.buffer = buf; rainNode.loop = true;
        const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 1100;
        rainGain = c.createGain(); rainGain.gain.value = 0.0;
        rainNode.connect(filt); filt.connect(rainGain); rainGain.connect(c.destination);
        rainNode.start();
      }
      rainGain.gain.setTargetAtTime(0.032 * masterVol, c.currentTime, 0.5);
    } else if (rainGain) {
      rainGain.gain.setTargetAtTime(0.0, c.currentTime, 0.4);
    }
  }

  function startBirds() {
    if (birdTimer) return;
    birdTimer = setInterval(() => {
      if (!ambOn || !sfxOn || masterVol < 0.05 || !ctx || ctx.state !== 'running') return;
      if (Math.random() < 0.45) {
        const f = 1850 + Math.random() * 750;
        tone(f, 0.09, 'sine', 0.016, f * 1.18, 0);
        tone(f * 1.1, 0.11, 'sine', 0.014, f * 0.94, 0.12);
      }
    }, 3200);
  }

  return {
    unlock() { ensure(); startBirds(); },
    configure(opts) {
      if (typeof opts.volume === 'number') masterVol = opts.volume;
      if (typeof opts.sfx === 'boolean') sfxOn = opts.sfx;
      if (typeof opts.ambience === 'boolean') ambOn = opts.ambience;
    },
    setWeather(w) { setRainAmbience(w === 'rainy'); },
    click()    { tone(520, 0.06, 'sine', 0.06, 680); },
    open()     { tone(360, 0.10, 'triangle', 0.07, 540); },
    close()    { tone(480, 0.09, 'triangle', 0.06, 300); },
    seed()     { tone(440, 0.07, 'sine', 0.07, 580); },
    plant()    { noise(0.08, 380, 0.08, 1.0); tone(220, 0.11, 'triangle', 0.08, 360, 0.02); },
    harvest()  { tone(523, 0.11, 'sine', 0.10, 659, 0); tone(784, 0.16, 'sine', 0.10, 1046, 0.07); },
    coin()     { tone(987, 0.09, 'sine', 0.10, null, 0); tone(1318, 0.22, 'sine', 0.11, null, 0.07); },
    machine()  { noise(0.14, 520, 0.07, 2.0); tone(280, 0.16, 'sawtooth', 0.05, 410, 0.02); },
    cow()      { tone(190, 0.28, 'sawtooth', 0.045, 145, 0); tone(155, 0.16, 'triangle', 0.04, 130, 0.2); },
    chicken()  { tone(680, 0.06, 'triangle', 0.06, 920, 0); tone(720, 0.06, 'triangle', 0.06, 520, 0.08); },
    build()    { noise(0.10, 300, 0.09, 1.0); tone(330, 0.12, 'triangle', 0.09, 494, 0.03); tone(659, 0.18, 'sine', 0.08, null, 0.10); },
    quest()    { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.10, null, i * 0.07)); },
    levelUp()  { [523, 659, 784, 987, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.11, f * 1.01, i * 0.08)); },
    tuktuk()   { tone(440, 0.12, 'square', 0.05); tone(440, 0.14, 'square', 0.05, null, 0.18); tone(120, 0.35, 'sawtooth', 0.04, 195, 0.32); },
    wave()     { tone(587, 0.10, 'sine', 0.07, 880); },
    chat()     { tone(740, 0.06, 'sine', 0.05, 920); },
    error()    { tone(220, 0.14, 'sawtooth', 0.06, 150); },
    intro()    { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.38, 'sine', 0.08, null, i * 0.11)); },
    npcHello() { tone(523, 0.09, 'sine', 0.07, 698); }
  };
})();
