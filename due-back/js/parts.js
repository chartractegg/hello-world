// The five borrowed objects that make up the protagonist, plus the brass bracket that holds them.
// Real scale in metres. Three materials and two 512px canvas textures for the whole set.
import * as THREE from '../vendor/three.module.min.js';

export const LEG = { UPPER: 0.52, LOWER: 0.52 };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// surface = [roughness, metalness, clearcoat]
const ENAMEL = [0.34, 0.0, 1.0], VARNISH = [0.42, 0.0, 0.75], BRASS = [0.27, 0.92, 0.3], PAINT = [0.48, 0.0, 0.45];
const LEATHER = [0.6, 0.0, 0.12], IRON = [0.42, 0.65, 0.1], STRAW = [0.55, 0.0, 0.1], TWINE = [0.8, 0.0, 0.0], BONE = [0.3, 0.0, 0.8];

// ---------------------------------------------------------------- textures
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + (b - a) * rnd();

function canvasTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function ellipse(g, x, y, rx, ry, col, rot = 0) {
  g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill();
}
function blob(g, x, y, rx, ry, col, jag = 0.45) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i <= 13; i++) {
    const a = (i % 13) / 13 * TAU, k = 1 + jag * Math.sin(i % 13 * 2.7 + x) * Math.cos(i % 13 * 1.3 + y);
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
  }
  g.fill();
}

// Kettle skin. Rows 0..415 = body profile (top row = neck), below = swatches.
const SKIN_H = 416, RED = '#c41f14';
function speckle(g, x, y, w, h, n, sx) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < n; i++) {
    const r = rr(0.6, 1.5) * (rnd() < 0.05 ? 1.8 : 1);
    ellipse(g, x + rnd() * w, y + rnd() * h, r * sx, r, rnd() < 0.8 ? 'rgba(250,234,200,.85)' : 'rgba(95,8,10,.6)');
  }
  g.restore();
}
function chip(g, u, row, s) {
  const x = u * 512, rx = s * 0.75, ry = s * 1.4;
  blob(g, x, row, rx * 1.55, ry * 1.45, '#f0e2c6');   // fractured pale ground coat
  blob(g, x, row, rx * 1.2, ry * 1.15, '#3a120e');
  blob(g, x, row + 1, rx * 0.85, ry * 0.8, '#17171c');
  ellipse(g, x - rx * 0.2, row - ry * 0.2, rx * 0.25, ry * 0.18, '#4a4a55');
}
function drawSkin(g, vAt) {
  g.fillStyle = RED; g.fillRect(0, 0, 512, 512);
  // slow tonal mottle, as fired enamel has
  for (let i = 0; i < 90; i++) ellipse(g, rnd() * 512, rnd() * 512, rr(12, 40), rr(20, 70), rnd() < 0.5 ? 'rgba(150,10,8,.07)' : 'rgba(255,90,40,.06)');
  speckle(g, 0, 0, 512, 512, 2300, 0.55);
  const row = (y) => (1 - vAt(y)) * SKIN_H;            // kettle height -> canvas row
  const stripe = (y0, y1, col) => { g.fillStyle = col; g.fillRect(0, row(y1), 512, row(y0) - row(y1)); };
  stripe(0.152, 0.186, '#f2e3c0');
  stripe(0.188, 0.196, '#141a33'); stripe(0.142, 0.150, '#141a33');
  speckle(g, 0, row(0.186), 512, row(0.152) - row(0.186), 70, 0.55);
  stripe(-0.01, 0.022, '#141a33');
  stripe(0.293, 0.4, '#141a33');
  // chips: foot rim, neck rim, and two knocks on the belly (u=0 is the back, toward the camera)
  for (const [u, y, s] of [[0.04, 0.022, 13], [0.085, 0.015, 8], [0.93, 0.02, 7], [0.31, 0.024, 10], [0.66, 0.02, 12],
    [0.13, 0.293, 7], [0.87, 0.295, 9], [0.45, 0.292, 6], [0.905, 0.098, 9], [0.918, 0.112, 4], [0.19, 0.19, 5]]) chip(g, u, row(y), s);
  // swatches: speckled red is left as is at x<320; then dark blue-black, iron, cream
  for (const [x, col] of [[320, '#141a33'], [384, '#1b1a1d'], [448, '#f2e3c0']]) { g.fillStyle = col; g.fillRect(x, SKIN_H, 64, 96); }
}

