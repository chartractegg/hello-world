// IRON. Wants: to keep moving over the creases. Hates: resting. He is waiting for this shirt.
(function (MH) {
  const { clamp, lerp, damp, TAU, mix, inv } = MH, K = MH.Kit;
  const onBoard = (x, y) => x > 7 && x < 95 && y > 60 && y < 95;
  const LOOKS = [
    { skin: '#eab08f', sh: '#c98468', nose: '#db8a70', hair: ['#7b3f26', '#a2552f'], cloth: ['#d9534f', '#ef8a7a'], wall: ['#7c4672', 'arch', '#955a88', '#dba4b4'] },
    { skin: '#8f5b40', sh: '#6c3f2b', nose: '#794a33', hair: ['#231820', '#3d2c38'], cloth: ['#3f7f9e', '#8cc4d8'], wall: ['#a85a4e', 'diamond', '#b56a5c', '#c67f6d'] },
    { skin: '#f4c4a8', sh: '#d5987c', nose: '#e4a389', hair: ['#8b8796', '#b4b0be'], cloth: ['#6b5aa8', '#a99bd8'], wall: ['#3d6f62', 'stripe', '#4b8072', '#a9cdb9'] }
  ];
  class Iron extends MH.Job {
    constructor(o) {
      super('iron', o); this.crease = 0; this.scorch = 0; this.marks = []; this.cur = null; this.avg = 200; this.dodge = 0;
      this.cr = Array.from({ length: 74 }, (_, i) => { const x = lerp(15, 88, (i % 15 + this.r()) / 15), y = lerp(66, 90, (((i / 15) | 0) + this.r()) / 5), a = this.r() * 3.1, l = 3 + this.r() * 4; return { x, y, dx: Math.cos(a) * l, dy: Math.sin(a) * l * .55, b: (this.r() - .5) * 4, v: 1 }; });
    }
    work(dt, h) {
      if (this.state !== 'work') return;
      const on = h.down && onBoard(h.x, h.y); this.touch = on ? 1 : 0;
      this.avg = on ? damp(this.avg, h.speed, 3.2, dt) : 160;
      if (on) {
        if (h.speed > 14) { let n = 0, sum = 0; for (const c of this.cr) { if (c.v > 0) { const dx = (c.x - h.x) / 13, dy = (c.y - h.y) / 8.5; if (dx * dx + dy * dy < 1) { c.v = Math.max(0, c.v - dt * 1.5 / this.need * this.boost); n++; } } sum += c.v; } this.progress = clamp((1 - sum / this.cr.length) / .78); if (n) { this.content = Math.max(this.content, 1.8); this.started = true; if (this.r() < dt * 14) this.steam(h, 1); } else this.content = Math.max(this.content, .35); if (this.progress >= 1) { this.finish(); return; } }
        if (this.avg < 26) { this.scorch += dt / 1.6; this.why = 'STOPPED'; if (!this.cur) { this.cur = { x: h.x, y: h.y, a: 0 }; this.marks.push(this.cur); if (this.marks.length > 8) this.marks.shift(); } this.cur.a = Math.max(this.cur.a, clamp(this.scorch)); if (this.scorch > .3 && this.r() < dt * 22) this.steam(h, 0); }
        else this.cur = null;
      } else this.cur = null;
      // Scrubbing at it puts the creases back.
      if (on && h.fret > 3.2) { this.crease += dt * clamp((h.fret - 2) / 5, .3, .75); this.why = 'CREASED'; for (const c of this.cr) { const dx = (c.x - h.x) / 13, dy = (c.y - h.y) / 8.5; if (dx * dx + dy * dy < 1) c.v = Math.min(1, c.v + dt * 5); } } else this.crease = Math.max(0, this.crease - dt * .3);
      if (!(on && this.avg < 26)) this.scorch = Math.max(0, this.scorch - dt * .22);
      this.danger = clamp(Math.max(this.scorch, this.crease)); if (this.scorch >= 1) { this.why = 'STOPPED'; this.fail('scorch'); } else if (this.crease >= 1) { this.why = 'CREASED'; for (const c of this.cr) c.v = 1; this.fail('crease'); }
    }
    steam(h, clean) { this.puffs.add({ x: h.x + (this.r() - .5) * 18, y: h.y - 4, vx: (this.r() - .5) * 14, vy: -20 - this.r() * 14, r: 2.4, r1: 8 + (clean ? 0 : 6), c: clean ? '#ffffff' : '#5b4b52', a: clean ? .4 : .55, t: 1 + (clean ? 0 : .6) }); }
    anim(dt) { this.dodge = damp(this.dodge, clamp(this.scorch * 1.8), 4, dt); if (this.state === 'bad' && this.kind !== 'crease' && this.r() < dt * 12) this.puffs.add({ x: this.gx, y: this.gy - 6, vx: 4, vy: -24, r: 3, r1: 12, c: '#4a3c44', a: .55, t: 1.5 }); }
    paintBack(g) {
      K.wall(g, ...LOOKS[this.look % 3].wall);
      // the front door he should have left through
      K.rr(g, 66, 14, 30, 90, 1.5, '#6d3b2e'); K.rr(g, 68.5, 17, 25, 87, 1, '#935544'); K.rr(g, 72, 22, 18, 24, 1, '#7c4435'); K.ell(g, 71.6, 58, 1.7, 1.7, '#f3d79a'); K.ell(g, 81, 28, 1.6, 1.6, '#2b2030');
      K.rect(g, -4, 103, 108, 12, '#7d4a3a');
    }
    draw(g) {
      const V = LOOKS[this.look % 3], m = K.mood(this), ok = this.state === 'done', bad = this.state === 'bad', t = this.t, D = this.dodge * 11, br = Math.sin(t * 2) * .4, skin = V.skin, sh = V.sh;
      // legs under the board
      for (const x of [24, 36]) { K.line(g, [x, 88, x + (x < 30 ? -1 : 1), 112], 6.6, sh); K.line(g, [x - .8, 88, x + (x < 30 ? -1.8 : .2), 112], 5, skin); for (let i = 0; i < 4; i++) K.line(g, [x - 2, 96 + i * 2, x - 3.4, 97.4 + i * 2], .4, '#5b3a34'); K.rect(g, x - 4.4, 104, 8.6, 9, '#2f4a7a'); K.rect(g, x - 4.4, 104, 8.6, 1.6, '#e2614f'); }
      // man: vest and tie, or the finished shirt
      g.save(); g.translate(0, br); const sx = 30 + D * .35;
      K.blob(g, [14, 68, 13, 46, 18, 36, sx, 32, 42, 36, 47, 46, 46, 68], ok ? '#ffffff' : '#fbf6ea'); K.blob(g, [36, 68, 38, 50, 40, 36, 42, 36, 47, 46, 46, 68], ok ? '#cfe0f0' : '#d8d2c8');
      const arm = (x, s) => { K.line(g, [x, 41, x + s * 6, 52, x + s * 2, 64], 7, ok ? '#e8f1fa' : s < 0 ? skin : sh); }; arm(15, -1); arm(45, 1);
      if (!ok) { K.poly(g, [21, 34, 24, 44, 36, 44, 39, 34, 34, 33, 26, 33], skin); for (let i = 0; i < 6; i++) K.line(g, [26 + i * 1.6, 39 + (i % 2) * 2, 27 + i * 1.6, 41 + (i % 2) * 2], .4, '#5b3a34'); }
      K.poly(g, [28, 33, 32, 33, 33.4, 37, 26.6, 37], '#1f6a8a'); K.poly(g, [27.4, 37, 32.6, 37, 34.6, 56, 30, 61, 25.6, 56], '#2b86ab'); for (let i = 0; i < 3; i++) K.line(g, [27, 42 + i * 6, 33.4, 39 + i * 6], 1.3, '#f3d79a');
      K.rect(g, 14, 60, 32, 12, '#e2614f'); for (let i = 0; i < 8; i++) K.ell(g, 16 + i * 4.2, 64 + (i % 2) * 3, .9, .9, '#fff'); // the underpants
      g.save(); g.translate(sx + D * .9, 19 + D * .12); g.rotate(D * .022 + (bad ? 0 : Math.sin(t * .9) * .02)); K.rr(g, -4.5, 8, 9, 9, 3, sh);
      for (const s of [-1, 1]) K.ell(g, s * 11.6, 1, 2.6, 3.8, s < 0 ? skin : sh);
      K.lit(g, () => K.blob(g, [-11, -4, -9, -12, 0, -14.5, 9, -12, 11, -4, 10.6, 6, 6, 13, 0, 14.6, -6, 13, -10.6, 6]), skin, sh, -2, -1);
      K.blob(g, [-11.6, -3, -11.6, -12, -5, -17.6, 5, -17, 12, -12, 11.4, -3, 8.4, -8.6, 0, -10.6, -8.4, -8.6], V.hair[0]); K.blob(g, [-11.6, -3, -11.6, -12, -5, -17.6, 2, -17, -2, -11.4, -8.4, -8.6], V.hair[1]);
      const lx = clamp((this.gx - sx) / 36, -1, 1);
      K.eyes(g, 0, -1.6, 4.8, 3, { ...m, skin, lx: ok ? 0 : bad ? 0 : lx, ly: ok ? 0 : bad ? 1 : .9, lid: ok ? 1 : bad ? .5 : m.lid + this.blink });
      K.brows(g, 0, -5, 5, 5.6, bad ? -.5 : m.tilt, m.lift, 1.1, V.hair[0]); K.blob(g, [-1.8, 2.6, 0, -1.6, 2.2, 2.6, 0, 5], V.nose);
      K.blob(g, [-6.4, 7.6, -3, 5.4, 0, 6.2, 3, 5.4, 6.4, 7.6, 3, 8.6, 0, 7.8, -3, 8.6], V.hair[0]); K.mouth(g, 0, 9.8, 5.6, bad ? -.8 : m.mood, ok ? .3 : m.open * .6, { noTeeth: true }); g.restore(); g.restore();
      // board and shirt
      K.line(g, [58, 92, 74, 114], 2.4, '#8a94a0'); K.line(g, [80, 92, 62, 114], 2.4, '#b7c0c9');
      K.blob(g, [2, 80, 3, 66, 10, 61, 84, 61, 96, 67, 100, 78, 96, 89, 84, 95, 10, 95, 3, 91], '#4e5d74'); K.blob(g, [2, 78, 3, 64, 10, 59, 84, 59, 96, 65, 100, 76, 96, 87, 84, 93, 10, 93, 3, 89], V.cloth[0]); for (let i = 0; i < 9; i++) K.line(g, [8 + i * 10.6, 61.5, 8 + i * 10.6, 91], .8, V.cloth[1]);
      if (!ok) {
        const shirt = () => K.blob(g, [12, 78, 13, 66, 22, 63, 80, 62.4, 90, 66, 92, 78, 90, 88, 80, 91.6, 22, 91, 13, 89]);
        g.save(); shirt(); g.fillStyle = '#eef4fb'; g.fill(); g.clip(); g.fillStyle = '#cfe0f0'; g.fillRect(8, 86, 90, 10); K.line(g, [14, 77, 92, 77], .7, '#b8cbe0'); for (let i = 0; i < 6; i++) K.ell(g, 30 + i * 11, 77, 1, 1, '#8fa9c4');
        for (const lev of [0, 1, 2]) { const a = new Path2D(), b = new Path2D(); let n = 0; for (const c of this.cr) { const q = c.v > .66 ? 2 : c.v > .3 ? 1 : c.v > .04 ? 0 : -1; if (q !== lev) continue; n++; a.moveTo(c.x - c.dx, c.y - c.dy); a.quadraticCurveTo(c.x + c.b, c.y + c.b, c.x + c.dx, c.y + c.dy); b.moveTo(c.x - c.dx - .8, c.y - c.dy - 1); b.quadraticCurveTo(c.x + c.b - .8, c.y + c.b - 1, c.x + c.dx - .8, c.y + c.dy - 1); } if (!n) continue; g.lineCap = 'round'; g.lineWidth = .8 + lev * .5; g.strokeStyle = ['#dbe6f1', '#c3d4e5', '#a9bfd6'][lev]; g.stroke(a); g.strokeStyle = '#fbfdff'; g.lineWidth *= .45; g.stroke(b); }
        for (const k of this.marks) if (k.a > .06) { g.save(); g.globalAlpha = Math.min(1, k.a * 1.3); g.translate(k.x, k.y); K.blob(g, [-12, 0, -10, -5.4, 2, -5.4, 10, -2.4, 13, 0, 10, 2.4, 2, 5.4, -10, 5.4], '#a8683a'); K.blob(g, [-9.4, 0, -8, -3.4, 2, -3.4, 9.6, 0, 2, 3.4, -8, 3.4], '#6f3d22'); if (bad) K.blob(g, [-6, 0, -5, -2.4, 2, -2, 7, 0, 2, 2.2, -5, 2.4], '#d9534f'); g.restore(); }
        g.restore(); K.poly(g, [12, 70, 20, 72, 20, 84, 12, 86, 9, 78], '#ffffff'); K.poly(g, [12, 70, 16, 78, 12, 86, 9, 78], '#cfe0f0');
      }
      this.puffs.draw(g);
      this.hand(g, () => { // sole of the iron sits under the finger
        K.blob(g, [-13, 1, -12, -6, -3, -9.6, 6, -7, 15, 0, 15.6, 3.6, -13, 3.6], '#1f7f86'); K.blob(g, [-13, 0, -12, -6.6, -3, -9.6, 3, -8, 8, -3.4, -4, -2.6], '#39aeb0'); K.poly(g, [-13.4, 2.4, 16.4, 2.4, 15.6, 5.2, -13, 5.2], '#c9d3da'); K.rect(g, -13, 2.4, 20, 1, '#fff'); K.ell(g, -8, -2.6, 1.5, 1.5, this.scorch > .3 && (t * 8 | 0) % 2 ? '#ff4d3d' : '#f3d79a');
        K.line(g, [-9, -7, -8, -15, 6, -15, 7, -6], 3.6, '#2b2030'); g.save(); g.translate(-1, -15.4); g.rotate(1.5); g.scale(.92, .92); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: -2.5 }); g.restore(); }, 14);
    }
  }
  MH.JOBS.iron = Iron;
})(window.MH);
