// Solid, made-and-used things for the five places where the owners live.
// Each factory returns { group, update(dt, t), setDone(k) }. Origin = where the owner stands.
// Everything is generated here: merged vertex-coloured geometry plus two 512 canvas textures.
import * as THREE from '../vendor/three.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const backOut = (x) => { x = clamp01(x) - 1; return 1 + x * x * (2.9 * x + 1.9); };

function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- textures and materials

let cache = null;
function canvasTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Near-white wood grain: it multiplies the vertex colour, so it works for bare and painted wood.
function woodTexture() {
  const t = canvasTex((g) => {
    const r = rng(11);
    g.fillStyle = '#f1ede6'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 230; i++) {
      const y = r() * 512, a = 1 + r() * 7, f = 1 + Math.floor(r() * 3), p = r() * TAU;
      g.strokeStyle = r() < 0.72 ? `rgba(105,78,52,${0.08 + r() * 0.24})` : `rgba(255,255,255,${0.2 + r() * 0.3})`;
      g.lineWidth = 0.6 + r() * r() * 4;
      for (const off of [-512, 0, 512]) {
        g.beginPath();
        for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + off + Math.sin((x / 512) * TAU * f + p) * a);
        g.stroke();
      }
    }
    for (let i = 0; i < 9; i++) {                       // knots
      const x = r() * 512, y = r() * 512;
      for (let k = 5; k > 0; k--) {
        g.strokeStyle = 'rgba(90,62,40,0.22)'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(x, y, k * 5, k * 2, 0, 0, TAU); g.stroke();
      }
    }
    for (let i = 0; i < 1400; i++) {                    // scratches and pores
      g.fillStyle = `rgba(70,55,40,${r() * 0.2})`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 7, 1);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Atlas: left half = hire tag print, top right = soft round glow, rest = plain white.
function atlasTexture() {
  return canvasTex((g) => {
    const r = rng(5);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#e4cd97'; g.fillRect(0, 0, 256, 512);      // manila
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(120,90,40,${r() * 0.14})`; g.fillRect(r() * 256, r() * 512, 2, 2); }
    g.strokeStyle = '#5a4630'; g.lineWidth = 5; g.strokeRect(20, 130, 216, 362);
    g.fillStyle = '#4a3a28'; g.fillRect(36, 148, 184, 22);
    for (let y = 200; y < 372; y += 34) {
      g.fillRect(36, y + 12, 184, 3);
      for (let x = 40; x < 90 + r() * 100; x += 17) g.fillRect(x, y - 2 - r() * 4, 9 + r() * 6, 6); // scrawl, not words
    }
    g.save(); g.translate(150, 430); g.rotate(-0.28);
    g.strokeStyle = 'rgba(178,42,30,0.85)'; g.lineWidth = 8;
    g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.stroke(); g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(178,42,30,0.85)'; g.fillRect(-62, -9, 124, 18); g.restore();
    g.clearRect(256, 0, 256, 256);
    const gr = g.createRadialGradient(384, 128, 0, 384, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(256, 0, 256, 256);
  });
}
const GLOW_UV = [0.52, 0.52, 0.98, 0.98];  // inset so mipmaps do not pick up the white around it      // u0 v0 u1 v1
const WHITE_UV = [0.75, 0.2];

function lib() {
  if (cache) return cache;
  const wood = woodTexture(), atlas = atlasTexture();
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  cache = {
    atlas,
    mat: {
      wood: std({ map: wood, roughness: 0.46 }),
      gloss: std({ roughness: 0.16 }),                 // enamel, glaze
      metal: std({ metalness: 0.85, roughness: 0.3 }),
      cloth: std({ roughness: 0.62, side: THREE.DoubleSide }),
      stone: std({ roughness: 0.55 }),
      tag: std({ map: atlas, roughness: 0.6 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      shade: new THREE.MeshBasicMaterial({ map: atlas, color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
      glass: new THREE.MeshStandardMaterial({ color: 0x8fd0cc, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false }),
    },
  };
  return cache;
}

// ---------------------------------------------------------------- geometry collection

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _nm = new THREE.Matrix3();
const _p = V(), _n = V(), _s = V(1, 1, 1), _c = new THREE.Color(), _c2 = new THREE.Color();

function trs(p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  return new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
}

// Collects coloured geometry per material, then emits one mesh per material.
class Bag {
  constructor(seed = 1) { this.parts = {}; this.r = rng(seed); this.base = null; }
  // geo may carry its own colour attribute; otherwise `color` is used with a little variation.
  add(key, geo, matrix, color = 0xffffff, jitter = 0.05) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    const out = this.parts[key] || (this.parts[key] = { p: [], n: [], u: [], c: [] });
    const m = this.base ? _m.multiplyMatrices(this.base, matrix || new THREE.Matrix4()) : (matrix || _m.identity());
    _nm.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    _c.set(color);
    const shade = 1 + (this.r() - 0.5) * jitter * 2;
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      _p.fromBufferAttribute(P, j).applyMatrix4(m);
      _n.fromBufferAttribute(N, j).applyMatrix3(_nm).normalize();
      out.p.push(_p.x, _p.y, _p.z); out.n.push(_n.x, _n.y, _n.z);
      if (U) out.u.push(U.getX(j), U.getY(j)); else out.u.push(...WHITE_UV);
      if (C) _c2.setRGB(C.getX(j), C.getY(j), C.getZ(j)); else _c2.copy(_c);
      // Mottle painted surfaces and darken a little toward the ground.
      const mottle = shade * (1 + Math.sin(_p.x * 17 + _p.y * 11) * Math.sin(_p.z * 13 - _p.y * 7) * jitter);
      const ao = key === 'glow' ? 1 : 0.76 + 0.24 * clamp01(_p.y / 0.45);
      out.c.push(_c2.r * mottle * ao, _c2.g * mottle * ao, _c2.b * mottle * ao);
    }
  }
  geometry(key) {
    const d = this.parts[key], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  build(into = new THREE.Group()) {
    for (const key in this.parts) {
      const mesh = new THREE.Mesh(this.geometry(key), lib().mat[key]);
      mesh.name = key; into.add(mesh);
    }
    return into;
  }
  // Everything collected under one material, as a single mesh (for moving parts).
  mesh(key, material = key) {
    const all = { p: [], n: [], u: [], c: [] };
    for (const k in this.parts) for (const a in all) for (const v of this.parts[k][a]) all[a].push(v);
    this.parts = { [key]: all };
    return new THREE.Mesh(this.geometry(key), lib().mat[material]);
  }

  // Box with a chamfer on every edge. Chamfers can take a second colour: paint worn to the wood.
  box(key, w, h, d, p, r, color, { bevel = 0.015, edge = null, jitter = 0.07 } = {}) {
    this.add(key, chamferBox(w, h, d, Math.min(bevel, w * 0.45, h * 0.45, d * 0.45), color, edge, this.r), trs(p, r), color, jitter);
  }
  rod(key, a, b, r1, r2, color, sides = 7) {
    const dir = V(...b).sub(V(...a)), len = dir.length();
    const g = new THREE.CylinderGeometry(r2, r1, len, sides, 1);
    _q.setFromUnitVectors(V(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(V(...a).lerp(V(...b), 0.5), _q.clone(), V(1, 1, 1));
    this.add(key, g, m, color);
  }
  ball(key, p, radius, color, s = [1, 1, 1], detail = 8) {
    this.add(key, new THREE.SphereGeometry(radius, detail, Math.max(3, detail - 2)), trs(p, [0, 0, 0], s), color);
  }
  torus(key, p, r, radius, tube, color, sides = 6, seg = 24, arc = TAU) {
    this.add(key, new THREE.TorusGeometry(radius, tube, sides, seg, arc), trs(p, r), color);
  }
  tube(key, pts, radius, color, seg = 16, sides = 5, closed = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => V(...q)), closed);
    this.add(key, new THREE.TubeGeometry(curve, seg, radius, sides, closed), null, color);
  }
  lathe(key, profile, seg, p, color, opts = {}, r = [0, 0, 0], s = [1, 1, 1]) {
    this.add(key, lathe(profile, seg, color, opts), trs(p, r, s), color);
  }
  // Flat soft contact shadow.
  shadow(x, z, w, d = w, y = 0.014) {
    const g = new THREE.PlaneGeometry(w, d); setUV(g, GLOW_UV); g.rotateX(-Math.PI / 2);
    this.add('shade', g, trs([x, y, z]), 0xffffff, 0);
  }
}

function setUV(g, [u0, v0, u1, v1]) {
  const u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, u0 + u.getX(i) * (u1 - u0), v0 + u.getY(i) * (v1 - v0));
  return g;
}

function chamferBox(w, h, d, b, color, edge, r) {
  const half = [w / 2, h / 2, d / 2];
  const long = half.indexOf(Math.max(...half));          // grain runs along the longest side
  const pos = [], nor = [], uv = [], col = [];
  const base = new THREE.Color(color), worn = edge === null ? base : new THREE.Color(edge);
  const u0 = r(), v0 = r();
  // A corner vertex pushed out on axis `ax` (the other two axes pulled in by the bevel).
  const vert = (sg, ax) => {
    const p = [0, 1, 2].map((i) => sg[i] * (half[i] - (i === ax ? 0 : b)));
    const n = [0, 1, 2].map((i) => (i === ax ? sg[i] : 0));
    return { p, n };
  };
  const tri = (a, bb, c, isEdge) => {
    const A = V(...a.p), e1 = V(...bb.p).sub(A), e2 = V(...c.p).sub(A), face = e1.cross(e2);
    const out = V(a.n[0] + bb.n[0] + c.n[0], a.n[1] + bb.n[1] + c.n[1], a.n[2] + bb.n[2] + c.n[2]);
    if (face.dot(out) < 0) { const t = bb; bb = c; c = t; }
    const ax = [Math.abs(out.x), Math.abs(out.y), Math.abs(out.z)];
    const main = ax.indexOf(Math.max(...ax));
    let ua = long === main ? (main + 1) % 3 : long;
    let va = 3 - ua - main;
    for (const q of [a, bb, c]) {
      pos.push(...q.p); nor.push(...q.n);
      uv.push(q.p[ua] * 0.55 + u0, q.p[va] * 1.5 + v0);
      const k = isEdge ? worn : base;
      col.push(k.r, k.g, k.b);
    }
  };
  const quad = (a, bb, c, dd, isEdge) => { tri(a, bb, c, isEdge); tri(a, c, dd, isEdge); };
  for (let ax = 0; ax < 3; ax++) {                       // faces
    const i = (ax + 1) % 3, j = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const c = (si, sj) => { const g = [0, 0, 0]; g[ax] = s; g[i] = si; g[j] = sj; return vert(g, ax); };
      quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), false);
    }
  }
  for (let ax = 0; ax < 3; ax++) {                       // edges running along `ax`
    const i = (ax + 1) % 3, j = (ax + 2) % 3;
    for (const si of [-1, 1]) for (const sj of [-1, 1]) {
      const g = (s) => { const q = [0, 0, 0]; q[ax] = s; q[i] = si; q[j] = sj; return q; };
      quad(vert(g(-1), i), vert(g(1), i), vert(g(1), j), vert(g(-1), j), true);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const s = [x, y, z]; tri(vert(s, 0), vert(s, 1), vert(s, 2), true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// Surface of revolution with real creases. profile = [[radius, y], ...] bottom to top (outer side faces out).
// opts.wave(angle) scales the radius (folds); opts.colors(segmentIndex, angle) returns a hex per band.
function lathe(profile, seg, color, { wave = null, colors = null } = {}) {
  const pos = [], nor = [], uv = [], col = [];
  const sn = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1;
    sn.push([dy / l, -dr / l]);
  }
  const blend = (i, o) => {
    const a = sn[i], b = sn[o];
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a;   // crease
    const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y);
    return [x / l, y / l];
  };
  const k = new THREE.Color();
  for (let i = 0; i < sn.length; i++) {
    const n0 = blend(i, i - 1), n1 = blend(i, i + 1);
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * TAU, a1 = ((s + 1) / seg) * TAU;
      const v = (end, a, sa) => {
        const [rad, y] = profile[i + end], n = end ? n1 : n0, w = wave ? wave(a) : 1;
        pos.push(Math.sin(a) * rad * w, y, Math.cos(a) * rad * w);
        nor.push(Math.sin(a) * n[0], n[1], Math.cos(a) * n[0]);
        uv.push((s + sa) / seg * 2, y * 1.5);
        k.set(colors ? colors(i, a0) : color);
        col.push(k.r, k.g, k.b);
      };
      v(0, a0, 0); v(0, a1, 1); v(1, a1, 1);
      v(0, a0, 0); v(1, a1, 1); v(1, a0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// Little chips of dark iron where enamel has been knocked off.
function chips(bag, cx, cy, cz, radius, y0, y1, n, size = 0.016) {
  for (let i = 0; i < n; i++) {
    const a = bag.r() * TAU, y = y0 + (y1 - y0) * bag.r(), s = size * (0.5 + bag.r());
    bag.add('metal', new THREE.CircleGeometry(s, 5), trs([cx + Math.sin(a) * (radius + 0.003), cy + y, cz + Math.cos(a) * (radius + 0.003)], [0, a, bag.r() * 3]), 0x241c18);
  }
}

// ---------------------------------------------------------------- umbrellas

// Open canopy, shaft and handle as geometry in a bag. Origin = the crown of the canopy's shaft (top).
function canopyGeometry(R, H, colA, colB, trim) {
  const ribs = 8, sub = 4, rings = 5;
  const pos = [], uv = [], col = [];
  const a = new THREE.Color(colA), b = new THREE.Color(colB), t = new THREE.Color(trim);
  const at = (i, j) => {
    const ang = (i / (ribs * sub)) * TAU, s = j / rings, sc = Math.sin(((i % sub) / sub) * Math.PI);
    const rr = R * Math.sin(s * 1.42) / Math.sin(1.42) * (1 - 0.07 * sc * s);
    const y = -H * (1 - Math.cos(s * 1.42)) / (1 - Math.cos(1.42)) + 0.09 * sc * s * s * s * R - 0.03 * sc * R * Math.sin(s * Math.PI);
    return [Math.sin(ang) * rr, y, Math.cos(ang) * rr];
  };
  for (let i = 0; i < ribs * sub; i++) for (let j = 0; j < rings; j++) {
    const c = j === rings - 1 ? t : (Math.floor(i / sub) % 2 ? b : a);
    for (const [ii, jj] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) {
      pos.push(...at(ii, jj)); uv.push(...WHITE_UV); col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // drop the degenerate apex triangles' zero normals
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) if (!n.getX(i) && !n.getY(i) && !n.getZ(i)) n.setY(i, 1);
  return { geo: g, at, ribs, sub, rings };
}

// shaft = 0 leaves out the stick and handle (the canopy alone).
function openUmbrella(bag, R, H, colA, colB, trim, shaft = 0.7) {
  const c = canopyGeometry(R, H, colA, colB, trim);
  bag.add('cloth', c.geo, null, 0xffffff, 0.02);
  for (let k = 0; k < c.ribs; k++) {
    const pts = [];
    for (let j = 0; j <= c.rings; j++) { const q = c.at(k * c.sub, j); pts.push([q[0] * 1.012, q[1] + 0.008, q[2] * 1.012]); }
    bag.tube('cloth', pts, 0.008, 0x2a2420, 5, 3);
    const e = pts[c.rings];
    bag.ball('metal', e, 0.018, 0xd9a748, [1, 1, 1], 4);
    bag.rod('metal', [0, -H * 0.95, 0], [e[0] * 0.55, e[1] * 0.55 - 0.015, e[2] * 0.55], 0.005, 0.005, 0x8a8a86, 3);
  }
  if (shaft) bag.rod('wood', [0, -shaft, 0], [0, 0.03, 0], 0.017, 0.014, 0x9a6b3c, 6);
  bag.rod('metal', [0, 0, 0], [0, 0.11, 0], 0.022, 0.004, 0xd9a748, 6);
  bag.lathe('metal', [[0, -0.02], [0.05, -0.012], [0.036, 0.022], [0, 0.03]], 10, [0, 0, 0], 0xd9a748);
  // crook handle
  if (shaft) bag.tube('gloss', [[0, -shaft + 0.02, 0], [0, -shaft - 0.08, 0], [0.04, -shaft - 0.125, 0], [0.095, -shaft - 0.1, 0], [0.1, -shaft - 0.04, 0]], 0.026, 0x5a2c16, 9, 5);
}

// Furled umbrella standing on its handle-up end. Base at y = 0, handle on top.
function furled(bag, p, rot, col, len = 1.0) {
  bag.base = trs(p, rot);
  const fold = (a) => 1 + 0.2 * Math.cos(a * 6);
  bag.lathe('cloth', [[0.012, 0.09], [0.05, 0.19], [0.085, len * 0.48], [0.1, len * 0.66], [0.07, len * 0.73], [0.02, len * 0.76]], 24, [0, 0, 0], col, { wave: fold });
  bag.torus('metal', [0, len * 0.46, 0], [Math.PI / 2, 0, 0], 0.092, 0.011, 0xd9a748, 3, 12);
  bag.rod('metal', [0, 0, 0], [0, 0.11, 0], 0.008, 0.017, 0xb9b4a8, 6);
  bag.rod('wood', [0, len * 0.73, 0], [0, len * 0.93, 0], 0.018, 0.018, 0x9a6b3c, 6);
  bag.tube('gloss', [[0, len * 0.92, 0], [0, len * 1.0, 0], [0.05, len * 1.05, 0], [0.11, len * 1.01, 0], [0.11, len * 0.95, 0]], 0.028, 0x6a3418, 9, 5);
  bag.base = null;
}

// ---------------------------------------------------------------- shared bits of furniture

function crate(bag, p, ry, w = 0.62, h = 0.4, d = 0.46, color = 0xb98a50) {
  bag.base = trs(p, [0, ry, 0]);
  const o = { edge: 0xe2c08c, bevel: 0.012 };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bag.box('wood', 0.06, h, 0.06, [sx * (w / 2 - 0.035), h / 2, sz * (d / 2 - 0.035)], [0, 0, 0], 0x7a5630, o);
  for (let i = 0; i < 3; i++) {
    const y = h * (0.17 + i * 0.33);
    for (const s of [-1, 1]) {
      bag.box('wood', w, h * 0.26, 0.026, [0, y, s * d / 2], [0, 0, 0], color, o);
      bag.box('wood', 0.026, h * 0.26, d - 0.03, [s * w / 2, y, 0], [0, 0, 0], color, o);
    }
  }
  for (let i = 0; i < 4; i++) bag.box('wood', w * 0.23, 0.03, d, [-w * 0.375 + i * w * 0.25, h, 0], [0, 0, 0], color, o);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bag.ball('metal', [sx * (w / 2 - 0.035), h * 0.83, sz * (d / 2 + 0.014)], 0.012, 0x3c332c, [1, 1, 1], 4);
  bag.base = null;
}

function stool(bag, x, z, h, seatCol, ry = 0) {
  bag.base = trs([x, 0, z], [0, ry, 0]);
  bag.lathe('wood', [[0, h - 0.07], [0.19, h - 0.07], [0.215, h - 0.045], [0.215, h - 0.02], [0.19, h], [0, h + 0.012]], 18, [0, 0, 0], seatCol);
  bag.torus('metal', [0, h - 0.035, 0], [Math.PI / 2, 0, 0], 0.216, 0.008, 0xd9a748, 4, 24);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    bag.rod('wood', [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], [Math.sin(a) * 0.1, h - 0.06, Math.cos(a) * 0.1], 0.024, 0.034, 0x8a5c32, 6);
  }
  bag.torus('wood', [0, h * 0.38, 0], [Math.PI / 2, 0, 0], 0.16, 0.012, 0x6f4a28, 4, 18);
  bag.shadow(0, 0, 0.66);
  bag.base = null;
}

function mug(bag, p, color, ry = 0, s = 1) {
  const R = 0.085 * s, H = 0.14 * s;
  bag.lathe('gloss', [[0, 0], [R * 0.9, 0], [R, 0.02 * s], [R, H], [R * 0.9, H], [R * 0.86, 0.04 * s], [0, 0.035 * s]], 16, p, color);
  bag.torus('metal', [p[0], p[1] + H, p[2]], [Math.PI / 2, 0, 0], R * 0.95, 0.009 * s, 0x1c2430, 4, 18);
  bag.torus('gloss', [p[0] + Math.cos(ry) * R, p[1] + H * 0.5, p[2] - Math.sin(ry) * R], [0, ry, -Math.PI * 0.55], 0.042 * s, 0.013 * s, color, 5, 10, Math.PI * 1.1);
  chips(bag, p[0], p[1], p[2], R, 0.02, H - 0.015, 3, 0.012 * s);
}

// ---------------------------------------------------------------- 1. umbrella mender

export function umbrellaPlace() {
  const group = new THREE.Group(), bag = new Bag(3);
  const bare = 0xa87845, edge = 0xd9b47e, green = 0x2f7f6c;

  // trestle bench, left
  const bx = -1.55, bz = -0.55, top = 0.74, yaw = 0.32;
  bag.base = trs([bx, 0, bz], [0, yaw, 0]);
  for (let i = 0; i < 3; i++) bag.box('wood', 1.5 - (i === 1 ? 0.04 : 0), 0.065, 0.2, [0, top, -0.21 + i * 0.21], [0, 0, 0], bare, { edge, bevel: 0.014 });
  for (const sx of [-0.58, 0.58]) {
    for (const sz of [-1, 1]) bag.box('wood', 0.075, 0.78, 0.065, [sx, 0.36, sz * 0.19], [sz * -0.2, 0, 0], green, { edge });
    bag.box('wood', 0.09, 0.09, 0.56, [sx, 0.68, 0], [0, 0, 0], green, { edge });
    bag.box('wood', 0.04, 0.06, 0.45, [sx, 0.28, 0], [0, 0, 0], green, { edge });
  }
  bag.box('wood', 1.2, 0.055, 0.05, [0, 0.28, 0], [0, 0, 0], green, { edge });
  for (const x of [-0.68, -0.34, 0.34, 0.68]) bag.ball('metal', [x, top + 0.036, 0.22], 0.016, 0xd9a748, [1, 0.6, 1], 4);
  // tools: cotton reel, tin of rivets, pliers
  bag.lathe('wood', [[0, 0], [0.06, 0], [0.06, 0.02], [0.03, 0.03], [0.03, 0.1], [0.06, 0.11], [0.06, 0.13], [0, 0.13]], 12, [0.64, top + 0.03, -0.14], 0xb98a50);
  bag.lathe('cloth', [[0.048, 0.03], [0.052, 0.065], [0.048, 0.1]], 14, [0.64, top + 0.03, -0.14], 0xd23c2a);
  mug(bag, [-0.66, top + 0.033, -0.17], 0x2d5fa8, 2.5, 0.9);
  for (const s of [-1, 1]) bag.tube('metal', [[0.3, top + 0.05, 0.2], [0.42, top + 0.05, 0.2 + s * 0.012], [0.55, top + 0.048, 0.2 + s * 0.05]], 0.012, 0x55575a, 8, 4);
  bag.base = null;

  // the half-mended skeleton: bare ribs, leaning on the front of the bench
  bag.base = trs([-1.2, 0.5, 0.0], [0.25, 0.35, -1.05], [1.08, 1.08, 1.08]);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU, bent = k === 3 ? 0.18 : 0;
    const P = (s) => [Math.sin(a) * 0.46 * Math.sin(s * 1.5), 0.2 - 0.42 * (1 - Math.cos(s * 1.5)) + bent * s * s, Math.cos(a) * 0.46 * Math.sin(s * 1.5)];
    bag.tube('metal', [P(0), P(0.3), P(0.65), P(1)], 0.0085, 0xc9ced4, 8, 4);
    bag.ball('metal', P(1), 0.017, 0xd9a748, [1, 1, 1], 4);
    bag.rod('metal', [0, -0.22, 0], P(0.55), 0.006, 0.006, 0x9aa0a6, 3);
  }
  bag.rod('wood', [0, -0.55, 0], [0, 0.27, 0], 0.022, 0.018, 0x9a6b3c);
  bag.lathe('metal', [[0, -0.23], [0.04, -0.22], [0.04, -0.17], [0, -0.16]], 10, [0, 0, 0], 0xd9a748);
  bag.tube('gloss', [[0, -0.54, 0], [0, -0.64, 0], [0.05, -0.68, 0], [0.11, -0.64, 0], [0.11, -0.59, 0]], 0.027, 0xb8301f, 14, 6);
  bag.base = null;

  // glazed pot of furled umbrellas, right
  const px = 1.48, pz = -0.3;
  const glaze = [0x0f4f57, 0x0f4f57, 0x13707a, 0x1c8a8a, 0x2f9a8c, 0xd8a441, 0x2f9a8c, 0x13707a, 0x0f4f57];
  bag.lathe('gloss', [[0, 0], [0.22, 0], [0.25, 0.05], [0.36, 0.26], [0.375, 0.4], [0.35, 0.53], [0.27, 0.63], [0.29, 0.68], [0.31, 0.71], [0.28, 0.73], [0.23, 0.68], [0.22, 0.35], [0, 0.33]],
    28, [px, 0, pz], 0x13707a, { colors: (i) => (i === 7 || i === 8 || i === 9 ? 0x6b3b22 : i === 4 ? 0xe0b04a : glaze[i] || 0x13707a) });
  chips(bag, px, 0, pz, 0.376, 0.37, 0.42, 5, 0.022);
  const cols = [0xd8342a, 0xf0b323, 0x2866c4, 0xece4d2, 0x6e3f9a, 0x2f9050];
  cols.forEach((c, i) => {
    const a = (i / 6) * TAU + 0.4;
    furled(bag, [px + Math.sin(a) * 0.09, 0.34, pz + Math.cos(a) * 0.09], [Math.cos(a) * 0.3, a, -Math.sin(a) * 0.26], c, 0.98 + (i % 3) * 0.09);
  });
  bag.shadow(px, pz, 1.1);

  // hanging rail behind
  const rz = -1.9, ry = 2.62;
  for (const s of [-1, 1]) {
    const x = s * 1.82;
    bag.rod('wood', [x + s * 0.1, 0, rz], [x, ry + 0.1, rz], 0.06, 0.045, 0x8a5c32, 8);
    bag.box('wood', 0.1, 0.07, 0.7, [x + s * 0.1, 0.035, rz], [0, 0, 0], 0x6f4a28, { edge });
    bag.ball('metal', [x, ry + 0.13, rz], 0.06, 0xd9a748);
    bag.rod('wood', [x + s * 0.07, 0.6, rz], [x - s * 0.32, 0.03, rz], 0.025, 0.025, 0x6f4a28, 5);
    bag.shadow(x + s * 0.1, rz, 0.5);
  }
  bag.rod('wood', [-1.98, ry, rz], [1.98, ry, rz], 0.038, 0.038, 0xa87845, 8);
  for (const x of [-1.0, 0.95]) bag.torus('metal', [x, ry, rz], [0, Math.PI / 2, 0], 0.055, 0.012, 0xd9a748, 5, 14);

  // tin bucket under the right-hand umbrella
  const kx = 0.9, kz = -1.05;
  bag.lathe('metal', [[0, 0.012], [0.19, 0], [0.205, 0.03], [0.255, 0.36], [0.27, 0.375], [0.25, 0.388], [0.235, 0.36], [0.19, 0.05], [0, 0.05]], 22, [kx, 0, kz], 0xb9c2c6);
  for (const y of [0.11, 0.27]) bag.torus('metal', [kx, y, kz], [Math.PI / 2, 0, 0], 0.205 + y * 0.15, 0.009, 0x8d979c, 4, 26);
  bag.torus('metal', [kx, 0.36, kz], [-0.55, 0, 0], 0.265, 0.009, 0x55575a, 4, 22, Math.PI);
  const water = new THREE.CircleGeometry(0.225, 22); water.rotateX(-Math.PI / 2);
  bag.add('gloss', water, trs([kx, 0.29, kz]), 0x3d6277);
  bag.shadow(kx, kz, 0.75);
  bag.shadow(bx, bz, 1.9, 1.0);
  // sticks of the three umbrellas standing in the bench
  const standing = [[-0.48, 0x7a3fa0, 0xf0d46a, 0.62], [-0.02, 0x2a8f62, 0xf3e7cf, 0.95], [0.46, 0xe8622c, 0x2866c4, 0.7]];
  bag.base = trs([bx, top + 0.03, bz], [0, yaw, 0]);
  for (const [x, , , h] of standing) {
    bag.rod('wood', [x, 0, -0.1], [x, h, -0.1], 0.018, 0.015, 0x9a6b3c, 6);
    bag.torus('metal', [x, 0.012, -0.1], [Math.PI / 2, 0, 0], 0.028, 0.01, 0xd9a748, 4, 10);
  }
  bag.base = null;
  bag.build(group);

  // two open umbrellas swinging from the rail
  const hang = [[-1.0, 0xe0392b, 0xf3e7cf, 0x9c1f18], [0.95, 0xf2b521, 0x1f6f8f, 0xf3e7cf]].map(([x, a, b, t]) => {
    const u = new Bag(9 + x);
    u.base = trs([0, -0.89, 0]);
    openUmbrella(u, 0.62, 0.3, a, b, t, 0.72);
    u.base = null;
    const pivot = new THREE.Group(); pivot.position.set(x, ry, rz);
    const mesh = u.mesh('cloth');
    mesh.rotation.set(0.3, x, 0);   // tipped a little so the panels face the path
    pivot.add(mesh); group.add(pivot);
    return pivot;
  });

  // three little umbrellas standing in the bench, furled until the tool is back
  const benchRoot = new THREE.Group();
  benchRoot.position.set(bx, top + 0.03, bz); benchRoot.rotation.y = yaw; group.add(benchRoot);
  const pops = standing.map(([x, a, b, h], i) => {
    const u = new Bag(20 + i);
    openUmbrella(u, 0.38, 0.19, a, b, a, 0);
    const mesh = u.mesh('cloth');
    mesh.position.set(x, h, -0.1);
    benchRoot.add(mesh);
    return mesh;
  });

  // drips
  const drips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 6, 5), lib().mat.glass.clone(), 3);
  drips.material.opacity = 0.85; drips.material.color.set(0xbfe4f4); drips.frustumCulled = false;
  group.add(drips);

  let k = 0, t = 0;
  function apply() {
    hang[0].rotation.set(Math.sin(t * 1.3) * 0.05, 0, Math.sin(t * 1.7) * 0.08);
    hang[1].rotation.set(Math.sin(t * 1.1 + 2) * 0.05, 0, Math.sin(t * 1.55 + 1) * 0.07);
    pops.forEach((m, i) => {
      const o = backOut(k * 3.2 - i);
      const w = 0.17 + 0.83 * o;
      m.scale.set(w, 1 + 1.3 * (1 - clamp01(o)), w);   // furled: long and thin
      m.rotation.set(0, i + o * 1.4, (i - 1) * -0.1);
    });
    for (let i = 0; i < 3; i++) {
      const f = (t * 0.9 + i / 3) % 1, y = 1.72 - f * f * 1.43;
      _m.compose(_p.set(kx + (i - 1) * 0.07, y, kz + (i % 2) * 0.05), _q.identity(), _s.set(1, 1 + f * 1.6, 1));
      drips.setMatrixAt(i, _m);
    }
    _s.set(1, 1, 1);
    drips.instanceMatrix.needsUpdate = true;
  }
  apply();
  return { group, update(dt, time) { t = time; apply(); }, setDone(v) { k = clamp01(v); apply(); } };
}

// ---------------------------------------------------------------- 2. tea seller

export function teaPlace() {
  const group = new THREE.Group(), bag = new Bag(7);
  const red = 0xc8321f, cream = 0xf3e9d0, teal = 0x1b6f72, edge = 0xd9b47e;

  // low folding table, left
  const tx = -1.3, tz = 0.05, th = 0.5;
  bag.base = trs([tx, 0, tz], [0, 0.3, 0]);
  for (const s of [-1, 1]) {
    bag.box('wood', 0.07, 0.68, 0.05, [0, 0.245, s * 0.27], [0, 0, 0.72], teal, { edge });
    bag.box('wood', 0.07, 0.68, 0.05, [0, 0.245, s * 0.21], [0, 0, -0.72], teal, { edge });
  }
  bag.rod('metal', [0, 0.245, -0.3], [0, 0.245, 0.3], 0.015, 0.015, 0xd9a748);
  for (const s of [-1, 1]) bag.box('wood', 0.07, 0.05, 0.62, [s * 0.34, th - 0.07, 0], [0, 0, 0], teal, { edge });
  for (let i = 0; i < 5; i++) bag.box('wood', 0.19, 0.045, 0.72, [-0.392 + i * 0.196, th - 0.025, 0], [0, 0, 0], 0xa87845, { edge });
  bag.base = null;
  // brass tray with a chased rim
  const ty = th - 0.002;
  bag.lathe('metal', [[0, ty], [0.5, ty], [0.56, ty + 0.012], [0.575, ty + 0.055], [0.56, ty + 0.065], [0.535, ty + 0.028], [0.3, ty + 0.018], [0, ty + 0.018]], 40, [tx, 0, tz], 0xe0ac45);
  for (const rr of [0.17, 0.46]) bag.torus('metal', [tx, ty + 0.02, tz], [Math.PI / 2, 0, 0], rr, 0.006, 0xfbd47a, 3, 32);
  for (let i = 0; i < 24; i++) bag.ball('metal', [tx + Math.sin(i / 24 * TAU) * 0.572, ty + 0.064, tz + Math.cos(i / 24 * TAU) * 0.572], 0.015, 0xfbd47a, [1, 0.6, 1], 4);
  bag.shadow(tx, tz, 1.4);

  // seven glasses: brass foot and lip, glass body
  const spots = [[0, 0]];
  for (let i = 0; i < 6; i++) spots.push([Math.sin(i / 6 * TAU + 0.5) * 0.33, Math.cos(i / 6 * TAU + 0.5) * 0.33]);
  const gy = ty + 0.02, gh = 0.27;
  const glassBag = new Bag(1);
  for (const [dx, dz] of spots) {
    bag.lathe('metal', [[0, 0], [0.085, 0], [0.09, 0.016], [0.068, 0.034], [0, 0.034]], 12, [tx + dx, gy, tz + dz], 0xe0ac45);
    glassBag.lathe('glass', [[0.064, 0.025], [0.074, 0.1], [0.1, gh]], 14, [tx + dx, gy, tz + dz], 0xffffff);
    bag.torus('metal', [tx + dx, gy + gh, tz + dz], [Math.PI / 2, 0, 0], 0.1, 0.01, 0xfbd47a, 4, 16);
  }

  // charcoal stove, right, with the empty kettle ring
  const sx = 1.38, sz = -0.15;
  bag.lathe('gloss', [[0, 0.11], [0.24, 0.11], [0.31, 0.2], [0.34, 0.5], [0.37, 0.53], [0.37, 0.58], [0.29, 0.58], [0.25, 0.47], [0, 0.45]], 28, [sx, 0, sz], 0x24514a,
    { colors: (i) => (i === 3 || i === 4 || i === 5 ? 0x1d2326 : i >= 6 ? 0x171110 : 0x2a6b60) });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.5;
    bag.rod('metal', [sx + Math.sin(a) * 0.3, 0, sz + Math.cos(a) * 0.3], [sx + Math.sin(a) * 0.23, 0.16, sz + Math.cos(a) * 0.23], 0.028, 0.035, 0x2b2b2e);
  }
  bag.box('metal', 0.2, 0.14, 0.04, [sx - 0.04, 0.28, sz + 0.31], [-0.1, -0.12, 0], 0x17110f, { edge: 0x6a5030, bevel: 0.012 });
  for (let i = 0; i < 3; i++) bag.box('glow', 0.038, 0.018, 0.012, [sx - 0.095 + i * 0.056, 0.28 - (i % 2) * 0.015, sz + 0.336], [-0.1, -0.12, 0], 0xff7a22);
  for (const y of [0.22, 0.48]) bag.torus('metal', [sx, y, sz], [Math.PI / 2, 0, 0], y < 0.3 ? 0.318 : 0.34, 0.012, 0xd9a748, 5, 30);
  for (let i = 0; i < 16; i++) {
    const a = bag.r() * TAU, d = Math.sqrt(bag.r()) * 0.19, hot = bag.r() < 0.55;
    bag.ball(hot ? 'glow' : 'stone', [sx + Math.sin(a) * d, 0.475, sz + Math.cos(a) * d], 0.045, hot ? (bag.r() < 0.4 ? 0xffb12e : 0xf2521a) : 0x2a2220, [1, 0.6, 1], 4);
  }
  // the ring the kettle should sit on: bright, empty, with three lugs
  bag.torus('metal', [sx, 0.69, sz], [Math.PI / 2, 0, 0], 0.27, 0.022, 0xf4c662, 7, 36);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.5, c = Math.sin(a), s = Math.cos(a);
    bag.rod('metal', [sx + c * 0.33, 0.57, sz + s * 0.33], [sx + c * 0.27, 0.69, sz + s * 0.27], 0.016, 0.016, 0xd9a748, 5);
  }
  bag.shadow(sx, sz, 1.05);

  // tongs, mug stack and stools
  bag.tube('metal', [[sx + 0.36, 0.55, sz + 0.1], [sx + 0.47, 0.32, sz + 0.2], [sx + 0.52, 0.02, sz + 0.24]], 0.012, 0x3a3a3c, 8, 4);
  crate(bag, [1.95, 0, -1.0], -0.35, 0.56, 0.42, 0.42, 0xc59258);
  [0xf0ead8, 0x2d6cc0, 0xd8392a, 0xf2b521].forEach((c, i) => mug(bag, [1.86 + (i % 2) * 0.012, 0.437 + i * 0.118, -0.98], c, i * 1.9, 1.05));
  mug(bag, [2.08, 0.437, -0.93], 0x2f8a5c, 1.2);
  bag.shadow(1.95, -1, 0.9);
  stool(bag, -1.9, -0.75, 0.38, 0xc8321f);
  stool(bag, 1.95, 0.45, 0.34, 0x2d6cc0);

  // striped awning on two poles
  const az = -1.75, W = 4.0, y0 = 2.72, y1 = 2.2, depth = 0.85, n = 11;
  for (const s of [-1, 1]) {
    bag.rod('wood', [s * 1.94, 0, az - 0.2], [s * 1.9, y0 + 0.1, az - 0.05], 0.055, 0.042, 0x9a6b3c, 8);
    bag.ball('metal', [s * 1.9, y0 + 0.15, az - 0.05], 0.07, 0xd9a748);
    bag.rod('cloth', [s * 1.9, y0, az - 0.05], [s * 2.5, 0.05, az + 0.5], 0.008, 0.008, 0xd9cfae, 4);
    bag.rod('wood', [s * 2.52, 0, az + 0.53], [s * 2.46, 0.14, az + 0.47], 0.03, 0.02, 0x6f4a28, 5);
    bag.shadow(s * 1.94, az - 0.2, 0.5);
  }
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? cream : red, x0 = -W / 2 + i * W / n, x1 = x0 + W / n, pos = [], uv = [];
    const at = (x, v) => [x, y0 + (y1 - y0) * v - 0.12 * Math.sin(v * Math.PI) - 0.1 * (1 - (x / (W / 2)) ** 2), az + depth * v];
    const quad = (a, b, c2, d) => { for (const q of [a, b, c2, a, c2, d]) { pos.push(...q); uv.push(...WHITE_UV); } };
    for (let j = 0; j < 4; j++) quad(at(x0, j / 4), at(x1, j / 4), at(x1, (j + 1) / 4), at(x0, (j + 1) / 4));
    // scalloped valance
    const l = at(x0, 1), r = at(x1, 1), steps = 5;
    for (let j = 0; j < steps; j++) {
      const a = j / steps, b = (j + 1) / steps, drop = (v) => 0.14 + 0.1 * Math.sin(v * Math.PI);
      const P = (v, d) => [l[0] + (r[0] - l[0]) * v, l[1] + (r[1] - l[1]) * v - d, l[2] + 0.005];
      quad(P(a, 0), P(b, 0), P(b, drop(b)), P(a, drop(a)));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    bag.add('cloth', g, null, c, 0.03);
  }
  bag.rod('wood', [-2.02, y0, az], [2.02, y0, az], 0.028, 0.028, 0x8a5c32, 6);
  bag.build(group);
  const glass = glassBag.mesh('glass'); glass.renderOrder = 2; group.add(glass);

  // tea rising in the glasses
  const teaGeo = new THREE.CylinderGeometry(0.09, 0.06, 1, 14); teaGeo.translate(0, 0.5, 0);
  const tea = new THREE.InstancedMesh(teaGeo, new THREE.MeshStandardMaterial({ color: 0xd9700c, emissive: 0x6a2a00, roughness: 0.12 }), 7);
  tea.frustumCulled = false; group.add(tea);

  // steam: soft stretched quads, drawn from the glow corner of the atlas
  const sg = setUV(new THREE.PlaneGeometry(0.13, 0.34), GLOW_UV);
  const steamMat = new THREE.MeshBasicMaterial({ map: lib().atlas, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const steam = new THREE.InstancedMesh(sg, steamMat, 14);
  steam.frustumCulled = false; steam.renderOrder = 3; group.add(steam);

  let k = 0, t = 0;
  function apply() {
    for (let i = 0; i < 7; i++) {
      const f = smooth(k * 8 - i);
      _m.compose(_p.set(tx + spots[i][0], gy + 0.03, tz + spots[i][1]), _q.identity(), _s.set(f > 0 ? 1 : 0, Math.max(0.001, f * 0.2), f > 0 ? 1 : 0));
      tea.setMatrixAt(i, _m);
      for (let j = 0; j < 2; j++) {
        const u = (t * 0.45 + j * 0.5 + i * 0.137) % 1, a = f * Math.sin(u * Math.PI);
        _q.setFromEuler(_e.set(0, 0, Math.sin(t * 1.4 + i + j * 3) * 0.35));
        _p.set(tx + spots[i][0] + Math.sin(t * 2 + i + u * 5) * 0.035, gy + gh + 0.08 + u * 0.42, tz + spots[i][1]);
        _m.compose(_p, _q, _s.set(a * (0.6 + u * 0.7), a * (0.7 + u), a));
        steam.setMatrixAt(i * 2 + j, _m);
      }
    }
    _s.set(1, 1, 1);
    tea.instanceMatrix.needsUpdate = true; steam.instanceMatrix.needsUpdate = true;
    steamMat.opacity = 0.75 * smooth(k * 2);
    steam.visible = k > 0;
  }
  apply();
  return { group, update(dt, time) { t = time; apply(); }, setDone(v) { k = clamp01(v); apply(); } };
}

// ---------------------------------------------------------------- 3. sweeper

export function sweeperPlace() {
  const group = new THREE.Group(), bag = new Bag(13);
  const paint = 0xd8d1bd, edge = 0x9a7850, doorCol = 0x1f5fa8;
  const dz = -2.0, dx = -0.2;                             // doorway centre
  const sw = 1.06, sh = 2.12, floor = 0.42;               // opening

  // three stone steps
  [[2.1, 0.14, 1.25], [1.8, 0.28, 0.95], [1.52, 0.42, 0.65]].forEach(([w, h, d], i) => {
    const zFront = dz + d - 0.12, n = 3 + (i % 2);
    for (let j = 0; j < n; j++) {
      const seg = w / n;
      bag.box('stone', seg - 0.012, 0.14, d, [dx - w / 2 + seg * (j + 0.5), h - 0.07, zFront - d / 2], [0, (bag.r() - 0.5) * 0.02, 0], [0xb9b0a0, 0xa9a294, 0xc4bbaa][(i + j) % 3], { bevel: 0.035, edge: 0xd9d2c2 });
    }
  });
  // glazed tiles on the top step and a tiled apron on the ground
  const tiles = [0xc8432c, 0xf0e2c0, 0x1f7a7a, 0xf0e2c0];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++)
    bag.box('gloss', 0.19, 0.018, 0.19, [dx - 0.6 + i * 0.2, floor + 0.006, dz + 0.17 + j * 0.2], [0, 0, 0], tiles[(i + j * 2) % 4], { bevel: 0.007, edge: 0x4a3a30 });
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
    if (j === 2 && (i === 0 || i === 3 || i === 8)) continue;
    bag.box('gloss', 0.225, 0.03, 0.225, [dx - 0.94 + i * 0.235, 0.016, dz + 1.28 + j * 0.235], [0, (bag.r() - 0.5) * 0.07, 0], (i + j) % 2 ? 0xf0e2c0 : (i % 4 === 1 ? 0xc8432c : 0x1f7a7a), { bevel: 0.009, edge: 0x6a5a48 });
  }
  bag.shadow(dx, dz + 0.1, 3.1, 1.9);

  // frame
  const jamb = (x) => bag.box('wood', 0.2, sh + 0.04, 0.3, [x, floor + sh / 2, dz], [0, 0, 0], paint, { edge, bevel: 0.022 });
  jamb(dx - sw / 2 - 0.09); jamb(dx + sw / 2 + 0.09);
  bag.box('wood', sw + 0.5, 0.2, 0.34, [dx, floor + sh + 0.1, dz], [0, 0, 0], paint, { edge, bevel: 0.022 });
  bag.box('wood', sw + 0.66, 0.08, 0.44, [dx, floor + sh + 0.24, dz], [0, 0, 0], 0x2f8a78, { edge, bevel: 0.022 });
  bag.box('wood', sw + 0.1, 0.05, 0.3, [dx, floor - 0.02, dz], [0, 0, 0], 0x8a5c32, { edge: 0xd9b47e });

  // side board with the hook and the unfaded broom shape
  const bx = dx + sw / 2 + 0.19 + 0.3;
  for (let i = 0; i < 4; i++) bag.box('wood', 0.146, 2.02 - (i % 2) * 0.05, 0.08, [bx - 0.225 + i * 0.15, floor + 1.0, dz - 0.04], [0, 0, 0], 0x2f8a78, { edge: 0xb9c9a8, bevel: 0.012 });
  for (const y of [0.55, 2.1]) bag.box('wood', 0.62, 0.09, 0.05, [bx, y, dz + 0.02], [0, 0, 0], 0x25705f, { edge: 0xb9c9a8 });
  bag.rod('wood', [bx + 0.2, 0, dz - 0.1], [bx + 0.2, 0.6, dz - 0.1], 0.045, 0.045, 0x25705f);
  const fz = dz + 0.051;
  const patch = (pts, col, z) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    bag.add('stone', new THREE.ShapeGeometry(s), trs([bx, 0, z]), col, 0.03);
  };
  const broomShape = (g) => [[-0.033 - g, 2.14 + g], [0.033 + g, 2.14 + g], [0.033 + g, 1.3], [0.095 + g, 1.25], [0.11 + g, 1.08], [0.27 + g, 0.66 - g], [0.18, 0.72 - g], [0.13, 0.6 - g], [0.06, 0.71 - g], [0, 0.59 - g], [-0.07, 0.71 - g], [-0.14, 0.6 - g], [-0.19, 0.72 - g], [-0.27 - g, 0.65 - g], [-0.11 - g, 1.08], [-0.095 - g, 1.25], [-0.033 - g, 1.3]];
  patch(broomShape(0.032), 0xe4f2e2, fz);
  patch(broomShape(0), 0x0e3d35, fz + 0.003);
  bag.tube('metal', [[bx, 2.24, fz], [bx, 2.2, fz + 0.09], [bx, 2.13, fz + 0.13], [bx, 2.16, fz + 0.16]], 0.022, 0xe0ac45, 12, 6);
  bag.ball('metal', [bx, 2.16, fz + 0.17], 0.032, 0xfbd47a);
  bag.lathe('metal', [[0, 0], [0.05, 0], [0.045, 0.02], [0, 0.025]], 10, [bx, 2.24, fz], 0xd9a748, {}, [Math.PI / 2, 0, 0]);
  bag.shadow(bx, dz, 1.0, 0.7);

  // tin bin with a dented lid, right
  const ix = 1.52, iz = -0.45;
  const dent = (a) => 1 - 0.11 * Math.pow(Math.max(0, Math.cos(a - 0.3)), 14);
  bag.lathe('metal', [[0, 0.02], [0.25, 0], [0.265, 0.04], [0.3, 0.66], [0.315, 0.68], [0, 0.68]], 36, [ix, 0, iz], 0xaeb9bd, { wave: (a) => dent(a) * (1 + 0.018 * Math.cos(a * 18)) });
  for (const y of [0.09, 0.6]) bag.torus('metal', [ix, y, iz], [Math.PI / 2, 0, 0], 0.27 + y * 0.055, 0.013, 0x7f8a90, 5, 32);
  bag.lathe('metal', [[0, 0], [0.34, -0.035], [0.345, 0], [0.29, 0.045], [0.12, 0.085], [0, 0.09]], 30, [ix + 0.04, 0.72, iz], 0xc3ced2, { wave: dent }, [0.05, 0, -0.14]);
  bag.torus('metal', [ix + 0.055, 0.815, iz], [0, 0.4, -0.14], 0.075, 0.017, 0x55575a, 5, 14, Math.PI);
  chips(bag, ix, 0, iz, 0.29, 0.15, 0.55, 4, 0.02);
  bag.shadow(ix, iz, 1.0);

  // dustpan, leaning back against nothing much, mouth toward the path
  bag.base = trs([1.2, 0.09, -0.02], [0.34, -0.5, 0], [1.12, 1.12, 1.12]);
  const red = 0xd23b28, rimc = 0x2a1a16;
  bag.box('gloss', 0.48, 0.022, 0.36, [0, 0.012, 0.02], [0.03, 0, 0], red, { edge: rimc, bevel: 0.008 });
  bag.box('gloss', 0.48, 0.13, 0.022, [0, 0.075, -0.16], [-0.12, 0, 0], red, { edge: rimc, bevel: 0.008 });
  for (const s of [-1, 1]) {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.17, 0, 0, 0.2, 0, 0.135, -0.17], 3));
    tri.computeVertexNormals();
    bag.add('cloth', tri, trs([s * 0.24, 0.015, 0]), red);
    bag.rod('metal', [s * 0.24, 0.15, -0.17], [s * 0.24, 0.02, 0.2], 0.01, 0.01, rimc, 5);
  }
  bag.rod('metal', [-0.24, 0.015, 0.2], [0.24, 0.015, 0.2], 0.008, 0.008, 0xc9ced4, 5);
  bag.rod('wood', [0, 0.1, -0.17], [0, 0.44, -0.36], 0.03, 0.038, 0xa87845);
  bag.torus('metal', [0, 0.475, -0.38], [0.5, 0, 0], 0.03, 0.008, 0xd9a748, 4, 12);
  bag.shadow(0, 0, 0.8);
  bag.base = null;

  // clothesline on two forked poles, left
  const a = [-2.55, 1.78, -0.75], b = [-0.98, 2.02, -1.85];
  for (const p of [a, b]) {
    bag.rod('wood', [p[0], 0, p[2]], [p[0], p[1] - 0.04, p[2]], 0.045, 0.032, 0x9a6b3c);
    for (const s of [-1, 1]) bag.rod('wood', [p[0], p[1] - 0.08, p[2]], [p[0] + s * 0.06, p[1] + 0.07, p[2]], 0.022, 0.016, 0x9a6b3c, 5);
    bag.shadow(p[0], p[2], 0.35);
  }
  const onLine = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 0.16 * Math.sin(u * Math.PI), a[2] + (b[2] - a[2]) * u];
  bag.tube('cloth', [0, 0.25, 0.5, 0.75, 1].map(onLine), 0.008, 0x3a302a, 20, 4);
  const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  const cloths = [[0.17, 0.42, 0.7, 0xe2452f, 0xf6e7c4], [0.5, 0.44, 0.52, 0xf2b521, 0x1f7a7a], [0.82, 0.38, 0.8, 0x7b4aa8, 0xf6e7c4]];
  for (const [u] of cloths) {
    for (const s of [-1, 1]) {
      const q = onLine(u + s * 0.085);
      bag.box('wood', 0.03, 0.09, 0.04, [q[0], q[1] - 0.005, q[2]], [0, yaw, s * 0.1], 0xd9b47e, { bevel: 0.008 });
    }
  }
  bag.build(group);

  // each cloth is its own small sheet so it can lift in the breeze
  const flags = cloths.map(([u, w, h, col, stripe], i) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 9); g.translate(0, -h / 2, 0); setUV(g, [0.6, 0.1, 0.9, 0.4]);
    const P = g.attributes.position, C = new Float32Array(P.count * 3);
    for (let v = 0; v < P.count; v++) {
      const y = -P.getY(v) / h;
      _c.set((y > 0.6 && y < 0.74) || (y > 0.83 && y < 0.9) ? stripe : col);
      C.set([_c.r, _c.g, _c.b], v * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(g, lib().mat.cloth);
    m.position.set(...onLine(u)); m.rotation.y = yaw; m.frustumCulled = false; group.add(m);
    return { m, base: P.array.slice(), h, i };
  });

  // the door: hinged on the left, raised panels, brass knob
  const door = new Bag(17);
  const edgeD = 0x8fb4d0;
  door.box('wood', sw - 0.02, sh - 0.02, 0.07, [sw / 2, sh / 2, 0], [0, 0, 0], doorCol, { edge: edgeD, bevel: 0.012 });
  for (const face of [1, -1]) {
    for (const x of [0.29, 0.77]) for (const [y, h] of [[0.42, 0.56], [1.14, 0.66], [1.8, 0.42]]) {
      door.box('wood', 0.38, h, 0.025, [x, y, face * 0.038], [0, 0, 0], 0x17487f, { edge: edgeD, bevel: 0.01 });
      door.box('wood', 0.27, h - 0.12, 0.025, [x, y, face * 0.052], [0, 0, 0], 0x2a72bd, { edge: edgeD, bevel: 0.022 });
    }
    door.ball('metal', [sw - 0.11, 1.0, face * 0.11], 0.052, 0xf4c662);
    door.rod('metal', [sw - 0.11, 1.0, face * 0.03], [sw - 0.11, 1.0, face * 0.1], 0.02, 0.02, 0xd9a748);
    door.lathe('metal', [[0, 0], [0.055, 0], [0.04, 0.014], [0, 0.018]], 14, [sw - 0.11, 1.0, face * 0.035], 0xd9a748, {}, [face * Math.PI / 2, 0, 0]);
  }
  for (const y of [0.25, 1.85]) door.rod('metal', [0.005, y - 0.09, 0.03], [0.005, y + 0.09, 0.03], 0.025, 0.025, 0xd9a748);
  const hinge = new THREE.Group(); hinge.position.set(dx - sw / 2 + 0.01, floor + 0.01, dz + 0.1); group.add(hinge);
  door.build(hinge);

  // light behind the door: a warm-to-rose sheet, a halo and a spill over the steps
  const lg = new THREE.PlaneGeometry(sw, sh, 1, 8); setUV(lg, [0.6, 0.1, 0.9, 0.4]);
  const LP = lg.attributes.position, LC = new Float32Array(LP.count * 3);
  for (let v = 0; v < LP.count; v++) {
    const y = LP.getY(v) / sh + 0.5;
    _c.set(y < 0.35 ? 0xffd35a : 0xfff6cf); if (y > 0.7) _c.set(0xffa9a0); if (y > 0.9) _c.set(0x9fd4ff);
    LC.set([_c.r, _c.g, _c.b], v * 3);
  }
  lg.setAttribute('color', new THREE.BufferAttribute(LC, 3));
  const light = new THREE.Mesh(lg, lib().mat.glow);
  light.position.set(dx, floor + sh / 2, dz - 0.06); group.add(light);

  const add = () => new THREE.MeshBasicMaterial({ map: lib().atlas, color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloMat = add();
  const halo = new THREE.Mesh(setUV(new THREE.PlaneGeometry(3.2, 3.8), GLOW_UV), haloMat);
  halo.position.set(dx, floor + 1.15, dz + 0.2); halo.renderOrder = 4; group.add(halo);
  const spillMat = add();
  const sp = setUV(new THREE.PlaneGeometry(1.9, 3.0), GLOW_UV); sp.rotateX(-Math.PI / 2);
  const spill = new THREE.Mesh(sp, spillMat); spill.position.set(dx, floor + 0.03, dz + 0.7); spill.renderOrder = 4; group.add(spill);

  let k = 0, t = 0;
  function apply() {
    const open = smooth(k);
    hinge.rotation.y = -open * 1.92;
    light.visible = k > 0.001;
    haloMat.opacity = open * (0.55 + 0.05 * Math.sin(t * 1.7)); spillMat.opacity = open * 0.6;
    halo.visible = spill.visible = k > 0.001;
    for (const f of flags) {
      const P = f.m.geometry.attributes.position;
      for (let v = 0; v < P.count; v++) {
        const x = f.base[v * 3], y = f.base[v * 3 + 1], d = -y / f.h;
        P.setZ(v, d * (0.09 * Math.sin(t * 2.1 + f.i * 2 + x * 5 + y * 2) + 0.05 * d) + 0.018 * Math.sin(x * 22) * d);
      }
      P.needsUpdate = true;
    }
  }
  apply();
  return { group, update(dt, time) { t = time; apply(); }, setDone(v) { k = clamp01(v); apply(); } };
}

// ---------------------------------------------------------------- 4. ferry

// Clinker hull. Stations run from stern (+z) to bow (-z).
const HULL_L = 3.4;
function hullPoint(u, v, side, lift = 0) {
  // u: 0 stern .. 1 bow, v: 0 keel .. 1 gunwale
  const z = HULL_L / 2 - u * HULL_L;
  const beam = u < 0.45 ? 0.38 + 0.21 * Math.sin((u / 0.45) * Math.PI / 2) : 0.59 * Math.cos(Math.pow((u - 0.45) / 0.55, 1.7) * Math.PI / 2);
  const sheer = 0.36 + 0.2 * Math.pow(Math.abs(u - 0.45) / 0.55, 2.2);
  const keel = -0.1 + 0.16 * Math.pow(Math.max(0, u - 0.6) / 0.4, 2) + 0.07 * Math.pow(Math.max(0, 0.3 - u) / 0.3, 2);
  const w = Math.pow(Math.sin(v * Math.PI / 2), 0.75);
  return [side * (beam * w + lift + 0.012), keel + (sheer - keel) * Math.pow(v, 1.55), z];
}

function buildHull(bag) {
  const planks = 5, stations = 18;
  const outer = [0x9c2f22, 0x1f6c70, 0x247a7c, 0x1f6c70, 0xf1e4c2];
  for (const side of [-1, 1]) {
    for (let p = 0; p < planks; p++) {
      const v0 = p / planks, v1 = (p + 1) / planks;
      const pos = [], uv = [], col = [], ipos = [], iuv = [], icol = [], epos = [];
      const base = new THREE.Color(outer[p]), inner = new THREE.Color(p % 2 ? 0x9a6a3a : 0xa87845), wear = new THREE.Color(0xc9a878);
      for (let i = 0; i < stations; i++) {
        const u0 = i / stations, u1 = (i + 1) / stations;
        const O = (u, top) => hullPoint(u, top ? v1 : v0, side, top ? 0 : 0.03);
        const I = (u, top) => hullPoint(u, top ? v1 : v0, side, -0.022);
        const worn = bag.r() < 0.16;
        const push = (arr, au, ac, c, pts, coords) => pts.forEach((q, n) => { arr.push(...q); au.push(...coords[n]); ac.push(c.r, c.g, c.b); });
        const tu = [u0 * 2, p * 0.21], tv = [u1 * 2, p * 0.21], tw = [u1 * 2, p * 0.21 + 0.16], tx = [u0 * 2, p * 0.21 + 0.16];
        const c = worn ? base.clone().lerp(wear, 0.3) : base.clone().multiplyScalar(0.94 + bag.r() * 0.1);
        const a = O(u0, 0), b = O(u1, 0), d = O(u1, 1), e = O(u0, 1);
        push(pos, uv, col, c, side > 0 ? [a, b, d, a, d, e] : [a, d, b, a, e, d], side > 0 ? [tu, tv, tw, tu, tw, tx] : [tu, tw, tv, tu, tx, tw]);
        const A = I(u0, 0), B = I(u1, 0), D = I(u1, 1), E = I(u0, 1);
        push(ipos, iuv, icol, inner, side > 0 ? [A, D, B, A, E, D] : [A, B, D, A, D, E], side > 0 ? [tu, tw, tv, tu, tx, tw] : [tu, tv, tw, tu, tw, tx]);
        epos.push(hullPoint(u0, v0, side, 0.034));
      }
      epos.push(hullPoint(1, v0, side, 0.034));
      for (const [P, U, C] of [[pos, uv, col], [ipos, iuv, icol]]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        g.computeVertexNormals();
        bag.add('wood', g, null, 0xffffff, 0.03);
      }
      // the lap: a thin pale line along each plank's lower edge
      if (p) bag.tube('wood', epos, 0.012, p === 1 ? 0xd9b47e : 0x123f44, 24, 3);
    }
    const rail = [];
    for (let i = 0; i <= 14; i++) rail.push(hullPoint(i / 14, 1, side, 0));
    bag.tube('wood', rail, 0.036, 0x8a4f26, 36, 6);
  }
  // transom and stem
  const s = new THREE.Shape();
  for (let i = 0; i <= 8; i++) { const q = hullPoint(0, i / 8, 1); if (i) s.lineTo(q[0], q[1]); else s.moveTo(q[0], q[1]); }
  for (let i = 8; i >= 0; i--) { const q = hullPoint(0, i / 8, -1); s.lineTo(q[0], q[1]); }
  bag.add('wood', new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }), trs([0, 0, HULL_L / 2 - 0.03]), 0x1f6c70);
  const stem = [];
  for (let i = 0; i <= 6; i++) { const q = hullPoint(1, i / 6, 1); stem.push([0, q[1], q[2] - 0.01]); }
  stem.push([0, stem[6][1] + 0.1, stem[6][2] - 0.02]);
  bag.tube('wood', stem, 0.038, 0x8a4f26, 14, 6);
  bag.ball('metal', stem[7], 0.05, 0xe0ac45);
  // solid floor, so the water plane never shows inside the hull
  const floorAt = (u, side) => {
    for (let v = 0; v <= 1; v += 0.02) { const q = hullPoint(u, v, side, -0.022); if (q[1] >= 0.02) return q; }
    return hullPoint(u, 1, side, -0.022);
  };
  const fp = [], fu = [];
  for (let i = 0; i < 16; i++) {
    const u0 = 0.01 + i / 16 * 0.97, u1 = 0.01 + (i + 1) / 16 * 0.97;
    const a = floorAt(u0, -1), b = floorAt(u0, 1), c = floorAt(u1, 1), d = floorAt(u1, -1);
    for (const q of [a, b, c, a, c, d]) { fp.push(q[0], Math.max(0.02, q[1]), q[2]); fu.push(q[2] * 0.55, q[0] * 1.5); }
  }
  const floor = new THREE.BufferGeometry();
  floor.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  floor.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  floor.computeVertexNormals();
  bag.add('wood', floor, null, 0x7a5030);
  // keel boards, ribs, thwarts
  for (let i = -1; i <= 1; i++) bag.box('wood', 0.17, 0.025, 2.2, [i * 0.18, 0.03, 0.1], [0, 0, 0], 0x8a5c32, { edge: 0xd9b47e });
  for (const u of [0.14, 0.3, 0.46, 0.62, 0.78]) for (const side of [-1, 1]) {
    const pts = [0.1, 0.35, 0.65, 0.97].map((v) => hullPoint(u, v, side, -0.045));
    bag.tube('wood', pts, 0.022, 0x6f4a28, 8, 4);
  }
  for (const [u, v] of [[0.16, 0.72], [0.47, 0.72], [0.75, 0.74]]) {
    const q = hullPoint(u, v, 1, -0.04);
    bag.box('wood', q[0] * 2, 0.05, 0.22, [0, q[1], q[2]], [0, 0, 0], 0xb98a50, { edge: 0xe2c08c });
  }
}

export function ferryPlace() {
  const group = new THREE.Group();
  const boat = new THREE.Group(); boat.name = 'boat'; group.add(boat);
  const bag = new Bag(23);
  buildHull(bag);
  // rowlock blocks and brass forks
  const lockZ = -0.12, uL = 0.5 - lockZ / HULL_L;
  const gun = hullPoint(uL, 1, 1, 0);
  for (const s of [-1, 1]) {
    bag.box('wood', 0.11, 0.07, 0.24, [s * gun[0], gun[1] + 0.04, lockZ], [0, 0, 0], 0x8a4f26, { edge: 0xd9b47e });
    bag.rod('metal', [s * gun[0], gun[1] + 0.05, lockZ], [s * gun[0], gun[1] + 0.13, lockZ], 0.022, 0.022, 0xe0ac45);
    bag.torus('metal', [s * gun[0], gun[1] + 0.23, lockZ], [0, Math.PI / 2, Math.PI], 0.095, 0.026, 0xf4c662, 6, 14, Math.PI);
    for (const e of [-1, 1]) bag.ball('metal', [s * gun[0], gun[1] + 0.23, lockZ + e * 0.095], 0.034, 0xf4c662, [1, 1, 1], 5);
  }
  bag.build(boat);

  const seat = new THREE.Object3D(); seat.name = 'seat';
  const sq = hullPoint(0.47, 0.72, 1);
  seat.position.set(0, sq[1] + 0.025, sq[2]); boat.add(seat);

  const oarPivotL = new THREE.Object3D(), oarPivotR = new THREE.Object3D();
  oarPivotL.name = 'oarPivotL'; oarPivotR.name = 'oarPivotR';
  oarPivotL.position.set(-gun[0], gun[1] + 0.22, lockZ); oarPivotR.position.set(gun[0], gun[1] + 0.22, lockZ);
  boat.add(oarPivotL, oarPivotR);

  // the one oar, running out along -x from the rowlock
  const o = new Bag(29);
  o.rod('wood', [0.5, 0, 0], [-1.15, 0, 0], 0.03, 0.028, 0xc59258, 8);
  o.rod('wood', [0.5, 0, 0], [0.72, 0, 0], 0.023, 0.023, 0x8a5c32, 8);
  o.ball('wood', [0.73, 0, 0], 0.03, 0x8a5c32);
  o.rod('cloth', [0.1, 0, 0], [-0.14, 0, 0], 0.04, 0.04, 0x3a2418, 8);
  const blade = new THREE.Shape();
  blade.moveTo(0, -0.03); blade.quadraticCurveTo(0.25, -0.12, 0.6, -0.1); blade.quadraticCurveTo(0.68, 0, 0.6, 0.1); blade.quadraticCurveTo(0.25, 0.12, 0, 0.03);
  o.add('wood', new THREE.ExtrudeGeometry(blade, { depth: 0.014, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 6 }), trs([-1.08, 0, -0.007], [0, 0, 0], [-1, 1, 1]), 0xe8dcc0);
  o.box('gloss', 0.12, 0.215, 0.04, [-1.56, 0, 0], [0, 0, 0], 0xc8321f, { bevel: 0.008 });
  const oar = o.mesh('wood'); oar.name = 'oar'; oarPivotL.add(oar);

  // wake: rings left on the water behind
  const ringG = new THREE.RingGeometry(0.86, 1, 28, 1); ringG.rotateX(-Math.PI / 2);
  const wake = new THREE.InstancedMesh(ringG, new THREE.MeshBasicMaterial({ color: 0xbcd9ee, transparent: true, opacity: 0.3, depthWrite: false }), 7);
  wake.frustumCulled = false; group.add(wake);
  const trail = Array.from({ length: 7 }, () => ({ x: 0, z: 0, age: 9 }));
  let head = 0, clock = 0;

  // small jetty, mooring post and rope coil
  const j = new Bag(31);
  j.base = trs([1.62, 0, 0.15], [0, -0.22, 0]);
  for (let i = 0; i < 6; i++) j.box('wood', 0.95 + (j.r() - 0.5) * 0.12, 0.055, 0.175, [(j.r() - 0.5) * 0.06, 0.19, -0.48 + i * 0.19], [0, (j.r() - 0.5) * 0.05, 0], 0x9a7048, { edge: 0xd9b47e });
  for (const x of [-0.36, 0.36]) {
    j.box('wood', 0.09, 0.08, 1.15, [x, 0.13, 0], [0, 0, 0], 0x5a3e28);
    for (const z of [-0.45, 0.45]) j.rod('wood', [x * 1.05, -0.05, z], [x, 0.14, z], 0.07, 0.065, 0x4f3622, 9);
  }
  j.lathe('wood', [[0, 0], [0.115, 0], [0.105, 0.72], [0.14, 0.75], [0.14, 0.83], [0.11, 0.86], [0, 0.875]], 12, [-0.25, 0.12, -0.38], 0x8a5c32);
  j.lathe('gloss', [[0.11, 0.5], [0.112, 0.62]], 16, [-0.25, 0.12, -0.38], 0xf1e4c2);
  j.torus('metal', [-0.25, 0.87, -0.38], [Math.PI / 2, 0, 0], 0.125, 0.016, 0x4a4440, 5, 20);
  for (let i = 0; i < 3; i++) j.torus('cloth', [-0.25, 0.33 + i * 0.045, -0.38], [Math.PI / 2, 0, i], 0.13, 0.024, 0xd9bd86, 6, 20);
  const coil = [];
  for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU * 4, r = 0.21 - i / 80 * 0.13; coil.push([0.12 + Math.sin(a) * r, 0.242 + (i / 80) * 0.035, 0.22 + Math.cos(a) * r]); }
  j.tube('cloth', coil, 0.024, 0xd9bd86, 90, 4);
  j.tube('cloth', [[0.33, 0.245, 0.22], [0.2, 0.25, -0.1], [-0.12, 0.28, -0.3], [-0.24, 0.37, -0.25]], 0.024, 0xd9bd86, 18, 5);
  j.base = null;
  j.build(group);

  const C = V(0, 0, -3), R = 1.6, speed = 0.62;
  const pos = V();
  let k = 0, h = Math.PI / 2, t = 0;
  const onCircle = () => pos.set(C.x - Math.cos(h) * R, 0, C.z + Math.sin(h) * R);
  onCircle();
  function apply() {
    boat.position.set(pos.x, 0.07 + Math.sin(t * 1.9) * 0.02, pos.z);
    boat.rotation.set(Math.sin(t * 1.3) * 0.02, h, (1 - k * 0.8) * 0.06 * Math.sin(t * 2.4) - (1 - k) * 0.045, 'YXZ');
    // one stroke: dip and pull, lift and return
    const s = t * 2.4;
    oarPivotL.rotation.set(0, Math.sin(s) * 0.42, 0.25 + Math.max(-0.4, Math.cos(s)) * 0.13, 'YZX');
    for (let i = 0; i < trail.length; i++) {
      const w = trail[i], f = w.age / 4;
      const size = f < 1 ? 0.25 + f * 0.75 : 0;
      _m.compose(_p.set(w.x, 0.012, w.z), _q.identity(), _s.set(size * (1 - f * 0.2), 1, size * (1 - f * 0.2)));
      wake.setMatrixAt(i, _m);
    }
    _s.set(1, 1, 1);
    wake.instanceMatrix.needsUpdate = true;
  }
  function update(dt, time) {
    t = time;
    if (dt > 0) {
      const step = Math.min(dt, 0.1);
      h -= (speed / R) * step * (1 - k);
      if (k > 0) {
        const d = Math.atan2(Math.sin(-h), Math.cos(-h));    // shortest way to face -Z
        h += d * Math.min(1, step * 1.4 * k);
        pos.x -= Math.sin(h) * speed * step;
        pos.z -= Math.cos(h) * speed * step * (pos.z < -16 ? Math.max(0, 1 + (pos.z + 16) / 8) : 1);
      } else onCircle();
      clock += step;
      for (const w of trail) w.age += step;
      if (clock > 0.8) {
        clock = 0;
        const w = trail[head = (head + 1) % trail.length];
        w.x = pos.x + Math.sin(h) * 1.6; w.z = pos.z + Math.cos(h) * 1.6; w.age = 0;
      }
    }
    apply();
  }
  apply();
  return { group, boat, seat, oarPivotL, oarPivotR, oar, update, setDone(v) { k = clamp01(v); apply(); } };
}

// A broad, flat, wet-looking stone about 0.5 in radius. Top is near y = 0.1.
export function steppingStone(seed = 1) {
  const r = rng(seed * 97 + 3), bag = new Bag(seed + 40);
  const p1 = r() * TAU, p2 = r() * TAU, sx = 1 + (r() - 0.5) * 0.18;
  const wave = (a) => 1 + 0.09 * Math.sin(a * 2 + p1) + 0.05 * Math.sin(a * 5 + p2);
  const base = [0x2e383c, 0x343a36, 0x28323e, 0x3a3836][Math.abs(seed | 0) % 4];
  bag.lathe('gloss', [[0.3, -0.06], [0.47, -0.02], [0.5, 0.025], [0.485, 0.06], [0.44, 0.09], [0.3, 0.105], [0.12, 0.103], [0, 0.112]], 28, [0, 0, 0], base,
    { wave, colors: (i) => (i < 2 ? 0x161d20 : i < 4 ? _c.set(base).multiplyScalar(1.5).getHex() : base) }, [0, r() * TAU, 0], [sx, 1, 2 - sx]);
  for (let i = 0; i < 6; i++) {                       // lichen flecks
    const a = r() * TAU, d = r() * 0.32;
    bag.ball('gloss', [Math.sin(a) * d, 0.1, Math.cos(a) * d], 0.02 + r() * 0.03, r() < 0.5 ? 0x6a7a58 : 0x4c5a5e, [1, 0.18, 0.8], 4);
  }
  const m = bag.mesh('gloss'); m.name = 'steppingStone';
  return m;
}

// ---------------------------------------------------------------- 5. dance

export function dancePlace() {
  const group = new THREE.Group(), bag = new Bag(37);
  const cz = -1.6, R = 2.6, H = 0.12;

  // radial planks
  const n = 24;
  const woods = [0xb07c48, 0x9c6a3c, 0xbd8a55, 0x8f5f36];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + 0.006, a1 = ((i + 1) / n) * TAU - 0.006;
    const s = new THREE.Shape(), r0 = 0.34;
    s.moveTo(Math.sin(a0) * r0, Math.cos(a0) * r0);
    for (let j = 0; j <= 2; j++) { const a = a0 + (a1 - a0) * j / 2; s.lineTo(Math.sin(a) * R, Math.cos(a) * R); }
    s.lineTo(Math.sin(a1) * r0, Math.cos(a1) * r0);
    const g = new THREE.ExtrudeGeometry(s, { depth: H - 0.028, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 1, steps: 1, curveSegments: 1 });
    g.translate(0, 0, 0.012); g.rotateX(-Math.PI / 2);
    // grain along the plank
    const P = g.attributes.position, U = g.attributes.uv, am = (a0 + a1) / 2;
    for (let v = 0; v < P.count; v++) {
      const x = P.getX(v), z = -P.getZ(v), along = x * Math.sin(am) + z * Math.cos(am), across = x * Math.cos(am) - z * Math.sin(am);
      U.setXY(v, along * 0.45 + i * 0.37, across * 1.4 + i * 0.21);
    }
    bag.add('wood', g, trs([0, 0, cz]), woods[(i * 3) % 4], 0.08);
    const am2 = am;
    for (const rr of [R - 0.16, 1.25]) bag.add('metal', new THREE.CircleGeometry(0.014, 5), trs([Math.sin(am2) * rr, H + 0.003, cz - Math.cos(am2) * rr], [-Math.PI / 2, 0, 0]), 0x4a3a2c);
  }
  bag.lathe('wood', [[0.36, H - 0.02], [0.35, H + 0.004], [0.3, H + 0.008], [0, H + 0.008]], 32, [0, 0, cz], 0x7a4e2c);
  bag.torus('metal', [0, H + 0.008, cz], [Math.PI / 2, 0, 0], 0.3, 0.012, 0xd9a748, 4, 40);
  bag.torus('metal', [0, H * 0.55, cz], [Math.PI / 2, 0, 0], R + 0.012, 0.028, 0x8a6a34, 3, 48);

  // four leaning poles
  const tops = [[-2.05, 2.55, 0.0], [-1.85, 3.0, -3.3], [1.85, 3.0, -3.3], [2.05, 2.55, 0.0]];
  for (const [x, y, z] of tops) {
    const bx = x * 1.14, bz = z + (z > -1 ? 0.15 : -0.3);
    bag.rod('wood', [bx, 0, bz], [x, y + 0.06, z], 0.065, 0.04, 0x8a5c32, 8);
    bag.ball('metal', [x, y + 0.11, z], 0.06, 0xd9a748);
    bag.rod('cloth', [x, y, z], [x * 1.3, 0.04, z + (z > -1 ? 0.55 : -0.5)], 0.007, 0.007, 0xd9cfae, 4);
    bag.torus('metal', [bx + (x - bx) * 0.12, y * 0.12, bz + (z - bz) * 0.12], [Math.PI / 2, 0, 0], 0.066, 0.015, 0x55504a, 4, 12);
    bag.shadow(bx, bz, 0.6, 0.6, H + 0.004);
  }
  // strings: left, back, right
  const spans = [[tops[0], tops[1], 3], [tops[1], tops[2], 4], [tops[2], tops[3], 3]];
  const hangs = [];
  for (const [a, b, count] of spans) {
    const at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 0.42 * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    bag.tube('cloth', [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1].map(at), 0.009, 0x2a2420, 24, 4);
    for (let i = 0; i < count; i++) hangs.push(at((i + 0.75) / (count + 0.5)));
  }

  // stool and two crates
  stool(bag, -1.55, -0.95, 0.46 + H, 0xc8321f);
  crate(bag, [-1.62, H, 0.02], 0.45, 0.66, 0.4, 0.48, 0xb98a50);
  crate(bag, [1.48, H, -0.02], -0.25, 0.8, 0.34, 0.62, 0xa87845);
  bag.shadow(-1.62, 0.02, 1.0, 0.8, H + 0.012);
  bag.shadow(1.48, 0, 1.2, 1.0, H + 0.012);

  // the open, empty concertina case, tipped toward the path on the right-hand crate
  const leather = 0x4a2416, lEdge = 0xa06a3c, velvet = 0x8e1634;
  bag.base = trs([1.38, H + 0.36, 0.08], [0, -0.3, 0], [1.14, 1.14, 1.14]);
  bag.base.multiply(trs([0, 0.09, 0], [0.34, 0, 0]));
  const hw = 0.82, hd = 0.72, hh = 0.17;
  const hex = (r, cw) => Array.from({ length: 6 }, (_, i) => { const a = (cw ? -i : i) / 6 * TAU; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); });
  bag.box('wood', hw, 0.04, hd, [0, -0.02, 0], [0, 0, 0], leather, { edge: lEdge });
  for (const s of [-1, 1]) {
    bag.box('wood', hw + 0.04, hh, 0.04, [0, hh / 2 - 0.03, s * hd / 2], [0, 0, 0], leather, { edge: lEdge });
    bag.box('wood', 0.04, hh, hd, [s * hw / 2, hh / 2 - 0.03, 0], [0, 0, 0], leather, { edge: lEdge });
  }
  const deck = new THREE.Shape([new THREE.Vector2(-hw / 2 + 0.02, -hd / 2 + 0.02), new THREE.Vector2(hw / 2 - 0.02, -hd / 2 + 0.02), new THREE.Vector2(hw / 2 - 0.02, hd / 2 - 0.02), new THREE.Vector2(-hw / 2 + 0.02, hd / 2 - 0.02)]);
  deck.holes.push(new THREE.Path(hex(0.29, true)));
  const dg = new THREE.ShapeGeometry(deck); dg.rotateX(-Math.PI / 2);
  bag.add('stone', dg, trs([0, hh - 0.055, 0]), velvet, 0.03);
  const floorG = new THREE.CircleGeometry(0.29, 6); floorG.rotateX(-Math.PI / 2);
  bag.add('stone', floorG, trs([0, 0.015, 0]), 0x34040f, 0.02);
  const V2 = hex(0.29, false);
  for (let i = 0; i < 6; i++) {
    const a = V2[i], b = V2[(i + 1) % 6], len = a.distanceTo(b);
    const g = new THREE.PlaneGeometry(len, hh - 0.07);
    const mx = (a.x + b.x) / 2, mz = -(a.y + b.y) / 2;
    bag.add('cloth', g, trs([mx, 0.015 + (hh - 0.07) / 2, mz], [0, Math.atan2(-mx, -mz), 0]), 0x5c0c20, 0.02);
    bag.rod('gloss', [a.x, hh - 0.05, -a.y], [b.x, hh - 0.05, -b.y], 0.016, 0.016, 0xe2486a, 6);
  }
  // the dents where the instrument's feet sat
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; bag.torus('cloth', [Math.cos(a) * 0.17, 0.019, Math.sin(a) * 0.17], [Math.PI / 2, 0, 0], 0.03, 0.009, 0x8e1634, 3, 10); }
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) bag.box('metal', 0.085, 0.085, 0.085, [s * hw / 2, hh - 0.07, z * hd / 2], [0, 0, 0], 0xe0ac45, { bevel: 0.022 });
    bag.box('metal', 0.075, 0.09, 0.03, [s * 0.22, hh - 0.08, hd / 2 + 0.028], [0, 0, 0], 0xf4c662);
  }
  bag.tube('wood', [[-0.12, 0.06, hd / 2 + 0.03], [-0.08, 0.02, hd / 2 + 0.09], [0.08, 0.02, hd / 2 + 0.09], [0.12, 0.06, hd / 2 + 0.03]], 0.022, 0x2a140c, 12, 6);
  // lid, standing open behind
  bag.base.multiply(trs([0, hh - 0.04, -hd / 2 - 0.02], [-0.3, 0, 0]));
  const lh = 0.66;
  bag.box('wood', hw + 0.04, lh, 0.05, [0, lh / 2, -0.02], [0, 0, 0], leather, { edge: lEdge });
  bag.box('stone', hw - 0.1, lh - 0.1, 0.02, [0, lh / 2, 0.01], [0, 0, 0], velvet, { bevel: 0.008 });
  for (let i = 0; i < 6; i++) {
    const a = V2[i], b = V2[(i + 1) % 6];
    bag.rod('gloss', [a.x * 0.85, lh / 2 + a.y * 0.85, 0.025], [b.x * 0.85, lh / 2 + b.y * 0.85, 0.025], 0.008, 0.008, 0xc22c52, 4);
  }
  for (const s of [-1, 1]) for (const y of [0.03, lh - 0.03]) bag.box('metal', 0.08, 0.08, 0.07, [s * hw / 2, y, -0.02], [0, 0, 0], 0xe0ac45, { bevel: 0.022 });
  bag.base = null;
  bag.build(group);

  // lanterns: one instanced mesh, pivoting from the string
  const L = new Bag(41);
  L.lathe('glow', [[0.05, -0.36], [0.105, -0.33], [0.15, -0.26], [0.165, -0.205], [0.15, -0.15], [0.105, -0.085], [0.055, -0.06]], 12, [0, 0, 0], 0xffffff,
    { colors: (i) => [0xc8c8c8, 0xf0f0f0, 0xffffff, 0xffffff, 0xf0f0f0, 0xd0d0d0][i], wave: (a) => 1 + 0.035 * Math.cos(a * 9) });
  for (const [r, y] of [[0.135, -0.285], [0.168, -0.21], [0.135, -0.135]]) L.torus('glow', [0, y, 0], [Math.PI / 2, 0, 0], r, 0.004, 0xa89880, 3, 12);
  for (const y of [-0.375, -0.05]) L.lathe('glow', [[0, 0], [0.066, 0], [0.066, 0.028], [0, 0.028]], 8, [0, y, 0], 0x3a2a1c);
  L.rod('glow', [0, -0.03, 0], [0, 0.01, 0], 0.006, 0.006, 0x3a2a1c, 4);
  L.rod('glow', [0, -0.46, 0], [0, -0.375, 0], 0.028, 0.006, 0xc8702c, 6);
  const N = hangs.length;
  const lanterns = new THREE.InstancedMesh(L.mesh('glow').geometry, lib().mat.glow, N);
  lanterns.frustumCulled = false; group.add(lanterns);
  const hues = hangs.map((_, i) => new THREE.Color(i === 1 ? 0xff8f6b : i === 4 ? 0x9fe3c4 : i === 7 ? 0xff9ec4 : i === 9 ? 0xaecdff : 0xffe9a3));

  // glows: camera-facing points plus pools of light on the boards
  const gp = new Float32Array(N * 3), gc = new Float32Array(N * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  const glowTex = (() => { const t = lib().atlas.clone(); t.repeat.set(0.46, 0.46); t.offset.set(0.52, 0.52); return t; })();
  const points = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex, size: 1.25, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 }));
  points.frustumCulled = false; points.renderOrder = 4; group.add(points);
  const pool = new Bag(43);
  hangs.forEach((p, i) => {
    const g = setUV(new THREE.PlaneGeometry(1.3, 1.3), GLOW_UV); g.rotateX(-Math.PI / 2);
    const x = p[0] * 0.86, z = cz + (p[2] - cz) * 0.86;
    pool.add('shade', g, trs([x, H + 0.018 + i * 0.0004, z]), hues[i], 0);
  });
  const poolMat = new THREE.MeshBasicMaterial({ map: lib().atlas, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.1 });
  const pools = pool.mesh('shade'); pools.material = poolMat; pools.renderOrder = 3; group.add(pools);

  let k = 0, t = 0;
  function apply() {
    for (let i = 0; i < N; i++) {
      const wave = Math.sin(t * 2.6 - i * 0.62);
      const swing = (0.035 + k * 0.3) * wave + 0.02 * Math.sin(t * 1.1 + i * 2);
      const p = hangs[i];
      _q.setFromEuler(_e.set(k * 0.12 * Math.cos(t * 2.6 - i * 0.62), i * 0.7, swing));
      _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(1, 1, 1));
      lanterns.setMatrixAt(i, _m);
      const bright = 0.7 + k * (0.3 + 0.12 * wave);
      _c.copy(hues[i]).multiplyScalar(Math.min(1, bright));
      lanterns.setColorAt(i, _c);
      _p.set(0, -0.21, 0).applyQuaternion(_q);
      gp.set([p[0] + _p.x, p[1] + _p.y, p[2] + _p.z], i * 3);
      gc.set([hues[i].r, hues[i].g * 0.92, hues[i].b * 0.85], i * 3);
    }
    lanterns.instanceMatrix.needsUpdate = true; lanterns.instanceColor.needsUpdate = true;
    pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true;
    points.material.opacity = 0.28 + k * 0.42;
    points.material.size = 1.1 + k * 0.5;
    poolMat.opacity = 0.1 + k * 0.2;
  }
  apply();
  return { group, update(dt, time) { t = time; apply(); }, setDone(v) { k = clamp01(v); apply(); } };
}

// ---------------------------------------------------------------- hire tag

let tagGeo = null;
// Manila tag on a loop of string, about 0.12 tall below its hang point (the origin).
export function ticketTag() {
  if (!tagGeo) {
    const bag = new Bag(47);
    const w = 0.066, top = -0.035, bot = -0.155, cut = 0.018;
    const s = new THREE.Shape([[-w / 2, bot], [w / 2, bot], [w / 2, top - cut], [w / 2 - cut, top], [-w / 2 + cut, top], [-w / 2, top - cut]].map((p) => new THREE.Vector2(...p)));
    const hy = top - 0.018;
    s.holes.push(new THREE.Path().absarc(0, hy, 0.0065, 0, TAU, true));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1, curveSegments: 10 });
    const P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      if (Math.abs(N.getZ(i)) > 0.5) U.setXY(i, ((P.getX(i) + w / 2) / w) * 0.5, (P.getY(i) - bot) / (top - bot));
      else U.setXY(i, 0.02, 0.99);
    }
    bag.add('tag', g, trs([0, 0, -0.0015]), 0xffffff, 0);
    for (const z of [0.0028, -0.0028]) bag.torus('tag', [0, hy, z], [0, 0, 0], 0.0095, 0.0028, 0xc8562f, 4, 16);
    bag.tube('tag', [[0, hy - 0.006, 0.004], [-0.01, hy + 0.012, 0.004], [-0.013, -0.012, 0.001], [0, 0, 0], [0.013, -0.012, -0.001], [0.01, hy + 0.012, -0.004], [0, hy - 0.006, -0.004]], 0.0017, 0x8a5a2c, 28, 4, true);
    const m = bag.mesh('tag');
    tagGeo = m.geometry;
    // the tag sits high above ground in use; undo the near-ground shading
    const C = tagGeo.attributes.color;
    for (let i = 0; i < C.count; i++) C.setXYZ(i, C.getX(i) / 0.76, C.getY(i) / 0.76, C.getZ(i) / 0.76);
  }
  const mesh = new THREE.Mesh(tagGeo, lib().mat.tag);
  mesh.name = 'ticketTag';
  return mesh;
}

// ---------------------------------------------------------------- roadside scatter

// One merged mesh of `count` crates, pots or posts, strewn either side of a road running
// toward -Z: |x| 2.2..5, z 0..-30. Move or scale the mesh to taste. rand() -> [0, 1).
export function buildScatter(kind, count, rand = rng({ crate: 1, pot: 2, post: 3 }[kind])) {
  const bag = new Bag(53);
  for (let i = 0; i < count; i++) {
    const x = (i % 2 ? 1 : -1) * (2.2 + rand() * 2.8), z = -((i + rand()) / count) * 30, ry = rand() * TAU, s = 0.8 + rand() * 0.4;
    if (kind === 'crate') {
      crate(bag, [x, 0, z], ry, 0.55 * s, 0.38 * s, 0.42 * s, [0xb98a50, 0x2f8a78, 0xc8563a][Math.floor(rand() * 3)]);
      bag.shadow(x, z, 0.9 * s);
    } else if (kind === 'pot') {
      const col = [0x13707a, 0xc0492e, 0xe0a832, 0x2d5fa8, 0xe9e0c8][Math.floor(rand() * 5)];
      bag.lathe('gloss', [[0, 0], [0.14, 0], [0.24, 0.16], [0.23, 0.3], [0.14, 0.4], [0.18, 0.46], [0.14, 0.45], [0, 0.4]], 14, [x, 0, z], col,
        { colors: (j) => (j === 4 || j === 5 ? 0x6b3b22 : col) }, [0, ry, 0], [s, s, s]);
      bag.shadow(x, z, 0.7 * s);
    } else {
      const lean = (rand() - 0.5) * 0.16;
      bag.base = trs([x, 0, z], [lean, ry, lean], [s, s, s]);
      bag.box('wood', 0.13, 0.9, 0.13, [0, 0.45, 0], [0, 0, 0], 0x9a7048, { edge: 0xd9b47e, bevel: 0.025 });
      bag.box('gloss', 0.138, 0.13, 0.138, [0, 0.76, 0], [0, 0, 0], rand() < 0.5 ? 0xf1e4c2 : 0xc8321f, { edge: 0x3a2a20 });
      bag.ball('metal', [0, 0.92, 0], 0.045, 0xd9a748);
      bag.base = null;
      bag.shadow(x, z, 0.45 * s);
    }
  }
  // fold every material into the wood one so each kind is a single draw call
  const solid = new Bag(1);
  let shade = null;
  for (const key in bag.parts) {
    if (key === 'shade') shade = bag.geometry(key);
    else solid.parts[key] = bag.parts[key];
  }
  const mesh = solid.mesh('wood');
  mesh.name = 'scatter-' + kind;
  if (shade) mesh.add(new THREE.Mesh(shade, lib().mat.shade));
  return mesh;
}
