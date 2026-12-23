// Small skeleton toolkit: bone frames, two-bone IK, and a rig that poses a straw person.
import * as THREE from '../vendor/three.module.min.js';
import { BONE } from './straw.js';
const V = () => new THREE.Vector3();
const X = V(), Y = V(), Z = V(), T1 = V(), T2 = V(), T3 = V();

// frame at A whose -Y axis runs toward B; pole hints which way its -Z faces. len scales Y so strokes always reach.
export function boneFrame(out, A, B, pole, nominal) {
  Y.subVectors(A, B); const L = Y.length() || 1e-4; Y.divideScalar(L);
  Z.copy(pole).negate(); Z.addScaledVector(Y, -Z.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize();
  X.crossVectors(Y, Z);
  const s = nominal ? L / nominal : 1;
  return out.set(X.x, Y.x * s, Z.x, A.x, X.y, Y.y * s, Z.y, A.y, X.z, Y.z * s, Z.z, A.z, 0, 0, 0, 1);
}
// Knee position for a limb from A to T. If T is out of reach it is pulled in (returned in T).
export function ik2(A, T, l1, l2, pole, mid) {
  T1.subVectors(T, A); let D = T1.length(); const max = (l1 + l2) * 0.999;
  if (D > max) { T1.multiplyScalar(max / D); T.copy(A).add(T1); D = max; }
  D = Math.max(D, Math.abs(l1 - l2) + 1e-3); T1.normalize();
  const c = THREE.MathUtils.clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), s = Math.sqrt(1 - c * c);
  T2.copy(pole).addScaledVector(T1, -pole.dot(T1)); if (T2.lengthSq() < 1e-6) T2.set(0, 0, -1); T2.normalize();
  return mid.copy(A).addScaledVector(T1, c * l1).addScaledVector(T2, s * l1);
}
export class Spring {                                        // damped spring for all the loose, late, rattling things
  constructor(k, c, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.to = x; }
  kick(v) { this.v += v; }
  step(dt) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
// Poses figure f standing at `at`, facing `yaw`. Targets are given in figure space (x right, y up, -z forward).
export class PersonRig {
  constructor(figs, f, skirt = false, hat = false) { this.figs = figs; this.f = f; this.skirt = skirt; this.hat = hat;
    this.root = new THREE.Matrix4(); this.p = {}; this.handR = V(); this.handL = V(); this.headM = new THREE.Matrix4(); this.chestM = new THREE.Matrix4(); }
  pose(at, yaw, { crouch = 0, lean = 0, roll = 0, twist = 0, footL = [-.12, 0, 0], footR = [.12, 0, 0], handL = [-.30, .78, -.05], handR = [.30, .78, -.05], elbow = [0, -.3, 1], headYaw = 0, headPitch = 0, presence = 1, bob = 0 } = {}) {
    const F = this.figs, f = this.f, w = this.root.compose(T3.copy(at), Q.setFromEuler(E.set(0, yaw, 0)), ONE);
    const hipY = 1.0 - crouch + bob;
    const hipC = V().set(0, hipY, 0);
    const up = V().set(Math.sin(roll) * -1, Math.cos(lean), -Math.sin(lean)).normalize();
    const neck = hipC.clone().addScaledVector(up, .52);
    const fwd = V().set(-Math.sin(twist), 0, -Math.cos(twist));
    const put = (name, A, B, pole, nom) => { boneFrame(M, A, B, pole, nom); M.premultiply(w); F.setBone(f, BONE[name], M, presence); return M; };
    put('hips', hipC.clone().addScaledVector(up, .06), hipC.clone().addScaledVector(up, -.14), fwd, .20);
    this.chestM.copy(put('chest', neck, hipC.clone().addScaledVector(up, .02), fwd, .50));
    // head: +Y up, sits on the neck
    M.compose(neck, Q.setFromEuler(E.set(-lean * .5 + headPitch, headYaw, roll * .5, 'YXZ')), ONE).premultiply(w); F.setBone(f, BONE.head, M, presence); this.headM.copy(M);
    if (this.hat) { M.multiply(new THREE.Matrix4().makeTranslation(0, .225, 0)); F.setBone(f, BONE.hat, M, presence); }
    const right = V().crossVectors(fwd, up).normalize(), knee = V().set(0, 0, -1), kn = V();
    for (const s of ['L', 'R']) { const sg = s === 'L' ? -1 : 1, foot = s === 'L' ? footL : footR, A = hipC.clone().addScaledVector(right, sg * .10), T = V().set(foot[0], foot[1] + .05, foot[2]);
      ik2(A, T, .52, .52, knee, kn); if (!this.skirt) put('thigh' + s, A, kn, knee, .52); put('shin' + s, kn, T, knee, .52); T.y -= .04; put('foot' + s, T, T.clone().add(V().set(0, -.1, 0)), knee, 0);
      const Sh = neck.clone().addScaledVector(up, -.06).addScaledVector(right, sg * .19), hd = s === 'L' ? handL : handR, H = V().set(hd[0], hd[1], hd[2]), pole = V().set(elbow[0] + sg * .5, elbow[1], elbow[2]);
      ik2(Sh, H, .30, .30, pole, kn); put('arm' + s, Sh, kn, pole, .30); put('fore' + s, kn, H, pole, .30); (s === 'L' ? this.handL : this.handR).copy(H).applyMatrix4(w); }
    if (this.skirt) put('skirt', hipC.clone().addScaledVector(up, .04), V().set((footL[0] + footR[0]) * .5, .18, (footL[2] + footR[2]) * .5), fwd, .78);
    F.roots[f].set(at.x, at.y, at.z, 0);
  }
}
