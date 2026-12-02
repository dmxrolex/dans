// Club Neon DJ engine.
//
// Two sources of music:
//  1. Licensed audio files listed in web/music/tracks.json (played as a shared
//     playlist, synced by server time).
//  2. If that list is empty: built-in 8-bit style tracks synthesized in the
//     browser (Web Audio), so there is nothing to license. The set is a fixed loop of tracks that starts at EPOCH, so any
// client that knows the server time knows exactly which track, bar and beat is
// playing. Everyone hears the same drop at the same moment, with no streaming
// server needed.

export const DJ_NAME = 'DJ Pixel';
export const EPOCH = Date.UTC(2026, 11, 1);

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};
const PROGRESSIONS = {
  minor: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6]],
  dorian: [[0, 3, 0, 4], [0, 1, 3, 4]],
  phrygian: [[0, 1, 0, 6], [0, 1, 5, 1]],
};

// 96-bar song form shared by every track: short intro, three drops, no long quiet parts.
const FORM = [
  { name: 'intro', start: 0, end: 4 },
  { name: 'groove', start: 4, end: 12 },
  { name: 'build', start: 12, end: 16 },
  { name: 'drop', start: 16, end: 32 },
  { name: 'break', start: 32, end: 36 },
  { name: 'build', start: 36, end: 40 },
  { name: 'drop', start: 40, end: 60 },
  { name: 'groove', start: 60, end: 68 },
  { name: 'build', start: 68, end: 72 },
  { name: 'drop', start: 72, end: 92 },
  { name: 'outro', start: 92, end: 96 },
];
const BARS = 96;

// Per-style 16-step patterns. Bass values are semitone offsets from the chord root.
const _ = null;
const STYLES = {
  house: {
    hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0].map((v, i) => (i % 4 === 2 ? 0 : v * 0.5)),
    open: [2, 6, 10, 14],
    bass: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 12, _],
    stab: [3, 6, 10, 13],
    arp: [0, _, 1, _, 2, _, 1, _, 0, _, 2, _, 3, _, 2, _],
    pad: true,
  },
  disco: {
    hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    open: [2, 6, 10, 14],
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 0, _, 12, 7],
    stab: [2, 6, 10, 14],
    arp: [0, _, 0, 2, _, 1, _, 0, 3, _, 2, _, 1, _, 0, _],
    pad: false,
  },
  trance: {
    hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    open: [2, 6, 10, 14],
    bass: [_, _, 0, 0, _, _, 0, 0, _, _, 0, 0, _, _, 0, 0],
    stab: [],
    arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3],
    pad: true,
  },
  techno: {
    hat: [0.6, 0.4, 1, 0.4, 0.6, 0.4, 1, 0.4, 0.6, 0.4, 1, 0.4, 0.6, 0.4, 1, 0.4],
    open: [],
    bass: [_, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 12, 0],
    stab: [0, 3, 6, 9, 12],
    arp: [0, _, _, 0, _, _, 1, _, _, 0, _, _, 2, _, _, _],
    pad: false,
  },
};

const TRACK_DEFS = [
  { id: 'neon-pulse', title: 'Neon Pulse', style: 'house', bpm: 124, root: 45, scale: 'minor', seed: 11 },
  { id: 'gift-rush', title: 'Gift Rush', style: 'disco', bpm: 118, root: 41, scale: 'dorian', seed: 23 },
  { id: 'star-drop', title: 'Star Drop', style: 'trance', bpm: 134, root: 43, scale: 'minor', seed: 37 },
  { id: 'night-shift', title: 'Night Shift', style: 'techno', bpm: 128, root: 40, scale: 'phrygian', seed: 53 },
];

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTrack(def, index) {
  const rnd = mulberry32(def.seed);
  const scale = SCALES[def.scale];
  const progs = PROGRESSIONS[def.scale];
  const prog = progs[Math.floor(rnd() * progs.length)];
  const note = (deg, oct) => {
    const n = scale.length;
    const o = Math.floor(deg / n);
    const d = ((deg % n) + n) % n;
    return def.root + 12 * (oct + o) + scale[d];
  };
  const barMs = 240000 / def.bpm;
  return {
    ...def,
    index,
    chords: prog.map((d) => [note(d, 1), note(d + 2, 1), note(d + 4, 1)]),
    bassRoots: prog.map((d) => note(d, 0)),
    hue: [300, 35, 190, 265][index % 4],
    barMs,
    beatMs: barMs / 4,
    stepMs: barMs / 16,
    dur: BARS * barMs,
  };
}

