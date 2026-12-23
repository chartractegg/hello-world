// Drawing kit: flat gouache shapes lit from the upper left, expressive faces, and the glove.
// Everything is drawn in "scene units": a window opening is 100 wide and 110 tall.
(function (MH) {
  const { TAU, clamp, lerp, mix, rgba } = MH;
  const K = MH.Kit = {};

  // ---- shapes ---------------------------------------------------------------
  K.fill = (g, c) => { g.fillStyle = c; g.fill(); };
  K.ell = (g, x, y, rx, ry, c, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); if (c) { g.fillStyle = c; g.fill(); } };
  K.rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); }; // Safari before 16
  K.rr = (g, x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (c) { g.fillStyle = c; g.fill(); } };
  K.poly = (g, pts, c) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[0], pts[1]); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } };
  // Closed soft shape through points (Catmull-Rom turned into beziers).
  K.blob = (g, p, c) => {
    const n = p.length / 2, X = i => p[((i + n) % n) * 2], Y = i => p[((i + n) % n) * 2 + 1];
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (let i = 0; i < n; i++)
      g.bezierCurveTo(X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6,
        X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6, X(i + 1), Y(i + 1));
    g.closePath(); if (c) { g.fillStyle = c; g.fill(); }
  };
  // Form with one shadow plane: `path` is called twice, once to clip.
  K.lit = (g, path, base, shadow, dx = -3, dy = -2) => {
    g.save(); path(); g.fillStyle = shadow; g.fill(); g.clip();
    g.translate(dx, dy); path(); g.fillStyle = base; g.fill(); g.restore();
  };
  K.line = (g, pts, w, c, cap = 'round') => {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
    else if (pts.length === 8) g.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
    else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.lineCap = cap; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = c; g.stroke();
  };
  // Brush mark: thick in the middle, tapering at both ends.
  K.brush = (g, x0, y0, cx, cy, x1, y1, w, c) => {
    const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1, ox = nx / l * w, oy = ny / l * w;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx + ox, cy + oy, x1, y1); g.quadraticCurveTo(cx - ox, cy - oy, x0, y0);
    g.fillStyle = c; g.fill(); g.lineWidth = w * .35; g.strokeStyle = c; g.lineJoin = 'round'; g.stroke();
  };

  // ---- faces ----------------------------------------------------------------
  const INK = K.INK = '#2b2030';
  // One eye. lid 0 = wide open, 1 = shut. Eyes follow the glove, which does most of the acting.
  K.eye = (g, x, y, r, lookX, lookY, lid, skin, pupil = .5, lower = 0) => {
    if (lid > .93) { K.brush(g, x - r, y, x, y + r * .7, x + r, y, r * .16, INK); return; }
    g.save(); K.ell(g, x, y, r, r * 1.05, '#fffdf6'); g.clip();
    const lx = clamp(lookX, -1, 1) * r * .48, ly = clamp(lookY, -1, 1) * r * .45;
    K.ell(g, x + lx, y + ly, r * pupil, r * pupil, INK);
    K.ell(g, x + lx - r * .17, y + ly - r * .2, r * .15, r * .15, '#fffdf6');
    g.fillStyle = skin; g.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.3 * lid);
    if (lower) g.fillRect(x - r * 1.2, y + r * (1.1 - 1.3 * lower), r * 2.4, r * 2);
    g.restore();
    if (lid > .02) { g.beginPath(); const yy = y - r * 1.2 + r * 2.3 * lid; const hw = Math.sqrt(Math.max(0, 1 - Math.pow((yy - y) / r, 2))) * r; g.moveTo(x - hw, yy); g.lineTo(x + hw, yy); g.lineWidth = r * .22; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke(); }
    else { g.beginPath(); g.ellipse(x, y, r, r * 1.05, 0, Math.PI * 1.12, Math.PI * 1.88); g.lineWidth = r * .18; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke(); }
  };
  K.eyes = (g, x, y, gap, r, o) => { for (const s of [-1, 1]) K.eye(g, x + s * gap, y, r, o.lx, o.ly, clamp(o.lid + (o.wink === s ? 1 : 0)), o.skin, o.pupil, o.lower); };
  // Brows: tilt > 0 worried, tilt < 0 cross.
  K.brows = (g, x, y, gap, w, tilt, lift, thick, c) => {
    for (const s of [-1, 1]) {
      const inn = y - lift - tilt * w * .5, out = y - lift + tilt * w * .5;
      K.brush(g, x + s * (gap - w * .5), inn, x + s * gap, Math.min(inn, out) - w * .18, x + s * (gap + w * .55), out, thick, c);
    }
  };
  // Mouth: mood -1..1 bends it, open 0..1 opens it.
  K.mouth = (g, x, y, w, mood, open, o = {}) => {
    const b = mood * w * .42;
    if (open < .06) { K.brush(g, x - w / 2, y - b * .4, x, y + b, x + w / 2, y - b * .4, w * .07, INK); return; }
    const h = open * w * .95;
    g.save(); g.beginPath(); g.moveTo(x - w / 2, y - b * .4);
    g.quadraticCurveTo(x, y - h * .35 + b * .6, x + w / 2, y - b * .4); g.quadraticCurveTo(x + w * .42, y + h + b * .5, x, y + h + b * .5); g.quadraticCurveTo(x - w * .42, y + h + b * .5, x - w / 2, y - b * .4);
    g.fillStyle = '#5b1626'; g.fill(); g.clip();
    if (!o.noTeeth) K.rect(g, x - w * .4, y - h * .4 + b * .1, w * .8, h * .42, '#fffdf6');
    K.ell(g, x, y + h * 1.05 + b * .5, w * .3, h * .42, '#e8697a'); g.restore();
  };
  // Turns a job's happy/danger into face settings (blend-shape style parameters).
  K.mood = (job, h) => {
    const d = job.danger, p = job.happy;
    return {
      mood: clamp(p * .9 - d * 1.5, -1, 1), alarm: clamp(d * 1.25), tilt: d > .25 ? lerp(0, .9, (d - .25) / .75) : -.12,
      lift: d * 2.4 + p * .5, open: clamp((d - .45) * 1.8),
      lid: clamp(.28 + p * .22 - d * .5 + (job.blink || 0)), pupil: lerp(.52, .34, d),
      lx: 0, ly: 0
    };
  };

  // ---- the glove --------------------------------------------------------------
  const G = K.glove = { base: '#ffc917', dark: '#de9a06', edge: '#9a6200', hi: '#fff0a3', in: '#6b4300' };
  const capsule = (g, a, w) => { // finger: contour, shadow side, lit side, highlight
    K.line(g, a, w + 1.5, G.edge); K.line(g, a, w, G.dark);
    const o = a.map((v, i) => v + (i % 2 ? -.45 : -.75)); K.line(g, o, w * .74, G.base);
    const q = a.map((v, i) => v + (i % 2 ? -.6 : -w * .25)); K.line(g, q, w * .16, G.hi);
  };
  const cuff = (g, lag, len = 13) => { // empty rolled cuff, trailing the hand (follow-through)
    g.save(); g.rotate(lag);
    g.beginPath(); g.moveTo(-8.2, -2); g.quadraticCurveTo(-7.2, len * .5, -10.5, len); g.lineTo(10.5, len); g.quadraticCurveTo(7.2, len * .5, 8.2, -2); g.closePath();
    g.lineWidth = 1.5; g.strokeStyle = G.edge; g.stroke(); g.fillStyle = G.dark; g.fill();
    g.beginPath(); g.moveTo(-8.2, -2); g.quadraticCurveTo(-7.2, len * .5, -10.5, len); g.lineTo(4, len); g.quadraticCurveTo(3, len * .5, 4, -2); g.closePath(); g.fillStyle = G.base; g.fill();
    K.line(g, [-6.4, 1, -5.8, len * .5, -7.6, len - 2], .9, G.hi);
    K.ell(g, 0, len, 11.2, 3.6, G.edge); K.ell(g, 0, len, 10.4, 3, G.base); K.ell(g, 0, len + .3, 8.4, 1.9, G.in);
    g.restore();
  };
  // Back of an open hand, fingers up. o: {curl, splay, lag, wig[]}
  K.gloveFlat = (g, o = {}) => {
    const curl = o.curl || 0, sp = o.splay ?? 1, w = o.wig || [0, 0, 0, 0];
    g.save(); g.translate(0, 10); cuff(g, o.lag || 0); g.restore();
    capsule(g, [-6, 7, -13, 4, -15.5 + curl * 3, -4 + w[0] * .5], 5.6);
    K.blob(g, [-9.4, -4, 0, -7, 9.4, -4, 10, 5, 7.5, 12, -7.5, 12, -10, 5], G.edge);
    K.blob(g, [-8.6, -4, 0, -6.4, 8.8, -4, 9.2, 5, 7, 11.4, -7, 11.4, -9.2, 5], G.dark);
    K.blob(g, [-8.6, -4, -1, -6.4, 6.6, -4.4, 6.4, 4, 4, 11, -7, 11.2, -9.2, 5], G.base);
    const L = [12.5, 15, 14.2, 11], X = [-6.9, -2.3, 2.4, 6.9], A = [-.2, -.06, .07, .23];
    for (let i = 3; i >= 0; i--) {
      const a = A[i] * sp + w[i] * .05, l = L[i] * (1 - curl * .45), dx = Math.sin(a), dy = -Math.cos(a);
      capsule(g, [X[i], -3, X[i] + dx * l * .55, -3 + dy * l * .55, X[i] + dx * l + w[i] * .7, -3 + dy * l], 5);
    }
    K.line(g, [-5.5, -.4, -4.6, .5], .7, G.dark); K.line(g, [-1, -1, 0, -.1], .7, G.dark); K.line(g, [3.4, -.6, 4.4, .3], .7, G.dark);
  };
  // Fist round a handle that runs along local y. drawTool is painted between palm and fingers.
  K.gloveGrip = (g, o = {}, drawTool) => {
    g.save(); g.translate(5, 6); g.rotate((o.cuffA ?? -.9)); cuff(g, o.lag || 0, 12); g.restore();
    K.blob(g, [-6, -9, 4, -10, 9.4, -4, 9.6, 5, 3, 10.4, -6, 8], G.edge);
    K.blob(g, [-5.4, -8.2, 4, -9.2, 8.6, -4, 8.8, 5, 3, 9.6, -5.4, 7.4], G.dark);
    if (drawTool) drawTool(g);
    const w = o.wig || [0, 0, 0, 0];
    for (let i = 3; i >= 0; i--) { const y = -6 + i * 4.3; capsule(g, [7.2 - Math.abs(i - 1.5) * .7, y + .6, 0, y - .5 + w[i] * .2, -5.4 + i * .3, y + .7], 4.3); }
    capsule(g, [6.6, 4.4, 5, -5, -.6, -9.6 + w[0] * .3], 4.9);
  };

  // ---- odds and ends ----------------------------------------------------------
  // Pooled particles (steam, foam, crumbs, stars). One flat array, recycled when full.
  class Puffs {
    constructor(n = 90) { this.a = Array.from({ length: n }, () => ({ on: false })); this.i = 0; }
    add(o) { const p = this.a[this.i = (this.i + 1) % this.a.length]; p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0; p.g = o.g || 0; p.drag = o.drag || 0; p.r = o.r || 2; p.r1 = o.r1 ?? p.r; p.c = o.c || '#fff'; p.life = p.t = o.t || 1; p.a = o.a ?? 1; p.k = o.k || 'dot'; p.rot = o.rot || 0; p.w = o.w || 0; p.on = true; }
    step(dt) { for (const p of this.a) if (p.on) { p.t -= dt; if (p.t <= 0) { p.on = false; continue; } p.vy += p.g * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.w * dt; } }
    draw(g, layer) {
      for (const p of this.a) if (p.on && (p.layer || 0) === (layer || 0)) {
        const f = 1 - p.t / p.life, r = lerp(p.r, p.r1, f); g.globalAlpha = p.a * Math.min(1, (1 - f) * 2.2);
        if (p.k === 'dot') K.ell(g, p.x, p.y, r, r, p.c);
        else if (p.k === 'ring') { g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.lineWidth = Math.max(.2, 1.6 * (1 - f)); g.strokeStyle = p.c; g.stroke(); }
        else { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); if (p.k === 'chip') K.rect(g, -r, -r * .5, r * 2, r, p.c); else if (p.k === 'heart') { K.blob(g, [0, -r * .3, r * .55, -r, r * 1.1, -r * .3, 0, r * 1.1, -r * 1.1, -r * .3, -r * .55, -r], p.c); } else if (p.k === 'star') K.star(g, 0, 0, r, p.c); else if (p.k === 'zzz') { g.fillStyle = p.c; g.font = `800 ${r * 3}px 'Londrina Solid',sans-serif`; g.fillText('z', 0, 0); } g.restore(); }
      }
      g.globalAlpha = 1;
    }
  }
  K.Puffs = Puffs;
  K.star = (g, x, y, r, c, rot = 0) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = c; g.fill(); };
  K.drops = (g, x, y, n, t, c = '#bfe9ff') => { for (let i = 0; i < n; i++) { const f = (t * 1.4 + i / n) % 1, s = i % 2 ? 1 : -1; K.ell(g, x + s * (3 + f * 9), y - Math.sin(f * 3.1) * 7 + f * 6, 1.1, 1.7, c); } };
  // Offscreen canvas helper.
  K.sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
})(window.MH);
