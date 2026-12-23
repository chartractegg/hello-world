// Straw kicked up by a footfall. It lives in world time, so it hangs in the air when you stop.
import * as THREE from '../vendor/three.module.min.js';
import { bladeGeometry } from './field.js';
const MAX = 420;
export class Puffs {
  constructor() {
    const g = bladeGeometry(1), mk = n => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n).fill(-99), n).setUsage(THREE.DynamicDrawUsage);
    this.P = mk(4); this.V = mk(4); this.C = mk(3); g.setAttribute('aP', this.P); g.setAttribute('aV', this.V); g.setAttribute('aC', this.C); g.instanceCount = MAX; this.i = 0; this.u = { uTime: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aP, aV; attribute vec3 aC; uniform float uTime; varying vec3 vC;
        void main(){ float a = uTime - aP.w, life = .75 + .55*fract(aV.w*7.3); if (a < 0. || a > life) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float drag = (1.-exp(-a*2.6))/2.6; vec3 p = aP.xyz + aV.xyz*drag; p.y += -2.6*a*a*.5*.8; p.y = max(p.y, aP.y - .05);
          float s = aV.w*40. + a*(5.+6.*fract(aV.w*3.1)); vec3 d = normalize(vec3(cos(s), sin(s*1.3), sin(s))); vec3 v = normalize(cameraPosition-p), sd = normalize(cross(d,v)+1e-4);
          float len = (.10+.16*fract(aV.w*5.7))*(1.-smoothstep(life*.6,life,a)); vC = aC*(.85+.3*fract(aV.w*11.)); gl_Position = projectionMatrix*viewMatrix*vec4(p + d*len*(position.y-.5) + sd*position.x*.016,1.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC,1.); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  burst(p, n, power, cols, t, dir) { for (let k = 0; k < n; k++) { const i = this.i, a = Math.random() * 6.283, r = Math.random(), c = cols[Math.random() * cols.length | 0], s = power * (.5 + Math.random());
      this.P.array.set([p.x + Math.cos(a) * r * .14, p.y + .05, p.z + Math.sin(a) * r * .14, t], i * 4); this.V.array.set([Math.cos(a) * s * 1.1 + dir.x * .35, s * (1.0 + Math.random() * 1.3), Math.sin(a) * s * 1.1 + dir.z * .35, Math.random()], i * 4); this.C.array.set([c.r, c.g, c.b], i * 3); this.i = (i + 1) % MAX; }
    this.P.needsUpdate = this.V.needsUpdate = this.C.needsUpdate = true; }
  update(t) { this.u.uTime.value = t; }
}