let TRACKS = TRACK_DEFS.map(buildTrack);
let CYCLE = TRACKS.reduce((s, t) => s + t.dur, 0);
export function tracks() { return TRACKS; }

// Load web/music/tracks.json. Each entry:
//   { "title": "...", "file": "song.mp3", "bpm": 128, "duration": 215.3,
//     "offset": 0.42, "drops": [[64.1, 94.2], [150, 180]] }
// duration/offset/drops are in seconds; offset = time of the first downbeat.
// Every client must see the same list, so the set stays in sync.
export async function loadPlaylist() {
  try {
    const res = await fetch('music/tracks.json', { cache: 'no-cache' });
    if (!res.ok) return false;
    const list = await res.json();
    const files = (Array.isArray(list) ? list : []).filter((t) => t && t.file && t.bpm > 0 && t.duration > 10);
    if (!files.length) return false;
    TRACKS = files.map((t, index) => {
      const beatMs = 60000 / t.bpm;
      return {
        kind: 'file', index, id: 'file-' + index, title: String(t.title || t.file), file: t.file,
        artist: String(t.artist || ''), credit: String(t.credit || ''),
        bpm: t.bpm, beatMs, barMs: beatMs * 4, stepMs: beatMs / 4,
        dur: t.duration * 1000, offset: (t.offset || 0) * 1000,
        drops: Array.isArray(t.drops) ? t.drops.map(([a, b]) => [a * 1000, b * 1000]) : [],
        // From dev/analyze-tracks.mjs: per-bar energy and [name, startBar, endBar) sections.
        energyBars: Array.isArray(t.energy) ? t.energy : null,
        sections: Array.isArray(t.sections) ? t.sections : null,
        hue: [150, 300, 190, 35, 265, 100][index % 6],
      };
    });
    CYCLE = TRACKS.reduce((s, t) => s + t.dur, 0);
    return true;
  } catch { return false; }
}

export function sectionAt(bar) {
  for (const s of FORM) if (bar < s.end) return s;
  return FORM[FORM.length - 1];
}

function sectionEnergy(sec, barF) {
  const p = Math.min(1, Math.max(0, (barF - sec.start) / (sec.end - sec.start)));
  switch (sec.name) {
    case 'intro': return 0.5 + 0.1 * p;
    case 'groove': return 0.72;
    case 'build': return 0.65 + 0.33 * p;
    case 'drop': return 1;
    case 'break': return 0.4;
    default: return 0.6 - 0.2 * p; // outro
  }
}

function locate(serverMs) {
  let p = ((serverMs - EPOCH) % CYCLE + CYCLE) % CYCLE;
  for (const T of TRACKS) {
    if (p < T.dur) return { T, pos: p, trackStart: serverMs - p };
    p -= T.dur;
  }
  return { T: TRACKS[0], pos: 0, trackStart: serverMs };
}

// Everything the visuals need for a given moment. Pure function of server time.
export function timeline(serverMs) {
  const { T, pos, trackStart } = locate(serverMs);
  if (T.kind === 'file') return fileTimeline(T, pos, trackStart);
  const beatF = pos / T.beatMs;
  const barF = beatF / 4;
  const bar = Math.floor(barF);
  const sec = sectionAt(bar);
  const kickOn = sec.name !== 'break' && !(sec.name === 'build' && sec.end - bar <= 1);
  const beatPhase = beatF - Math.floor(beatF);
  return {
    track: T,
    pos,
    trackStart,
    timeLeft: T.dur - pos,
    beatF,
    barF,
    bar,
    beatInBar: beatF - bar * 4,
    beatPhase,
    section: sec,
    sectionProgress: (barF - sec.start) / (sec.end - sec.start),
    energy: sectionEnergy(sec, barF),
    kickOn,
    kick: kickOn ? Math.exp(-beatPhase * 5) : 0,
    isDrop: sec.name === 'drop',
  };
}

