// The straw. Un-walked country is loose and pale; a footfall seeds a front that spreads cell by cell
// (each cell that settles becomes the seed of its neighbours) and combs the straw into order and colour.
import * as THREE from '../vendor/three.module.min.js';
import { GLSL_WORLD, palUniform, pathX, water, heading } from './world.js';
import { SUN } from './env.js';

export const G = 256, CELL = 0.36, WIN = G * CELL;          // front grid: toroidal window that follows the walker

// ---------------------------------------------------------------- the front
export class Front {
  constructor() {
    this.data = new Uint8Array(G * G * 4);                  // R settled, G flash, B pressed flat, A -
    this.energy = new Float32Array(G * G);
    this.tex = new THREE.DataTexture(this.data, G, G, THREE.RGBAFormat);
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.queue = Array.from({ length: 64 }, () => []);      // time wheel of cells about to settle, 1/60 s per slot
    this.slot = 0; this.acc = 0;
    this.live = [];                                         // cells still animating
    this.rowTop = null;
    this.band = new Uint8Array(1024);                       // how far the order reached at each metre of path (for the long view)
    this.bandTex = new THREE.DataTexture(this.band, 1024, 1, THREE.RedFormat);
    this.bandTex.magFilter = this.bandTex.minFilter = THREE.LinearFilter; this.bandTex.needsUpdate = true;
    this.onCell = null; this.count = 0;
  }
  idx(cx, cz) { return ((cz % G + G) % G) * G + ((cx % G + G) % G); }
  // keep the window ahead of the walker; rows that come into view start loose again
  recentre(z) {
    const top = Math.floor((z - WIN * 0.74) / CELL);
    if (this.rowTop === null) { this.rowTop = top; return; }
    while (this.rowTop > top) {
      this.rowTop--;
      const r = ((this.rowTop % G) + G) % G;
      this.data.fill(0, r * G * 4, (r + 1) * G * 4); this.energy.fill(0, r * G, (r + 1) * G);
      this.tex.needsUpdate = true;
    }
  }
  seed(x, z, energy, radius = 0.7) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), n = Math.ceil(radius / CELL);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const r = Math.hypot(i, j) * CELL; if (r > radius) continue;
      this.offer(cx + i, cz + j, energy, 1 + (r * 9 | 0), true);
    }
    const p = this.idx(cx, cz) * 4; this.data[p + 2] = 255; this.tex.needsUpdate = true;
    this.count++;
  }
  offer(cx, cz, e, delay, force) {
    const k = this.idx(cx, cz);
    if (this.energy[k] >= e && !force) return;
    if (this.energy[k] > 0 && this.data[k * 4] > 0) { if (e <= this.energy[k] + 1.2) { if (force) this.flash(k, cx, cz); return; } }
    this.energy[k] = e;
    this.queue[(this.slot + Math.min(62, Math.max(1, delay))) & 63].push(cx, cz, e);
  }
  flash(k, cx, cz) { if (this.data[k * 4 + 1] < 40) this.live.push(k); this.data[k * 4 + 1] = Math.max(this.data[k * 4 + 1], 150); }
  update(dt) {
    this.acc += dt * 60; let guard = 4;
    while (this.acc >= 1 && guard-- > 0) { this.acc -= 1; this.tick(); }
    if (guard <= 0) this.acc = 0;
    const L = this.live, D = this.data; let w = 0;
    if (L.length && dt > 0) {
      const up = Math.max(1, Math.round(dt * 780)), dn = Math.max(1, Math.round(dt * 330));
      for (let i = 0; i < L.length; i++) {
        const p = L[i] * 4; let a = D[p], f = D[p + 1];
        if (a > 0 && a < 255) a = Math.min(255, a + up);
        f = Math.max(0, f - dn); D[p] = a; D[p + 1] = f;
        if (a < 255 || f > 0) L[w++] = L[i];
      }
      L.length = w; this.tex.needsUpdate = true;
    }
  }
  tick() {
    this.slot = (this.slot + 1) & 63;
    const q = this.queue[this.slot]; if (!q.length) return;
    const N = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];
    for (let i = 0; i < q.length; i += 3) {
      const cx = q[i], cz = q[i + 1], e = q[i + 2], k = this.idx(cx, cz), p = k * 4;
      if (this.data[p] === 0) this.data[p] = 1;
      this.data[p + 1] = 255; this.live.push(k);
      const d = -cz * CELL, b = d | 0;
      if (b >= 0 && b < 1024) { const v = Math.min(255, Math.abs(cx * CELL - pathX(d)) * 8); if (v > this.band[b]) { this.band[b] = v; this.bandTex.needsUpdate = true; } }
      if (this.onCell) this.onCell(cx * CELL, cz * CELL);
      for (let n = 0; n < 16; n += 2) {
        const diag = n > 7, h = Math.abs(Math.sin((cx + N[n]) * 12.9898 + (cz + N[n + 1]) * 78.233) * 43758.5453) % 1;
        // uneven cost makes the fingers of a growing crystal instead of a neat circle
        const ne = e - CELL * (diag ? 1.41 : 1) * (0.35 + h * h * h * 5.2);
        if (ne > 0) this.offer(cx + N[n], cz + N[n + 1], ne, (diag ? 2 : 1) + (h * 3 | 0), false);
      }
    }
    q.length = 0;
  }
  // at the end the settling runs back along the whole path, so that everything walked is in view
  settleBack(from, to) { for (let i = Math.max(0, from | 0); i < Math.min(1024, to); i++) if (this.band[i] < 90) { this.band[i] = Math.min(90, this.band[i] + 3); this.bandTex.needsUpdate = true; } }
  // rebuild the long view after resuming a saved walk
  restoreBand(d) {
    for (let i = 0; i < Math.min(1024, d); i++) this.band[i] = 74 + 9 * Math.sin(i * .3) * Math.sin(i * .11); this.bandTex.needsUpdate = true;
    for (let r = 0; r < G; r++) { const cz = this.rowTop + r, dd = -cz * CELL; if (dd > d + 1.5) continue; const c0 = Math.floor(pathX(dd) / CELL), w = Math.round((7.5 + 1.6 * Math.sin(dd * .9) + Math.sin(dd * 2.3)) * Math.min(1, (d + 2 - dd) * .35) / CELL);
      for (let i = -w; i <= w; i++) { const k = this.idx(c0 + i, cz); this.data[k * 4] = 255; this.energy[k] = 4; } }
    this.tex.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- uniforms every world shader shares
export const shared = {
  uPal: { value: palUniform },
  uTime: { value: 0 }, uOrder: { value: null }, uBand: { value: null },
  uCenter: { value: new THREE.Vector2() },                  // walker xz
  uWinZ: { value: new THREE.Vector2(-1e9, 1e9) },           // z range where the front grid is valid
  uBody: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, .2)) },   // shadow spheres, xyz + radius
  uClear: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },     // straw kept short round coming prints
  uSun: { value: SUN }, uFogD: { value: 0 }, uFogDen: { value: 0.0125 },
  uView: { value: new THREE.Vector2(0, -1) },               // camera heading on the ground; rings and ground mesh are laid out ahead of it
  uRing: { value: new THREE.Vector2() },                    // where the dense straw is centred: just ahead of the lens
  uSpread: { value: 1 },                                    // at the end the settled country widens
  uNight: { value: 0 }, uLamps: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uBare: { value: 0 },                                      // 1 = nobody in the straw: it parts round where a body would be
};

