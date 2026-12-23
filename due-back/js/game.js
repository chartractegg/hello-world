// Due Back. The loop, the camera, the hand-overs and the ending.
import * as THREE from '../vendor/three.module.min.js';
import { createEnvironment, addLights } from './env.js';
import { Field, Prints, shared, CELL } from './field.js';
import { Forms, Figures } from './straw.js';
import { Walker, PARTS } from './walker.js';
import { People, OWNERS, LOOKS, YOU } from './people.js';
import { StepMemory } from './attention.js';
import { Arcs } from './arcs.js';
import { Puffs } from './puffs.js';
import { createAudio } from './audio.js';
import { UI } from './ui.js';
import { REGIONS, buildTrail, regionAt, palAt, pathX, heading, height, footY, water } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = t => t * t * (3 - 2 * t), sst = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const OPEN_STEPS = 30, SAVE = 'due-back-1';
const colOwner = [...OWNERS.map(o => o.color), YOU].map(c => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace));   // raw sRGB values: our shaders write display colour

export class Game {
  constructor(canvas, opts = {}) {
    this.opts = opts; const mobile = matchMedia('(pointer: coarse)').matches; this.quality = opts.quality || (mobile ? .85 : 1);
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.toneMapping = THREE.NoToneMapping; R.setClearColor(0x33495a);
    this.dprMax = Math.min(window.devicePixelRatio || 1, 2); this.dpr = opts.dpr || Math.min(this.dprMax, 1.75);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, .1, 420);
    this.scene.environment = createEnvironment(R); this.scene.fog = new THREE.FogExp2(0xffffff, .012); this.lights = addLights(this.scene);
    this.field = new Field(this.quality); this.scene.add(this.field.group); this.forms = new Forms(this.quality); this.scene.add(this.forms.group);
    this.figs = new Figures(LOOKS); this.scene.add(this.figs.mesh);
    this.walker = new Walker(this.scene, this.figs); this.people = new People(this.scene, this.figs, this.walker);
    this.prints = new Prints(); this.scene.add(this.prints.mesh); this.mark = new Prints(4); this.mark.mesh.renderOrder = 30; this.mark.mesh.material.transparent = true; this.scene.add(this.mark.mesh);   // the next print's rim, drawn again over the body so it is never lost behind it
     this.arcs = new Arcs(); this.scene.add(this.arcs.mesh); this.puffs = new Puffs(); this.scene.add(this.puffs.mesh); this.born = new Map(); this.pc = [0, 1, 2, 3].map(() => new THREE.Color());
    this.trail = buildTrail(); this.people.addStones(this.trail);
    this.audio = opts.noAudio ? new Proxy({}, { get: () => () => {} }) : createAudio(); this.ui = new UI(this); this.mem = new StepMemory();
    this.idx = 0; this.region = 0; this.state = 'title'; this.world = 0; this.activity = 0; this.actTo = 0; this.now = 0; this.lastTap = -9; this.tau = .47;
    this.accord = .5; this.touches = new Map(); this.stats = { steps: 0, L: 0, R: 0, dtL: [], dtR: [], perPart: {}, guess: 0, hit: 0 };
    this.done = []; this.shown = 3; this.phantomQ = []; this.camP = V(); this.camL = V(); this.camK = { d: 4.7, h: 3.9, a: 2.5, yaw: 0, side: 0 }; this.camNow = { ...this.camK }; this.shake = 0; this.stillT = 0;
    this.open = 0; this.flight = null; this.hold = 0; this.arc = 0; this.finale = null; this.guess = null; this.tick = 0; this.fps = { t: 0, n: 0, slow: 0, fast: 0 };
    this.walker.onLand = (p, side, s) => this.landed(p, side, s);
    this.walker.place({ x: pathX(0), z: 0, yaw: heading(0) }); this.walker.last = 'R';
    this.primeOpening(); this.restore(); this.resize(); this.updateCamera(1, true);
    addEventListener('resize', () => this.resize());
  }
  // The first frame: straw hanging, left foot already raised above the first print.
  primeOpening() { const w = this.walker; w.idle = 1; for (let i = 0; i < 40; i++) w.update(1 / 60, this.trail[0]); }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < .8 ? 58 : w / h < 1.3 ? 50 : 42; this.cam.updateProjectionMatrix(); }

  // ------------------------------------------------------------ input: left half, left foot. right half, right foot.
  down(id, x, y) {
    const side = x < innerWidth / 2 ? 'L' : 'R'; this.touches.set(id, { side, x, y, t: this.now }); this.stillT = 0;
    this.audio.start(); this.ui.touch(side, true);
    if (this.ui.blocking) return;
    switch (this.state) {
      case 'title': this.state = 'walk'; this.ui.start(); /* falls through */
      case 'walk': this.tap(side, x, y); break;
      case 'meet': this.audio.ui(); break;
      case 'given': if (this.flight === null) { this.leaveOwner(); this.tap(side, x, y); } break;
      case 'open': this.tapOpen(side, x, y); break;
      case 'lift': case 'silence': if (this.open > OPEN_STEPS + 20) break;      // enough: it stops listening
        if (this.state === 'silence') this.ui.say('Leave them up.', 0, true); this.tapOpen(side, x, y); this.state = 'lift'; this.quiet = 0; break;
      case 'auto': { const d = -this.walker.pos.z + 2 + Math.random() * 6; this.field.front.seed(pathX(d) + (x / innerWidth - .5) * 5, -d, 2.5); break; }
    }
  }
  up(id) { const t = this.touches.get(id); this.touches.delete(id); if (t) this.ui.touch(t.side, [...this.touches.values()].some(o => o.side === t.side));
    if (this.state === 'meet' && this.touches.size === 0) { if (this.hold > (this.meetI === 3 ? .02 : .45)) this.give(); } }                 // the one he never lent goes back at a touch

  tap(side) {
    if (this.walker.leap) { this.buffer = { side, t: this.now }; return; }                   // input buffering while airborne
    const p = this.trail[this.idx]; if (!p) return;
    const dt = this.now - this.lastTap, ideal = p.beats * this.tau, paused = dt > Math.max(1.15, ideal * 2.4) || this.idx === 0;
    if (p.foot === 'B' && dt < .13 && !p.last) return;                                         // second thumb of the previous tap
    const wrong = p.foot !== 'B' && side !== p.foot;
    let u = paused ? .55 : Math.exp(-(((dt - ideal) / this.tau / .24) ** 2)); if (wrong) u = 0;
    if (!paused && dt / p.beats > .16) this.tau = clamp(lerp(this.tau, dt / p.beats, .2), .21, .72);
    this.accord = lerp(this.accord, u, .22); this.lastTap = this.now;
    const target = V(p.x, p.y, p.z), foot = p.foot === 'B' ? side : wrong ? side : p.foot;
    if (wrong) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = (side === 'L' ? -1 : 1) * p.lat * 2; target.x += c * k; target.z -= s * k; target.y = footY(target.x, target.z); }
    this.phantomNow(p, u);
    if (p.leap) { const T = this.walker.step(target, 'B', { leap: true, strength: 1.2 + u, tau: this.tau }); this.shake = Math.max(this.shake, .25); this.leapEnd = this.world + T; }
    else { if (p.last) { this.walker.step(V(p.x - .17 * Math.cos(p.yaw), p.y, p.z + .17 * Math.sin(p.yaw)), 'L', { tau: this.tau }); this.second = { t: .10, p: V(p.x + .17 * Math.cos(p.yaw), p.y, p.z - .17 * Math.sin(p.yaw)) }; }
      else this.walker.step(target, foot, { strength: .8 + u * .5, wrong, tau: this.tau }); }
    this.audio.step({ side: p.foot === 'B' ? 'B' : side, unison: u, accent: p.beats > 1.1 ? 1 : .6, pan: clamp((target.x - this.walker.pos.x) * .8, -.6, .6), leap: !!p.leap });
    this.wrongs = wrong ? (this.wrongs || 0) + 1 : 0; if (this.wrongs > 1) { this.wrongs = 0; this.ui.taught = 3; this.ui.shownFoot = null; }      // lost the feet: show the rings for a while
    if (wrong) this.audio.scatter(); this.buzz(p.leap ? 22 : wrong ? [6, 30, 6] : 7 + u * 6);
    this.record(p, foot, paused ? this.tau * p.beats : dt, paused, u, wrong); this.idx++; this.advance(); this.wake(1.25 * (this.trail[this.idx]?.beats || 1));
  }
  // On open ground nobody's prints lead. Where you tap shapes the step: higher is longer, further out is wider.
  tapOpen(side, x, y) {
    if (this.walker.leap) return; const dt = this.now - this.lastTap, paused = dt > 1.3; if (!paused) this.tau = clamp(lerp(this.tau, dt, .2), .21, .72); this.lastTap = this.now;
    const ny = y / innerHeight, nx = Math.abs(x / innerWidth - .5) * 2, str = .72 + .95 * clamp((.95 - ny) / .5, 0, 1), lat = .14 + .26 * nx;
    this.openStep(side, str, lat, paused ? this.tau : dt, paused); this.open++; const u = this.guessedRight ? 1 : .6;
    this.audio.step({ side, unison: u, accent: .7, pan: side === 'L' ? -.3 : .3 }); this.buzz(7); this.wake(1.3);
    if (this.state === 'open' && this.open === OPEN_STEPS) { this.state = 'lift'; this.ui.say('Lift your thumbs.', 0, true); this.quiet = 0; }
  }
  openStep(side, str, lat, dt, paused, auto = null) {
    const w = this.walker, d = Math.max(this.openD || 0, -w.foot[w.last].p.z) + str, yaw = heading(d), sg = side === 'L' ? -1 : 1, x = pathX(d) + sg * lat * Math.cos(yaw), z = -d - sg * lat * Math.sin(yaw), y = footY(x, z); this.openD = d;
    w.step(V(x, y, z), side, { strength: auto ? .7 : 1, tau: dt });
    const p = { d, x, y, z, yaw, foot: side, beats: 1, stride: str, lat, leap: 0, region: 5, auto }; this.checkGuess(p);
    if (!auto) this.record(p, side, dt, paused, .7, false); else this.done.push({ x, y, z, yaw, foot: side, col: auto.col, t: this.world, u: 1, rec: null });
    this.openNext(d, side, dt); return p;
  }
  openNext(d, side, dt) { const g = this.guess = this.makeGuess(); const s2 = side === 'L' ? 'R' : 'L', d2 = d + (g ? g.str : 1.1), l2 = (g ? g.lat : .24) * (s2 === 'L' ? -1 : 1), y2 = heading(d2); this.nextOpen = { d: d2, x: pathX(d2) + l2 * Math.cos(y2), z: -d2 - l2 * Math.sin(y2), yaw: y2, foot: s2, beats: 1, stride: 1 }; this.nextOpen.y = footY(this.nextOpen.x, this.nextOpen.z); }
  next() { return this.state === 'open' || this.state === 'lift' || this.state === 'silence' || this.state === 'auto' ? this.nextOpen : this.trail[this.idx]; }

  record(p, foot, dt, paused, u, wrong) {
    const s = this.stats, rec = { foot: foot === 'L' ? -1 : 1, str: p.stride, lat: p.lat, dt: Math.min(dt, 1.4), owner: p.region, leap: !!p.leap, pause: !!paused, x: p.x, y: p.y, z: p.z };
    if (p.region < 5) this.checkGuess(p); this.mem.push(rec); s.steps++; s[foot]++; if (!paused && !p.leap && this.prevFoot && this.prevFoot !== foot && p.beats) (foot === 'L' ? s.dtL : s.dtR).push(dt / p.beats);
    this.prevFoot = foot; for (const k of PARTS) if (this.walker.has[k]) s.perPart[k] = (s.perPart[k] || 0) + 1;
    const c = colOwner[p.region]; this.done.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, foot, col: c, t: this.world, u, wrong });
    if (p.foot === 'B' && !p.last) { const q = .3, cc = Math.cos(p.yaw), ss = Math.sin(p.yaw), L = this.done.at(-1); L.foot = 'L'; L.x -= q * cc; L.z += q * ss; this.done.push({ ...L, foot: 'R', x: p.x + q * cc, z: p.z - q * ss }); }
    this.guess = p.region >= 2 ? this.makeGuess() : null; if (s.steps % 6 === 0) this.save();
  }
  makeGuess() { const a = this.mem.attend(this.mem.h.slice(-4)); return a && { ...a.step, weights: a.weights }; }
  checkGuess(p) { const g = this.guess; this.guessedRight = false; if (!g) return; this.stats.guess++; const f = g.foot < 0 ? 'L' : 'R'; if (f === p.foot && Math.abs(g.str - p.stride) < .3) { this.stats.hit++; this.guessedRight = true; } }

  // the unseen walker: keeps the ideal rhythm. Near your own step the two footfalls fuse; otherwise you hear a flam.
  phantomNow(p, u) { const near = u > .72; if (near || this.phantomDue > 0) { this.audio.phantom({ side: p.foot, pan: 0, dist: near ? .2 : .6 }); }
    const n = this.trail[this.idx + 1]; this.phantomDue = n ? n.beats * this.tau : 0; }
  wake(beats) { this.awake = Math.max(.38, beats * this.tau) + (this.walker.leap ? this.walker.leap.T : 0); this.actTo = 1; this.activity = Math.max(this.activity, .85); }
  landed(p, side, s) {
    const open = this.region === 5, e = (open ? 3.0 : 2.2) + 5.2 * this.accord * s; this.field.front.seed(p.x, p.z, e, side === 'B' ? 1.2 : .62); this.shake = Math.max(this.shake, side === 'B' ? .5 : .07 * s);
    const c = this.pc; palAt(-p.z, 1, c[0]); palAt(-p.z, 2, c[1]); palAt(-p.z, 4, c[2]); palAt(-p.z, 3, c[3]); this.puffs.burst(p, side === 'B' ? 46 : 7 + s * 9 | 0, side === 'B' ? 1.9 : .75 + s * .35, c, this.world, this.walker.vel);
    if (side === 'B') { this.audio.step && this.buzz(26); this.stop = .055; }                                             // hit stop on a big landing
    if (this.region === 3 || water(-p.z) > .5) this.audio.setRegion(3);
  }
  advance() {
    const p = this.trail[this.idx - 1]; const r = p.region; if (r !== this.region) this.enterRegion(r);
    this.shown = this.idx + 3; if (p.last) this.meet(r);
    const n = this.trail[this.idx]; if (n && n.leap && r === 0 && !this.taughtLeap) { this.taughtLeap = true; this.ui.say('Both thumbs.', 2.2); this.ui.rings('B'); }
  }
  enterRegion(r) { this.region = r; this.audio.setRegion(r); const say = ['', 'Quick, quick, slow. This is how she walks.', 'One long, one short. The outline is my guess at your next step.', 'He takes his time.', 'He keeps changing his mind.', 'Nobody’s footprints here. Go where you like.'][r]; if (say) this.ui.say(say, 4.6); }

  // ------------------------------------------------------------ giving things back: hold, then lift
  meet(i) { this.state = 'meet'; this.meetI = i; this.hold = 0; this.meetT = 0; this.idleMeet = 0; this.ui.say(['The umbrella. Hold anywhere.', 'The head. Hold.', 'The left leg.', 'The right leg. He never lent it.', 'The breath.'][i], 0); this.ui.rings(i < 2 ? 'hold' : null); }   // told twice, then trusted
  give() {
    const i = this.meetI, part = PARTS[i], W = this.walker, P = W.parts[part]; this.state = 'given'; this.ui.rings(null); this.activity = 0; this.actTo = 0; this.awake = 0; this.audio.handover(part); this.buzz(18);
    const objs = part === 'broom' || part === 'oar' ? [P.upper, P.lower] : [P.group]; this.flight = { t: 0, i, objs, from: objs.map(o => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone(); }) };
    W.has[part] = false; for (const o of objs) { this.people.hold.add(o); } this.people.tool[i] = P; W.hold = 0; const n = this.stats.perPart[part] || 0; this.returned = n;
    this.audio.setParts({ ...W.has });
  }
  landGift() {
    const i = this.flight.i, n = this.returned; this.flight = null; this.shake = .2; this.buzz([10, 40, 18]);
    this.ui.say([`The umbrella, returned. ${n} steps, one bent rib.`, 'The head. She says it was only ever a kettle.', `The left leg, returned. ${n} steps shorter.`, '', 'The breath. The dancers were waiting for it.'][i], 0);
    this.ui.rings('next'); this.audio.ownerLoop(PARTS[i], 1, -.4); this.save();
  }
  leaveOwner() { const i = this.meetI; this.strawing = PARTS[i]; this.audio.gather(); this.ui.say('', 0); this.ui.rings(null); this.field.front.seed(this.walker.pos.x, this.walker.pos.z, 13, 1.2);
    if (i === 4) { this.state = 'open'; this.enterRegion(5); this.openD = -this.walker.foot.L.p.z; this.openNext(this.openD, 'R', this.tau); this.state = 'open'; this.walker.last = 'R'; } else { this.state = 'walk'; this.idx = this.trail.findIndex(p => p.region === i + 1); }
    this.lastTap = -9; if (i === 4) { const y = this.lastY; } }

  // ------------------------------------------------------------ the end
  beginAuto() { this.state = 'auto'; this.finale = { n: 0, wait: 0, ctx: this.mem.h.slice(-4), limit: this.mem.h.length, own: new Float32Array(6), k: 0 }; this.ui.say('', 0); this.ui.rings('empty'); this.autoStep(); }
  autoStep() {
    const F = this.finale, a = this.mem.attend(F.ctx, { limit: F.limit }); if (!a) return; const s = a.step; F.ctx.push(s); if (F.ctx.length > 8) F.ctx.shift(); F.n++;
    const col = new THREE.Color(0, 0, 0); a.weights.forEach((w, k) => { F.own[this.mem.h[k].owner] += w; const c = colOwner[this.mem.h[k].owner]; col.r += c.r * w; col.g += c.g * w; col.b += c.b * w; });
    const side = s.foot < 0 ? 'L' : 'R', p = this.openStep(side, clamp(s.str, .6, 1.8), clamp(s.lat, .12, .42), clamp(s.dt, .22, 1.1), false, { col });
    if (F.n === 1) this.audio.dryStep(side); else this.audio.step({ side, unison: .9, accent: .6, pan: side === 'L' ? -.3 : .3, straw: true });
    this.buzz(F.n < 4 ? 9 : 4); if (F.n > 1) for (const k of this.mem.constructor === StepMemory ? this.mem.top(a.weights, 6) : []) { const h = this.mem.h[k]; this.arcs.add(V(h.x, h.y + .05, h.z), V(p.x, p.y + .05, p.z), colOwner[h.owner], a.weights[k], this.now); const pr = this.done.find(q => q.x === h.x && q.z === h.z); if (pr) pr.lit = this.now; }
    F.wait = clamp(s.dt, .22, 1.1); this.wake(3); this.awake = 5;
    if (F.n === 7) this.ui.say('Each step is drawn from the ones you took.', 5.2);
    if (F.k > .84 && !this.receipted) { this.receipted = true; this.showReceipt(); }
  }
  showReceipt() {
    const F = this.finale, sum = F.own.reduce((a, b) => a + b, 0) || 1, st = this.stats, med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
    this.ui.receipt({ perPart: st.perPart, share: [...F.own].map(v => v / sum), steps: st.steps, diff: med(st.dtL) - med(st.dtR), guess: st.guess ? st.hit / st.guess : 0 }); try { localStorage.removeItem(SAVE); } catch {} this.saved = true;
  }

  // ------------------------------------------------------------ keep your place. Nothing happens while you are away.
  save() { if (this.saved || this.opts.noSave || this.state === 'auto') return; try { localStorage.setItem(SAVE, JSON.stringify({ idx: this.idx, region: this.region, state: this.state === 'open' || this.state === 'lift' ? 'open' : 'walk', open: this.open, openD: this.openD, has: this.walker.has, tau: this.tau, h: this.mem.h.map(q => [q.foot, +q.str.toFixed(2), +q.lat.toFixed(2), +q.dt.toFixed(3), q.owner, q.leap | 0, q.pause | 0, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)]), st: this.stats, w: this.world })); } catch {} }
  restore() {
    if (this.opts.noSave) return; let s; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch {} if (!s || !(s.h?.length > 8)) return;
    try { this.jump(s); } catch (e) { console.warn('could not resume', e); }
  }
  jump(s) {
    this.tau = s.tau; this.world = s.w || 0; this.region = s.region; this.open = s.open || 0; this.openD = s.openD; Object.assign(this.stats, s.st);
    for (const q of s.h) { const o = { foot: q[0], str: q[1], lat: q[2], dt: q[3], owner: q[4], leap: !!q[5], pause: !!q[6], x: q[7], y: q[8], z: q[9] }; this.mem.push(o); this.done.push({ x: o.x, y: o.y, z: o.z, yaw: heading(-o.z), foot: o.foot < 0 ? 'L' : 'R', col: colOwner[o.owner], t: 0, u: .5 }); }
    PARTS.forEach((k, i) => { if (!s.has[k]) this.takeSilently(i); });
    this.idx = s.idx; let p; if (s.state === 'open') { this.state = 'title'; this.resumeTo = 'open'; const d = s.openD; p = { x: pathX(d), z: -d, yaw: heading(d) }; }
    else { while (this.trail[this.idx] && !this.walker.has[PARTS[this.trail[this.idx].region]]) this.idx++; if (this.trail[this.idx - 1]?.last && this.walker.has[PARTS[this.trail[this.idx - 1].region]]) this.idx--; p = this.trail[Math.max(0, this.idx - 1)]; }
    this.field.front.recentre(p.z); this.field.front.restoreBand(-p.z); this.walker.place(p); this.shown = this.idx + 3; this.region = s.state === 'open' ? 5 : this.trail[this.idx].region;
    if (s.state === 'open') this.openNext(s.openD, 'R', this.tau); for (let i = 0; i < 40; i++) this.walker.update(1 / 60, s.state === 'open' ? this.nextOpen : this.trail[this.idx]);
    this.resumed = this.saidRain = this.taughtLeap = true; this.ui.resumed();
  }
  takeSilently(i) { const part = PARTS[i], P = this.walker.parts[part], objs = P.upper ? [P.upper, P.lower] : [P.group]; for (const o of objs) this.people.hold.add(o); this.walker.has[part] = false; this.walker.straw[part] = 1; this.people.tool[i] = P; this.people.done[i] = 1; }
  buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch {} }

  // ------------------------------------------------------------ one frame
  frame(rdt) {
    rdt = Math.min(rdt, .05); this.now += rdt; if (this.stop > 0) { this.stop -= rdt; rdt *= .12; }
    // time: it runs while you walk
    if (this.awake > 0) { this.awake -= rdt; this.actTo = 1; } else this.actTo = 0;
    if (this.state === 'meet') { this.meetT += rdt; this.actTo = Math.max(this.actTo, this.touches.size ? .9 : this.meetT < 1.3 ? 1 : 0); this.hold = clamp(this.hold + (this.touches.size && this.meetT > (this.meetI === 3 ? 1.3 : .35) ? rdt * 1.25 : -rdt * 2), 0, 1); this.walker.hold = this.hold; if (this.hold > (this.meetI < 2 ? .45 : .98) && !this.askedLift) { this.askedLift = true; this.ui.say('Now lift.', 0); } if (this.hold < .1 && this.askedLift) { this.askedLift = false; }
      if (this.touches.size) this.idleMeet = 0; else if ((this.idleMeet = (this.idleMeet || 0) + rdt) > 5) { this.idleMeet = -1e9; this.ui.say('Hold anywhere, then lift.', 0); this.ui.rings('hold'); } }
    this.activity += (this.actTo - this.activity) * Math.min(1, rdt * (this.actTo > this.activity ? 16 : 5.5)); if (this.activity < .004) this.activity = 0;
    const a = this.activity, dt = rdt * a; this.world += dt; shared.uTime.value = this.world; const W = this.walker, d = -W.pos.z;
    if (this.buffer && !W.leap) { const b = this.buffer; this.buffer = null; if (this.now - b.t < .28) this.tap(b.side); }
    if (this.second) { this.second.t -= rdt; if (this.second.t <= 0) { W.step(this.second.p, 'R', { tau: this.tau }); this.second = null; } }
    if (this.phantomDue > 0) { this.phantomDue -= dt; if (this.phantomDue <= 0 && this.state === 'walk') { const n = this.trail[this.idx]; if (n) this.audio.phantom({ side: n.foot, pan: .1, dist: .6 }); this.phantomDue = 0; } }
    if (this.resumeTo && this.state === 'walk') { this.state = this.resumeTo; this.resumeTo = null; }
    // the ending
    if (this.state === 'lift' && (this.touches.size === 0 || this.open > OPEN_STEPS + 20) && this.now - this.lastTap > this.tau * 1.7) { this.state = 'silence'; this.quiet = 0; this.awake = 0; }
    if (this.state === 'silence') { this.quiet += rdt; this.audio.setHeld(Math.max(0, 1 - this.quiet / .9)); if (this.quiet > .7) this.ui.say('', 0); if (this.quiet > 4.0) this.beginAuto(); }
    if (this.state === 'auto') { const F = this.finale; F.wait -= rdt; if (F.wait <= 0) this.autoStep(); F.k = clamp(F.k + (F.n > 4 ? rdt * .035 : 0), 0, 1); this.audio.finale(sst(0, .8, F.k)); if (F.k > .15) this.field.front.settleBack(d * (1 - (F.k - .15) * 2.6), d - 6); }
    if (this.strawing) { const k = this.strawing; W.straw[k] = Math.min(1, W.straw[k] + dt * 1.1); if (W.straw[k] >= 1) this.strawing = null; }
    W.ghost = PARTS.every(k => !W.has[k]) ? 1 : 0; const fl = this.figs.flow; fl.set(W.vel.x, 0, W.vel.z, this.world);
    W.update(dt, this.next(), rdt);
    // owners: during a hand-over only the owner's time moves
    const dts = [dt, dt, dt, dt, dt]; if (this.state === 'given') { const i = this.meetI; dts[i] = rdt; if (!this.flight) this.people.done[i] = Math.min(1, this.people.done[i] + rdt * .55); }
    this.people.update(dts, d, -this.camP.z - 4); if (this.state === 'auto') { const F = this.finale; const SL = [[-1.5, .5], [1.5, .9], [-2.5, 2.2], [2.6, 2.5], [.1, 2.9]]; if (F.k > .27 && !F.n0) F.n0 = F.n; for (let i = 0; i < 5; i++) { const k = F.n0 ? clamp((F.n - F.n0 - i * 2) / 4, 0, 1) : 0; if (k > 0) { const q = this.people.along[i] = Math.max(this.people.along[i], .001) + (k > 0 ? rdt * .5 : 0); this.people.walkAlong(i, Math.min(1, q), W, SL[i][0], SL[i][1], rdt); } } }
    if (this.flight) this.updateFlight(rdt);
    this.figs.flush(); this.field.update(dt, W.pos, this.rainLevel(d), 1 - sst(0, .5, a)); this.forms.update(dt, d, (x, z) => { const f = this.field.front; return f.data[f.idx(Math.floor(x / CELL), Math.floor(z / CELL)) * 4] > 60; }, this.state === 'auto' && this.finale.k > .08); this.people.showAll = this.state === 'auto' && this.finale.k > .08;
    this.updateMood(d); this.updatePrints(); this.puffs.update(this.world); this.arcs.update(this.now, this.finale ? this.finale.k : 0); this.updateCamera(rdt, false);
    this.audio.setActivity(a); this.ui.update(rdt, a); this.renderer.render(this.scene, this.cam); this.watchFps(rdt);
  }
  rainLevel(d) { const v = sst(20, 30, d) * (1 - sst(68, 84, d)); if (v > 0 !== this.rained) { this.rained = v > 0; } if (v > .05 && !this.saidRain) { this.saidRain = true; this.ui.say('It rains when you walk.', 4.2); } this.audio.setRain(v); return v * .9; }
  updateFlight(dt) { // the thing itself crosses the stopped world
    const F = this.flight; F.t += dt / 1.15; const t = Math.min(1, F.t), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; F.objs.forEach((o, i) => { const to = o.matrixAutoUpdate ? (o.updateMatrix(), o.matrix) : o.matrix; const p0 = V(), q0 = new THREE.Quaternion(), s0 = V(), p1 = V(), q1 = new THREE.Quaternion(), s1 = V(); F.from[i].decompose(p0, q0, s0); to.decompose(p1, q1, s1);
      p0.lerp(p1, e); p0.y += Math.sin(Math.PI * e) * .75; q0.slerp(q1, e); if (o.matrixAutoUpdate) { o.position.copy(p0); o.quaternion.copy(q0); } else o.matrix.compose(p0, q0, V(1, 1, 1)); o.matrixWorldNeedsUpdate = true; if (i === 0) this.flightP = p0.clone(); });
    if (F.t >= 1) this.landGift(); }
  updateMood(d) {
    shared.uFogD.value = d; const n = sst(256, 284, d) * (1 - sst(322, 346, d)); shared.uNight.value = n; this.ui.tone(d, n); const L = this.lights; const pal = this.tmpC || (this.tmpC = new THREE.Color()); 
    L.sun.intensity = lerp(2.6, .85, n); L.sun.color.setHex(0xfff1d6).lerp(palAt(d, 7, pal), n * .8); L.hemi.intensity = lerp(.75, .35, n); L.rim.intensity = lerp(1.1, 1.9, n); this.scene.environmentIntensity = lerp(1, .42, n);
    palAt(d, 6, pal); this.scene.fog.color.setRGB(pal.r, pal.g, pal.b, THREE.SRGBColorSpace);
    this.scene.fog.density = shared.uFogDen.value = lerp(lerp(.0125, .015, n), .0019, this.finale ? sst(0, .5, this.finale.k) : 0); shared.uSpread.value = 1 + (this.finale ? 9 * sst(.2, .75, this.finale.k) : 0);
    if (n > 0 && !this.lampSet) { this.lampSet = true; const g = this.people.places[4].group, U = shared.uLamps.value; [[-1.8, -3.0], [1.8, -3.0], [-1.7, .2], [1.7, .2]].forEach(([x, z], i) => { const p = V(x, 1.9, z).applyMatrix4(g.matrixWorld); U[i].set(p.x, p.y, p.z, 0); }); }
    if (this.lampSet) for (const u of shared.uLamps.value) u.w = n * (.55 + .7 * this.people.done[4]);
  }
  updatePrints() {
    const P = this.prints, M = this.mark, D = this.done; let m = 0; const pulse = .5 + .5 * Math.sin(this.now * 5); let n = 0; const clr = shared.uClear.value; clr.forEach(c => c.z = 0); let ci = 0; P.mesh.material.uniforms.uFar.value = this.finale ? .45 * ease(this.finale.k) : 0;
    const start = this.finale ? 0 : Math.max(0, D.length - 90);
    for (let i = start; i < D.length && n < P.max - 20; i++) { const q = D[i], age = this.world - q.t, lit = q.lit ? Math.exp(-(this.now - q.lit) * 1.6) : 0; P.set(n++, q.x, q.y, q.z, q.yaw, q.foot, 0, Math.max(Math.exp(-age * 2.2) * (.3 + q.u), lit), 1.25 * (q.wrong ? .8 : 1) + lit * .8, q.col); }
    if (this.state === 'walk' || this.state === 'title') for (let i = this.idx; i < Math.min(this.trail.length, this.shown + 1); i++) { const p = this.trail[i]; if (p.region !== this.trail[this.idx].region) break; const first = i === this.idx, col = colOwner[p.region]; if (!this.born.has(i)) { this.born.set(i, this.now); if (this.state === 'walk') { palAt(p.d, 4, this.pc[2]); this.puffs.burst(p, 5, .7, [this.pc[2], WHITE], this.world, ZERO); } } const ag = Math.min(1, (this.now - this.born.get(i)) / .26), pop = 1 + 1.9 * Math.pow(ag - 1, 3) + .9 * Math.pow(ag - 1, 2), sc = pop * (first ? 2.25 + .2 * pulse : 1.95); if (ci < 8) clr[ci++].set(p.x, p.z, 1, 0);
      if (first) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), q = p.foot !== 'B' ? 0 : p.last ? .17 : .3; for (const f of p.foot === 'B' ? ['L', 'R'] : [p.foot]) { const e = f === 'L' ? -q : q; M.set(m++, p.x + e * c, p.y, p.z - e * s, p.yaw, f, 3, .75 + .25 * pulse, sc, WHITE); } }
      if (p.foot === 'B') { const q = p.last ? .17 : .3, c = Math.cos(p.yaw), s = Math.sin(p.yaw); P.set(n++, p.x - q * c, p.y, p.z + q * s, p.yaw, 'L', 1, first ? pulse : 0, sc, col); P.set(n++, p.x + q * c, p.y, p.z - q * s, p.yaw, 'R', 1, first ? pulse : 0, sc, col); if (ci < 8) { clr[ci - 1].set(p.x - q * c, p.z + q * s, 1, 0); clr[ci++].set(p.x + q * c, p.z - q * s, 1, 0); } }
      else P.set(n++, p.x, p.y, p.z, p.yaw, p.foot, 1, first ? pulse : 0, sc, col); }
    const g = this.guess; if (g && (this.state === 'walk' || this.state === 'open' || this.state === 'lift' || this.state === 'auto')) { let gd, base; if (this.state === 'walk') { const l = this.trail[this.idx - 1]; base = l && l.region === this.region ? l.d : null; } else base = this.openD; if (base != null) { gd = base + g.str; const yaw = heading(gd), l = g.lat * g.foot, x = pathX(gd) + l * Math.cos(yaw), z = -gd - l * Math.sin(yaw); P.set(n++, x, footY(x, z), z, yaw, g.foot < 0 ? 'L' : 'R', 2, 1, 1.95, this.region === 5 ? colOwner[5] : GUESSC, .03); if (ci < 8) clr[ci++].set(x, z, .8, 0); } }
    P.flush(n); M.flush(m);
  }
  // Behind and above. When the world stops the camera does not: it drifts, so you can look round the held moment.
  updateCamera(dt, snap) {
    const W = this.walker, T = this.camK, C = this.camNow, p = W.pos; this.stillT = this.activity < .1 ? this.stillT + dt : Math.max(0, this.stillT - dt * 3); const st = sst(.2, 5, this.stillT);
    Object.assign(T, { d: 4.5, h: 4.55, a: 3.2, yaw: -.22, side: 0, y: .5 }); if (this.state === 'title') Object.assign(T, { d: 4.3, h: 2.5, a: 2.0, yaw: .34, y: 1.15 });
    const dd = -p.z - REGIONS[2].end; if (this.state === 'walk' && this.region === 3 && dd > -1 && dd < 8) Object.assign(T, { d: 3.4, h: 1.75, a: 3, y: 1.25 });      // follow through the door
    if (this.state === 'walk' || this.state === 'open') for (const i of [0, 1, 3, 4]) { const past = -p.z - REGIONS[i].end + 2; if (past < -.5 || past > 10) continue;      // leaving a place
      if (i === 3) { T.yaw = .30; T.side = .25; } else if (past < 7.2) Object.assign(T, { d: 3.9, h: 1.75, a: 3, y: 1.1, yaw: i === 4 ? -.1 : .12, side: .15 }); }      // round his boat, and under the awnings
    if (this.state === 'walk' || this.state === 'open') { T.yaw += .42 * st; T.h -= 1.1 * st; T.d -= .5 * st; T.d += W.speed * .10; T.a += W.speed * .10; }
    if (this.state === 'meet' || this.state === 'given') { const i = this.meetI; Object.assign(T, { d: 4.4 - this.hold * .35, h: 2.35, a: 1.7, yaw: .16, side: i === 3 ? -1.05 : -.62, y: i === 3 ? .8 : 1.05 }); T.d = (i === 3 ? 6.3 : 5.0) - this.hold * .4; if (i === 3) { T.h = 3.2; T.a = 2.6; } if (this.state === 'given') { T.yaw -= .42 * st; T.a = 2.2; } }
    if (this.state === 'silence') { T.yaw = 0; T.d = 4.3; T.h = 2.7; T.y = .9; } if (this.state === 'lift') { T.d = 4.4; T.h = 3.1; }
    let rate = this.state === 'silence' ? 1.1 : this.state === 'meet' || this.state === 'given' ? 2.6 : 2.8;
    if (this.state === 'auto') { const F = this.finale; rate = 1.25;                          // swing round to face them, with everything they came through behind
      if (F.n < 4) Object.assign(T, { d: 4.3, h: 2.7, a: 2, y: .9 });
      else { const q = sst(0, .28, F.k), r = sst(.26, .5, F.k), dn = F.dn = lerp(F.dn || 0, this.ui.slipUp ? 1 : 0, 1 - Math.exp(-dt * .9)), up = sst(.50, .74, F.k) * (1 - .85 * sst(.80, .95, F.k));   // the slip goes up, the view makes room for it; push it down and you can watch them walk
        Object.assign(T, { yaw: -Math.PI * .955 * q, d: 5.2 + 2.6 * q + 5 * r + 30 * up, h: 2.9 + .4 * q + 3 * r + 44 * up, a: 2 - 3.6 * q - 3 * r - 52 * up, y: .9 + .5 * q, side: 0 });
        const S = { d: 15, h: 3.5, a: 7.6, y: 0 }; for (const n in S) T[n] = lerp(T[n], S[n], dn); } }
    if (this.cam.aspect > 1 && this.state !== 'auto') { T.h *= .74; T.d *= 1.05; T.y += .35; }                 // landscape: lower, closer to eye level
    const k = snap ? 1 : 1 - Math.exp(-dt * rate); for (const n in T) C[n] = C[n] === undefined || snap ? T[n] : C[n] + (T[n] - C[n]) * k;
    const kk = snap ? 1 : 1 - Math.exp(-dt * 5.5); if (snap) this.focus = p.clone(); this.focus.x += (p.x - this.focus.x) * kk; this.focus.z += (p.z - this.focus.z) * (snap ? 1 : 1 - Math.exp(-dt * 8)); this.focY = this.focY === undefined || snap ? W._gy : lerp(this.focY, W._gy + W.air * .22, kk);
    const dir = heading(-p.z - C.a * .4); this.camYaw = this.camYaw === undefined || snap ? dir : lerp(this.camYaw, dir, 1 - Math.exp(-dt * 1.8)); const y = this.camYaw + C.yaw, f = this.focus;
    const gx = f.x + Math.sin(y) * C.d, gz = f.z + Math.cos(y) * C.d; this.camP.set(gx + Math.cos(y) * C.side, Math.max(this.focY + C.h, height(gx, gz) + .9), gz - Math.sin(y) * C.side);
    const lx = f.x - Math.sin(this.camYaw) * C.a + Math.cos(y) * C.side, lz = f.z - Math.cos(this.camYaw) * C.a - Math.sin(y) * C.side; this.camL.set(lx, this.focY + C.y, lz); this.shake *= Math.exp(-dt * 9); const s = this.shake * .09;
    this.cam.position.copy(this.camP).add(V((Math.random() - .5) * s, (Math.random() - .5) * s, 0)); this.cam.lookAt(this.camL); this.cam.getWorldDirection(this.viewD || (this.viewD = V())); const vw = shared.uView.value.set(this.viewD.x, this.viewD.z).normalize(); shared.uRing.value.set(this.cam.position.x + vw.x * 4.5, this.cam.position.z + vw.y * 4.5);
    if (this.state === 'auto') this.cam.far = 900; else this.cam.far = 420; this.cam.updateProjectionMatrix();
  }
  // dynamic resolution, then straw density, to hold the frame rate
  watchFps(dt) {
    const F = this.fps; F.t += dt; F.n++; if (F.t < 1.4) return; const ms = F.t / F.n * 1000; F.t = F.n = 0; this.ms = ms; if (this.opts.fixed || document.hidden) return;
    this.lod = this.lod || 1; if (ms > 21) { F.slow++; F.fast = 0; } else if (ms < 17.6) { F.fast++; F.slow = 0; } else F.slow = F.fast = 0;
    if (F.slow >= 2) { F.slow = 0; if (this.dpr > 1.05) { this.dpr = Math.max(1, this.dpr * .86); this.resize(); } else if (this.lod > .4) { this.lod *= .8; this.field.setDetail(this.lod); } else if (this.dpr > .75) { this.dpr *= .88; this.resize(); } }
    if (F.fast >= 7 && !this.grew && this.dpr < this.dprMax) { F.fast = 0; this.grew = true; this.dpr = Math.min(this.dprMax, this.dpr * 1.12); this.resize(); }
  }
}
const GUESSC = new THREE.Color(1, 1, 1), WHITE = new THREE.Color(1, 1, .95), ZERO = V();