function fileTimeline(T, pos, trackStart) {
  const beatF = Math.max(0, (pos - T.offset) / T.beatMs);
  const bar = Math.floor(beatF / 4);
  let section;
  let energy;
  if (T.sections) {
    const sec = T.sections.find((x) => bar >= x[1] && bar < x[2]) || T.sections[T.sections.length - 1];
    section = { name: sec[0], start: sec[1], end: sec[2] };
    const eb = T.energyBars;
    const e0 = eb[Math.min(bar, eb.length - 1)] || 0, e1 = eb[Math.min(bar + 1, eb.length - 1)] || e0;
    const f = beatF / 4 - bar;
    energy = 0.3 + 0.7 * (e0 + (e1 - e0) * f);
    if (section.name === 'drop') energy = Math.max(energy, 0.9);
  } else {
    const drop = T.drops.find(([a, b]) => pos >= a && pos < b);
    section = drop
      ? { name: 'drop', start: Math.floor((drop[0] - T.offset) / T.barMs), end: Math.floor((drop[1] - T.offset) / T.barMs) }
      : { name: 'groove', start: 0, end: Math.ceil(T.dur / T.barMs) };
    energy = drop ? 1 : 0.7;
  }
  const beatPhase = beatF - Math.floor(beatF);
  const kickOn = section.name !== 'break';
  return {
    track: T, pos, trackStart, timeLeft: T.dur - pos, beatF, barF: beatF / 4, bar,
    beatInBar: beatF - bar * 4, beatPhase, section,
    sectionProgress: (beatF / 4 - section.start) / Math.max(1, section.end - section.start),
    energy, kickOn, kick: kickOn ? Math.exp(-beatPhase * 5) : 0.3 * Math.exp(-beatPhase * 5),
    isDrop: section.name === 'drop',
  };
}

