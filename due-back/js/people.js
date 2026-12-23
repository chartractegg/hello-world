// The five owners, each caught in a gesture whose tool is missing, and the places where they live.
import * as THREE from '../vendor/three.module.min.js';
import { PersonRig, boneFrame } from './pose.js';
import { umbrellaPlace, teaPlace, sweeperPlace, ferryPlace, dancePlace, steppingStone } from './props.js';
import { REGIONS, pathX, heading, height, footY } from './world.js';

// Colours carry provenance: an owner's colour marks their prints, the limb you learned from them, and the arcs at the end.
export const OWNERS = [
  { part: 'umbrella', who: 'the umbrella mender', color: '#e3aa1c' },
  { part: 'kettle', who: 'the tea seller', color: '#1f9d63' },
  { part: 'broom', who: 'the sweeper', color: '#f0682f' },
  { part: 'oar', who: 'the ferryman', color: '#2a6fd6' },
  { part: 'concertina', who: 'the concertina player', color: '#b3204f' },
];
export const YOU = '#17262e';
export const LOOKS = [
  { chest: ['#b3204f', '#d8587f'], hips: ['#7d1637', '#b3204f'], head: ['#1f9d63', '#7fd1a2'], thighL: ['#f0682f', '#ffb07a'], shinL: ['#f0682f', '#c94a18'], footL: '#a83a10', thighR: ['#2a6fd6', '#8fb8f2'], shinR: ['#2a6fd6', '#1a4a9c'], footR: '#143a80', armL: ['#e3aa1c', '#f6d673'], foreL: ['#e3aa1c', '#b98510'], armR: ['#e3aa1c', '#f6d673'], foreR: ['#e3aa1c', '#b98510'] },
  { chest: ['#f0c12c', '#d99f12'], hips: '#d99f12', skirt: ['#f0c12c', '#e0ab1a'], head: '#5a3420', hat: ['#f5cf4a', '#c98f0e'], shinL: '#24323c', shinR: '#24323c', footL: '#151d23', footR: '#151d23', armL: '#f0c12c', foreL: ['#e0ab1a', '#5a3420'], armR: '#f0c12c', foreR: ['#e0ab1a', '#5a3420'] },
  { chest: ['#f7f4e8', '#e4e0cf'], hips: '#1d6b48', skirt: ['#1d6b48', '#f7f4e8'], head: ['#7a4a2c', '#8c5632'], shinL: '#7a4a2c', shinR: '#7a4a2c', footL: '#3a2416', footR: '#3a2416', armL: '#f7f4e8', foreL: '#7a4a2c', armR: '#f7f4e8', foreR: '#7a4a2c', hat: null },
  { chest: ['#e2573f', '#f08a6c'], hips: '#2c49a8', skirt: ['#2c49a8', '#3f63cc'], head: ['#3f2616', '#2a180d'], shinL: '#3f2616', shinR: '#3f2616', footL: '#1c100a', footR: '#1c100a', armL: '#e2573f', foreL: '#3f2616', armR: '#e2573f', foreR: '#3f2616' },
  { chest: ['#f2f5f2', '#2a4f8f'], hips: '#31465e', thighL: '#31465e', thighR: '#31465e', head: '#8c5a38', hat: ['#f2dc94', '#cfa94e'], shinL: '#8c5a38', shinR: '#8c5a38', footL: '#6b4226', footR: '#6b4226', armL: ['#f2f5f2', '#2a4f8f'], foreL: '#8c5a38', armR: ['#f2f5f2', '#2a4f8f'], foreR: '#8c5a38' },
  { chest: ['#c22350', '#8f1539'], hips: '#8f1539', thighL: '#2b2440', thighR: '#2b2440', head: '#4a2c1c', hat: ['#1c1a2b', '#3a3558'], shinL: '#2b2440', shinR: '#2b2440', footL: '#f0e6d0', footR: '#f0e6d0', armL: '#c22350', foreL: '#c22350', armR: '#c22350', foreR: '#c22350' },
  { chest: '#f4d35e', hips: '#ee964b', skirt: ['#ee964b', '#f4d35e'], head: '#5a3420', shinL: '#5a3420', shinR: '#5a3420', footL: '#5a3420', footR: '#5a3420', armL: '#5a3420', foreL: '#5a3420', armR: '#5a3420', foreR: '#5a3420' },
  { chest: ['#f7f4e8', '#9fd8cf'], hips: '#2f7f8c', thighL: '#2f7f8c', thighR: '#2f7f8c', head: '#7a4a2c', shinL: '#2f7f8c', shinR: '#2f7f8c', footL: '#f7f4e8', footR: '#f7f4e8', armL: '#f7f4e8', foreL: '#7a4a2c', armR: '#f7f4e8', foreR: '#7a4a2c' },
].map(l => Object.fromEntries(Object.entries(l).filter(([, v]) => v)));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = Math.sin, C = Math.cos, mix = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t);
const STAND = [[-1.12, .15, 2.55], [-1.05, .1, 2.6], [-1.35, .1, 2.6], [0, 0, 0], [-1.25, -.5, 2.5]];   // x, z, facing; relative to the place
const MAKE = [umbrellaPlace, teaPlace, sweeperPlace, ferryPlace, dancePlace];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = V(1, 1, 1);

