// UI sound effects + tap "juice" for the whole app.
//
// Every sound is synthesized with Web Audio (no audio files to download).
// Pitch is randomized a little so repeated taps don't sound robotic.
//
//   sfx.play('tap' | 'shop' | 'inventory' | 'settings' | 'chat' | 'camera' |
//            'open' | 'close' | 'buy' | 'coin' | 'select' | 'tab' | 'error' | 'emote')
//
// Any <button> gets the unified tap sound + a jelly squash on press; a button
// can pick its own sound with data-sfx="shop" (data-sfx="none" for silence).

let ctx = null;
let master = null;
let volume = 0.7;
let noiseBuf = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

export function setSfxVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume;
}
export const sfxVolume = () => volume;

const rnd = (a) => 1 + (Math.random() * 2 - 1) * a;

function tone(t, type, f0, f1, dur, vol, attack = 0.004) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(t, dur, vol, type, f0, f1 = f0, q = 1) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
}

const SOUNDS = {
  // unified tap: soft rubbery "bloop"
  tap(t) { const p = rnd(0.06); tone(t, 'sine', 820 * p, 520 * p, 0.09, 0.32); tone(t, 'triangle', 1640 * p, 1300 * p, 0.04, 0.08); },
  tab(t) { const p = rnd(0.05); tone(t, 'square', 1200 * p, 1100 * p, 0.035, 0.06); tone(t + 0.01, 'sine', 900 * p, 700 * p, 0.05, 0.18); },
  select(t) { const p = rnd(0.08); tone(t, 'triangle', 660 * p, 990 * p, 0.12, 0.22); },
  // shop: coin jingle
  shop(t) { const p = rnd(0.03); [1318, 1760, 2637].forEach((f, i) => tone(t + i * 0.055, 'square', f * p, f * p, 0.12, 0.07)); noise(t, 0.18, 0.06, 'highpass', 7000); },
  coin(t) { const p = rnd(0.05); tone(t, 'square', 1975 * p, 1975 * p, 0.06, 0.07); tone(t + 0.06, 'square', 2637 * p, 2637 * p, 0.18, 0.07); },
  // inventory: cloth swoosh + pop
  inventory(t) { noise(t, 0.22, 0.22, 'bandpass', 600, 2600, 0.8); tone(t + 0.12, 'sine', 500, 900, 0.08, 0.2); },
  // settings: mechanical double click
  settings(t) { noise(t, 0.025, 0.35, 'bandpass', 3000, 3000, 3); noise(t + 0.06, 0.03, 0.3, 'bandpass', 2200, 2200, 3); },
  // chat: bubble pop
  chat(t) { const p = rnd(0.07); tone(t, 'sine', 420 * p, 1300 * p, 0.08, 0.3); },
  pong(t) { tone(t, 'sine', 1500, 900, 0.05, 0.3); noise(t, 0.03, 0.18, 'bandpass', 2500, 2500, 2); },
  whoosh(t) { noise(t, 0.32, 0.3, 'bandpass', 700, 3400, 1.2); tone(t + 0.02, 'sine', 520, 1100, 0.2, 0.08); },
  emote(t) { [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.045, 'triangle', f, f, 0.12, 0.13)); },
  // camera: shutter
  camera(t) { noise(t, 0.05, 0.4, 'bandpass', 1800, 900, 1.5); noise(t + 0.07, 0.06, 0.3, 'bandpass', 2400, 1200, 1.5); },
  open(t) { noise(t, 0.18, 0.12, 'bandpass', 500, 3000, 1); tone(t, 'sine', 300, 700, 0.15, 0.12); },
  close(t) { noise(t, 0.14, 0.1, 'bandpass', 2500, 500, 1); tone(t, 'sine', 600, 300, 0.12, 0.1); },
  // purchase: cash register arpeggio
  buy(t) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * 0.06, 'square', f, f, 0.16, 0.07)); noise(t + 0.3, 0.25, 0.08, 'highpass', 6000); },
  error(t) { tone(t, 'sawtooth', 180, 140, 0.18, 0.12); tone(t + 0.09, 'sawtooth', 150, 110, 0.18, 0.1); },
};

export function play(name) {
  if (volume <= 0 || name === 'none') return;
  if (!ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  const fn = SOUNDS[name] || SOUNDS.tap;
  try { fn(ctx.currentTime + 0.005); } catch { /* audio not ready */ }
}

// Jelly squash on press (CSS animation), for any element.
const JELLY_ON = false;
// Turned off app-wide on 2026-12-09 (owner: it hit every button); kept as a no-op
// so callers don't need to change.
export function jelly(el) {
  if (!el || !JELLY_ON) return;
  el.classList.remove('jelly');
  void el.offsetWidth; // restart the animation
  el.classList.add('jelly');
}

// Global: every button / [data-sfx] element gets the tap sound on press.
export function installUiJuice() {
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('button, [data-sfx], .tile, .scard');
    if (!el || el.disabled) return;
    const kind = el.dataset.sfx || (el.classList.contains('tile') ? 'select' : 'tap');
    play(kind);
    jelly(el);
  }, { passive: true });
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'jelly') e.target.classList.remove('jelly');
  });
}
