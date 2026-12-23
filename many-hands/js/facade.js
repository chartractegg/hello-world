// The block: a concrete panel building somebody repainted with great confidence.
// World units match scene units. 4 columns x 10 rows; every level is a 2x2 group of windows.
(function (MH) {
  const { clamp, lerp, TAU, rng, mix, rgba } = MH, K = MH.Kit;
  const B = MH.B = { CW: 113, CH: 138, OX: 6.5, OY: 13, W: 100, H: 110, cols: 4, rows: 10 };
  B.w = B.cols * B.CW; B.h = B.rows * B.CH;

  // Colour script: overcast morning at the bottom floor, evening by the time you reach the roof.
  const SKY = [['#c3dbe6', '#e9efee'], ['#b4d6ea', '#eaf1ef'], ['#a2d0ee', '#e6f2f3'], ['#93c9f0', '#def0f6'], ['#8cc3ee', '#e4eef2'], ['#8dbce6', '#f3e6d8'], ['#8fb0db', '#fbd9bd'], ['#8b9fd0', '#fcc3a0'], ['#7c86bd', '#f7a58d'], ['#5a63a0', '#ef8a80'], ['#3f4a86', '#e87a7c']];
  MH.skyAt = q => { const f = clamp(q, 0, 10), i = Math.min(9, f | 0), t = f - i; return [mix(SKY[i][0], SKY[i + 1][0], t), mix(SKY[i][1], SKY[i + 1][1], t)]; };
  MH.duskAt = q => MH.smooth(5.5, 10, q);

  // The supergraphic. Drawn in world space, clipped per panel, so it flows across the seams.
  B.mural = (g, seed = 0) => {
    const w = B.w, h = B.h, S = [['#86c9dd', '#f7b48c', '#dc4d6c', '#fdf7ea'], ['#f3a9a0', '#7fc6c0', '#3f63a8', '#fdf7ea'], ['#b9d38a', '#f6c0a8', '#2f7f9e', '#fdf7ea'], ['#b7b2dd', '#f7b48c', '#2f8f8a', '#fdf7ea']][seed % 4];
    K.rect(g, 0, 0, w, h, S[0]);
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .74); g.bezierCurveTo(w * .9, h * .72, w * -.1, h * .42, w, h * .3); g.lineTo(w, h * .52); g.bezierCurveTo(w * .25, h * .62, w * 1.1, h * .84, w * .55, h); g.closePath(); K.fill(g, S[1]);
    g.beginPath(); g.moveTo(0, h * .7); g.bezierCurveTo(w * .85, h * .69, w * -.15, h * .38, w, h * .265); g.lineTo(w, h * .29); g.bezierCurveTo(w * -.08, h * .41, w * .92, h * .715, 0, h * .73); g.closePath(); K.fill(g, S[2]);
    K.ell(g, w * .22, h * .155, 150, 150, S[3]); K.ell(g, w * .22, h * .155, 118, 118, S[1]); K.ell(g, w * .22, h * .155, 84, 84, S[2]);
  };

  // One panel with its window frame. `interior` paints the opening (0..100 x 0..110) or is omitted for live rooms.
  B.panel = (g, cell, seed, interior) => {
    const x = cell.c * B.CW, y = cell.r * B.CH, r = rng(cell.i * 977 + seed * 31 + 5);
    g.save(); g.beginPath(); g.rect(0, 0, B.CW, B.CH); g.clip();
    g.save(); g.translate(-x, -y); B.mural(g, seed); g.restore();
    // weathering: streaks under the sill, then the seams between panels
    for (let i = 0; i < 7; i++) { const sx = 6 + r() * 101, l = 5 + r() * 10; g.globalAlpha = .1; K.rect(g, sx, 129, 1 + r() * 2, l, '#3a3050'); } g.globalAlpha = 1;
    K.rect(g, 0, 0, B.CW, 1, 'rgba(255,255,255,.5)'); K.rect(g, 0, 0, 1, B.CH, 'rgba(255,255,255,.4)'); K.rect(g, B.CW - 1.2, 0, 1.2, B.CH, 'rgba(50,35,80,.22)'); K.rect(g, 0, B.CH - 1.2, B.CW, 1.2, 'rgba(50,35,80,.26)');
    // frame, reveal, sill
    K.rect(g, B.OX - 1, B.OY - 7, B.W + 8, B.H + 11, 'rgba(50,35,80,.22)');
    K.rr(g, B.OX - 4, B.OY - 9, B.W + 8, B.H + 13, 1.5, '#fdfcf8'); K.rect(g, B.OX - 4, B.OY + B.H + 2.6, B.W + 8, 1.4, '#d4d3de'); K.rect(g, B.OX + B.W + 2.8, B.OY - 8, 1.2, B.H + 11, '#dcdbe6');
    K.rr(g, B.OX - 1.5, B.OY - 8.2, B.W + 3, 6.6, 2, '#e6e6ee'); K.rect(g, B.OX - 1.5, B.OY - 3.4, B.W + 3, 1.6, '#c3c3d2');
    g.save(); g.translate(B.OX, B.OY); g.beginPath(); g.rect(0, 0, B.W, B.H); g.clip(); K.rect(g, 0, 0, B.W, B.H, '#3c3558'); if (interior) interior(g); B.reveal(g); g.restore();
    K.rect(g, B.OX - 6, B.OY + B.H + 3, B.W + 12, 1.6, 'rgba(50,35,80,.25)'); K.rr(g, B.OX - 6, B.OY + B.H, B.W + 12, 4.4, 1, '#ffffff'); K.rect(g, B.OX - 6, B.OY + B.H + 3, B.W + 12, 1.4, '#c9c8d6');
    g.restore();
  };
  B.reveal = g => { let q = g.createLinearGradient(0, 0, 0, 9); q.addColorStop(0, 'rgba(25,14,50,.42)'); q.addColorStop(1, 'rgba(25,14,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 100, 9); q = g.createLinearGradient(0, 0, 5, 0); q.addColorStop(0, 'rgba(25,14,50,.32)'); q.addColorStop(1, 'rgba(25,14,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 5, 110); };
  // Roller blind, down to y (0..110), with its pull ring.
  B.blind = (g, y, col, ring = true, hint = 0) => {
    if (y > .5) { K.rect(g, 0, 0, 100, y, col); g.save(); g.beginPath(); g.rect(0, 0, 100, y); g.clip(); for (let i = 0; i < 8; i++) K.rect(g, i * 13 + 2, 0, 5, y, 'rgba(255,255,255,.28)'); const q = g.createLinearGradient(0, 0, 0, 14); q.addColorStop(0, 'rgba(25,14,50,.35)'); q.addColorStop(1, 'rgba(25,14,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 100, 14); g.restore(); K.rr(g, -1, y - 3, 102, 4.4, 2, '#fdfcf8'); K.rect(g, 0, y + 1.2, 100, 1.6, 'rgba(25,14,50,.25)'); }
    if (ring) { const x = 90, ry = y + 9 + hint * 3; K.line(g, [x, y, x, ry - 3], 1, '#fdfcf8'); g.beginPath(); g.arc(x, ry, 3.4, 0, TAU); g.lineWidth = 3.2; g.strokeStyle = 'rgba(29,18,48,.55)'; g.stroke(); g.lineWidth = 1.9; g.strokeStyle = hint > .01 ? '#ff5b4a' : '#fdfcf8'; g.stroke(); }
  };

  // ---- everyone who did not hire you --------------------------------------------
  const lace = (g, x, w, s) => { g.save(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.quadraticCurveTo(x + w - s * 14, 60, x + w - s * 4, 112); g.lineTo(x - 2, 112); g.closePath(); g.globalAlpha = .9; g.fillStyle = '#f7f6fb'; g.fill(); g.clip(); for (let i = 0; i < 7; i++) K.rect(g, x + i * w / 6, 0, 1.4, 112, 'rgba(120,110,160,.2)'); for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) K.ell(g, x + 4 + i * 8 + (j % 2) * 4, 8 + j * 13, 1.5, 1.5, 'rgba(120,110,160,.24)'); g.restore(); };
  const pot = (g, x, y, k, c) => { if (k === 0) { for (let i = 0; i < 7; i++) { const a = -2.6 + i * .35; K.line(g, [x, y - 8, x + Math.cos(a) * 8, y - 14, x + Math.cos(a) * 13, y - 10 + Math.sin(a) * 10], 1.4, '#4f9a55'); } for (let i = 0; i < 4; i++) K.ell(g, x - 7 + i * 5, y - 19 - (i % 2) * 4, 2.7, 2.7, '#e9476a'); } else if (k === 1) { K.rr(g, x - 3.4, y - 22, 6.8, 16, 3.4, '#3f8a58'); K.rr(g, x + 3, y - 18, 3.6, 8, 1.8, '#3f8a58'); for (let i = 0; i < 4; i++) K.line(g, [x - 2, y - 19 + i * 4, x - 3.4, y - 20 + i * 4], .5, '#e6f0df'); } else for (let i = 0; i < 5; i++) K.blob(g, [x, y - 8, x - 9 + i * 4.4, y - 20 - (i % 2) * 5, x - 7 + i * 4.4, y - 26 - (i % 2) * 5, x - 4 + i * 4.4, y - 19], i % 2 ? '#2f7a52' : '#4f9a55'); K.poly(g, [x - 6, y - 9, x + 6, y - 9, x + 4.6, y, x - 4.6, y], c); K.rect(g, x - 6.6, y - 10, 13.2, 2.4, mix(c, '#ffffff', .25)); };
  const DECO = {
    nets(g, r) { K.rect(g, 0, 0, 100, 110, r.pick(['#5a5488', '#6b5a7e', '#4d6286'])); K.ell(g, 70, 26, 9, 5, '#f7dfa0'); lace(g, -2, 44, 1); g.save(); g.translate(100, 0); g.scale(-1, 1); lace(g, -2, 44, 1); g.restore(); const n = r.int(1, 3); for (let i = 0; i < n; i++) pot(g, 24 + i * 26 + r() * 6, 110, r.int(0, 2), r.pick(['#c9694a', '#3f7fb5', '#fdf7ea'])); },
    blind(g, r) { K.rect(g, 0, 0, 100, 110, '#46406b'); pot(g, 24, 110, r.int(0, 2), '#c9694a'); B.blind(g, r.range(48, 100), r.pick(['#e9d9c6', '#c5d8de', '#d99a92', '#b5c7a5']), false); },
    watcher(g, r) { // every block has one, on her cushion, taking notes
      K.wall(g, '#8a6a52', 'stripe', '#7c5d47', '#b7946f', r); const hair = r.pick(['#dcd6e0', '#b9a7a0', '#8a5a78']), sk = r.pick(['#f0bd9e', '#e5ab8a', '#c98e6c']); g.save(); g.translate(50, 60 + r() * 5); g.rotate(r.range(-.06, .06));
      K.blob(g, [-34, 60, -32, 26, -14, 15, 14, 15, 32, 26, 34, 60], r.pick(['#4f7f6a', '#7a3f66', '#3f5f94'])); K.blob(g, [-20, 4, -20, -15, 0, -27, 20, -15, 20, 4, 0, 16], hair); for (let i = 0; i < 8; i++) K.ell(g, -18 + i * 5.2, -13 - Math.sin(i / 7 * 3.14) * 9, 5.4, 5, mix(hair, '#ffffff', i % 2 ? .15 : 0)); K.lit(g, () => K.blob(g, [-14, -4, -10, -12, 0, -14, 10, -12, 14, -4, 13, 7, 6, 15, 0, 17, -6, 15, -13, 7]), sk, mix(sk, '#8a3a4a', .3), -2, -1);
      const lx = r.range(-1, 1); K.eyes(g, 0, -1, 6, 3.6, { lx, ly: .3, lid: .45, skin: sk, pupil: .5 }); K.brows(g, 0, -6.4, 6, 6, -.5, .5, 1.1, mix(hair, '#2b2030', .3)); K.blob(g, [-2, 4.6, 0, 0, 2.2, 4.6, 0, 6.6], mix(sk, '#d9534f', .35)); K.mouth(g, 0, 10, 6, -.7, 0); g.restore();
      K.rr(g, 8, 92, 84, 17, 7, '#c0392f'); K.rr(g, 8, 92, 80, 13, 6, '#e2614f'); K.rr(g, 20, 86, 60, 11, 5.5, r.pick(['#4f7f6a', '#7a3f66', '#3f5f94'])); K.ell(g, 24, 91, 6, 5, sk); K.ell(g, 76, 91, 6, 5, sk); },
    duvet(g, r) { K.rect(g, 0, 0, 100, 110, '#4a4672'); K.rr(g, 10, 14, 34, 44, 1, '#6a6496'); g.save(); const c = r.pick([['#e9eef6', '#d9486b'], ['#fdf7ea', '#3f7fb5']]); K.blob(g, [8, 118, 9, 76, 18, 66, 50, 70, 82, 65, 92, 76, 93, 118], '#c5cadb'); K.blob(g, [8, 118, 8, 76, 17, 66, 48, 69, 78, 65, 87, 76, 88, 118], c[0]); g.clip(); for (let i = 0; i < 9; i++) K.rect(g, 6 + i * 11, 60, 3, 60, rgba(c[1], .6)); for (let i = 0; i < 5; i++) K.rect(g, 4, 70 + i * 11, 96, 3, rgba(c[1], .45)); g.restore(); },
    telly(g, r) { K.rect(g, 0, 0, 100, 110, '#2c2f58'); const q = g.createRadialGradient(68, 58, 4, 68, 58, 70); q.addColorStop(0, 'rgba(150,215,255,.75)'); q.addColorStop(1, 'rgba(150,215,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 100, 110); K.rr(g, 50, 42, 42, 32, 3, '#191a30'); K.rr(g, 53, 45, 36, 24, 2, '#c4ecff'); K.poly(g, [53, 69, 66, 55, 74, 62, 82, 52, 89, 60, 89, 69], '#5c9cc4'); K.rect(g, 56, 74, 30, 3, '#191a30'); K.blob(g, [4, 112, 6, 84, 14, 78, 12, 66, 22, 58, 32, 66, 30, 78, 40, 86, 42, 112], '#191a30'); K.rr(g, -4, 92, 54, 22, 8, '#22234a'); },
    fish(g) { K.wall(g, '#a9627a', 'dots', '#b97389', '#9a5169'); K.rr(g, 12, 58, 76, 46, 2, '#e9f3f7'); K.rect(g, 14, 64, 72, 38, '#5fb9cf'); K.rect(g, 14, 95, 72, 7, '#e7c79a'); for (const [x, y, c] of [[34, 76, '#ff8a4a'], [60, 84, '#fdf7ea'], [70, 72, '#d9486b']]) { K.ell(g, x, y, 6, 3.6, c); K.poly(g, [x + 5, y, x + 11, y - 4, x + 11, y + 4], c); K.ell(g, x - 3, y - .6, .9, .9, K.INK); } for (let i = 0; i < 3; i++) K.line(g, [22 + i * 5, 96, 20 + i * 6, 84, 24 + i * 5, 74], 1.8, '#2f8a5a'); pot(g, 80, 58, 1, '#c9694a'); K.rect(g, 0, 104, 100, 8, '#6d3b2e'); },
    ladder(g, r) { K.rect(g, 0, 0, 100, 110, '#d8d3dc'); K.rect(g, 0, 0, 58, 110, '#e9e6ec'); K.poly(g, [0, 0, 46, 0, 40, 70, 0, 82], r.pick(['#ee9b7f', '#8cc4d1', '#b9d38a'])); K.line(g, [40, 112, 56, 14], 3, '#a9713d'); K.line(g, [78, 112, 60, 14], 3, '#8a5a2c'); for (let i = 0; i < 5; i++) K.line(g, [43 + i * 2.8, 96 - i * 17, 75 - i * 3, 96 - i * 17], 2.4, '#c98d5a'); K.poly(g, [50, 28, 66, 28, 64, 40, 52, 40], '#fdfcf8'); K.rr(g, 14, 94, 20, 16, 2, '#c5ced0'); K.ell(g, 24, 94, 10, 2.6, '#ee9b7f'); },
    forsale(g, r) { K.rect(g, 0, 0, 100, 110, '#57607a'); g.globalAlpha = .4; K.poly(g, [0, 60, 60, 0, 86, 0, 0, 92], '#dfe9f2'); g.globalAlpha = 1; g.save(); g.translate(50, 58); g.rotate(-.05); K.rect(g, -36, -20, 72, 40, '#fdfcf8'); g.fillStyle = '#d9363e'; g.textAlign = 'center'; g.font = "900 19px 'Londrina Solid',sans-serif"; g.fillText(r.pick(['FOR SALE', 'SPRZEDAM', 'TO LET']), 0, 2); g.fillStyle = K.INK; g.font = "400 9px 'Londrina Solid',sans-serif"; g.fillText(r.pick(['quiet neighbours', 'has seen things', 'one owner, two dogs']), 0, 13); g.restore(); }
  };
  const NAMES = Object.keys(DECO);
  B.deco = (g, cell, seed) => { const r = rng(cell.i * 131 + seed * 17 + 3); const bag = rng(seed * 53 + (cell.i / NAMES.length | 0) * 7 + 11).shuffle(NAMES); DECO[bag[cell.i % NAMES.length]](g, r); };
  B.dish = (g, cell, seed) => { const r = rng(cell.i * 71 + seed); if (r() > .3) return; const x = 104, y = 132; K.line(g, [x - 4, y, x, y - 7], 1.6, '#6b6484'); K.ell(g, x, y - 9, 8, 9, '#b9bbcb', .5); K.ell(g, x - 1, y - 9.6, 7, 8, '#eceef4', .5); K.line(g, [x, y - 9, x - 9, y - 13], 1, '#6b6484'); K.ell(g, x - 9, y - 13, 1.6, 1.6, '#6b6484'); };

  // ---- sky, ground, roof -----------------------------------------------------------
  MH.paintSky = (g, W, H, q, camY, t) => {
    const s = MH.skyAt(q), gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, s[0]); gr.addColorStop(1, s[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const u = Math.max(W, 390) / 390, c = mix(s[1], '#ffffff', .55); for (let i = 0; i < 6; i++) { const x = ((i * 137 + t * (3 + i)) % 560 - 90) * u, y = ((i * 97) % 300 + 20) * u - camY * .06, w = (46 + i * 9) * u; g.globalAlpha = .75; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, w, w * .2, 0, 0, TAU); g.ellipse(x - w * .25, y - w * .13, w * .42, w * .22, 0, 0, TAU); g.ellipse(x + w * .3, y - w * .1, w * .36, w * .17, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
  };
  B.around = (g, q) => { // neighbours, lawn, entrance, all in world space
    const far = MH.skyAt(q)[1], y0 = B.h; for (const [x, w, h, k] of [[-420, 250, 760, .32], [B.w + 170, 280, 900, .32], [-190, 150, 430, .2], [B.w + 60, 150, 520, .2]]) { const c = mix(far, '#6f86b8', k + .1); K.rect(g, x, y0 - h, w, h, c); const d = mix(c, '#fff6d8', .5), e = mix(c, '#3f4a7a', .25); for (let j = 0; j < h / 44 - 1; j++) for (let i = 0; i < w / 40 - .5; i++) K.rect(g, x + 10 + i * 40, y0 - h + 16 + j * 44, 22, 22, (i * 7 + j * 3) % 5 ? e : d); }
    K.rect(g, -2000, y0, 5000, 900, '#7fae5c'); K.rect(g, -2000, y0, 5000, 14, '#95c06c'); K.poly(g, [B.w * .5 - 30, y0, B.w * .5 + 30, y0, B.w * .5 + 90, y0 + 900, B.w * .5 - 90, y0 + 900], '#c9c4cf');
    for (const [x, s] of [[-70, 1.2], [-180, .9], [B.w + 60, 1.1], [B.w + 170, 1.4]]) { K.rect(g, x - 5 * s, y0 - 70 * s, 10 * s, 76 * s, '#6d4a3a'); K.ell(g, x, y0 - 110 * s, 52 * s, 60 * s, '#4f8a4a'); K.ell(g, x - 12 * s, y0 - 122 * s, 38 * s, 42 * s, '#6aa55a'); }
  };
  B.plinth = g => { K.rect(g, -6, B.h, B.w + 12, 26, '#8b8699'); K.rect(g, -6, B.h, B.w + 12, 3, '#b3aebf'); };
  // Rooftop sign, the way Warsaw shops used to do it.
  B.roof = (g, t, lit) => {
    const w = B.w; K.rect(g, -8, -16, w + 16, 16, '#fdfcf8'); K.rect(g, -8, -3, w + 16, 3, '#c9c8d6'); K.rect(g, w * .82, -52, 54, 36, '#d7d5e2'); K.rect(g, w * .82 + 40, -52, 14, 36, '#b5b2c6'); K.rect(g, w * .82 - 3, -56, 60, 5, '#fdfcf8'); K.line(g, [w * .9, -56, w * .9, -96], 2, '#6b6484'); for (let i = 0; i < 4; i++) K.line(g, [w * .9 - 13 + i * 2, -92 + i * 8, w * .9 + 13 - i * 2, -92 + i * 8], 1.6, '#6b6484');
    g.strokeStyle = '#7d7896'; g.lineWidth = 2.4; g.beginPath(); for (let i = 0; i < 9; i++) { const x = 26 + i * 41; g.moveTo(x, -16); g.lineTo(x, -204); if (i < 8) { g.moveTo(x, -16); g.lineTo(x + 41, -106); g.moveTo(x + 41, -16); g.lineTo(x, -106); } } for (const y of [-24, -106, -112, -196]) { g.moveTo(20, y); g.lineTo(360, y); } g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = "900 108px 'Londrina Solid',Impact,sans-serif";
    const word = (s, y, x0, tw) => { let x = x0; const ws = [...s].map(c => g.measureText(c).width), sum = ws.reduce((a, b) => a + b, 0), k = tw / sum; [...s].forEach((c, i) => { g.save(); g.translate(x, y); g.scale(k, 1); g.fillStyle = '#7d1f3c'; g.fillText(c, 4 / k, 4); g.fillStyle = '#dc3f5f'; g.fillText(c, 0, 0); if (lit) { const on = !(c === 'D' && Math.sin(t * 9) > .9); g.lineWidth = 3.2; g.lineJoin = 'round'; g.strokeStyle = on ? '#fff3ee' : '#a85a68'; g.strokeText(c, 0, 0); g.fillStyle = on ? '#ff6a80' : '#8c3048'; g.fillText(c, 0, 0); } else { g.lineWidth = 2.6; g.lineJoin = 'round'; g.strokeStyle = '#fdf7ea'; g.strokeText(c, 0, 0); } g.restore(); x += ws[i] * k; }); };
    word('MANY', -112, 26, 326); word('HANDS', -22, 26, 326);
  };
})(window.MH);
