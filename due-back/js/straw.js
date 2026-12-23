// Things made of straw: trees, haystacks, reeds, and people. They lie scattered until the front reaches them, then stand up.
import * as THREE from '../vendor/three.module.min.js';
import { GLSL_WORLD, height, pathX, water, REGIONS } from './world.js';
import { shared, GLSL_LIGHT, bladeGeometry } from './field.js';

function rng(seed) { let s = seed * 9301 + 49297 >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const FRAG = `varying vec3 vCol; varying float vE; void main(){ gl_FragColor = vec4(vCol*(1.+.10*vE), 1.); }`;

// ---------------------------------------------------------------- landscape forms
// stroke record: base xyz, local xyz, direction xyz, normal xyz, colour slot + shade, length, width
class StrokeBuilder {
  constructor() { this.a = []; this.b = []; this.c = []; this.d = []; this.n = 0; }
  add(form, base, local, dir, nor, slot, shade, len, wid) {
    this.a.push(base[0], base[1], base[2], form); this.b.push(local[0], local[1], local[2], len);
    this.c.push(dir[0], dir[1], dir[2], wid); this.d.push(nor[0], nor[1], nor[2], slot + Math.min(.99, Math.max(0, shade))); this.n++;
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const FORMS = {
  // flat-topped thorn tree: an umbrella that grew
  thorn(B, id, base, r, R) {
    const H = 3.4 + 1.8 * r(), lean = (r() - .5) * .8;
    for (let i = 0; i < 110; i++) { const t = r(), k = i % 3; const sp = [(k - 1) * 1.25 * t * t * R + lean * t, t * H * .92, Math.sin(k * 2.1) * t * t * R];
      B.add(id, base, sp, norm([(k - 1) * 2.5 * t * R + lean, H * .92, Math.sin(k * 2.1) * 2 * t * R]), norm([r() - .5, .1, r() - .5]), 0, .3 + .5 * r(), .62, .085 * (1.25 - t)); }
    const lay = 2 + (r() * 2 | 0);
    for (let i = 0; i < 300; i++) { const q = i % lay, a = r() * 6.283, rr = Math.sqrt(r()) * R * (1.7 - q * .35), y = H + q * .55 + .32 * (1 - (rr / (R * 1.7)) ** 2) * 1.6 + r() * .18;
      const ox = lean + (q - .5) * .9 * (id % 2 ? 1 : -1); const n = norm([Math.cos(a) * rr * .5, 1, Math.sin(a) * rr * .5]);
      const under = r() < .22; B.add(id, base, [ox + Math.cos(a) * rr, y - (under ? .3 : 0), Math.sin(a) * rr], norm([Math.cos(a) + (r() - .5), .12 + r() * .3, Math.sin(a) + (r() - .5)]), under ? [n[0], -.6, n[2]] : n, under ? 0 : (r() < .3 ? 2 : 1), r(), .62, .13); }
  },
  // clipped tea bush
  bush(B, id, base, r, R) {
    for (let i = 0; i < 120; i++) { const u = r() * 6.283, v = Math.acos(1 - r() * .96), n = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)], q = .92 + r() * .12;
      B.add(id, base, [n[0] * R * 1.02 * q, n[1] * R * .80 * q, n[2] * R * 1.28 * q], norm([n[0] * .8 + (r() - .5) * .5, .9 - n[1] * .5, n[2] * .8 + (r() - .5) * .5]), n, r() < .06 ? 3 : n[1] > .55 && r() < .55 ? 2 : n[1] < .25 ? 0 : 1, .25 + r() * .7, .25, .060); }
  },
  // haystack
  stack(B, id, base, r, R) {
    const H = R * 1.55;
    for (let i = 0; i < 330; i++) { const t = Math.pow(r(), .8), a = r() * 6.283, prof = t < .55 ? 1 + t * .16 : 1.09 * Math.sqrt(Math.max(0, 1 - ((t - .55) / .45) ** 2)), rr = R * prof;
      const n = norm([Math.cos(a), t < .55 ? .1 : (t - .55) * 3, Math.sin(a)]); const tan = [-Math.sin(a), 0, Math.cos(a)];
      B.add(id, base, [Math.cos(a) * rr, t * H, Math.sin(a) * rr], norm([Math.cos(a) * .35 + tan[0] * (r() - .5) * .8, t < .55 ? -.9 : -.5, Math.sin(a) * .35 + tan[2] * (r() - .5) * .8]), n, r() < .30 ? 2 : r() < .15 ? 0 : 1, r() * .8 + .1, .62, .10); }
    for (let i = 0; i < 12; i++) B.add(id, base, [0, H + i * .05, 0], norm([(r() - .5) * .5, 1, (r() - .5) * .5]), [0, 1, 0], 0, .5, .5, .07);
  },
  // reeds standing in water, with heads
  reeds(B, id, base, r, R) {
    for (let i = 0; i < 70; i++) { const a = r() * 6.283, rr = Math.sqrt(r()) * R, h = 1.3 + r() * 1.5, lean = [(r() - .5) * .28 + .1, 1, (r() - .5) * .28], x = Math.cos(a) * rr, z = Math.sin(a) * rr * .6;
      B.add(id, base, [x, 0, z], norm(lean), [0, .6, .8], r() < .35 ? 3 : 1, .15 + r() * .6, h, .045);
      if (i % 4 === 0) B.add(id, base, [x + lean[0] * h * .8, h * .84, z + lean[2] * h * .8], norm(lean), [0, .6, .8], 0, .1, .42, .10); }
  },
  // tall dark poplar
  poplar(B, id, base, r, R) {
    const H = 6.5 + r() * 4;
    for (let i = 0; i < 230; i++) { const t = Math.pow(r(), .75), a = r() * 6.283, rr = R * .62 * Math.sin(Math.PI * Math.pow(t * .93 + .05, .62)) * (.75 + .25 * r()); const n = norm([Math.cos(a), .25, Math.sin(a)]);
      B.add(id, base, [Math.cos(a) * rr, .3 + t * H, Math.sin(a) * rr], norm([Math.cos(a) * .3, 1.2, Math.sin(a) * .3]), n, r() < .22 ? 2 : r() < .4 ? 0 : 1, r() * .7, .95, .15); }
  },
};

const FORM_VERT = /* glsl */`
  attribute vec4 iBase, iLoc, iDir, iNor; uniform sampler2D uGrow; uniform float uTime;
  ${GLSL_WORLD}${GLSL_LIGHT.replace('uniform float uFogD', 'uniform float uFogD')}
  float vnTime(vec2 p){ return vnoise(p); }
  varying vec3 vCol; varying float vE;
  void main(){
    float g = texelFetch(uGrow, ivec2(int(iBase.w+.5),0), 0).r;
    float rnd = h21(iLoc.xz*13.7+iBase.xz), delay = clamp(iLoc.y*.10 + rnd*.10, 0., .62);
    float k = smoothstep(delay, delay+.34, g), ks = k*k*(3.-2.*k);
    vec3 at = iBase.xyz + iLoc.xyz; float sw = vnoise(iBase.xz*.2 + vec2(uTime*.5, uTime*.23)) - .5;
    at.x += sw*iLoc.y*iLoc.y*.018; at.z += sw*iLoc.y*.02;
    float a = rnd*6.283, rr = 1. + 2.2*h11(rnd*7.);                                     // where it lay before it was a tree
    vec3 lie = vec3(iBase.x + cos(a)*rr, 0., iBase.z + sin(a)*rr); lie.y = max(height(lie.xz),-.04) + .06;
    vec3 p0 = mix(lie, at, ks); p0.y += sin(ks*3.14159)*(.6 + 1.2*rnd); 
    float sa = (1.-ks)*(3.+rnd*4.); vec3 dir0 = vec3(cos(a*3.), .08, sin(a*3.));
    vec3 dir = normalize(mix(dir0, iDir.xyz, ks) + vec3(cos(sa*3.), sin(sa*2.), sin(sa*3.))*sin(ks*3.14159)*.7);
    float len = iLoc.w*mix(.55,1.,ks), t = position.y;
    vec3 view = normalize(cameraPosition-p0), sd = normalize(cross(dir,view));
    vec3 wp = p0 + dir*len*(t-.35*ks) + sd*position.x*mix(min(iDir.w,.020), iDir.w, smoothstep(.1,.9,ks));   // lying, it is only straw
    float d = -iBase.z; int slot = int(iNor.w); float sh = fract(iNor.w);
    vec3 c = palMix(d, slot)*(.74+.42*sh); if (slot==1) c = mix(c, palMix(d,2), .20*t);
    vec3 loose = palMix(d,4)*(.75+.25*rnd); c = mix(loose, c, smoothstep(.2,.9,ks));
    vec3 n = normalize(iNor.xyz); float lit = clamp(dot(n,uSun)*.85+.30,0.,1.)*mix(1., smoothstep(.28,.62, vnoise(wp.xz*.028+vec2(uTime*.02,uTime*.012))), .3*(1.-uNight));
    lit = mix(.75, lit, ks);
    c = mix(c*mix(vec3(1.), palMix(d,8)*1.9, .70)*.74, c*(.90+.28*palMix(d,7)), lit);
    c += sin(k*3.14159)*.10*step(.01,k)*step(k,.99); c = lampLit(c, wp, .8);
    vCol = fog(c, wp, cameraPosition); vE = position.x;
    gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
  }`;

export class Forms {
  constructor(quality = 1) {
    this.items = []; this.group = new THREE.Group(); const per = REGIONS.map(() => new StrokeBuilder()); const r = rng(7);
    const place = (kind, d, u, R, sink = 0) => { if (REGIONS.some(q => Math.abs(d - q.end - 1) < 6.5) && Math.abs(u) < 7) u = Math.sign(u) * (7 + r() * 3); const x = pathX(d) + u, z = -d; const id = this.items.length; const reg = Math.max(0, REGIONS.findIndex(q => d <= q.end + 12));
      const y = kind === 'reeds' ? -.1 : Math.max(height(x, z), -.05) - sink; this.items.push({ x, z, d, g: 0, on: false, kind, lead: 13 + r() * 11 }); FORMS[kind](per[reg], id, [x, y, z], r, R); };
    for (let d = 8, i = 0; d < 60; d += 5.2, i++) { place('thorn', d + r() * 3, (i % 2 ? 1 : -1) * (4.2 + r() * 5), 1.2 + r() * .7); if (i % 3 === 0) place('thorn', d, (i % 2 ? -1 : 1) * (18 + r() * 12), 1.7 + r()); }
    for (let d = 73; d < 118; d += 1.55) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { if (r() < .06) continue; place('bush', d + r() * .2, s * (2.75 + k * 2.3), .60 + r() * .10); }
    for (let d = 132, i = 0; d < 186; d += 6.4, i++) { place('stack', d + r() * 2, (i % 2 ? 1 : -1) * (3.4 + r() * 2.6), .95 + r() * .5); if (i % 2) place('stack', d - 2, (i % 4 > 1 ? -1 : 1) * (8 + r() * 9), 1.5 + r() * .9); }
    for (let d = 194; d < 262; d += 3.4) for (const s of [-1, 1]) { if (Math.abs(d - 250) < 4) continue; place('reeds', d + r() * 2, s * (2.9 + r() * 2.6), .7 + r() * .5); if (r() < .45) place('reeds', d, s * (10 + r() * 9), 1.4); }
    for (let d = 270, i = 0; d < 322; d += 4.4, i++) { place('poplar', d + r() * 2, (i % 2 ? 1 : -1) * (4.4 + r() * 3.4), 1 + r() * .35); if (i % 2) place('poplar', d, (i % 4 > 1 ? 1 : -1) * (15 + r() * 10), 1.4); }
    const n = this.items.length; this.grow = new Float32Array(n * 4);
    this.tex = new THREE.DataTexture(this.grow, n, 1, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({ vertexShader: FORM_VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { ...shared, uGrow: { value: this.tex } } });
    this.meshes = per.map((B, i) => { const g = bladeGeometry(1 + (quality > .8 ? 1 : 0)); g.setAttribute('iBase', new THREE.InstancedBufferAttribute(new Float32Array(B.a), 4)); g.setAttribute('iLoc', new THREE.InstancedBufferAttribute(new Float32Array(B.b), 4));
      g.setAttribute('iDir', new THREE.InstancedBufferAttribute(new Float32Array(B.c), 4)); g.setAttribute('iNor', new THREE.InstancedBufferAttribute(new Float32Array(B.d), 4)); g.instanceCount = B.n;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.group.add(m); return m; });
    this.strokes = per.map(B => B.n);
  }
  // reached(x,z) tells whether the front has settled that spot
  update(dt, walkerD, reachedAt, all = false) {
    let ch = false;
    for (let i = 0; i < this.items.length; i++) { const f = this.items[i];
      if (!f.on && (walkerD > f.d - f.lead || reachedAt(f.x, f.z))) f.on = true;           // big things stand up ahead of you
      if (f.on && f.g < 1) { f.g = Math.min(1, f.g + dt * .85); this.grow[i * 4] = f.g; ch = true; } }
    if (ch) this.tex.needsUpdate = true;
    this.meshes.forEach((m, i) => { const a = i ? REGIONS[i - 1].end : 0, b = Math.min(REGIONS[i].end, 330); m.visible = m.geometry.instanceCount > 0 && (all || (walkerD > a - 55 && walkerD < b + 16)); });
  }
}

// ---------------------------------------------------------------- people of straw
// Bones: each has its own frame; strokes are bound to one bone. Frames live in a small float texture.
export const BONE = { hips: 0, chest: 1, head: 2, thighL: 3, shinL: 4, thighR: 5, shinR: 6, armL: 7, foreL: 8, armR: 9, foreR: 10, skirt: 11, hat: 12, footL: 13, footR: 14 };
export const NB = 16, FIGS = 9;
const SHAPE = {                                              // length along -Y, radii at top and bottom, strokes
  hips: [.20, .135, .145, 54], chest: [.50, .175, .13, 170], head: [.25, .085, .095, 120], thighL: [.52, .085, .062, 78], shinL: [.52, .062, .042, 66], thighR: [.52, .085, .062, 78], shinR: [.52, .062, .042, 66],
  armL: [.30, .055, .045, 44], foreL: [.30, .045, .034, 46], armR: [.30, .055, .045, 44], foreR: [.30, .045, .034, 46], skirt: [.78, .15, .34, 210], hat: [.13, .07, .30, 130], footL: [.20, .045, .05, 14], footR: [.20, .045, .05, 14],
};
const FIG_VERT = /* glsl */`
  attribute vec4 iA, iB, iC; uniform sampler2D uBones; uniform float uTime; uniform vec4 uRoot[${FIGS}]; uniform vec4 uFlow;
  ${GLSL_WORLD}${GLSL_LIGHT} varying vec3 vCol; varying float vE;
  void main(){
    int bone = int(iA.w+.5), fig = int(iC.w); float rnd = fract(iC.w)*1.0101;
    vec4 r0 = texelFetch(uBones, ivec2(bone*4,fig),0), r1 = texelFetch(uBones, ivec2(bone*4+1,fig),0), r2 = texelFetch(uBones, ivec2(bone*4+2,fig),0), r3 = texelFetch(uBones, ivec2(bone*4+3,fig),0);
    float pres = r3.x; if (pres < .001) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float k = smoothstep(rnd*.6, rnd*.6+.4, pres);
    vec3 loc = iA.xyz, ld = iB.xyz;
    vec3 at = vec3(dot(r0,vec4(loc,1.)), dot(r1,vec4(loc,1.)), dot(r2,vec4(loc,1.)));
    vec3 dir = vec3(dot(r0.xyz,ld), dot(r1.xyz,ld), dot(r2.xyz,ld));
    vec3 nn = normalize(vec3(loc.x, .15, loc.z)); vec3 n = vec3(dot(r0.xyz,nn), dot(r1.xyz,nn), dot(r2.xyz,nn));
    // the walker keeps no straw for long: each stroke rises out of the field, serves, and falls behind
    float serve = 1.;
    vec3 rt = uRoot[fig].xyz; float a = rnd*6.283;
    if (r3.y > .5) { float ph = fract(uFlow.w*.55 + rnd*7.); float inn = smoothstep(0.,.16,ph), out1 = 1.-smoothstep(.80,1.,ph); serve = min(inn,out1);
      vec3 gnd = ph < .5 ? rt + vec3(cos(a)*.5, 0., sin(a)*.5) + uFlow.xyz*.10 : at - uFlow.xyz*(ph-.80)*1.9 + vec3(cos(a)*.2, 0., sin(a)*.2);
      gnd.y = mix(rt.y, at.y, ph<.5 ? 0. : .25); at = mix(gnd, at, serve); dir = normalize(mix(vec3(cos(a),.1,sin(a)), dir, serve)); }
    vec3 lie = rt + vec3(cos(a)*(0.4+1.3*rnd), .05, sin(a)*(.4+1.3*rnd));
    at = mix(lie, at, k); at.y += sin(k*3.14159)*.5; dir = normalize(mix(vec3(cos(a*5.),.1,sin(a*5.)), dir, k));
    float t = position.y; vec3 view = normalize(cameraPosition-at), sd = normalize(cross(dir,view));
    vec3 wp = at + dir*iB.w*(t-.5) + sd*position.x*(.0155 + .012*rnd)*(1.+.012*distance(cameraPosition,at));
    vec3 c = iC.rgb*(.80+.40*fract(rnd*17.)); c = mix(palMix(-at.z,4), c, smoothstep(.3,1.,k)*mix(.45,1.,serve));
    float lit = clamp(dot(normalize(n),uSun)*.75+.38,0.,1.);
    c = mix(c*mix(vec3(1.),palMix(uFogD,8)*1.8,.55)*.70, c*(.95+.22*palMix(uFogD,7)), lit); c += pow(1.-abs(dot(normalize(n),view)),3.)*.14*palMix(uFogD,6);
    c = lampLit(c, wp, .55);
    vCol = fog(c, wp, cameraPosition); vE = position.x; gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
  }`;

export class Figures {
  // looks[f] = { boneName: '#hex' | ['#hex', '#hex2'] } ; bones not listed are not built
  constructor(looks) {
    this.data = new Float32Array(NB * 4 * FIGS * 4);
    this.tex = new THREE.DataTexture(this.data, NB * 4, FIGS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const A = [], B = [], C = [], r = rng(3), col = new THREE.Color(); let n = 0;
    THREE.ColorManagement.enabled = true;
    looks.forEach((look, f) => { for (const [name, spec] of Object.entries(look)) {
      const [L, r0, r1, cnt] = SHAPE[name], cols = [].concat(spec), bone = BONE[name];
      for (let i = 0; i < cnt; i++) {
        const t = (i + r()) / cnt, a = r() * 6.283, flat = name === 'chest' || name === 'hips' ? .72 : 1; let R = r0 + (r1 - r0) * t, y = -t * L;
        let dir = [Math.cos(a) * .12, -1, Math.sin(a) * .12], len = .17;
        if (name === 'head') { const v = Math.acos(1 - 2 * t); R = .105 * Math.sin(v); y = .125 + .135 * Math.cos(v); dir = [-Math.sin(a), .5, Math.cos(a)]; len = .11; }
        if (name === 'hat') { const cone = i % 5 < 3; R = cone ? .11 + t * .20 : .10; y = cone ? .015 - t * .035 : t * .13; dir = cone ? [Math.cos(a), -.12, Math.sin(a)] : [-Math.sin(a), .25, Math.cos(a)]; len = .16; }
        if (name === 'skirt') { dir = [Math.cos(a) * .3, -1, Math.sin(a) * .3]; len = .24; }
        if (name === 'chest') { dir = [Math.sin(a * 2) * .35, -1, Math.cos(a) * .2]; len = .20; }
        if (name === 'footL' || name === 'footR') { A.push((r() - .5) * .07, .02, -.02 - t * .17, bone); B.push(0, .05, -1, .15); }
        else { A.push(Math.cos(a) * R, y, Math.sin(a) * R * flat, bone); const d = norm(dir); B.push(d[0], d[1], d[2], len); }
        const h = cols[cols.length > 1 && (name === 'skirt' ? (t * 7 | 0) % 2 : r() < .3) ? 1 : 0]; const m = parseInt(h.slice(1), 16);
        C.push((m >> 16 & 255) / 255, (m >> 8 & 255) / 255, (m & 255) / 255, f + r() * .985); n++;
      } } });
    const g = bladeGeometry(1); for (const [k, v] of [['iA', A], ['iB', B], ['iC', C]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); g.instanceCount = n; this.count = n;
    this.roots = Array.from({ length: FIGS }, () => new THREE.Vector4()); this.flow = new THREE.Vector4();
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FIG_VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { ...shared, uBones: { value: this.tex }, uRoot: { value: this.roots }, uFlow: { value: this.flow } } }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  setBone(f, b, m, presence = 1, flowing = 0) {
    const e = m.elements, o = (f * NB * 4 + b * 4) * 4, D = this.data;
    D[o] = e[0]; D[o + 1] = e[4]; D[o + 2] = e[8]; D[o + 3] = e[12]; D[o + 4] = e[1]; D[o + 5] = e[5]; D[o + 6] = e[9]; D[o + 7] = e[13];
    D[o + 8] = e[2]; D[o + 9] = e[6]; D[o + 10] = e[10]; D[o + 11] = e[14]; D[o + 12] = presence; D[o + 13] = flowing;
  }
  hide(f) { for (let b = 0; b < NB; b++) this.data[(f * NB * 4 + b * 4) * 4 + 12] = 0; }
  flush() { this.tex.needsUpdate = true; }
}
