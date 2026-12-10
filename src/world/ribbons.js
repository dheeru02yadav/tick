import * as THREE from 'three'
import { rng } from '../lib/util.js'

// glowing light trails that wrap the watch (final touch / ending)
export function createRibbons(n = 9) {
  const grp = new THREE.Group(), mats = [], R = rng(19)
  for (let i = 0; i < n; i++) {
    const pts = [], turns = 1.2 + R() * 0.8, r0 = 1.5 + R() * 1.4, tilt = (R() - 0.5) * 1.2, ph = R() * 6.28, y0 = (R() - 0.5) * 1.6
    for (let k = 0; k <= 160; k++) {
      const t = k / 160, a = ph + t * turns * Math.PI * 2, r = r0 * (1.25 - t * 0.35)
      pts.push(new THREE.Vector3(Math.cos(a) * r, y0 + Math.sin(a * 0.5) * 0.4 + (t - 0.5) * 2.2 * tilt, Math.sin(a) * r * 0.7))
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.006 + R() * 0.01, 6)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uHead: { value: 0 }, uAmt: { value: 0 }, uLen: { value: 0.35 + R() * 0.4 }, uCol: { value: new THREE.Color(R() > 0.25 ? 0xffc77a : 0xa9c4ff) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uHead, uAmt, uLen; uniform vec3 uCol;
        void main(){ float d = uHead - vUv.x; float a = smoothstep(uLen,0.,d) * step(0.,d) ; a *= smoothstep(0.,0.03,d+0.0001);
          gl_FragColor = vec4(uCol * a * uAmt * 2.2, 1.); }`,
    })
    mats.push({ mat, speed: 0.12 + R() * 0.15, off: R() })
    grp.add(new THREE.Mesh(geo, mat))
  }
  return { group: grp, update(t, amt) { grp.visible = amt > 0.001; for (const m of mats) { m.mat.uniforms.uAmt.value = amt; m.mat.uniforms.uHead.value = ((t * m.speed + m.off) % 1.4) } } }
}
