// BURGLAR. The one job to turn down. He is charming, he waves, and his dial turns with the exact loop
// you have just been taught. Pull the blind.
(function (MH) {
  const { clamp, lerp, damp, TAU } = MH, K = MH.Kit;
  class Burglar extends MH.Job {
    constructor(o) { super('burglar', o); this.ang = 0; this.av = 0; this.click = 0; this.door = 0; }
    work(dt, h) {
      if (this.state !== 'work') return;
      const x = h.x - 44, y = h.y - 58, r = Math.hypot(x, y), on = h.down && r > 7 && r < 46; this.touch = on ? 1 : 0;
      const w = on ? clamp((x * h.vy - y * h.vx) / (r * r), -14, 14) : 0; this.av = damp(this.av, w, 12, dt); this.ang += this.av * dt;
      const c = Math.floor(this.ang / (TAU / 12)); if (c !== this.click) { this.click = c; if (Math.abs(this.av) > 1) this.emit('dial', .5); }
      if (Math.abs(this.av) > 1.4) { this.progress += Math.abs(this.av) * dt / TAU / 9; this.started = true; }
      this.danger = this.progress; if (this.progress >= 1) { this.why = 'THAT WAS A BURGLARY'; this.fail('alarm'); }
    }
    anim(dt) { if (this.state === 'bad') this.door = damp(this.door, 1, 5, dt); }
    paintBack(g) {
      K.wall(g, '#35606b', 'stripe', '#2e5560', '#477883');
      K.rect(g, -4, 101, 108, 14, '#4a2f33');
      // the owner's portrait, swung aside on its hinge. It is not him.
      g.save(); g.translate(2, 6); K.poly(g, [0, 0, 13, 4, 13, 44, 0, 50], '#7a5320'); K.poly(g, [1.6, 3.6, 11.4, 6.6, 11.4, 41.4, 1.6, 46], '#c9b48e'); K.blob(g, [2, 45, 3, 34, 6.4, 30, 10, 33, 11, 41], '#4c3a5e'); K.ell(g, 6.4, 22, 3.8, 6.6, '#f0c3a8'); K.blob(g, [2.4, 21, 3, 13, 6.6, 11, 10.2, 14, 10.6, 21, 8, 17, 5, 17], '#dcd6e0'); K.line(g, [4.6, 21.4, 5.6, 21.4], .8, K.INK); K.line(g, [7.6, 21.4, 8.6, 21.4], .8, K.INK); K.line(g, [5, 26, 8.2, 25.6], .6, K.INK); g.restore();
      K.rr(g, 16, 24, 58, 72, 3, '#2a3b44'); K.rr(g, 16, 24, 56, 69, 3, '#7d929b');
    }
    draw(g) {
      const ok = this.state === 'refused', bad = this.state === 'bad', t = this.t, D = this.door, br = Math.sin(t * 1.8) * .4;
      // interior, then the door
      K.rect(g, 20, 28, 48, 61, '#182329'); if (bad) { K.rect(g, 20, 60, 48, 2, '#3a4b54'); K.poly(g, [36, 60, 52, 60, 50, 54, 38, 54], '#e8c98f'); K.rect(g, 37, 56, 14, 1.6, '#d9534f'); }
      g.save(); g.translate(20, 0); g.scale(1 - D * .86, 1); g.translate(-20, 0); K.rr(g, 19, 27, 50, 63, 2, '#5f757f'); K.rr(g, 19, 27, 48, 61, 2, '#9db0b8'); g.strokeStyle = '#6d838d'; g.lineWidth = .8; g.strokeRect(23, 31, 40, 53); for (const y of [36, 78]) K.rect(g, 16, y, 5, 8, '#54676f');
      K.ell(g, 44.8, 59, 21, 21, '#4c5f68'); K.ell(g, 44, 58, 20, 20, '#2b2f3e'); g.save(); g.translate(44, 58); g.rotate(this.ang); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, q = i % 3 ? 17.4 : 15.6; K.line(g, [Math.cos(a) * q, Math.sin(a) * q, Math.cos(a) * 19, Math.sin(a) * 19], i % 3 ? .5 : 1, i === 27 ? '#ff5b4a' : '#f3f6f7', 'butt'); } K.ell(g, 0, 0, 12, 12, '#d7dfe3'); K.ell(g, -.8, -.8, 11, 11, '#f3f6f7'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.line(g, [Math.cos(a) * 5.4, Math.sin(a) * 5.4, Math.cos(a) * 10, Math.sin(a) * 10], 1.2, '#aebac0'); } K.ell(g, 0, 0, 4.6, 4.6, '#8d9ca3'); g.restore(); K.poly(g, [42, 34, 46, 34, 44, 38], '#ff5b4a');
      for (let i = 0; i < 5; i++) K.ell(g, 29 + i * 7.5, 84, 1.6, 1.6, this.progress * 5 > i + .5 ? '#8df07a' : '#42545c'); g.restore();
      // him
      g.save(); g.translate(86, 40 + br); K.blob(g, [-15, 76, -14, 26, -7, 15, 8, 15, 17, 24, 22, 76], '#3b3a55'); K.poly(g, [-5, 14, 6, 14, 1, 34], '#fffdf6'); K.poly(g, [-1, 17, 2.4, 17, 3, 31, .8, 35, -1.6, 31], '#7a1f45');
      const wv = bad ? 0 : Math.sin(t * 5) * .28 * (Math.sin(t * .9) > -.2 ? 1 : 0); K.line(g, [-11, 30, -17, 38, -13 - 3, 18], 6, '#2e2d45'); g.save(); g.translate(-16, 17); g.rotate(wv - .1); for (let i = 0; i < 4; i++) K.line(g, [-2.7 + i * 1.8, 0, -3.8 + i * 2.5, -7.6 + Math.abs(i - 1.5)], 2, '#1c1b2b'); K.line(g, [2.6, 2, 5.4, -1.6], 2, '#1c1b2b'); K.rr(g, -3.6, -2, 7.4, 7, 2.6, '#1c1b2b'); g.restore();
      const sk = '#f2bd9c'; K.rr(g, -4, 7, 8, 9, 3, '#cf8d70'); for (const s of [-1, 1]) K.ell(g, s * 10.4, 0, 2.4, 3.6, s < 0 ? sk : '#cf8d70'); K.lit(g, () => K.blob(g, [-10, -5, -8, -12, 0, -14, 8, -12, 10, -5, 9.6, 5, 5, 12.4, 0, 14, -5, 12.4, -9.6, 5]), sk, '#cf8d70', -2, -1); K.blob(g, [-10.6, -4, -10.4, -13, -2, -18.4, 8, -16, 11, -10, 10.4, -4, 7, -9.6, -3, -11.6], '#1c1b2b'); K.line(g, [-6, -14, 0, -16.6, 6, -14.4], .8, '#5a5878');
      const m = K.mood(this); K.eyes(g, 0, -1.4, 4.7, 2.9, { ...m, skin: sk, lx: bad ? -1 : clamp((this.gx - 60) / 40, -1, .4), ly: .3, lid: bad ? 0 : clamp(.4 + this.blink), wink: !bad && Math.sin(t * .7) > .93 ? 1 : 0 }); K.brows(g, 0, -5.6, 4.8, 5.4, bad ? .8 : -.1, bad ? 3 : .8 + Math.max(0, Math.sin(t * 1.3)) * 1.4, 1, '#1c1b2b'); K.blob(g, [-1.6, 3, 0, -1.2, 1.8, 3, 0, 4.8], '#dc987a');
      K.brush(g, -4.6, 6.6, -2, 5.6, 0, 6.2, .5, '#1c1b2b'); K.brush(g, 0, 6.2, 2, 5.6, 4.6, 6.6, .5, '#1c1b2b'); K.mouth(g, .4, 8.6, 7, bad ? -.9 : .9, bad ? .2 : .34); if (!bad && Math.sin(t * 1.9) > .9) K.star(g, 2.4, 9, 2.6, '#fff', t * 3); g.restore();
      // the bag: the only tell
      K.blob(g, [62, 112, 63, 94, 70, 88, 90, 88, 97, 94, 99, 112], '#6e4a2e'); K.blob(g, [62, 112, 63, 94, 70, 88, 82, 88, 78, 112], '#8f6340'); K.line(g, [72, 90, 74, 81, 86, 81, 88, 90], 2, '#4a2f1c'); K.line(g, [92, 92, 97, 74, 93, 71], 2.2, '#c5ced0'); K.line(g, [68, 90, 66, 80], 2.6, '#d9534f');
      if (bad) { const f = (t * 5 | 0) % 2; g.globalAlpha = .28; K.rect(g, 0, 0, 100, 110, f ? '#ff3b30' : '#2f5fff'); g.globalAlpha = 1; }
      this.puffs.draw(g);
      this.hand(g, () => { g.rotate(-.2 + clamp((this.gx - 44) * .01, -.4, .4)); K.gloveFlat(g, { lag: this.lag.x, wig: this.wigs(), curl: .55, splay: 1.5 }); }, 9);
    }
  }
  MH.JOBS.burglar = Burglar;
})(window.MH);
