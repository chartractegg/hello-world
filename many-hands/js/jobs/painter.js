// PAINTER. Wants: the canvas covered. She approves of everything. What ends up on it is exactly what your finger did
// while you were busy with everyone else, so the picture is titled after them.
(function (MH) {
  const { clamp, lerp, damp, TAU, mix, inv } = MH, K = MH.Kit;
  const X0 = 7, Y0 = 9, W = 66, H = 80, CX = 9, CY = 11, S = 5;
  const PALS = [['#1d2340', '#e2453c', '#2f5fa8', '#ef8fa8'], ['#7a1f45', '#1f7f86', '#f08a4b', '#8cc4d1'], ['#13203f', '#3a4fb8', '#e8697a', '#6fbf9a']];
  const LOOKS = [
    { skin: '#f7c9ae', sh: '#dc977b', nose: '#e2a184', hair: ['#d9462f', '#ee5f3f', '#a8321f'], wall: '#e9e4ea' },
    { skin: '#a86f4e', sh: '#825038', nose: '#935d41', hair: ['#1f1822', '#342a39', '#1f1822'], wall: '#e2ebe6' },
    { skin: '#fbd6c0', sh: '#e0a88f', nose: '#ebb8a0', hair: ['#4a78b8', '#6596d2', '#355a90'], wall: '#f3e6dc' }
  ];
  class Painter extends MH.Job {
    constructor(o) {
      super('painter', o); this.cv = K.sheet(W * S, H * S); const q = this.q = this.cv.getContext('2d'); q.scale(S, S); q.fillStyle = '#fbf8f1'; q.fillRect(0, 0, W, H); q.lineCap = 'round';
      this.cells = new Uint8Array(CX * CY); this.n = 0; this.pal = this.r.pick(PALS); this.ci = 0; this.last = null; this.wasDown = false; this.stroke = 0; this.nod = 0; this.title = 'Untitled'; this.br = Array.from({ length: 7 }, (_, i) => ({ o: (i - 3) * 1.05, w: .8 + this.r() * .9, t: this.r() }));
    }
    work(dt, h) {
      if (this.state !== 'work') return;
      const x = h.x - X0, y = h.y - Y0, on = h.down && x > 0 && y > 0 && x < W && y < H; this.touch = on ? 1 : 0;
      if (h.down && !this.wasDown) { this.ci = (this.ci + 1) % this.pal.length; this.stroke = 0; } this.wasDown = h.down;
      if (this.stroke > 150) { this.ci = (this.ci + 1) % this.pal.length; this.stroke = 0; }
      if (on) {
        const a = this.last; if (a) { const d = Math.hypot(x - a.x, y - a.y); if (d > .6) { const nx = -(y - a.y) / d, ny = (x - a.x) / d, q = this.q, c = this.pal[this.ci]; this.nx = lerp(this.nx ?? nx, nx, .35); this.ny = lerp(this.ny ?? ny, ny, .35); for (const b of this.br) { const pr = clamp(1.25 - h.speed / 900, .6, 1.1); q.strokeStyle = b.t < .3 ? mix(c, '#ffffff', .22) : b.t > .75 ? mix(c, '#1d1230', .22) : c; q.lineWidth = b.w * 1.5 * pr; q.beginPath(); q.moveTo(a.x + (a.nx ?? this.nx) * b.o * pr, a.y + (a.ny ?? this.ny) * b.o * pr); q.lineTo(x + this.nx * b.o * pr, y + this.ny * b.o * pr); q.stroke(); } this.stroke += d; this.last = { x, y, nx: this.nx, ny: this.ny }; } } else { this.last = { x, y }; this.nx = this.ny = undefined; }
        const i = clamp(x / W * CX | 0, 0, CX - 1), j = clamp(y / H * CY | 0, 0, CY - 1); let hit = 0; for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= CX || v >= CY) continue; const cx = (u + .5) / CX * W, cy = (v + .5) / CY * H; if (Math.hypot(cx - x, cy - y) < 6.4 && !this.cells[v * CX + u]) { this.cells[v * CX + u] = 1; this.n++; hit = 1; } }
        if (hit) { this.content = Math.max(this.content, 2); this.started = true; this.progress = clamp(this.n / (CX * CY * Math.min(.9, .64 * this.need))); this.nod = 1; if (this.progress >= 1) this.finish(); }
        else if (h.speed > 20) this.content = Math.max(this.content, .25);
      } else this.last = null;
    }
    anim(dt) { this.nod = Math.max(0, this.nod - dt * 1.4); }
    paintBack(g) {
      K.wall(g, LOOKS[this.look % 3].wall, 'none'); K.rect(g, -4, 96, 108, 18, '#8c7b8f'); K.rect(g, -4, 95, 108, 1.6, '#c4b6c6');
      K.poly(g, [70, -4, 104, -4, 104, 44, 88, 58], 'rgba(255,255,255,.55)');
      for (const [x, y, w, h, c] of [[77, 6, 20, 15, '#2f5fa8'], [80, 24, 15, 11, '#e2453c']]) { K.rect(g, x, y, w, h, '#fff'); K.rect(g, x + 1.4, y + 1.4, w - 2.8, h - 2.8, c); }
      K.line(g, [40, 0, 40, 12], 3, '#8a5a2c'); K.line(g, [16, 88, 8, 114], 3.4, '#8a5a2c'); K.line(g, [64, 88, 72, 114], 3.4, '#6e431f'); K.rect(g, X0 - 1, Y0 + H, W + 4, 4, '#a9713d'); K.rect(g, X0 + 2, Y0 + 2.6, W, H, 'rgba(29,18,48,.28)');
    }
    draw(g) {
      const V = LOOKS[this.look % 3], m = K.mood(this), ok = this.state === 'done', t = this.t, br = Math.sin(t * 1.7) * .4;
      g.drawImage(this.cv, X0, Y0, W, H); g.strokeStyle = '#d9d2c4'; g.lineWidth = .8; g.strokeRect(X0, Y0, W, H);
      if (this.n === 0) { g.globalAlpha = .3; K.line(g, [20, 30, 30, 22, 44, 34, 58, 26], .8, '#8c7b8f'); g.globalAlpha = 1; }
      // the artist
      g.save(); g.translate(88, 46 + br + Math.sin(this.nod * 9) * 1.2 * this.nod); g.rotate(-.05 + Math.sin(t * .8) * .02);
      K.blob(g, [-20, 70, -17, 28, -9, 15, 9, 15, 19, 26, 24, 70], '#232338'); K.blob(g, [-20, 70, -17, 28, -9, 15, -2, 15, -8, 34, -10, 70], '#34344f'); K.rr(g, -5.6, 8, 11.2, 12, 4, '#2d2d46');
      K.blob(g, [-13.6, 9, -15, -6, -9, -16.4, 0, -18.4, 9, -16.4, 15, -6, 13.6, 9, 8, 11, -8, 11], V.hair[0]); K.lit(g, () => K.blob(g, [-10, -5, -8, -10, 0, -11, 8, -10, 10, -5, 9, 5, 4.6, 11.6, 0, 13, -4.6, 11.6, -9, 5]), V.skin, V.sh, -2, -1); K.blob(g, [-12, -4, -10, -14, 0, -16, 10, -14, 12, -4, 6, -6.8, 0, -6, -6, -6.8], V.hair[1]);
      const lx = ok ? 0 : clamp((this.gx - 88) / 40, -1, 1), ly = ok ? 0 : clamp((this.gy - 46) / 40, -1, 1); K.eyes(g, 0, -.6, 4.8, 2.9, { ...m, skin: V.skin, lx, ly, lid: clamp((ok ? .55 : .38) + this.blink) }); for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 4.8, -.6, 4, 0, TAU); g.lineWidth = .8; g.strokeStyle = K.INK; g.stroke(); }
      K.brows(g, 0, -4.8, 4.8, 4.6, -.1, 1 + this.nod * 1.6, .8, V.hair[2]); K.blob(g, [-1.4, 3, 0, 0, 1.6, 3, 0, 4.6], V.nose); K.mouth(g, 0, 7.4, 4.4, .25 + this.happy * .6, ok ? .2 : 0); K.ell(g, 0, 7.4, 0, 0);
      K.line(g, [16, 40, 6, 34, -1, 15], 6, '#232338'); K.ell(g, -1, 13.6, 4, 3, V.skin); K.line(g, [-3, 13, -6.4, 9.6], 2, V.skin); g.restore();
      if (ok) { const p = MH.outBack(clamp(this.endT * 2.4)); g.save(); g.translate(40, 96); g.scale(p, p); K.rr(g, -33, -5.4, 66, 12, 1, '#fffdf6'); g.fillStyle = K.INK; g.textAlign = 'center'; g.textBaseline = 'middle'; if (this.flip) g.scale(-1, 1); let fs = 6.6; g.font = `400 ${fs}px 'Londrina Solid',sans-serif`; const w = g.measureText(this.title).width; if (w > 61) g.font = `400 ${fs * 61 / w}px 'Londrina Solid',sans-serif`; g.fillText(this.title, 0, 1); g.restore(); }
      this.puffs.draw(g);
      this.hand(g, () => { g.rotate(.7); K.line(g, [0, -1, 0, 30], 2.6, '#8a5a2c'); K.line(g, [-.4, 6, -.4, 30], 1, '#d9a066'); K.rect(g, -2.4, 3, 4.8, 5, '#c5ced0'); K.blob(g, [-2.6, 4, -2.8, 0, 0, -4, 2.8, 0, 2.6, 4], this.pal[this.ci]); g.translate(0, 19); g.rotate(-.1); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: -.55 }); }, 5);
    }
  }
  MH.JOBS.painter = Painter;
})(window.MH);
