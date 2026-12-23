// What every flat has in common. A job reads the shared hand and keeps its own mood.
//   progress 0..1  how finished it is           danger 0..1  how close to a complaint
//   content  secs  "pleased recently" timer: calms neglect and faces
//   glad     bool  its own work moved forward within the last `win` seconds; every room glad at once = unison
(function (MH) {
  const { clamp, damp, lerp, Spring, rng, noise } = MH, K = MH.Kit;
  MH.JOBS = {};
  // The hot zones of every room sit on one shared loop, so one gesture can please them all:
  // down the left (cheek), right along the bottom (cat), up the right, left over the top (dog).
  MH.LOOP = { x: 50, y: 56, rx: 26, ry: 30 };

  const WIN = { cat: 1.2, soup: .9, razor: 1.3, iron: .9, pram: 1, dog: 2, painter: .9, safe: 1 };
  class Job {
    constructor(type, o = {}) {
      this.type = type; this.seed = o.seed ?? 1; this.r = rng(this.seed * 7919 + 13); this.flip = !!o.flip; this.look = o.look || 0; // look: which tenant lives here
      this.pace = o.pace || 1;            // how fast neglect and annoyance build (difficulty)
      this.need = o.need || 1;            // how much work the job takes
      this.progress = 0; this.danger = 0; this.happy = 0; this.touch = 0; this.content = 0;
      this.state = 'work'; this.t = 0; this.endT = 0; this.started = false; this.kind = '';
      this.events = []; this.puffs = new K.Puffs(70); this.blinkT = 2 + this.r() * 3; this.blink = 0;
      this.lag = new Spring(0, 120, 10); this.wig = [0, 1, 2, 3].map(i => new Spring(0, 260 + i * 40, 12));
      this.squash = new Spring(1, 420, 18); this.lift = 1; this.shake = 0; this.gx = 74; this.gy = 100; this.gone = 0;
      this.tag = 0; this.tagText = ''; this.hurt = 0; this.pd = 0; this.boost = 1; this.tame = !!o.tame; this.win = o.win || WIN[type] || 1; this.idleT = 9; this.pp = 0; this.gold = 0; this.graceT = o.grace ?? 3;
    }
    get glad() { return this.state === 'work' && this.idleT < this.win; }
    // True once something harmful has gone on for `after` seconds: a slip is not an offence.
    held(key, now, after, dt) { this[key] = now ? (this[key] || 0) + dt : Math.max(0, (this[key] || 0) - dt * 3); return now && this[key] > after; }
    emit(name, power = 1) { this.events.push({ name, power }); }
    good(dt, rate, hold = 1.25) { this.progress += rate * dt * this.boost / this.need; this.content = Math.max(this.content, hold); this.started = true; if (this.progress >= 1 && this.state === 'work') this.finish(); }
    finish() { this.progress = 1; this.state = 'done'; this.endT = 0; this.danger = 0; this.content = 0; this.emit('done'); if (this.onDone) this.onDone(); }
    fail(kind) { if (this.state !== 'work') return; this.state = 'bad'; this.kind = kind; this.endT = 0; this.danger = 1; this.content = 0; this.shake = 1; this.emit(kind); this.emit('complaint'); if (this.onBad) this.onBad(kind); }
    // h: {x,y,vx,vy,speed,down} in scene units. Mirrored rooms get a mirrored hand.
    step(dt, h) {
      this.t += dt; if (this.state !== 'work') this.endT += dt;
      const f = this.flip ? -1 : 1, H = this.h = this.h || {};
      H.x = this.flip ? 100 - h.x : h.x; H.y = h.y; H.vx = h.vx * f; H.vy = h.vy; H.speed = h.speed; H.down = h.down && this.state === 'work'; H.avg = h.avg; H.fret = h.fret || 0; H.z = h.z;
      this.content = Math.max(0, this.content - dt);
      if (this.graceT > 0) this.graceT -= dt;
      this.touch = 0; this.work(dt, H);
      if (this.tame) for (const k of ['bored', 'cross', 'heat', 'slosh']) if (this[k] > .9) this[k] = .9; // the first floor cannot be lost
      this.idleT = this.progress > this.pp + 1e-6 ? 0 : this.idleT + dt; this.pp = this.progress;
      if (this.state === 'work') { this.danger = clamp(this.danger); if (this.touch) this.started = true; }
      // Live warning: say what the glove is doing wrong before it costs anything.
      const rise = this.danger - this.pd; this.pd = this.danger; this.hurt = damp(this.hurt, this.touch && rise > dt * .16 ? 1 : 0, 9, dt);
      const cry = this.state === 'work' && this.why && this.hurt > .35 && this.danger > .22 ? this.why : this.state === 'work' && this.danger > .5 && rise > 0 && this.hurt < .3 && this.type !== 'burglar' && this.type !== 'razor' ? 'HELLO?' : '';
      if (cry) { this.tagText = cry; this.tag = Math.min(1, this.tag + dt * 8); } else this.tag = Math.max(0, this.tag - dt * 1.6);
      this.happy = damp(this.happy, this.state === 'done' ? 1 : this.content > 0 ? 1 : 0, 7, dt);
      this.gold = damp(this.gold, this.glad ? 1 : 0, 9, dt);
      this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 1.6 + this.r() * 3.5; this.blink = this.blinkT < .12 ? 1 : 0;
      this.shake = Math.max(0, this.shake - dt * 1.6);
      // The glove follows the hand; when the job ends it drops out of the window.
      const k = this.state === 'work' ? 0 : 1; this.gone = damp(this.gone, k, k ? 5 : 12, dt);
      this.gx = H.x; this.gy = H.y;
      this.lift = damp(this.lift, H.down ? 0 : 1, 22, dt);
      this.lag.step(dt, clamp(-H.vx * .0016, -.75, .75)); this.wig.forEach((w, i) => w.step(dt, clamp((H.vx + H.vy * .4) * .0022, -1.2, 1.2) * (i % 2 ? 1 : .8)));
      this.squash.step(dt, 1); this.puffs.step(dt);
      if (this.anim) this.anim(dt, H);
    }
    land() { this.squash.x = .78; this.squash.v = 0; }
    wigs() { return this.wig.map(w => w.x); }
    // Place the glove for this room; fn draws tool + hand with the contact point at 0,0.
    hand(g, fn, shadowR = 9) {
      const drop = this.gone * this.gone * 95, L = this.lift;
      if (this.gone > .98) return;
      const x = this.gx, y = this.gy + drop;
      g.save(); g.globalAlpha = .22 * (1 - L * .5); K.ell(g, x + 2 + L * 3, y + 2 + L * 9, shadowR * (1 + L * .25), shadowR * .55, '#1d1230'); g.restore();
      g.save(); g.translate(x, y - L * 7); const s = this.squash.x * (1 + L * .06); g.scale((1 + L * .06) * (2 - this.squash.x), s); fn(g, L); g.restore();
      if (this.hurt > .08) for (let i = 0; i < 3; i++) { const a = -2.5 + i * .5, q = 17 + (i % 2) * 3; K.line(g, [x + Math.cos(a) * q, y + Math.sin(a) * q - 4, x + Math.cos(a) * (q + 7 * this.hurt), y + Math.sin(a) * (q + 7 * this.hurt) - 4], 2.2, '#e22f3e'); }
    }
    paintBack(g) { }   // static scenery, cached by the renderer
    work() { } draw() { }
  }
  MH.Job = Job;
  MH.makeJob = (type, o) => new MH.JOBS[type](o);

  // ---- wallpaper: each flat's own bad decision ------------------------------------
  K.wall = (g, base, kind, c1, c2, r) => {
    K.rect(g, -4, -4, 108, 118, base);
    g.save();
    if (kind === 'stripe') for (let x = -2; x < 104; x += 9) { K.rect(g, x, -4, 4, 118, c1); K.rect(g, x + 5.6, -4, .9, 118, c2); }
    if (kind === 'dots') for (let y = 0, k = 0; y < 116; y += 7.5, k++) for (let x = (k % 2) * 6; x < 106; x += 12) K.ell(g, x, y, 1.9, 1.9, k % 3 ? c1 : c2);
    if (kind === 'flower') for (let y = 4, k = 0; y < 118; y += 17, k++) for (let x = (k % 2) * 11 + 2; x < 108; x += 22) { for (let i = 0; i < 5; i++) { const a = i * MH.TAU / 5 + k; K.ell(g, x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.6, 2.6, 2.6, c1); } K.ell(g, x, y, 2, 2, c2); }
    if (kind === 'arch') for (let y = 0, k = 0; y < 124; y += 15, k++) for (let x = (k % 2) * 10; x < 112; x += 20) { K.ell(g, x, y, 10, 13, c1); K.ell(g, x, y, 6.5, 9, base); K.ell(g, x, y, 3, 5, c2); }
    if (kind === 'tile') { for (let y = -2; y < 116; y += 11) for (let x = -2; x < 104; x += 11) K.rr(g, x + .4, y + .4, 10.2, 10.2, .8, ((x * 7 + y * 3) | 0) % 5 === 0 ? c2 : c1); }
    if (kind === 'diamond') for (let y = 0, k = 0; y < 122; y += 10, k++) for (let x = (k % 2) * 8; x < 110; x += 16) K.poly(g, [x, y - 9, x + 7, y, x, y + 9, x - 7, y], (k + ((x / 16) | 0)) % 2 ? c1 : c2);
    g.restore();
    // daylight falling in from the upper left
    const q = g.createLinearGradient(0, 0, 100, 110); q.addColorStop(0, 'rgba(255,252,235,.22)'); q.addColorStop(.5, 'rgba(255,252,235,0)'); q.addColorStop(1, 'rgba(30,14,60,.30)'); g.fillStyle = q; g.fillRect(-4, -4, 108, 118);
  };
})(window.MH);
