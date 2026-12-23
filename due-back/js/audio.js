// DUE BACK audio: the walk is the band. No sequencer clock: each step plays the next note.
// Palm-wine guitar (two fingers: thumb = bass = left foot, finger = melody = right foot),
// body percussion from the borrowed objects, a held chord when the walking stops.
// Everything is synthesised here. createAudio(ctx) also accepts an OfflineAudioContext;
// set api.debugTime to schedule offline performances.

const PARTS = ['kettle', 'umbrella', 'concertina', 'broom', 'oar'];
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// ---- harmony ---------------------------------------------------------------
const CHORDS = {
  G: [7, 11, 2], C: [0, 4, 7], D: [2, 6, 9], D7: [2, 6, 9, 0], Em: [4, 7, 11],
  A7: [9, 1, 4, 7], F: [5, 9, 0], G7: [7, 11, 2, 5], Am: [9, 0, 4],
};
// Per region: four chords, four steps each. b = thumb notes, m = finger notes (MIDI).
// Each slot holds [first pass a, a, second pass b, b]: call, then answer.
const slot = (c, b, m) => ({ c, b, m });
const REGIONS = [
  { // 0 rain: G C D7 G, unhurried, falling phrases
    wet: .30, long: .35, tone: 4200, off: .55, key: 'G',
    bars: [
      slot('G',  [43, 50, 47, 50], [74, 71, 71, 67]),
      slot('C',  [48, 43, 52, 43], [76, 72, 72, 67]),
      slot('D7', [50, 45, 54, 45], [74, 72, 69, 66]),
      slot('G',  [43, 50, 47, 50], [71, 67, 71, 74]),
    ] },
  { // 1 tea hillside: G C G D7, lilting sixths
    wet: .20, long: .15, tone: 6500, off: .8, key: 'G',
    bars: [
      slot('G',  [43, 50, 47, 50], [71, 74, 79, 74]),
      slot('C',  [48, 43, 52, 43], [76, 79, 72, 76]),
      slot('G',  [43, 50, 47, 45], [74, 71, 74, 71]),
      slot('D7', [50, 45, 42, 45], [72, 69, 78, 74]),
    ] },
  { // 2 dry straw field: D G A7 D, clipped and open
    wet: .12, long: 0, tone: 7500, off: .65, key: 'D',
    bars: [
      slot('D',  [50, 45, 42, 45], [74, 69, 78, 74]),
      slot('G',  [43, 50, 47, 50], [74, 71, 79, 74]),
      slot('A7', [45, 52, 49, 52], [73, 76, 69, 73]),
      slot('D',  [50, 45, 54, 45], [74, 78, 74, 69]),
    ] },
  { // 3 water: C F G7 C, round
    wet: .32, long: .55, tone: 5200, off: .65, key: 'C',
    bars: [
      slot('C',  [48, 43, 52, 43], [72, 76, 79, 76]),
      slot('F',  [41, 48, 45, 48], [77, 72, 69, 72]),
      slot('G7', [43, 50, 47, 50], [74, 77, 74, 71]),
      slot('C',  [48, 43, 40, 43], [76, 72, 67, 72]),
    ] },
  { // 4 night dance: G C D7 C, busier
    wet: .18, long: .2, tone: 7000, off: 1, key: 'G',
    bars: [
      slot('G',  [43, 50, 55, 50], [79, 74, 71, 74]),
      slot('C',  [48, 55, 52, 55], [76, 79, 81, 79]),
      slot('D7', [50, 57, 54, 57], [78, 74, 72, 74]),
      slot('C',  [48, 55, 52, 55], [76, 72, 79, 76]),
    ] },
  { // 5 open ground: G Em C D, hardly anything
    wet: .26, long: .7, tone: 4500, off: 0, key: 'G',
    bars: [
      slot('G',  [43, 50, 47, 50], [71, 74, 71, 67]),
      slot('Em', [40, 47, 43, 47], [71, 67, 71, 76]),
      slot('C',  [48, 43, 52, 43], [72, 76, 72, 67]),
      slot('D',  [50, 45, 54, 45], [74, 69, 74, 66]),
    ] },
];

// next chord tone above (dir 1) or below (dir -1) midi, at least `gap` semitones away
function chordStep(midi, chord, dir, gap = 3) {
  const t = CHORDS[chord];
  for (let d = gap; d < gap + 12; d++) {
    const n = midi + d * dir;
    if (t.includes(((n % 12) + 12) % 12)) return n;
  }
  return midi + 12 * dir;
}

// ---- offline rendering of the raw sounds ----------------------------------
function makeRng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

// biquad applied to a Float32Array in place (RBJ cookbook)
function biquad(x, sr, type, f, q = .707, db = 0) {
  const w = 2 * Math.PI * Math.min(f, sr * .45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
  const A = Math.pow(10, db / 40);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; }
  else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}

// scale so the loudest 30 ms window has the given RMS; fade the tail
function level(x, sr, rms, peakMax = .9) {
  const w = Math.max(32, (sr * .03) | 0);
  let best = 0, peak = 0;
  for (let i = 0; i < x.length; i += w >> 1) {
    let s = 0; const e = Math.min(x.length, i + w);
    for (let j = i; j < e; j++) s += x[j] * x[j];
    best = Math.max(best, s / w);
  }
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const g = Math.min(rms / (Math.sqrt(best) || 1), peakMax / (peak || 1));
  const fade = Math.min(x.length >> 2, (sr * .04) | 0);
  for (let i = 0; i < x.length; i++) x[i] *= g * (i > x.length - fade ? (x.length - i) / fade : 1);
  return x;
}

