// Shared look: a small procedural "sky box" baked to a PMREM so enamel, brass and varnish have something to reflect.
import * as THREE from '../vendor/three.module.min.js';

export function createEnvironment(renderer) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d;
        void main(){
          float h = normalize(d).y;
          vec3 c = mix(vec3(.62,.66,.66), vec3(.30,.42,.55), smoothstep(0.,.9,h));
          c = mix(c, vec3(.30,.29,.20), smoothstep(0.02,-.25,h));
          c += vec3(1.,.95,.85) * smoothstep(.10,.0,abs(h-.03)) * .35;      // bright horizon band
          gl_FragColor = vec4(c,1.);
        }`,
    }));
  s.add(dome);
  // Two long soft windows of light: these are what you read as "gloss" on a curved surface.
  const panel = (w, h, x, y, z, i, col = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(5, 9, -11, 8, 6, 7, 0xfff3dd);
  panel(3, 7, 12, 6, -5, 4, 0xdfeeff);
  panel(10, 2.2, 0, 13, -3, 3);
  const g = new THREE.PMREMGenerator(renderer);
  const rt = g.fromScene(s, 0.02);
  g.dispose();
  return rt.texture;
}

// Lights used with MeshStandard/MeshPhysical materials. The sun direction is shared with the field shaders.
export const SUN = new THREE.Vector3(-0.55, 0.62, -0.42).normalize();
export function addLights(scene) {
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6); sun.position.copy(SUN).multiplyScalar(20);
  const hemi = new THREE.HemisphereLight(0xdfeaf2, 0x6a6a48, 0.75);
  const rim = new THREE.DirectionalLight(0xe8f4ff, 1.1); rim.position.set(6, 5, 8);
  scene.add(sun, hemi, rim);
  return { sun, hemi, rim };
}
