// The protagonist: a body made of other people's things, posed entirely in code.
import * as THREE from '../vendor/three.module.min.js';
import { createParts } from './parts.js';
import { ticketTag } from './props.js';
import { ik2, boneFrame, Spring } from './pose.js';
import { BONE } from './straw.js';
import { height, water, footY } from './world.js';
import { shared } from './field.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const LEGLEN = 0.52, HIP = 1.0, HIPX = 0.14, FIG = 0;
export const PARTS = ['umbrella', 'kettle', 'broom', 'oar', 'concertina'];
const REPLACES = { umbrella: ['armL', 'foreL', 'armR', 'foreR'], kettle: ['head'], broom: ['thighL', 'shinL', 'footL'], oar: ['thighR', 'shinR', 'footR'], concertina: ['hips', 'chest'] };

export class Walker {
  constructor(scene, figs) {
    this.figs = figs; this.has = Object.fromEntries(PARTS.map(p => [p, true]));
    this.straw = Object.fromEntries(PARTS.map(p => [p, 0]));             // how far straw has taken over each part, 0..1
    const P = this.parts = createParts(); this.root = new THREE.Group(); scene.add(this.root);
    this.hooks = P.createHooks ? P.createHooks() : new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body); this.body.add(this.hooks);
    this.body.add(P.concertina.group); P.concertina.group.position.y = .05;
    this.neck = new THREE.Group(); this.body.add(this.neck); this.neck.add(P.kettle.group);
    this.back = new THREE.Group(); this.body.add(this.back); this.back.add(P.umbrella.group);
    for (const k of ['broom', 'oar']) for (const s of ['upper', 'lower']) { this.root.add(P[k][s]); P[k][s].matrixAutoUpdate = false; }
    this.tags = {}; for (const k of PARTS) { const t = ticketTag(); this.tags[k] = t; }
    P.kettle.group.add(this.tags.kettle); this.tags.kettle.position.set(.17, .30, .06);
    P.umbrella.group.add(this.tags.umbrella); this.tags.umbrella.position.set(.03, .16, 0);
    P.concertina.group.add(this.tags.concertina); this.tags.concertina.position.set(-.21, .10, .05);
    P.oar.upper.add(this.tags.oar); this.tags.oar.position.set(.05, -.2, .04); P.broom.upper.add(this.tags.broom); this.tags.broom.position.set(-.05, -.22, .04);
    this.root.traverse(o => { o.renderOrder = 2; }); this.tagSpring = new Spring(60, 3);
    this.pos = V(0, 0, 0); this.vel = V(); this.yaw = 0; this.speed = 0;
    this.foot = { L: this.mkFoot(-.18), R: this.mkFoot(.18) }; this.last = 'R'; this.next = null; this.tau = .46;
    this.bob = new Spring(210, 15); this.squash = new Spring(300, 16); this.nod = new Spring(120, 9); this.lid = new Spring(420, 15); this.lidTilt = new Spring(300, 11); this.bail = new Spring(50, 3);
    this.sway = new Spring(70, 9); this.roll = new Spring(90, 12); this.umb = new Spring(90, 13); this.umbTilt = new Spring(60, 9); this.splay = new Spring(260, 20); this.twist = new Spring(80, 11);
    this.leap = null; this.air = 0; this.onLand = null; this.idle = 0; this.hold = 0; this.ghost = 0;
    this.pelvis = new THREE.Matrix4(); this.pelvisPos = V(0, HIP, 0);
    this.kneeL = V(); this.kneeR = V(); this.chestTop = V();
  }
  mkFoot(x) { return { p: V(x, 0, 0), a: V(x, 0, 0), b: V(x, 0, 0), t: 1, dur: .1, arc: .1, planted: true, lift: 0 }; }
  place(pr) { const s = Math.sin(pr.yaw), c = Math.cos(pr.yaw); this.yaw = pr.yaw; this.pos.set(pr.x, 0, pr.z); for (const [k, sg] of [['L', -1], ['R', 1]]) { const f = this.foot[k]; f.p.set(pr.x + c * sg * .16, 0, pr.z - s * sg * .16); f.p.y = footY(f.p.x, f.p.z, -f.p.z); f.a.copy(f.p); f.b.copy(f.p); f.t = 1; f.planted = true; } }

  // Put a foot down. The other foot is already on its way to where the next print probably is.
  step(target, side, { leap = false, strength = 1, wrong = false, tau = .46 } = {}) {
    this.tau = tau; this.idle = 0;
    if (leap) {
      const a = this.pos.clone(), T = clamp(.40 + a.distanceTo(target) * .085, .5, .78);
      this.leap = { a, b: target.clone(), t: 0, T, y0: this.groundUnder(a), y1: target.y, strength };
      this.bob.kick(-1.2); this.squash.kick(-3.4); this.umb.to = 1; this.umb.kick(9); return T;
    }
    const f = this.foot[side], o = this.foot[side === 'L' ? 'R' : 'L'];
    f.a.copy(f.p); f.b.copy(target); f.t = 0; f.planted = false; f.pending = strength; f.arc = Math.min(.10, f.a.distanceTo(target) * .15);
    f.dur = clamp(f.a.distanceTo(target) * .10, .045, wrong ? .15 : .085); f.hover = false;
    this.last = side; o.planted = true; if (o.hover) { o.b.copy(o.p); o.b.y = footY(o.p.x, o.p.z, -o.p.z); o.t = 1; o.p.copy(o.b); o.hover = false; }
    if (wrong) { this.roll.kick(side === 'L' ? 3.2 : -3.2); this.nod.kick(4); this.lid.kick(2.4); }
    return f.dur;
  }
  land(side, strength) {
    const f = this.foot[side], sg = side === 'L' ? -1 : 1;
    this.bob.kick(-1.05 * strength); this.squash.kick(-1.5 * strength); this.lid.kick(.75 * strength); this.lidTilt.kick(sg * 2.2 * strength); this.nod.kick(1.1); this.bail.kick(sg * 1.4);
    this.roll.to = sg * -.075; this.twist.to = sg * .16; this.sway.kick(sg * .7); this.tagSpring.kick(sg * 3); if (side === 'L') { this.splay.x = Math.max(this.splay.x, .2); this.splay.kick(14); }
    if (this.onLand) this.onLand(f.p, side, strength);
  }
  groundUnder(p) { return footY(p.x, p.z, -p.z); }

  // dt is world time: when the player stops, the body stops too, mid-stride, one foot in the air.
  update(dt, next, realDt = dt) {
    this.next = next; this.idle += dt; const nl = next && next.foot !== 'B' ? next : null;
    if (this.leap) this.updateLeap(dt); else this.updateWalk(dt, next, nl);
    const sp = this.speed; this.umb.to = this.leap ? 1.02 : Math.max(0, Math.min(.16, sp * .03)); this.umbTilt.to = this.leap ? 1 : 0;
    for (const s of [this.bob, this.squash, this.nod, this.lid, this.lidTilt, this.bail, this.sway, this.roll, this.umb, this.umbTilt, this.splay, this.twist, this.tagSpring]) s.step(dt);
    this.lid.x = Math.max(0, this.lid.x); this.splay.x = clamp(this.splay.x, 0, 1);
    if (this.last === 'L' && this.foot.L.planted && !this.leap) this.splay.to = .55; else this.splay.to = 0;
    this.pose(dt);
  }
  updateWalk(dt, next, nl) {
    const tau = this.tau;
    for (const k of ['L', 'R']) { const f = this.foot[k]; if (f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt / f.dur); const e = f.hover ? f.t * f.t * (3 - 2 * f.t) : f.t * f.t;
      f.p.lerpVectors(f.a, f.b, e); f.p.y += Math.sin(Math.PI * Math.min(1, e * (f.hover ? .82 : 1))) * f.arc;
      if (f.t >= 1 && f.pending) { const s = f.pending; f.pending = 0; f.planted = true; this.land(k, s); } }
    // anticipation: the free foot swings out and waits above the likeliest next print
    const sup = this.foot[this.last]; const freeK = nl ? nl.foot : (this.last === 'L' ? 'R' : 'L'); const fr = this.foot[freeK];
    if (sup.planted && !fr.hover && !fr.pending && this.idle > tau * .16 && next) {
      const tgt = V(next.x, next.y, next.z); if (next.foot === 'B') { const c = Math.cos(next.yaw), s = Math.sin(next.yaw); tgt.lerp(sup.p, .72); tgt.x += c * (freeK === 'L' ? -.16 : .16); }
      const back = V().subVectors(tgt, sup.p).setY(0); const L = back.length(); if (L > .01) tgt.addScaledVector(back.normalize(), -Math.min(.22, L * .2)); tgt.y = Math.max(tgt.y, this.groundUnder(tgt)) + .17;
      fr.a.copy(fr.p); fr.b.copy(tgt); fr.t = 0; fr.dur = clamp(tau * .62, .13, .34); fr.arc = .13; fr.hover = true; fr.planted = false;
    }
    const prog = fr.hover ? fr.t : 0; const goal = V().copy(sup.p); if (next) { const to = V(next.x, 0, next.z).sub(goal).setY(0); if (to.length() > 1.6) to.setLength(1.6); goal.addScaledVector(to, .10 + .30 * prog); }
    // ease the weight over the planted foot, keeping momentum
    const w = 5.2 / clamp(tau, .24, .8), ax = (goal.x - this.pos.x) * w * w - 2 * w * .82 * this.vel.x, az = (goal.z - this.pos.z) * w * w - 2 * w * .82 * this.vel.z;
    this.vel.x += ax * dt; this.vel.z += az * dt; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.speed += (Math.hypot(this.vel.x, this.vel.z) - this.speed) * Math.min(1, dt * 6);
    if (next) { let dy = next.yaw - this.yaw; this.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * Math.min(1, dt * 5); }
    this.air += (0 - this.air) * Math.min(1, dt * 14);
  }
  updateLeap(dt) {
    const L = this.leap; L.t = Math.min(1, L.t + dt / L.T); const t = L.t, e = t < .12 ? t * t / .12 * .5 : t - .06 + .06 * Math.max(0, (t - .12) / .88);
    this.pos.lerpVectors(L.a, L.b, Math.min(1, e)); this.vel.set(L.b.x - L.a.x, 0, L.b.z - L.a.z).divideScalar(L.T); this.speed = this.vel.length();
    this.air = 4 * t * (1 - t) * (.95 + L.a.distanceTo(L.b) * .12);
    const gy = L.y0 + (L.y1 - L.y0) * t, fwd = V(Math.sin(this.yaw) * -1, 0, -Math.cos(this.yaw)), rt = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    for (const [k, sg] of [['L', -1], ['R', 1]]) { const f = this.foot[k]; const split = Math.sin(Math.PI * t) * .42 * sg; f.hover = false; f.t = 1; f.pending = 0;
      f.p.copy(this.pos).addScaledVector(rt, sg * .19).addScaledVector(fwd, split + (t > .7 ? (t - .7) * .5 : 0)); f.p.y = gy + this.air * (1 - .16 * Math.sin(Math.PI * t)) + Math.sin(Math.PI * t) * .16; }
    if (this.next) { const dy = this.next.yaw - this.yaw; this.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * Math.min(1, dt * 4); }
    if (L.t >= 1) { this.leap = null; this.air = 0; this.last = 'R'; for (const k of ['L', 'R']) { const f = this.foot[k]; f.p.y = this.groundUnder(f.p); f.planted = true; f.a.copy(f.p); f.b.copy(f.p); }
      this.vel.multiplyScalar(.45); this.bob.kick(-3.0); this.squash.kick(-4.2); this.lid.kick(2.8); this.nod.kick(3.5); this.splay.kick(20); if (this.onLand) this.onLand(this.pos.clone().setY(this.groundUnder(this.pos)), 'B', L.strength * 1.6); }
  }
  pose(dt) {
    const P = this.parts, gy = (this.foot[this.last].planted && !this.leap ? this.foot[this.last].p.y : this.leap ? this.leap.y0 + (this.leap.y1 - this.leap.y0) * this.leap.t : this.groundUnder(this.pos));
    this._gy = this._gy === undefined ? gy : this._gy + (gy - this._gy) * Math.min(1, dt * 12);
    const sup = this.foot[this.last]; let hy = HIP - .035 + clamp(this.bob.x * .9, -.22, .10) - Math.min(.10, this.speed * .018);
    if (!this.leap) { const dx = sup.p.x - this.pos.x, dz = sup.p.z - this.pos.z, lim = Math.sqrt(Math.max(.2, (2 * LEGLEN * .995) ** 2 - dx * dx - dz * dz)); hy = Math.min(hy, lim + (sup.p.y - this._gy)); }
    const lean = clamp(this.speed * .050, 0, .24) + (this.leap ? .10 : 0);
    this.pelvisPos.set(this.pos.x, this._gy + this.air + hy, this.pos.z);
    this.body.position.copy(this.pelvisPos); this.body.rotation.set(-lean, this.yaw + this.twist.x, this.roll.x + this.sway.x * .02, 'YXZ'); this.body.updateMatrix();
    const m = this.pelvis.copy(this.body.matrix), fwd = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const has = this.has, F = this.figs, flow = this.ghost;
    // legs
    for (const [k, sg, part] of [['L', -1, 'broom'], ['R', 1, 'oar']]) {
      const A = V(sg * HIPX, 0, 0).applyMatrix4(m), T = this.foot[k].p.clone(), kn = k === 'L' ? this.kneeL : this.kneeR; const pole = fwd.clone().addScaledVector(V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), sg * .22);
      ik2(A, T, LEGLEN, LEGLEN, pole, kn); this.foot[k].shown = T;
      const U = P[part].upper, Lw = P[part].lower;
      if (has[part]) { boneFrame(U.matrix, A, kn, fwd); boneFrame(Lw.matrix, kn, T, fwd); U.matrixWorldNeedsUpdate = Lw.matrixWorldNeedsUpdate = true; }
      U.visible = Lw.visible = has[part] || !!this[part + 'Out'];
      const pr = this.straw[part]; if (pr > 0) { boneFrame(TM, A, kn, fwd, .52); F.setBone(FIG, BONE['thigh' + k], TM, pr, flow); boneFrame(TM, kn, T, fwd, .52); F.setBone(FIG, BONE['shin' + k], TM, pr, flow); boneFrame(TM, T, T.clone().setY(T.y - .1), fwd); F.setBone(FIG, BONE['foot' + k], TM, pr, flow); }
    }
    if (has.broom) P.broom.setSplay(this.splay.x);
    // chest: the bellows breathe with every landing
    const h = clamp(.47 + this.squash.x * .85 + (this.leap ? .10 * Math.sin(Math.PI * this.leap.t) : 0) + this.hold * .05, .30, .72);
    if (has.concertina) { P.concertina.setSqueeze(h); P.concertina.setBend(-this.nod.x * .10 + lean * .35, -this.roll.x * 1.1); }
    const top = has.concertina ? h + .05 : .55 + this.squash.x * .3;
    this.neck.position.set(-this.roll.x * -.10, top + .005, -.02); this.neck.rotation.set(clamp(lean * .8 - this.nod.x * .07, -.4, .4), -this.twist.x * .8, -this.roll.x * .9);
    if (has.concertina && P.concertina.topAnchor) { P.concertina.topAnchor.updateWorldMatrix(true, false); TM.copy(this.body.matrixWorld).invert().multiply(P.concertina.topAnchor.matrixWorld); this.neck.position.setFromMatrixPosition(TM); }
    if (has.kettle) { P.kettle.setLid(Math.min(.09, this.lid.x * .55), this.lidTilt.x * .10); P.kettle.setBail(this.bail.x * .35); }
    // umbrella: carried on the back, thrown up overhead for a leap
    const o = this.umbTilt.x; this.back.position.set(-.14 * (1 - o), .10 + .22 * o, .25 - .08 * o); this.back.rotation.set(.30 * (1 - o) + .05 * o + this.nod.x * .02, 0, -.66 * (1 - o) + this.sway.x * .05);
    if (has.umbrella) P.umbrella.setOpen(clamp(this.umb.x, 0, 1.15));
    for (const k in this.tags) { this.tags[k].rotation.z = this.tagSpring.x * .25; this.tags[k].rotation.x = this.nod.x * .15; }
    // straw that has taken a returned part's place, holding the same movement
    const neckY = .54 + this.squash.x * .25;
    if (this.straw.concertina > 0) { boneFrame(TM, V(0, .06, 0).applyMatrix4(m), V(0, -.14, 0).applyMatrix4(m), fwd, .2); F.setBone(FIG, BONE.hips, TM, this.straw.concertina, flow); boneFrame(TM, V(0, neckY, 0).applyMatrix4(m), V(0, .03, 0).applyMatrix4(m), fwd, .5); F.setBone(FIG, BONE.chest, TM, this.straw.concertina, flow); }
    if (this.straw.kettle > 0) { this.neck.updateMatrix(); TM.copy(m).multiply(this.neck.matrix); F.setBone(FIG, BONE.head, TM, this.straw.kettle, flow); }
    if (this.straw.umbrella > 0) { const shY = has.concertina ? Math.max(.34, h * .82) : neckY - .06; for (const [k, sg] of [['L', -1], ['R', 1]]) {
      const swing = this.foot[k === 'L' ? 'R' : 'L'].p.clone().sub(this.pos).dot(fwd) * .55, sh = V(sg * .20, shY, 0).applyMatrix4(m), hd = V(sg * .30, shY - .50 + Math.abs(swing) * .16 + (this.leap ? .55 : 0), -swing - .06).applyMatrix4(m), pole = V(sg * .4, -.2, 1).transformDirection(m), kn = V();
      ik2(sh, hd, .30, .30, pole, kn); boneFrame(TM, sh, kn, pole, .3); F.setBone(FIG, BONE['arm' + k], TM, this.straw.umbrella, flow); boneFrame(TM, kn, hd, pole, .3); F.setBone(FIG, BONE['fore' + k], TM, this.straw.umbrella, flow); } }
    F.roots[FIG].set(this.pos.x, this._gy, this.pos.z, 0);
    // shadow spheres
    const B = shared.uBody.value, s = (i, v, r) => B[i].set(v.x, v.y, v.z, r);
    s(0, V(0, .28, 0).applyMatrix4(m), .24); s(1, V(0, .74, 0).applyMatrix4(m), .22); s(2, this.kneeL, .085); s(3, this.kneeR, .085); s(4, this.foot.L.p.clone().setY(this.foot.L.p.y + .1), .09); s(5, this.foot.R.p.clone().setY(this.foot.R.p.y + .1), .09);
  }
  boneNames(part) { return REPLACES[part]; }
}
const TM = new THREE.Matrix4();