function stepAt(serverMs) {
  const { T, pos, trackStart } = locate(serverMs);
  const idx = Math.floor(pos / T.stepMs);
  const bar = Math.floor(idx / 16);
  return { T, idx, bar, s16: idx % 16, start: trackStart + idx * T.stepMs, sec: sectionAt(bar) };
}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class DJEngine {
  constructor(clock) {
    this.clock = clock;
    this.ctx = null;
    this.muted = false;
    this.volume = 1;
    this.cursor = null;
    this.buffers = new Map();   // file -> Promise<AudioBuffer>
    this.decoded = new Map();   // file -> AudioBuffer
    this.sources = new Map();   // trackStart -> AudioBufferSourceNode
  }

  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  // Must be called from a user gesture (browser autoplay rules).
  start() {
    if (this.ctx) { this.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // Loud, punchy master: glue compressor -> makeup gain -> limiter.
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20; glue.knee.value = 6; glue.ratio.value = 5;
    glue.attack.value = 0.004; glue.release.value = 0.15;
    const makeup = ctx.createGain(); makeup.gain.value = 1.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -3; comp.knee.value = 0; comp.ratio.value = 20;
    comp.attack.value = 0.001; comp.release.value = 0.08;
    glue.connect(makeup); makeup.connect(comp);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    this.spec = new Uint8Array(this.analyser.frequencyBinCount);

    this.bus = ctx.createGain();
    this.bus.connect(glue); comp.connect(this.master);
    this.master.connect(this.analyser); this.analyser.connect(ctx.destination);

    // "Pump" bus: ducks on every kick (sidechain feel) for bass/pads/stabs.
    this.pump = ctx.createGain();
    this.pump.connect(this.bus);

    // Echo send for leads/stabs.
    this.delay = ctx.createDelay(2);
    const fb = ctx.createGain(); fb.gain.value = 0.33;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
    this.delaySend = ctx.createGain(); this.delaySend.gain.value = 0.26;
    this.delaySend.connect(this.delay); this.delay.connect(tone); tone.connect(fb); fb.connect(this.delay);
    tone.connect(this.bus);

    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    ctx.resume();
    this.anchor();
    this.timer = setInterval(() => this.tick(), 25);
    return true;
  }

  get latency() {
    const c = this.ctx;
    return (c.outputLatency || 0) + (c.baseLatency || 0);
  }

  anchor() {
    this.a0 = this.ctx.currentTime;
    this.s0 = this.clock.now();
    this.lastCheck = performance.now();
    this.cursor = null;
    // Restart file playback on the new timing.
    for (const src of this.sources.values()) { try { src.stop(); } catch { /* already stopped */ } }
    this.sources.clear();
  }

  loadBuffer(T) {
    if (!this.buffers.has(T.file)) {
      const p = fetch('music/' + T.file)
        .then((r) => r.arrayBuffer())
        .then((b) => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej)))
        .then((buf) => { this.decoded.set(T.file, buf); if (this.decoded.size > 3) this.decoded.delete(this.decoded.keys().next().value); return buf; })
        .catch((e) => { console.warn('track load failed', T.file, e); this.buffers.delete(T.file); });
      this.buffers.set(T.file, p);
    }
    return this.buffers.get(T.file);
  }

  ensureFile(T, start, now) {
    if (this.sources.has(start)) return;
    const buf = this.decoded.get(T.file);
    if (!buf) { this.loadBuffer(T); return; }
    const when = this.toAudio(start);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.bus);
    if (when >= now) src.start(when);
    else {
      const off = now - when;
      if (off >= buf.duration - 0.05) return;
      src.start(now, off);
    }
    this.sources.set(start, src);
    src.onended = () => { if (this.sources.get(start) === src) this.sources.delete(start); };
  }

  tickFiles(now) {
    const sNow = this.s0 + (now + this.latency - this.a0) * 1000;
    const cur = locate(sNow);
    if (cur.T.kind === 'file') this.ensureFile(cur.T, cur.trackStart, now);
    const soon = locate(sNow + 600);
    if (soon.T.kind === 'file' && soon.trackStart !== cur.trackStart) this.ensureFile(soon.T, soon.trackStart, now);
    const later = locate(sNow + 25000);
    if (later.T.kind === 'file' && !this.decoded.has(later.T.file)) this.loadBuffer(later.T);
  }

  // Schedule audio slightly early so the sound leaves the speaker on server time.
  toAudio(serverMs) { return this.a0 + (serverMs - this.s0) / 1000 - this.latency; }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    const g = this.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }

  resume() {
    if (!this.ctx) return;
    this.ctx.resume().then(() => this.anchor());
  }

  spectrum() {
    if (!this.running) return null;
    this.analyser.getByteFrequencyData(this.spec);
    return this.spec;
  }

  tick() {
    if (!this.running) return;
    const now = this.ctx.currentTime;

    // Re-anchor if the audio clock drifted from the server clock estimate.
    if (performance.now() - this.lastCheck > 2000) {
      this.lastCheck = performance.now();
      const expected = this.a0 + (this.clock.now() - this.s0) / 1000;
      if (Math.abs(expected - now) > 0.035) this.anchor();
    }

    if (this.cursor == null || this.toAudio(this.cursor) < now - 0.5) {
      const serverNow = this.s0 + (now + this.latency - this.a0) * 1000;
      const st = stepAt(serverNow + 40);
      this.cursor = st.start + st.T.stepMs;
    }

    this.tickFiles(now);

    const horizon = now + 0.14;
    for (let guard = 0; guard < 64; guard++) {
      const t = this.toAudio(this.cursor);
      if (t > horizon) break;
      const st = stepAt(this.cursor + 0.5);
      if (t >= now - 0.015 && st.T.kind !== 'file') this.playStep(st, Math.max(t, now));
      this.cursor = st.start + st.T.stepMs;
    }
  }

  playStep(st, t) {
    const { T, bar, s16, sec } = st;
    const S = STYLES[T.style];
    const name = sec.name;
    const barsLeft = sec.end - bar;
    const progress = (bar - sec.start + s16 / 16) / (sec.end - sec.start);
    const chordIdx = Math.floor((bar % 8) / 2);
    const chord = T.chords[chordIdx];
    const bassRoot = T.bassRoots[chordIdx];
    const barSec = T.barMs / 1000;
    const stepSec = T.stepMs / 1000;
    const drums = name !== 'break';
    const lastBarsOfBuild = name === 'build' && barsLeft <= 2;

    this.delay.delayTime.setValueAtTime((T.beatMs * 0.75) / 1000, t);

    // Kick: four on the floor, out for the break and the last bar of a build.
    if (drums && !(name === 'build' && barsLeft <= 1) && s16 % 4 === 0) this.kick(t);

    // Crash on the first beat of a drop, and every 8 bars inside it.
    if (name === 'drop' && (bar - sec.start) % 8 === 0 && s16 === 0) this.crash(t);
    if (name === 'groove' && bar === sec.start && s16 === 0) this.crash(t);

    // Snare fill at the end of every 4-bar phrase (keeps every few seconds interesting).
    if ((name === 'drop' || name === 'groove') && bar % 4 === 3 && s16 >= 12) {
      this.clap(t, 0.12 + 0.05 * (s16 - 12), true);
    }

    // Big off-beat supersaw chords in drops.
    if (name === 'drop' && s16 % 4 === 2) this.supersaw(t, chord, stepSec * 2.2);

    // Clap on 2 and 4.
    if ((name === 'groove' || name === 'drop' || name === 'outro' || (name === 'build' && !lastBarsOfBuild))
      && (s16 === 4 || s16 === 12)) this.clap(t, 0.32);

    // Build-up snare roll that speeds up into the drop.
    if (lastBarsOfBuild) {
      const every = barsLeft === 2 ? 2 : 1;
      if (s16 % every === 0) this.clap(t, 0.06 + 0.3 * ((16 * (2 - barsLeft) + s16) / 32), true);
    }

    // Risers across builds (one segment per bar so late joiners still hear it).
    if (name === 'build' && s16 === 0) {
      const p0 = (bar - sec.start) / (sec.end - sec.start);
      const p1 = (bar + 1 - sec.start) / (sec.end - sec.start);
      this.riser(t, barSec, 300 + 5000 * p0 * p0, 300 + 5000 * p1 * p1, 0.02 + 0.1 * p1);
    }

    // Hats.
    if (drums && name !== 'intro' || (name === 'intro' && bar >= 4)) {
      const hv = S.hat[s16];
      if (hv && drums) this.hat(t, 0.1 * hv, false);
      if (drums && name !== 'intro' && S.open.includes(s16)) this.hat(t, 0.07, true);
    } else if (name === 'break' && s16 % 4 === 2) {
      this.hat(t, 0.03, false);
    }

    // Bass.
    const bassOn = name === 'groove' || name === 'drop' || name === 'outro' || (name === 'build' && barsLeft > 2);
    const bv = S.bass[s16];
    if (bassOn && bv !== null) {
      this.bass(t, bassRoot + bv, stepSec * (T.style === 'disco' ? 1.6 : 0.9), name === 'drop' ? 1 : 0.75);
    }

    // Pads: sustained chords (breaks always get them; some styles also in the drop/build).
    if (s16 === 0 && bar % 2 === 0) {
      if (name === 'break' || (S.pad && (name === 'drop' || name === 'build'))) {
        const cutoff = name === 'build' ? 500 + 3000 * progress : name === 'break' ? 1400 : 2600;
        this.pad(t, chord, barSec * 2, cutoff, name === 'break' ? 1 : 0.7);
      }
    }

    // Stabs.
    if (S.stab.includes(s16) && (name === 'drop' || (name === 'groove' && T.style === 'disco'))) {
      this.stab(t, chord, T.style === 'techno' ? 0.6 : 1);
    }

    // Lead / arpeggio on drops, softer in grooves and the break.
    if (name === 'drop' || name === 'break' || name === 'groove') {
      const a = S.arp[(s16 + (T.seed % 4) * 2) % 16];
      if (a !== null) {
        const up = name === 'drop' && bar >= sec.start + 8 ? 12 : 0;
        const midi = chord[a % 3] + 12 * Math.floor(a / 3) + 12 + up;
        this.lead(t, midi, stepSec * (T.style === 'trance' ? 0.9 : 1.6), name === 'drop' ? 1 : 0.5);
      }
    }
  }

  // ---------- voices ----------
  env(gainNode, t, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  noiseSrc(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur);
    return src;
  }

  kick(t) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    this.env(g, t, 1, 0.002, 0.38);
    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + 0.45);
    const click = this.noiseSrc(t, 0.02);
    const cf = c.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 3000;
    const cg = c.createGain(); this.env(cg, t, 0.35, 0.0005, 0.012);
    click.connect(cf); cf.connect(cg); cg.connect(this.bus);
    // Duck the pump bus.
    const p = this.pump.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.3, t);
    p.linearRampToValueAtTime(1, t + 0.24);
  }

  clap(t, vel, snare = false) {
    const c = this.ctx;
    const src = this.noiseSrc(t, 0.3);
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = snare ? 1800 : 1250; f.Q.value = 0.9;
    const g = c.createGain();
    const gg = g.gain;
    gg.setValueAtTime(0.0001, t);
    if (!snare) {
      for (let k = 0; k < 3; k++) {
        gg.setValueAtTime(vel, t + k * 0.011);
        gg.linearRampToValueAtTime(vel * 0.25, t + k * 0.011 + 0.009);
      }
      gg.setValueAtTime(vel, t + 0.033);
      gg.exponentialRampToValueAtTime(0.0001, t + 0.25);
    } else {
      gg.linearRampToValueAtTime(vel, t + 0.002);
      gg.exponentialRampToValueAtTime(0.0001, t + 0.12);
    }
    src.connect(f); f.connect(g); g.connect(this.bus);
  }

  hat(t, vel, open) {
    const c = this.ctx;
    const src = this.noiseSrc(t, open ? 0.3 : 0.08);
    const f = c.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = open ? 7000 : 8200;
    const g = c.createGain();
    this.env(g, t, vel, 0.001, open ? 0.22 : 0.045);
    src.connect(f); f.connect(g); g.connect(this.bus);
  }

  crash(t) {
    const c = this.ctx;
    const src = this.noiseSrc(t, 2);
    const f = c.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 4500;
    const g = c.createGain();
    this.env(g, t, 0.16, 0.002, 1.8);
    src.connect(f); f.connect(g); g.connect(this.bus);
  }

  riser(t, dur, f0, f1, vel) {
    const c = this.ctx;
    const src = this.noiseSrc(t, dur + 0.02);
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vel * 0.7, t);
    g.gain.linearRampToValueAtTime(vel, t + dur);
    src.connect(f); f.connect(g); g.connect(this.bus);
  }

  bass(t, midi, dur, vel) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(1400 * vel, t);
    f.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.2 * vel, 0.004, dur);
    const o1 = c.createOscillator(); o1.type = 'square'; o1.frequency.value = mtof(midi);
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(midi - 12);
    const sub = c.createGain(); sub.gain.value = 1.1;
    o1.connect(f); f.connect(g); o2.connect(sub); sub.connect(g); g.connect(this.pump);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  pad(t, notes, dur, cutoff, vel) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 1;
    const g = c.createGain();
    const gg = g.gain;
    gg.setValueAtTime(0.0001, t);
    gg.linearRampToValueAtTime(0.045 * vel, t + Math.min(0.4, dur * 0.2));
    gg.setValueAtTime(0.045 * vel, t + dur * 0.8);
    gg.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.pump);
    for (const n of notes) {
      for (const det of [-9, 9]) {
        const o = c.createOscillator();
        o.type = det < 0 ? 'square' : 'triangle'; o.frequency.value = mtof(n + 12); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + dur + 0.05);
      }
    }
  }

  supersaw(t, notes, dur) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 1;
    f.frequency.setValueAtTime(5200, t);
    f.frequency.exponentialRampToValueAtTime(1400, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.05, 0.004, dur);
    f.connect(g); g.connect(this.pump); g.connect(this.delaySend);
    for (const n of notes) {
      for (const det of [-14, 0, 14]) {
        const o = c.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = mtof(n + 12); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + dur + 0.05);
      }
    }
  }

  stab(t, notes, vel) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(600, t + 0.2);
    const g = c.createGain();
    this.env(g, t, 0.06 * vel, 0.003, 0.2);
    f.connect(g); g.connect(this.pump); g.connect(this.delaySend);
    for (const n of notes) {
      const o = c.createOscillator();
      o.type = 'square'; o.frequency.value = mtof(n + 12);
      o.connect(f); o.start(t); o.stop(t + 0.3);
    }
  }

  lead(t, midi, dur, vel) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 3400 * vel + 600;
    const g = c.createGain();
    this.env(g, t, 0.055 * vel, 0.004, dur);
    const o1 = c.createOscillator(); o1.type = 'square'; o1.frequency.value = mtof(midi);
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = mtof(midi + 12); o2.detune.value = 4;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.bus); g.connect(this.delaySend);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
}
