// The country: path, height, regions, palettes and the five trails of footprints.
// Height and flow are written twice, once in JS and once in GLSL, and must stay identical.
import * as THREE from '../vendor/three.module.min.js';

// Distance walked is d = -z. Each region ends where its owner stands.
export const REGIONS = [
  { name: 'rain',   end: 62 },
  { name: 'tea',    end: 122 },
  { name: 'straw',  end: 182 },
  { name: 'water',  end: 250 },
  { name: 'dance',  end: 314 },
  { name: 'open',   end: 1e6 },
];
export const ownerD = i => REGIONS[i].end;
const BLEND0 = 7, BLEND1 = 24;            // palettes cross-fade this far past each owner

// ---------------------------------------------------------------- palettes
// root, body, tip, accent, loose (un-walked straw), sky top, sky low, light, shade
const hex = h => { const c = parseInt(h.slice(1), 16); return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]; };
export const PAL = [
  ['#2c4a1c', '#8fa62a', '#eef08e', '#f7f7f2', '#d6d0b2', '#33495a', '#b7c6c2', '#fff3c4', '#1f3a3a'],
  ['#0f4a35', '#2b8157', '#dfeee0', '#ff7f6a', '#e6e4d6', '#3f8fd0', '#dcedf3', '#ffffff', '#3a6a78'],
  ['#a8650f', '#e7ab25', '#fff0ad', '#2c49a8', '#d8cfae', '#7fc3c9', '#eef4e4', '#fff6d0', '#5b4a7a'],
  ['#0b2a5c', '#1f5aa6', '#a9d4ee', '#c3e04e', '#b4c6d2', '#86b7d6', '#e6eee6', '#ffffff', '#0c2450'],
  ['#0c2320', '#1f4d42', '#6fae8c', '#ffe08a', '#48586a', '#141f45', '#3f5c8c', '#a9c4ff', '#070f22'],
  ['#5d6b58', '#d5dccb', '#ffffff', '#d62a1e', '#e4e6dd', '#86b8e2', '#f3f4ee', '#fffdf2', '#8292a0'],
].map(r => r.map(hex));
const PN = PAL[0].length;
export const palUniform = PAL.flat().map(c => new THREE.Vector3(...c));