export const GLSL_ORDER = /* glsl */`
  uniform sampler2D uOrder, uBand; uniform vec2 uWinZ, uCenter; uniform float uTime, uSpread;
  vec4 orderAt(vec2 p){
    float d = -p.y, side = abs(p.x - pathX(d));
    float b = d < 0. ? .12*exp(d*.15) : texture2D(uBand, vec2((d+.5)/1024., .5)).r;
    float bw = b*32.*uSpread; float far = b > .02 ? 1. - smoothstep(bw*.72, bw*1.02, side + 3.*uSpread*(vnoise(p*.3/uSpread)-.5)) : 0.;
    vec4 o = texture2D(uOrder, p/${WIN.toFixed(4)});
    float inside = step(uWinZ.x, p.y)*step(p.y, uWinZ.y)*step(abs(p.x - uCenter.x), ${(WIN / 2 - 1).toFixed(2)});
    return inside > .5 ? vec4(uSpread > 1.01 ? max(o.r, far) : o.r, o.gba) : vec4(far, 0., 0., 0.);
  }`;
export const GLSL_LIGHT = /* glsl */`
  uniform vec4 uBody[6]; uniform vec3 uSun; uniform float uFogD, uFogDen, uNight; uniform vec4 uLamps[4];
  float bodyShadow(vec3 p){                                  // capsule-style soft shadow from a few spheres
    float s = 1.;
    for (int i=0;i<6;i++){ vec3 v = uBody[i].xyz - p; float t = dot(v,uSun); float r = uBody[i].w;
      float q = length(v - uSun*t); s *= 1. - .62*smoothstep(r*1.55+.10*t, r*.35, q)*step(0.,t)*exp(-t*.22); }
    return s; }
  float cloudShade(vec2 p){ return mix(1., smoothstep(.28,.62, vnoise(p*.028 + vec2(uTime*.02, uTime*.012))), .42*(1.-uNight)); }
  vec3 lamps(vec3 p){ vec3 c = vec3(0.); for(int i=0;i<4;i++){ vec3 v = uLamps[i].xyz - p; c += vec3(1.,.80,.42)*uLamps[i].w/(1.+dot(v,v)*.55); } return c; }
  vec3 lampLit(vec3 c, vec3 p, float k){ vec3 l = lamps(p)*uNight*k; return c*(1.+2.6*l) + .10*l; }
  vec3 fog(vec3 c, vec3 wp, vec3 cam){ float t = distance(wp,cam); float f = 1.-exp(-pow(t*uFogDen,1.6)); return mix(c, palMix(uFogD, 6), f); }
`;
const U = () => ({ ...shared });

