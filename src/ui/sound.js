// WDSound — optional offline Web Audio API tactile sound synthesizer (OFF by default).
const WDSound = (() => {
  if (typeof module !== 'undefined') return { isOn: () => false, setOn() {}, play() {} };
  const KEY = 'wd-sound';
  let ctx = null;
  function isOn() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOn(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} if (v) play('chime'); }
  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(c, freq, endFreq, dur, vol, type = 'sine', delay = 0) {
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function play(kind) {
    if (!isOn()) return;
    const c = ensure();
    if (!c) return;
    try {
      if (kind === 'tick') tone(c, 520, 880, 0.07, 0.06, 'triangle');
      else if (kind === 'stamp') { tone(c, 180, 75, 0.09, 0.09, 'sine'); tone(c, 320, 140, 0.05, 0.04, 'triangle', 0.02); }
      else if (kind === 'lid') tone(c, 360, 560, 0.06, 0.045, 'triangle');
      else if (kind === 'tear') {
        const len = Math.floor(c.sampleRate * 0.075);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = c.createBufferSource(); src.buffer = buf;
        const filt = c.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 1800; filt.Q.value = 1.2;
        const g = c.createGain(); g.gain.setValueAtTime(0.05, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.075);
        src.connect(filt); filt.connect(g); g.connect(c.destination); src.start();
      } else if (kind === 'chime') {
        tone(c, 523.25, 523.25, 0.14, 0.055, 'triangle', 0);
        tone(c, 659.25, 659.25, 0.18, 0.055, 'triangle', 0.07);
        tone(c, 783.99, 783.99, 0.24, 0.05, 'sine', 0.14);
      }
    } catch (e) { /* audio ignored */ }
  }
  return { isOn, setOn, play };
})();
