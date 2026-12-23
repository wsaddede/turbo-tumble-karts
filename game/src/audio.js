// Tiny synthesized sound: engine hum, item jingles, spins and cheers.
// No audio files, everything is oscillators and filtered noise.
let ctx = null, master = null, engineOsc = null, engineGain = null;
export let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { ctx = null; return; }
  master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(lp).connect(engineGain).connect(master);
  engineOsc.start();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}

export function engineSound(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.045 + speedRatio * 0.05 : 0, t, 0.09);
}

function tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  count(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.2); },
  pickup() { tone(660, 0.09); tone(990, 0.12, 'square', 0.16, null, 0.07); },
  boost() { tone(220, 0.42, 'sawtooth', 0.14, 880); },
  banana() { tone(520, 0.3, 'triangle', 0.2, 140); },
  missile() { tone(1200, 0.35, 'sawtooth', 0.1, 300); },
  hit() { tone(160, 0.3, 'square', 0.22, 60); tone(90, 0.4, 'triangle', 0.2, 45, 0.03); },
  drift() { tone(300, 0.16, 'triangle', 0.07, 520); },
  lap() { tone(784, 0.12); tone(1046, 0.2, 'square', 0.16, null, 0.1); },
  finish(win) {
    const notes = win ? [523, 659, 784, 1046] : [392, 370, 349, 311];
    notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, null, i * 0.16));
  },
};