// ---------------------------------------------------------------- straw: three rings of instanced strokes
const BLADE_VERT = /* glsl */`
  attribute vec4 aSeed; attribute vec3 aSeed2;
  uniform float uL, uInner, uInOff, uLenK, uWidK, uOff; uniform vec2 uView, uRing;
  ${GLSL_WORLD}${GLSL_ORDER}${GLSL_LIGHT}
  uniform vec4 uClear[8]; uniform float uBare;
  varying vec3 vCol; varying float vEdge;
  void main(){
    vec2 c0 = uRing + uView*uOff;
    vec2 p = aSeed.xy*uL; p += floor((c0 - p)/uL + .5)*uL;
    float dC = length(p-c0)/(uL*.5);
    float vis = 1.-smoothstep(.70,.98,dC);
    if (uInner > 0.) { float di = length(p - uRing - uView*uInOff)/(uInner*.5); vis *= smoothstep(.62,.95,di); }
    float d = -p.y;
    vec4 o = orderAt(p); float ord = o.r, flash = o.g;
    vec2 rm = regionMix(d); float reg = aSeed2.x < rm.y ? min(5., rm.x+1.) : rm.x;   // straw of two countries mixes at a border
    if (reg > 4.5) { float ds = d - 338.; if (ds > 0. && aSeed2.z < .55*smoothstep(0.,40.,ds)) reg = floor(aSeed.w*5.); }   // the open ground keeps every colour
    float wat = waterAt(d), hy = height(p); float y0 = mix(hy, max(hy, -.02), step(.001,wat)); float onW = step(.5,wat)*step(hy,-.02);
    // combed pose
    float fl = flowAt(p) + (aSeed.z-.5)*.55; float el = mix(.95, .10, onW) + (aSeed.w-.5)*.35;
    float gust = vnoise(p*.13 + vec2(uTime*.55, uTime*.2)); el -= (gust-.45)*.75*(1.-onW); fl += (gust-.5)*.35;
    float len = mix(.34,.72,aSeed.w)*uLenK; if (onW > .5) { fl = 1.571 + (aSeed.z-.5)*.5 + (gust-.5)*.5; el = .03; len *= 1.25; }
    // loose pose: any direction, lying about, a few hanging in the air
    float hang = step(.80, aSeed2.y);
    float la = aSeed.z*6.283 + (aSeed2.y-.5)*uTime*mix(.25,1.6,hang), le = (aSeed.w-.35)*mix(.5,2.2,hang)*(1.-onW*.8) ;
    float hov = hang*(aSeed2.z*aSeed2.z*2.1 + .1*sin(uTime*1.3+aSeed.z*40.));
    float k = clamp(ord*1.15 - aSeed2.z*.15, 0., 1.); k = k*k*(3.-2.*k);
    float dA = fl - la; dA = mod(dA + 3.14159, 6.28318) - 3.14159;
    float ang = la + dA*k, elev = mix(le, el, k) + flash*(1.35-el)*.75*(1.-onW);
    float up = mix(hov, .0, k) + flash*.16*(.4+aSeed2.z);
    len *= mix(.62, 1., k)*(1.+flash*.35);
    // feet and coming prints press it down, the body parts it
    float press = max(o.b*.8, 0.);
    for (int i=0;i<8;i++){ float r = distance(p, uClear[i].xy); press = max(press, uClear[i].z*(1.-smoothstep(.24,.52,r))); }
    vec2 bv = p - uBody[0].xz; float br = length(bv);
    float part = (1.-smoothstep(.15,.95,br))*(1.-press); elev -= part*.6; vec2 push = normalize(bv+1e-4)*part*.22;
    len *= 1.-.72*press; elev = mix(elev, .05, press);
    len *= vis;
    float ce = cos(elev), se = sin(elev);
    vec3 dir = vec3(sin(ang)*ce, se, -cos(ang)*ce);
    vec3 wp0 = vec3(p.x+push.x, y0 + up + .01, p.y+push.y);
    vec3 view = normalize(cameraPosition - wp0);
    vec3 sd = normalize(cross(dir, view));
    float t = position.y, wdt = uWidK*mix(.017,.034,aSeed2.y)*mix(.62,1.,k)*(1.+1.5*onW); float shy = smoothstep(1.4,3.6,distance(cameraPosition,wp0)); len *= shy; wdt *= smoothstep(0.,.75,vis*shy);
    float bend = t*t*.22*len*(1.-onW);
    vec3 wp = wp0 + dir*len*t + vec3(sin(ang),-.55,-cos(ang))*bend*k + sd*position.x*wdt*(vis>.01?1.:0.);
    if (onW > .5) wp.y += .05*sin(p.x*.9+uTime*1.3)*sin(p.y*1.4-uTime*1.1) + .03 + .02*aSeed2.y;
    // colour
    vec3 root = pal(reg,0), body = pal(reg,1), tip = pal(reg,2), acc = pal(reg,3), loose = pal(reg,4);
    float v = h21(aSeed.xy*91.7);
    float patchy = vnoise(p*.21+3.); 
    vec3 c = mix(mix(root, body, .35+.65*t), tip, t*t*(.25+.75*v)*(.35+patchy*.9));
    c = mix(c, body*(.78+.44*patchy), .30);
    if (aSeed2.x > .955) c = mix(c, acc, .85*smoothstep(.2,.6,t));
    if (onW > .5) c = mix(mix(root, body, .25+.9*v*patchy), tip, step(.74,v)*(.35+.65*gust)); if (onW > .5 && aSeed2.x > .97) c = acc;
    vec3 lc = mix(loose, mix(loose, body, .16), v)*(.84+.22*t+.14*v);
    c = mix(lc, c, smoothstep(.1,.9,k));
    c += flash*mix(vec3(.30,.30,.22), tip*.45, .5);
    vec3 n = normalize(vec3(height(p-vec2(.4,0.))-height(p+vec2(.4,0.)), .8, height(p-vec2(0.,.4))-height(p+vec2(0.,.4))));
    float sh = bodyShadow(wp), lit = clamp(dot(n,uSun)*1.15+.12,0.,1.)*cloudShade(p)*sh;
    float back = pow(max(0.,dot(-view, uSun)),3.)*t*.5;
    c = mix(c*mix(vec3(1.), pal(reg,8)*1.9, .62*mix(.55,1.,k))*.82, c*(.86+.28*pal(reg,7)), clamp(lit,0.,1.)) + back*tip*lit*.5;
    c *= mix(.72, 1., smoothstep(0.,.55,t + (1.-k)*.5));
    c = lampLit(c, wp, .4+.6*t);
    vCol = fog(c, wp, cameraPosition); vEdge = position.x;
    gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
  }`;
