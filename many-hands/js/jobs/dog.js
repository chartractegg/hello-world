// DOG. Wants: one sharp yank to the left, then slack. Ignores: anything continuous. Neglected, it eats the sofa;
// what is left of the sofa is the timer.
(function (MH) {
  const { clamp, lerp, damp, Spring, TAU } = MH, K = MH.Kit;
  const BITES = 6;
  const LOOKS = [
    { W: '#fffaf2', S: '#d9cfd2', P: '#a5653f', sofa: ['#3f7a9e', '#2f5d7c', '#4d8fb6', '#24485f'], wall: ['#7fb7a6', 'stripe', '#6da795', '#e3efe0'] },
    { W: '#3b3543', S: '#28232f', P: '#c07f48', muzzle: 1, sofa: ['#6f9a5c', '#527743', '#86b172', '#3f5c33'], wall: ['#e3a58f', 'dots', '#eab9a6', '#fff0e2'] },
    { W: '#d99a62', S: '#b27443', P: '#fff3e2', sofa: ['#8b5f9e', '#6a447b', '#a279b4', '#4f305d'], wall: ['#5b8fb3', 'arch', '#6fa1c4', '#d2e6f0'] }
  ];
  class Dog extends MH.Job {
    constructor(o) { super('dog', o); this.bored = 0; this.eaten = 0; this.run = 0; this.cd = 0; this.x = new Spring(0, 46, 7); this.head = new Spring(0, 130, 9); this.wag = 0; this.fresh = 1; this.tugs = 0; this.chomp = 0; this.rope = null; }
    work(dt, h) {
      if (this.state !== 'work') return;
      this.touch = h.down ? 1 : 0; this.cd -= dt;
      const yank = h.down && h.vx < -330 && Math.abs(h.vy) < -h.vx * .95;
      if (yank) this.run += -h.vx * dt; else { if (h.speed < 210 || !h.down) this.run = 0; }
      // a yank only counts out of slack: scribbling keeps the average high and gets nothing
      this.slack = damp(this.slack ?? 0, h.speed, 5, dt); if (h.speed < 200) this.fresh = Math.min(1, this.fresh + dt * 4); else if (!yank) this.fresh = Math.max(0, this.fresh - dt * 3);
      if (yank && this.run > 15 && this.cd <= 0 && this.fresh > .55) {
        this.cd = .55; this.fresh = 0; this.run = 0; this.tugs++; this.x.kick(-190); this.head.kick(-9); this.emit('tug'); this.wag = 1; this.bored = Math.max(0, this.bored - .34); this.progress += .115 * this.boost / this.need; this.content = Math.max(this.content, 2.7); this.started = true;
        for (let i = 0; i < 6; i++) this.puffs.add({ x: 66 + this.r() * 22, y: 101, vx: 20 + this.r() * 40, vy: -16 - this.r() * 20, g: 90, r: 1.6, r1: 4, c: '#e9d9c0', a: .7, t: .5 });
        if (this.progress >= 1) { this.finish(); return; }
      }
      if (this.graceT <= 0 && this.content <= 0) this.bored += dt / 15 * this.pace;
      const n = Math.min(BITES, Math.floor(this.bored * BITES + .02)); if (n > this.eaten) { this.eaten = n; this.chomp = 1; this.emit('rip', .5); for (let i = 0; i < 12; i++) this.puffs.add({ x: 96 - n * 14 + (this.r() - .5) * 10, y: 50 + this.r() * 20, vx: (this.r() - .5) * 60, vy: -30 - this.r() * 40, g: 60, drag: 1.4, r: 1.4 + this.r() * 2, c: '#fffaf0', t: 1.4 }); }
      this.danger = this.bored; if (this.bored >= 1) { this.why = 'IGNORED'; this.eaten = BITES; this.fail('rip'); }
    }
    anim(dt, h) { this.x.step(dt, this.state === 'work' && h.down ? clamp((h.x - 60) * .1, -5, 2) : 0); this.head.step(dt, 0); this.wag = Math.max(this.state === 'done' ? .4 : 0, this.wag - dt * .6); this.chomp = Math.max(0, this.chomp - dt * 2.4); }
    paintBack(g) {
      const V = LOOKS[this.look % 3]; K.wall(g, ...V.wall);
      K.rr(g, 10, 7, 20, 25, 1, '#8a5a2c'); K.rect(g, 12, 9, 16, 21, '#f3d9b0'); K.blob(g, [14, 30, 15, 21, 20, 14, 25, 21, 26, 30], V.W); K.ell(g, 20, 18, 4, 5, V.W); K.ell(g, 18.4, 17, .8, .8, K.INK); K.ell(g, 21.4, 17, .8, .8, K.INK); K.ell(g, 20, 20, 1.2, .9, K.INK); // portrait of the dog
      K.line(g, [84, 40, 84, 14], 1.4, '#6b4a3a'); K.poly(g, [76, 24, 92, 24, 88, 9, 80, 9], '#f7e2a8');
      K.rect(g, -4, 92, 108, 22, '#b06a4a'); K.rect(g, -4, 92, 108, 1.6, '#d08a64'); K.ell(g, 50, 104, 48, 7, '#8f3f55'); K.ell(g, 50, 103.6, 43, 5.6, '#b85a70');
    }
    draw(g) {
      const V = LOOKS[this.look % 3], F = V.sofa, m = K.mood(this), ok = this.state === 'done', bad = this.state === 'bad', t = this.t;
      // sofa, bitten from the right
      const cut = 97 - this.eaten * 15.2;
      if (this.eaten < BITES) { g.save(); g.beginPath(); g.moveTo(-4, 20); g.lineTo(cut + 3, 20); if (this.eaten) for (let i = 0; i < 6; i++) { const y = 30 + i * 12; g.quadraticCurveTo(cut - 9, y + 1, cut + 3 - (i % 2) * 3, y + 6); } else g.lineTo(cut + 8, 100); g.lineTo(-4, 100); g.closePath(); g.clip();
        K.rr(g, 4, 40, 92, 44, 8, F[1]); K.rr(g, 4, 40, 90, 40, 8, F[0]); for (const x of [34, 64]) K.line(g, [x, 44, x, 66], 1, F[1]); for (let i = 0; i < 3; i++) for (const y of [50, 60]) K.ell(g, 19 + i * 30, y, 1.2, 1.2, F[3]); K.rr(g, 6, 66, 88, 20, 5, F[2]); K.rect(g, 6, 80, 88, 7, F[1]); K.rr(g, 0, 52, 14, 36, 6, F[2]); K.rr(g, 86, 52, 14, 36, 6, F[1]); K.rect(g, 6, 88, 4, 8, '#5a3324'); K.rect(g, 90, 88, 4, 8, '#5a3324'); g.restore();
        if (this.eaten) for (let i = 0; i < 9; i++) K.ell(g, cut - 1 + Math.sin(i * 2.4) * 3, 42 + i * 5, 3 + (i % 3), 2.8, '#fffaf0'); } else { K.rect(g, 6, 88, 4, 8, '#5a3324'); for (let i = 0; i < 16; i++) K.ell(g, 10 + (i * 37) % 80, 92 + (i * 13) % 12, 3 + i % 4, 2.4, '#fffaf0'); }
      // the dog: an egg with opinions
      const X = this.x.x, br = Math.sin(t * (this.wag > .1 ? 9 : 3)) * .5, sit = ok || bad ? 1 : 0, lean = sit ? 0 : .13 + clamp(-X * .012, -.1, .16);
      g.globalAlpha = .28; K.ell(g, 72 + X, 102, 24, 3.4, '#1d1230'); g.globalAlpha = 1;
      const { W, S, P } = V; g.save(); g.translate(76 + X, 80); g.rotate(ok ? 0 : lean);
      const wg = Math.sin(t * 22) * this.wag * 7; K.line(g, [16, -6, 23, -12, 27 + wg * .3, -20 + wg], 3.6, S); K.line(g, [15.6, -6.6, 22.4, -12.6, 26.4 + wg * .3, -20.6 + wg], 2.2, W);
      for (const [lx, c] of [[13, S], [-9, S], [9, W], [-13, W]]) K.line(g, ok ? [lx, 6, lx + 4, 17, lx - 7, 20] : [lx, 4, lx + (lx < 0 ? -2.4 : 2), 14, lx - 2.6, 21.6], 6.6, c);
      K.lit(g, () => K.blob(g, [-20, 0, -17, -12, -4, -15 - br, 10, -14, 20, -5, 19, 7, 8, 12, -8, 13, -18, 8]), W, S, -2, -4); K.blob(g, [4, -14, 12, -13.4, 18, -6, 14, 0, 6, -3], P); K.line(g, [-17.6, -10, -21, 2], 4, '#d9362f');  K.ell(g, -20.6, 3.6, 2, 2, '#ffd23c');
      // head
      g.save(); g.translate(-21, -11); g.rotate(this.head.x * .3 - lean * .6 + (bad ? 0 : Math.sin(t * 16) * .03 * (this.touch && !ok)) - this.chomp * .4); const sad = clamp(this.bored * 1.2);
      K.poly(g, [3, -8, 9, -20 + sad * 7, 11, -7], S); K.poly(g, [5, -8.6, 9, -17 + sad * 6, 9.8, -7.6], '#f0a3a8');
      K.lit(g, () => K.blob(g, [11, -3, 8, -11, -2, -12, -13, -5, -18, 3, -16, 8, -6, 10, 6, 9, 11, 4]), W, S, -1, -3); K.blob(g, [8, -11, 0, -12, -5, -8, -2, -3, 5, -3, 10, -6], P); K.poly(g, [-3, -9, 0, -21 + sad * 8, 5, -10], W); K.poly(g, [-1, -10, .6, -18 + sad * 7, 3, -10.6], '#f0a3a8');
      if (V.muzzle) K.blob(g, [-17.6, 2.6, -15.6, 7.8, -6, 9.4, -3, 5, -8, .6, -14, -1.6], P);
      K.ell(g, -17.4, 1.4, 2.4, 2, K.INK); const ex = -2.6, ey = -4.8; if (ok) K.brush(g, ex - 2, ey, ex, ey - 2, ex + 2, ey, .5, K.INK); else { K.ell(g, ex, ey, 2.5, 2.6, '#fff'); K.ell(g, ex + clamp((this.gx - 50) / 40, -1, 1) - .3, ey + clamp((this.gy - 60) / 50, -.8, .8), 1.5, 1.6, K.INK); K.ell(g, ex - .5, ey - .8, .5, .5, '#fff'); if (sad > .3 && !bad) K.brush(g, ex - 2.6, ey - 3.4, ex, ey - 4.6, ex + 2.4, ey - 5.2, .6, K.INK); }
      if (ok || bad) { K.mouth(g, -9, 4.6, 8, .8, ok ? .4 : .2, { noTeeth: true }); if (ok) K.blob(g, [-10, 6, -7, 6, -6.4, 14 + br * 2, -9, 15 + br * 2, -10.6, 13], '#e8697a'); if (bad) K.ell(g, -14, 9, 3.4, 2.6, '#fffaf0'); } else K.brush(g, -16.4, 5, -9, 8.6, -2, 5.4, .7, K.INK);
      g.restore(); g.restore();
      // rope: a hanging chain between jaw and glove
      if (this.gone < .5 && this.state !== 'bad') { const ax = 43 + X * 1.05, ay = 74.6, bx = this.gx, by = this.gy - this.lift * 6, d = Math.hypot(bx - ax, by - ay), sag = Math.max(0, 30 - d * .62), cx = (ax + bx) / 2, cy = (ay + by) / 2 + sag; K.line(g, [ax, ay, cx, cy, bx, by], 5.2, '#8f2a30'); K.line(g, [ax, ay, cx, cy, bx, by], 4, '#e2453c'); g.setLineDash([2.4, 3]); K.line(g, [ax, ay, cx, cy, bx, by], 4, '#fff3e0', 'butt'); g.setLineDash([]); K.ell(g, ax + 1, ay, 3.6, 3.6, '#e2453c'); }
      this.puffs.draw(g);
      this.hand(g, () => { g.rotate(1.15); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: .25 }, g => { K.line(g, [-1, -11, -1, 10], 5, '#e2453c'); K.ell(g, -1, 11, 3.6, 3.6, '#e2453c'); }); }, 9);
    }
  }
  MH.JOBS.dog = Dog;
})(window.MH);