const TIMBRE = {
  thumb:  { dur: 1.7, t60: 2.0, pick: .21, soft: .50, s: .40, seed: 11 },
  finger: { dur: 1.3, t60: 1.5, pick: .14, soft: .72, s: .22, seed: 23 },
  second: { dur: 0.9, t60: 0.9, pick: .33, soft: .38, s: .45, seed: 37 }, // the other guitar
};

// extended Karplus-Strong: shaped pick, pick-position comb, tuned loop, wooden body
function renderString(sr, midi, kind) {
  const o = TIMBRE[kind], f = hz(midi), rng = makeRng(o.seed + midi * 101);
  const period = sr / f, L = Math.floor(period - o.s - .1), d = period - o.s - L;
  const ap = (1 - d) / (1 + d), g = Math.pow(10, -3 / (o.t60 * f));
  const n = (sr * o.dur) | 0, out = new Float32Array(n), line = new Float32Array(L);
  const exc = new Float32Array(L);
  let lp = 0, mean = 0;
  for (let i = 0; i < L; i++) { lp += o.soft * (rng() * 2 - 1 - lp); exc[i] = lp; }
  for (let i = 0; i < L; i++) mean += exc[i] / L;
  const P = Math.max(1, Math.round(o.pick * L));
  for (let i = 0; i < L; i++) line[i] = exc[i] - exc[(i - P + L) % L] - mean * .5;
  let idx = 0, prev = 0, apx = 0, apy = 0;
  for (let i = 0; i < n; i++) {
    const v = line[idx];
    out[i] = v;
    const lf = g * ((1 - o.s) * v + o.s * prev); prev = v;
    const y = ap * lf + apx - ap * apy; apx = lf; apy = y;
    line[idx] = y; if (++idx === L) idx = 0;
  }
  biquad(out, sr, 'peak', 108, 2.5, 5);
  biquad(out, sr, 'peak', 215, 2.0, 3);
  biquad(out, sr, 'peak', 2600, 1.0, kind === 'finger' ? 3 : 0);
  biquad(out, sr, 'lp', kind === 'second' ? 2600 : 6000);
  biquad(out, sr, 'hp', 70);
  const att = (sr * .0012) | 0;
  for (let i = 0; i < att; i++) out[i] *= i / att;
  return level(out, sr, kind === 'second' ? .17 : .2);
}

// free-reed chord: two detuned reeds per note, harmonics shaped by the box's formants
function renderReed(sr, midis, dur) {
  const n = (sr * dur) | 0, out = new Float32Array(n);
  const form = f => .25 + Math.exp(-(((f - 950) / 350) ** 2)) + .7 * Math.exp(-(((f - 2200) / 500) ** 2));
  for (const m of midis) {
    for (const cents of [-7, 8]) {
      const f = hz(m + cents / 100);
      for (let h = 1; h * f < 4800; h++) {
        const a = form(h * f) / h * (h % 2 ? 1 : .7), w = 2 * Math.PI * h * f / sr, k = 2 * Math.cos(w);
        let s1 = Math.sin(h * 2.3 + cents), s0 = Math.sin(h * 2.3 + cents - w);
        for (let i = 0; i < n; i++) { out[i] += a * s1; const s = k * s1 - s0; s0 = s1; s1 = s; }
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / sr, att = Math.min(1, t / .02) * (.55 + .45 * Math.min(1, t / (dur * .45)));
    const rel = Math.min(1, (dur - t) / (dur * .35));
    out[i] *= att * rel * (1 + .06 * Math.sin(2 * Math.PI * 5.5 * t));
  }
  return level(out, sr, .16);
}

// small percussive and textural sounds
function renderFx(sr, name, v = 0) {
  const rng = makeRng(1009 + v * 7919 + name.length * 31 + name.charCodeAt(0));
  const mk = dur => new Float32Array((sr * dur) | 0);
  const noise = (x, env) => { for (let i = 0; i < x.length; i++) x[i] = (rng() * 2 - 1) * env(i / sr); return x; };
  const addSine = (x, f0, f1, amp, tau, at = 0) => {
    let ph = 0;
    for (let i = (at * sr) | 0, j = 0; i < x.length; i++, j++) {
      const t = j / sr;
      ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / .02)) / sr;
      x[i] += Math.sin(ph) * amp * Math.exp(-t / tau) * Math.min(1, t / .001);
    }
    return x;
  };
  const add = (x, y, g = 1) => { for (let i = 0; i < x.length && i < y.length; i++) x[i] += y[i] * g; return x; };
  // sparse grains make straw
  const grains = (x, count, env, len = .004) => {
    const dur = x.length / sr;
    for (let k = 0; k < count; k++) {
      const t0 = rng() * (dur - len), a = env(t0 / dur) * (.3 + rng() * .7), n = (len * (.3 + rng()) * sr) | 0;
      for (let i = 0, j = (t0 * sr) | 0; i < n && j < x.length; i++, j++) x[j] += (rng() * 2 - 1) * a * (1 - i / n);
    }
    return x;
  };
  let x;
  switch (name) {
    case 'lid': // enamel lid: a few inharmonic metal partials, very short
      x = mk(.11);
      for (const [f, a] of [[2630, 1], [3950, .7], [5470, .55], [7120, .3]]) addSine(x, f * (1 + v * .045), f * (1 + v * .045), a, .014);
      add(x, biquad(noise(mk(.11), t => Math.exp(-t / .003)), sr, 'hp', 4000), .8);
      return level(x, sr, .12);
    case 'brush':
      x = noise(mk(.24), t => Math.min(1, t / .022) * Math.exp(-Math.max(0, t - .022) / .055) * (1 + .5 * Math.sin(t * 520)));
      biquad(x, sr, 'bp', 2600 + v * 400, .8); biquad(x, sr, 'hp', 900);
      return level(x, sr, .12);
    case 'tok': // hollow wood
      x = mk(.2);
      addSine(x, 470 + v * 30, 390 + v * 30, 1, .035); addSine(x, 830, 790, .45, .018); addSine(x, 215, 200, .5, .045);
      add(x, biquad(noise(mk(.2), t => Math.exp(-t / .006)), sr, 'bp', 1500, 2), 1.2);
      return level(x, sr, .16);
    case 'flap': // soft canvas
      x = noise(mk(.18), t => Math.exp(-t / .018) + .6 * Math.exp(-(((t - .06) / .016) ** 2)));
      biquad(x, sr, 'lp', 1500); biquad(x, sr, 'hp', 180);
      return level(x, sr, .11);
    case 'whump':
      x = biquad(noise(mk(.5), t => Math.min(1, t / .008) * Math.exp(-t / .09)), sr, 'lp', 900);
      biquad(x, sr, 'hp', 120);
      level(x, sr, .2);
      addSine(x, 230, 105, .22, .08);
      add(x, biquad(noise(mk(.5), t => Math.exp(-t / .012)), sr, 'bp', 2200, .8), .35);
      return level(x, sr, .22);
    case 'rustle': // soft straw, the stand-in for a part that has gone home
      x = grains(mk(.2), 70, p => Math.sin(Math.PI * Math.min(1, p * 1.6 + .12)) * (1 - p));
      biquad(x, sr, 'hp', 1400); biquad(x, sr, 'lp', 7000);
      return level(x, sr, .1);
    case 'foot': // one foot into loose straw
      x = grains(mk(.22), 110, p => Math.exp(-p * 5), .005);
      biquad(x, sr, 'hp', 700); biquad(x, sr, 'lp', 5200);
      level(x, sr, .11);
      addSine(x, 170 + v * 10, 92, .24, .028);
      return level(x, sr, .15);
    case 'plip':
      x = mk(.14);
      addSine(x, 800 + v * 140, 1650 + v * 190, 1, .028);
      return level(x, sr, .12);
    case 'gather': // straw rushing together
      x = grains(mk(.82), 900, p => Math.pow(p, 1.6) * (p < .93 ? 1 : (1 - p) / .07), .006);
      biquad(x, sr, 'hp', 900);
      add(x, biquad(noise(mk(.82), t => Math.pow(t / .82, 2) * Math.min(1, (.82 - t) / .06)), sr, 'bp', 1800, .7), .25);
      return level(x, sr, .16);
    case 'tick':
      x = mk(.08);
      addSine(x, 2350, 2350, 1, .012); addSine(x, 3800, 3800, .5, .008);
      return level(x, sr, .11);
  }
  return mk(.01);
}