const BLADE_FRAG = `varying vec3 vCol; varying float vEdge; void main(){ gl_FragColor = vec4(vCol*(1.+.10*vEdge), 1.); }`;

function bladeGeometry(segs) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = i === segs ? 0 : Math.sin(Math.PI * (0.22 + t * 0.70)) ;
    if (i === segs) pos.push(0, 1, 0); else pos.push(-w, t, 0, w, t, 0);
  }
  for (let i = 0; i < segs; i++) { const a = i * 2; if (i === segs - 1) idx.push(a, a + 1, a + 2); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
export { bladeGeometry };

function strokeRing(n, L, off, inner, inOff, lenK, widK, segs) {
  const g = bladeGeometry(segs), a = new Float32Array(n * 4), b = new Float32Array(n * 3);
  const m = Math.ceil(Math.sqrt(n));                        // jittered grid: close to blue noise, no clumps
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  for (let q = 0; q < n; q++) {
    const i = order[q];
    a[q * 4] = ((i % m) + Math.random()) / m; a[q * 4 + 1] = ((i / m | 0) + Math.random()) / m;
    a[q * 4 + 2] = Math.random(); a[q * 4 + 3] = Math.random();
    b[q * 3] = Math.random(); b[q * 3 + 1] = Math.random(); b[q * 3 + 2] = Math.random();
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aSeed2', new THREE.InstancedBufferAttribute(b, 3));
  g.instanceCount = n;
  const m1 = new THREE.ShaderMaterial({ vertexShader: BLADE_VERT, fragmentShader: BLADE_FRAG, side: THREE.DoubleSide,
    uniforms: { ...U(), uL: { value: L }, uOff: { value: off }, uInner: { value: inner }, uInOff: { value: inOff }, uLenK: { value: lenK }, uWidK: { value: widK } } });
  const mesh = new THREE.Mesh(g, m1); mesh.frustumCulled = false; mesh.userData.full = n; return mesh;
}

// ---------------------------------------------------------------- ground, painted with the same strokes at a distance
function groundMesh() {
  const nx = 110, nz = 150, pos = new Float32Array((nx + 1) * (nz + 1) * 3), idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx * 2 - 1, v = j / nz, k = (j * (nx + 1) + i) * 3;
    pos[k] = Math.sign(u) * Math.pow(Math.abs(u), 2.1) * 190; pos[k + 2] = 14 - Math.pow(v, 2.3) * 420;
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U(), uSnap: { value: new THREE.Vector2() } },
    vertexShader: `${GLSL_WORLD} uniform vec2 uSnap, uView; varying vec3 vP; varying vec3 vN;
      void main(){ vec3 p = position; p.xz = vec2(-uView.y*p.x - uView.x*p.z, uView.x*p.x - uView.y*p.z) + uSnap; p.y = height(p.xz);
        float e = .35 + .012*length(position.xz); vN = normalize(vec3(height(p.xz-vec2(e,0.))-height(p.xz+vec2(e,0.)), 2.*e, height(p.xz-vec2(0.,e))-height(p.xz+vec2(0.,e))));
        if (waterAt(-p.z) > .001 && p.y < -.04) { p.y = mix(p.y, -.04, smoothstep(0.,.5,waterAt(-p.z))); vN = vec3(0.,1.,0.); }
        vP = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `${GLSL_WORLD}${GLSL_ORDER}${GLSL_LIGHT} varying vec3 vP; varying vec3 vN;
      void main(){
        vec2 p = vP.xz; float d = -p.y, dist = distance(vP, cameraPosition);
        vec4 o = orderAt(p); float ord = o.r;
        vec2 q = vec2(d, p.x - pathX(d)); q.y += 1.1*(vnoise(p*.11)-.5) + .5*(vnoise(p*.35+4.)-.5);   // streaks run along the path
        float st = vnoise(q*vec2(1.3,9.)), st2 = vnoise(q*vec2(.45,2.6)+9.), st3 = vnoise(q*vec2(.16,.9)+31.);
        st = mix(st, vnoise(q*vec2(3.2,30.)+5.), .55*(1.-smoothstep(6.,16.,dist)));
        float lod = smoothstep(16.,60.,dist); float s = mix(st, mix(st2, st3, smoothstep(50.,130.,dist)), lod);
        float w = waterAt(d)*step(vP.y,-.03);
        vec3 root = palMix(d,0), body = palMix(d,1), tip = palMix(d,2), loose = palMix(d,4);
        vec3 c = mix(mix(root, body, .25+.35*lod), body, smoothstep(.2,.6,s)); c = mix(c, tip, smoothstep(.58,.95,s)*(.35+.4*lod));
        c = mix(c, palMix(d,3), step(.925, vnoise(q*vec2(.8,3.)+50.))*.55*lod);
        if (d > 338.) { float ds = smoothstep(338.,390.,d); vec2 qc = q*vec2(.55,2.4); qc.x += h11(floor(qc.y))*7.; float hh = h21(floor(qc)); vec2 qf = abs(fract(qc)-.5); vec3 many = pal(floor(hh*5.),1); c = mix(c, many, ds*step(.60,fract(hh*9.7))*smoothstep(.5,.30,qf.x)*smoothstep(.5,.25,qf.y)*.75); }
        float ln = vnoise(p*7.); vec3 lc = loose*(.80+.20*ln + .12*vnoise(p*1.7));
        c = mix(lc, c, smoothstep(.15,.85,ord));
        c += o.g*tip*.35;
        c *= 1. - .35*o.b;
        float lit = clamp(dot(normalize(vN),uSun)*1.15+.12,0.,1.)*cloudShade(p)*bodyShadow(vP + vec3(0.,.02,0.));
        vec3 sh = palMix(d,8);
        c = mix(c*mix(vec3(1.), sh*1.9, .62)*.78, c*(.86+.28*palMix(d,7)), lit);
        c *= mix(.74, 1., lod);
        if (w > 0.) { float fr = pow(1.-clamp(normalize(cameraPosition-vP).y,0.,1.),2.2); c = mix(c, palMix(d,6), fr*.55*(.5+.5*ord)); }
        c = lampLit(c, vP, .8);
        gl_FragColor = vec4(fog(c, vP, cameraPosition), 1.);
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

// ---------------------------------------------------------------- sky: broad dry brush strokes, moving only when you do
function skyMesh() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U(),
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `${GLSL_WORLD} uniform float uTime, uFogD, uNight; uniform vec3 uSun; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(0.,d.y);
        vec3 top = palMix(uFogD,5), low = palMix(uFogD,6), lit = palMix(uFogD,7);
        vec3 c = mix(low, top, pow(smoothstep(0.,.62,h),.72));
        float az = atan(d.x,-d.z); vec2 q = d.xz/(h*.9+.22)*vec2(.62,.95);                    // clouds lie on a plane overhead, so no seam behind you
        float drift = uTime*.012;
        float warp = vnoise(q*vec2(.9,.8)+drift*2.);
        float br = vnoise(vec2(q.x*1.5+q.y*.5+drift*6.+warp*1.8, q.y*4.2+warp*2.4));
        vec2 qm = mat2(.82,.57,-.57,.82)*q*vec2(.8,1.1) + .9*vec2(warp-.5, br-.5);         // turned and bent, or the noise grid shows as a ruled edge
        float mass = smoothstep(.36,.84, .7*vnoise(qm+vec2(drift*3.,3.)) + .3*vnoise(qm*2.3+7.) + .18*(br-.5));
        vec3 cl = mix(low, lit, .45+.5*br); cl = mix(cl, mix(top,low,.35), smoothstep(.5,.05,br)*.5);
        c = mix(c, cl, mass*.62*smoothstep(.015,.12,h)*(1.-.62*uNight));
        c = mix(c, low, exp(-h*16.)*.8);
        float s = max(0.,dot(d,uSun)); c += lit*(pow(s,18.)*.16 + pow(s,900.)*.6*(1.-uNight));
        if (uNight > .01) { vec3 md = normalize(vec3(-.30,.34,-1.)); float mo = dot(d,md);
          c += uNight*(vec3(1.,.93,.74)*smoothstep(.99872,.99885,mo)*(.88+.12*vnoise(d.xy*70.)) + vec3(.35,.40,.52)*pow(max(0.,mo),60.)*.45);
          vec2 g = floor(vec2(az*70.,d.y*70.)); float st = step(.985,h21(g)); vec2 fr = fract(vec2(az*70.,d.y*70.))-.5;
          c += uNight*st*smoothstep(.20,.0,length(fr))*.75*smoothstep(.05,.25,h); }
        gl_FragColor = vec4(c,1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -10; return mesh;
}

// ---------------------------------------------------------------- rain that hangs when you stop
function rainMesh(n) {
  const g = bladeGeometry(1), a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...U(), uRain: { value: 0 }, uStill: { value: 0 }, uRainC: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime, uRain, uStill; uniform vec3 uRainC; varying float vA; varying float vT; varying float vX;
      void main(){ vec3 L = vec3(15.,9.,17.); vec3 p = aSeed.xyz*L; p.y -= uTime*(8.5+3.*aSeed.w); p.x += uTime*.7;
        p = mod(p - uRainC + L*.5, L) - L*.5 + uRainC + vec3(0.,2.6,-2.5);
        vec3 view = normalize(cameraPosition-p); vec3 dir = normalize(vec3(.07,-1.,0.));
        // moving: a streak. held: the streak gathers into a hanging bead
        float len = mix(.42,.075,uStill), w = mix(.0075,.021,uStill);
        vec3 sd = normalize(cross(dir,view));
        float t = position.y; float bead = sin(3.14159*clamp(t,0.02,.98));
        vec3 wp = p + dir*(t-.5)*len + sd*sign(position.x)*w*mix(1., 1., uStill)*step(.001,abs(position.x));
        vA = step(aSeed.w, uRain)*step(2.3, distance(cameraPosition,p));   // none on the lens
        vT = t; vX = position.x; gl_Position = projectionMatrix*viewMatrix*vec4(wp, 1.); if (vA < .5) gl_Position = vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying float vA; varying float vT; varying float vX; uniform float uStill; void main(){ float a = mix(.34,.85,uStill); gl_FragColor = vec4(vec3(.90,.96,.97), a*(1.-.35*vT)); }` });
  // a triangle is too crude for a bead: use a diamond
  const d = new THREE.InstancedBufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -1, .62, 0, 1, .62, 0, 0, 1, 0], 3)); d.setIndex([0, 2, 1, 1, 2, 3]);
  d.setAttribute('aSeed', g.getAttribute('aSeed')); d.instanceCount = n;
  const mesh = new THREE.Mesh(d, m); mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh;
}

