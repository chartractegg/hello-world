// RAZOR. Wants: strokes straight down. Hates: sideways. Every slip costs a scrap of tissue; three and he has had enough.
(function (MH) {
  const { clamp, lerp, damp, smooth, TAU, mix } = MH, K = MH.Kit;
  const X0 = 9, X1 = 59, Y0 = 41, Y1 = 77, GX = 25, GY = 18, S = 4;
  const jaw = (x, y) => { // foam-able skin
    const u = (x - 34) / 23, top = 48 - 5 * Math.abs(u), bot = 74.5 - 14 * Math.pow(Math.abs(u), 2.6); return Math.abs(u) < 1 && y > top && y < bot && Math.pow((x - 34) / 8.4, 2) + Math.pow((y - 59.6) / 4.6, 2) > 1 && !(Math.abs(x - 34) < 6 && y < 51); };
  const LOOKS = [
    { skin: ['#f0a98a', '#e2614f'], sh: ['#d17e66', '#b23a36'], hair: ['#4b3040', '#3a2432'], cape: '#3f7fb5', wall: ['#dfe9e6', 'tile', '#f3f8f6', '#9fd0d0'], rail: ['#d6536a', '#f4a3b0'] },
    { skin: ['#9d6346', '#b8452f'], sh: ['#7b4631', '#8a2f25'], hair: ['#291b21', '#1d1318'], cape: '#8a3f6b', wall: ['#efe2e7', 'tile', '#faf3f5', '#e9b3c0'], rail: ['#2f7f86', '#7cc4c0'] },
    { skin: ['#f8c9ae', '#ec6d57'], sh: ['#dd9b7e', '#bf443a'], hair: ['#c75a2c', '#9f4220'], cape: '#2f7d6b', wall: ['#e3ead4', 'tile', '#f4f7ea', '#aec98f'], rail: ['#7a4fa0', '#b795d6'] }
  ];
  class Razor extends MH.Job {
    constructor(o) {
      super('razor', o); this.nicks = []; this.side = 0; this.cool = 0; this.wince = 0; this.last = null; this.fidget = 0;
      this.cell = new Float32Array(GX * GY); this.total = 0;
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) if (jaw(lerp(X0, X1, (i + .5) / GX), lerp(Y0, Y1, (j + .5) / GY))) { this.cell[j * GX + i] = 1; this.total++; }
      this.left = this.total;
      const c = this.foam = K.sheet((X1 - X0) * S, (Y1 - Y0) * S), q = c.getContext('2d'); q.scale(S, S); q.translate(-X0, -Y0); this.fg = q;
      const pts = []; for (let k = 0; k < 620; k++) { const x = lerp(X0, X1, this.r()), y = lerp(Y0, Y1, this.r()); if (jaw(x, y)) pts.push([x, y, 1.6 + this.r() * 2.2]); }
      for (const p of pts) K.ell(q, p[0] + .8, p[1] + 1.1, p[2], p[2], '#b7cfe0'); for (const p of pts) K.ell(q, p[0], p[1], p[2], p[2], '#f4f9fc'); for (const p of pts) if (p[2] > 2.6) K.ell(q, p[0] - .7, p[1] - .8, p[2] * .45, p[2] * .4, '#ffffff');
      this.globs = 0;
    }
    work(dt, h) {
      if (this.state !== 'work') return;
      const on = h.down && jaw(h.x, h.y), hw = 6.8 / Math.sqrt(this.need); this.touch = on ? 1 : 0; this.cool -= dt;
      if (on) {
        const side = Math.abs(h.vx) > Math.abs(h.vy) * 1.15 && Math.abs(h.vx) > 55;
        if (h.vy > 25 && !side) {
          const q = this.fg, a = this.last || h; q.save(); q.globalCompositeOperation = 'destination-out'; q.beginPath(); q.moveTo(a.x - hw, a.y - 2.4); q.lineTo(a.x + hw, a.y - 2.4); q.lineTo(h.x + hw, h.y + 2.2); q.lineTo(h.x - hw, h.y + 2.2); q.closePath(); q.fill(); q.restore();
          let n = 0; for (let j = 0; j < GY; j++) { const y = lerp(Y0, Y1, (j + .5) / GY); if (y < Math.min(a.y, h.y) - 2.6 || y > h.y + 2.4) continue; for (let i = 0; i < GX; i++) { const k = j * GX + i; if (this.cell[k] && Math.abs(lerp(X0, X1, (i + .5) / GX) - h.x) < hw) { this.cell[k] = 0; n++; } } }
          if (n) { this.left -= n; this.globs = Math.min(1, this.globs + n * .02); this.started = true; this.content = Math.max(this.content, 2.1); if (this.r() < .25) this.puffs.add({ x: h.x + (this.r() - .5) * 12, y: h.y + 3, vx: (this.r() - .5) * 20, vy: 10, g: 160, r: 1 + this.r() * 1.4, c: '#f4f9fc', t: .7 }); }
          else if (this.left < this.total * .5) this.content = Math.max(this.content, .5);
          this.progress = clamp((1 - this.left / this.total) / .87); this.side = Math.max(0, this.side - dt * 12); if (this.progress >= 1) { this.fg.clearRect(0, 0, 100, 100); this.finish(); }
          this.last = { x: h.x, y: h.y };
        } else this.last = null;
        if (side) { this.side += Math.abs(h.vx) * dt; this.wince = Math.max(this.wince, .5); if (this.side > 8 && this.cool <= 0) this.nick(h); }
      } else { this.last = null; this.side = Math.max(0, this.side - dt * 20); this.globs = Math.max(0, this.globs - dt * .6); }
      this.fidget += dt; this.wince = Math.max(0, this.wince - dt);
      this.danger = Math.min(1, this.nicks.length / 3 * .82 + clamp(this.side / 8) * .22);
    }
    nick(h) { this.nicks.push([h.x, h.y, this.r() * 1 - .5]); this.side = 0; this.cool = .6; this.wince = 1; this.emit('nick'); this.why = 'SIDEWAYS'; this.puffs.add({ x: h.x, y: h.y, r: 2, r1: 11, c: '#ff4d4d', k: 'ring', t: .35 }); if (this.nicks.length >= 3) this.fail('razor'); }
    paintBack(g) {
      const v = LOOKS[this.look % 3]; K.wall(g, ...v.wall);
      K.rect(g, -4, 24, 108, 4.6, v.rail[0]); K.rect(g, -4, 25.4, 108, 1.4, v.rail[1]);
      // the suit he is supposed to be wearing by now
      K.line(g, [80, 9, 80, 14], 1.2, '#6b6472'); K.line(g, [67, 22, 80, 13, 93, 22], 1.6, '#8a5a2c'); K.blob(g, [66, 24, 80, 17, 94, 24, 97, 60, 96, 86, 64, 86, 63, 60], '#26365e'); K.blob(g, [66, 24, 80, 17, 80, 17, 80, 86, 64, 86, 63, 60], '#33477a'); K.poly(g, [73, 20, 80, 46, 87, 20], '#fffdf6'); K.poly(g, [72, 20, 80, 47, 75, 52, 68, 24], '#26365e'); K.poly(g, [88, 20, 80, 47, 85, 52, 92, 24], '#1b2848'); K.poly(g, [75, 23, 80, 25.4, 75, 28], '#d6536a'); K.poly(g, [85, 23, 80, 25.4, 85, 28], '#b53a52'); K.ell(g, 80, 25.4, 1.4, 1.6, '#8f2a40'); K.ell(g, 80, 60, 1, 1, '#0f1830'); K.ell(g, 80, 70, 1, 1, '#0f1830'); K.ell(g, 70, 40, 2.6, 2.6, '#fffdf6'); K.ell(g, 70, 40, 1.1, 1.1, '#e7a3b3');
    }
    draw(g) {
      const m = K.mood(this), ok = this.state === 'done', bad = this.state === 'bad', t = this.t, w = this.wince, br = Math.sin(t * 2.1) * .4, red = clamp(this.danger * .8 + (bad ? .4 : 0));
      const V = LOOKS[this.look % 3], [H0, H1] = V.hair, skin = mix(...V.skin, red), sh = mix(...V.sh, red), jx = w > .6 ? Math.sin(t * 70) * .8 : 0;
      g.save(); g.translate(jx, br);
      K.blob(g, [-6, 114, -4, 92, 12, 82, 24, 78, 44, 78, 56, 82, 72, 92, 76, 114], V.cape); for (let i = 0; i < 5; i++) K.line(g, [4 + i * 14.5, 114, 12 + i * 11, 86], 3, '#e9f3f7'); // barber's cape
      K.rr(g, 23, 66, 22, 18, 6, sh); K.blob(g, [18, 82, 34, 88, 50, 82, 49, 78, 34, 82, 19, 78], '#fffdf6');
      for (const s of [-1, 1]) { K.ell(g, 34 + s * 24, 42, 5, 7.4, s < 0 ? skin : sh); K.ell(g, 34 + s * 24.3, 42.4, 2.4, 4.2, sh); }
      K.lit(g, () => K.blob(g, [10.5, 40, 12, 24, 21, 12, 34, 9, 47, 12, 56, 24, 57.5, 40, 55, 60, 46, 72, 34, 76, 22, 72, 13, 60]), skin, sh, -3.4, -1.4);
      // comb-over doing its best
      if (this.look % 3 === 0) { for (let i = 0; i < 7; i++) K.line(g, [13 + i * .5, 25 - i * 1.6, 24 + i * 2, 11 - i * .6 + (w ? Math.sin(t * 40 + i) * .8 : 0), 50 + i * .7, 15 + i * 1.7], 1.15, H0); }
      else if (this.look % 3 === 1) for (let i = 0; i < 15; i++) { const a = Math.PI * (1.02 + i / 14 * .96); K.ell(g, 34 + Math.cos(a) * 21.5, 26 + Math.sin(a) * 15 + (w ? Math.sin(t * 40 + i) * .6 : 0), 5, 4.8, i % 2 ? H0 : H1); }
      else { K.blob(g, [11, 27, 11.6, 13, 22, 3, 40, .6, 53, 6, 58, 19, 57, 27, 51, 17, 36, 14.6, 19, 18], H0); K.brush(g, 17, 14, 30, 5, 48, 8, 1.6, H1); }
      K.blob(g, [9.5, 38, 10, 24, 14, 22, 13.5, 34], H0); K.blob(g, [58.5, 38, 58, 24, 54, 22, 54.5, 34], H1);
      // shaved shadow and mouth
      K.mouth(g, 34, 59.4, 10, bad ? -1 : ok ? 1 : m.mood * .6 - w * .5, ok ? .34 : bad ? 0 : Math.max(m.open * .5, w * .35));
      if (this.left > 0 && !ok) g.drawImage(this.foam, X0, Y0, X1 - X0, Y1 - Y0);
      if (ok) for (const s of [-1, 1]) K.ell(g, 34 + s * 15, 53, 4.6, 3.2, 'rgba(232,80,80,.4)');
      for (const n of this.nicks) { g.save(); g.translate(n[0], n[1]); g.rotate(n[2]); K.poly(g, [-3, -2.4, 2.6, -3, 3.2, 2.2, -2.2, 2.8], '#fffdf6'); K.ell(g, .2, 0, 1.3, 1.2, '#e02f3e'); g.restore(); }
      const lx = clamp((this.gx - 34) / 26, -1, 1), ly = clamp((this.gy - 34) / 26, -1, 1);
      K.eyes(g, 34, 34, 9, 5.4, { ...m, skin, lx: ok ? 0 : lx, ly: ok ? 0 : ly, lid: ok ? .35 : bad ? .42 : clamp(m.lid * .7 - w * .4 + this.blink), pupil: lerp(.5, .3, Math.max(w, this.danger)) });
      K.brows(g, 34, 28, 9.4, 11, bad ? -1 : ok ? .1 : Math.max(m.tilt, w * .9), m.lift + w * 2, 1.7, H0);
      K.lit(g, () => K.blob(g, [31, 38, 34, 34, 37, 38, 41, 47, 38, 52, 30, 52, 27, 47]), mix(skin, '#e2614f', .28), sh, -1.6, -1);
      if (this.danger > .45 && !bad) K.drops(g, 34, 16, 4, t); if (ok && this.endT < 1.2) K.star(g, 47, 66, 5 * Math.sin(Math.min(1, this.endT) * 3.14), '#fff', t * 2);
      g.restore(); this.puffs.draw(g);
      this.hand(g, () => { g.rotate(clamp(-(this.h ? this.h.vx : 0) * .0008, -.16, .16)); const hw = 6.8 / Math.sqrt(this.need); g.save(); g.rotate(-.5); K.line(g, [0, 2, 0, 28], 3.6, '#6e7a86'); K.line(g, [-.5, 2, -.5, 28], 1.6, '#e3eaee'); g.translate(0, 19); g.rotate(.2); K.gloveGrip(g, { lag: this.lag.x, wig: this.wigs(), cuffA: -.2 }); g.restore();
        K.rr(g, -hw - .5, -2.4, hw * 2 + 1, 5, 1.6, '#6e7a86'); K.rr(g, -hw, -2, hw * 2, 3.2, 1.2, '#e3eaee'); K.rect(g, -hw + .5, 1.6, hw * 2 - 1, .9, '#fffdf6'); if (this.globs > .05) for (let i = 0; i < 5; i++) K.ell(g, -5 + i * 2.5, 2.4, 2.4 * this.globs, 2 * this.globs, '#f4f9fc'); }, 6);
    }
  }
  MH.JOBS.razor = Razor;
})(window.MH);
