import * as THREE from 'three'
import { fbm, noise3 } from '../lib/noise.js'
import { rng } from '../lib/util.js'

export function createBackdrop(Q = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uWarm: { value: 0 }, uBright: { value: 1 } },
    defines: { OCT: Q.name === 'low' ? 3 : Q.name === 'mid' ? 4 : 6 },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime, uWarm, uBright;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float a=0., s=.5; for(int i=0;i<OCT;i++){ a+=s*n(p); p*=2.07; s*=.5; } return a; }
      void main(){
        vec3 d = normalize(vDir);
        // espresso studio gradient
        vec3 top = vec3(0.030,0.024,0.020), bot = vec3(0.006,0.005,0.005);
        vec3 col = mix(bot, top, smoothstep(-0.4, 0.7, d.y));
        // soft overhead spotlight cone
        float spot = pow(max(0., dot(d, normalize(vec3(0.15,0.55,-1.)))), 5.);
        col += vec3(0.11,0.075,0.045) * spot * (0.8 + uWarm*0.6);
        // slow volumetric rays from above
        vec2 sp = d.xy / max(0.2, -d.z) - vec2(0.2, 1.4);
        float ang = atan(sp.x, -sp.y);
        float rays = fb(vec3(ang*7., uTime*0.04, 0.)) ;
        rays = smoothstep(0.45, 0.85, rays) * smoothstep(3.2, 0.4, length(sp)) * step(d.z, 0.);
        col += vec3(0.07,0.05,0.032) * rays * 0.7;
        // giant engraved guilloche dial behind everything
        if (d.z < -0.05) {
          vec2 uv = d.xy / -d.z - vec2(0.18, 0.12);
          float r = length(uv), a = atan(uv.y, uv.x) + uTime*0.01;
          float ring = 1. - smoothstep(0., 0.012, abs(fract(r*9.) - 0.5) - 0.48);
          float guil = sin(a*72. + sin(r*38.)*2.6) * 0.5 + 0.5;
          guil = smoothstep(0.92, 1., guil) * smoothstep(0.25, 0.4, r) * smoothstep(1.05, 0.95, r);
          float tick = step(0.86, abs(cos(a*30.))) * step(1.12, r) * step(r, 1.2);
          float tick5 = step(0.985, abs(cos(a*6.))) * step(1.1, r) * step(r, 1.27);
          float rim = 1. - smoothstep(0., 0.006, abs(r - 1.3));
          float eng = (ring*0.35*smoothstep(1.4,0.2,r) + guil*0.28 + tick*0.6 + tick5 + rim*0.8) * smoothstep(1.9, 0.6, r);
          col += vec3(0.16,0.11,0.065) * eng * 0.22;
        }
        // grain-free soft vignette toward the floor
        col *= 0.75 + 0.25*smoothstep(-0.6, 0.2, d.y);
        gl_FragColor = vec4(col*uBright, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(150, 64, 32), mat)
  mesh.frustumCulled = false; mesh.renderOrder = -10
  return { mesh, mat }
}

function rockGeometry(seed, detail = 5, rough = 0.35, flatTop = null) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = fbm(v.x * 1.1 + seed, v.y * 1.1, v.z * 1.1, 6)
    const r1 = 1 - Math.abs(noise3(v.x * 2.6 + seed, v.y * 2.6, v.z * 2.6))
    const r2 = 1 - Math.abs(noise3(v.x * 7 + seed, v.y * 7, v.z * 7))
    v.multiplyScalar(1 + n * rough + r1 * r1 * 0.14 + r2 * r2 * r2 * 0.035)
    if (flatTop !== null && v.y > flatTop) v.y = flatTop + (v.y - flatTop) * 0.12 + fbm(v.x * 3 + seed, 0, v.z * 3, 3) * 0.05
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

