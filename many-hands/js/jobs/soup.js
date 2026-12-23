// SOUP. Wants: stirring round and round. Hates: being ignored (it climbs out of the pot), frantic speed (it slops).
// The surface is a small stable-fluids simulation; sour cream is the dye, so progress is simply how pink it is.
(function (MH) {
  const { clamp, lerp, damp, TAU, mix } = MH, K = MH.Kit;
  const N = 34, D = 84, CX = 50, CY = 60, RX = 40, RY = 28;
  class Fluid {
    constructor() {
      const n = N * N; this.u = new Float32Array(n); this.v = new Float32Array(n); this.u0 = new Float32Array(n); this.v0 = new Float32Array(n); this.p = new Float32Array(n); this.q = new Float32Array(n); this.div = new Float32Array(n);
      this.d = new Float32Array(D * D); this.d0 = new Float32Array(D * D); this.mask = new Uint8Array(n);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) / N * 2 - 1, y = (j + .5) / N * 2 - 1; this.mask[j * N + i] = x * x + y * y < .98 && i > 0 && j > 0 && i < N - 1 && j < N - 1 ? 1 : 0; }
      this.cv = K.sheet(D, D); this.cx = this.cv.getContext('2d'); this.img = this.cx.createImageData(D, D);
    }
    dollop(x, y, r, a) { for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const dx = (i + .5) / D * 2 - 1 - x, dy = (j + .5) / D * 2 - 1 - y, f = 1 - Math.hypot(dx, dy) / r; if (f > 0) this.d[j * D + i] = Math.max(this.d[j * D + i], a * Math.min(1, f * 4)); } }
    push(x, y, fx, fy, r) { for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const dx = (i + .5) / N * 2 - 1 - x, dy = (j + .5) / N * 2 - 1 - y, w = Math.exp(-(dx * dx + dy * dy) / (r * r)); if (w > .02) { const k = j * N + i; this.u[k] = lerp(this.u[k], fx, w); this.v[k] = lerp(this.v[k], fy, w); } } }
    samp(a, n, x, y) { x = clamp(x, .5, n - 1.5); y = clamp(y, .5, n - 1.5); const i = x | 0, j = y | 0, f = x - i, g = y - j, k = j * n + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + n] * (1 - f) + a[k + n + 1] * f) * g; }
    step(dt, diff) {
      const { u, v, u0, v0, p, div, mask } = this, s = dt * N / 2, fr = Math.exp(-dt * .55);
      u0.set(u); v0.set(v);
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!mask[k]) { u[k] = v[k] = 0; continue; } const x = i - s * u0[k], y = j - s * v0[k]; u[k] = this.samp(u0, N, x, y) * fr; v[k] = this.samp(v0, N, x, y) * fr; }
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; div[k] = mask[k] ? .5 * (u[k + 1] - u[k - 1] + v[k + N] - v[k - N]) : 0; p[k] *= .6; }
      for (let it = 0; it < 12; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (mask[k]) p[k] = ((mask[k - 1] ? p[k - 1] : p[k]) + (mask[k + 1] ? p[k + 1] : p[k]) + (mask[k - N] ? p[k - N] : p[k]) + (mask[k + N] ? p[k + N] : p[k]) - div[k]) * .25; }
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (mask[k]) { u[k] -= .5 * (p[k + 1] - p[k - 1]); v[k] -= .5 * (p[k + N] - p[k - N]); } }
      const d = this.d, d0 = this.d0, r = N / D, sd = dt * D / 2; d0.set(d); let mean = 0, c = 0;
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const x = (i + .5) / D * 2 - 1, y = (j + .5) / D * 2 - 1; if (x * x + y * y > 1.02) continue; const k = j * D + i, gx = (i + .5) * r - .5, gy = (j + .5) * r - .5; let q = this.samp(d0, D, i - sd * this.samp(u, N, gx, gy), j - sd * this.samp(v, N, gx, gy)); d[k] = q; mean += q; c++; }
      mean /= c; mean = Math.max(mean, this.goal || 0); if (diff > 0) for (let k = 0; k < d.length; k++) d[k] += (mean - d[k]) * diff; this.mean = mean;
    }
    paint(burn, shine) {
      const px = this.img.data, d = this.d; const A = [140, 14, 58], B = [255, 214, 224];
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
        const k = j * D + i, q = Math.min(1, d[k] * 1.08), e = (d[k] - (d[Math.max(0, k - D - 1)] || 0)) * 120, o = k * 4, f = q * q * (3 - 2 * q), b = 1 - burn * .82;
        px[o] = (A[0] + (B[0] - A[0]) * f + e) * b; px[o + 1] = (A[1] + (B[1] - A[1]) * f + e) * b; px[o + 2] = (A[2] + (B[2] - A[2]) * f + e) * b; px[o + 3] = 255;
      }
      this.cx.putImageData(this.img, 0, 0);
    }
  }
  const LOOKS = [
    { dress: '#7a4fa0', shawl: '#f2efe6', h: ['#b9b4c4', '#cfcbd8', '#c2bdce'], skin: '#f3b795', sh: '#d98c70', specs: '#8c2338', brow: '#8f8a9c', nose: '#e79a7d', wall: ['#2e6f86', 'tile', '#3f8aa0', '#e9f3f1'], shelf: '#1d4a5c', pot: ['#e4503a', '#a8322a', '#8d2b24', '#f58a6c'] },
    { dress: '#2f7d6b', shawl: '#f6dcc3', h: ['#2c2130', '#443546', '#382b3a'], skin: '#b87a56', sh: '#8f573c', specs: '#e9e3da', brow: '#2c2130', nose: '#a3664a', wall: ['#8d5c93', 'tile', '#a87bad', '#f5ebf4'], shelf: '#5c3763', pot: ['#4279bd', '#2a5590', '#214474', '#86aee0'] },
    { dress: '#c2425f', shawl: '#e8f0ec', h: ['#c0552b', '#dd7a48', '#cd673a'], skin: '#f8ccb2', sh: '#dfa184', specs: '#2c4a80', brow: '#a3451f', nose: '#eeb094', wall: ['#7f9a6a', 'tile', '#97b081', '#f6f4e4'], shelf: '#4f6640', pot: ['#e7e1d6', '#b9b1a6', '#4a5568', '#fffdf8'] }
  ];
  class Soup extends MH.Job {
    constructor(o) {
      super('soup', o); this.slosh = 0; this.spillT = 0; this.fr = 0; this.dir = 0; this.held = 0; this.f = new Fluid(); this.f.dollop(-.15, -.1, .4, 1); this.f.dollop(.42, .32, .2, 1); this.heat = 0; this.rev = 0; this.acc = 0; this.rise = 0; this.splats = []; this.stain = 0;
      this.bits = Array.from({ length: 15 }, (_, i) => { const a = this.r() * TAU, q = Math.sqrt(this.r()) * .8; return { x: Math.cos(a) * q, y: Math.sin(a) * q, a: this.r() * TAU, k: i < 4 ? 'egg' : i < 8 ? 'beet' : 'dill' }; });
      this.px = 0; this.py = 0;
    }
    work(dt, h) {
      if (this.state !== 'work') return;
      const x = (h.x - CX) / RX, y = (h.y - CY) / RY, r = Math.hypot(x, y), on = h.down && r < 1.2; this.touch = on ? 1 : 0;
      const w = on && r > .22 ? (x * h.vy / RY - y * h.vx / RX) / Math.max(.18, r * r) / TAU : 0; // revolutions per second, signed
      this.rev = damp(this.rev, clamp(w, -4, 4), 2.7, dt); const q = Math.abs(this.rev);
      if (on && q > .25) { const k = clamp(q / .7, .35, 1.25); this.good(dt, .1 * k, 1.5); this.heat = Math.max(0, this.heat - dt * .55); }
      else if (this.graceT <= 0) this.heat += dt / 11.5 * this.pace * (on && h.speed > 20 ? .35 : 1);
      // Changing direction slops it over the side. One change is a wobble; a scribble is nothing but changes.
      this.fr = damp(this.fr, clamp(w, -4, 4), 9, dt); if (!h.down) this.dir = 0;
      this.spillT -= dt;
      if (on && Math.abs(this.fr) > .4) { const d = Math.sign(this.fr); if (this.dir && d !== this.dir && this.spillT <= 0) { this.spillT = .4; this.slosh = Math.min(this.tame ? .9 : 2, this.slosh + .3); /* the first floor cannot be lost */ this.held = 0; this.why = 'SPILLED'; this.emit('splat', .45); if (this.slosh > .4) this.hurt = 1; for (let i = 0; i < 6; i++) this.slop(x, y, h); } this.dir = d; }
      this.held = this.dir && Math.sign(this.fr) === this.dir ? this.held + dt : 0;
      this.slosh = Math.max(0, this.slosh - dt * (this.held > .6 ? .3 : .08)); // steady stirring is forgiven
      if (on && h.avg > 430) { this.heat += dt * .75; this.why = 'TOO FAST'; if (this.r() < dt * 16) this.slop(x, y, h); }
      this.danger = Math.max(this.heat, this.slosh); if (this.slosh >= 1) { this.why = 'SPILLED'; for (let i = 0; i < 34; i++) this.slop(x, y, h); this.fail('splat'); } else if (this.heat >= 1) { if (!(on && h.avg > 430)) this.why = 'IGNORED'; this.fail('burn'); }
    }
    slop(x, y, h) { this.puffs.add({ x: h.x, y: h.y - 6, vx: h.vx * .25 + (this.r() - .5) * 60, vy: -50 - this.r() * 70, g: 260, r: 1.4 + this.r() * 1.6, c: mix('#a3123f', '#ffc4d2', this.progress), t: .8 }); if (this.splats.length < 34 && this.r() < .4) this.splats.push([8 + this.r() * 84, 4 + this.r() * 34, .8 + this.r() * 2]); }
    onBad() { this.stain = 1; }
    anim(dt, h) {
      this.acc += dt; this.rise = damp(this.rise, this.state === 'bad' ? 1.15 : Math.max(this.heat, this.slosh * .7), 6, dt);
      if (this.acc > 1 / 62) {
        const s = Math.min(.033, this.acc); this.acc = 0; const x = clamp((h.x - CX) / RX, -.86, .86), y = clamp((h.y - CY) / RY, -.86, .86);
        if (this.state !== 'bad') {
          if (this.touch) this.f.push(x, y, clamp(h.vx / RX, -9, 9) * .9, clamp(h.vy / RY, -9, 9) * .9, .2);
          this.f.goal = this.progress * .6; this.f.step(s, this.state === 'done' ? s * 1.2 : this.touch ? s * (.05 + this.progress * .6) : 0);
          for (const b of this.bits) { const i = (b.x + 1) / 2 * N - .5, j = (b.y + 1) / 2 * N - .5, u = this.f.samp(this.f.u, N, i, j), v = this.f.samp(this.f.v, N, i, j); b.x += u * s; b.y += v * s; b.a += (u + v) * s * .8; const r = Math.hypot(b.x, b.y); if (r > .86) { b.x *= .86 / r; b.y *= .86 / r; } }
        }
        this.f.paint(this.state === 'bad' && this.kind !== 'splat' ? Math.min(1, this.endT * 2) : clamp(this.heat - .75) * 1.5);
      }
      const hot = this.heat; if (this.r() < dt * (1.5 + hot * 14)) this.puffs.add({ x: 22 + this.r() * 56, y: 40 - hot * 10, vx: (this.r() - .5) * 6, vy: -10 - hot * 14, r: 2.5, r1: 7 + hot * 5, c: mix('#fff7ef', '#6a5560', clamp(hot * 1.5 - .7)), a: .22 + hot * .25, t: 1.6 });
      if (this.state === 'bad' && this.kind !== 'splat' && this.r() < dt * 9) this.puffs.add({ x: 34 + this.r() * 32, y: 40, vx: (this.r() - .5) * 8, vy: -26, r: 5, r1: 14, c: '#3a3038', a: .5, t: 1.6 });
    }
    paintBack(g) {
      const v = LOOKS[this.look % 3]; K.wall(g, ...v.wall);
      K.rect(g, 4, 9, 92, 2, v.shelf); for (const [x, c, k] of [[12, '#d9e0e2', 0], [22, '#c98d5a', 1], [79, '#d9e0e2', 2], [90, '#d9554a', 1]]) { K.rect(g, x - .5, 10, 1.2, 11, '#c5ced0'); k === 0 ? K.ell(g, x, 25, 4.6, 5.4, c) : k === 1 ? K.rr(g, x - 3, 20, 6, 10, 2.6, c) : (K.ell(g, x, 24, 4, 4, c), K.ell(g, x, 24, 2.4, 2.4, v.shelf)); }
      K.rect(g, -4, 98, 108, 16, '#e8ecea'); K.rect(g, -4, 98, 108, 2, '#ffffff'); for (const x of [16, 32, 68, 84]) { K.ell(g, x, 106, 3.4, 3.4, '#2b2030'); K.rect(g, x - .5, 103, 1, 3, '#fff'); }
    }
    draw(g) {
      const V = LOOKS[this.look % 3], P = V.pot, m = K.mood(this), ok = this.state === 'done', bad = this.state === 'bad', t = this.t, R = this.rise * 15, bob = Math.sin(t * 2) * .5 - this.happy * 1.2;
      for (const s of this.splats) K.ell(g, s[0], s[1], s[2], s[2] * 1.2, '#b0204c');
      // the cook, who has opinions
      g.save(); g.translate(50, 17 + bob); g.rotate(bad ? .06 : Math.sin(t * 1.1) * .02);
      K.blob(g, [-30, 40, -26, 20, -10, 13, 10, 13, 26, 20, 30, 40], V.dress); K.blob(g, [-12, 40, -9, 15, 0, 17, 9, 15, 12, 40], V.shawl);
      K.blob(g, [-15, 0, -16, -10, -8, -17, 2, -18, 12, -14, 16.5, -5, 14, 5, -13, 6], V.h[0]); for (let i = 0; i < 7; i++) K.ell(g, -14 + i * 4.7, -11 - Math.sin(i / 6 * 3.14) * 6, 4.4, 4.2, i % 2 ? V.h[1] : V.h[2]);
      K.lit(g, () => K.blob(g, [-11.5, -5, -8, -11, 0, -12, 8, -11, 11.5, -5, 11, 5, 6, 12, 0, 13.6, -6, 12, -11, 5]), V.skin, V.sh, -2, -1);
      const skin = V.skin; K.eyes(g, 0, -2, 5.2, 3.2, { ...m, skin, lx: clamp((this.gx - 50) / 34, -1, 1), ly: ok ? 0 : 1, lid: bad ? .55 : ok ? 1 : m.lid });
      for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 5.2, -2, 4.7, 0, TAU); g.lineWidth = 1.25; g.strokeStyle = V.specs; g.stroke(); } K.line(g, [-.8, -2.4, .8, -2.4], 1.1, V.specs);
      K.brows(g, 0, -6.4, 5.2, 5.4, bad ? -.9 : m.tilt - .25, m.lift, 1, V.brow); K.blob(g, [-2, 3, 0, -.4, 2, 3, 0, 4.8], V.nose); K.mouth(g, 0, 8.4, 6.5, bad ? -1 : m.mood, bad ? 0 : ok ? .35 : m.open * .7); if (ok) for (const s of [-1, 1]) K.ell(g, s * 8, 4, 2.4, 1.7, 'rgba(232,90,90,.45)');
      g.restore();
      // pot
      K.rr(g, 3, 62, 10, 9, 4, P[2]); K.rr(g, 87, 62, 10, 9, 4, P[2]);
      const pot = () => { g.beginPath(); g.moveTo(CX - RX - 3, CY); g.quadraticCurveTo(CX - RX - 2, 97, CX - 26, 99); g.lineTo(CX + 26, 99); g.quadraticCurveTo(CX + RX + 2, 97, CX + RX + 3, CY); g.closePath(); };
      K.lit(g, pot, P[0], P[1], -7, 0); K.ell(g, CX, CY, RX + 4, RY + 3.4, P[2]); K.ell(g, CX - .6, CY - .8, RX + 3, RY + 2.4, P[3]); K.ell(g, CX, CY, RX + .6, RY + .6, '#6d1a20');
      if (R > .6) { const c = mix('#a3123f', '#f19ab0', this.progress); // climbing out of the pot
        K.ell(g, CX, CY - R * .35, RX + 1 + R * .25, RY + 1, c); for (let i = 0; i < 7; i++) { const x = 16 + i * 11.4, l = clamp(this.rise * 1.7 - .55 - ((i * 37) % 10) / 22) * 34; if (l > 0) { const y = CY + RY * Math.sqrt(Math.max(0, 1 - Math.pow((x - 50) / 43, 2))) ; K.line(g, [x, y - 4, x, y + l], 6 - (i % 3), c); } } }
      const sy = CY - R * .5; g.save(); K.ell(g, CX, sy, RX, RY); g.clip(); g.imageSmoothingEnabled = true; g.drawImage(this.f.cv, CX - RX, sy - RY, RX * 2, RY * 2);
      g.globalAlpha = .28; K.ell(g, CX - 13, sy - 16, 20, 4, '#fff', -.2); g.globalAlpha = 1;
      for (const b of this.bits) { const x = CX + b.x * RX, y = sy + b.y * RY; if (b.k === 'egg') { K.ell(g, x, y, 5, 3.8, '#fffaf0', b.a); K.ell(g, x, y, 2.6, 2.1, '#f39a2b', b.a); } else if (b.k === 'beet') { g.save(); g.translate(x, y); g.rotate(b.a); K.rect(g, -2.2, -1.7, 4.4, 3.4, '#7a0d33'); K.rect(g, -2.2, -1.7, 3.2, 2.2, '#c22a5c'); g.restore(); } else K.line(g, [x - Math.cos(b.a) * 1.8, y - Math.sin(b.a) * 1.4, x + Math.cos(b.a) * 1.8, y + Math.sin(b.a) * 1.4], .9, '#5f9e3a'); }
      if (this.heat > .2 || bad) for (let i = 0; i < 9; i++) { const f = (t * (1.2 + this.heat * 2) + i * .31) % 1; g.globalAlpha = clamp(this.heat * 1.6) * (1 - f); g.beginPath(); g.arc(18 + (i * 29) % 66, sy - 13 + (i * 17) % 30, 1 + f * 4, 0, TAU); g.lineWidth = .8; g.strokeStyle = '#ffd3dd'; g.stroke(); } g.globalAlpha = 1;
      g.restore();
      this.puffs.draw(g);
      this.hand(g, (g, L) => { // spoon tip is the contact point
        const x = (this.gx - CX) / RX, y = (this.gy - CY) / RY, r = Math.hypot(x, y); if (r > .84 && this.state === 'work') g.translate(-(x - x / r * .84) * RX, -(y - y / r * .84) * RY);
        g.save(); g.rotate(.62); K.line(g, [0, 0, 0, -34], 3.4, '#8a5a2c'); K.line(g, [-.5, 0, -.5, -34], 2, '#c98d5a'); g.globalAlpha = L > .5 ? 1 : .55; K.ell(g, 0, 1, 4.4, 5.6, '#b0763f'); g.globalAlpha = 1; g.translate(0, -26); g.rotate(-.35); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: -1.25 }); g.restore();
      }, 5);
    }
  }
  MH.JOBS.soup = Soup;
})(window.MH);
