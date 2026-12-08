// Beat + structure analysis for the club playlist (run once when adding songs).
//
//   node dev/analyze-tracks.mjs            (needs ffmpeg)
//
// For every web/music/*.mp3 it finds the tempo (BPM), where the beats and bars
// start, an energy value per bar, and splits the song into sections
// (intro / groove / build / drop / break / outro). The result goes into
// web/music/tracks.json, which every phone loads, so all clients agree on the
// beat grid, the drops, camera cuts, shakes and auto-dance switches.
//
// Titles/credits already in tracks.json are kept.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'web/music');
const SR = 11025;
const HOP = 256;               // ~23 ms
const HOP_S = HOP / SR;

function decode(file) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

function envelopes(x) {
  const n = Math.floor(x.length / HOP);
  const low = new Float32Array(n), full = new Float32Array(n);
  // one-pole low-pass ~150 Hz for the kick/bass band
  const a = Math.exp(-2 * Math.PI * 150 / SR);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    let sl = 0, sf = 0;
    for (let j = 0; j < HOP; j++) {
      const v = x[i * HOP + j];
      lp = a * lp + (1 - a) * v;
      sl += lp * lp; sf += v * v;
    }
    low[i] = Math.sqrt(sl / HOP); full[i] = Math.sqrt(sf / HOP);
  }
  return { low, full };
}

function onsetFlux(low, full) {
  const f = new Float32Array(low.length);
  for (let i = 1; i < low.length; i++) {
    f[i] = Math.max(0, low[i] - low[i - 1]) * 2 + Math.max(0, full[i] - full[i - 1]);
  }
  // remove slow trend
  const w = 20;
  const out = new Float32Array(f.length);
  let s = 0;
  for (let i = 0; i < f.length; i++) {
    s += f[i]; if (i >= w) s -= f[i - w];
    out[i] = Math.max(0, f[i] - s / Math.min(i + 1, w));
  }
  return out;
}

function estimateTempo(flux, hint) {
  // Autocorrelation over 85..175 BPM, then fine search for the best comb fit.
  // hint = the composer's BPM (tracks.json "bpmHint"): search only near it.
  let best = { bpm: 120, score: -1 };
  for (let bpm = 85; bpm <= 175; bpm += 0.5) {
    const lag = 60 / bpm / HOP_S;
    let s = 0;
    for (let i = 0; i + lag * 4 < flux.length; i += 2) {
      const l = Math.round(lag);
      s += flux[i] * (flux[i + l] + 0.5 * flux[i + 2 * l] + 0.25 * flux[i + 4 * l]);
    }
    // gentle preference for the 115-145 dance range
    const pref = bpm >= 115 && bpm <= 145 ? 1.08 : 1;
    if (s * pref > best.score) best = { bpm, score: s * pref };
  }
  let bpm = hint || best.bpm;
  const fine = (center, span, step) => {
    let b = { bpm: center, score: -1 };
    for (let t = center - span; t <= center + span; t += step) {
      const period = 60 / t / HOP_S;
      for (let ph = 0; ph < period; ph += 1) {
        let s = 0;
        for (let k = ph; k < flux.length; k += period) s += flux[Math.round(k)] || 0;
        if (s > b.score) b = { bpm: t, score: s, phase: ph };
      }
    }
    return b;
  };
  const f1 = fine(bpm, hint ? Math.max(1.5, hint * 0.03) : 1.5, 0.05);
  // very fast songs (metal at 170+) dance in half time: every other beat
  const out = f1.bpm > 155 ? f1.bpm / 2 : f1.bpm;
  return { bpm: Math.round(out * 100) / 100, phase: f1.phase };
}