// outdoor, woody impulse response: a few early slaps, then a short darkening tail
function renderIR(ctx, dur, decay, dark) {
  const sr = ctx.sampleRate, n = (sr * dur) | 0, b = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch), rng = makeRng(77 + ch * 13 + ((dur * 100) | 0));
    let lp = 0;
    for (let i = (sr * .006) | 0; i < n; i++) {
      const t = i / sr, k = 1 - (1 - dark) * (t / dur);
      lp += k * .6 * (rng() * 2 - 1 - lp);
      d[i] = lp * Math.exp(-t / decay) * Math.min(1, t / .02) * (1 - t / dur);
    }
    for (let e = 0; e < 7; e++) d[((.011 + rng() * .06) * sr) | 0] += (rng() - .5) * (1.4 - e * .15);
    let en = 0;
    for (let i = 0; i < n; i++) en += d[i] * d[i];
    const g = 1 / Math.sqrt(en);
    for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}

// looping beds, crossfaded so the seam is silent
function renderBed(sr, kind) {
  const dur = kind === 'crickets' ? 4 : 3, xf = .25, n = (sr * (dur + xf)) | 0, x = new Float32Array(n);
  const rng = makeRng(kind.length * 4099 + 5);
  if (kind === 'hiss') {
    for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
    biquad(x, sr, 'hp', 700); biquad(x, sr, 'lp', 4500);
  } else if (kind === 'drops') {
    for (let k = 0; k < 130; k++) {
      let i = (rng() * (n - sr * .03)) | 0, ph = 0;
      const f = 1200 + rng() * 3200, a = Math.pow(rng(), 3), len = (sr * .012) | 0;
      for (let j = 0; j < len; j++, i++) { ph += 2 * Math.PI * f * (1 + j / len * .4) / sr; x[i] += Math.sin(ph) * a * Math.exp(-j / (len * .25)); }
    }
  } else { // two crickets with their own pulse trains
    for (const [f, every, amp, off] of [[4300, .5, 1, 0], [4850, .8, .55, .23]]) {
      for (let t0 = off; t0 < dur; t0 += every) for (let p = 0; p < 3; p++) {
        const s = ((t0 + p * .034) * sr) | 0, len = (sr * .022) | 0;
        for (let j = 0; j < len && s + j < n; j++) x[s + j] += Math.sin(2 * Math.PI * f * j / sr) * Math.sin(Math.PI * j / len) * amp;
      }
    }
  }
  const m = (sr * dur) | 0, f = (sr * xf) | 0, out = x.slice(0, m);
  for (let i = 0; i < f; i++) { const a = i / f; out[i] = x[i] * Math.sqrt(a) + x[m + i] * Math.sqrt(1 - a); }
  let s = 0;
  for (let i = 0; i < m; i++) s += out[i] * out[i];
  const g = .1 / Math.sqrt(s / m || 1);
  for (let i = 0; i < m; i++) out[i] *= g;
  return out;
}

