/*
 * Many Hands - procedural audio. Everything is synthesised with WebAudio.
 * Plain classic script: attaches MH.Sound.
 *
 * MUSIC   16 bars in F, 116 BPM, swung. Each content flat adds one stem.
 * TEXTURE each chore has a continuous sound driven by the finger.
 * EVENTS  one-shot effects.
 *
 *   textures / events -> sfx, tension buses ---\
 *   stems -> per-stem gain+pan -> music -> duck +--> master -> limiter -> soft clip -> out
 *   sends -> small-room convolution reverb -----/
 */
(function () {
  'use strict';
  var MH = (window.MH = window.MH || {});

  /* ------------------------------------------------------------------ *
   *  Constants and the tune
   * ------------------------------------------------------------------ */
  var BPM = 116;
  var BEAT = 60 / BPM;
  var SWING = 0.62;          // where the off-beat 8th falls inside a beat
  var BAR = BEAT * 4;
  var LOOKAHEAD = 0.12;      // seconds scheduled ahead
  var TICK_MS = 25;
  var MAX_MUSIC_VOICES = 56;
  var MAX_SFX_VOICES = 28;
  var MUSIC_LEVEL = 0.78;

  // name: [root pitch class, intervals]
  var CHORDS = {
    F6: [5, [0, 4, 7, 9]], D7: [2, [0, 4, 7, 10]], Gm7: [7, [0, 3, 7, 10]],
    C7: [0, [0, 4, 7, 10]], Abo7: [8, [0, 3, 6, 9]], Bb6: [10, [0, 4, 7, 9]],
    Bbm6: [10, [0, 3, 7, 9]], Am7: [9, [0, 3, 7, 10]], G7: [7, [0, 4, 7, 10]],
    Db7: [1, [0, 4, 7, 10]]
  };
  // One entry per bar; two names = half a bar each.
  var FORM = [
    ['F6'], ['D7'], ['Gm7'], ['C7'],
    ['F6'], ['Abo7'], ['Gm7'], ['C7'],
    ['Bb6'], ['Bbm6'], ['Am7'], ['D7'],
    ['G7'], ['Db7'], ['F6', 'D7'], ['Gm7', 'C7']
  ];
  var VAMP = [['F6'], ['D7'], ['Gm7'], ['C7']];

  // Lead melody, one string-free list per bar: [8th step, midi, length in 8ths]
  var MELODY = [
    [[0,72,1],[1,77,1],[2,81,2],[5,77,1],[6,74,2]],
    [[0,72,1],[1,74,1],[2,78,2],[5,74,1],[6,69,2]],
    [[0,70,1],[1,74,1],[2,79,1],[3,77,1],[4,74,1],[5,70,1],[6,79,2]],
    [[0,76,2],[2,72,1],[5,67,1],[6,70,1],[7,71,1]],
    [[0,72,1],[1,77,1],[2,81,2],[4,84,1],[6,81,2]],
    [[0,83,2],[2,80,1],[3,77,1],[4,74,2],[6,77,2]],
    [[0,79,1],[1,77,1],[2,74,2],[5,70,1],[6,74,2]],
    [[0,72,1],[2,72,1],[3,76,1],[4,79,2]],
    [[0,74,3],[3,77,1],[4,79,4]],
    [[0,73,3],[3,77,1],[4,79,4]],
    [[0,72,3],[3,76,1],[4,79,2],[6,76,2]],
    [[0,78,2],[2,81,1],[3,84,1],[4,81,1],[5,78,1],[6,74,2]],
    [[0,71,1],[1,74,1],[2,77,1],[3,79,1],[4,83,2],[6,79,2]],
    [[0,83,1],[2,80,1],[4,77,1],[5,73,1],[6,77,2]],
    [[0,81,1],[1,84,1],[2,81,2],[4,78,1],[5,81,1],[6,84,2]],
    [[0,82,1],[2,79,1],[4,76,1],[5,79,1],[6,72,1]]
  ];

  var STEMS = ['cat', 'soup', 'razor', 'iron', 'eggs', 'pram', 'dog', 'painter', 'burglar'];
  // Stems that carry pitch; if none of these is playing the little radio fills in.
  var PITCHED = { cat: 1, soup: 1, iron: 1, eggs: 1, pram: 1, dog: 1, painter: 1 };
  // Mix trim per stem (balanced by measurement) and default stereo position.
  var STEM_MIX = {
    cat: [0.62, 0], soup: [1.3, -0.3], razor: [2.1, 0.25], iron: [2.0, 0.3],
    eggs: [1.55, -0.2], pram: [1.3, 0.35], dog: [1.0, -0.1], painter: [0.92, 0.08],
    burglar: [1.45, -0.35], base: [1.0, 0], radio: [2.6, 0.12]
  };
  var ALIAS = {
    shave: 'razor', shaving: 'razor', beet: 'soup', whisk: 'eggs', egg: 'eggs',
    baby: 'pram', paint: 'painter', painting: 'painter', shirt: 'iron', tug: 'dog', safe: 'soup'
  };

  /* ------------------------------------------------------------------ *
   *  Module state (S is rebuilt for every audio context)
   * ------------------------------------------------------------------ */
  var S = null;
  var muted = false;
  var wantMusic = 'off';
  var hiddenHooked = false;

  function clamp(v, lo, hi) { v = +v; if (!(v >= lo)) return lo; return v > hi ? hi : v; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function canonical(type) { return ALIAS[type] || type; }
  function now() { return S.testTime != null ? S.testTime : S.ctx.currentTime; }
  function rnd() { // seeded (mulberry32) so renders are repeatable
    var t = (S.seed = (S.seed + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* ------------------------------------------------------------------ *
   *  Graph construction
   * ------------------------------------------------------------------ */
  function gainNode(value, dest) {
    var g = S.ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  }
  function filterNode(type, freq, q, dest) {
    var f = S.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }
  function panNode(pan, dest) {
    var p;
    if (S.ctx.createStereoPanner) {
      p = S.ctx.createStereoPanner();
      p.pan.value = pan;
    } else {
      p = S.ctx.createGain(); // very old Safari: mono
    }
    if (dest) p.connect(dest);
    return p;
  }

  function makeNoise(seconds, kind) {
    var sr = S.ctx.sampleRate, n = Math.floor(sr * seconds);
    var buf = S.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), i, last = 0;
    for (i = 0; i < n; i++) {
      var w = rnd() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'crackle') { d[i] = rnd() < 0.0015 ? w : d[i] || 0; }
      else d[i] = w;
    }
    if (kind === 'crackle') { // give each spark a short tail
      for (i = 1; i < n; i++) if (d[i] === 0) d[i] = d[i - 1] * -0.82;
    }
    // Cross-fade the loop seam.
    var f = Math.floor(sr * 0.01);
    for (i = 0; i < f; i++) {
      var a = i / f;
      d[n - f + i] = d[n - f + i] * (1 - a) + d[i] * a;
    }
    return buf;
  }

  function makeRoomIR() {
    var sr = S.ctx.sampleRate, n = Math.floor(sr * 0.42);
    var buf = S.ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = Math.floor(sr * 0.006); i < n; i++) {
        lp += 0.55 * ((rnd() * 2 - 1) - lp);
        d[i] = lp * Math.pow(0.001, i / n) * 0.5;
      }
      // a few early reflections off the kitchen tiles
      [0.009, 0.014, 0.023, 0.031].forEach(function (s, k) {
        d[Math.floor(sr * (s + ch * 0.0017))] += (k % 2 ? -0.5 : 0.6) / (k + 1);
      });
    }
    return buf;
  }

  function softClipCurve() {
    var n = 2048, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
      var y = a < 0.8 ? a : 0.8 + 0.16 * Math.tanh((a - 0.8) / 0.16);
      c[i] = x < 0 ? -y : y;
    }
    return c;
  }

  function periodic(harmonics) {
    var re = new Float32Array(harmonics.length + 1), im = new Float32Array(harmonics.length + 1);
    for (var i = 0; i < harmonics.length; i++) im[i + 1] = harmonics[i];
    return S.ctx.createPeriodicWave(re, im);
  }

  function build(ctx) {
    S = {
      ctx: ctx, seed: 1977, testTime: null, log: null,
      timer: null, state: 'off', step: 0, beatTime: 0, barChord: CHORDS.F6,
      stems: {}, textures: {}, musicEnds: [], sfxEnds: [], lastEvent: {},
      liveNodes: 0, lastFrame: -1, dropped: 0
    };
    var limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    var clip = ctx.createWaveShaper();
    clip.curve = softClipCurve();
    var out = gainNode(0.86, ctx.destination);
    clip.connect(out);
    limiter.connect(clip);
    // DC / rumble blocker
    var hp = filterNode('highpass', 28, 0.5, limiter);
    S.master = gainNode(muted ? 0 : 1, hp);

    S.duck = gainNode(1, S.master);
    S.musicBus = gainNode(MUSIC_LEVEL, S.duck);
    S.sfx = gainNode(0.9, S.master);
    S.tension = gainNode(0.9, S.master);

    var reverb = ctx.createConvolver();
    reverb.buffer = makeRoomIR();
    var wet = gainNode(0.32, S.master);
    reverb.connect(wet);
    var musicSend = gainNode(0.5, reverb);
    S.duck.connect(musicSend);
    var sfxSend = gainNode(0.3, reverb);
    S.sfx.connect(sfxSend);

    S.white = makeNoise(2.0, 'white');
    S.brown = makeNoise(2.0, 'brown');
    S.crackle = makeNoise(2.0, 'crackle');

    S.waves = {
      bass: periodic([1, 0.55, 0.28, 0.14, 0.08, 0.04]),
      reed: periodic([1, 0.7, 0.85, 0.35, 0.45, 0.2, 0.22, 0.1, 0.1]),
      clari: periodic([1, 0.04, 0.55, 0.05, 0.3, 0.04, 0.14, 0.02, 0.07]),
      tuba: periodic([1, 0.85, 0.6, 0.4, 0.25, 0.15, 0.08]),
      pizz: periodic([1, 0.5, 0.33, 0.2, 0.1, 0.06])
    };

    STEMS.concat(['base', 'radio']).forEach(function (name) {
      var mix = STEM_MIX[name];
      var pan = panNode(mix[1], S.musicBus);
      var g = gainNode(0, pan);
      var input = gainNode(mix[0], g);
      // pitch wobble: lfo -> depth (cents) -> every oscillator's detune
      var depth = gainNode(0, null);
      var lfo = ctx.createOscillator();
      lfo.frequency.value = 4.3 + rnd() * 1.6;
      lfo.connect(depth);
      lfo.start();
      S.stems[name] = {
        name: name, in: input, gain: g, pan: pan, wobble: depth,
        want: 0, applied: 0, until: -1, content: false, droppedAt: -10, wob: 0
      };
    });
  }

  /* ------------------------------------------------------------------ *
   *  Voices (short-lived nodes)
   * ------------------------------------------------------------------ */
  function claim(list, max, t, end) {
    for (var i = list.length - 1; i >= 0; i--) if (list[i] <= t) list.splice(i, 1);
    if (list.length >= max) { S.dropped++; return false; }
    list.push(end);
    return true;
  }
  function track(source, nodes) {
    S.liveNodes += nodes.length + 1;
    var s = S;
    source.onended = function () {
      s.liveNodes -= nodes.length + 1;
      try {
        source.disconnect();
        for (var i = 0; i < nodes.length; i++) nodes[i].disconnect();
      } catch (e) { /* already gone */ }
    };
  }
  // attack / hold / exponential-ish decay envelope. Returns stop time.
  function envelope(param, t, peak, attack, hold, decay) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setTargetAtTime(0, t + attack + hold, decay / 5);
    return t + attack + hold + decay * 1.4;
  }

  /*
   * Pitched voice.
   * o: {t, f, to, glide, wave, type, g, a, h, d, lp, lpTo, bp, q, detune, wob, dest, sfx}
   */
  function tone(o) {
    var t = Math.max(o.t, now());
    var a = o.a != null ? o.a : 0.005, h = o.h || 0, d = o.d || 0.2;
    var list = o.sfx ? S.sfxEnds : S.musicEnds;
    if (!claim(list, o.sfx ? MAX_SFX_VOICES : MAX_MUSIC_VOICES, t, t + a + h + d)) return;
    var ctx = S.ctx, osc = ctx.createOscillator();
    if (o.wave) osc.setPeriodicWave(S.waves[o.wave]);
    else osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + (o.glide || a + h + d));
    if (o.detune) osc.detune.value = o.detune;
    if (o.wob) o.wob.connect(osc.detune);
    var env = ctx.createGain(), nodes = [env], head = osc;
    if (o.lp || o.bp) {
      var flt = ctx.createBiquadFilter();
      flt.type = o.lp ? 'lowpass' : 'bandpass';
      flt.frequency.setValueAtTime(o.lp || o.bp, t);
      if (o.lpTo) flt.frequency.setTargetAtTime(o.lpTo, t + a, d / 4);
      flt.Q.value = o.q != null ? o.q : 0.7;
      head.connect(flt);
      head = flt;
      nodes.push(flt);
    }
    head.connect(env);
    var dest = o.dest;
    if (o.pan != null) { var p = panNode(o.pan, dest); nodes.push(p); dest = p; }
    env.connect(dest);
    var end = envelope(env.gain, t, o.g, a, h, d);
    osc.start(t);
    osc.stop(end);
    track(osc, nodes);
  }

  /* Noise voice. o: {t, g, a, h, d, type, f, to, glide, q, buf, rate, dest, sfx, pan} */
  function hiss(o) {
    var t = Math.max(o.t, now());
    var a = o.a != null ? o.a : 0.003, h = o.h || 0, d = o.d || 0.1;
    var list = o.sfx ? S.sfxEnds : S.musicEnds;
    if (!claim(list, o.sfx ? MAX_SFX_VOICES : MAX_MUSIC_VOICES, t, t + a + h + d)) return;
    var ctx = S.ctx, src = ctx.createBufferSource();
    src.buffer = o.buf || S.white;
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    var flt = ctx.createBiquadFilter();
    flt.type = o.type || 'bandpass';
    flt.frequency.setValueAtTime(o.f || 2000, t);
    if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(10, o.to), t + (o.glide || a + h + d));
    flt.Q.value = o.q != null ? o.q : 1;
    var env = ctx.createGain(), nodes = [flt, env];
    src.connect(flt);
    flt.connect(env);
    var dest = o.dest;
    if (o.pan != null) { var p = panNode(o.pan, dest); nodes.push(p); dest = p; }
    env.connect(dest);
    var end = envelope(env.gain, t, o.g, a, h, d);
    src.start(t, rnd() * 1.5);
    src.stop(end);
    track(src, nodes);
  }

  /* ------------------------------------------------------------------ *
   *  Instruments (stem notes)
   * ------------------------------------------------------------------ */
  function note(stem, midi, t, len, bar, step) {
    if (S.log) S.log.push({ stem: stem, midi: midi, t: t, len: len, bar: bar, step: step });
  }

  var PLAY = {
    bass: function (s, m, t, len, g) {
      tone({ t: t, f: mtof(m), wave: 'bass', g: 0.34 * g, a: 0.008, h: len * 0.3, d: len * 0.9,
             lp: 1400, lpTo: 320, dest: s.in, wob: s.wobble });
      hiss({ t: t, g: 0.05 * g, d: 0.025, f: 1100, q: 1.5, dest: s.in }); // finger on string
    },
    marimba: function (s, m, t, g) {
      var f = mtof(m);
      tone({ t: t, f: f * 0.94, to: f, glide: 0.035, g: 0.24 * g, a: 0.003, d: 0.3, dest: s.in, wob: s.wobble });
      tone({ t: t, f: f * 3.93, g: 0.05 * g, a: 0.002, d: 0.07, dest: s.in, wob: s.wobble });
    },
    vibes: function (s, m, t, g) {
      var f = mtof(m);
      tone({ t: t, f: f, g: 0.14 * g, a: 0.004, d: 0.55, dest: s.in, wob: s.wobble });
      tone({ t: t, f: f * 4, g: 0.022 * g, a: 0.002, d: 0.14, dest: s.in, wob: s.wobble });
    },
    celesta: function (s, m, t, len, g) {
      var f = mtof(m);
      tone({ t: t, f: f, g: 0.13 * g, a: 0.003, h: 0.03, d: Math.max(0.5, len), dest: s.in, wob: s.wobble });
      tone({ t: t, f: f * 2.004, g: 0.035 * g, a: 0.002, d: 0.3, dest: s.in, wob: s.wobble });
      tone({ t: t, f: f * 5.04, g: 0.012 * g, a: 0.001, d: 0.06, dest: s.in, wob: s.wobble });
    },
    accordion: function (s, m, t, len, g) {
      [-9, 8].forEach(function (cents) {
        tone({ t: t, f: mtof(m), wave: 'reed', detune: cents, g: 0.043 * g, a: 0.018, h: len,
               d: 0.07, lp: 2600, dest: s.in, wob: s.wobble });
      });
    },
    tuba: function (s, m, t, len, g) {
      var f = mtof(m);
      tone({ t: t, f: f * 0.97, to: f, glide: 0.04, wave: 'tuba', g: 0.27 * g, a: 0.025, h: len * 0.5,
             d: 0.12, lp: 520, lpTo: 260, dest: s.in, wob: s.wobble });
    },
    clarinet: function (s, m, t, len, g) {
      var f = mtof(m);
      tone({ t: t, f: f, wave: 'clari', g: 0.14 * g, a: 0.022, h: Math.max(0.02, len - 0.06), d: 0.09,
             lp: 3400, dest: s.in, wob: s.wobble });
    },
    whistle: function (s, m, t, len, g) {
      var f = mtof(m);
      tone({ t: t, f: f * 0.955, to: f, glide: 0.06, g: 0.15 * g, a: 0.035, h: Math.max(0.02, len - 0.07),
             d: 0.1, dest: s.in, wob: s.wobble });
      hiss({ t: t, g: 0.03 * g, a: 0.02, h: len * 0.5, d: 0.08, f: f, q: 14, dest: s.in });
    },
    pizz: function (s, m, t, g) {
      tone({ t: t, f: mtof(m), wave: 'pizz', g: 0.3 * g, a: 0.003, d: 0.16, lp: 2600, lpTo: 500,
             dest: s.in, wob: s.wobble });
    },
    radio: function (s, m, t, g, len) {
      tone({ t: t, f: mtof(m), type: 'triangle', g: 0.1 * g, a: 0.006, h: len, d: 0.18,
             bp: 1100, q: 0.6, dest: s.in });
    }
  };

  /* ------------------------------------------------------------------ *
   *  Arrangement
   * ------------------------------------------------------------------ */
  function formFor(state) { return state === 'result' ? VAMP : FORM; }
  function chordName(form, bar, step) {
    var b = form[bar % form.length];
    return b.length > 1 && step >= 4 ? b[1] : b[0];
  }
  // chord tone number k (may exceed the chord size: wraps up an octave) at or above `floor`
  function voice(chord, floor, k) {
    var root = floor + ((chord[0] - floor) % 12 + 12) % 12;
    var tones = chord[1].map(function (iv) {
      var m = root + iv;
      return m - 12 >= floor ? m - 12 : m;
    }).sort(function (a, b) { return a - b; });
    var n = tones.length;
    return tones[((k % n) + n) % n] + 12 * Math.floor(k / n);
  }
  function inRange(pc, low) { return low + ((pc - low) % 12 + 12) % 12; }

  var ARRANGE = {
    cat: function (s, c) { // walking upright bass
      if (c.i % 2) {
        if (c.i === 7 && c.bar % 4 === 1) PLAY.bass(s, inRange(c.chord[0], 40), c.t, BEAT * 0.25, 0.45);
        return;
      }
      var beat = c.i / 2, root = inRange(c.chord[0], 40), iv = c.chord[1], m;
      var nextName = beat === 3 ? chordName(c.form, c.bar + 1, 0) : chordName(c.form, c.bar, 4);
      var nextRoot = inRange(CHORDS[nextName][0], 40);
      var approach = nextRoot + ((c.bar + c.pass) % 2 ? 1 : -1);
      var half = c.form[c.bar % c.form.length].length > 1;
      if (half) {
        m = beat % 2 === 0 ? root : approach;
      } else {
        var shapes = [[0, iv[1], iv[2]], [0, iv[2], iv[3]], [0, iv[1], iv[3]], [12, iv[3], iv[2]]];
        var shape = shapes[(c.pass + Math.floor(c.bar / 4)) % shapes.length];
        m = beat === 3 ? approach : root + shape[beat];
      }
      note('cat', m, c.t, BEAT, c.bar, c.i);
      // beat 4 is a chromatic passing note: play it lighter and shorter
      var passing = beat === 3 || (half && beat % 2 === 1);
      PLAY.bass(s, m, c.t, passing ? BEAT * 0.7 : BEAT, passing ? 0.65 : beat % 2 ? 0.85 : 1);
    },

    soup: function (s, c) { // shaker + bubbling marimba
      hiss({ t: c.t, g: (c.i % 2 ? 0.14 : 0.07), a: 0.012, d: 0.06, f: 6200, q: 1.2, dest: s.in });
      var pats = [
        [null, 0, null, 2, null, null, 1, 3],
        [0, null, null, 1, 2, null, null, 3],
        [null, 2, 3, null, null, 1, 0, null]
      ];
      var k = pats[(Math.floor(c.bar / 2) + c.pass) % pats.length][c.i];
      if (k == null) return;
      var m = voice(c.chord, 60, k);
      note('soup', m, c.t, BEAT / 2, c.bar, c.i);
      PLAY.marimba(s, m, c.t, 1);
    },

    razor: function (s, c) { // brushes and wire strokes
      if (c.i % 2 === 0) {
        hiss({ t: c.t, g: 0.1, a: BEAT * 0.45, h: 0, d: BEAT * 0.5, f: 2600, to: 4200, q: 0.8, dest: s.in });
      }
      if (c.i === 2 || c.i === 6) {
        hiss({ t: c.t, g: 0.34, a: 0.004, d: 0.17, f: 2100, q: 0.7, dest: s.in });
        tone({ t: c.t, f: 190, to: 150, g: 0.09, d: 0.09, dest: s.in });
      }
      if (c.i === 7 && c.bar % 4 === 3) {
        hiss({ t: c.t, g: 0.2, d: 0.08, f: 2300, q: 0.8, dest: s.in });
      }
    },

    iron: function (s, c) { // steam hat + accordion
      if (c.i % 2) hiss({ t: c.t, g: 0.11, a: 0.008, d: c.i === 7 ? 0.16 : 0.07, type: 'highpass', f: 7000, q: 0.5, dest: s.in });
      var extra = c.i === 7 && c.bar % 4 === 1;
      if (c.i !== 2 && c.i !== 6 && !extra) return;
      var iv = c.chord[1], root = c.chord[0];
      [iv[1], iv[2], iv[3]].forEach(function (x) {
        var m = inRange((root + x) % 12, 55);
        note('iron', m, c.t, BEAT / 2, c.bar, c.i);
        PLAY.accordion(s, m, c.t, extra ? 0.05 : BEAT * 0.36, extra ? 0.6 : 1);
      });
    },

    eggs: function (s, c) { // vibraphone arpeggios
      var pats = [
        [0, 1, 2, 3, 4, 3, 2, 1],
        [0, 2, 1, 3, 2, 4, 3, 1],
        [4, 3, 2, 1, 2, 3, 4, 5],
        [0, 1, 2, 4, null, 4, 2, 1]
      ];
      var k = pats[(Math.floor(c.bar / 4) + c.pass) % pats.length][c.i];
      if (k == null) return;
      var m = voice(c.chord, 65, k);
      note('eggs', m, c.t, BEAT / 2, c.bar, c.i);
      PLAY.vibes(s, m, c.t, c.i % 2 ? 0.75 : 1);
    },

    pram: function (s, c) { // music-box countermelody
      var pickup = c.i === 7 && (c.bar % 4 === 3 || (c.bar + c.pass) % 5 === 2);
      if (c.i !== 0 && c.i !== 4 && !(c.i === 3 && c.bar % 2 === 1) && !pickup) return;
      // step to the nearest chord tone in the current direction, turning at the ends
      if (c.i === 0 && c.bar % 4 === 0) s.dir = -(s.dir || 1);
      var prev = s.prev || 86, best = null, turn, k;
      for (turn = 0; turn < 2 && best == null; turn++) {
        for (k = 0; k < 9; k++) {
          var m = voice(c.chord, 79, k), diff = (m - prev) * (s.dir || -1);
          if (m <= 94 && diff > 0 && (best == null || diff < (best - prev) * (s.dir || -1))) best = m;
        }
        if (best == null) s.dir = -(s.dir || -1);
      }
      s.prev = best;
      var len = c.i === 0 || c.i === 4 ? BEAT * 1.6 : BEAT * 0.5;
      note('pram', best, c.t, len, c.bar, c.i);
      PLAY.celesta(s, best, c.t, len, pickup ? 0.6 : 1);
    },

    dog: function (s, c) { // tuba oom, tom pah, the occasional woof
      var root = inRange(c.chord[0], 36), m;
      if (c.i === 0 || c.i === 4) {
        var half = c.form[c.bar % c.form.length].length > 1;
        m = root;
        if (c.i === 4 && !half) m = root + c.chord[1][2] > 48 ? root + c.chord[1][2] - 12 : root + c.chord[1][2];
        note('dog', m, c.t, BEAT, c.bar, c.i);
        PLAY.tuba(s, m, c.t, BEAT * 0.7, 1);
      }
      var fill = c.bar % 4 === 3;
      if ((c.i === 2 || c.i === 6) && !(fill && c.i === 6)) {
        tone({ t: c.t, f: 150, to: 95, g: 0.2, d: 0.13, dest: s.in });
        hiss({ t: c.t, g: 0.08, d: 0.04, f: 900, q: 0.8, dest: s.in });
      }
      if (fill && (c.i === 6 || c.i === 7)) {
        var f = mtof(inRange(c.chord[0], 50)) * (c.i === 7 ? 1.5 : 1);
        bark(s.in, c.t, f, c.i === 7 ? 0.16 : 0.22, false);
      }
    },

    painter: function (s, c) { // lead: clarinet, whistled on alternate passes
      if (c.state === 'result') return;
      var list = MELODY[c.bar % 16];
      var whistled = c.pass % 2 === 1;
      for (var n = 0; n < list.length; n++) {
        if (list[n][0] !== c.i) continue;
        var m = list[n][1], steps = list[n][2], len = steps * BEAT / 2 * 0.92;
        var lead = whistled ? PLAY.whistle : PLAY.clarinet;
        // every third pass: little grace notes before the long ones
        if (c.pass % 3 === 2 && steps >= 2) {
          PLAY.clarinet(s, m - 1, c.t, 0.045, 0.6);
          note('painter', m, c.t + 0.06, len - 0.06, c.bar, c.i);
          lead(s, m, c.t + 0.06, len - 0.06, 1);
        } else {
          note('painter', m, c.t, len, c.bar, c.i);
          lead(s, m, c.t, len, c.i % 2 ? 0.85 : 1);
        }
      }
    },

    burglar: function (s, c) { // tiptoe in the minor, always a hair late
      var root = inRange(c.chord[0], 50);
      var figs = [
        [0, null, 3, -1, 0, null, 7, 6],
        [0, -1, 0, null, 3, 2, null, -1],
        [7, null, 6, 7, null, 3, 0, null]
      ];
      var x = figs[(c.bar + c.pass) % figs.length][c.i];
      if (x == null) return;
      note('burglar', root + x, c.t + 0.028, BEAT / 3, c.bar, c.i);
      PLAY.pizz(s, root + x, c.t + 0.028, c.i % 2 ? 0.65 : 1);
    },

    base: function (s, c) { // the transistor-radio tick that never stops
      var acc = c.i === 2 || c.i === 6;
      hiss({ t: c.t, g: acc ? 0.05 : (c.i % 2 ? 0.02 : 0.03), d: acc ? 0.05 : 0.022, f: acc ? 3200 : 5200, q: 2.5, dest: s.in });
      if (c.state === 'finale' && c.i === 0 && c.bar % 4 === 0) {
        hiss({ t: c.t, g: 0.11, a: 0.01, d: 1.1, type: 'highpass', f: 5000, q: 0.5, dest: s.in });
      }
    },

    radio: function (s, c) { // thin skeleton of the harmony when no pitched stem plays
      var root = inRange(c.chord[0], 48);
      if (c.i === 0 || c.i === 4) {
        var m = c.i === 0 ? root : root + c.chord[1][2];
        note('radio', m, c.t, BEAT / 2, c.bar, c.i);
        PLAY.radio(s, m, c.t, 1, 0.08);
      }
      if (c.i === 2 || c.i === 6 || (c.i === 5 && c.bar % 2)) {
        [1, 3].forEach(function (k) {
          var n = inRange((c.chord[0] + c.chord[1][k]) % 12, 60);
          note('radio', n, c.t, BEAT / 3, c.bar, c.i);
          PLAY.radio(s, n, c.t, 0.6, 0.04);
        });
      }
    }
  };

  /* ------------------------------------------------------------------ *
   *  Scheduler
   * ------------------------------------------------------------------ */
  function stepTime(step) { // time of `step`, relative to the current beat
    return S.beatTime + (step % 2 ? BEAT * SWING : 0);
  }

  // Which stems should sound, given the music state.
  function stemTargets(t) {
    var st = S.state, k, s, anyPitched = false;
    for (k in S.stems) {
      s = S.stems[k];
      var v = 0;
      if (st === 'play') {
        if (s.content) v = 1;
        else if (s.present && t - s.droppedAt < 2.2) v = 0.16; // sulking, wobbly
      } else if (st === 'title') {
        v = k === 'painter' ? 0.9 : k === 'cat' ? 0.4 : 0;
      } else if (st === 'result') {
        v = (k === 'cat' || k === 'iron') ? 0.7 : (k === 'eggs' ? 0.55 : (k === 'razor' ? 0.45 : 0));
      } else if (st === 'finale') {
        v = k === 'burglar' ? 0 : (k === 'painter' ? 1 : 0.8);
      }
      if (v >= 0.5 && PITCHED[k]) anyPitched = true;
      s.want = v;
    }
    S.stems.base.want = st === 'off' ? 0 : 1;
    S.stems.radio.want = st === 'play' && !anyPitched ? 1 : 0;
  }

  function scheduleStep(t) {
    var state = S.state, form = formFor(state);
    var i = S.step % 8, bar = Math.floor(S.step / 8), pass = Math.floor(bar / form.length);
    var name = chordName(form, bar, i);
    var ctxInfo = { t: t, i: i, bar: bar % form.length, pass: pass, chord: CHORDS[name], form: form, state: state };
    stemTargets(t);
    for (var k in S.stems) {
      var s = S.stems[k];
      // stems enter and leave on the beat, fading over about one beat
      if (i % 2 === 0 && s.want !== s.applied) {
        s.gain.gain.setTargetAtTime(s.want, t, s.want > s.applied ? BEAT / 4 : BEAT / 3.5);
        if (s.want === 0) s.until = t + BEAT * 1.6;
        s.applied = s.want;
      }
      if (s.applied > 0 || t < s.until) ARRANGE[k](s, ctxInfo);
    }
  }

  function pump(until) {
    if (!S || S.state === 'off' || !S.state) return;
    var t0 = now();
    // after a stall (tab throttling, interruption) skip rather than machine-gun
    if (stepTime(S.step) < t0 - 0.02) {
      S.beatTime = t0 + 0.05;
      S.step += S.step % 2;
    }
    var horizon = until != null ? until : t0 + LOOKAHEAD;
    while (stepTime(S.step) < horizon) {
      scheduleStep(stepTime(S.step));
      S.step++;
      if (S.step % 2 === 0) S.beatTime += BEAT;
    }
  }

  function setState(state) {
    if (!S || S.state === state) return;
    var t = now();
    var wasOff = !S.state || S.state === 'off';
    S.state = state;
    if (state === 'off') {
      ramp(S.musicBus.gain, 0, t, 0.08);
      for (var k in S.stems) {
        var s = S.stems[k];
        s.gain.gain.setTargetAtTime(0, t, 0.1);
        s.applied = 0;
        s.until = -1;
      }
      return;
    }
    ramp(S.musicBus.gain, MUSIC_LEVEL, t, 0.03);
    // restart the tune from the top on the next beat
    var next = wasOff || S.beatTime < t ? t + 0.06 : S.beatTime + (S.step % 2 ? BEAT : 0);
    S.beatTime = next;
    S.step = 0;
    S.stems.pram.prev = 0;
    S.stems.pram.dir = 1;
  }

  // Chord sounding right now, for stings.
  function currentChord() {
    if (!S.state || S.state === 'off') return CHORDS.F6;
    var form = formFor(S.state);
    // S.step is up to LOOKAHEAD ahead of what is audible
    var back = Math.max(0, Math.round((stepTime(S.step) - now()) / (BEAT / 2)));
    var step = Math.max(0, S.step - back);
    return CHORDS[chordName(form, Math.floor(step / 8), step % 8)];
  }

  /* ------------------------------------------------------------------ *
   *  Chore textures (long-lived nodes, one set per type in use)
   * ------------------------------------------------------------------ */
  function ramp(param, value, t, tau) {
    // setTargetAtTime never collides with other automation and never clicks
    param.setTargetAtTime(value, t, tau || 0.03);
  }

  function Texture(type) {
    this.type = type;
    this.sources = [];
    this.nodes = [];
    this.last = {};
    this.pan = panNode(0, S.sfx);
    this.out = gainNode(1, this.pan);
    this.tpan = panNode(0, S.tension);
    this.tout = gainNode(1, this.tpan);
    this.nodes.push(this.pan, this.out, this.tpan, this.tout);
    this.p = {};
    this.idleSince = -1;
    this.nextGrain = 0;
    this.nextCue = 0;
    this.lastVx = 0;
    this.lastSqueak = -1;
    TEXTURES[type].init(this);
    S.liveNodes += this.nodes.length + this.sources.length;
  }
  Texture.prototype.gain = function (dest, v) {
    var g = gainNode(v || 0, dest);
    this.nodes.push(g);
    return g;
  };
  Texture.prototype.filter = function (type, f, q, dest) {
    var n = filterNode(type, f, q, dest);
    this.nodes.push(n);
    return n;
  };
  Texture.prototype.noise = function (buf, dest) {
    var s = S.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.connect(dest);
    s.start(now(), rnd() * 1.5);
    this.sources.push(s);
    return s;
  };
  Texture.prototype.osc = function (type, f, dest) {
    var o = S.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(dest);
    o.start(now());
    this.sources.push(o);
    return o;
  };
  // set a parameter only when it has actually moved
  Texture.prototype.set = function (key, param, v, t, tau) {
    var old = this.last[key];
    if (old !== undefined && Math.abs(old - v) <= Math.abs(v) * 0.02 + 0.0005 && v !== 0) return;
    if (old === 0 && v === 0) return;
    this.last[key] = v;
    ramp(param, v, t, tau);
  };
  Texture.prototype.destroy = function (t) {
    var self = this, s = S, count = this.nodes.length + this.sources.length;
    ramp(this.out.gain, 0, t, 0.03);
    ramp(this.tout.gain, 0, t, 0.03);
    var pending = this.sources.length;
    this.sources.forEach(function (src) {
      src.onended = function () {
        if (--pending) return;
        s.liveNodes -= count;
        self.sources.concat(self.nodes).forEach(function (n) { try { n.disconnect(); } catch (e) {} });
      };
      src.stop(t + 0.2);
    });
  };

  /* r: {active, speed, vx, vy, happy, danger, progress, pan}; speed is 0 unless touching */
  var TEXTURES = {
    cat: {
      init: function (x) {
        // purr: low noise and buzz, chopped by a ~25 Hz flutter
        x.amp = x.gain(x.out, 0);
        x.chop = x.gain(x.amp, 0.5);
        var body = x.filter('bandpass', 260, 0.7, x.chop);
        x.noise(S.brown, x.gain(body, 1.6));
        x.buzz = x.osc('sawtooth', 26, x.gain(body, 0.7));
        x.lfo = x.osc('sine', 25, x.gain(x.chop.gain, 0.5));
        // growl
        x.g = x.gain(x.tout, 0);
        var gchop = x.gain(x.g, 0.6);
        var glp = x.filter('lowpass', 900, 3, gchop);
        x.growl = x.osc('sawtooth', 92, glp);
        x.osc('triangle', 34, x.gain(gchop.gain, 0.45));
      },
      update: function (x, r, t) {
        var content = r.happy, stroke = Math.min(1, r.speed / 160);
        var breathe = 0.82 + 0.18 * Math.sin(t * 3.1);
        var rate = 20 + 9 * content + 3 * stroke;
        x.set('rate', x.lfo.frequency, rate, t, 0.1);
        x.set('buzz', x.buzz.frequency, rate, t, 0.1);
        x.set('amp', x.amp.gain, (0.06 * content + 0.34 * content * stroke + 0.07 * stroke) * breathe, t, 0.08);
        var d = Math.max(0, r.danger - 0.2) / 0.8;
        x.set('g', x.g.gain, d * d * 0.2, t, 0.08);
        x.set('gf', x.growl.frequency, 80 + 90 * d + 8 * Math.sin(t * 7), t, 0.05);
      }
    },
    soup: {
      init: function (x) {
        x.g = x.gain(x.out, 0);
        x.bp = x.filter('bandpass', 500, 2.2, x.g);
        x.noise(S.brown, x.gain(x.bp, 3));
        x.noise(S.white, x.gain(x.bp, 0.15));
        x.rg = x.gain(x.tout, 0); // boiling rumble
        var lp = x.filter('lowpass', 420, 1, x.rg);
        x.noise(S.brown, lp);
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 600);
        var slosh = 0.7 + 0.3 * Math.sin(t * (5 + v * 16));
        x.set('g', x.g.gain, r.speed > 5 ? (0.15 + 0.45 * v) * slosh : 0, t, 0.05);
        x.set('f', x.bp.frequency, (260 + r.speed * 1.7) * (0.85 + 0.3 * Math.sin(t * (7 + v * 14))), t, 0.04);
        var d = r.danger;
        x.set('rg', x.rg.gain, Math.max(0, d - 0.4) * 0.7, t, 0.1);
        // bubbles: lazy simmer to a rolling boil
        if (d > 0.15 && t >= x.nextCue) {
          var f = 190 + rnd() * 260 + d * 260;
          tone({ t: t, f: f, to: f * 2.3, glide: 0.05, g: 0.06 + 0.13 * d, a: 0.004, d: 0.06, dest: x.tout, sfx: true });
          x.nextCue = t + (0.55 - 0.49 * d) * (0.5 + rnd());
        }
      }
    },
    razor: {
      init: function (x) {
        x.g = x.gain(x.out, 0);
        var am = x.gain(x.g, 0.6);
        x.bp = x.filter('bandpass', 3400, 1.4, am);
        x.noise(S.white, x.bp);
        x.grain = x.osc('square', 70, x.gain(am.gain, 0.4)); // stubble
        x.w = x.gain(x.tout, 0); // client's nervous hum
        var f = x.filter('lowpass', 900, 1, x.w);
        x.whine = x.osc('triangle', 300, f);
      },
      update: function (x, r, t) {
        var down = r.vy > 8 && r.speed > 10;
        var v = Math.min(1, r.speed / 500);
        x.set('g', x.g.gain, down ? 0.07 + 0.22 * v : 0, t, down ? 0.02 : 0.015);
        x.set('f', x.bp.frequency, 2500 + r.speed * 3, t, 0.04);
        x.set('gr', x.grain.frequency, 40 + r.speed * 0.22, t, 0.05);
        var d = Math.max(0, r.danger - 0.25) / 0.75;
        var mm = (t * (2 + d * 4)) % 1 < 0.65 ? 1 : 0.05;
        x.set('w', x.w.gain, d * 0.16 * mm, t, 0.03);
        x.set('wf', x.whine.frequency, 250 + 260 * d + 14 * Math.sin(t * 38), t, 0.015);
      }
    },
    iron: {
      init: function (x) {
        x.g = x.gain(x.out, 0); // soleplate gliding on cotton
        var lp = x.filter('lowpass', 800, 0.8, x.g);
        x.lp = lp;
        x.noise(S.brown, lp);
        x.s = x.gain(x.out, 0); // steam
        x.noise(S.white, x.filter('highpass', 4200, 0.6, x.s));
        x.z = x.gain(x.tout, 0); // sizzle
        x.noise(S.crackle, x.filter('highpass', 1800, 0.7, x.z));
        x.z2 = x.gain(x.tout, 0);
        x.noise(S.white, x.filter('bandpass', 6500, 2, x.z2));
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 600);
        x.set('g', x.g.gain, r.speed > 5 ? 0.14 + 0.45 * v : 0, t, 0.05);
        x.set('f', x.lp.frequency, 420 + r.speed * 2.4, t, 0.05);
        var puff = r.speed > 5 ? (0.015 + 0.06 * v) * (0.6 + 0.4 * Math.sin(t * 9)) : 0;
        x.set('s', x.s.gain, puff, t, 0.06);
        var d = Math.max(0, r.danger - 0.15) / 0.85;
        x.set('z', x.z.gain, d * 0.6, t, 0.07);
        x.set('z2', x.z2.gain, d * d * 0.1 * (0.7 + 0.3 * Math.sin(t * 23)), t, 0.04);
      }
    },
    eggs: {
      init: function (x) {
        x.g = x.gain(x.out, 0); // froth
        x.bp = x.filter('bandpass', 2200, 0.9, x.g);
        x.noise(S.white, x.bp);
        x.rg = x.gain(x.tout, 0); // bowl beginning to ring and walk
        var am = x.gain(x.rg, 0.5);
        x.ring = x.osc('sine', 880, am);
        x.wal = x.osc('sine', 8, x.gain(am.gain, 0.5));
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 700);
        x.set('g', x.g.gain, r.speed > 5 ? 0.03 + 0.1 * v : 0, t, 0.05);
        x.set('f', x.bp.frequency, 1600 + 1500 * r.progress + r.speed, t, 0.08);
        if (r.speed > 15 && t >= x.nextGrain) {
          var rate = clamp(r.speed / 45, 2.5, 15);
          var k = (x.tick = (x.tick || 0) + 1);
          var f = (k % 2 ? 3150 : 2620) * (0.97 + rnd() * 0.06);
          tone({ t: t, f: f, g: 0.07 + 0.08 * v, a: 0.001, d: 0.045, dest: x.out, sfx: true });
          hiss({ t: t, g: 0.08 + 0.1 * v, a: 0.001, d: 0.02, f: 5200, q: 2.5, dest: x.out, sfx: true });
          x.nextGrain = t + 1 / rate;
        }
        var d = Math.max(0, r.danger - 0.25) / 0.75;
        x.set('rg', x.rg.gain, d * 0.11, t, 0.07);
        x.set('rf', x.ring.frequency, 700 + 800 * d, t, 0.08);
        x.set('wf', x.wal.frequency, 6 + 14 * d, t, 0.08);
      }
    },
    pram: {
      init: function (x) {
        x.g = x.gain(x.out, 0); // wheels on lino
        x.noise(S.brown, x.gain(x.filter('bandpass', 520, 0.6, x.g), 2.2));
        x.noise(S.crackle, x.gain(x.filter('bandpass', 1300, 1.5, x.g), 0.25));
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 500);
        x.set('g', x.g.gain, r.speed > 5 ? 0.14 + 0.34 * v : 0, t, 0.08);
        var dir = r.vx > 15 ? 1 : r.vx < -15 ? -1 : 0;
        if (dir && r.speed > 10 && x.lastVx && dir !== x.lastVx && t - x.lastSqueak > 0.12) {
          var f = dir > 0 ? 1750 : 2050;
          tone({ t: t, f: f, to: f * 1.28, glide: 0.1, type: 'triangle', g: 0.07 + 0.05 * v, a: 0.02, h: 0.04, d: 0.07, dest: x.out, sfx: true });
          x.lastSqueak = t;
        }
        if (dir && r.speed > 10) x.lastVx = dir;
        // whimpers, closer together and higher as the baby wakes
        var d = r.danger;
        if (d > 0.25 && t >= x.nextCue) {
          wail(x.tout, t, 340 + 180 * d, 0.16 + 0.22 * d, 0.07 + 0.15 * d);
          x.nextCue = t + 1.3 - 0.9 * d;
        }
      }
    },
    dog: {
      init: function (x) {
        x.g = x.gain(x.out, 0); // rope under strain
        var bp = x.filter('bandpass', 950, 4, x.g);
        x.bp = bp;
        x.creak = x.osc('sawtooth', 38, bp);
        x.gg = x.gain(x.tout, 0); // growl
        var am = x.gain(x.gg, 0.55);
        var lp = x.filter('lowpass', 650, 2, am);
        x.growl = x.osc('sawtooth', 70, lp);
        x.noise(S.brown, x.gain(lp, 0.8));
        x.osc('sine', 27, x.gain(am.gain, 0.45));
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 600);
        var stick = (t * (3 + 9 * v)) % 1 < 0.7 ? 1 : 0.2; // stick-slip
        x.set('g', x.g.gain, r.speed > 10 ? (0.22 + 0.4 * v) * stick : 0, t, 0.02);
        x.set('c', x.creak.frequency, 24 + r.speed * 0.1 + 6 * Math.sin(t * 13), t, 0.04);
        x.set('f', x.bp.frequency, 700 + r.speed * 0.9, t, 0.05);
        var d = Math.max(0, r.danger - 0.2) / 0.8;
        x.set('gg', x.gg.gain, d * 0.3, t, 0.08);
        x.set('gf', x.growl.frequency, 62 + 70 * d + 5 * Math.sin(t * 9), t, 0.06);
      }
    },
    painter: {
      init: function (x) {
        x.g = x.gain(x.out, 0); // bristles
        x.bp = x.filter('bandpass', 1500, 0.9, x.g);
        x.noise(S.white, x.bp);
        x.noise(S.crackle, x.gain(x.bp, 0.6));
      },
      update: function (x, r, t) {
        var v = Math.min(1, r.speed / 600);
        x.set('g', x.g.gain, r.speed > 5 ? 0.06 + 0.24 * v : 0, t, 0.06);
        x.set('f', x.bp.frequency, 900 + r.speed * 1.8 + (r.vy < 0 ? 500 : 0), t, 0.06);
        // paint about to run: drips, faster and lower
        var d = r.danger;
        if (d > 0.25 && t >= x.nextCue) {
          var f = 1500 - 700 * d + rnd() * 120;
          tone({ t: t, f: f, to: f * 0.5, glide: 0.09, g: 0.07 + 0.09 * d, a: 0.003, d: 0.1, dest: x.tout, sfx: true });
          x.nextCue = t + 0.7 - 0.6 * d;
        }
      }
    },
    burglar: {
      init: function (x) {
        x.g = x.gain(x.tout, 0); // held-breath tremolo, a semitone apart
        var am = x.gain(x.g, 0.55);
        var lp = x.filter('lowpass', 1500, 1, am);
        x.a = x.osc('sawtooth', 293.7, x.gain(lp, 0.5));
        x.b = x.osc('sawtooth', 311.1, x.gain(lp, 0.5));
        x.lfo = x.osc('sine', 9, x.gain(am.gain, 0.45));
      },
      update: function (x, r, t) {
        // lock tumblers click while you help him (you shouldn't)
        if (r.speed > 10 && t >= x.nextGrain) {
          hiss({ t: t, g: 0.45, a: 0.001, d: 0.018, f: 1800 + rnd() * 2400, q: 6, dest: x.out, sfx: true });
          tone({ t: t, f: 1200 + rnd() * 500, g: 0.08, a: 0.001, d: 0.03, dest: x.out, sfx: true });
          x.nextGrain = t + clamp(60 / r.speed, 0.07, 0.4);
        }
        var d = Math.max(0, r.danger - 0.2) / 0.8;
        x.set('g', x.g.gain, d * 0.2, t, 0.1);
        x.set('l', x.lfo.frequency, 7 + 8 * d, t, 0.1);
      }
    }
  };

  function updateTextures(dt, rooms, hand) {
    var t = now(), acc = {}, i, type;
    var handSpeed = hand && hand.speed != null ? +hand.speed || 0 : null;
    for (i = 0; i < rooms.length && i < 4; i++) {
      var r = rooms[i];
      if (!r) continue;
      type = canonical(r.type);
      if (!TEXTURES.hasOwnProperty(type)) continue;
      var a = acc[type] || (acc[type] = { speed: 0, vx: 0, vy: 0, happy: 0, danger: 0, progress: 0, pan: 0, n: 0 });
      var touch = clamp(r.touch, 0, 1);
      if (hand && hand.down === false) touch = 0;
      var speed = clamp(r.speed != null ? r.speed : (handSpeed || 0), 0, 1200) * touch;
      if (speed >= a.speed) { a.speed = speed; a.vx = +r.vx || 0; a.vy = +r.vy || 0; }
      a.happy = Math.max(a.happy, clamp(r.happy, 0, 1));
      a.danger = Math.max(a.danger, clamp(r.danger, 0, 1));
      a.progress = Math.max(a.progress, clamp(r.progress, 0, 1));
      a.pan += clamp(r.pan, -1, 1);
      a.n++;
    }
    for (type in acc) {
      var q = acc[type], x = S.textures[type];
      q.pan /= q.n;
      var active = q.speed > 5 || q.danger > 0.15 || (type === 'cat' && q.happy > 0.2);
      if (!x) {
        if (!active) continue;
        x = S.textures[type] = new Texture(type);
      }
      x.set('pan', x.pan.pan || x.pan.gain, x.pan.pan ? q.pan * 0.7 : 1, t, 0.08);
      x.set('tpan', x.tpan.pan || x.tpan.gain, x.tpan.pan ? q.pan * 0.7 : 1, t, 0.08);
      TEXTURES[type].update(x, q, t, dt);
      if (active) x.idleSince = -1;
      else if (x.idleSince < 0) x.idleSince = t;
    }
    for (type in S.textures) {
      var y = S.textures[type];
      if (!acc[type] || (y.idleSince >= 0 && t - y.idleSince > 2.5)) {
        y.destroy(t);
        delete S.textures[type];
      }
    }
  }

  function updateStems(rooms) {
    var t = now(), present = {}, i, k;
    for (i = 0; i < rooms.length && i < 4; i++) {
      if (!rooms[i]) continue;
      var type = canonical(rooms[i].type);
      if (!S.stems.hasOwnProperty(type) || type === 'base' || type === 'radio') continue;
      var p = present[type] || (present[type] = { happy: 0, pan: 0, n: 0 });
      p.happy = Math.max(p.happy, clamp(rooms[i].happy, 0, 1));
      p.pan += clamp(rooms[i].pan, -1, 1);
      p.n++;
    }
    for (i = 0; i < STEMS.length; i++) {
      k = STEMS[i];
      var s = S.stems[k], q = present[k];
      s.present = !!q;
      var was = s.content;
      // hysteresis so a hovering value doesn't make the band stutter
      s.content = !!q && q.happy > (was ? 0.4 : 0.55);
      if (was && !s.content) s.droppedAt = t;
      var wob = q && !s.content ? (t - s.droppedAt < 2.2 ? 55 : 25) : 0;
      if (wob !== s.wob) { ramp(s.wobble.gain, wob, t, 0.08); s.wob = wob; }
      if (q) {
        var pan = clamp(STEM_MIX[k][1] * 0.5 + (q.pan / q.n) * 0.5, -0.7, 0.7);
        if (s.pan.pan && Math.abs(pan - (s.panValue || 0)) > 0.03) { ramp(s.pan.pan, pan, t, 0.15); s.panValue = pan; }
      }
    }
  }

  function hushTextures() {
    var t = now();
    for (var k in S.textures) { S.textures[k].destroy(t); delete S.textures[k]; }
  }

  /* ------------------------------------------------------------------ *
   *  One-shot events
   * ------------------------------------------------------------------ */
  function bark(dest, t, f, g, sfx) {
    tone({ t: t, f: f * 2.1, to: f * 1.1, glide: 0.11, type: 'sawtooth', g: g * 1.3, a: 0.008, h: 0.03, d: 0.09,
           bp: f * 5, q: 1.4, dest: dest, sfx: sfx });
    hiss({ t: t, g: g * 0.8, a: 0.004, d: 0.08, f: f * 6, q: 1.5, dest: dest, sfx: sfx });
  }
  // a comic "weh": sawtooth through two vowel formants
  function wail(dest, t, f, len, g) {
    [[950, 4], [2300, 6]].forEach(function (fm, i) {
      tone({ t: t, f: f * 0.85, to: f * 1.18, glide: len * 0.6, type: 'sawtooth', g: g * (i ? 0.55 : 1),
             a: 0.035, h: len * 0.55, d: len * 0.45, bp: fm[0], q: fm[1], dest: dest, sfx: true });
    });
  }

  // o: {t, pan, power, n, out(dest)}
  var EVENTS = {
    touch: function (o) {
      hiss({ t: o.t, g: 0.22 + 0.2 * o.power, d: 0.06, type: 'lowpass', f: 1100, q: 1, dest: o.d, sfx: true });
      tone({ t: o.t, f: 210, to: 95, glide: 0.07, g: 0.22 + 0.14 * o.power, d: 0.08, dest: o.d, sfx: true });
    },
    lift: function (o) {
      tone({ t: o.t, f: 420, to: 1100, glide: 0.04, type: 'triangle', g: 0.26, d: 0.05, dest: o.d, sfx: true });
      hiss({ t: o.t + 0.012, g: 0.3, a: 0.001, d: 0.022, f: 3800, q: 1.5, dest: o.d, sfx: true });
    },
    blindDown: function (o) { blind(o, 700, 2600, true); },
    blindUp: function (o) { blind(o, 2800, 900, false); },
    done: function (o) {
      var ch = currentChord();
      [0, 1, 2, 4].forEach(function (k, i) {
        var m = voice(ch, 72, k), t = o.t + i * 0.065;
        tone({ t: t, f: mtof(m), type: 'triangle', g: 0.17, a: 0.004, h: i === 3 ? 0.08 : 0, d: i === 3 ? 0.45 : 0.14, dest: o.d, sfx: true });
        tone({ t: t, f: mtof(m + 12), g: 0.05, a: 0.002, d: 0.2, dest: o.d, sfx: true });
      });
    },
    complaint: function (o) {
      o.duck(0.42, 0.6);
      stamp(o, o.t);
      [[50, 0.14], [46, 0.42]].forEach(function (n, i) {
        var t = o.t + 0.16 + i * 0.19;
        [0, 1].forEach(function (semi) {
          tone({ t: t, f: mtof(n[0] + semi), to: mtof(n[0] + semi - (i ? 1.6 : 0.2)), type: 'sawtooth', g: 0.13,
                 a: 0.03, h: n[1] * 0.6, d: n[1] * 0.4, lp: 1500, lpTo: 500, q: 3, dest: o.d, sfx: true });
        });
      });
    },
    floorClear: function (o) {
      [[65, 0], [69, 0.13], [72, 0.26], [76, 0.39], [77, 0.56], [81, 0.56], [84, 0.56]].forEach(function (n) {
        var last = n[1] > 0.5;
        tone({ t: o.t + n[1], f: mtof(n[0]), wave: 'reed', g: last ? 0.09 : 0.14, a: 0.015,
               h: last ? 0.35 : 0.07, d: last ? 0.4 : 0.08, lp: 3000, dest: o.d, sfx: true });
      });
      tone({ t: o.t + 0.56, f: mtof(41), wave: 'tuba', g: 0.2, a: 0.02, h: 0.3, d: 0.3, lp: 600, dest: o.d, sfx: true });
      hiss({ t: o.t + 0.56, g: 0.1, d: 0.8, type: 'highpass', f: 5500, dest: o.d, sfx: true });
    },
    star: function (o) {
      var n = clamp(o.n || 1, 1, 3) | 0, m = [77, 81, 84][n - 1];
      [0, 12, 19].forEach(function (iv, i) {
        tone({ t: o.t + i * 0.015, f: mtof(m + iv), g: [0.22, 0.07, 0.035][i], a: 0.003, h: 0.04, d: 0.7 - i * 0.2, dest: o.d, sfx: true });
      });
      tone({ t: o.t, f: mtof(m - 12), type: 'triangle', g: 0.12, d: 0.25, dest: o.d, sfx: true });
    },
    gameOver: function (o) {
      o.duck(0.3, 2.2);
      [[58, 0, 0.28], [57, 0.36, 0.28], [56, 0.72, 0.28], [53, 1.08, 1.0]].forEach(function (n, i) {
        var f = mtof(n[0]);
        tone({ t: o.t + n[1], f: f, to: i === 3 ? f * 0.94 : f * 0.995, type: 'sawtooth', g: 0.2, a: 0.05,
               h: n[2] * 0.7, d: n[2] * 0.3 + 0.1, lp: 380, lpTo: 1300, q: 4, dest: o.d, sfx: true });
      });
      tone({ t: o.t + 2.25, f: mtof(41), wave: 'tuba', g: 0.3, a: 0.01, h: 0.1, d: 0.2, lp: 500, dest: o.d, sfx: true });
    },
    ui: function (o) {
      tone({ t: o.t, f: 880, to: 1320, glide: 0.03, type: 'triangle', g: 0.24, d: 0.07, dest: o.d, sfx: true });
    },
    unison: function (o) {
      var n = clamp(o.n || 1, 1, 8), ch = currentChord(), count = 4 + Math.min(4, n);
      for (var i = 0; i < count; i++) {
        var m = voice(ch, 76, i);
        tone({ t: o.t + i * 0.045, f: mtof(m), g: 0.05 + 0.008 * Math.min(4, n), a: 0.004, d: 0.35, dest: o.d, sfx: true });
      }
      hiss({ t: o.t, g: 0.035, a: count * 0.045, d: 0.3, type: 'highpass', f: 6000, dest: o.d, sfx: true });
    },
    reveal: function (o) { // slide whistle, up and a cheeky bit down
      tone({ t: o.t, f: 420, to: 1650, glide: 0.62, g: 0.2, a: 0.05, h: 0.55, d: 0.1, dest: o.d, sfx: true });
      tone({ t: o.t + 0.72, f: 1500, to: 980, glide: 0.22, g: 0.17, a: 0.02, h: 0.16, d: 0.1, dest: o.d, sfx: true });
      hiss({ t: o.t, g: 0.06, a: 0.3, h: 0.3, d: 0.15, f: 700, to: 2400, q: 6, dest: o.d, sfx: true });
    },
    mug: function (o) {
      o.duck(0.42, 0.7);
      hiss({ t: o.t, g: 0.5, a: 0.001, d: 0.09, type: 'highpass', f: 2000, dest: o.d, sfx: true });
      tone({ t: o.t, f: 180, to: 80, g: 0.3, d: 0.09, dest: o.d, sfx: true });
      [2150, 3420, 4700, 2900, 5600, 3900].forEach(function (f, i) {
        tone({ t: o.t + (i < 3 ? 0 : 0.05 + i * 0.033), f: f, g: 0.09, a: 0.001, d: 0.1 + rnd() * 0.14, dest: o.d, sfx: true });
      });
    },
    burn: function (o) {
      o.duck(0.42, 1.1);
      hiss({ t: o.t, g: 0.38, a: 0.03, h: 0.45, d: 0.6, type: 'highpass', f: 2600, to: 6000, dest: o.d, sfx: true });
      for (var i = 0; i < 7; i++) {
        var f = 220 + rnd() * 300;
        tone({ t: o.t + i * 0.07, f: f, to: f * 2, glide: 0.05, g: 0.14, d: 0.06, dest: o.d, sfx: true });
      }
    },
    nick: function (o) {
      o.duck(0.45, 0.5);
      tone({ t: o.t, f: 1250, to: 2900, glide: 0.09, type: 'triangle', g: 0.22, a: 0.002, h: 0.03, d: 0.16, dest: o.d, sfx: true });
      wail(o.d, o.t + 0.11, 260, 0.17, 0.2);
    },
    scorch: function (o) {
      o.duck(0.45, 0.8);
      hiss({ t: o.t, g: 0.8, a: 0.008, h: 0.3, d: 0.55, buf: S.crackle, type: 'highpass', f: 1200, dest: o.d, sfx: true });
      hiss({ t: o.t, g: 0.2, a: 0.01, h: 0.15, d: 0.5, f: 5200, to: 2500, q: 1.5, dest: o.d, sfx: true });
    },
    crease: function (o) { // a shirt being screwed up like a letter
      o.duck(0.45, 0.6);
      for (var i = 0; i < 9; i++) {
        hiss({ t: o.t + i * 0.035 + rnd() * 0.02, g: 0.16 + rnd() * 0.24, a: 0.002, d: 0.03 + rnd() * 0.05, f: 1400 + rnd() * 2600, q: 1.4, dest: o.d, sfx: true });
      }
    },
    cry: function (o) {
      o.duck(0.42, 1.4);
      [[0, 430, 0.36], [0.45, 470, 0.34], [0.86, 520, 0.6]].forEach(function (c) {
        wail(o.d, o.t + c[0], c[1], c[2], 0.34);
      });
    },
    rip: function (o) {
      o.duck(0.45, 0.6);
      for (var i = 0; i < 12; i++) {
        hiss({ t: o.t + i * 0.022, g: 0.35 + rnd() * 0.3, a: 0.002, d: 0.035, f: 900 + i * 260, q: 1.2, dest: o.d, sfx: true });
      }
      hiss({ t: o.t + 0.28, g: 0.2, a: 0.04, d: 0.25, type: 'lowpass', f: 900, dest: o.d, sfx: true }); // fluff
    },
    splat: function (o) {
      o.duck(0.45, 0.5);
      hiss({ t: o.t, g: 0.55, a: 0.003, d: 0.17, type: 'lowpass', f: 3000, to: 300, q: 3, dest: o.d, sfx: true });
      tone({ t: o.t, f: 320, to: 70, glide: 0.13, g: 0.28, d: 0.15, dest: o.d, sfx: true });
      [0.14, 0.23].forEach(function (d) {
        tone({ t: o.t + d, f: 500, to: 900, glide: 0.04, g: 0.09, d: 0.05, dest: o.d, sfx: true });
      });
    },
    alarm: function (o) {
      o.duck(0.42, 1.5);
      for (var i = 0; i < 20; i++) {
        var t = o.t + i * 0.065;
        tone({ t: t, f: i % 2 ? 1980 : 2090, g: 0.13, a: 0.001, d: 0.11, dest: o.d, sfx: true });
        tone({ t: t, f: 3170, g: 0.05, a: 0.001, d: 0.07, dest: o.d, sfx: true });
      }
    },
    meow: function (o) {
      o.duck(0.45, 0.6);
      [[1100, 3], [2500, 5]].forEach(function (fm, i) {
        tone({ t: o.t, f: 520, to: 880, glide: 0.14, type: 'sawtooth', g: i ? 0.14 : 0.3, a: 0.03, h: 0.1, d: 0.1, bp: fm[0], q: fm[1], dest: o.d, sfx: true });
        tone({ t: o.t + 0.17, f: 880, to: 360, glide: 0.3, type: 'sawtooth', g: i ? 0.12 : 0.28, a: 0.01, h: 0.16, d: 0.14, bp: fm[0] * 0.8, q: fm[1], dest: o.d, sfx: true });
      });
    },
    purr: function (o) {
      for (var i = 0; i < 20; i++) {
        hiss({ t: o.t + i * 0.038, g: 0.9 * Math.sin(Math.PI * (i + 1) / 21), a: 0.006, d: 0.026, buf: S.brown, f: 230, q: 0.8, dest: o.d, sfx: true });
      }
    },
    bark: function (o) {
      bark(o.d, o.t, 190, 0.28, true);
      bark(o.d, o.t + 0.19, 230, 0.3, true);
    },
    tug: function (o) {
      for (var i = 0; i < 6; i++) {
        tone({ t: o.t + i * 0.035, f: 46 + i * 5, type: 'sawtooth', g: 0.75, a: 0.002, d: 0.035, bp: 900 + i * 90, q: 4, dest: o.d, sfx: true });
      }
      tone({ t: o.t + 0.08, f: 150, to: 100, type: 'sawtooth', g: 0.4, a: 0.03, h: 0.08, d: 0.1, bp: 500, q: 2, dest: o.d, sfx: true });
    },
    snip: function (o) {
      [0, 0.075].forEach(function (d, i) {
        hiss({ t: o.t + d, g: 0.3, a: 0.001, d: 0.02, type: 'highpass', f: i ? 5200 : 3800, dest: o.d, sfx: true });
        tone({ t: o.t + d, f: i ? 4300 : 3600, g: 0.06, a: 0.001, d: 0.05, dest: o.d, sfx: true });
      });
    }
  };

  function blind(o, from, to, thunkAtEnd) { // roller blind: ratchety zip + thunk
    for (var i = 0; i < 11; i++) {
      var k = i / 10;
      hiss({ t: o.t + i * 0.022, g: 0.4, a: 0.002, d: 0.022, f: from + (to - from) * k, q: 3, dest: o.d, sfx: true });
    }
    var t = o.t + (thunkAtEnd ? 0.26 : 0.27);
    tone({ t: t, f: thunkAtEnd ? 130 : 260, to: thunkAtEnd ? 60 : 180, g: thunkAtEnd ? 0.4 : 0.14, d: 0.12, dest: o.d, sfx: true });
    hiss({ t: t, g: thunkAtEnd ? 0.25 : 0.12, d: 0.05, type: 'lowpass', f: 700, dest: o.d, sfx: true });
  }
  function stamp(o, t) { // rubber stamp on paper
    tone({ t: t, f: 160, to: 55, glide: 0.08, g: 0.5, d: 0.11, dest: o.d, sfx: true });
    hiss({ t: t, g: 0.35, a: 0.001, d: 0.055, f: 1500, q: 0.7, dest: o.d, sfx: true });
  }

  // Lower the music by ~7 dB (never by stacking: always to an absolute level).
  function duck(level, seconds, t) {
    var g = S.duck.gain;
    var until = t + seconds;
    if (S.duckUntil > t) { level = Math.min(level, S.duckLevel); until = Math.max(until, S.duckUntil); }
    S.duckLevel = level;
    S.duckUntil = until;
    if (g.cancelScheduledValues) g.cancelScheduledValues(t);
    g.setTargetAtTime(level, t, 0.025);
    g.setTargetAtTime(1, until, 0.25);
  }

  function fireEvent(name, opts) {
    opts = opts || {};
    var t = now();
    if (!EVENTS.hasOwnProperty(name)) return;
    // the four gloves act together: collapse identical events arriving at once
    var key = name + (name === 'star' ? opts.n : '');
    if (S.lastEvent[key] != null && t - S.lastEvent[key] < 0.045) return;
    S.lastEvent[key] = t;
    var pan = panNode(clamp(opts.pan, -1, 1) * 0.7, S.sfx);
    var o = {
      t: t + 0.005, d: pan, type: canonical(opts.type), n: opts.n,
      power: opts.power != null ? clamp(opts.power, 0, 1) : 0.6,
      duck: function (level, s) { duck(level, s, t); }
    };
    EVENTS[name](o);
    // release the panner once everything through it has finished
    S.liveNodes++;
    var s = S;
    var done = function () { s.liveNodes--; try { pan.disconnect(); } catch (e) {} };
    if (s.testTime == null) setTimeout(done, 3500);
  }

  /* ------------------------------------------------------------------ *
   *  Lifecycle
   * ------------------------------------------------------------------ */
  function startTimer() {
    if (S.timer != null) return;
    S.timer = setInterval(function () {
      if (!S || S.ctx.state !== 'running') return;
      pump();
      // game stopped calling frame() (pause screen): don't leave things droning
      if (S.lastFrame >= 0 && now() - S.lastFrame > 0.3) { S.lastFrame = -1; hushTextures(); }
    }, TICK_MS);
  }

  function resume() {
    if (!S || !S.ctx.resume || (typeof document !== 'undefined' && document.hidden)) return;
    // covers 'suspended' and iOS Safari's 'interrupted'
    if (S.ctx.state !== 'running' && S.ctx.state !== 'closed') {
      var p = S.ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
  }

  function hookPage() {
    if (hiddenHooked || typeof document === 'undefined') return;
    hiddenHooked = true;
    document.addEventListener('visibilitychange', function () {
      if (!S || S.testTime != null) return;
      if (document.hidden) {
        hushTextures();
        var p = S.ctx.suspend();
        if (p && p.catch) p.catch(function () {});
      } else {
        resume();
      }
    });
  }

  var Sound = (MH.Sound = {
    muted: false,

    // position in beats (fraction = phase), so the picture can nod along; null when silent
    beat: function () {
      if (!S || S.ctx.state !== 'running' || !(S.beatTime > 0)) return null;
      var b = (now() - S.beatTime) / BEAT;
      return b - Math.floor(b);
    },

    unlock: function () {
      try {
        if (!S || S.ctx.state === 'closed') {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          build(new AC({ latencyHint: 'interactive' }));
          hookPage();
          startTimer();
          if (wantMusic !== 'off') setState(wantMusic);
        }
        resume();
        // iOS wants a sound started inside the gesture
        if (!S.primed) {
          var src = S.ctx.createBufferSource();
          src.buffer = S.ctx.createBuffer(1, 1, S.ctx.sampleRate);
          src.connect(S.ctx.destination);
          src.start(0);
          S.primed = true;
        }
      } catch (e) {
        if (window.console) console.warn('MH.Sound unlock failed', e);
      }
    },

    setMuted: function (b) {
      muted = Sound.muted = !!b;
      if (S) ramp(S.master.gain, muted ? 0 : 1, now(), 0.02);
    },

    music: function (state) {
      if (!/^(title|play|result|finale|off)$/.test(state)) return;
      wantMusic = state;
      if (S) setState(state);
    },

    frame: function (dt, rooms, hand) {
      if (!S || (S.testTime == null && S.ctx.state !== 'running')) return;
      var list = Array.isArray(rooms) ? rooms : [];
      S.lastFrame = now();
      updateStems(list);
      updateTextures(+dt || 0.016, list, hand);
      if (S.testTime == null) pump();
    },

    event: function (name, opts) {
      if (!S || (S.testTime == null && S.ctx.state !== 'running')) return;
      fireEvent(name, opts);
    },

    /*
     * Testing: build the graph on a given (Offline)AudioContext with a manual clock.
     * Returns { time(t), schedule(until), log, stats() }.
     */
    _test: function (ctx, options) {
      options = options || {};
      if (S && S.timer != null) clearInterval(S.timer);
      build(ctx);
      S.testTime = 0;
      if (options.log) S.log = [];
      if (options.seed) S.seed = options.seed;
      var mine = S;
      return {
        time: function (t) { mine.testTime = t; },
        schedule: function (until) { pump(until); },
        setPass: function (pass) { mine.step = pass * 16 * 8; },
        log: mine.log,
        stats: function () { return Sound._stats(); }
      };
    },

    _stats: function () {
      if (!S) return { nodes: 0, textures: 0, voices: 0 };
      var t = S.ctx.currentTime;
      var live = function (e) { return e > t; };
      return {
        nodes: S.liveNodes,
        textures: Object.keys(S.textures).length,
        voices: S.musicEnds.filter(live).length + S.sfxEnds.filter(live).length,
        state: S.ctx.state,
        dropped: S.dropped
      };
    },

    _tune: { bpm: BPM, beat: BEAT, bar: BAR, swing: SWING, chords: CHORDS, form: FORM, vamp: VAMP, melody: MELODY }
  });
})();
