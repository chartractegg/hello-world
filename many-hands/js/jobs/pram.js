// PRAM. Wants: small sideways rocking. Vertical motion does nothing. Hates: fast sideways, and silence.
// Dad's whole body is the gauge: he slides down the wall as the baby settles and snaps upright when it doesn't.
(function (MH) {
  const { clamp, lerp, damp, Spring, TAU, mix } = MH, K = MH.Kit;
  const LOOKS = [
    { skin: '#e9b394', sh: '#c5846a', nose: '#d98c70', hair: '#3a2a3a', stubble: '#a98a86', pj: '#6f93cf', baby: ['#ffd2b8', '#f8bfa4'], pram: ['#d9486b', '#9c2f50', '#5e1a36'], wall: ['#4c6fae', 'diamond', '#4465a2', '#5b80bd'] },
    { skin: '#a26a4a', sh: '#7d4c34', nose: '#8d583d', hair: '#1f1620', stubble: '#6d4738', pj: '#d08a4a', baby: ['#c68c68', '#b0775a'], pram: ['#3c918a', '#276560', '#153f3c'], wall: ['#8a5f9e', 'dots', '#a57cb8', '#d3b4de'] },
    { skin: '#f6c8ae', sh: '#d79b80', nose: '#e5a78e', hair: '#c2552a', stubble: '#dba58c', pj: '#5fa58a', baby: ['#ffdcc6', '#f9c8b0'], pram: ['#5c64bd', '#3e4594', '#262b63'], wall: ['#3f7466', 'stripe', '#4a8374', '#8fbfa9'] }
  ];
  class Pram extends MH.Job {
    constructor(o) { super('pram', o); this.rock = 0; this.fuss = 0; this.woke = 0; this.px = new Spring(0, 70, 7); this.tilt = new Spring(0, 90, 6); this.slump = 0; this.wheel = 0; this.lastPx = 0; }
    work(dt, h) {
      if (this.state !== 'work') return;
      this.touch = h.down ? 1 : 0; this.rock = damp(this.rock, h.down ? Math.abs(h.vx) : 0, 4, dt);
      if (h.down && this.rock > 16 && this.rock < 235) { this.good(dt, .088 * clamp(this.rock / 45, .5, 1), 1.7); this.fuss = Math.max(0, this.fuss - dt * .5); this.woke = Math.max(0, this.woke - dt * .16); }
      else if (this.graceT <= 0 && this.rock <= 16) this.fuss += dt / 13 * this.pace;
      if (this.rock > 265) { this.woke += dt * clamp((this.rock - 200) / 160, .5, 1.8) * this.pace; this.why = 'TOO FAST'; }
      this.danger = Math.max(this.fuss, this.woke); if (this.danger >= 1) { if (this.fuss >= 1) this.why = 'IGNORED'; this.fail('cry'); }
    }
    anim(dt, h) {
      this.px.step(dt, this.state === 'work' && h.down ? clamp((h.x - 50) * .34, -13, 13) : 0); this.tilt.step(dt, clamp(-this.px.v * .0022, -.16, .16)); this.wheel += (this.px.x - this.lastPx) / 8; this.lastPx = this.px.x;
      const want = this.state === 'done' ? 1 : this.state === 'bad' ? 0 : clamp(this.progress * .9 + .05 - this.danger * 1.3); this.slump = damp(this.slump, want, want < this.slump ? 14 : 2, dt);
      if ((this.state === 'done' || (this.happy > .8 && this.danger < .2)) && this.r() < dt * 1.3) this.puffs.add({ x: 62 + this.px.x, y: 54, vx: 6, vy: -9, r: 1.4, r1: 3.2, c: '#fffdf6', k: 'zzz', t: 1.7 });
      if (this.state === 'bad') for (const s of [-1, 1]) if (this.r() < dt * 22) this.puffs.add({ x: 58 + s * 6, y: 60, vx: s * (24 + this.r() * 30), vy: -40 - this.r() * 20, g: 170, r: 1.5, c: '#aee3ff', t: .8 });
    }
    paintBack(g) {
      K.wall(g, ...LOOKS[this.look % 3].wall);
      K.rect(g, -4, 97, 108, 18, '#b98555'); for (let i = 0; i < 6; i++) K.line(g, [i * 20 - 4, 97, i * 22 - 12, 114], .7, '#8f6340'); K.rect(g, -4, 94, 108, 3.4, '#e9eef6');
      K.rr(g, 66, 8, 26, 30, 2, '#e9eef6'); K.rect(g, 68.4, 10.4, 21.2, 25.2, '#1f2f5c'); K.ell(g, 82, 19, 4.6, 4.6, '#fff3c4'); K.ell(g, 80, 18, 4, 4, '#1f2f5c'); for (const s of [[72, 15], [74, 28], [86, 30]]) K.ell(g, s[0], s[1], .7, .7, '#fff'); K.rect(g, 78.4, 10, 1.3, 26, '#e9eef6');
      K.blob(g, [64, 5, 72, 5, 71, 22, 65, 41, 62, 41], '#f08aa0'); K.blob(g, [94, 5, 87, 5, 88, 22, 93, 41, 97, 41], '#d96b85');
    }
    draw(g) {
      const V = LOOKS[this.look % 3], m = K.mood(this), ok = this.state === 'done', bad = this.state === 'bad', t = this.t, S = this.slump, skin = V.skin, sh = V.sh;
      // dad
      const hy = lerp(27, 62, S), lean = S * .28 + Math.sin(t * 1.4) * .02 * S, kx = 21;
      K.line(g, [kx - 5, hy + 38, lerp(kx - 6, kx + 4, S), lerp(88, 78, S), lerp(kx - 6, kx + 16, S), 104], 8.4, '#c9d7ef'); K.line(g, [kx + 5, hy + 38, lerp(kx + 6, kx + 20, S), lerp(88, 80, S), lerp(kx + 6, kx + 26, S), 104], 8.4, '#a9bfe2'); for (const o of [0, 1]) K.ell(g, lerp(kx - 5 + o * 12, kx + 19 + o * 10, S), 104.5, 6, 3.2, o ? '#c94f6a' : '#e8697a');
      K.blob(g, [kx - 12, hy + 42, kx - 12, hy + 18, kx - 5, hy + 12, kx + 5, hy + 12, kx + 12, hy + 18, kx + 12, hy + 42], '#dbe6f7'); for (let i = 0; i < 5; i++) K.line(g, [kx - 9 + i * 4.6, hy + 15 + Math.abs(i - 2), kx - 10 + i * 5, hy + 42], 1.3, V.pj);
      K.line(g, [kx - 10, hy + 20, kx - 16, hy + 31, kx - 13, hy + 42], 5.6, '#c9d7ef'); K.line(g, [kx + 10, hy + 20, kx + 16, hy + 31, kx + 12, hy + 42], 5.6, '#a9bfe2');
      g.save(); g.translate(kx, hy); g.rotate(lean + (S > .7 ? Math.sin(t * 1.1) * .05 : 0)); K.rr(g, -4, 7, 8, 8, 3, sh);
      for (const s of [-1, 1]) K.ell(g, s * 10.6, 1, 2.5, 3.6, s < 0 ? skin : sh); K.lit(g, () => K.blob(g, [-10, -5, -8, -11, 0, -13, 8, -11, 10, -5, 9.6, 5, 5, 11.6, 0, 12.8, -5, 11.6, -9.6, 5]), skin, sh, -2, -1);
      K.blob(g, [-9.4, 4, -6, 8.4, 0, 9, 6, 8.4, 9.4, 4, 6, 12, 0, 13.2, -6, 12], V.stubble); const hr = [-11, -4]; for (let i = 0; i < 7; i++) { const x = -9 + i * 3; hr.push(x, -17 - (i % 2) * 3.4 - m.alarm * 3, x + 1.6, -13); } hr.push(11, -4, 7, -9, -7, -9); K.poly(g, hr, V.hair);
      for (const s of [-1, 1]) K.ell(g, s * 4.6, 2, 3.4, 2.2, '#9a6f86'); K.eyes(g, 0, -1.4, 4.6, 3, { ...m, skin, lx: 1, ly: .8, lid: ok ? 1 : bad ? 0 : clamp(.42 + S * .8 - this.danger * .7 + this.blink) }); K.brows(g, 0, -5.4, 4.8, 5, bad ? .9 : Math.max(.35, m.tilt), m.lift, 1.1, V.hair);
      K.blob(g, [-1.8, 2.8, 0, -1.4, 2, 2.8, 0, 4.8], V.nose); K.mouth(g, 0, 7.8, 5.4, bad ? -1 : ok ? .6 : -.25 + this.happy * .5, bad ? .7 : S > .8 ? .22 : m.open * .5, { noTeeth: true }); g.restore();
      // pram
      const jx = bad ? Math.sin(t * 60) * .9 : this.danger > .6 ? Math.sin(t * 34) * .5 : 0, X = 60 + this.px.x + jx;
      g.globalAlpha = .25; K.ell(g, X, 105, 28, 3, '#1d1230'); g.globalAlpha = 1;
      for (const w of [-15, 15]) { g.save(); g.translate(X + w, 96); g.rotate(this.wheel); g.beginPath(); g.arc(0, 0, 8.4, 0, TAU); g.lineWidth = 2; g.strokeStyle = '#2b2030'; g.stroke(); for (let i = 0; i < 4; i++) K.line(g, [Math.cos(i * .785) * 7.6, Math.sin(i * .785) * 7.6, -Math.cos(i * .785) * 7.6, -Math.sin(i * .785) * 7.6], .7, '#dfe6ee'); K.ell(g, 0, 0, 1.8, 1.8, '#dfe6ee'); g.restore(); }
      g.save(); g.translate(X, 86); g.rotate(this.tilt.x); K.line(g, [-15, 8, 14, -4], 1.7, '#dfe6ee'); K.line(g, [15, 8, -14, -4], 1.7, '#dfe6ee');
      const cry = clamp(this.danger * 1.2 - .15);
      K.blob(g, [-3, -24, 4, -47, 20, -48, 30, -34, 27, -18], V.pram[1]); K.blob(g, [-1, -24, 5, -44, 18, -45, 24, -34, 20, -18], V.pram[2]); // hood
      g.save(); g.translate(-2, -25 - cry * 3); g.rotate(-this.tilt.x + Math.sin(t * 9) * .06 * cry); const bs = mix(V.baby[0], '#f2705f', cry), br = Math.sin(t * 1.9) * .5;
      K.ell(g, 0, 0, 10.4, 9.8 + br * .3, bs); K.ell(g, 3, 2, 7.4, 7.6, mix(V.baby[1], '#e2574c', cry)); K.ell(g, -1, .6, 9, 8.8, bs); K.line(g, [0, -9.4, 2.4, -13, -1, -13.4], 1, '#c98d5a');
      for (const s of [-1, 1]) { K.ell(g, s * 5.8, 2.6, 2, 1.5, 'rgba(240,96,96,.5)'); if (bad) K.brush(g, s * 6, -2.6, s * 4, -.6, s * 1.8, -1, .7, K.INK); else if (cry > .3) K.eye(g, s * 3.8, -1.4, 2, clamp((this.gx - 50) / 30, -1, 1), 0, clamp(.75 - cry), bs, .6); else K.brush(g, s * 5.6, -1.4, s * 3.8, .2, s * 2, -1.4, .5, K.INK); }
      if (cry < .45) { K.ell(g, 0, 4.2, 3.2, 2.5, '#5fc3d6'); g.beginPath(); g.arc(0, 5.4 + br, 2, 0, TAU); g.lineWidth = .9; g.strokeStyle = '#fff'; g.stroke(); } else { K.mouth(g, 0, 3 - cry, 5 + cry * 5.4, -.7, .2 + cry * .85, { noTeeth: true }); } g.restore();
      K.lit(g, () => { g.beginPath(); g.moveTo(-28, -22); g.lineTo(28, -22); g.quadraticCurveTo(27, 5, 6, 6); g.lineTo(-8, 6); g.quadraticCurveTo(-27, 4, -28, -22); g.closePath(); }, V.pram[0], V.pram[1], -5, -2); K.rr(g, -29.5, -24.4, 59, 4.6, 2.2, '#f7e9d8'); K.blob(g, [-20, -20, 0, -26.5, 16, -20, 14, -16, 0, -19, -18, -15], '#f7e9d8'); g.restore();
      this.puffs.draw(g);
      // ribbon from pram to glove
      if (this.gone < .6) { const ax = X - 29, ay = 62, bx = this.gx, by = this.gy - this.lift * 6, sag = Math.max(2, 26 - Math.hypot(bx - ax, by - ay) * .4); K.line(g, [ax, ay, (ax + bx) / 2, Math.max(ay, by) + sag, bx, by], 2.2, '#8a5a2c'); K.line(g, [ax, ay - .5, (ax + bx) / 2, Math.max(ay, by) + sag - .5, bx, by - .5], 1, '#f3c98a'); }
      this.hand(g, () => { g.rotate(.35 + clamp(this.px.v * .002, -.2, .2)); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: -.7 }, g => { K.ell(g, -2, 0, 3, 8, '#8a5a2c'); }); }, 8);
    }
  }
  MH.JOBS.pram = Pram;
})(window.MH);