export class People {
  constructor(scene, figs, walker) {
    this.figs = figs; this.walker = walker; this.done = [0, 0, 0, 0, 0]; this.t = [0, 0, 0, 0, 0]; this.presence = [0, 0, 0, 0, 0]; this.tool = [null, null, null, null, null];
    this.stream = this.makeStream(); scene.add(this.stream);
    this.places = MAKE.map((mk, i) => { const p = mk(), d = REGIONS[i].end, yaw = heading(d); const off = i === 2 ? .2 : i === 3 ? -1.7 : 0;
      p.group.position.set(pathX(d) + off * C(yaw), i === 3 ? 0 : height(pathX(d), -d), -d - off * S(yaw)); p.group.rotation.y = yaw; p.group.updateMatrixWorld(true); p.group.visible = false; p.group.traverse(o => { o.renderOrder = Math.max(2, o.renderOrder); }); scene.add(p.group); return p; });
    this.rigs = [0, 1, 2, 3, 4].map(i => new PersonRig(figs, i + 1, !!LOOKS[i + 1].skirt, !!LOOKS[i + 1].hat));
    this.dancers = [6, 7].map(f => new PersonRig(figs, f, !!LOOKS[f].skirt, false));
    this.stand = STAND.map(([x, z, yaw], i) => { const g = this.places[i].group, p = V(x, 0, z).applyMatrix4(g.matrixWorld); p.y = i === 4 ? g.position.y + .12 : i === 3 ? 0 : height(p.x, p.z); return { p, yaw: g.rotation.y + yaw }; });
    this.stones = new THREE.Group(); scene.add(this.stones); this.hold = new THREE.Group(); scene.add(this.hold); this.stream.renderOrder = 2;
    this.along = [0, 0, 0, 0, 0]; this.want = V();
  }
  addStones(trail) { let n = 0; for (const p of trail) if (p.region === 3 && p.d > 197 && p.d < REGIONS[3].end + 1 || p.region === 4 && p.d < 262) { const feet = p.foot === 'B' ? [-1, 1] : [0];
    for (const f of feet) { const s = steppingStone(n++); const k = p.foot === 'B' ? 1.0 : 1; s.position.set(p.x + f * .24 * C(p.yaw), -.02, p.z - f * .24 * S(p.yaw)); s.scale.setScalar(.92 * k); s.rotation.y = n * 1.7; s.renderOrder = 0; this.stones.add(s); } } }
  makeStream() { const g = new THREE.CylinderGeometry(.008, .011, 1, 6); g.translate(0, -.5, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xb8621a })); m.visible = false; return m; }
  handPoint(i) { return this.want; }

  // dts[i]: seconds this owner lives through this frame (during a hand-over only the owner moves)
  update(dts, d, camD) {
    for (let i = 0; i < 5; i++) { const near = Math.abs(REGIONS[i].end - camD) < (i === 4 ? 75 : 62) || this.along[i] > 0; const pl = this.places[i]; pl.group.visible = Math.abs(REGIONS[i].end - camD) < 105 && this.showPlaces !== false || this.showAll;
      this.t[i] += dts[i]; if (!near) { this.figs.hide(i + 1); continue; }
      if (REGIONS[i].end - d < 34 && this.presence[i] < 1) this.presence[i] = Math.min(1, this.presence[i] + dts[i] * .8);
      if (this.along[i] <= 0) { pl.update(dts[i], this.t[i]); pl.setDone(sm(this.done[i])); this['own' + i](this.t[i], this.done[i], this.presence[i]); }
    }
    this.stones.visible = d > 150 && d < 290;
    if (!(Math.abs(REGIONS[1].end - camD) < 62)) this.stream.visible = false;
  }
  worldOf(rig, x, y, z, out = V()) { return out.set(x, y, z).applyMatrix4(rig.root); }

  own0(t, k, pr) { // arm straight up, holding nothing, in the rain
    const r = this.rigs[0], s = this.stand[0], sway = S(t * 1.6);
    r.pose(s.p, s.yaw, { presence: pr, handR: [.20 + sway * .015, 2.02 + S(t * 3.2) * .01, -.10], handL: [-.27, 1.02, -.02 - .03 * sway], elbow: [0, -.2, .9], lean: .03, roll: sway * .025, headPitch: mix(.32, .05, k), headYaw: sway * .12, crouch: .02 + .015 * S(t * 3.2) });
    this.want.copy(r.handR); this.anchor = { p: r.handR.clone(), i: 0 };
    if (this.tool[0]) { const u = this.tool[0]; u.group.position.copy(r.handR).y -= .06; u.group.rotation.set(-.10, s.yaw, sway * .07 + .05); u.setOpen(Math.min(1.06, k * 1.3)); }
  }
  own1(t, k, pr) { // pours from high overhead into a cup, over and over
    const r = this.rigs[1], s = this.stand[1], c = t * .9 % 1, up = c < .5 ? sm(c * 2) : 1 - sm(c * 2 - 1), pour = c > .10 && c < .62;
    r.pose(s.p, s.yaw, { presence: pr, handR: [.30, mix(1.30, 2.02, up), -.36], handL: [-.02, mix(1.0, .84, up), -.42], elbow: [0, -.1, .8], lean: .06 + up * .04, headPitch: mix(-.25, .15, up), headYaw: -.1, twist: .08 * up });
    this.want.copy(r.handR);
    if (this.tool[1]) { const g = this.tool[1]; const tilt = pour ? .85 : .25; this.tilt = mix(this.tilt || .25, tilt, .15); g.group.rotation.set(-this.tilt, s.yaw + .45, 0, 'YXZ'); g.group.position.copy(r.handR); g.group.position.add(V(0, -.50, 0).applyEuler(g.group.rotation)); g.setBail(0); g.setLid(0, 0);
      const spout = V(0, .33, -.40).applyEuler(g.group.rotation).add(g.group.position); this.stream.visible = pour && k > .5; if (this.stream.visible) { const h = Math.max(.05, spout.y - r.handL.y); this.stream.position.copy(spout); const aim = r.handL.clone().sub(spout); this.stream.quaternion.setFromUnitVectors(V(0, -1, 0), aim.normalize()); this.stream.scale.set(1, h * 1.04, 1); } }
  }
  own2(t, k, pr) { // sweeps
    const r = this.rigs[2], s = this.stand[2], w = S(t * 3.0), e = w * .24;
    r.pose(s.p, s.yaw, { presence: pr, handR: [.16 + e, .80 + .04 * C(t * 3), -.42], handL: [-.10 + e * .45, 1.22, -.30], elbow: [0, -.2, .9], lean: .20, twist: -w * .28, headPitch: -.30, headYaw: w * .15, footL: [-.17, 0, .10], footR: [.15, 0, -.12], crouch: .05 });
    this.want.copy(r.handR).lerp(r.handL, .5);
    if (this.tool[2]) this.placeStick(this.tool[2], r.handL, r.handR, .20);
  }
  placeStick(tool, top, low, over) { const dir = low.clone().sub(top).normalize(), a = top.clone().addScaledVector(dir, -over), mid = a.clone().addScaledVector(dir, .52), end = a.clone().addScaledVector(dir, 1.04), pole = V(0, 0, 1);
    boneFrame(tool.upper.matrix, a, mid, pole); boneFrame(tool.lower.matrix, mid, end, pole); tool.upper.visible = tool.lower.visible = true; tool.upper.matrixWorldNeedsUpdate = tool.lower.matrixWorldNeedsUpdate = true; if (tool.setSplay) tool.setSplay(.35 + .3 * Math.abs(dir.x)); }
  own3(t, k, pr) { // rows with one oar, so the boat goes in circles
    const r = this.rigs[3], pl = this.places[3], st = pl.seat; st.updateWorldMatrix(true, false); const p = V().setFromMatrixPosition(st.matrixWorld); const yaw = new THREE.Euler().setFromRotationMatrix(M.extractRotation(st.matrixWorld), 'YXZ').y + Math.PI;
    const c = t * 1.9, pull = S(c), lift = C(c); p.y -= .86;
    const hr = [.24, 1.18 + lift * .05, -.46 + pull * .17], hl = [-.24, 1.18 + lift * .05 * k, -.46 + pull * .17];      // both hands row; one of them has nothing in it
    r.pose(p, yaw, { presence: pr, crouch: .06, lean: -.10 - pull * .20, handR: hr, handL: hl, elbow: [0, -.4, .8], footL: [-.15, .62, -.62], footR: [.15, .62, -.62], headYaw: S(t * .7) * .3 });
    const local = V(0, 0, 0); pl.oarPivotR.updateWorldMatrix(true, false); this.want.setFromMatrixPosition(pl.oarPivotR.matrixWorld);
    if (this.tool[3]) { const rot = pl.oarPivotL.rotation; const out = V(1, -.42 + lift * .16, pull * .42 * -1).normalize(), o = this.want.clone(), q = new THREE.Matrix4().extractRotation(pl.boat.matrixWorld); out.applyMatrix4(q); this.placeStick(this.tool[3], o.clone().addScaledVector(out, -.30), o, 0.0); }
  }
  own4(t, k, pr) { // squeezes the air; two dancers wait for something to dance to
    const r = this.rigs[4], s = this.stand[4], c = t * 2.6, sq = S(c), y = 1.16 + .03 * S(c * 2);
    const w = .20 + .10 * sq; r.pose(s.p, s.yaw, { presence: pr, handR: [w, y, -.40], handL: [-w, y, -.40], elbow: [0, -.5, .5], headYaw: S(c * .5) * .2, headPitch: -.1, roll: k * S(c * .5) * .07, bob: k * Math.abs(S(c)) * .03 - .02, crouch: .02, footR: [.14, k * Math.max(0, S(c)) * .05, -.10] });
    this.want.copy(r.handR).lerp(r.handL, .5);
    if (this.tool[4]) { const g = this.tool[4], h = THREE.MathUtils.clamp(r.handR.distanceTo(r.handL), .30, .66); g.setSqueeze(h); g.setBend(0, 0); const ax = r.handR.clone().sub(r.handL).normalize(); g.group.quaternion.setFromUnitVectors(V(0, 1, 0), ax); g.group.position.copy(r.handL); }
    const base = this.places[4].group; [[1.35, -1.3, -2.2], [1.15, -2.7, .7]].forEach(([x, z, yw], j) => { const p = V(x, .12, z).applyMatrix4(base.matrixWorld), b = c * .5 + j * Math.PI, st = S(b), live = k;
      this.dancers[j].pose(p, base.rotation.y + yw + live * S(b * .5) * .5, { presence: pr, handR: [.30 + .1 * live, mix(.78, 1.35 + .25 * st, live), -.10 - .1 * live], handL: [-.30 - .1 * live, mix(.78, 1.35 - .25 * st, live), -.10 - .1 * live], footL: [-.13, live * Math.max(0, st) * .16, 0], footR: [.13, live * Math.max(0, -st) * .16, 0], roll: live * st * .12, twist: live * st * .25, crouch: live * .05, headYaw: j ? -.3 : .3, headPitch: mix(-.12, .1, live) }); });
  }

  // ---- the end: they walk too, in step, each with their own tool back
  walkAlong(i, k, walker, side, back, dt) {
    const r = this.rigs[i], w = walker, yaw = w.yaw, c = C(yaw), s = S(yaw); this.along[i] = k;
    const p = V(w.pos.x + side * c + back * s, 0, w.pos.z - side * s + back * c); p.y = footY(p.x, p.z);
    const loc = f => { const x = f.p.x - w.pos.x, z = f.p.z - w.pos.z, gy = w._gy; return [x * c - z * s, Math.max(0, f.p.y - gy), x * s + z * c]; };
    const L = loc(w.foot.L), R = loc(w.foot.R), sw = (R[2] - L[2]) * .35, pr = Math.min(1, k); this.presence[i] = pr;
    const base = { presence: pr, footL: L, footR: R, lean: .07, crouch: .03 - w.bob.x * .5, roll: w.roll.x, twist: w.twist.x };
    if (i === 0) { r.pose(p, yaw, { ...base, handR: [.18, 1.62, -.22], handL: [-.30, .82, -sw] }); const u = this.tool[0]; if (u) { u.group.position.copy(r.handR).y -= .06; u.group.rotation.set(-.08, yaw, w.sway.x * .08); u.setOpen(1); u.group.visible = pr > .6; } }
    if (i === 1) { r.pose(p, yaw, { ...base, handR: [.34, .84, -.12 + sw * .5], handL: [-.30, .82, -sw] }); const g = this.tool[1]; if (g) { g.group.position.copy(r.handR); g.group.position.y -= .50; g.group.rotation.set(w.nod.x * .1, yaw, w.sway.x * .1); g.setLid(w.lid.x * .5, 0); g.setBail(0); g.group.visible = pr > .6; } }
    if (i === 2) { r.pose(p, yaw, { ...base, handR: [.20, 1.18, -.26], handL: [-.30, .82, -sw] }); if (this.tool[2]) { this.placeStick(this.tool[2], r.handR.clone().add(V(.06 * c, .34, 0)), r.handR, .30); this.tool[2].upper.visible = this.tool[2].lower.visible = pr > .6; } }
    if (i === 3) { r.pose(p, yaw, { ...base, handR: [.20, 1.18, -.26], handL: [-.30, .82, -sw] }); if (this.tool[3]) { this.placeStick(this.tool[3], r.handR.clone().add(V(-.10 * c, -.30, .1)), r.handR.clone().add(V(0, .4, 0)), -.1); this.tool[3].upper.visible = this.tool[3].lower.visible = pr > .6; } }
    if (i === 4) { const q = .20 + .10 * S(w.squash.x * 9 + performance.now() * .004); r.pose(p, yaw, { ...base, handR: [q, 1.14, -.40], handL: [-q, 1.14, -.40], elbow: [0, -.5, .5] }); const g = this.tool[4]; if (g) { const h = THREE.MathUtils.clamp(r.handR.distanceTo(r.handL), .30, .66); g.setSqueeze(h); g.group.quaternion.setFromUnitVectors(V(0, 1, 0), r.handR.clone().sub(r.handL).normalize()); g.group.position.copy(r.handL); g.group.visible = pr > .6; } }
  }
}