export function regionAt(d) {              // -> [index, blend toward index]  (blend from index-1)
  let i = 0; while (i < 5 && d > REGIONS[i].end + BLEND0) i++;
  if (i === 0) return [0, 1];
  const k = THREE.MathUtils.clamp((d - REGIONS[i - 1].end - BLEND0) / (BLEND1 - BLEND0), 0, 1);
  return [i, k];
}
export function palAt(d, slot, out) {
  const [i, k] = regionAt(d), a = PAL[Math.max(0, i - 1)][slot], b = PAL[i][slot];
  const t = i === 0 ? 1 : k;
  return out.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

// ---------------------------------------------------------------- shape of the land
const S = Math.sin, C = Math.cos;
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const pathX = d => 5 * S(d * 0.021) + 2.2 * S(d * 0.053 + 1.0);
export const pathDX = d => 5 * 0.021 * C(d * 0.021) + 2.2 * 0.053 * C(d * 0.053 + 1.0);
export const water = d => sst(190, 200, d) * (1 - sst(256, 268, d));
const tea = d => sst(66, 84, d) * (1 - sst(116, 136, d));
const flatAt = (d, c) => 1 - sst(5, 11, Math.abs(d - c));
export function height(x, z) {
  const d = -z, u = x - pathX(d), a = Math.abs(u);
  const side = sst(5, 46, a);
  let h = 0.42 * S(x * 0.17 + 0.6) * C(z * 0.13) + 0.9 * S(d * 0.045 + 0.4) + 0.35 * S(d * 0.11);
  let hill = side * (5.5 + 3.5 * S(d * 0.034 + (u > 0 ? 1.7 : 0.0)) + 1.6 * S(x * 0.09 + d * 0.05));
  const tw = tea(d);
  if (tw > 0) {                             // tea terraces: soft steps up the hillside
    const q = hill / 1.15 + side * 1.5, f = Math.floor(q), r = q - f;
    hill = hill + (1.15 * (f + sst(0.55, 1.0, r)) - hill) * tw;
  }
  const w = water(d);
  h = (h + hill) * (1 - w) + w * (-0.35 + 5.5 * sst(20, 60, a));
  for (let i = 0; i < 5; i++) if (i !== 3) { const f = flatAt(d, REGIONS[i].end) * (1 - sst(4, 10, a)); if (f > 0) h += (OWNER_Y[i] - h) * f; }
  return h;
}
const OWNER_Y = [0, 0, 0, -0.35, 0];
for (let i = 0; i < 5; i++) if (i !== 3) { const d = REGIONS[i].end; OWNER_Y[i] = 0.9 * S(d * 0.045 + 0.4) + 0.35 * S(d * 0.11); }
export const ownerPos = i => new THREE.Vector3(pathX(REGIONS[i].end), i === 3 ? 0 : OWNER_Y[i], -REGIONS[i].end);
export const heading = d => Math.atan2(-pathDX(d), 1);          // yaw so that forward is -Z rotated onto the path

export const GLSL_WORLD = /* glsl */`
  uniform vec3 uPal[${6 * PN}];
  float sst(float a, float b, float x){ float t = clamp((x-a)/(b-a), 0., 1.); return t*t*(3.-2.*t); }
  float pathX(float d){ return 5.*sin(d*.021) + 2.2*sin(d*.053+1.); }
  float pathDX(float d){ return .105*cos(d*.021) + .1166*cos(d*.053+1.); }
  float waterAt(float d){ return sst(190.,200.,d)*(1.-sst(256.,268.,d)); }
  float teaAt(float d){ return sst(66.,84.,d)*(1.-sst(116.,136.,d)); }
  float height(vec2 p){
    float d = -p.y, u = p.x - pathX(d), a = abs(u), side = sst(5.,46.,a);
    float h = .42*sin(p.x*.17+.6)*cos(p.y*.13) + .9*sin(d*.045+.4) + .35*sin(d*.11);
    float hill = side*(5.5 + 3.5*sin(d*.034 + (u>0. ? 1.7 : 0.)) + 1.6*sin(p.x*.09 + d*.05));
    float tw = teaAt(d), q = hill/1.15 + side*1.5, f = floor(q);
    hill = mix(hill, 1.15*(f + sst(.55,1.,q-f)), tw);
    float w = waterAt(d);
    h = (h+hill)*(1.-w) + w*(-.35 + 5.5*sst(20.,60.,a));
    ${[0, 1, 2, 4].map(i => `{ float k = (1.-sst(5.,11.,abs(d-${REGIONS[i].end}.)))*(1.-sst(4.,10.,a)); h += (${OWNER_Y[i].toFixed(6)}-h)*k; }`).join('\n    ')}
    return h;
  }
  // x: lower region index, y: blend toward the next one
  vec2 regionMix(float d){
    ${[4, 3, 2, 1, 0].map(i => `if (d > ${REGIONS[i].end + BLEND0}.) return vec2(${i}., clamp((d-${REGIONS[i].end + BLEND0}.)/${BLEND1 - BLEND0}.,0.,1.));`).join('\n    ')}
    return vec2(0.,0.);
  }
  vec3 pal(float region, int slot){ return uPal[int(region+.5)*${PN} + slot]; }
  vec3 palMix(float d, int slot){ vec2 r = regionMix(d); return mix(pal(r.x,slot), pal(min(5.,r.x+1.),slot), r.y); }
  float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  // direction in which walked straw is combed (radians, 0 = along -Z)
  float flowAt(vec2 p){ float d = -p.y; return -atan(pathDX(d)) + 1.5*(vnoise(p*.085)-.5) + .7*(vnoise(p*.31+7.)-.5); }
`;

// ---------------------------------------------------------------- the trails
// Each trail is one person's walk. foot, beats since previous print, stride (m), sideways (m), leap?
const P = (foot, beats, stride, lat = 0.27, leap = 0) => ({ foot, beats, stride, lat, leap });
const rep = (n, a) => Array.from({ length: n }, () => a).flat();
export const TRAILS = [
  // Umbrella mender: walks, then skips between puddles.
  [ ...rep(5, [P('L', 1, .95), P('R', 1, .95)]),
    P('B', 1.6, 3.2, .3, 1), P('L', 1.5, 1.0), P('R', 1, 1.0),
    ...rep(3, [P('L', 1.3, 1.15, .32), P('L', .7, .62, .30), P('R', 1.3, 1.15, .32), P('R', .7, .62, .30)]),
    P('B', 1.6, 3.4, .3, 1),
    ...rep(2, [P('L', 1.3, 1.15, .32), P('L', .7, .62, .30), P('R', 1.3, 1.15, .32), P('R', .7, .62, .30)]),
    P('L', 1, 1), P('R', 1, 1), P('B', 1.5, 3.2, .3, 1), P('L', 1.4, 1), P('R', 1, 1) ],
  // Tea seller: small quick steps with a full tray, quick quick slow.
  [ P('L', 1, 1), P('R', 1, 1),
    ...rep(5, [P('L', .75, .66, .2), P('R', .75, .66, .2), P('L', 1.5, 1.05, .24), P('R', .75, .66, .2), P('L', .75, .66, .2), P('R', 1.5, 1.05, .24)]),
    P('B', 1.5, 2.9, .3, 1),
    ...rep(4, [P('L', .75, .66, .2), P('R', .75, .66, .2), P('L', 1.5, 1.05, .24), P('R', .75, .66, .2), P('L', .75, .66, .2), P('R', 1.5, 1.05, .24)]) ],
  // Sweeper: one long dragging step, one short. A limp that swings.
  [ P('L', 1, 1), P('R', 1, 1),
    ...rep(8, [P('L', 1.36, 1.35, .30), P('R', .64, .55, .24)]),
    P('B', 1.5, 3.3, .3, 1),
    ...rep(5, [P('R', 1.36, 1.35, .30), P('L', .64, .55, .24)]),
    ...rep(8, [P('L', 1.36, 1.35, .30), P('R', .64, .55, .24)]) ],
  // Ferryman: wide, slow, rolling. Stone to stone.
  [ P('L', 1.2, 1.1, .34), P('R', 1.2, 1.1, .34), P('L', 1.2, 1.2, .4), P('R', 1.2, 1.2, .4), P('L', 1.2, 1.2, .4),
    ...rep(3, [P('R', 1.3, 1.45, .55), P('L', 1.3, 1.45, .55), P('R', 1.3, 1.45, .55), P('B', 1.7, 3.6, .32, 1), P('L', 1.5, 1.4, .5)]),
    ...rep(3, [P('R', 1.3, 1.45, .55), P('L', 1.3, 1.45, .55)]),
    P('B', 1.7, 3.8, .32, 1), P('R', 1.5, 1.4, .5), P('L', 1.3, 1.4, .5), P('B', 1.7, 3.8, .32, 1),
    P('L', 1.4, 1.35, .45), P('R', 1.3, 1.35, .45), P('L', 1.3, 1.35, .45), P('R', 1.3, 1.35, .45) ],
  // Concertina player: three-three-two, feet that change their mind.
  [ P('L', 1, 1), P('R', 1, 1),
    ...rep(5, [P('L', 1.2, .95, .3), P('R', 1.2, .95, .3), P('R', .8, .5, .42), P('R', 1.2, .8, .22), P('L', 1.2, .95, .3), P('L', .8, .5, .42)]),
    P('B', 1.6, 3.0, .3, 1), P('B', 1.6, 2.4, .3, 1),
    ...rep(4, [P('L', 1.2, .95, .3), P('R', 1.2, .95, .3), P('R', .8, .5, .42), P('R', 1.2, .8, .22), P('L', 1.2, .95, .3), P('L', .8, .5, .42)]),
    P('B', 1.6, 2.8, .3, 1) ],
];

// The way on leads through each place. After the sweeper it goes up three steps and out of the door.
const DOOR = [ { foot: 'L', beats: 1.2, at: 1.02, lat: .16 }, { foot: 'R', beats: 1, at: 1.66, lat: .14 }, { foot: 'B', beats: 1.2, at: 5.6, lat: .3, leap: 1 } ];
const ARRIVE = 2.05;                        // last print is this far short of the owner
export function buildTrail() {
  const out = []; let d = 0;
  TRAILS.forEach((seq, r) => {
    if (r === 3) { for (const p of DOOR) out.push(makePrint(REGIONS[2].end + p.at, { stride: 1, leap: 0, ...p }, r)); d = REGIONS[2].end + 5.6; }
    const goal = REGIONS[r].end - ARRIVE, total = seq.reduce((s, p) => s + p.stride, 0) + 1.0;
    const start = d, k = (goal - start) / total;          // scale strides slightly so that the trail ends at the owner
    [...seq, P('B', 1.2, 1.0, .2, 0)].forEach((p, j, all) => {
      d += p.stride * k;
      const last = j === all.length - 1;
      out.push(makePrint(d, p, r, last));
    });
    d = REGIONS[r].end + 0.9;                              // walk on past the owner's side
  });
  return out;
}
export function makePrint(d, p, r, last = false) {
  const lat = p.foot === 'L' ? -p.lat : p.foot === 'R' ? p.lat : 0;
  const yaw = heading(d), x = pathX(d) + lat * Math.cos(yaw), z = -d - lat * Math.sin(yaw);
  return { d, x, z, y: footY(x, z, d), yaw, foot: p.foot, beats: p.beats, stride: p.stride, lat: p.lat, leap: p.leap, region: r, last };
}
export function footY(x, z, d = -z) {
  let y = water(d) > 0.5 ? 0.1 : Math.max(height(x, z), water(d) > 0 ? -0.02 : -99);
  const a = d - REGIONS[2].end, b = d - REGIONS[4].end, u = Math.abs(x - pathX(d));
  if (a > .87 && a < 2.2 && u < 1) y += a > 1.47 ? .42 : a > 1.17 ? .28 : .14;                // the sweeper's steps
  if (b > -1 && b < 4.2 && u < 2.4) y += .12;                                                 // the dance floor
  return y;
}