// ---------------------------------------------------------------- footprints
export class Prints {
  constructor(max = 1400) {
    this.max = max; this.n = 0;
    const s = new THREE.Shape();                             // a shoe sole, left foot; mirrored for the right
    s.moveTo(-.010, -.150); s.bezierCurveTo(-.060, -.152, -.066, -.09, -.052, -.045); s.bezierCurveTo(-.046, -.02, -.078, .02, -.074, .075);
    s.bezierCurveTo(-.068, .140, -.020, .158, .012, .150); s.bezierCurveTo(.056, .138, .062, .085, .054, .045); s.bezierCurveTo(.044, .0, .030, -.03, .036, -.075); s.bezierCurveTo(.042, -.13, .022, -.15, -.010, -.150);
    const g0 = new THREE.ShapeGeometry(s, 5), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', g0.getAttribute('position')); g.setIndex(g0.index);
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4);
    this.aA = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage);   // xyz, yaw
    this.bA = new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage);   // side, state, glow, scale
    this.cA = new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage);   // rgb, layer
    g.setAttribute('iA', this.aA); g.setAttribute('iB', this.bA); g.setAttribute('iC', this.cA); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: false, blending: THREE.CustomBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...U(), uFar: { value: 0 } },
      vertexShader: `${GLSL_WORLD} attribute vec4 iA, iB, iC; uniform float uFar; varying vec4 vC; varying vec2 vQ; varying float vState; varying float vGlow;
        void main(){ vec2 q = position.xy; vQ = q; q.x *= -iB.x; if (iB.y > .5) q.y *= 1.45;      // stretched like paint on a road, to read at a low angle
          float c = cos(iA.w), s = sin(iA.w);
          float dist = distance(cameraPosition, iA.xyz); float k = iB.w*(1. + uFar*max(0., dist-14.)*.055);
          vec2 r = vec2(q.x*c - q.y*s, -(q.x*s + q.y*c))*k;
          vec3 wp = vec3(iA.x + r.x, iA.y + .045 + iC.w + uFar*.4, iA.z + r.y);
          vec3 v = normalize(cameraPosition-wp); wp += v*.10;
          vC = vec4(iC.rgb, 1.); vState = iB.y; vGlow = iB.z; gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      fragmentShader: `varying vec4 vC; varying vec2 vQ; varying float vState; varying float vGlow;
        void main(){ float edge = length(vQ/vec2(.075,.155)); vec3 c = vC.rgb; float a = 1.;
          if (vState < .5) { a = .62 + .3*vGlow; c = mix(c, vec3(1.), vGlow*.8); }                                // walked
          else if (vState < 1.5) { a = .97; c = mix(c*(1.+.25*vGlow), vec3(1.,1.,.97), smoothstep(.60,.70,edge)); }            // coming: white rim, owner's colour inside
          else if (vState < 2.5) { a = smoothstep(.50,.72,edge)*.85*vGlow; }                                             // a guess: outline only
          else { a = smoothstep(.62,.72,edge)*vGlow; }
          gl_FragColor = vec4(c,a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;            // after the straw, before anything that stands on it
  }
  set(i, x, y, z, yaw, foot, state, glow, scale, col, lift = 0) {
    this.a.set([x, y, z, yaw], i * 4); this.b.set([foot === 'R' ? -1 : 1, state, glow, scale], i * 4); this.c.set([col.r, col.g, col.b, lift], i * 4);
    this.dirty = true;
  }
  flush(n) { this.mesh.geometry.instanceCount = n; if (this.dirty) { this.aA.needsUpdate = this.bA.needsUpdate = this.cA.needsUpdate = true; this.dirty = false; } }
}