function analyze(file, hint) {
  const x = decode(file);
  const duration = x.length / SR;
  const { low, full } = envelopes(x);
  const flux = onsetFlux(low, full);
  const { bpm, phase } = estimateTempo(flux, hint);
  const beat = 60 / bpm;
  const beatHops = beat / HOP_S;
  // Bar phase: of the 4 beats, the one where the low band hits hardest starts the bar.
  let bestBar = 0, bestS = -1;
  for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = phase + j * beatHops; k < low.length; k += beatHops * 4) s += low[Math.round(k)] || 0;
    if (s > bestS) { bestS = s; bestBar = j; }
  }
  let offset = (phase + bestBar * beatHops) * HOP_S;
  const bar = beat * 4;
  while (offset - bar >= 0) offset -= bar;

  // Energy per bar (0..1), smoothed a little.
  const bars = Math.floor((duration - offset) / bar);
  const e = [];
  for (let b = 0; b < bars; b++) {
    const i0 = Math.floor((offset + b * bar) / HOP_S), i1 = Math.floor((offset + (b + 1) * bar) / HOP_S);
    let s = 0;
    for (let i = i0; i < i1; i++) s += full[i] * 0.6 + low[i] * 0.8;
    e.push(s / Math.max(1, i1 - i0));
  }
  const mn = Math.min(...e), mx = Math.max(...e);
  const energy = e.map((v, i) => {
    const a = e[Math.max(0, i - 1)], c = e[Math.min(e.length - 1, i + 1)];
    return Math.round(((v * 2 + a + c) / 4 - mn) / (mx - mn || 1) * 100) / 100;
  });

  // Sections relative to this song's own energy range:
  // drop = loudest ~35% of bars, break = quietest ~20%, build = up to 4 bars into a drop.
  const sorted = [...energy].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] || 0;
  const flat = q(0.9) - q(0.1) < 0.18;
  let label;
  if (flat) {
    // Constant-energy song: give it a phrase structure (16 bars groove, 16 bars drop...).
    label = energy.map((_, i) => (i < 8 ? 'groove' : Math.floor((i - 8) / 16) % 2 === 0 ? 'drop' : 'groove'));
  } else {
    const hi = Math.max(q(0.65), 0.45), lo = Math.min(q(0.2), 0.4);
    label = energy.map((v) => (v >= hi ? 'drop' : v <= lo ? 'break' : 'groove'));
  }
  // close 1-bar gaps inside drops, drop drops shorter than 4 bars
  for (let i = 1; i < label.length - 1; i++) if (label[i] !== 'drop' && label[i - 1] === 'drop' && label[i + 1] === 'drop') label[i] = 'drop';
  for (let i = 0; i < label.length;) {
    let j = i; while (j < label.length && label[j] === label[i]) j++;
    if (label[i] === 'drop' && j - i < 4) for (let k = i; k < j; k++) label[k] = 'groove';
    i = j;
  }
  for (let i = 1; i < label.length; i++) {
    if (label[i] === 'drop' && label[i - 1] !== 'drop') {
      for (let k = i - 1; k >= Math.max(0, i - 4) && label[k] !== 'drop'; k--) label[k] = 'build';
    }
  }
  if (label.length) {
    for (let k = 0; k < Math.min(4, label.length) && label[k] !== 'drop' && label[k] !== 'build'; k++) label[k] = 'intro';
    for (let k = label.length - 1; k >= Math.max(0, label.length - 4) && label[k] !== 'drop'; k--) label[k] = 'outro';
  }
  const sections = [];
  for (let i = 0; i < label.length;) {
    let j = i; while (j < label.length && label[j] === label[i]) j++;
    sections.push([label[i], i, j]); // [name, startBar, endBar)
    i = j;
  }
  return { duration: Math.round(duration * 100) / 100, bpm, offset: Math.round(offset * 1000) / 1000, energy, sections };
}

const prev = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'tracks.json'), 'utf8')); } catch { return []; } })();
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.mp3')).sort();
const out = [];
for (const file of files) {
  const old = prev.find((t) => t.file === file) || {};
  const a = analyze(path.join(DIR, file), old.bpmHint);
  const title = old.title || file.replace(/\.mp3$/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  out.push({ title, artist: old.artist || '', credit: old.credit || '', file, ...(old.bpmHint ? { bpmHint: old.bpmHint } : {}), ...a });
  const drops = a.sections.filter((s) => s[0] === 'drop').map((s) => `${s[1]}-${s[2]}`).join(', ');
  console.log(`${file}: ${a.bpm} BPM, offset ${a.offset}s, ${a.duration}s, ${a.energy.length} bars, drops at bars ${drops || 'none'}`);
}
fs.writeFileSync(path.join(DIR, 'tracks.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${out.length} tracks to web/music/tracks.json`);