// Atlas for everything else: named pixel rectangles.
const R = {
  white: [4, 4, 24, 24], wood: [0, 32, 512, 64], leather: [32, 0, 160, 30], blade: [0, 112, 176, 400],
  fret: [256, 96, 256, 256], bellows: [192, 352, 160, 160], weave: [360, 360, 64, 64], patch: [432, 352, 80, 160],
};
function drawAtlas(g) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  const inRect = ([x, y, w, h], f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  inRect(R.wood, (w, h) => {                            // warm grain, tinted by vertex colour
    g.fillStyle = '#e2b47c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      g.strokeStyle = rnd() < 0.75 ? `rgba(80,34,8,${rr(0.1, 0.32)})` : 'rgba(255,230,180,.28)';
      g.lineWidth = rr(0.6, 2); g.beginPath();
      const y = rnd() * h, x = rnd() * w - 150, l = rr(150, 500);
      g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + rr(-4, 4), x + l * 0.6, y + rr(-4, 4), x + l, y + rr(-3, 3)); g.stroke();
    }
    for (let i = 0; i < 5; i++) { const x = rnd() * w, y = rnd() * h; ellipse(g, x, y, 7, 3, 'rgba(70,30,8,.6)'); ellipse(g, x, y, 3, 1.3, '#3c1c08'); }
  });
  inRect(R.leather, (w, h) => {
    g.fillStyle = '#d8d0c8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) ellipse(g, rnd() * w, rnd() * h, rr(0.6, 2), rr(0.6, 1.5), rnd() < 0.6 ? 'rgba(40,20,10,.3)' : 'rgba(255,255,255,.5)');
    g.setLineDash([7, 5]); g.strokeStyle = '#fff6e0'; g.lineWidth = 2;
    for (const y of [5, h - 5]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.setLineDash([]);
  });
  inRect(R.blade, (w, h) => {                           // v=1 (top) is the shaft, bottom is the worn tip
    g.fillStyle = '#f1e4c2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d4f9e'; g.fillRect(0, h * 0.44, w, h * 0.27);
    g.fillStyle = '#162f5c'; g.fillRect(0, h * 0.405, w, h * 0.018); g.fillRect(0, h * 0.728, w, h * 0.018);
    for (let i = 0; i < 160; i++) {                     // scratches, mostly low down
      const y = h * (1 - rnd() ** 2), x = rnd() * w;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(120,80,40,.4)' : 'rgba(255,248,225,.55)'; g.lineWidth = rr(0.5, 1.8);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-9, 9), y + rr(4, 26)); g.stroke();
    }
    for (let i = 0; i < 46; i++) {                      // paint gone at the tip and edges
      const e = rnd() < 0.62, x = e ? rnd() * w : (rnd() < 0.5 ? rr(0, 7) : w - rr(0, 7)), y = e ? h - rnd() ** 2 * 46 : rr(h * 0.3, h);
      blob(g, x, y, rr(3, 12), rr(3, 10), '#a0713f'); blob(g, x, y + 1, rr(1, 6), rr(1, 5), '#6e4a28');
    }
  });
  inRect(R.fret, (w) => {                               // hexagonal end plate: dark varnished wood, pierced
    const c = w / 2;
    g.fillStyle = '#5a2b14'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(20,6,2,${rr(0.2, 0.5)})`; g.lineWidth = rr(1, 3); const y = rnd() * w; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + rr(-8, 8), 170, y + rr(-8, 8), w, y); g.stroke(); }
    const hex = (r, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 6; i++) g[i ? 'lineTo' : 'moveTo'](c + r * Math.cos(i * TAU / 6), c + r * Math.sin(i * TAU / 6)); g.stroke(); };
    hex(c * 0.9, '#f0d08a', 6); hex(c * 0.82, '#f0d08a', 2);
    for (let k = 0; k < 6; k++) {
      g.save(); g.translate(c, c); g.rotate(k * TAU / 6 + TAU / 12);
      // pierced teardrops and scrolls
      for (const [x, y, rx, ry, a] of [[52, 0, 21, 9, 0], [72, -23, 14, 6, 0.9], [72, 23, 14, 6, -0.9], [34, 17, 8, 5, 0.7], [88, 0, 8, 8, 0]]) {
        ellipse(g, x, y + 2, rx + 1.5, ry + 1.5, '#c88c4c', a); ellipse(g, x, y, rx, ry, '#0c0503', a);
      }
      g.restore();
    }
    ellipse(g, c, c, 24, 24, '#f0d08a'); ellipse(g, c, c, 19, 19, '#43200f');
    for (let k = 0; k < 8; k++) ellipse(g, c + 10 * Math.cos(k * TAU / 8), c + 10 * Math.sin(k * TAU / 8), 4, 4, '#f4e7c4');
  });
  inRect(R.bellows, (w, h) => {                         // printed paper with a small repeat, leather edging
    g.fillStyle = '#13606b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = 26 + i * 36, y = h / 2;
      for (let k = 0; k < 6; k++) ellipse(g, x + 8 * Math.cos(k * TAU / 6), y + 19 * Math.sin(k * TAU / 6), 5, 10, i % 2 ? '#f6e7bd' : '#eda529');
      ellipse(g, x, y, 6, 11, '#b8321f'); ellipse(g, x, y, 2.5, 5, '#f6e7bd'); ellipse(g, x + 18, y - 24, 3.5, 8, '#eda529'); ellipse(g, x + 18, y + 24, 3.5, 8, '#eda529');
    }
    g.fillStyle = '#eda529'; g.fillRect(0, 27, w, 5); g.fillRect(0, h - 32, w, 5);
    g.fillStyle = '#150b07';
    g.fillRect(0, 0, w, 27); g.fillRect(0, h - 27, w, 27); g.fillRect(0, 0, 15, h); g.fillRect(w - 15, 0, 15, h);
    g.fillStyle = '#5a2d18'; g.fillRect(0, h - 8, w, 4); g.fillRect(0, 4, w, 4);
  });
  inRect(R.weave, (w, h) => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) { g.fillStyle = 'rgba(0,0,0,.022)'; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
    g.fillStyle = 'rgba(20,15,5,.24)'; g.fillRect(0, 8, w, 1);   // stitched hem
  });
  inRect(R.patch, (w, h) => {                           // one gore was replaced, and patched again
    g.fillStyle = '#dc9c1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) { g.fillStyle = 'rgba(70,30,0,.08)'; g.fillRect(i, 0, 1, h); }
    for (let i = 0; i < h; i += 3) { g.fillStyle = 'rgba(70,30,0,.08)'; g.fillRect(0, i, w, 1); }
    g.fillStyle = '#e9bd55'; g.save(); g.translate(40, 108); g.rotate(-0.12); g.fillRect(-23, -21, 46, 42);
    g.strokeStyle = '#3a1e0c'; g.lineWidth = 2;
    for (let i = -20; i <= 20; i += 10) for (const [a, b, dx, dy] of [[i, -21, 3, 6], [i, 21, 3, 6], [-23, i, 6, 3], [23, i, 6, 3]]) { g.beginPath(); g.moveTo(a - dx, b - dy); g.lineTo(a + dx, b + dy); g.stroke(); }
    g.restore();
  });
}
// (u,v) in 0..1 inside an atlas rectangle
const inA = (r, u, v) => [(r[0] + 1 + u * (r[2] - 2)) / 512, 1 - (r[1] + 1 + (1 - v) * (r[3] - 2)) / 512];
const skinSwatch = (x, u = 0.5, v = 0.5, w = 56) => [(x + 4 + u * w) / 512, 1 - (SKIN_H + 8 + (1 - v) * 80) / 512];

// ---------------------------------------------------------------- materials
function makeMaterial(map, extra = {}, underside = false) {
  const m = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07, ...extra });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 surf;\nvarying vec3 vSurf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = 'varying vec3 vSurf;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>' + (underside ? '\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.42;' : ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vSurf.z;');
  };
  m.customProgramCacheKey = () => 'parts' + underside;
  return m;
}

// ---------------------------------------------------------------- geometry helpers
// Collects pieces that share a material into one BufferGeometry.
class Build {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.s = []; this.i = []; }
  // o: at [x,y,z], rot [x,y,z], scale [x,y,z] | color | surf | uv(u,v,pos,nor) | tint(pos) -> colour
  add(geo, o = {}) {
    const g = geo.clone();
    const m = new THREE.Matrix4().compose(V(...(o.at || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))), V(...(o.scale || [1, 1, 1])));
    g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const base = this.p.length / 3, col = new THREE.Color(o.color ?? 0xffffff), surf = o.surf || VARNISH;
    const pos = V(), nor = V();
    for (let k = 0; k < P.count; k++) {
      pos.fromBufferAttribute(P, k); nor.fromBufferAttribute(N, k);
      this.p.push(pos.x, pos.y, pos.z); this.n.push(nor.x, nor.y, nor.z);
      this.t.push(...(o.uv ? o.uv(U ? U.getX(k) : 0, U ? U.getY(k) : 0, pos, nor) : inA(R.white, 0.5, 0.5)));
      const c = o.tint ? o.tint(pos) : col;
      this.c.push(c.r, c.g, c.b); this.s.push(...(o.surfAt ? o.surfAt(nor) : surf));
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3], ['surf', this.s, 3]])
      g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(this.i);
    return g;
  }
  mesh(mat) { return new THREE.Mesh(this.geometry(), mat); }
}

// Turned (lathed) solid from [r,y] pairs, bottom to top. Sharp corners stay crisp, gentle ones are smooth.
function turned(profile, sides = 20) {
  const n = profile.length - 1, segN = [];
  for (let i = 0; i < n; i++) {
    const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l, l]);
  }
  const soft = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > 0.72;
  const avg = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const total = segN.reduce((s, q) => s + q[2], 0);
  const P = [], N = [], U = [], I = [];
  let len = 0;
  for (let i = 0; i < n; i++) {
    const s = segN[i];
    const ends = [soft(segN[i - 1], s) ? avg(segN[i - 1], s) : s, soft(segN[i + 1], s) ? avg(segN[i + 1], s) : s];
    const base = P.length / 3;
    for (let e = 0; e < 2; e++) {
      const [r, y] = profile[i + e], [nr, ny] = ends[e], v = (len + e * s[2]) / total;
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * TAU, sn = Math.sin(a), cs = Math.cos(a);
        P.push(r * sn, y, r * cs); N.push(nr * sn, ny, nr * cs); U.push(k / sides, v);
      }
    }
    for (let k = 0; k < sides; k++) {
      const a = base + k, b = a + sides + 1;
      I.push(a, a + 1, b, a + 1, b + 1, b);
    }
    len += s[2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

// Tube along points with a radius that may vary; ends are closed. uv.x runs along, uv.y around.
function tube(points, radius, seg = 16, sides = 8) {
  const curve = points.length === 2 ? new THREE.LineCurve3(points[0], points[1]) : new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, seg, 1, sides, false);
  const P = g.attributes.position, c = V(), p = V();
  const r = typeof radius === 'function' ? radius : () => radius;
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    for (let k = 0; k <= sides; k++) {
      const q = i * (sides + 1) + k;
      p.fromBufferAttribute(P, q).sub(c).multiplyScalar(r(i / seg)).add(c);
      P.setXYZ(q, p.x, p.y, p.z);
    }
  }
  // flat end caps
  const pos = Array.from(P.array), nor = Array.from(g.attributes.normal.array), uv = Array.from(g.attributes.uv.array), idx = Array.from(g.index.array);
  for (const end of [0, 1]) {
    const t = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1), base = pos.length / 3, ring = end * seg * (sides + 1);
    curve.getPointAt(end, c);
    pos.push(c.x, c.y, c.z); nor.push(t.x, t.y, t.z); uv.push(end, 0.5);
    for (let k = 0; k <= sides; k++) { p.fromBufferAttribute(P, ring + k); pos.push(p.x, p.y, p.z); nor.push(t.x, t.y, t.z); uv.push(end, k / sides); }
    for (let k = 0; k < sides; k++) end ? idx.push(base, base + 2 + k, base + 1 + k) : idx.push(base, base + 1 + k, base + 2 + k);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  g.dispose();
  return out;
}
const ball = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const dome = (r) => new THREE.SphereGeometry(r, 10, 4, 0, TAU, 0, Math.PI / 2);
const ring = (r, t, seg = 32, sides = 8) => new THREE.TorusGeometry(r, t, Math.min(sides, 6), Math.round(seg * 0.85)).rotateX(Math.PI / 2);
const woodUV = (u0 = 0, du = 1) => (u, v) => inA(R.wood, u0 + v * du, 0.2 + 0.5 * Math.abs(u * 2 - 1));          // turned(): grain along the stick
const woodUVt = (u0 = 0, du = 1) => (u, v) => inA(R.wood, u0 + u * du, v);         // tube(): grain along the path
const grp = (...c) => { const g = new THREE.Group(); if (c.length) g.add(...c); return g; };

// ---------------------------------------------------------------- 1. kettle
function makeKettle(mats) {
  const prof = new THREE.SplineCurve([[0.150, 0.000], [0.168, 0.008], [0.195, 0.040], [0.213, 0.095], [0.212, 0.150], [0.197, 0.200],
    [0.168, 0.245], [0.130, 0.278], [0.103, 0.294], [0.096, 0.305], [0.100, 0.316]].map((p) => new THREE.Vector2(...p)));
  const pts = prof.getSpacedPoints(34);
  const vAt = (y) => {                                   // height -> texture v (arc length)
    if (y <= pts[0].y) return 0;
    for (let i = 1; i < pts.length; i++) if (pts[i].y >= y) return (i - 1 + (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y)) / (pts.length - 1);
    return 1;
  };
  const skin = canvasTexture((g) => drawSkin(g, vAt));
  skin.wrapS = THREE.RepeatWrapping;
  const mat = mats.enamel = makeMaterial(skin, { clearcoatRoughness: 0.04, envMapIntensity: 0.8 });
  const dark = () => skinSwatch(320), iron = () => skinSwatch(384);
  const red = (u, v) => [(6 + u * 300) / 512, 1 - (SKIN_H + 6 + (1 - v) * 84) / 512];

  const body = new Build();
  body.add(turned(pts.map((p) => [p.x, p.y]), 44), { surf: ENAMEL, uv: (u, v) => [u, 1 - (1 - v) * SKIN_H / 512] });
  body.add(turned([[0.001, 0.010], [0.13, 0.006], [0.150, 0.000]], 40), { surf: IRON, uv: iron });
  body.add(ring(0.152, 0.006, 40, 6), { at: [0, 0.004, 0], surf: ENAMEL, uv: dark });
  body.add(ring(0.099, 0.0075, 40, 8), { at: [0, 0.314, 0], surf: ENAMEL, uv: dark });
  body.add(turned([[0.094, 0.312], [0.001, 0.29]], 32), { surf: [0.9, 0, 0], color: 0x555555, uv: iron });
  // spout: the nose, pointing -Z
  const sp = [V(0, 0.085, -0.17), V(0, 0.135, -0.265), V(0, 0.235, -0.305), V(0, 0.315, -0.345), V(0, 0.352, -0.405)];
  const spr = (t) => mix(0.062, 0.027, smooth(0, 0.8, t));
  body.add(tube(sp, spr, 20, 14), { surf: ENAMEL, uv: (u, v) => red(u * 0.9, v) });
  const tipDir = V().subVectors(sp[4], sp[3]).normalize();
  const tq = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), tipDir));
  const rot = [tq.x, tq.y, tq.z];
  body.add(ring(0.028, 0.007, 20, 8), { at: sp[4].toArray(), rot, surf: ENAMEL, uv: dark });
  body.add(new THREE.CircleGeometry(0.023, 16).rotateX(-Math.PI / 2), { at: V().copy(sp[4]).addScaledVector(tipDir, 0.002).toArray(), rot, surf: LEATHER, uv: iron });
  body.add(ball(0.006, 8, 6), { at: [0.022, 0.361, -0.41], surf: IRON, uv: iron });            // a chip on the lip
  body.add(ring(0.061, 0.006, 24, 6), { at: [0, 0.097, -0.195], rot: [-0.9, 0, 0], surf: ENAMEL, uv: dark });
  // ears for the bail, riveted on left and right
  for (const s of [-1, 1]) {
    body.add(tube([V(s * 0.172, 0.215, 0), V(s * 0.19, 0.265, 0)], (t) => mix(0.026, 0.016, t), 3, 10), { surf: ENAMEL, uv: dark });
    body.add(ball(0.017), { at: [s * 0.189, 0.263, 0], scale: [0.8, 1, 1], surf: ENAMEL, uv: dark });
    for (const dz of [-0.019, 0.019]) body.add(ball(0.006, 8, 6), { at: [s * 0.182, 0.225, dz], surf: BRASS, uv: () => skinSwatch(448) });
  }

  const lid = new Build();
  lid.add(turned([[0.098, 0.0], [0.105, 0.008], [0.103, 0.015]], 40), { surf: ENAMEL, uv: dark });
  lid.add(turned([[0.103, 0.015], [0.092, 0.028], [0.070, 0.041], [0.042, 0.050], [0.020, 0.054], [0.001, 0.055]], 40), { surf: ENAMEL, uv: (u, v) => red(u, v * 0.6) });
  lid.add(ring(0.062, 0.0035, 36, 6), { at: [0, 0.045, 0], surf: ENAMEL, uv: () => skinSwatch(448) });
  lid.add(turned([[0.026, 0.053], [0.017, 0.062], [0.015, 0.074], [0.021, 0.081]], 16), { surf: BRASS, uv: () => skinSwatch(448, 0.5, 0.5), color: 0xe0a838 });
  lid.add(turned([[0.018, 0.079], [0.036, 0.090], [0.040, 0.104], [0.032, 0.117], [0.016, 0.125], [0.001, 0.127]], 20), { surf: ENAMEL, uv: dark });

  // bail: dark wire arch from ear to ear with a turned wooden grip
  const bailB = new Build(), arch = [];
  for (let i = 0; i <= 16; i++) {
    const a = i / 16 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    arch.push(V(-Math.sign(c) * Math.abs(c) ** 0.8 * (0.196 + 0.012 * Math.sin(a * 2) ** 2), 0.29 * s ** 0.75, 0));
  }
  bailB.add(tube(arch, 0.0085, 40, 8), { color: 0x23242c, surf: IRON });
  const grip = turned([[0.001, -0.09], [0.020, -0.088], [0.024, -0.078], [0.020, -0.066], [0.027, -0.02], [0.028, 0], [0.027, 0.02], [0.020, 0.066], [0.024, 0.078], [0.020, 0.088], [0.001, 0.09]], 16);
  bailB.add(grip, { at: [0, 0.29, 0], rot: [0, 0, Math.PI / 2], surf: VARNISH, color: 0xd89058, uv: woodUV(0.1, 0.35) });
  for (const x of [-0.075, 0.075]) bailB.add(ring(0.023, 0.004, 16, 6), { at: [x, 0.29, 0], rot: [0, 0, Math.PI / 2], color: 0xe0a838, surf: BRASS });
  const bailGeo = bailB.geometry();
  const bail = new THREE.Mesh(bailGeo, mats.solid);
  bail.position.y = 0.263;

  const lidMesh = lid.mesh(mat);
  const LID_Y = 0.315;
  lidMesh.position.y = LID_Y;
  const group = grp(body.mesh(mat), lidMesh, bail);
  const api = {
    group,
    setLid(lift = 0, tilt = 0) { lidMesh.position.y = LID_Y + lift; lidMesh.rotation.z = tilt; lidMesh.rotation.x = tilt * 0.35; },
    setBail(a = 0) { bail.rotation.x = a; },
  };
  return api;
}

// ---------------------------------------------------------------- 2. umbrella
function makeUmbrella(mats) {
  const APEX = 0.885, L = 0.83, NR = 14, NS = 8, GORES = 8;
  const mat = mats.canopy = makeMaterial(mats.atlas, { side: THREE.DoubleSide, clearcoatRoughness: 0.3 }, true);

  // static: shaft, crook, ferrule
  const b = new Build();
  b.add(turned([[0.013, 0.0], [0.013, APEX + 0.005]], 10), { color: 0xb87840, uv: woodUV(0, 0.9) });
  const crook = [V(0, 0.03, 0), V(0, -0.075, 0), V(0, -0.125, 0.025), V(0, -0.14, 0.07), V(0, -0.115, 0.115), V(0, -0.065, 0.122)];
  b.add(tube(crook, 0.024, 28, 10), { color: 0xc47c42, uv: woodUVt(0.3, 0.5) });
  b.add(ball(0.025), { at: [0, -0.065, 0.122], color: 0xe0a838, surf: BRASS });
  b.add(turned([[0.026, 0.02], [0.028, 0.03], [0.026, 0.065], [0.018, 0.075], [0.014, 0.085]], 16), { color: 0xe0a838, surf: BRASS });
  b.add(turned([[0.026, APEX - 0.012], [0.03, APEX + 0.006], [0.012, APEX + 0.02], [0.009, APEX + 0.05], [0.013, APEX + 0.062], [0.001, APEX + 0.085]], 14), { color: 0xe0a838, surf: BRASS });
  const stick = b.mesh(mats.solid);

  // canopy: 8 gores, own vertices per gore so the rib creases stay sharp
  const green = new THREE.Color(0x0b5c46), cream = new THREE.Color(0xe4d8b8), white = new THREE.Color(0xffffff), navy = new THREE.Color(0x10303a);
  const per = (NR + 1) * (NS + 1), nv = per * GORES;
  const pos = new Float32Array(nv * 3), uv = [], col = [], surf = [], idx = [];
  for (let g = 0; g < GORES; g++) {
    const patch = g === 1;
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NS; j++) {
      const r = i / NR, s = j / NS;
      uv.push(...(patch ? inA(R.patch, s, 1 - r) : inA(R.weave, s, r)));
      let c = patch ? white : (g % 2 ? cream : green);
      if (i === NR || i === 0) c = navy;
      col.push(c.r, c.g, c.b); surf.push(0.7, 0, 0.05);
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NS; j++) {
      const a = g * per + i * (NS + 1) + j, d = a + NS + 1;
      idx.push(a, d, a + 1, a + 1, d, d + 1);
    }
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  cg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  cg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  cg.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 3));
  cg.setIndex(idx);
  cg.boundingSphere = new THREE.Sphere(V(0, 0.5, 0), 1.2);
  const canopy = new THREE.Mesh(cg, mat);

  // ribs, stretchers, rib tips and the tie strap: unit pieces re-posed into one buffer
  const RIBSEG = 10;
  const unit = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2);
  const tipGeo = new THREE.SphereGeometry(1, 6, 4), bandGeo = ring(1, 0.2, 24, 6);
  const rb = new Build();
  const slots = [];
  const slot = (geo, o) => { slots.push({ geo, at: rb.p.length / 3 }); rb.add(geo, o); };
  for (let g = 0; g < GORES; g++) {
    for (let i = 0; i < RIBSEG; i++) slot(unit, { color: 0x3a3c44, surf: IRON });
    slot(unit, { color: 0x3a3c44, surf: IRON });
    slot(tipGeo, { color: 0xe0a838, surf: BRASS });
  }
  slot(unit, { color: 0xe0a838, surf: BRASS });       // runner
  slot(bandGeo, { color: 0x6a3a20, surf: LEATHER });  // tie strap
  const rg = rb.geometry();
  rg.boundingSphere = cg.boundingSphere;
  const frame = new THREE.Mesh(rg, mats.solid);

  const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), q = new THREE.Quaternion(), Z = V(0, 0, 1);
  const a = V(), bb = V(), mid = V(), dir = V(), sc = V(), p = V();
  let slotI = 0;
  function pose(matrix) {
    const s = slots[slotI++], P = s.geo.attributes.position, N = s.geo.attributes.normal;
    const DP = rg.attributes.position, DN = rg.attributes.normal;
    nm.getNormalMatrix(matrix);
    for (let k = 0; k < P.count; k++) {
      p.fromBufferAttribute(P, k).applyMatrix4(matrix); DP.setXYZ(s.at + k, p.x, p.y, p.z);
      p.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); DN.setXYZ(s.at + k, p.x, p.y, p.z);
    }
  }
  function rod(from, to, r) {
    dir.subVectors(to, from);
    const len = dir.length() || 1e-4;
    q.setFromUnitVectors(Z, dir.divideScalar(len));
    mid.addVectors(from, to).multiplyScalar(0.5);
    pose(m.compose(mid, q, sc.set(r, r, len)));
  }

  // rib profile: distance from shaft (rho) and drop below the apex, integrated along the rib
  const rho = new Float32Array(NR + 1), drop = new Float32Array(NR + 1);
  let twist = 0;                                          // furled cloth wraps round the shaft
  function ribAt(r, out, theta, inset) {
    const x = r * NR, i = Math.min(NR - 1, x | 0), f = x - i;
    theta += twist * r * 0.5;
    const rh = Math.max(0.006, mix(rho[i], rho[i + 1], f) - inset);
    return out.set(Math.sin(theta) * rh, APEX - mix(drop[i], drop[i + 1], f) - inset, Math.cos(theta) * rh);
  }

  let last = -1;
  function setOpen(t) {
    t = clamp(t, 0, 1.15);
    if (t === last) return;
    last = t;
    const o = Math.min(t, 1), over = Math.max(0, t - 1);
    const open = smooth(0, 1, o) * 0.5 + o * 0.5;
    const b0 = mix(0.022, 1.56, open) + over * 1.1;       // rib angle from "straight down"
    const bend = 0.92 * open * open + over * 0.15;
    const f = 1 - open;                                    // how folded
    let h = 0, d = 0;
    rho[0] = 0.02; drop[0] = 0;
    for (let i = 1; i <= NR; i++) {
      const beta = b0 - bend * (i - 0.5) / NR;
      h += Math.sin(beta) * L / NR; d += Math.cos(beta) * L / NR;
      rho[i] = 0.02 + h; drop[i] = d;
    }
    const fold = f * f, wrap = smooth(0.55, 1, f);       // the spiral wrap only happens near furled
    for (let g = 0; g < GORES; g++) for (let i = 0; i <= NR; i++) for (let j = 0; j <= NS; j++) {
      const r = i / NR, s = j / NS, arch = Math.sin(Math.PI * s);
      // flat chord between ribs, plus billow; furled cloth flares into pleats and wraps one way
      const chord = Math.cos(TAU / 16) / Math.cos((s - 0.5) * TAU / 8);
      let rh = rho[i] * mix(1, chord, open);
      rh += open * arch * 0.038 * Math.sin(Math.PI * Math.min(1, r * 1.05)) * (1 + over * 2);
      rh *= 1 - open * 0.075 * arch * r ** 5;                  // scalloped hem
      const belly = Math.sin(Math.PI * Math.min(1, 0.05 + r * 0.93)) ** 0.7;
      const flap = mix(arch * 0.7, Math.sin(Math.PI * Math.min(1, s * 1.15)) ** 1.5 * (0.45 + 0.55 * s), wrap);
      rh += fold * belly * (0.012 + 0.046 * flap);
      const th = (g + s) / GORES * TAU + wrap * (s * 0.75 * belly + r * 0.5);
      const y = APEX - drop[i] + open * arch * (0.05 * r ** 6 + 0.012 * r) + 0.012;
      const v = (g * per + i * (NS + 1) + j) * 3;
      pos[v] = Math.sin(th) * rh; pos[v + 1] = y; pos[v + 2] = Math.cos(th) * rh;
    }
    cg.attributes.position.needsUpdate = true;
    cg.computeVertexNormals();

    slotI = 0;
    twist = wrap;
    const runner = APEX - mix(0.60, 0.27, open);
    for (let g = 0; g < GORES; g++) {
      const th = g / GORES * TAU;
      for (let i = 0; i < RIBSEG; i++) rod(ribAt(i / RIBSEG, a, th, 0.008), ribAt((i + 1) / RIBSEG, bb, th, 0.008), 0.0048);
      ribAt(0.56, bb, th, 0.012);
      a.set(Math.sin(th) * 0.02, runner, Math.cos(th) * 0.02);
      rod(a, bb, 0.004);
      ribAt(1, a, g / GORES * TAU, -0.002);
      pose(m.compose(a, q.identity(), sc.setScalar(0.011)));
    }
    rod(a.set(0, runner - 0.025, 0), bb.set(0, runner + 0.025, 0), 0.023);
    const strap = t < 0.08 ? 1 - t / 0.08 : 0;
    pose(m.compose(a.set(0, APEX - 0.47, 0), q.identity(), sc.setScalar(strap * 0.066)));
    rg.attributes.position.needsUpdate = true;
    rg.attributes.normal.needsUpdate = true;
  }
  setOpen(0);
  return { group: grp(stick, canopy, frame), setOpen };
}

// ---------------------------------------------------------------- 3. concertina
function makeConcertina(mats) {
  const AP = 0.2, CR = AP / Math.cos(Math.PI / 6), PLATE = 0.07, FOLDS = 7, N = FOLDS * 2, SLANT = 0.06;
  const hexShape = new THREE.Shape();
  const bev = 0.012;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, r = CR - bev * 1.15;
    hexShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const plateGeo = new THREE.ExtrudeGeometry(hexShape, { depth: PLATE - bev * 2, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 1 });
  plateGeo.rotateX(-Math.PI / 2).translate(0, bev, 0);      // spans y 0..PLATE
  const fretUV = (x, z) => inA(R.fret, 0.5 + x / (CR * 2.04), 0.5 - z / (CR * 2.04));

  function plate(isTop) {
    const b = new Build();
    b.add(plateGeo, {
      surfAt: (n) => Math.abs(n.y) > 0.9 ? [0.85, 0, 0.06] : [0.45, 0, 0.4],   // flat faces matte so the piercings stay black
      uv: (u, v, p, n) => Math.abs(n.y) > 0.9 ? fretUV(p.x, p.z) : inA(R.wood, clamp(0.5 + (p.x * n.z - p.z * n.x) * 2, 0, 1), clamp(p.y / PLATE, 0, 1)),
      tint: (() => { const side = new THREE.Color(0x8a4526), face = new THREE.Color(0xffffff); return (p) => (p.y > PLATE - 0.0005 || p.y < 0.0005) ? face : side; })(),
    });
    const face = isTop ? PLATE : 0;
    // raised brass ring round the rosette
    b.add(ring(0.038, 0.006, 24, 6), { at: [0, face, 0], color: 0xe8b040, surf: BRASS });
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      // corner bolts on the face, brass straps wrapping each corner
      b.add(dome(0.015), { at: [Math.cos(a) * CR * 0.86, face, Math.sin(a) * CR * 0.86], rot: [isTop ? 0 : Math.PI, 0, 0], color: 0xe8b040, surf: BRASS });
      b.add(tube([V(Math.cos(a) * (CR - 0.004), 0.006, Math.sin(a) * (CR - 0.004)), V(Math.cos(a) * (CR - 0.004), PLATE - 0.006, Math.sin(a) * (CR - 0.004))], 0.0105, 2, 8), { color: 0xd89c34, surf: BRASS });
    }
    // brass inlay line round the sides
    for (let i = 0; i < 6; i++) {
      const a0 = i * TAU / 6, a1 = (i + 1) * TAU / 6, r = CR - 0.001;
      for (const y of [0.014, PLATE - 0.014]) b.add(tube([V(Math.cos(a0) * r, y, Math.sin(a0) * r), V(Math.cos(a1) * r, y, Math.sin(a1) * r)], 0.0028, 1, 5), { color: 0xe8b040, surf: BRASS });
    }
    // button rows on the side faces (angle 90deg = back)
    const btn = turned([[0.014, 0], [0.014, 0.006], [0.0095, 0.008], [0.0095, 0.017], [0.008, 0.021], [0.004, 0.0235], [0.001, 0.024]], 8);
    for (const [deg, n] of isTop ? [[90, 4], [30, 3], [150, 3], [270, 2]] : [[90, 4], [30, 3], [150, 3]]) {
      const a = deg * Math.PI / 180, nx = Math.cos(a), nz = Math.sin(a);
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * 0.042, y = PLATE / 2 + (k % 2 ? -0.007 : 0.007);
        const x = nx * AP - nz * o, z = nz * AP + nx * o;
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(nx, 0, nz)));
        b.add(btn, { at: [x, y, z], rot: [e.x, e.y, e.z], color: k === 1 && n > 2 ? 0x8a2018 : 0xf2e8d0, surf: BONE });
      }
    }
    // leather hand straps standing off the two rear side faces of the top plate
    if (isTop) for (const deg of [30, 150]) {
      const a = deg * Math.PI / 180, nx = Math.cos(a), nz = Math.sin(a), path = [];
      for (let k = 0; k <= 8; k++) {
        const u = k / 8, o = (u - 0.5) * 0.19, out = AP + 0.008 + 0.042 * Math.sin(u * Math.PI) ** 0.7;
        path.push(V(nx * out - nz * o, PLATE + 0.012 + 0.004 * Math.sin(u * Math.PI), nz * out + nx * o));
      }
      b.add(tube(path, 0.012, 20, 8), { color: 0x8c4c24, surf: LEATHER, uv: (u, v) => inA(R.leather, u, v) });
      for (const q of [path[0], path[8]]) {
        b.add(tube([V(q.x - nx * 0.02, PLATE - 0.012, q.z - nz * 0.02), q], 0.008, 1, 6), { color: 0xd89c34, surf: BRASS });
        b.add(ball(0.014, 10, 8), { at: q.toArray(), color: 0xe8b040, surf: BRASS });
      }
    }
    return b.mesh(mats.solid);
  }
  const bottom = plate(false);
  const top = grp(plate(true));
  const topAnchor = new THREE.Object3D();
  topAnchor.position.y = PLATE;
  top.add(topAnchor);

  // bellows: 14 half-pleats x 6 faces, flat shaded
  const verts = N * 6 * 4;
  const bg = new THREE.BufferGeometry();
  const pos = new Float32Array(verts * 3), uv = [], col = [], surf = [], idx = [];
  for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) {
    const base = uv.length / 2, v0 = i % 2 ? 1 : 0, v1 = 1 - v0;
    uv.push(...inA(R.bellows, 0, v0), ...inA(R.bellows, 1, v0), ...inA(R.bellows, 0, v1), ...inA(R.bellows, 1, v1));
    const tone = i % 2 ? [1, 1, 1] : [0.45, 0.42, 0.45];   // alternate halves shaded: the folds read from far off
    for (let c = 0; c < 4; c++) { col.push(...tone); surf.push(0.85, 0, 0); }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  bg.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 3));
  bg.setIndex(idx);
  bg.boundingSphere = new THREE.Sphere(V(0, 0.35, 0), 0.6);
  const bellows = new THREE.Mesh(bg, mats.solid);

  let H = 0.5, bx = 0, bz = 0;
  const e = new THREE.Euler(), qr = new THREE.Quaternion(), p = V();
  function ringPoint(i, k, hb, depth, out) {
    const f = i / N, a = k * TAU / 6;
    const r = (i % 2 ? AP - 0.012 : AP - 0.012 - depth) / Math.cos(Math.PI / 6);
    qr.setFromEuler(e.set(bx * f, 0, bz * f));
    out.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(qr);
    out.x -= bz * hb * 0.5 * f * f; out.z += bx * hb * 0.5 * f * f;
    out.y += PLATE + hb * f;
    return out;
  }
  function update() {
    const hb = H - PLATE * 2, step = hb / N;
    const depth = Math.sqrt(Math.max(0.0003, SLANT * SLANT - step * step));
    let v = 0;
    for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) {
      for (let c = 0; c < 4; c++) {
        ringPoint(i + (c >> 1), k + (c & 1), hb, depth, p);
        pos[v++] = p.x; pos[v++] = p.y; pos[v++] = p.z;
      }
    }
    bg.attributes.position.needsUpdate = true;
    bg.computeVertexNormals();
    top.position.set(-bz * hb * 0.5, PLATE + hb, bx * hb * 0.5);
    top.rotation.set(bx, 0, bz);
  }
  update();
  return {
    group: grp(bottom, bellows, top), topAnchor,
    setSqueeze(h) { h = clamp(h, 0.28, 0.75); if (h !== H) { H = h; update(); } },
    setBend(x = 0, z = 0) { if (x !== bx || z !== bz) { bx = x; bz = z; update(); } },
  };
}

// legs are drawn a little stout so they still read on a phone
function fatten(mesh, k = 1.18) { mesh.geometry.scale(k, 1, k); mesh.geometry.normalizeNormals(); return mesh; }

// ---------------------------------------------------------------- 4. broom (left leg)
function makeBroom(mats) {
  const U = LEG.UPPER, Lw = LEG.LOWER, brass = { color: 0xe0a838, surf: BRASS };
  const up = new Build();
  up.add(ball(0.05, 16, 12), brass);
  up.add(turned([[0.036, -U + 0.04], [0.038, -0.36], [0.046, -0.25], [0.047, -0.14], [0.040, -0.085], [0.050, -0.07], [0.050, -0.055], [0.034, -0.035], [0.034, 0]], 16), { color: 0xf0b070, uv: woodUV(0.05, 0.6) });
  // painted stripes
  for (const [y0, y1, c, r] of [[-0.245, -0.165, 0x1d6a4a, 0.0478], [-0.268, -0.253, 0xf2e3c0, 0.0465], [-0.157, -0.142, 0xf2e3c0, 0.048]])
    up.add(turned([[r - 0.003, y0], [r, y0 + 0.003], [r, y1 - 0.003], [r - 0.003, y1]], 20), { color: c, surf: PAINT });
  up.add(turned([[0.040, -U + 0.03], [0.047, -U + 0.035], [0.047, -U + 0.095], [0.040, -U + 0.105]], 18), brass);
  const axle = turned([[0.001, -0.062], [0.014, -0.058], [0.014, -0.05], [0.029, -0.048], [0.029, 0.048], [0.014, 0.05], [0.014, 0.058], [0.001, 0.062]], 14);
  up.add(axle, { at: [0, -U, 0], rot: [0, 0, Math.PI / 2], ...brass });

  const low = new Build();
  low.add(turned([[0.034, -0.27], [0.033, -0.11], [0.036, -0.03], [0.026, 0.0]], 16), { color: 0xf0b070, uv: woodUV(0.4, 0.5) });
  low.add(turned([[0.038, -0.10], [0.043, -0.095], [0.043, -0.045], [0.038, -0.04]], 18), brass);
  low.add(dome(0.008), { at: [0, -0.07, 0.042], rot: [Math.PI / 2, 0, 0], ...brass });
  low.add(turned([[0.001, -0.3], [0.066, -0.295], [0.07, -0.275], [0.038, -0.245], [0.034, -0.23]], 18), { color: 0x8c4c24, surf: LEATHER, uv: (u, v) => inA(R.leather, u, v) });

  // bristles: tapered three-sided straws in an oval fan, over a darker core
  const straw = new Build();
  const TOP = -Lw + 0.245;
  const cols = [0xe6bd5c, 0xf0ce74, 0xd29e42, 0xbd8630, 0xf7dc8e];
  straw.add(turned([[0.001, -Lw + 0.03], [0.085, -Lw + 0.035], [0.062, TOP - 0.08], [0.05, TOP + 0.01]], 16), { scale: [1.25, 1, 0.75], color: 0x8a5e20, surf: STRAW });
  for (let i = 0; i < 220; i++) {
    const a = i * 2.39996, rad = Math.sqrt((i + 0.5) / 220);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const p0 = V(x * 0.056, TOP + rr(-0.01, 0.015), z * 0.042);
    const end = V(x * 0.138 + rr(-0.008, 0.008), -Lw + rnd() * rnd() * 0.035, z * 0.096 + rr(-0.008, 0.008));
    const mid = V().lerpVectors(p0, end, 0.5); mid.x *= 1.1; mid.z *= 1.1;
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, end), 3, 0.0058, 3, false);
    // taper toward the tip
    const P = g.attributes.position, c = V(), q = V();
    for (let s = 2; s <= 3; s++) {
      g.parameters.path.getPointAt(s / 3, c);
      for (let k = 0; k <= 3; k++) { const n = s * 4 + k; q.fromBufferAttribute(P, n).sub(c).multiplyScalar(s === 3 ? 0.45 : 0.8).add(c); P.setXYZ(n, q.x, q.y, q.z); }
    }
    straw.add(g, { color: cols[(rnd() * cols.length) | 0], surf: STRAW });
    g.dispose();
  }
  // twine bindings wrapped round the sheaf
  for (const [d, c, t] of [[0.012, 0xb8261c, 0.0085], [0.03, 0xb8261c, 0.0085], [0.07, 0x1d4890, 0.008], [0.086, 0x1d4890, 0.008]]) {
    const k = d / 0.245, rx = mix(0.064, 0.142, k) + 0.002, rz = mix(0.049, 0.1, k) + 0.002;
    straw.add(ring(1, t / rx, 28, 5), { at: [0, TOP - d, 0], scale: [rx, rx * 0.8, rz], color: c, surf: TWINE });
  }
  const bristles = straw.mesh(mats.solid);
  const P = bristles.geometry.attributes.position, rest = P.array.slice();
  bristles.geometry.boundingSphere = new THREE.Sphere(V(0, -Lw + 0.13, 0), 0.34);
  let last = 0;
  return {
    upper: grp(fatten(up.mesh(mats.solid))),
    lower: grp(fatten(low.mesh(mats.solid)), bristles),
    setSplay(t) {
      t = clamp(t, 0, 1);
      if (t === last) return;
      last = t;
      const a = P.array;
      for (let i = 0; i < a.length; i += 3) {
        const u = clamp((TOP - rest[i + 1]) / 0.245, 0, 1), spread = 1 + t * (0.85 * u * u + 0.12 * Math.sin(u * Math.PI));
        a[i] = rest[i] * spread;
        a[i + 2] = rest[i + 2] * spread * (1 + 0.2 * t * u);
        a[i + 1] = rest[i + 1] + t * 0.025 * Math.sin(u * Math.PI);   // middle buckles, tips stay on the ground
      }
      P.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- 5. oar (right leg)
function makeOar(mats) {
  const U = LEG.UPPER, Lw = LEG.LOWER, brass = { color: 0xe0a838, surf: BRASS }, amber = 0xf7bc78;
  const up = new Build();
  up.add(ball(0.05, 16, 12), brass);
  up.add(turned([[0.034, -U + 0.03], [0.040, -U + 0.1], [0.043, -0.2], [0.038, -0.05], [0.030, -0.02], [0.030, 0]], 18), { color: amber, uv: woodUV(0.2, 0.7) });
  // leather collar, stitched, with its button ring
  up.add(turned([[0.044, -0.37], [0.051, -0.362], [0.051, -0.22], [0.044, -0.212]], 22), { color: 0x6e3318, surf: LEATHER, uv: (u, v) => inA(R.leather, v, u) });
  up.add(ring(0.05, 0.012, 24, 8), { at: [0, -0.215, 0], color: 0x58260f, surf: LEATHER });
  for (let k = 0; k < 9; k++) up.add(ball(0.0055, 6, 4), { at: [0, -0.24 - k * 0.0145, 0.051], color: 0xf2e3c0, surf: TWINE });
  up.add(turned([[0.046, -0.115], [0.046, -0.09]], 20), { color: 0x1d4f9e, surf: PAINT });

  const low = new Build();
  // rowlock: a U of brass cradling the loom, its pin running down into the shaft
  const horns = [];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI + i / 14 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    horns.push(V(c * 0.064, 0.005 + s * 0.064 + (i < 3 || i > 11 ? 0.02 : 0), 0));
  }
  horns.unshift(V(-0.07, 0.065, 0)); horns.push(V(0.07, 0.065, 0));
  low.add(tube(horns, 0.015, 24, 8), brass);
  for (const s of [-1, 1]) low.add(ball(0.02), { at: [s * 0.07, 0.067, 0], ...brass });
  low.add(turned([[0.001, -0.052], [0.015, -0.050], [0.015, 0.05], [0.001, 0.052]], 12), { rot: [0, 0, Math.PI / 2], color: 0x8a6a30, surf: BRASS });
  low.add(turned([[0.020, -0.115], [0.020, -0.058]], 14), brass);
  low.add(turned([[0.036, -0.15], [0.042, -0.14], [0.042, -0.11], [0.022, -0.095]], 18), brass);
  low.add(turned([[0.024, -0.29], [0.030, -0.2], [0.035, -0.14]], 16), { color: amber, uv: woodUV(0.6, 0.35) });

  // blade: lofted rounded section, broad face along Z
  const rows = 18, sides = 20, y0 = -0.19, y1 = -Lw;
  const P = [], N = [], UV = [], I = [];
  for (let i = 0; i <= rows; i++) {
    const f = i / rows, y = mix(y0, y1, f);                 // f: 0 shaft, 1 tip
    let w = mix(0.022, 0.102, smooth(0.0, 0.62, f)), th = mix(0.027, 0.012, smooth(0, 0.6, f));
    if (f > 0.86) { const k = (f - 0.86) / 0.14, c = Math.sqrt(Math.max(0, 1 - k * k)); w *= 0.35 + 0.65 * c; th *= 0.3 + 0.7 * c; }
    if (i === rows) { w *= 0.6; th *= 0.2; }
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, c = Math.cos(a), s = Math.sin(a);
      const spine = 1 + 0.7 * Math.max(0, 1 - Math.abs(c) * 3.5) * (1 - smooth(0.45, 0.9, f));
      P.push(Math.sign(c) * Math.abs(c) ** 0.6 * w, y, Math.sign(s) * Math.abs(s) ** 0.8 * th * spine);
      UV.push(0.5 + Math.sign(c) * Math.abs(c) ** 0.6 * w / 0.21, 1 - f);
      N.push(0, 0, 0);
    }
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) {
    const a = i * (sides + 1) + k, d = a + sides + 1;
    I.push(a, a + 1, d, a + 1, d + 1, d);
  }
  const bl = new THREE.BufferGeometry();
  bl.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  bl.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  bl.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  bl.setIndex(I);
  bl.computeVertexNormals();
  low.add(bl, { surf: PAINT, uv: (u, v) => inA(R.blade, u, v) });
  low.add(new THREE.CircleGeometry(0.02, 12).rotateX(Math.PI / 2), { at: [0, y1, 0], color: 0x8a6038 });
  low.add(turned([[0.031, -0.235], [0.036, -0.228], [0.036, -0.21], [0.031, -0.203]], 16), brass);
  return { upper: grp(fatten(up.mesh(mats.solid))), lower: grp(fatten(low.mesh(mats.solid))) };
}

// ---------------------------------------------------------------- assembly
let shared = null;
function materials() {
  if (!shared) {
    seed = 7;
    const atlas = canvasTexture(drawAtlas);
    shared = { atlas, solid: makeMaterial(atlas) };
  }
  return shared;
}

export function createParts() {
  const mats = materials();
  return {
    kettle: makeKettle(mats),
    umbrella: makeUmbrella(mats),
    concertina: makeConcertina(mats),
    broom: withGroup(makeBroom(mats)),
    oar: withGroup(makeOar(mats)),
  };
}
// legs are two free pieces (upper, lower); .group holds them in a straight standing pose until re-parented
function withGroup(leg) {
  leg.upper.position.y = LEG.UPPER + LEG.LOWER;
  leg.lower.position.y = LEG.LOWER;
  leg.group = grp(leg.upper, leg.lower);
  return leg;
}

// brass pelvis: a yoke with both hip pins and a seat for the concertina (its underside sits at y=+0.05)
export function createHooks() {
  const mats = materials(), b = new Build(), brass = { color: 0xd89c34, surf: BRASS };
  b.add(tube([V(-0.14, 0, 0), V(-0.09, 0.012, 0), V(0, 0.016, 0), V(0.09, 0.012, 0), V(0.14, 0, 0)], 0.022, 20, 10), brass);
  b.add(turned([[0.001, 0.0], [0.04, 0.005], [0.028, 0.02], [0.028, 0.03], [0.11, 0.035], [0.116, 0.042], [0.11, 0.05], [0.001, 0.05]], 24), brass);
  for (const s of [-1, 1]) {
    b.add(turned([[0.001, -0.072], [0.016, -0.068], [0.018, -0.06], [0.018, 0.06], [0.016, 0.068], [0.001, 0.072]], 12), { at: [s * 0.14, 0, 0], rot: [Math.PI / 2, 0, 0], color: 0x8a6a30, surf: BRASS });
    for (const z of [-0.056, 0.056]) {
      b.add(ring(0.024, 0.01, 18, 6), { at: [s * 0.14, 0, z], rot: [Math.PI / 2, 0, 0], ...brass });
      b.add(dome(0.012), { at: [s * 0.14, 0, z * 1.25], rot: [Math.sign(z) * Math.PI / 2, 0, 0], color: 0xf0c060, surf: BRASS });
    }
  }
  return grp(b.mesh(mats.solid));
}

export function disposeParts(root) {
  root.traverse((o) => o.geometry && o.geometry.dispose());
}