export class Field {
  constructor(quality = 1) {
    this.front = new Front(); shared.uOrder.value = this.front.tex; shared.uBand.value = this.front.bandTex;
    this.group = new THREE.Group();
    this.near = strokeRing(9500 * quality | 0, 17, 5.2, 0, 0, 1.0, 1.0, 3);
    this.mid = strokeRing(10000 * quality | 0, 48, 17, 17, 5.2, 1.55, 1.9, 2);
    this.far = strokeRing(7500 * quality | 0, 136, 50, 48, 17, 3.1, 4.4, 1);
    this.ground = groundMesh(); this.sky = skyMesh(); this.rain = rainMesh(1500 * quality | 0);
    this.group.add(this.sky, this.ground, this.near, this.mid, this.far, this.rain);
  }
  setDetail(k) { for (const m of [this.near, this.mid, this.far]) m.geometry.instanceCount = Math.max(200, m.userData.full * k | 0); }
  update(worldDt, pos, rain, still) {
    this.front.recentre(pos.z); this.front.update(worldDt);
    shared.uCenter.value.set(pos.x, pos.z);
    shared.uWinZ.value.set((this.front.rowTop + 2) * CELL, (this.front.rowTop + G - 2) * CELL);
    this.ground.material.uniforms.uSnap.value.set(pos.x, pos.z);
    const r = this.rain.material.uniforms; r.uRain.value = rain; r.uStill.value = still; r.uRainC.value.copy(pos); this.rain.visible = rain > 0.01;
  }
}
