// Attention, drawn: an arc from each earlier step that had weight to the step it helped to choose.
import * as THREE from '../vendor/three.module.min.js';
const MAX = 220, SEG = 26;
export class Arcs {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let i = 0; i <= SEG; i++) pos.push(-1, i / SEG, 0, 1, i / SEG, 0); for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const mk = n => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
    this.A = mk(4); this.B = mk(4); this.C = mk(3); g.setAttribute('aFrom', this.A); g.setAttribute('aTo', this.B); g.setAttribute('aCol', this.C); g.instanceCount = 0; this.n = 0; this.i = 0;
    this.u = { uNow: { value: 0 }, uWide: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aFrom, aTo; attribute vec3 aCol; uniform float uNow, uWide; varying vec3 vC; varying float vA; varying float vX;
        vec3 at(float t){ vec3 p = mix(aFrom.xyz, aTo.xyz, t); float L = distance(aFrom.xyz, aTo.xyz); p.y += sin(3.14159*t)*(.5 + L*.10); return p; }
        void main(){ float age = uNow - aFrom.w, t = position.y; vec3 p = at(t), q = at(t+.02); vec3 v = normalize(cameraPosition-p), sd = normalize(cross(normalize(q-p), v));
          float dist = distance(cameraPosition,p); float w = (.007 + .034*sqrt(aTo.w))*(1.+dist*.06); p += sd*position.x*w;
          float head = clamp(age*1.9,0.,1.), tail = clamp((age-1.1)*.55,0.,1.);                       // leaves the old print, arrives, thins out
          vA = smoothstep(head+.001, head-.12, t)*smoothstep(tail-.001, tail+.16, t)*step(tail,.999)*(.55+.45*sqrt(aTo.w)); vX = position.x; vC = aCol; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec3 vC; varying float vA; varying float vX; void main(){ if (vA < .01) discard; gl_FragColor = vec4(mix(vC, vec3(1.), .18*(1.-abs(vX))), vA*(1.-vX*vX*.5)); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  add(a, b, c, w, now) { const i = this.i; this.A.array.set([a.x, a.y, a.z, now], i * 4); this.B.array.set([b.x, b.y, b.z, w], i * 4); this.C.array.set([c.r, c.g, c.b], i * 3); this.i = (i + 1) % MAX; this.n = Math.min(MAX, this.n + 1); this.mesh.geometry.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
  update(now, k) { this.u.uNow.value = now; this.u.uWide.value = k; }
}
