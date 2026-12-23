// Small maths, randomness and spring helpers shared by everything.
window.MH = window.MH || {};
(function (MH) {
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const inv = (a, b, x) => clamp((x - a) / (b - a));
  const smooth = (a, b, x) => { const t = inv(a, b, x); return t * t * (3 - 2 * t); };
  // Frame-rate independent easing towards a target (delta time form).
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const hyp = Math.hypot;
  const outBack = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const inOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Seeded generator (mulberry32) so a building is the same building every time.
  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (a, b) => a + (b - a) * f();
    f.int = (a, b) => Math.floor(f.range(a, b + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.chance = p => f() < p;
    f.shuffle = arr => { const r = arr.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
    return f;
  }
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  // Smooth 1D noise, used for shake and idle drift instead of raw random values.
  const n1 = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
  const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(n1(i), n1(i + 1), u) * 2 - 1; };

  // Damped spring: follow-through on cuffs, ears, tails, jowls.
  class Spring {
    constructor(x = 0, k = 180, c = 14) { this.x = x; this.v = 0; this.k = k; this.c = c; this.to = x; }
    step(dt, to = this.to) { this.to = to; this.v += ((to - this.x) * this.k - this.v * this.c) * dt; this.x += this.v * dt; return this.x; }
    kick(v) { this.v += v; }
  }

  const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mixCache = new Map();
  function mix(a, b, t) {
    const q = Math.round(clamp(t) * 32), key = a + b + q;
    let v = mixCache.get(key);
    if (!v) { const A = hex(a), B = hex(b), f = q / 32; v = '#' + A.map((x, i) => Math.round(lerp(x, B[i], f)).toString(16).padStart(2, '0')).join(''); mixCache.set(key, v); }
    return v;
  }
  const rgba = (c, a) => { const h = hex(c); return `rgba(${h[0]},${h[1]},${h[2]},${a})`; };

  Object.assign(MH, { TAU, clamp, lerp, inv, smooth, damp, hyp, outBack, outCubic, inOut, rng, hash, noise, Spring, mix, rgba, hex });
})(window.MH);