// ---- the instrument --------------------------------------------------------
export function createAudio(externalCtx) {
  let ctx = externalCtx || null, ready = false, starting = null;
  const offline = !!externalCtx && typeof externalCtx.startRendering === 'function';
  const cache = new Map();
  const N = {};           // fixed nodes
  const live = [];        // playing voices, oldest first
  const MAXV = 40;

  // musical state
  let region = 0, stepN = 0, slotKey = -1, bassI = 0, melI = 0, fxN = 0;
  let lastT = -10, period = .45, lastNote = { L: null, R: null };
  let lastBass = 43, lastMel = 71, lastChord = 'G', everStepped = false;
  let pending = [];       // off-beat notes that a quicker step cancels
  const parts = { kettle: true, umbrella: true, concertina: true, broom: true, oar: true };
  const owners = {};      // part -> { level, pan }
  let finaleK = 0, activity = 1, heldLevel = 1, rainLevel = 1, muted = false;
  const tg = new Map();   // last target sent to each automated param

  const api = { debugTime: null, debugMix: { notes: 1, perc: 1, bed: 1, held: 1 } };
  const now = () => api.debugTime ?? ctx.currentTime;

  // ---- buffers ----
  function buf(key, make) {
    let b = cache.get(key);
    if (!b) {
      const d = make();
      b = ctx.createBuffer(1, d.length, ctx.sampleRate);
      b.getChannelData(0).set(d);
      cache.set(key, b);
    }
    return b;
  }
  // strings are rendered every other semitone and repitched by at most one
  const str = (kind, midi) => {
    const base = Math.round(midi / 2) * 2;
    return { b: buf(kind + base, () => renderString(ctx.sampleRate, base, kind)), rate: Math.pow(2, (midi - base) / 12) };
  };
  const fx = (name, v = 0) => buf(name + ':' + v, () => renderFx(ctx.sampleRate, name, v));
  const chordNotes = c => CHORDS[c].slice(0, 3).map(pc => 60 + pc + (pc < 2 ? 12 : 0));
  const reedChord = (c, long) => buf('rc' + c + (long ? 'L' : ''), () => renderReed(ctx.sampleRate, chordNotes(c), long ? 1.0 : .36));
  const reedNote = m => buf('rn' + m, () => renderReed(ctx.sampleRate, [m], .3));

  // ---- graph ----
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, to, q = .707) => {
    const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n;
  };
  function panBank(to) {
    const out = [];
    for (let i = 0; i < 9; i++) {
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(); p.pan.value = (i - 4) / 4; p.connect(to); out.push(p);
      } else out.push(to);
    }
    return out;
  }

  function build() {
    N.mute = gain(muted ? 0 : 1, ctx.destination);
    // zero-latency soft-knee limiter: straight up to 0.7, never past 0.95
    const shaper = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const x = i / 1024 - 1, a = Math.abs(x), k = .7, c = .25;
      curve[i] = Math.sign(x) * (a < k ? a : k + c * Math.tanh((a - k) / c));
    }
    shaper.curve = curve; shaper.connect(N.mute);
    N.mix = filt('highpass', 55, gain(1.35, shaper));
    // glue compressor for everything except the foreground notes (it has a few ms of lookahead)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3;
    comp.attack.value = .006; comp.release.value = .22;
    comp.connect(N.mix);
    N.comp = gain(.8, comp);

    N.tone = filt('lowpass', 6500, N.mix, .5);
    N.noteGate = gain(1, N.tone);
    N.noteBus = gain(1, N.noteGate);
    N.percBus = gain(.62 * api.debugMix.perc, N.comp);
    N.fxBus = gain(1, N.comp);
    N.bedBus = gain(1, N.comp);

    N.revIn = gain(1);
    N.revTone = filt('lowpass', 4000, N.comp);
    N.retS = gain(.8, N.revTone); N.retL = gain(.2, N.revTone);
    verb(.7, .14, .35, N.retS); // the longer space is added in idle time
    N.notePan = panBank(N.noteBus);
    N.percPan = panBank(N.percBus);
    N.fxPan = panBank(N.fxBus);

    // held chord: soft reeds that only speak when the walking stops
    N.held = gain(0, N.mix);
    N.heldMix = gain(1, N.held);
    const lp = filt('lowpass', 1800, N.heldMix);
    const wave = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, .45, .3, .12, .12, .05, .05]));
    N.heldOsc = [];
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(); o.setPeriodicWave(wave);
      o.frequency.value = hz([55, 59, 62][i >> 1]);
      o.detune.value = (i & 1 ? 1 : -1) * (2.5 + (i >> 1));
      o.connect(gain([.5, .32, .26][i >> 1] * (i & 1 ? .45 : 1), lp)); // unequal pair: shimmer, no nulls
      o.start(0); N.heldOsc.push(o);
    }

    // beds: rain (hiss + drops) and crickets, silent until asked for
    N.rainG = gain(0, N.bedBus); N.dropG = gain(0, N.bedBus); N.cricketG = gain(0, N.bedBus);
  }
  function verb(dur, dec, dark, ret) {
    const c = ctx.createConvolver(); c.normalize = false; c.buffer = renderIR(ctx, dur, dec, dark);
    N.revIn.connect(c); c.connect(ret);
  }
  function bed(kind) {
    const [to, g] = { hiss: [N.rainG, .065], drops: [N.dropG, .15], crickets: [N.cricketG, .11] }[kind];
    const s = ctx.createBufferSource();
    s.buffer = buf('bed' + kind, () => renderBed(ctx.sampleRate, kind));
    s.loop = true; s.connect(gain(g, to)); s.start(0);
  }

  // ---- voices ----
  // o: { g, pan, wet, rate, bus, lp, glide, group, dur }
  function play(buffer, when, o = {}) {
    const t = Math.max(when, 0);
    if (live.length >= MAXV - 8) { // drop finished voices; if still crowded, steal the oldest
      const nw = now();
      for (let i = live.length - 1; i >= 0; i--) if (live[i].end < nw) live.splice(i, 1);
      if (live.length >= MAXV) stopVoice(live.shift(), nw);
    }
    const src = ctx.createBufferSource(), g = gain(o.g ?? 1);
    const rate = o.rate || 1;
    src.buffer = buffer;
    if (o.glide) { // hammer-on (negative) or the string settling after a hard pluck
      src.playbackRate.setValueAtTime(rate * (1 + o.glide), t);
      src.playbackRate.setTargetAtTime(rate, t + (o.glide < 0 ? .028 : .002), o.glide < 0 ? .009 : .035);
    } else src.playbackRate.value = rate;
    let head = src;
    if (o.lp) { const f = filt('lowpass', o.lp, null, .5); src.connect(f); head = f; }
    head.connect(g);
    const bank = o.bus || N.notePan;
    g.connect(bank[Math.round(clamp(o.pan || 0, -1, 1) * 4) + 4]);
    let send = null;
    if (o.wet > 0.005) { send = gain(o.wet, N.revIn); g.connect(send); }
    src.start(t);
    const v = { src, g, start: t, end: t + buffer.duration / rate, group: o.group, level: o.g ?? 1 };
    src.onended = () => { g.disconnect(); if (send) send.disconnect(); };
    live.push(v);
    return v;
  }
  function stopVoice(v, t, fade = .03) {
    if (!v || v.dead) return;
    v.dead = true;
    if (v.start > t) { v.src.stop(t); v.end = t; return; }
    v.g.gain.setTargetAtTime(0, t, fade / 3);
    v.src.stop(t + fade * 2); v.end = Math.min(v.end, t + fade * 2);
  }
  // keep at most `keep` ringing voices per string, so 6 steps a second stays clear
  function choke(group, t, keep) {
    let n = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      const v = live[i];
      if (v.group !== group || v.dead || v.start > t) continue;
      if (++n > keep) stopVoice(v, t, .07);
    }
  }

  function note(kind, midi, when, o) {
    const s = str(kind, midi);
    return play(s.b, when, { ...o, rate: s.rate });
  }
  function strum(chord, when, g, pan, wet, spread = .016, bank) {
    const t = CHORDS[chord], root = 43 + ((t[0] - 7 + 12) % 12);
    const notes = [root];
    let m = root;
    for (let i = 0; i < 4; i++) { m = chordStep(m, chord, 1, 3); notes.push(m); }
    notes.forEach((n, i) => note(i < 2 ? 'thumb' : 'finger', n, when + i * spread,
      { g: g * (i ? .7 : 1), pan, wet, bus: bank }));
  }

  // smooth param change, only when the target really moves
  function aim(param, v, tc) {
    const prev = tg.get(param);
    if (prev !== undefined && Math.abs(prev - v) < .004 && !(v === 0 && prev !== 0)) return;
    tg.set(param, v);
    param.setTargetAtTime(v, now(), tc);
  }
  function refresh() {
    if (!ready) return;
    const t = now(), moving = t - lastT < .7;
    const a = activity, gate = moving ? 1 : clamp(a * 2.5);
    aim(N.noteGate.gain, gate * api.debugMix.notes, gate > .5 ? .008 : .16);
    const h = everStepped ? Math.pow(1 - a, 1.5) * heldLevel : 0;
    aim(N.held.gain, h * .012 * api.debugMix.held, h > (tg.get(N.held.gain) || 0) ? .25 : .09);
    const rain = rainLevel * a;
    aim(N.rainG.gain, rain * api.debugMix.bed, .12);
    aim(N.dropG.gain, rain * a * api.debugMix.bed, .08);
    aim(N.cricketG.gain, (region === 4 ? a * (1 - finaleK * .4) : 0) * api.debugMix.bed, .2);
    if (a < .2 && !moving && pending.length) { pending.forEach(v => stopVoice(v, t)); pending = []; }
  }
  function tuneHeld(t) {
    const c = CHORDS[lastChord];
    const near = (pc, around) => around + ((pc - around % 12 + 18) % 12) - 6;
    [near(c[0], 52), near(c[1], 60), near(c[2], 64)].forEach((m, i) => {
      for (let k = 0; k < 2; k++) N.heldOsc[i * 2 + k].frequency.setTargetAtTime(hz(m), t, .03);
    });
  }

  // where the pattern is for the next step
  function cursor() {
    const R = REGIONS[region], k = Math.floor(stepN / 4), bar = R.bars[k % 4];
    const fresh = k !== slotKey, pass = Math.floor(stepN / 16) % 2;
    const bi = (pass * 2 + (fresh ? 0 : bassI)) % 4, mi = (pass * 2 + (fresh ? 0 : melI)) % 4;
    return { R, k, bar, fresh, bass: bar.b[bi], mel: bar.m[mi] };
  }

  // ---- percussion carried on the body ----
  function body(side, t, pan, accent, leap, dry, unison) {
    const wet = .05 + .1 * unison, P = N.percPan;
    const hit = (b, when, g, p, extra) => play(b, when, { g, pan: p, wet, bus: P, ...extra });
    const gone = (when, g, p) => hit(fx('rustle', fxN % 3), when, g * .26, p);
    const L = side !== 'R', R = side !== 'L', i = fxN++;
    // the footfall itself is always straw
    hit(fx('foot', i % 3), t, dry ? (region === 5 ? 1.3 : .75) : .3, pan, { rate: side === 'R' ? 1.08 : .96 });
    if (dry) return;

    const lidAt = t + .062 + Math.random() * .028;
    if (i % 2 === 0 || accent) {
      if (parts.kettle) {
        hit(fx('lid', i % 3), lidAt, .3, .15);
        if (i % 8 === 4 || accent) hit(fx('lid', (i + 1) % 3), lidAt + .055, .18, .22);
      } else if (i % 4 === 0) gone(lidAt, .5, .15);
    }
    if (L) {
      if (parts.broom) hit(fx('brush', i % 2), t, .42, -.35);
      else gone(t, .7, -.35);
    }
    if (R) {
      if (parts.oar) hit(fx('tok', i % 5 === 3 ? 1 : 0), t, .34, .35);
      else gone(t, .7, .35);
    }
    const every = region === 4 ? 2 : region === 0 ? 4 : 3;
    if (i % every === every - 1) {
      if (parts.concertina) hit(reedChord(lastChord), t + (region === 4 ? 0 : period * .5), (i % 8 > 4 ? .3 : .22), -.1);
      else gone(t + period * .5, .45, -.1);
    }
    if (leap) {
      if (parts.umbrella) { hit(fx('whump'), t, .75, 0); hit(fx('flap', 1), t + .13, .3, .2); }
      else { gone(t, 1.2, 0); gone(t + .1, .8, .2); }
    } else if (i % 7 === 5) {
      if (parts.umbrella) hit(fx('flap', 0), t + period * .25, .3, .1);
      else gone(t + period * .25, .4, .1);
    }
    if (region === 3) hit(fx('plip', i % 4), t + .03 + Math.random() * .04, .2, pan * 2);
  }

  // ---- owners: each uses their own tool, on your clock ----
  function ownerTick(part, lvl, pan, i, t) {
    if (lvl < .01) return;
    const hit = (b, when, g, extra) => play(b, when, { g: g * lvl * .58, pan, wet: .3 * lvl + .12, bus: N.percPan, lp: 1800 + 3500 * lvl, ...extra });
    const h = period * .5, s = i % 8;
    switch (part) {
      case 'kettle':
        if (s % 2 === 1) hit(fx('lid', i % 3), t + h, .5);
        if (s === 6) { hit(fx('lid', 0), t + h * .5, .4); hit(fx('lid', 1), t + h * 1.5, .35); }
        break;
      case 'umbrella':
        if (s === 2 || s === 6) hit(fx('flap', 0), t, .8);
        if (s === 7) hit(fx('flap', 1), t + h, .55);
        break;
      case 'concertina':
        if (s % 4 === 1) hit(reedChord(lastChord), t, .55);
        if (s % 4 === 3) { hit(reedChord(lastChord), t, .4); hit(reedChord(lastChord), t + h * 1.34, .3); }
        break;
      case 'broom':
        hit(fx('brush', i % 2), t + (s % 2 ? h * .12 : 0), s % 2 ? .75 : .45);
        break;
      case 'oar':
        if (s === 0 || s === 3 || s === 6) hit(fx('tok', s ? 0 : 1), t, .8, { rate: .8 });
        if (s === 5) hit(fx('tok', 0), t + h, .45, { rate: 1 });
        break;
    }
  }

  // ---- public ----
  // Call from a touch: lets the sound out. Everything slow has already happened in prepare().
  let unlocked = false;
  api.start = function () {
    api.prepare(); if (!ready || offline) return Promise.resolve();
    if (ctx.state !== 'running') ctx.resume?.();
    if (!unlocked) { unlocked = true; const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); }   // older iOS
    return Promise.resolve();
  };
  // Builds the instruments. Safe before any touch: the context simply stays suspended.
  api.prepare = function () {
    if (ready) return Promise.resolve();
    if (starting) return starting;
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return Promise.resolve();
      ctx = new AC({ latencyHint: 'interactive' });
    }
    build();
    // only what the very first steps need, now; the rest in idle slices (or on demand)
    const first = [], later = [];
    for (const n of ['foot', 'lid', 'brush', 'tok', 'rustle']) first.push(() => fx(n, 0));
    for (const bar of REGIONS[0].bars.slice(0, 1)) {
      for (const m of bar.b) first.push(() => str('thumb', m));
      for (const m of bar.m.slice(0, 2)) first.push(() => str('finger', m));
    }
    later.push(() => verb(1.6, .38, .2, N.retL));
    for (const kind of ['hiss', 'drops', 'crickets']) later.push(() => bed(kind));
    for (const n of ['foot', 'lid', 'brush', 'tok', 'rustle']) for (let v = 1; v < 3; v++) later.push(() => fx(n, v));
    for (const n of ['flap', 'whump', 'plip', 'gather', 'tick']) later.push(() => fx(n, 0));
    for (const R of REGIONS) for (const bar of R.bars) {
      later.push(() => reedChord(bar.c));
      for (const m of bar.b) later.push(() => str('thumb', m));
      for (const m of bar.m) later.push(() => str('finger', m), () => str('finger', chordStep(m, bar.c, -1)),
        () => str('second', chordStep(m, bar.c, 1)));
    }
    for (const job of first) job();
    ready = true;
    applyRegion(); // setRegion() may have been called before start()
    if (offline) later.forEach(j => j());
    else {
      let i = 0;
      const idle = globalThis.requestIdleCallback || (f => setTimeout(() => f(null), 40));
      const work = d => {
        const t0 = performance.now();
        do { if (i < later.length) later[i++](); } while (i < later.length && performance.now() - t0 < 6);
        if (i < later.length) idle(work);
      };
      idle(work);
    }
    refresh();
    starting = Promise.resolve();
    return starting;
  };

  api.step = function ({ side = 'L', unison = .5, accent = false, pan, leap = false, chord = false, straw = false } = {}) {
    if (!ready) return;
    const t = now(), u = clamp(+unison || 0);
    pan = pan ?? (side === 'L' ? -.25 : side === 'R' ? .25 : 0);
    // the gait is the tempo
    const dt = t - lastT;
    if (dt > .12 && dt < 1.2) period = period * .5 + dt * .5;
    lastT = t; everStepped = true;
    if ((tg.get(N.noteGate.gain) ?? 1) !== api.debugMix.notes) { // open the gate now, not eventually
      tg.set(N.noteGate.gain, api.debugMix.notes);
      N.noteGate.gain.cancelScheduledValues(t);
      N.noteGate.gain.setValueAtTime(api.debugMix.notes, t);
    }
    pending.forEach(v => { if (v.start > t + .004) stopVoice(v, t); });
    pending = [];

    const c = cursor(), R = c.R;
    if (c.fresh) { slotKey = c.k; bassI = 0; melI = 0; }
    lastChord = c.bar.c;
    const n = stepN++;
    const L = side !== 'R', Rt = side !== 'L';
    const dry = straw && finaleK <= 0;
    const open = region === 5;
    const far = finaleK; // in the finale the band moves out into the field
    const g = (.8 + .2 * u) * (accent || leap ? 1.2 : 1) * (1 - .12 * far);
    const lp = u > .85 ? 0 : 1500 + 6000 * u * u;
    const wet = R.wet * (.3 + .9 * u) + .2 * far;
    N.tone.frequency.setTargetAtTime(R.tone, t, .05);

    if (L) { bassI++; lastBass = c.bass; }
    if (Rt) { melI++; lastMel = c.mel; }
    lastNote = { L: L ? c.bass : lastNote.L, R: Rt ? c.mel : lastNote.R, t, side };

    // open ground: only the straw, and the low string once in a while
    const speak = !dry && (!open || n % 4 === 0 || far > 0);
    if (speak) {
      if (chord) strum(c.bar.c, t, .36 * g, pan, wet);
      if (L || open) {
        choke('bass', t, 1);
        note('thumb', c.bass, t, { g: (chord ? .25 : .62) * g, pan: pan * .6, wet: wet * .6, lp: lp && lp * .7, glide: .006, group: 'bass' });
      }
      if (Rt && !open) {
        choke('mel', t, 2);
        const hammer = n % 16 === 5 || n % 16 === 11; // a wry little slide up
        note('finger', c.mel, t, { g: (chord ? .25 : .46) * g, pan, wet, lp, glide: hammer ? -.11 : .004, group: 'mel' });
        if (n % 4 === 3 || accent || u > .9 && n % 4 === 1)
          note('finger', chordStep(c.mel, c.bar.c, -1), t + .008, { g: .25 * g, pan: pan * .5, wet, lp, group: 'harm' });
      }
      // locked in: the low octave opens under you
      if (u > .6 && !open) {
        const root = 43 + ((CHORDS[c.bar.c][0] - 7 + 12) % 12);
        const low = L ? (c.bass >= 52 ? c.bass - 12 : c.bass) : root;
        choke('low', t, 0);
        note('thumb', low, t, { g: .34 * (u - .6) / .4 * g, pan: 0, wet: .03, lp: 330, group: 'low' });
      }
      // off the beat: the other finger fills the gap, unless your next foot gets there first
      const T = clamp(period, .24, .8);
      if (R.off > 0 && !open && !chord && side !== 'B') {
        const want = L ? (n % 8 !== 6 || R.off === 1) : (n % 4 === 1 && R.off >= .8);
        if (want) {
          const up = chordStep(L ? c.mel - 7 : c.mel, c.bar.c, L ? 1 : -1, 2);
          const when = t + T * (L ? .5 : (region === 4 ? .5 : .66));
          pending.push(note('finger', up, when, { g: .17 * (.7 + .3 * R.off), pan: -pan, wet, lp: lp || 3800, group: 'off' }));
          if (region === 4 && L && n % 4 === 2)
            pending.push(note('finger', chordStep(up, c.bar.c, 1), t + T * .75, { g: .13, pan: -pan, wet, group: 'off' }));
        }
      }
    }

    // body sounds; in the finale the borrowed things are gone and only straw is near
    body(side, t, pan, accent, leap, dry || finaleK > .5 || open, u);
    for (const p of PARTS) {
      const o = owners[p], fk = clamp(finaleK * 5 - PARTS.indexOf(p));
      if (fk > 0) ownerTick(p, fk * .75, -.8 + PARTS.indexOf(p) * .4, n, t);
      else if (o) ownerTick(p, o.level, o.pan, n, t);
    }
    tuneHeld(t);
    refresh();
    // what was played, for anyone who wants to draw it
    return { chord: lastChord, bass: speak && (L || open) ? c.bass : null, note: speak && Rt && !open ? c.mel : null };
  };

  api.phantom = function ({ side = 'L', pan = 0, dist = .5 } = {}) {
    if (!ready) return;
    const t = now(), d = clamp(+dist || 0);
    // same pattern position as yours: the note you just played, or the one you are about to
    let base, chord;
    if (lastNote.side === side && t - lastNote.t < period * .45) { base = side === 'R' ? lastNote.R : lastNote.L; chord = lastChord; }
    else { const c = cursor(); base = side === 'R' ? c.mel : c.bass; chord = c.bar.c; }
    let up = chordStep(base, chord, 1, 3);
    if (side !== 'R') up = chordStep(base + 12, chord, 1, 3); // thumb gets answered a tenth up
    const g = .34 * (1 - .55 * d);
    if (region !== 5) note('second', up, t, { g, pan, wet: .15 + .35 * d, lp: 3400 - 2000 * d, group: 'ph' });
    play(fx('foot', 2), t, { g: .2 * (1 - .6 * d), pan, wet: .2 + .3 * d, bus: N.percPan, lp: 1400 - 700 * d, rate: .85 });
    choke('ph', t, 2);
  };

  api.dryStep = function (side = 'L') {
    if (!ready) return;
    play(fx('foot', fxN++ % 3), now(), { g: .8, pan: side === 'R' ? .25 : -.25, wet: .08, bus: N.fxPan, rate: side === 'R' ? 1.08 : .95 });
  };

  api.setActivity = function (a) { activity = clamp(+a || 0); refresh(); };
  api.setHeld = function (v) { heldLevel = clamp(+v || 0, 0, 2); refresh(); };
  api.setRain = function (v) { rainLevel = clamp(+v || 0); refresh(); };
  api.setParts = function (p) { if (p && typeof p === 'object') for (const k of PARTS) if (k in p) parts[k] = !!p[k]; };

  api.setRegion = function (i) {
    const r = clamp(i | 0, 0, 5);
    if (r === region && ready) return;
    region = r; stepN = 0; slotKey = -1;
    rainLevel = r === 0 ? 1 : 0; // setRain() after this to override
    if (!ready) return;
    applyRegion();
    refresh();
  };
  function applyRegion() {
    const R = REGIONS[region], t = now();
    N.retS.gain.setTargetAtTime(1 - R.long, t, .3);
    N.retL.gain.setTargetAtTime(R.long, t, .3);
    N.revTone.frequency.setTargetAtTime(R.tone * .7, t, .3);
    N.tone.frequency.setTargetAtTime(R.tone, t, .1);
  }

  api.handover = function (part) {
    if (!ready || !PARTS.includes(part)) return;
    const t = now() + .001, key = REGIONS[region].key, P = N.fxPan;
    const ton = 67 + ((CHORDS[key][0] - 7 + 18) % 12) - 6; // tonic near G4
    const hit = (b, at, g, extra) => play(b, t + at, { g, pan: 0, wet: .3, bus: P, ...extra });
    const rise = [0, .2, .38, .54, .68, .81, .93];
    const scale = [-5, -3, -1, 0, 2, 4, 7].map(x => ton + x); // up the scale to the fifth
    rise.forEach((at, i) => {
      const pan = -.6 + i * .2;
      if (part === 'kettle') { hit(fx('lid', i % 3), at, .45, { pan, rate: .8 + i * .09 }); hit(fx('lid', (i + 1) % 3), at + .06, .25, { pan }); }
      if (part === 'umbrella') hit(fx('flap', i % 2), at, .35 + i * .07, { pan, rate: .75 + i * .11 });
      if (part === 'broom') hit(fx('brush', i % 2), at, .35 + i * .08, { pan, rate: .7 + i * .12 });
      if (part === 'oar') hit(fx('tok', 0), at, .4 + i * .05, { pan, rate: Math.pow(2, (scale[i] - 67) / 12) });
      if (part === 'concertina') hit(reedNote(scale[i]), at, .4 + i * .04, { pan });
      else note('finger', scale[i], t + at, { g: .2, pan, wet: .3, bus: P });
    });
    const land = 1.08;
    strum(key, t + land, .34, 0, .35, .024, P);
    if (part === 'concertina') hit(reedChord(key, true), land, .55);
    if (part === 'kettle') { hit(fx('lid', 0), land, .5); hit(fx('lid', 1), land + .07, .4); hit(fx('lid', 2), land + .15, .25); }
    if (part === 'umbrella') hit(fx('whump'), land, .6);
    if (part === 'broom') { hit(fx('brush', 0), land, .7, { rate: .7 }); hit(fx('brush', 1), land + .2, .35); }
    if (part === 'oar') { hit(fx('tok', 1), land, .75, { rate: .66 }); hit(fx('plip', 1), land + .12, .25); }
  };

  api.ownerLoop = function (part, lvl = .5, pan = 0) {
    if (!PARTS.includes(part)) return;
    if (lvl <= 0) delete owners[part];
    else owners[part] = { level: clamp(lvl), pan: clamp(pan, -1, 1) };
  };

  api.gather = function () {
    if (ready) play(fx('gather'), now(), { g: .55, wet: .25, bus: N.fxPan });
  };
  api.scatter = function () {
    if (!ready) return;
    const t = now();
    [[0, 1.25, .6], [.05, .95, .5], [.095, 1.5, .34], [.16, .8, .42], [.25, 1.1, .2], [.31, .66, .34]]
      .forEach(([at, rate, g], i) => play(fx('tok', i % 2), t + at, { g, rate, pan: (i % 3 - 1) * .5, wet: .1, bus: N.fxPan }));
    play(fx('rustle', 1), t, { g: .4, bus: N.fxPan });
  };
  api.ui = function () {
    if (ready) play(fx('tick'), now(), { g: .3, wet: .05, bus: N.fxPan });
  };

  api.finale = function (k) { finaleK = clamp(+k || 0); refresh(); };

  api.setMuted = function (m) {
    muted = !!m;
    if (ready) N.mute.gain.setTargetAtTime(muted ? 0 : 1, now(), .02);
  };
  api.suspend = function () { if (ready && !offline) return ctx.suspend(); };
  api.resume = function () { if (ready && !offline) return ctx.resume(); };
  Object.defineProperty(api, 'context', { get: () => ctx });
  return api;
}