// realistic basalt: procedural albedo, roughness and micro-bump in the fragment shader (no textures, no seams)
const texL = new THREE.TextureLoader()
let rockTex = null
const getRockTex = () => rockTex || (rockTex = ['dark_rock_diffuse.jpg', 'dark_rock_rough.jpg'].map((n, i) => { const t = texL.load(import.meta.env.BASE_URL + 'tex/' + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (i === 0) t.colorSpace = THREE.SRGBColorSpace; return t }))
function rockMaterial(Q, tint = 1) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 })
  const oct = Q.name === 'low' ? 3 : 5
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = { value: tint }
    const [td, tr] = getRockTex(); sh.uniforms.tRockD = { value: td }; sh.uniforms.tRockR = { value: tr }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockP; varying vec3 vRockN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 rs = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        vRockP = transformed * rs; vRockN = normalize(objectNormal / rs);`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRockP; varying vec3 vRockN; uniform float uTint; uniform sampler2D tRockD, tRockR;
      vec3 triW(){ vec3 w = pow(abs(normalize(vRockN)), vec3(4.)); return w / (w.x+w.y+w.z); }
      vec4 tri(sampler2D t, float k){ vec3 w = triW(); vec3 p = vRockP*k;
        return texture2D(t, p.yz)*w.x + texture2D(t, p.xz)*w.y + texture2D(t, p.xy)*w.z; }
      float rh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float rn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float rf(vec3 p){ float a=0., s=.5; for(int i=0;i<${oct};i++){ a+=s*rn(p); p=p*2.03+vec3(1.7,9.2,3.1); s*=.5; } return a; }
      float rockH(vec3 p){
        float big = rf(p*1.6);
        float strata = sin(p.y*9. + rf(p*2.5)*6.)*.5+.5;
        float crack = 1.-smoothstep(0.,.06, abs(rn(p*5.)-.5));
        return big*.6 + rf(p*9.)*.28 + strata*.12 - crack*.35;
      }
      vec3 rockPerturb(vec3 sp, vec3 sn, vec2 dh, float fd){
        vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
        float det = dot(sx, r1) * fd; vec3 gr = sign(det) * (dh.x*r1 + dh.y*r2);
        return normalize(abs(det)*sn - gr); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float rH = rockH(vRockP);
      float rv = rf(vRockP*.7 + 4.);
      vec3 basalt = mix(vec3(.030,.030,.032), vec3(.085,.080,.075), smoothstep(.25,.75,rv));
      basalt = mix(basalt, vec3(.12,.105,.09), smoothstep(.55,.9,rf(vRockP*3.1))*.5);   // weathered patches
      basalt *= mix(.45, 1.15, smoothstep(.1,.7,rH));                                   // dark crevices
      float speck = step(.985, rh(floor(vRockP*90.)));
      basalt += vec3(.35,.32,.28)*speck*.5;                                             // mica glints
      vec3 scan = tri(tRockD, 0.22).rgb;
      float scanL = dot(scan, vec3(.33));
      diffuseColor.rgb = mix(basalt, scan * 0.22 * mix(.5, 1.1, smoothstep(.1,.7,rH)), 0.75) * uTint;
      rH += scanL * 0.9;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(tri(tRockR, 0.22).r * 1.05 - speck*.5, .35, 1.);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 dh = vec2(dFdx(rH), dFdy(rH)) * 1.6; normal = rockPerturb(-vViewPosition, normal, dh, faceDirection); }`)
  }
  m.customProgramCacheKey = () => 'rock' + oct
  return m
}

export function createRocks(Q = {}) {
  const grp = new THREE.Group()
  const hi = Q.name === 'high', lo = Q.name === 'low'
  const mat = rockMaterial(Q, 1), matHi = rockMaterial(Q, 1.35)
  // ground ledge under the hero (flat-topped mesa)
  const ground = new THREE.Mesh(rockGeometry(3, hi ? 56 : lo ? 26 : 40, 0.42, 0.5), mat)
  ground.scale.set(4.6, 1.1, 2.8); ground.position.set(0.3, -3.55, -0.9)
  grp.add(ground)
  const g2 = new THREE.Mesh(rockGeometry(9, lo ? 18 : 30, 0.6, 0.4), matHi); g2.scale.set(2.4, 1.0, 1.7); g2.position.set(-3.6, -3.3, -2.2); grp.add(g2)
  const g3 = new THREE.Mesh(rockGeometry(13, lo ? 18 : 30, 0.6, 0.45), mat); g3.scale.set(2.8, 1.2, 1.9); g3.position.set(4.3, -3.45, -2.8); grp.add(g3)
  // floating shards
  const R = rng(5), floaters = []
  const geos = [rockGeometry(21, lo ? 4 : 8, 0.6), rockGeometry(33, lo ? 4 : 8, 0.7), rockGeometry(47, lo ? 4 : 8, 0.5)]
  for (let i = 0; i < (lo ? 24 : 46); i++) {
    const m = new THREE.Mesh(geos[i % 3], R() > 0.3 ? mat : matHi)
    const s = 0.04 + Math.pow(R(), 3) * 0.32
    m.scale.set(s, s * (0.6 + R() * 0.6), s * (0.7 + R() * 0.5))
    const a = R() * Math.PI * 2, r = 2.2 + R() * 6
    m.position.set(Math.cos(a) * r, -1 + R() * 4.5, Math.sin(a) * r * 0.6 - 2.5)
    m.rotation.set(R() * 6, R() * 6, R() * 6)
    m.userData.spin = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.25)
    m.userData.bob = R() * 6
    floaters.push(m); grp.add(m)
  }
  return { group: grp, ground, update(t, dt) { for (const f of floaters) { f.rotation.x += f.userData.spin.x * dt; f.rotation.y += f.userData.spin.y * dt; f.position.y += Math.sin(t * 0.4 + f.userData.bob) * 0.0009 } } }
}

export function createDust(count = 1400, spread = 9) {
  count = Math.max(100, count | 0)
  const R = rng(77), pos = new Float32Array(count * 3), seed = new Float32Array(count)
  for (let i = 0; i < count; i++) { pos[i * 3] = (R() - 0.5) * spread * 2; pos[i * 3 + 1] = (R() - 0.5) * spread; pos[i * 3 + 2] = (R() - 0.5) * spread * 1.6; seed[i] = R() }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uPx: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position; p.y += sin(uTime*0.2 + seed*30.)*0.25; p.x += cos(uTime*0.15+seed*20.)*0.2;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = min(uPx * (1.5 + seed*3.5) * (6. / -mv.z), 6. * uPx);
        vA = smoothstep(0.6, 2.5, -mv.z) * (0.35 + 0.65*seed) * (0.6+0.4*sin(uTime*1.7+seed*60.)); }`,
    fragmentShader: `uniform float uOpacity; varying float vA;
      void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,0.,d); gl_FragColor = vec4(vec3(1.,.78,.45)*a*vA*uOpacity, 1.); }`,
  })
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false
  return { points: pts, mat }
}
