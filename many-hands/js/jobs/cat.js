// CAT. Wants: slow, along the fur (left to right). Hates: speed, going against the fur, being ignored.
// The tail is the mood meter; the mug is the clock.
(function (MH) {
  const { clamp, lerp, damp, smooth, Spring, mix, TAU } = MH, K = MH.Kit;
  const LOOKS = [
    { FUR: '#3d4468', FUR2: '#2b3052', FUR3: '#59628c', HI: '#7f89b5', WHITE: '#f6f1ee', EYE: '#b9e04c', MUG: '#2f7fb8', wall: ['#e2705a', 'flower', '#ee9b7f', '#fbd9b0'] },
    { FUR: '#dd8242', FUR2: '#b25a26', FUR3: '#f0a866', HI: '#f9cf9c', WHITE: '#fff1df', EYE: '#8fd0c4', MUG: '#d6536a', wall: ['#2f7480', 'arch', '#3d8b95', '#9fd0d0'] },
    { FUR: '#b3afbf', FUR2: '#858094', FUR3: '#cfccd8', HI: '#ebe9f0', WHITE: '#fdfbff', EYE: '#6fb7e8', MUG: '#1f7f86', wall: ['#5f4a86', 'dots', '#7a63a6', '#c9b6e6'] },
    { FUR: '#2e2a38', FUR2: '#1b1823', FUR3: '#4b4559', HI: '#6e6783', WHITE: '#575066', EYE: '#d3e84f', MUG: '#e07a3f', wall: ['#eeb9bd', 'stripe', '#e6a3aa', '#fbe3df'] }
  ];
  class Cat extends MH.Job {
    constructor(o) {
      super('cat', o); this.bored = 0; this.cross = 0; this.mug = 0; this.paw = 0; this.mugFall = 0; this.arch = new Spring(0, 90, 11); this.hx = new Spring(0, 60, 10); this.hy = new Spring(0, 60, 10);
      // fur: strands comb down when stroked along, stand up when rubbed the wrong way
      this.hair = []; for (let i = 0; i < 330; i++) { const u = this.r(), v = this.r(), x = 33 + u * 53, top = this.topAt(x), y = lerp(top + 1.5, 99, Math.pow(v, .8)); this.hair.push({ x, y, l: 3.4 + this.r() * 3.2, a: .12 + (v - .4) * .5 + (this.r() - .5) * .35, up: 0, s: this.r() < .3 ? 2 : this.r() < .5 ? 1 : 0 }); }
    }
    topAt(x) { const u = clamp((x - 28) / 60); return 100 - 27 * Math.sin(Math.PI * Math.pow(u, .85) * .93 + .2) ; }
    on(h) { return h.x > 27 && h.x < 92 && h.y > this.topAt(h.x) - 5; }
    work(dt, h) {
      if (this.state !== 'work') return;
      const on = h.down && this.on(h); this.touch = on ? 1 : 0;
      if (on) {
        const with_ = h.vx > 22 && h.speed < 290 && Math.abs(h.vy) < h.vx * 1.7, against = h.vx < -85 && Math.abs(h.vy) < -h.vx, fast = h.speed > 340;
        if (with_) { this.good(dt, .19, 1.8); this.bored = Math.max(0, this.bored - dt * .5); this.cross = Math.max(0, this.cross - dt * .35); this.arch.to = 5; }
        if (this.held('w1', against, .3, dt)) { this.cross += dt * .9 * clamp(-h.vx / 170, .5, 1.6); this.why = 'WRONG WAY'; }
        if (this.held('w2', fast, .2, dt)) { this.cross += dt * .9; this.why = 'TOO FAST'; }
        if (!with_) this.arch.to = 1;
        for (const s of this.hair) { const d = Math.abs(s.x - h.x) + Math.abs(s.y - h.y) * .8; if (d < 15) s.up = damp(s.up, against ? 1 : with_ ? -.25 : s.up, 14, dt); }
      } else { this.arch.to = 0; this.cross = Math.max(0, this.cross - dt * .12); }
      if (this.content <= 0 && this.graceT <= 0) this.bored += dt / 15 * this.pace;
      const notch = Math.min(5, Math.floor(this.bored * 6)); if (notch > this.mug) { this.mug = notch; this.paw = 1; this.emit('meow', .4); }
      if (notch < this.mug - 1) this.mug = notch + 1;
      this.danger = Math.max(this.bored, this.cross);
      if (this.cross >= 1) this.fail('scratch'); else if (this.bored >= 1) { this.why = 'IGNORED'; this.fail('mug'); }
    }
    onBad(k) { if (k === 'mug') { this.paw = 1.4; } this.hair.forEach(s => s.up = .9); }
    anim(dt, h) {
      const bad = this.state === 'bad', ok = this.state === 'done';
      this.arch.step(dt, ok ? -3 : this.arch.to); this.paw = Math.max(0, this.paw - dt * 1.7);
      this.hx.step(dt, this.happy * 2 + (this.touch ? clamp((h.x - 50) * .03, -1, 2) : 0)); this.hy.step(dt, -this.happy * 3);
      if (this.kind === 'mug') { const o = this.mugFall; this.mugFall += dt * 1.6; if (o < 1 && this.mugFall >= 1) { this.emit('mug'); for (let i = 0; i < 16; i++) this.puffs.add({ x: 6 + this.r() * 8, y: 108, vx: (this.r() - .5) * 90, vy: -60 - this.r() * 110, g: 260, r: 1 + this.r() * 2, c: i % 3 ? '#f2efe6' : '#b5542f', k: i % 3 ? 'chip' : 'dot', w: 9, t: 1.1 }); } }
      if (this.content > .4 && this.r() < dt * 1.6) this.puffs.add({ x: 28, y: 62, vx: 5, vy: -9, r: 1.6, r1: 2.4, c: '#ff7d9c', k: 'heart', t: 1.1 });
      if (ok && this.r() < dt * 1.2) this.puffs.add({ x: 26, y: 66, vx: 7, vy: -9, r: 1.6, r1: 3, c: '#fffdf6', k: 'zzz', t: 1.8 });
    }
    paintBack(g) {
      const v = this.look % 4; K.wall(g, ...LOOKS[v].wall);
      // framed holiday picture, shelf radiator, table
      K.rr(g, 60, 9, 29, 23, 1, '#6e2f36'); K.rect(g, 62.5, 11.5, 24, 18, ['#8fd3e8', '#f3e2c0', '#bfe3d6', '#fff3dc'][v]);
      if (v === 0) { K.poly(g, [62.5, 29.5, 71, 17, 77, 25, 81, 20, 86.5, 29.5], '#4a6fa5'); K.ell(g, 81, 15.5, 2.2, 2.2, '#fff6cf'); }
      else if (v === 1) { K.blob(g, [66, 20.5, 72, 16, 79, 18, 82.5, 15.5, 82.5, 25.5, 79, 23, 72, 25], '#e2614f'); K.ell(g, 70, 19.6, 1, 1, K.INK); } // a fish. He looks at it a lot
      else if (v === 2) { K.rect(g, 62.5, 24, 24, 5.5, '#3f7fb5'); K.poly(g, [67, 23, 82, 23, 79, 26.4, 70, 26.4], '#8a3f2c'); K.poly(g, [74.6, 13, 74.6, 22, 81, 22], '#fffdf6'); K.poly(g, [73.6, 15, 73.6, 22, 68.6, 22], '#e8697a'); }
      else { K.ell(g, 74.5, 22, 5.6, 5, '#2e2a38'); K.poly(g, [69.6, 20, 69.6, 13.6, 73.6, 17.6], '#2e2a38'); K.poly(g, [79.4, 20, 79.4, 13.6, 75.4, 17.6], '#2e2a38'); for (const e of [72.4, 76.6]) K.ell(g, e, 21, 1.1, 1.3, '#d3e84f'); } // himself
      K.rect(g, 14, 100, 90, 14, '#7a3b2c'); K.rect(g, 14, 99.4, 90, 2.4, '#b9674a'); K.poly(g, [14, 100, 18, 100, 18, 114, 14, 114], '#5a2820');
      g.globalAlpha = .25; K.ell(g, 60, 101, 32, 2.4, '#1d1230'); g.globalAlpha = 1;
    }
    draw(g) {
      const { FUR, FUR2, FUR3, HI, WHITE, EYE, MUG } = LOOKS[this.look % 4], t = this.t, bad = this.state === 'bad', ok = this.state === 'done', m = K.mood(this, this.h || {}), lash = Math.max(this.cross, this.bored * .7), A = this.arch.x, br = Math.sin(t * (ok ? 1.6 : 2.4)) * .7;
      // tail: flat when pleased, hooked, then lashing
      const w = Math.sin(t * lerp(1.6, 11, lash)) * lerp(4, 11, lash), th = lerp(8.2, 11.5, bad ? 1 : this.cross);
      const tail = [84, 94, 99 + w * .2, 95, 97 + w * .4, ok ? 97 : 78, 88 + w, (ok ? 99 : 68) - lash * 9];
      K.line(g, tail, th + 1, FUR2); K.line(g, tail.map((v, i) => v + (i % 2 ? -1 : -.8)), th - 2, FUR); K.ell(g, tail[6], tail[7], th * .5, th * .5, WHITE);
      // body
      const pts = [30, 100, 29, 88 + br * .3]; for (let x = 34; x <= 86; x += 8.6) pts.push(x, this.topAt(x) - br - A * Math.sin(Math.PI * clamp((x - 34) / 52)) * .8); pts.push(90, 92, 88, 100);
      K.lit(g, () => K.blob(g, pts), FUR, FUR2, -2.5, -3);
      const puff = bad ? 1 : this.cross * .8, seg = [[], [], []];
      for (const s of this.hair) { const up = clamp(Math.max(s.up, puff), -.3, 1), a = s.a - up * 1.9, l = s.l * (1 + Math.max(0, up) * .5), y = s.y - A * Math.sin(Math.PI * clamp((s.x - 34) / 52)) * .8 * clamp((100 - s.y) / 25); seg[s.s].push(s.x, y, s.x + Math.cos(a) * l, y + Math.sin(a) * l); }
      seg.forEach((q, i) => { g.beginPath(); for (let j = 0; j < q.length; j += 4) { g.moveTo(q[j], q[j + 1]); g.lineTo(q[j + 2], q[j + 3]); } g.lineCap = 'round'; g.lineWidth = i === 2 ? .75 : .9; g.strokeStyle = [FUR2, FUR3, HI][i]; g.stroke(); });
      K.ell(g, 46, 98, 7, 3.6, FUR2); K.ell(g, 45.4, 97.6, 6, 3, WHITE); // resting paw
      // mug and the paw that hates it
      const mugX = 21.5 - this.mug * 1.5, fall = this.kind === 'mug' ? this.mugFall : 0, mx = mugX - fall * 9, my = 93 + fall * fall * 32;
      if (fall < 1) { g.save(); g.translate(mx, my); g.rotate(-fall * 2.2 - (this.paw > .5 ? .12 : 0)); K.ell(g, -5.4, 0, 3.4, 3.6, '#c8d6e0'); K.ell(g, -5.4, 0, 1.8, 2, '#c4624f'); K.rr(g, -5, -6, 10, 12.4, 1.6, '#c8d6e0'); K.rr(g, -5, -6, 7, 12.4, 1.6, '#f4f7f6'); K.rect(g, -5, -2, 10, 3, MUG); K.ell(g, 0, -6, 5, 1.5, '#8a4a26'); g.restore(); }
      const pw = Math.sin(clamp(this.paw) * Math.PI); if (pw > .01 || this.bored > .3) { const px = lerp(33, mx + 7.5, clamp(pw + this.bored * .55)), py = 93 - pw * 3; K.line(g, [36, 92, 33, 94, px, py], 6.4, FUR2); K.line(g, [36, 91.4, 33, 93.4, px, py - .4], 5, FUR); K.ell(g, px, py, 3.4, 3, WHITE); }
      // head
      const hx = 31 + this.hx.x, hy = 77 + this.hy.x - br * .5, ear = bad ? 1 : clamp(this.cross * 1.3 + this.bored * .3), al = ok ? 0 : m.alarm;
      g.save(); g.translate(hx, hy); g.rotate(-this.happy * .1 + Math.sin(t * 1.3) * .02);
      for (const s of [-1, 1]) { g.save(); g.translate(s * 7.5, -7.5); g.rotate(s * (.25 + ear * 1.05)); K.poly(g, [-5, 3, 0, -10, 5, 3], FUR2); K.poly(g, [-2.6, 2.4, 0, -6.2, 2.6, 2.4], '#e58f9c'); g.restore(); }
      K.lit(g, () => K.blob(g, [-13, 0, -10, -9, 0, -11, 10, -9, 13, 0, 9, 9, 0, 11.4, -9, 9]), FUR, FUR2, -2, -1.5);
      K.blob(g, [-7.4, 6, -3, 1, 0, -7, 3, 1, 7.4, 6, 4, 10.4, 0, 11, -4, 10.4], WHITE);
      const lx = clamp((this.gx - hx) / 28, -1, 1), ly = clamp((this.gy - hy) / 28, -1, 1);
      const lid = ok ? 1 : bad ? .3 : clamp(.12 + this.happy * .95 - al * 1.2 + this.blink);
      for (const s of [-1, 1]) { const ex = s * 5.8, ey = -1.6; if (lid > .8) K.brush(g, ex - 3, ey + .6, ex, ey - 2.2, ex + 3, ey + .6, .55, '#10122a'); else { K.ell(g, ex, ey, 3.6, 3.5, EYE); K.ell(g, ex + lx * 1.1, ey + ly, lerp(1.1, 2.9, Math.max(al, .15)), 3, '#10122a'); K.ell(g, ex + lx - .8, ey + ly - 1.1, .8, .8, '#fff'); g.fillStyle = FUR; if (bad || this.cross > .3) { K.poly(g, [ex - 4.4, ey - 4.6, ex + 4.4, ey - 4.6, ex + s * 4.4, ey - 3.6, ex - s * 4.4, ey - .4], FUR); } else g.fillRect(ex - 4, ey - 4.4, 8, 7 * lid); } }
      K.poly(g, [-1.7, 3, 1.7, 3, 0, 5], '#e8697a');
      if (bad || al > .8) { K.ell(g, 0, 7.6, 2.8, 2.6, '#5b1626'); K.poly(g, [-2, 5.8, -1, 5.8, -1.5, 8], '#fff'); K.poly(g, [2, 5.8, 1, 5.8, 1.5, 8], '#fff'); } else { K.brush(g, 0, 5, -1.6, 7.6, -3.6, 6 - this.happy, .4, '#10122a'); K.brush(g, 0, 5, 1.6, 7.6, 3.6, 6 - this.happy, .4, '#10122a'); }
      for (const s of [-1, 1]) for (const d of [-1, 0, 1]) K.line(g, [s * 6, 5.4 + d, s * 15, 4 + d * 2.4 - ear * 2], .35, '#fffdf6');
      g.restore();
      this.puffs.draw(g);
      if (this.kind === 'scratch' && this.endT < .5) for (let i = 0; i < 3; i++) K.brush(g, this.gx - 16 + i * 7, this.gy - 16, this.gx - 6 + i * 6, this.gy - 2, this.gx - 2 + i * 7, this.gy + 15, 1.6, '#fff');
      this.hand(g, () => { g.rotate(-1.95 + clamp((this.h ? this.h.vx : 0) * .0012, -.25, .3)); g.scale(.84, .84); g.translate(0, 14); K.gloveFlat(g, { lag: this.lag.x, wig: this.wigs(), curl: this.lift * .25 }); }, 11);
    }
  }
  MH.JOBS.cat = Cat;
})(window.MH);
