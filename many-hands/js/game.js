// The game: one hand, up to four rooms, a camera that climbs the building.
(function (MH) {
  const { clamp, lerp, damp, inOut, outBack, smooth, noise, rng, hash, mix, TAU, Spring } = MH, K = MH.Kit, B = MH.B, $ = id => document.getElementById(id);
  const cv = $('stage'), g = cv.getContext('2d', { alpha: false });
  const Snd = new Proxy({}, { get: (_, k) => (...a) => { const s = MH.Sound; if (s && typeof s[k] === 'function') try { return s[k](...a); } catch (e) { console.warn('sound', k, e); } } });

  // ---- save system: versioned plain data, tolerant of missing storage ----------------
  const KEY = 'manyhands.v1';
  const fresh = () => ({ v: 1, level: 0, stamps: {}, moves: {}, after: {}, best: 0, daily: {}, muted: false, longest: 0 });
  let save = fresh(); try { save = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };

  // ---- state ------------------------------------------------------------------------
  const G = MH.G = { mode: 'title', t: 0, W: 0, H: 0, dpr: 1, cells: [], live: [], level: 0, seed: 0, complaints: 0, time: 0, unison: 0, best: 0, trauma: 0, stop: 0, idle: 0, fails: 0, cam: { x: B.w / 2, y: 200, z: 1 }, tween: null, trace: [], moveGot: null, speed: 1, save };
  const hand = G.hand = { x: 74, y: 100, tx: 74, ty: 100, vx: 0, vy: 0, speed: 0, avg: 0, down: false, land: 0, press: false };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function buildCells() {
    G.cells = []; for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) { const i = r * B.cols + c; G.cells.push({ i, c, r, x: c * B.CW, y: r * B.CH, job: null, sheet: null, blind: 0, blindV: 0, pop: 0, out: null, shut: 0 }); }
  }
  // Which four windows belong to level n: up the building, turning back on itself.
  const blockOf = n => { const rp = B.rows / 2 - 1 - Math.floor(n / 2), right = n % 4 === 1 || n % 4 === 2; return { c: right ? 2 : 0, r: rp * 2 }; };
  const cellAt = (blk, at) => G.cells[(blk.r + (at >> 1)) * B.cols + blk.c + (at & 1)];

  // ---- layout -----------------------------------------------------------------------
  const L = {};
  function resize() {
    const W = G.W = innerWidth, H = G.H = innerHeight; G.dpr = Math.min(devicePixelRatio || 1, G.lowRes ? 1.5 : 2);
    cv.width = Math.round(W * G.dpr); cv.height = Math.round(H * G.dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const st = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat')) || 0, sb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;
    L.top = st + 48; const bw = B.CW * 2, bh = B.CH * 2, padMin = W > 600 ? clamp(H * .28, 215, 330) : clamp(H * .31, 158, 225), css = document.documentElement;
    L.side = W > H * 1.25 && H < 600; css.classList.toggle('side', L.side); // a phone on its side puts the mat beside the building instead of under it
    L.padW = L.side ? clamp(W * .35, 190, 340) : W; L.vw = L.side ? W - L.padW : W; L.cx = L.vw / 2; L.padLeft = W - L.padW;
    L.z = Math.min(L.vw / (bw + 2), (H - L.top - sb - (L.side ? 0 : padMin)) / bh); L.blockH = L.side ? H - L.top : bh * L.z;
    L.padTop = L.side ? L.top : L.top + L.blockH; L.padH = H - L.padTop - sb; L.pz = Math.min((L.padH - 18) / 114, (Math.min(L.padW, 520) - 28) / 104, W > 600 && !L.side ? 3 : 2.25); L.padX = L.padLeft + L.padW / 2; L.padY = L.padTop + L.padH / 2;
    L.titleZ = Math.min(L.vw / (B.w + 14), H / 640);
    css.style.setProperty('--pad-top', L.padTop + 'px'); css.style.setProperty('--pad-h', (H - L.padTop) + 'px'); css.style.setProperty('--pad-left', L.padLeft + 'px');
    for (const c of G.cells) c.sheet = null; terrazzo = null; if (!G.tween) G.cam = viewFor(G.mode);
  }
  const viewBlock = blk => ({ x: (blk.c + 1) * B.CW, y: (blk.r + 1) * B.CH, z: L.z, ax: L.cx, ay: L.top + L.blockH / 2 });
  const viewCell = c => { const z = Math.min((L.vw - 12) / B.CW, (L.blockH + (L.side ? 0 : 30)) / B.CH); return { x: c.x + B.CW / 2, y: c.y + B.CH / 2, z, ax: L.cx, ay: L.top + L.blockH / 2 }; };
  const viewTitle = () => ({ x: B.w / 2, y: -222, z: L.titleZ, ax: L.cx, ay: Math.max(26, G.H * .045) });
  const viewAll = (foot = 92) => { if (L.side) foot = 6; const z = Math.min((G.H - foot - 34) / (B.h + 260), L.vw / (B.w + 60)); return { x: B.w / 2, y: B.h + 30, z, ax: L.cx, ay: G.H - foot - 8 }; };
  const viewFor = m => m === 'title' ? viewTitle() : m === 'all' || m === 'end' ? viewAll() : G.solo ? viewCell(G.solo) : viewBlock(G.blk || blockOf(0));
  function go(view, dur, then) { G.tween = { a: { ...G.cam }, b: view, t: 0, dur: reduce ? Math.min(dur, .4) : dur, then }; }

  // ---- cached pictures ----------------------------------------------------------------
  const sheetScale = () => Math.min(L.z * G.dpr, 4);
  function sheetOf(c) {
    if (c.sheet) return c.sheet; const s = sheetScale(), sh = K.sheet(Math.ceil(B.CW * s), Math.ceil(B.CH * s)), q = sh.getContext('2d'); q.scale(s, s);
    if (c.job && c.frozen) B.panel(q, c, G.seed, q2 => room(q2, c)); else if (c.job) B.panel(q, c, G.seed); else B.panel(q, c, G.seed, q2 => B.deco(q2, c, G.seed));
    B.dish(q, c, G.seed); c.sheet = sh; return sh;
  }
  function backOf(c) { if (c.back) return c.back; const s = Math.min((G.solo ? viewCell(c).z : L.z) * G.dpr, 6), sh = K.sheet(Math.ceil(100 * s), Math.ceil(110 * s)), q = sh.getContext('2d'); q.scale(s, s); c.job.paintBack(q); return c.back = sh; }
  const BL = ['#e9d9c6', '#c5d8de', '#d99a92', '#b5c7a5'];
  // Everything seen through an open window.
  function room(q, c) {
    const j = c.job, sh = j.shake > 0 ? j.shake * j.shake : 0, tremor = j.state === 'work' && j.danger > .6 ? (j.danger - .6) * 1.6 : 0;
    q.save(); q.beginPath(); q.rect(0, 0, 100, 110); q.clip(); q.save();
    if (sh || tremor) q.translate(noise(G.t * 38 + c.i) * (sh * 5 + tremor), noise(G.t * 41 + c.i + 9) * (sh * 5 + tremor));
    if (j.flip) { q.translate(100, 0); q.scale(-1, 1); }
    q.drawImage(backOf(c), 0, 0, 100, 110); if (c.blind < .98) j.draw(q); q.restore();
    if (G.solo === c && G.ghost > .01) { const p = G.lv.path(G.ghostT % G.lv.span); q.globalAlpha = G.ghost * .5; q.drawImage(glove(), p.x - 24, p.y - 25, 48, 52); q.globalAlpha = 1; }
    if (j.state === 'work' && !c.frozen && (G.level === 0 ? j.happy : j.gold) > .03 && j.type !== 'burglar') { // a pleased window is lined in gold; when every window is, the mat starts to fill
      const beat = G.unisonOn ? .5 + .5 * Math.cos(G.beat * Math.PI * 2) : 0, w = (G.unisonOn ? 4.4 + 2.2 * beat : 2.6) * (G.level === 0 ? j.happy : j.gold); q.lineWidth = w; q.strokeStyle = '#ffd23c'; q.strokeRect(w / 2, w / 2, 100 - w, 110 - w); }
    if (j.state === 'work' && j.danger > .5) { const a = (j.danger - .5) * 2, p = .55 + .45 * Math.sin(G.t * lerp(7, 17, a)); q.lineWidth = 5 + a * 6; q.strokeStyle = `rgba(226,47,62,${a * p * .85})`; q.strokeRect(0, 0, 100, 110); }
    q.restore();
    if (j.state === 'work' && j.tag > .02) { const tx = j.tagText; q.save(); q.globalAlpha = Math.min(1, j.tag * 2); q.translate(50, 98 - Math.min(1, j.tag * 2) * 3); q.font = "900 11px 'Londrina Solid',sans-serif"; q.textAlign = 'center'; q.textBaseline = 'middle'; const w = q.measureText(tx).width + 10; K.rr(q, -w / 2, -7.2, w, 14.4, 7.2, '#d3202f'); q.fillStyle = '#fff'; q.fillText(tx, 0, .7); q.restore(); }
    if (c.out === 'done' || c.out === 'bad') { const e = clamp((c.outT || 0) * 5), s = lerp(2.4, 1, e), good = c.out === 'done', tx = good ? 'PAID' : j.why || 'COMPLAINT', col = good ? '#1f4fa0' : '#d3202f'; if (e > 0) { q.save(); q.globalAlpha = Math.min(1, e * 1.4); q.translate(good ? 24 : 50, good ? 13 : 95); q.rotate(good ? -.2 : -.07); q.scale(s, s); q.font = `900 ${good ? 12 : 13}px 'Londrina Solid',sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; const w = Math.min(92, q.measureText(tx).width + 9); K.rr(q, -w / 2, -8.4, w, 16.6, 2, 'rgba(255,253,246,.94)'); q.lineWidth = 1.5; q.strokeStyle = col; q.strokeRect(-w / 2 + 1.7, -6.8, w - 3.4, 13.4); q.fillStyle = col; q.fillText(tx, 0, .8, 86); q.restore(); } }
    B.reveal(q);
    const showRing = c.canBlind && j.state === 'work'; if (c.blind > .003 || showRing) B.blind(q, c.blind * 110, BL[c.i % 4], showRing, c.hint || 0);
    if (c.out === 'refused' && c.blind > .9) { q.save(); q.translate(50, 60); q.rotate(-.04); K.line(q, [-18, -12, 0, -34, 18, -12], .9, '#6b6484'); K.rr(q, -27, -13, 54, 26, 1.5, '#fffdf6'); q.fillStyle = K.INK; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = "400 14px 'Londrina Solid',sans-serif"; q.fillText('NO THANKS', 0, 1, 48); q.restore(); }
  }

  // ---- drawing --------------------------------------------------------------------------
  let gloveSprite = null, terrazzo = null;
  function glove() { if (gloveSprite) return gloveSprite; const s = K.sheet(240, 260), q = s.getContext('2d'); q.scale(5, 5); q.translate(24, 25); K.gloveFlat(q, {}); return gloveSprite = s; }
  function draw() {
    const { W, H, dpr, cam, t } = G, prog = G.mode === 'title' ? 1.6 : G.mode === 'end' ? 10 : G.dusk ?? 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = reduce ? 0 : G.trauma * G.trauma * 9; // trauma-based shake
    MH.paintSky(g, W, H, prog, cam.y, t);
    g.save(); g.translate(cam.ax + noise(t * 23) * sx, cam.ay + noise(t * 27 + 50) * sx); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
    const x0 = cam.x - cam.ax / cam.z, y0 = cam.y - cam.ay / cam.z, x1 = x0 + W / cam.z, y1 = y0 + H / cam.z;
    if (y1 > B.h - 40 || x0 < -8 || x1 > B.w + 8) B.around(g, prog); if (y1 > B.h) B.plinth(g); if (y0 < 0) B.roof(g, t, prog > 6 || (G.mode === 'title' && Math.sin(t * .7) > .2));
    const dusk = MH.duskAt(prog);
    for (const c of G.cells) if (c.x < x1 && c.x + B.CW > x0 && c.y < y1 && c.y + B.CH > y0) {
      const live = c.job && !c.frozen; g.save(); g.translate(c.x, c.y); g.drawImage(sheetOf(c), 0, 0, B.CW, B.CH);
      if (dusk > .01) { g.beginPath(); g.rect(0, 0, B.CW, B.CH); g.rect(B.OX, B.OY, 100, 110); g.fillStyle = `rgba(48,34,104,${dusk * .42})`; g.fill('evenodd'); if (!c.job) { const on = (c.i * .618) % 1 > .42; g.fillStyle = on ? `rgba(255,196,96,${dusk * .3})` : `rgba(30,22,72,${dusk * .62})`; g.fillRect(B.OX, B.OY, 100, 110); } }
      if (live) { const p = c.pop > 0 ? 1 + Math.sin(c.pop * 3.14) * .035 : 1, b = G.unisonOn && !reduce ? 1 + .008 * Math.max(0, Math.sin(G.beat * Math.PI * 2)) : 1; g.translate(B.OX + 50, B.OY + 55); g.scale(p * b, p * b); g.translate(-50, -55); if (c.demo) demoRoom(c); else room(g, c); }
      g.restore();
    }
    if (G.mode === 'all' || G.mode === 'end') overview();
    g.restore();
    if (['ready', 'play', 'result', 'pan', 'reveal'].includes(G.mode)) pad();
  }
  // Twelve live flats at once is a lot of drawing, so on the title each one repaints every other frame into its own small canvas.
  function demoRoom(c) {
    const k = G.cam.z * G.dpr, w = Math.ceil(100 * k), h = Math.ceil(110 * k); let sh = c.film;
    if (!sh || sh.width !== w) sh = c.film = K.sheet(w, h), sh.age = c.i; if (++sh.age % 2 === 0 || sh.age - c.i < 3) { const q = sh.getContext('2d'); q.setTransform(k, 0, 0, k, 0, 0); room(q, c); }
    g.drawImage(sh, 0, 0, w / k, h / k);
  }
  function pad() {
    const { H } = G, W = L.padW, hide = G.padHide || 0, x0 = L.padLeft + (L.side ? hide * (W + 10) : 0), y = L.padTop + (L.side ? 0 : hide * (H - L.padTop + 10)), z = L.pz;
    if (!terrazzo) { // lastryko: the stairwell floor of every block in the country
      const r = rng(7), h = Math.ceil((H - L.padTop + 20) * G.dpr); terrazzo = K.sheet(Math.ceil(W * G.dpr), Math.max(1, h)); const q = terrazzo.getContext('2d'); q.scale(G.dpr, G.dpr); K.rect(q, 0, 0, W, h, '#a7a3b5'); const n = Math.min(2600, W * (H - L.padTop) / 90); for (let i = 0; i < n; i++) { const x = r() * W, yy = r() * h / G.dpr, s = 1 + r() * r() * 5; K.poly(q, [x, yy - s, x + s * (.6 + r()), yy - s * .2, x + s * .4, yy + s * .8, x - s * .9, yy + s * .4], r.pick(['#8f8aa2', '#c9c5d3', '#e6e3ea', '#6f6a86', '#bd9aa0', '#d8d5df'])); } const lip = (a, b, c) => L.side ? K.rect(q, a, 0, b, h, c) : K.rect(q, 0, a, W, b, c); lip(0, 7, '#fdfcf8'); lip(7, 3, 'rgba(40,25,70,.35)'); lip(10, 7, 'rgba(40,25,70,.12)');
      q.translate(W / 2, L.padH / 2 + 3); q.scale(z, z); q.translate(-50, -55); K.rr(q, -1.5, .5, 106, 113, 4, 'rgba(40,25,70,.35)'); K.rr(q, -3, -2, 106, 113, 4, '#7a1f38'); K.rr(q, -3, -2, 106, 111.4, 4, '#93294a');
      for (let i = 0; i < 13; i++) for (let j = 0; j < 14; j++) K.ell(q, 5 + i * 7.5 + (j % 2) * 3.7 - 1.8, 5 + j * 7.7, 1.15, 1.15, '#7a1f38'); K.rect(q, 15, 45, 70, 21, '#93294a'); q.fillStyle = '#7a1f38'; q.font = "900 21px 'Londrina Solid',sans-serif"; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('WITAMY', 50, 56);
    }
    g.drawImage(terrazzo, x0, y, W, terrazzo.height / G.dpr);
    g.save(); g.translate(x0 + W / 2, y + L.padH / 2 + 3); g.scale(z, z); g.translate(-50, -55);
    // unison fills the border; when it closes, the gesture gets a name
    const u = clamp(G.unison / G.unisonNeed), per = 402; g.lineWidth = 2.4; g.strokeStyle = '#b8486a'; K.rr(g, 1, 2, 98, 105, 3); g.stroke(); if (u > 0) { g.setLineDash([per * u, per]); g.lineWidth = 3.4; g.strokeStyle = '#ffd23c'; K.rr(g, 1, 2, 98, 105, 3); g.stroke(); g.setLineDash([]); }
    // hint: a dotted path and a ghost glove
    if (G.ghost > .01) { const lv = G.lv, a = G.ghost; g.globalAlpha = a * .75; const T = G.lv.span || 1.4; for (let i = 0; i < 46; i++) { const p = lv.path(i / 46 * T); if (p.down) K.ell(g, p.x, p.y, 1.1, 1.1, '#ffd9a8'); } const p = lv.path(G.ghostT % T); g.globalAlpha = a * (p.down ? .9 : .4); g.drawImage(glove(), p.x - 15, p.y - 15.5 - (p.down ? 0 : 5), 30, 32.5); g.globalAlpha = 1; }
    // trail: wide and bright at the finger, thin and gone after a second
    const tr = G.trace; g.lineCap = 'round'; for (let i = 1; i < tr.length; i++) { const a = tr[i - 1], b = tr[i]; if (!a.d || !b.d) continue; const f = 1 - (G.t - b.t) / 1.3; if (f <= 0) continue; g.globalAlpha = f * .85; g.lineWidth = 1 + f * 4.4; g.strokeStyle = G.unisonOn ? '#ffd23c' : '#e88aa2'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } g.globalAlpha = 1;
    if (G.mode === 'play' || G.mode === 'ready') { g.globalAlpha = hand.down ? 1 : .55; g.drawImage(glove(), hand.x - 12, hand.y - 12.4 - (hand.down ? 0 : 3), 24, 26); g.globalAlpha = 1; }
    g.restore();
  }
  function overview() { // the building is the level select
    for (let n = 0; n < MH.LEVELS.length; n++) { const b = blockOf(n), x = b.c * B.CW, y = b.r * B.CH, open = n <= save.level; if (G.mode === 'end') continue; if (!open) { g.globalAlpha = .5; K.rect(g, x, y, B.CW * 2, B.CH * 2, '#2a2348'); g.globalAlpha = 1; continue; } const cur = n === save.level; if (cur) { g.lineWidth = 9 + Math.sin(G.t * 5) * 3; g.strokeStyle = '#ffd23c'; g.strokeRect(x + 5, y + 5, B.CW * 2 - 10, B.CH * 2 - 10); }
      const st = save.stamps[n] || 0, cx = x + B.CW, cy = y + B.CH; K.rr(g, cx - 56, cy - 42, 112, 84, 10, '#1f4fa0'); g.lineWidth = 4; g.strokeStyle = '#fff'; K.rr(g, cx - 50, cy - 36, 100, 72, 7); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 48px 'Londrina Solid',sans-serif"; g.fillText(n ? n : 'P', cx, cy + (cur && !st ? 3 : -10)); if (st || !cur) for (let i = 0; i < 3; i++) K.star(g, cx - 28 + i * 28, cy + 22, 11, st >> i & 1 ? '#ffd23c' : '#4a74bd'); }
  }

  // ---- input ------------------------------------------------------------------------------
  let ptr = null;
  // Each touch keeps the mapping it started with, so a camera move cannot yank the glove away from the finger.
  const toHand = (px, py) => { // where in the shared 100x110 space is this touch?
    const m = ptr.map, x = (px - m.ox) / m.z, y = (py - m.oy) / m.z, cx = clamp(x, 2, 98), cy = clamp(y, 2, 108);
    m.ox += (x - cx) * m.z; m.oy += (y - cy) * m.z; return [cx, cy]; // past the edge the anchor comes along, so turning back works at once
  };
  const mapCell = c => ({ z: G.cam.z, ox: G.cam.ax + (c.x + B.OX - G.cam.x) * G.cam.z, oy: G.cam.ay + (c.y + B.OY - G.cam.y) * G.cam.z });
  const mapPad = (px, py) => { // on the mat: absolute. Beside it: the glove stays put and moves with the thumb
    const m = { z: L.pz, ox: L.padX - 50 * L.pz, oy: L.padY + 3 - 55 * L.pz }, x = (px - m.ox) / m.z, y = (py - m.oy) / m.z;
    if (x < -6 || x > 106 || y < -8 || y > 118) { m.ox = px - hand.x * m.z; m.oy = py - hand.y * m.z; } return m;
  };
  const cellUnder = (px, py) => { const wx = (px - G.cam.ax) / G.cam.z + G.cam.x, wy = (py - G.cam.ay) / G.cam.z + G.cam.y; return G.cells.find(c => wx >= c.x && wx < c.x + B.CW && wy >= c.y && wy < c.y + B.CH); };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); Snd.unlock(); if (ptr) release(); G.idle = 0; const x = e.clientX, y = e.clientY; // the newest finger wins, so a resting palm cannot lock the game
    if (G.mode === 'all') { const c = cellUnder(x, y); if (c) for (let n = 0; n <= Math.min(save.level, 9); n++) { const b = blockOf(n); if ((c.r >> 1) * 2 === b.r && (c.c >> 1) * 2 === b.c) { Snd.event('ui'); startLevel(n); return; } } return; }
    ptr = { id: e.pointerId, cell: null, blind: null, x, y }; try { cv.setPointerCapture(e.pointerId); } catch (_) { }
    if (G.mode === 'end') { if (G.tween) G.tween.t = G.tween.dur; ptr = null; return; }
    if (G.mode === 'title') { const c = cellUnder(x, y); if (!c || !c.demo) { ptr = null; return; } ptr.cell = c; ptr.map = mapCell(c); const p = toHand(x, y); hand.tx = p[0]; hand.ty = p[1]; hand.press = true; hand.land = .05; return; }
    if (G.mode !== 'play' && G.mode !== 'ready') { ptr = null; return; }
    if (L.side ? x < L.vw : y < L.padTop) { const c = cellUnder(x, y); if (c && c.job && !c.out) { const z = G.cam.z, rx = G.cam.ax + (c.x + B.OX + 90 - G.cam.x) * z, ry = G.cam.ay + (c.y + B.OY + 9 + c.blind * 110 - G.cam.y) * z; if (c.canBlind && Math.hypot(x - rx, y - ry) < Math.max(24, 14 * z)) { ptr.blind = c; ptr.y0 = y; ptr.b0 = c.blind; c.hint = 0; begin(); Snd.event('touch', { power: .3 }); return; } ptr.cell = c; } }
    begin(); ptr.map = ptr.cell ? mapCell(ptr.cell) : mapPad(x, y); const p = toHand(x, y); hand.tx = p[0]; hand.ty = p[1]; hand.press = true; hand.land = Math.hypot(p[0] - hand.x, p[1] - hand.y) > 6 ? .075 : .03;
  });
  addEventListener('pointermove', e => {
    if (!ptr || e.pointerId !== ptr.id) return; const x = e.clientX, y = e.clientY; ptr.x = x; ptr.y = y;
    if (ptr.blind) { ptr.blind.blind = clamp(ptr.b0 + (y - ptr.y0) / (G.cam.z * 74)); return; }
    const p = toHand(x, y); hand.tx = p[0]; hand.ty = p[1];
  });
  const release = e => {
    if (!ptr || (e && e.pointerId !== undefined && e.pointerId !== ptr.id)) return;
    if (ptr.blind) { const c = ptr.blind; if (c.blind > .3 && c.job.state === 'work') refuse(c); else { c.dropping = 0; c.hint = 1; } }
    if (hand.press && hand.down) Snd.event('lift', { power: .4 }); hand.press = false; hand.down = false; ptr = null;
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release); addEventListener('blur', () => release());
  cv.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });
  function begin() { if (G.mode === 'ready') { G.mode = 'play'; $('ad').className = ''; for (const j of G.live) j.job.graceT = j.def.late ? 6 : 3.2; } }

  // How much of a scribble is this? Sharp turns per second, counted more when the hand is quick. A slow back-and-forth
  // stays under 2.6, every floor's own gesture under 2.4, and a scrub is 4 and up.
  function fret(h, dt) {
    if (!h.down) { h.hx = h.hy = 0; h.turns = damp(h.turns || 0, 0, 2, dt); h.fret = 0; return; }
    if (h.speed > 25) {
      const ux = h.vx / h.speed, uy = h.vy / h.speed;
      if (ux * h.hx + uy * h.hy < -.25) { h.turns += 1; h.hx = ux; h.hy = uy; }
      else { h.hx = damp(h.hx, ux, 14, dt); h.hy = damp(h.hy, uy, 14, dt); const m = Math.hypot(h.hx, h.hy) || 1; h.hx /= m; h.hy /= m; }
    }
    h.turns = damp(h.turns, 0, 1.2, dt); h.fret = h.turns * 1.2 * Math.min(2, h.avg / 200);
  }
  function stepHand(dt) {
    const h = hand; const k = h.land > 0 ? 60 : 62, ox = h.x, oy = h.y; h.x = damp(h.x, h.tx, k, dt); h.y = damp(h.y, h.ty, k, dt);
    if (h.press) { if (h.land > 0) { h.land -= dt; if (h.land <= 0) { h.x = h.tx; h.y = h.ty; h.down = true; h.vx = h.vy = 0; for (const c of G.live) if (c.job.state === 'work') c.job.land(); Snd.event('touch', { power: .5 }); return; } } } else h.down = !!h.auto && G.mode === 'title';
    const vx = (h.x - ox) / dt, vy = (h.y - oy) / dt; h.vx = damp(h.vx, vx, 34, dt); h.vy = damp(h.vy, vy, 34, dt);
    h.speed = h.down ? Math.hypot(h.vx, h.vy) : 0; h.avg = damp(h.avg, h.speed, 2.6, dt); fret(h, dt);
  }

  // ---- level flow ---------------------------------------------------------------------------
  function putJob(c, d, opts = {}) { c.job = MH.makeJob(d.t, { seed: (opts.seed ?? G.level * 10 + d.at) + 1, need: d.need, flip: d.flip, look: opts.look, win: opts.win, tame: opts.tame, pace: opts.pace ?? 1, grace: opts.grace ?? 3 }); c.def = d; c.demo = false; c.dropping = 0; c.opening = false; c.out = null; c.outT = 0; c.frozen = false; c.sheet = null; c.back = null; c.blind = 0; c.canBlind = !!opts.blind; c.hint = 0; c.pop = 0; return c; }
  // The tenants change from floor to floor: count how often this kind of job has come up already.
  const lookOf = (n, t) => { let k = 0; for (let i = 0; i < n; i++) k += MH.LEVELS[i].jobs.filter(d => d.t === t).length; return k; };
  function freeze(c) { c.frozen = true; c.sheet = null; c.back = null; }
  function clearTouch() { hand.press = hand.down = false; ptr = null; }
  function startLevel(n) {
    hideUI(); G.level = n; G.lv = MH.LEVELS[n]; G.shift = null; const first = G.mode; closeDemo(); for (const c of G.live) if (!c.frozen) freeze(c);
    G.blk = blockOf(n); G.live = G.lv.jobs.map(d => putJob(cellAt(G.blk, d.at), d, { blind: G.lv.blind || n > 4, pace: G.lv.pace, look: lookOf(n, d.t), win: G.lv.win && G.lv.win[d.t], tame: n === 0, grace: d.late ? 6 : 3.2 }));
    const names = G.lv.jobs.filter(d => d.t !== 'painter').map(d => MH.NAMES[d.t]); for (const c of G.live) c.job.title = `Untitled (${names.join(', ')})`;
    Object.assign(G, { complaints: 0, time: 0, unison: 0, uTotal: 0, best: 0, unisonNeed: G.lv.hold, moveGot: null, ghost: 0, ghostT: 0, revealed: true, trace: [], solo: null, stuck: 0, sum: 0, quota: 0 });
    const real = G.lv.jobs.filter(d => d.t !== 'burglar').length; G.quota = real > 2 && !G.lv.all ? real - 1 : real; G.lives = real - G.quota + 1; // how many complaints it takes to be sent home
    if (n === 0) { G.solo = G.live[0]; G.revealed = false; G.live[1].hidden = true; }
    clearTouch(); G.mode = 'pan'; G.padHide = first === 'result' ? 0 : 1; Snd.music('play'); slips(); $('floor').textContent = G.lv.name; $('bar').className = 'on';
    const d0 = G.dusk ?? 0; G.duskFrom = d0; G.duskTo = n; go(G.solo ? viewCell(G.solo) : viewBlock(G.blk), first === 'title' || first === 'all' ? 2.1 : 1.5, () => { for (const c of G.shut || []) if (c.demo) { c.demo = false; restoreCell(c); } G.shut = null; G.mode = 'ready'; G.idle = 0; hand.x = hand.tx = 74; hand.y = hand.ty = 98; $('ad').innerHTML = ''; const p = document.createElement('p'); p.textContent = G.lv.ad; $('ad').append(p); $('ad').className = 'on'; });
  }
  function startShift(daily) {
    hideUI(); const seed = daily ? hash('block' + dayKey()) : (Math.random() * 1e9) | 0; closeDemo(true); for (const c of G.live) if (!c.frozen) freeze(c);
    G.lives = 3; G.shift = { r: rng(seed), done: 0, daily, wave: 0, pace: 1, t: 0 }; G.level = 10; G.lv = { name: daily ? 'Today\u2019s block' : 'Double shift', ad: daily ? 'Everyone gets this building today. Three complaints and you go home. Compare excuses.' : 'No clocking off. Three complaints and you go home.', move: '', path: MH.LEVELS[2].path, jobs: [] };
    G.seedBack = G.seed; G.seed = daily ? 1 + seed % 3 : 3 - ((Math.random() * 3) | 0); buildCells(); G.blk = { c: G.shift.r.pick([0, 2]), r: 2 * G.shift.r.int(1, 3) }; G.live = []; for (let i = 0; i < 2; i++) hire(cellAt(G.blk, [0, 3][i]));
    Object.assign(G, { complaints: 0, time: 0, unison: 0, uTotal: 0, best: 0, unisonNeed: 6, moveGot: null, ghost: 0, revealed: true, trace: [], solo: null, stuck: 0, sum: 0 }); clearTouch(); G.mode = 'pan'; G.padHide = 1; G.duskTo = 5; G.duskFrom = 5; Snd.music('play'); slips(); $('floor').textContent = '0 jobs'; $('bar').className = 'on';
    G.cam = { ...viewBlock({ c: G.blk.c, r: 0 }), y: -160 }; go(viewBlock(G.blk), 1.8, () => { G.mode = 'ready'; $('ad').innerHTML = ''; const p = document.createElement('p'); p.textContent = G.lv.ad; $('ad').append(p); $('ad').className = 'on'; });
  }
  // Double shift hiring: a shuffle bag with no repeats on screen, mirrored rooms, slowly rising pace.
  const CLASH = { pram: ['dog'], dog: ['pram'] };
  function hire(c) {
    const S = G.shift, open = G.live.filter(x => x !== c && x.job && !x.out).map(x => x.job.type); fits = t => !open.includes(t) && !(CLASH[t] || []).some(q => open.includes(q)); S.bag = S.bag || [];
    if (!S.bag.some(fits)) S.bag = S.bag.concat(S.r.shuffle(['cat', 'soup', 'razor', 'iron', 'pram', 'dog', 'painter', 'cat', 'razor', 'soup']));
    let t = S.bag.splice(S.bag.findIndex(fits), 1)[0]; if (S.done > 3 && !open.includes('burglar') && S.r.chance(.14)) t = 'burglar'; else if (S.done > 2 && !open.includes('safe') && S.r.chance(.1)) t = 'safe';
    putJob(c, { t, at: 0, need: S.r.range(.75, 1.05), flip: S.done > 4 && S.r.chance(.35) }, { seed: S.r.int(1, 99999), look: S.r.int(0, 11), blind: true, pace: S.pace, grace: Math.max(1.6, 4 - S.done * .08) }); c.blind = 1; c.opening = true; if (!G.live.includes(c)) G.live.push(c); c.job.title = 'Untitled (' + (open.map(o => MH.NAMES[o]).join(', ') || 'Nothing') + ')'; Snd.event('blindUp', { power: .5 });
  }
  function refuse(c) { const j = c.job; j.state = 'refused'; j.endT = 0; c.out = 'refused'; c.outT = 0; c.dropping = 1; Snd.event('blindDown', { pan: panOf(c) }); if (j.type !== 'burglar' && j.started && j.progress > .12) complain(c, 'HALF DONE'); else if (j.type === 'burglar') { c.pop = 1; Snd.event('star', { n: 1 }); } }
  function complain(c, why) { G.complaints++; if (why) c.job.why = why; slips(true); if (!reduce) G.trauma = Math.min(1, G.trauma + .55); G.unison = 0; }
  const panOf = c => clamp((c.x + B.CW / 2 - G.cam.x) / 110, -1, 1);
  const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { } }; // haptics where the phone allows it
  const REMAP = { razor: 'nick', scratch: 'meow', dial: 'ui' };
  function jobEvents(c) {
    for (const e of c.job.events) { const p = panOf(c);
      if (e.name === 'done') { c.out = 'done'; c.outT = 0; c.pop = 1; if (G.shift) { G.shift.done++; $('floor').textContent = G.shift.done + (G.shift.done === 1 ? ' job' : ' jobs'); } Snd.event('done', { type: c.job.type, pan: p }); }
      else if (e.name === 'complaint') { c.out = 'bad'; c.outT = 0; G.stop = .085; complain(c); buzz([40, 30, 70]); Snd.event('complaint', { type: c.job.type, pan: p }); }
      else { if (e.name === 'nick') { G.trauma = Math.max(G.trauma, .3); buzz(25); } if (e.name === 'tug') { G.trauma = Math.max(G.trauma, .22); buzz(18); } Snd.event(REMAP[e.name] || e.name, { type: c.job.type, pan: p, power: e.power }); } }
    c.job.events.length = 0;
  }
  function reveal() { // the joke: the camera pulls back and next door has been getting the same treatment
    G.revealed = true; const c = G.live[1]; c.hidden = false; G.solo = null; c.job.graceT = 6; c.sheet = null; for (const x of G.live) x.back = null; Snd.event('reveal'); go(viewBlock(G.blk), 1.25); }

  // The title screen is a toy: a dozen flats, one finger, nothing at stake.
  const DEMO = ['cat', 'soup', 'razor', 'dog', 'iron', 'pram', 'razor', 'cat', 'painter', 'dog', 'soup', 'pram']; let demoN = 0;
  function demoJob(c, t, need = 1) { putJob(c, { t, at: 0, need }, { seed: 100 + demoN * 7, look: demoN++, pace: 1e-6, grace: 0 }); c.demo = true; }
  function openDemo() {
    const one = save.level === 0 && !Object.keys(save.after).length; G.demo = one ? 'one' : 'all'; demoN = one ? 0 : (Math.random() * 12) | 0; hand.press = false;
    G.live = one ? [G.cells[5]] : G.cells.slice(0, G.lowRes ? 8 : 12); G.live.forEach((c, i) => demoJob(c, one ? 'cat' : DEMO[i], one ? 30 : .8 + (i * .37) % .6));
  }
  function closeDemo(wipe) { G.shut = []; if (!G.demo) return; G.demo = null; if (wipe) G.live.forEach(restoreCell); hand.auto = false; hand.down = false; if (!wipe) G.shut = G.live; G.live = []; } // blinds come down until the camera has gone
  function demoStep(c, dt) {
    const j = c.job; if (c.out) c.outT += dt; c.pop = Math.max(0, c.pop - dt * 3); if (c.opening) { c.blind = damp(c.blind, -.02, 5, dt); if (c.blind <= 0) { c.blind = 0; c.opening = false; } }
    j.step(dt, hand); for (const e of j.events) { if (e.name === 'done') { c.out = 'done'; c.outT = 0; c.pop = 1; } if (e.name === 'complaint') { c.out = 'bad'; c.outT = 0; } if (hand.press && ['tug', 'nick', 'done', 'dial', 'rip'].includes(e.name)) Snd.event(REMAP[e.name] || e.name, { type: j.type, pan: panOf(c), power: .5 }); } j.events.length = 0;
    if (c.out && c.outT > 2.4) { c.blind = Math.min(1, c.blind + dt * 5); if (c.blind >= 1 && c.outT > 3.2) { const n = t => G.live.filter(x => x !== c && x.job.type === t).length; demoJob(c, [...new Set(DEMO)].sort((p, q) => n(p) - n(q))[0]); c.blind = 1; c.opening = true; } }
  }

  function step(dt) { // fixed 1/120 s
    if (G.mode === 'title') { // attract mode: nobody touching, so the top floor's gesture runs by itself
      if (!hand.press) { const p = (G.demo === 'one' ? MH.LEVELS[0] : MH.LEVELS[9]).path(G.t); hand.tx = p.x; hand.ty = p.y; hand.auto = p.down; }
      stepHand(dt); G.half = !G.half; if (G.half) for (const c of G.live) demoStep(c, dt * 2); return; }
    stepHand(dt);
    const on = G.mode === 'play'; const rest = { x: hand.x, y: hand.y, vx: 0, vy: 0, speed: 0, avg: 0, down: false };
    let open = 0, pleased = 0; const boost = 1 + Math.min(1.5, G.unison * .4);
    for (const c of G.live) { if (c.frozen || !c.job) continue; if (c.out) c.outT += dt; c.pop = Math.max(0, c.pop - dt * 3);
      if (c.opening) { c.blind = damp(c.blind, -.02, 5, dt); if (c.blind <= 0) { c.blind = 0; c.opening = false; c.settle = .5; } } else if (c.dropping) c.blind = Math.min(1, c.blind + dt * 5); else if (!(ptr && ptr.blind === c) && c.blind > 0) c.blind = damp(c.blind, 0, 14, dt);
      const active = on && !c.hidden; if (!active && c.job.state === 'work') { c.job.graceT = Math.max(c.job.graceT, .5); }
      c.job.boost = boost; const j = c.job, p0 = j.progress, h0 = j.heat; c.settle = Math.max(0, (c.settle || 0) - dt);
      j.step(dt, (active || (on && c.hidden)) && !(ptr && ptr.blind) && !c.opening && !c.settle ? hand : rest);
      if (c.hidden) { j.progress = p0; j.heat = h0; j.danger = 0; j.events.length = 0; } // next door has been getting every stroke all along; it just hasn't counted yet
      if (j.events.length) jobEvents(c);
      if (c.job.type === 'burglar' && c.job.state === 'work' && on) c.hint = c.job.progress > .1 || G.time > 5 ? .5 + .5 * Math.sin(G.t * 6) : 0;
      if (active && c.job.state === 'work' && c.job.type !== 'burglar') { open++; if (G.level === 0 ? c.job.content > 0 : c.job.glad && c.job.danger < .5) pleased++; /* half-way to a complaint is not pleased */ }
    }
    if (!on) return; G.time += dt; if (G.shift) { G.shift.t += dt; G.shift.pace = 1.1 + Math.min(3, G.shift.done * .085); }
    if (!G.revealed && G.live[0].job.progress > .3) reveal();
    const was = G.unisonOn; G.unisonOn = open >= 2 && pleased === open;
    if (G.unisonOn) { G.unison += dt; G.uTotal += dt; G.best = Math.max(G.best, G.unison); if (!was) Snd.event('unison', { n: 1 }); if (!G.moveGot && G.unison >= G.unisonNeed) nameMove(); }
    else if (open < 2 && G.live.length > 1) G.unison = Math.max(0, G.unison - dt * .5); else G.unison = Math.max(0, G.unison - dt * 2.4);
    if (G.shift) { for (const c of G.live) if (c.out && c.outT > (c.out === 'refused' ? 6 : 2)) { if (c.blind < 1) { if (!c.dropping) { c.dropping = 1; Snd.event('blindDown', { pan: panOf(c), power: .5 }); } } else if (c.outT > (c.out === 'refused' ? 7 : 2.7)) { c.dropping = 0; hire(c); } } const want = G.shift.done >= 5 ? 4 : G.shift.done >= 1 ? 3 : 2; if (G.live.length < want) { const f = [0, 1, 2, 3].map(a => cellAt(G.blk, a)).find(c => !c.job); if (f) hire(f); } if (G.complaints >= 3 && !G.ending) endLevel(); return; }
    const hope = G.live.filter(c => c.job.type !== 'burglar' && (!c.out || c.out === 'done')).length >= G.quota;
    if (G.complaints >= G.lives || !hope || G.live.every(c => c.out)) { if (!G.ending) endLevel(); }
  }
  const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function nameMove() {
    const pts = G.trace.filter(p => G.t - p.t < 1.9 && p.d).map(p => [Math.round(p.x), Math.round(p.y)]); G.moveGot = pts; Snd.event('unison', { n: 3 });
    if (!G.shift) { save.moves[G.level] = pts; store(); const el = $('move'); el.querySelector('b').textContent = G.lv.move; glyph(el.querySelector('canvas'), pts, '#2b2030'); el.className = 'on'; $('bar').classList.add('found'); setTimeout(() => { el.className = ''; $('bar').classList.remove('found'); }, 2600); }
  }
  function glyph(c, pts, col = '#1f4fa0') { const q = c.getContext('2d'), s = c.width; q.clearRect(0, 0, s, s); if (!pts || pts.length < 2) return; q.lineCap = q.lineJoin = 'round'; q.strokeStyle = col; const k = s / 116; for (let i = 1; i < pts.length; i++) { q.lineWidth = s * (.02 + .055 * i / pts.length); q.beginPath(); q.moveTo((pts[i - 1][0] + 8) * k, (pts[i - 1][1] + 3) * k); q.lineTo((pts[i][0] + 8) * k, (pts[i][1] + 3) * k); q.stroke(); } }

  function endLevel() {
    const run = G.run; G.ending = true; clearTouch(); G.unisonOn = false; const done = G.live.filter(c => c.out === 'done').length;
    setTimeout(() => { if (G.run !== run || G.mode !== 'play') return; G.ending = false; G.mode = 'result'; for (const c of G.live) if (!c.out && c.job.state === 'work') { c.job.state = 'idle'; }
      G.shift ? shiftResult() : result(done >= G.quota && G.complaints < G.lives, done); }, 1500);
  }
  const pick = (a, n) => a[Math.abs(n) % a.length];
  function notesFor(max = 2) { const rank = { bad: 0, refused: 1, done: 2 }; return G.live.filter(c => c.out && MH.NOTES[c.job.type]).sort((a, b) => (rank[a.out] - rank[b.out]) || (a.job.type === 'burglar' ? -1 : 0)).slice(0, max).map(c => { const arr = MH.NOTES[c.job.type][c.out === 'done' ? 'good' : c.out]; const idx = c.out === 'bad' && c.job.type === 'cat' ? (c.job.kind === 'scratch' ? 1 : 0) : c.out === 'bad' && c.job.type === 'soup' ? (c.job.why === 'IGNORED' ? 0 : 1) : c.out === 'bad' && c.job.type === 'iron' ? (c.job.why === 'CREASED' ? 2 : (c.i + G.fails) % 2) : c.i + G.fails + (save.stamps[G.level] ? 1 : 0); return arr && arr.length ? { text: pick(arr, idx), flat: 40 - c.i } : null; }).filter(Boolean); }
  function noteEls(list) { const box = $('notes'); box.innerHTML = ''; for (const n of list) { const d = document.createElement('div'); d.className = 'note'; const p = document.createElement('p'); p.textContent = n.text; const s = document.createElement('span'); s.textContent = typeof n.flat === 'number' ? 'Flat ' + n.flat : n.flat; d.append(p, s); box.append(d); } }
  function result(won, done) {
    const shut = G.live.filter(c => c.out === 'refused' && c.job.type !== 'burglar').length, bad = G.live.filter(c => c.out === 'bad').length, st = (G.complaints === 0 && !shut ? 1 : 0) | (G.time <= G.lv.par ? 2 : 0) | (G.moveGot ? 4 : 0);
    if (won) { G.fails = 0; save.stamps[G.level] = (save.stamps[G.level] || 0) | st; if (G.level === save.level) save.level = Math.min(10, save.level + 1); for (const c of G.live) if (c.out) save.after[c.i] = { t: c.job.type, s: c.job.seed, o: c.out, k: c.job.kind, w: c.job.why || '', f: c.job.flip ? 1 : 0, l: c.job.look, n: c.job.title, img: c.job.type === 'painter' ? shot(c.job) : undefined, nk: c.job.nicks }; store(); } else G.fails++;
    save.longest = Math.max(save.longest || 0, G.best); Snd.event(won ? 'floorClear' : 'gameOver'); Snd.music('result');
    $('rt').textContent = won ? !shut && !bad ? `${G.lv.name}: all satisfied` : `${done} satisfied, ${[bad && bad + ' not speaking to you', shut && shut + ' turned down'].filter(Boolean).join(', ')}` : 'You have been asked to leave';
    const names = [['All satisfied', st & 1], ['On time', st & 2], ['In unison', st & 4]]; const box = $('stamps'); box.innerHTML = ''; names.forEach(([n, ok], i) => { const s = document.createElement('span'); s.className = ok && won ? 'got' : ''; s.style.animationDelay = .25 + i * .22 + 's'; s.textContent = n; box.append(s); if (ok && won) setTimeout(() => G.mode === 'result' && Snd.event('star', { n: i + 1 }), 300 + i * 220); });
    $('stat').textContent = G.best >= 1 ? `Everyone content for ${G.best.toFixed(1)} seconds` : 'Nobody was happy at the same time';
    const worst = G.live.find(c => c.out === 'bad' || (c.out === 'refused' && c.job.why === 'HALF DONE')), tip = !won && worst ? MH.TIPS[worst.job.why] : won && G.level < 3 && (G.level === 0 || !G.moveGot) ? MH.TIPS.unison : ''; noteEls(tip ? [{ text: tip, flat: 'Office' }, ...notesFor(1)] : notesFor());
    $('next').textContent = won ? (G.level === 9 ? 'Up to the roof' : 'Next floor') : 'Try again'; $('next').onclick = () => { Snd.event('ui'); Snd.unlock(); won ? (G.level === 9 ? finale() : startLevel(G.level + 1)) : startLevel(G.level); }; $('again').textContent = won ? 'Redo floor' : 'Whole block'; $('again').onclick = () => { Snd.event('ui'); won ? startLevel(G.level) : showAll(); }; showCard();
  }
  function showCard() { $('result').className = 'on'; if (L.side) return; const h = $('result').offsetHeight, av = G.H - h - L.top - (innerWidth >= 700 ? 8 : 0), z = Math.min(L.z, av / (B.CH * 2)); go({ ...viewBlock(G.blk), z, ay: L.top + av / 2 }, .55); }
  function shiftResult() {
    const S = G.shift, best = S.daily ? (save.daily.k === dayKey() ? save.daily.n : 0) : save.best, rec = S.done > best; if (S.daily) save.daily = { k: dayKey(), n: Math.max(S.done, best) }; else save.best = Math.max(best, S.done); save.longest = Math.max(save.longest || 0, G.best); store(); Snd.event('gameOver'); Snd.music('result');
    $('rt').textContent = `${S.done} ${S.done === 1 ? 'job' : 'jobs'}, then this`; const box = $('stamps'); box.innerHTML = ''; const s = document.createElement('span'); s.className = 'got'; s.textContent = rec ? 'New record' : `Record ${best}`; box.append(s); $('stat').textContent = `Everyone content for ${G.best.toFixed(1)} seconds`; noteEls(notesFor()); const daily = S.daily;
    $('next').textContent = 'Clock back in'; $('next').onclick = () => { Snd.event('ui'); startShift(daily); }; $('again').textContent = 'Go home'; $('again').onclick = () => { Snd.event('ui'); title(); }; showCard();
  }
  function shot(j) { try { const c = K.sheet(99, 120); c.getContext('2d').drawImage(j.cv, 0, 0, 99, 120); return c.toDataURL('image/jpeg', .7); } catch (e) { } }
  // Rebuild every flat you have been in, exactly as you left it.
  function restore() { buildCells(); G.seed = 0; for (const c of G.cells) restoreCell(c); }
  function restoreCell(c) {
    c.job = null; c.sheet = c.back = null; c.frozen = c.hidden = c.opening = false; c.dropping = 0; c.blind = 0; c.out = null; const a = save.after[c.i]; if (!a || !MH.JOBS[a.t]) return; const j = c.job = MH.makeJob(a.t, { seed: a.s, flip: a.f, look: a.l }); j.title = a.n; j.why = a.w; c.out = a.o; c.outT = 9; const st = { x: 74, y: 100, vx: 0, vy: 0, speed: 0, avg: 0, down: false };
      if (a.t === 'razor' && a.nk) j.nicks = a.nk; if (a.o === 'done') { if (a.t === 'soup') j.f.d.fill(.62); j.progress = 1; if (a.t === 'razor') j.fg.clearRect(0, 0, 100, 100); j.finish(); } else if (a.o === 'bad') { if (a.t === 'dog') j.eaten = 6; if (a.t === 'iron') j.marks.push({ x: 52, y: 78, a: 1 }); j.fail(a.k || 'x'); } else { j.state = 'refused'; c.blind = 1; } if (a.t === 'painter') j.n = 1; j.gone = 1; for (let i = 0; i < 40; i++) j.step(.05, st); j.gone = 1; j.shake = 0; j.events.length = 0; c.frozen = true;
      if (a.img) { const im = new Image(); im.onload = () => { j.q.drawImage(im, 0, 0, 66, 80); c.sheet = null; }; im.src = a.img; }
  }
  function hideUI() { for (const id of ['title', 'result', 'all', 'menu', 'end', 'moves']) $(id).className = ''; $('ad').className = ''; $('move').className = ''; G.ending = false; G.run = (G.run || 0) + 1; }
  function title() { hideUI(); G.live = []; restore(); clearTouch(); G.mode = 'title'; G.dusk = undefined; G.cam = viewTitle(); G.tween = null; $('bar').className = ''; $('title').className = 'on'; openDemo(); $('pitch').textContent = G.demo === 'one' ? 'Position available: stroking a cat.' : 'One glove. Hired by every flat at the same time. Go on, touch a window.'; Snd.music('title'); const n = save.level; $('start').textContent = n === 0 ? 'Start work' : n > 9 ? 'Double shift' : `Back to work: ${MH.LEVELS[n].name.toLowerCase()}`; $('blockbtn').hidden = n === 0; $('daily').hidden = n < 4; $('extra').hidden = n < 4 || n > 9; $('movebtn').hidden = !Object.keys(save.moves).length; }
  function showAll() { hideUI(); closeDemo(true); if (G.shift) { G.shift = null; G.live = []; restore(); } for (const c of G.live) if (!c.frozen) { if (c.out) freeze(c); else { c.job = null; c.sheet = null; } } G.live = []; restore(); G.mode = 'all'; G.dusk = 3; $('bar').className = ''; $('all').className = 'on'; Snd.music('title'); go(viewAll(), 1.2); }
  function finale() { // walk back down past everything you did, then see it all at once
    hideUI(); closeDemo(true); for (const c of G.live) freeze(c); G.mode = 'end'; $('bar').className = ''; Snd.music('finale'); const z = Math.min(L.vw / (B.w + 14), G.H / 520), at = (y, ay) => ({ x: B.w / 2, y, z, ax: L.cx, ay: G.H * ay });
    go(at(-120, .3), 2.2, () => go(at(B.h - 60, .62), 10, () => go(viewAll(), 2.8, () => go(viewAll(), 1.8, () => {
      const n = o => Object.values(save.after).filter(a => a.o === o).length, bits = [`${n('done')} satisfied`, n('bad') && `${n('bad')} not speaking to you`, n('refused') && `${n('refused')} politely declined`].filter(Boolean);
      $('endt').textContent = bits.join(', '); $('end').className = 'on'; go(viewAll($('end').offsetHeight), 1.1); }))));
  }

  function slips(hit) { const b = $('slips'); b.innerHTML = ''; for (let i = 0; i < G.lives; i++) { const s = document.createElement('i'); if (i < G.complaints) s.className = hit && i === G.complaints - 1 ? 'on hit' : 'on'; b.append(s); } b.setAttribute('aria-label', `${G.complaints} of ${G.lives} complaints`); }

  // ---- main loop: fixed-step simulation, drawn once per frame ----------------------------------
  const STEP = 1 / 120; let last = 0, acc = 0, slow = 0, frames = 0; G.beat = 0;
  function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (G.paused) return; advance(dt); draw();
    frames++; if (frames > 90 && !G.lowRes) { slow = damp(slow, dt, 1.2, dt); if (slow > .024 && (G.mode === 'play' || G.mode === 'title')) { G.lowRes = true; resize(); } } // dynamic resolution, one notch
  }
  function advance(dt) {
    G.t += dt; G.beat = (Snd.beat() ?? G.t * 1.93); G.trauma = Math.max(0, G.trauma - dt * 1.7);
    if (G.tween) { const w = G.tween; w.t += dt; const f = clamp(w.t / w.dur), e = inOut(f), z = w.a.z * Math.pow(w.b.z / w.a.z, e); G.cam = { x: lerp(w.a.x, w.b.x, e), y: lerp(w.a.y, w.b.y, e), z, ax: lerp(w.a.ax, w.b.ax, e), ay: lerp(w.a.ay, w.b.ay, e) }; if (G.duskTo !== undefined && G.mode !== 'title') G.dusk = lerp(G.duskFrom, G.duskTo, e); if (f >= 1) { G.tween = null; if (w.then) w.then(); } }
    if (G.shut) for (const c of G.shut) if (c.demo) c.blind = Math.min(1, c.blind + dt * 4);
    G.padHide = damp(G.padHide || 0, ['pan', 'ready', 'play', 'result', 'reveal'].includes(G.mode) ? 0 : 1, 6, dt);
    if (G.stop > 0) G.stop -= dt; else { acc += dt * G.speed; let n = 0; while (acc >= STEP && n++ < 16) { step(STEP); acc -= STEP; } if (n >= 16) acc = 0; } // hit stop pauses the rooms, never the input
    if (G.mode === 'play' || G.mode === 'ready') {
      G.trace.push({ x: hand.x, y: hand.y, d: hand.down, t: G.t }); while (G.trace.length && G.t - G.trace[0].t > 2.4) G.trace.shift();
      G.idle = hand.press ? 0 : G.idle + dt; const sum = G.live.reduce((q, c) => q + (c.job ? c.job.progress : 0), 0); G.stuck = sum > G.sum + 1e-6 || G.mode !== 'play' ? 0 : G.stuck + dt; G.sum = sum;
      const want = (!hand.press && G.idle > (G.level === 0 && G.mode === 'ready' ? .5 : G.fails > 1 ? 1.2 : 6)) || (!G.shift && G.stuck > 4) ? 1 : 0; G.ghost = damp(G.ghost || 0, want, want ? 4 : 16, dt); if (want) G.ghostT += dt; else if (G.ghost < .02) G.ghostT = 0;
    }
    if (G.mode === 'end' || G.mode === 'all') { G.rr = ((G.rr || 0) + 1) % 40; for (let i = 0; i < 40; i += 8) { const c = G.cells[(G.rr + i) % 40]; if (c.job && c.frozen && c.out !== 'refused' && Math.abs((c.y - G.cam.y) * G.cam.z + G.cam.ay - G.H / 2) < G.H) { c.job.step(.12, { x: 0, y: 0, vx: 0, vy: 0, speed: 0, avg: 0, down: false }); c.job.events.length = 0; if (G.mode === 'end') c.sheet = null; } } }
    const rooms = G.mode === 'play' ? G.live.filter(c => c.job.state === 'work' && !c.hidden && !c.opening).map(c => { const j = c.job; return { type: j.type, pan: panOf(c), touch: j.touch, speed: hand.speed, vx: hand.vx * (j.flip ? -1 : 1), vy: hand.vy, happy: j.happy, danger: j.danger, progress: j.progress }; }) : []; Snd.frame(dt, rooms, hand);
  }

  // ---- buttons ------------------------------------------------------------------------------------
  const on = (id, f) => $(id).addEventListener('click', () => { Snd.unlock(); Snd.event('ui'); f(); });
  on('start', () => save.level > 9 ? startShift(false) : startLevel(save.level)); on('blockbtn', showAll); on('daily', () => startShift(true)); on('extra', () => startShift(false)); on('allback', title); on('endhome', title);
  on('pause', () => { if (G.mode === 'title') return; G.paused = true; clearTouch(); $('menu').className = 'on'; }); const resume = () => { G.paused = false; $('menu').className = ''; }; on('resume', resume); on('restart', () => { resume(); G.shift ? startShift(G.shift.daily) : startLevel(G.level); }); on('quit', () => { resume(); title(); });
  const mute = () => { $('mute').className = save.muted ? 'off' : ''; $('mute').setAttribute('aria-label', save.muted ? 'Sound is off' : 'Sound is on'); $('mute2').textContent = save.muted ? 'Sound off' : 'Sound on'; Snd.setMuted(save.muted); }; for (const id of ['mute', 'mute2']) on(id, () => { save.muted = !save.muted; store(); mute(); });
  on('movebtn', () => { const box = $('movelist'); box.innerHTML = ''; MH.LEVELS.forEach((l, i) => { const d = document.createElement('div'), c = document.createElement('canvas'), b = document.createElement('b'); c.width = c.height = 132; const got = save.moves[i]; d.className = got ? 'got' : ''; b.textContent = got ? l.move : l.name; d.append(c, b); box.append(d); if (got) glyph(c, got); else { const q = c.getContext('2d'); q.fillStyle = '#dcdbe6'; q.font = "900 92px 'Londrina Solid',sans-serif"; q.textAlign = 'center'; q.fillText('?', 66, 100); } }); $('moves').className = 'on'; }); on('movesback', () => { $('moves').className = ''; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (G.mode === 'play' || G.mode === 'ready')) { G.paused = true; clearTouch(); $('menu').className = 'on'; } });

  Object.assign(G, { startLevel, startShift, title, showAll, finale, advance, draw, resize, layout: L, blockOf, save, result, endLevel });
  buildCells(); resize(); addEventListener('resize', () => { gloveSprite = null; for (const c of G.cells) c.back = null; resize(); }); mute(); title();
  const boot = () => { for (const c of G.cells) c.sheet = null; }; if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("900 40px 'Londrina Solid'"), document.fonts.load("400 40px 'Londrina Solid'")]).then(boot, boot);
  if (!G.manual) requestAnimationFrame(frame);
})(window.MH);
