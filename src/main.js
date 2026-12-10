import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource-variable/inter'
import './style.css'
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { createWatch } from './watch/watch.js'
import { createBackdrop, createRocks, createDust } from './world/backdrop.js'
import { createRibbons } from './world/ribbons.js'
import { createTunnel, TUNNEL } from './world/tunnel.js'
import { createWordmark } from './world/wordmark.js'
import { createPost } from './core/post.js'
import { createAudio } from './core/audio.js'
import { detectTier, createGovernor } from './core/quality.js'
import { clamp, lerp, smooth, smoother, range, win, easeInOut } from './lib/util.js'

// ---------------------------------------------------------------- chapters
const CH = [
  { id: 'hero', a: 0, b: 0.09, n: '1.', t: 'The Hero', s: 'A luxury watch floats in a dark studio.', l: 'Forty millimetres of gold, sapphire and steel. Scroll, and we take it apart.', spec: '214 COMPONENTS · ASSEMBLED BY ONE HAND' },
  { id: 'explosion', a: 0.09, b: 0.22, n: '2.', t: 'Explosion', s: 'The watch disassembles into hundreds of parts.', l: 'Crystal, bezel, hands, dial, bridges, wheels and screws, each one finished before it is ever seen.', spec: 'TOLERANCES OF TWO THOUSANDTHS OF A MILLIMETRE' },
  { id: 'gears', a: 0.22, b: 0.345, n: '3.', t: 'The Gear World', s: 'Explore the intricate gear system.', l: 'The mainspring barrel feeds the centre, third and fourth wheels: a gear train that divides stored energy into seconds.', spec: 'GEAR TRAIN · 84 · 80 · 75 · 70 TEETH' },
  { id: 'escapement', a: 0.345, b: 0.47, n: '4.', t: 'The Escapement', s: 'Discover the mechanism that keeps time.', l: 'A pallet fork locks and releases the escape wheel one tooth at a time. Every release is the tick you hear.', spec: 'LEVER ESCAPEMENT · 15 CLUB TEETH · SLOWED 6×' },
  { id: 'balance', a: 0.47, b: 0.595, n: '5.', t: 'The Balance Wheel', s: 'Witness the heartbeat of the watch.', l: 'A blued hairspring breathes in and out, swinging the balance back and forth four times every second.', spec: '28 800 VIBRATIONS PER HOUR · 4 HZ' },
  { id: 'inner', a: 0.595, b: 0.735, n: '6.', t: 'The Inner World', s: 'Travel through the mechanical universe.', l: 'Past the jewels and wheels, a tunnel of moving metal, all of it turning toward one light.', spec: '21 RUBY JEWELS · ZERO BATTERIES' },
  { id: 'reassembly', a: 0.735, b: 0.85, n: '7.', t: 'Reassembly', s: 'Watch the magic happen again.', l: 'Every part returns to the place it was made for.', spec: 'EACH PART FINDS ITS HOME' },
  { id: 'final', a: 0.85, b: 0.935, n: '8.', t: 'The Final Touch', s: 'A masterpiece comes together.', l: 'The crystal settles, the crown turns, and the seconds start to sweep again.', spec: 'SHOWING YOUR LOCAL TIME' },
  { id: 'ending', a: 0.935, b: 1.0001, n: '9.', t: 'The Ending', s: 'Time, built by hand.', l: '', spec: '' },
]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('gl')
const Q = detectTier()
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
document.documentElement.dataset.tier = Q.name
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dprMax))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 0.9
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.01, 400)
const post = createPost(renderer, scene, camera, Q)
let viewW = innerWidth, viewH = innerHeight
const governor = createGovernor(Q, (d) => { renderer.setPixelRatio(d); post.composer.setPixelRatio(d); post.setSize(viewW, viewH) })

const loaderBar = document.querySelector('#loader .lbar i')
const setLoad = (f) => (loaderBar.style.width = f * 100 + '%')
setLoad(0.1)

// studio environment: real photographed studio HDRI (Poly Haven, CC0) for true reflections
{
  const pm = new THREE.PMREMGenerator(renderer)
  try {
    const hdr = await new HDRLoader().loadAsync(import.meta.env.BASE_URL + `hdr/studio_${Q.name === 'high' ? '2k' : '1k'}.hdr`)
    hdr.mapping = THREE.EquirectangularReflectionMapping
    scene.environment = pm.fromEquirectangular(hdr).texture
    hdr.dispose()
  } catch (e) {
    const env = new THREE.Scene(); env.background = new THREE.Color(0x020203)
    const box = (w, h, pos, col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m) }
    box(7, 3.5, [-5, 6, 4], 0xffe2bc, 1.3); box(1.4, 10, [7, 0, -1], 0xbcd2ff, 0.9)
    scene.environment = pm.fromScene(env, 0.025).texture
  }
  scene.environmentIntensity = 0.75
  scene.environmentRotation.set(0, 2.2, 0)
}
const key = new THREE.DirectionalLight(0xffe6c8, 1.6); key.position.set(-4, 6, 5); scene.add(key)
const rim = new THREE.DirectionalLight(0xffd9b0, 1.1); rim.position.set(5, 1, -4); scene.add(rim)
const fill = new THREE.HemisphereLight(0x3a3026, 0x0a0806, 0.35); scene.add(fill)
// work lights: follow the camera so exploded parts and close-ups are always lit
const camKey = new THREE.SpotLight(0xfff0dc, 0, 30, 0.6, 0.7, 1.2); scene.add(camKey, camKey.target)
const camRim = new THREE.PointLight(0xffd2a0, 0, 12, 1.4); scene.add(camRim)

const backdrop = createBackdrop(Q); scene.add(backdrop.mesh)
const rocks = createRocks(Q); scene.add(rocks.group)
const dust = createDust(Q.dust); scene.add(dust.points)
const ribbons = createRibbons(); scene.add(ribbons.group)
const tunnel = createTunnel(Q); scene.add(tunnel.group, ...tunnel.lights)
setLoad(0.35)

const watch = await createWatch(Q)
scene.add(watch.root)
const wordmark = await createWordmark('DK CREATION'); scene.add(wordmark.mesh)
setLoad(0.7)

const audio = createAudio()
const realStart = performance.now()
watch.onTick = (n) => {
  const c = chapterAt(P)
  const vol = { hero: 0.35, explosion: 0.2, gears: 0.45, escapement: 1, balance: 0.9, inner: 0, reassembly: 0.25, final: 0.5, ending: 0.35 }[c.id] ?? 0.3
  audio.tick(n, vol, c.id === 'escapement' || c.id === 'balance')
}

// ---------------------------------------------------------------- UI
const capWrap = document.getElementById('captions'), rail = document.getElementById('rail')
const caps = CH.map((c, i) => {
  const d = document.createElement('div'); d.className = 'cap' + (i === 0 ? ' first' : i === 8 ? ' last' : '')
  d.innerHTML = `<span class="n">${c.n}</span><h2>${c.t}</h2><p class="s">${c.s}</p>${c.l ? `<p class="l">${c.l}</p>` : ''}`
  capWrap.appendChild(d)
  const b = document.createElement('button'); b.innerHTML = `<span class="t">${c.t}</span><span class="r">${ROMAN[i]}</span><span class="d"></span>`
  b.onclick = () => goTo(c.a + (c.b - c.a) * (i === 0 ? 0 : i === 8 ? 0.9 : 0.42))
  rail.appendChild(b)
  return d
})
const railBtns = [...rail.children]
for (const sel of ['#hero-title h1', '#end-title h1']) { const h = document.querySelector(sel); h.innerHTML = [...h.textContent].map((ch, i) => `<span style="transition-delay:${i * 0.09}s">${ch}</span>`).join('') }
const heroT = document.getElementById('hero-title'), endT = document.getElementById('end-title')
const spec = document.getElementById('spec'), specTxt = spec.querySelector('.txt')
const counter = document.getElementById('counter'), counterB = counter.querySelector('b')
const cue = document.getElementById('cue'), hint = document.getElementById('hint'), flashEl = document.getElementById('flash')
const soundBtn = document.getElementById('sound')
soundBtn.onclick = () => { const on = audio.toggle(); soundBtn.setAttribute('aria-pressed', on); soundBtn.querySelector('.lbl').textContent = on ? 'SOUND ON' : 'SOUND OFF' }
document.getElementById('replay').onclick = () => goTo(0, true)
document.querySelector('.brand').onclick = (e) => { e.preventDefault(); goTo(0, true) }

// ---------------------------------------------------------------- scroll
const params = new URLSearchParams(location.search)
const LOCK = params.has('p') ? +params.get('p') : null
let P = LOCK ?? 0, PT = P
const maxScroll = () => document.documentElement.scrollHeight - innerHeight
function goTo(p, smoothScroll = true) { window.scrollTo({ top: p * maxScroll(), behavior: smoothScroll ? 'smooth' : 'instant' }) }
addEventListener('scroll', () => { if (LOCK === null) PT = clamp(scrollY / maxScroll()) }, { passive: true })
window.__tick = { go(p) { P = PT = p; window.scrollTo(0, p * maxScroll()) }, get p() { return P }, watch, camera }
const chapterAt = (p) => CH.find((c) => p >= c.a && p < c.b) || CH[CH.length - 1]

// pointer: parallax + hero drag
const mouse = new THREE.Vector2(), mouseS = new THREE.Vector2()
let drag = null, yaw = 0, yawV = 0
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || reduceMotion) return
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  if (drag) { yawV = (e.clientX - drag.x) * 0.006; yaw += yawV; drag.x = e.clientX }
})
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && (P < 0.1 || P > 0.85)) { drag = { x: e.clientX }; canvas.classList.add('drag') } })
addEventListener('pointerup', () => { drag = null; canvas.classList.remove('drag') })

// ---------------------------------------------------------------- director
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const heroX = () => (camera.aspect > 1.15 ? 1.05 : 0)
const heroY = () => (camera.aspect > 1.15 ? 0.05 : -0.45)
const TAU = Math.PI * 2
const ROOT = [
  { p: 0, pos: () => V(heroX(), heroY(), 0), rot: [-0.2, -0.42, 0.06] },
  { p: 0.08, pos: () => V(heroX() * 0.6, heroY() + 0.1, 0), rot: [-0.24, -0.6, 0.06] },
  { p: 0.2, pos: () => V(-0.35, -0.1, 0), rot: [-0.5, -1.1, 0.12] },
  { p: 0.6, pos: () => V(-0.35, -0.1, 0), rot: [-0.45, -0.85, 0.08] },
  { p: 0.745, pos: () => V(0, 0.05, 0), rot: [-0.55, -1.0, 0.1] },
  { p: 0.85, pos: () => V(0, 0.15, 0), rot: [-0.18, TAU - 0.5, 0.04] },
  { p: 0.93, pos: () => V(0, 0.15, 0), rot: [-0.1, TAU - 0.18, 0.0] },
  { p: 0.965, pos: () => V(heroX(), heroY(), 0), rot: [-0.2, TAU - 0.42, 0.06] },
  { p: 1.0, pos: () => V(heroX(), heroY(), 0), rot: [-0.2, TAU - 0.42, 0.06] },
]
function rootPose(p) {
  let i = 0; while (i < ROOT.length - 2 && p > ROOT[i + 1].p) i++
  const A = ROOT[i], B = ROOT[i + 1], t = easeInOut(range(p, A.p, B.p))
  return { pos: A.pos().lerp(B.pos(), t), rot: A.rot.map((v, k) => lerp(v, B.rot[k], t)) }
}

const tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), n: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3() }
const wp = (name) => watch.worldPos(name, new THREE.Vector3())
function frame() {
  const q = watch.root.quaternion
  return { n: V(0, 0, 1).applyQuaternion(q), side: V(1, 0, 0).applyQuaternion(q), up: V(0, 1, 0).applyQuaternion(q) }
}
const tunnelAt = (s) => TUNNEL.origin.clone().add(V(0, 0, 4 - s * (tunnel.length + 1)))

// shot keys: each returns { pos, look, fov, ap }
const SHOTS = [
  { wide: true, p: 0.0, f: () => ({ pos: V(0, 0.3, 7.6), look: V(heroX() * 0.55, heroY() * 0.6, 0), fov: 32, ap: 0.0012 }) },
  { wide: true, p: 0.085, f: () => ({ pos: V(0.4, 0.5, 8.4), look: V(heroX() * 0.4, 0, 0), fov: 32, ap: 0.0012 }) },
  { wide: true, p: 0.2, f: () => { const c = watch.root.localToWorld(V(0.3, 0.15, 1.15)); return { pos: c.clone().add(V(-0.6, 0.9, 10.5)), look: c, fov: 34, ap: 0.0015 } } },
  { wide: true, p: 0.215, f: () => { const c = watch.root.localToWorld(V(0.3, 0.15, 1.15)); return { pos: c.clone().add(V(-0.8, 0.8, 9.6)), look: c, fov: 34, ap: 0.002 } } },
  { p: 0.25, f: () => { const T = wp('barrel'), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.62).addScaledVector(side, -0.45).addScaledVector(up, 0.32), look: T, fov: 32, ap: 0.012 } } },
  { p: 0.29, f: () => { const T = wp('third'), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.42).addScaledVector(side, -0.35).addScaledVector(up, -0.1), look: T, fov: 32, ap: 0.014 } } },
  { p: 0.33, f: () => { const T = wp('fourth'), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.36).addScaledVector(side, 0.28).addScaledVector(up, 0.12), look: T, fov: 32, ap: 0.015 } } },
  { p: 0.375, f: () => { const T = wp('escape').lerp(wp('fork'), 0.5), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.34).addScaledVector(side, 0.16).addScaledVector(up, -0.06), look: T, fov: 30, ap: 0.016 } } },
  { p: 0.44, f: () => { const T = wp('escape').lerp(wp('fork'), 0.4), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.26).addScaledVector(side, -0.14).addScaledVector(up, 0.08), look: T, fov: 30, ap: 0.018 } } },
  { p: 0.5, f: () => { const T = wp('balance'), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.42).addScaledVector(side, 0.3).addScaledVector(up, 0.1), look: T, fov: 30, ap: 0.015 } } },
  { p: 0.555, f: () => { const T = wp('balance'), { n, side, up } = frame(); return { pos: T.clone().addScaledVector(n, 0.4).addScaledVector(side, -0.28).addScaledVector(up, -0.06), look: T, fov: 30, ap: 0.016 } } },
  { p: 0.594, f: () => { const T = wp('balance'), { n } = frame(); return { pos: T.clone().addScaledVector(n, 0.035), look: T.clone().addScaledVector(n, -0.2), fov: 22, ap: 0.0 } } },
  { p: 0.597, cut: true, f: () => ({ pos: tunnelAt(0), look: tunnelAt(0.2), fov: 55, ap: 0 }) },
  { p: 0.733, f: () => ({ pos: tunnelAt(1), look: tunnelAt(1.2), fov: 70, ap: 0 }) },
  { wide: true, p: 0.736, cut: true, f: () => ({ pos: V(1.0, 1.2, 10.5), look: V(0, 0.1, 0.5), fov: 34, ap: 0.0015 }) },
  { wide: true, p: 0.85, f: () => ({ pos: V(0.6, 0.35, 6.4), look: V(0, 0.1, 0), fov: 32, ap: 0.002 }) },
  { wide: true, p: 0.925, f: () => ({ pos: V(0.15, 0.25, 4.9), look: V(0, 0.12, 0), fov: 30, ap: 0.0025 }) },
  { wide: true, p: 0.968, f: () => ({ pos: V(0, 0.3, 7.6), look: V(heroX() * 0.55, heroY() * 0.6, 0), fov: 32, ap: 0.0012 }) },
  { wide: true, p: 1.0, f: () => ({ pos: V(0, 0.3, 7.6), look: V(heroX() * 0.55, heroY() * 0.6, 0), fov: 32, ap: 0.0012 }) },
]
const fit = () => (camera.aspect < 1 ? Math.min(1.75, Math.max(1, 0.62 / camera.aspect)) : camera.aspect < 1.3 ? 1.12 : 1)
function shot(p) {
  const s = rawShot(p), k = fit() * (s.wide ? 1 : 1)
  if (s.wide && k !== 1) s.pos.sub(s.look).multiplyScalar(k).add(s.look)
  return s
}
function rawShot(p) {
  let i = 0; while (i < SHOTS.length - 2 && p > SHOTS[i + 1].p) i++
  const A = SHOTS[i], B = SHOTS[i + 1]
  const a = A.f()
  a.wide = !!A.wide
  if (B.cut) return a // hold until the cut
  const b = B.f(), t = easeInOut(range(p, A.p, B.p))
  return { pos: a.pos.lerp(b.pos, t), look: a.look.lerp(b.look, t), fov: lerp(a.fov, b.fov, t), ap: lerp(a.ap, b.ap, t), wide: !!(A.wide && B.wide) || (A.wide && t < 0.5) || (B.wide && t >= 0.5) }
}
const bump = (p, c, w) => Math.max(0, 1 - Math.abs(p - c) / w)

// ---------------------------------------------------------------- loop
let t = 0, lastChapter = null, lastNow = performance.now()
const styleCache = new WeakMap()
const css = (el, prop, v) => { let c = styleCache.get(el); if (!c) styleCache.set(el, (c = {})); if (c[prop] !== v) { c[prop] = v; el.style[prop] = v } }
const op = (el, v) => css(el, 'opacity', v < 0.002 ? '0' : v > 0.998 ? '1' : v.toFixed(3))
function tick(now) {
  requestAnimationFrame(tick)
  now ??= performance.now()
  const rawDt = (now - lastNow) / 1000; lastNow = now
  const dt = Math.min(Math.max(rawDt, 0), 0.05); t += dt
  governor.sample(rawDt)
  if (LOCK === null) P += (PT - P) * (1 - Math.exp(-dt * 3.2))
  const p = P, c = chapterAt(p)

  // watch root pose
  if (!drag) { yawV *= 0.92; yaw += yawV; yaw *= 0.985 }
  const rp = rootPose(p)
  const bob = Math.sin(t * 0.8) * 0.04 * (1 - win(p, 0.2, 0.24, 0.72, 0.76))
  watch.root.position.copy(rp.pos).add(V(0, bob, 0))
  watch.root.rotation.set(rp.rot[0] + Math.sin(t * 0.5) * 0.02, rp.rot[1] + yaw + Math.sin(t * 0.33) * 0.03, rp.rot[2])

  const E = smoother(range(p, 0.095, 0.205)) * (1 - smoother(range(p, 0.745, 0.845)))
  const inMacro = win(p, 0.22, 0.24, 0.58, 0.6)
  const timeScale = c.id === 'escapement' ? 0.16 : c.id === 'balance' ? 0.12 : 1
  watch.update(E, dt, { timeScale, boost: c.id === 'gears' ? 1.2 : 0.1, now: new Date(), t })
  watch.root.updateMatrixWorld(true)

  // camera
  const s = shot(p)
  const dist = s.pos.distanceTo(s.look)
  mouseS.lerp(mouse, 1 - Math.exp(-dt * 3))
  const right = V(1, 0, 0).applyQuaternion(camera.quaternion), up = V(0, 1, 0).applyQuaternion(camera.quaternion)
  const par = dist * 0.035
  camera.position.copy(s.pos).addScaledVector(right, mouseS.x * par).addScaledVector(up, mouseS.y * par * 0.6)
  camera.fov = s.fov; camera.updateProjectionMatrix()
  camera.up.set(0, 1, 0)
  camera.lookAt(s.look)
  const inTunnel = p > 0.596 && p < 0.734
  if (inTunnel) camera.rotateZ(Math.sin(t * 0.25) * 0.2 + range(p, 0.6, 0.73) * 1.2)

  // world visibility
  watch.root.visible = !inTunnel
  tunnel.group.visible = p > 0.585 && p < 0.745
  rocks.group.visible = !inTunnel && (p < 0.26 || p > 0.74)
  dust.points.visible = !inTunnel
  tunnel.setActive(inTunnel)
  if (tunnel.group.visible) tunnel.update(t, dt, camera.position.z - TUNNEL.origin.z)
  rocks.update(t, dt)
  rocks.group.position.y = camera.aspect < 1 ? -0.75 : camera.aspect < 1.3 ? -0.35 : 0
  // signature behind the watch
  {
    const wo = Math.max(1 - smooth(range(p, 0.1, 0.17)), smooth(range(p, 0.9, 0.96))) * (inTunnel ? 0 : 1)
    wordmark.mesh.visible = wo > 0.002
    if (wordmark.mesh.visible) {
      const rp0 = watch.root.position, d = camera.position.distanceTo(V(rp0.x, rp0.y, -3.4))
      const visW = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
      wordmark.mesh.position.set(camera.aspect < 1 ? 0 : rp0.x, rp0.y + (camera.aspect < 1 ? 1.75 : 1.7), -3.4)
      wordmark.mesh.scale.setScalar(Math.min(0.78, (visW * 0.9) / 8.4))
      wordmark.mesh.quaternion.copy(camera.quaternion)
      wordmark.mat.opacity = wo * 0.5
    }
  }
  backdrop.mesh.position.copy(camera.position)
  backdrop.mat.uniforms.uTime.value = t
  backdrop.mat.uniforms.uWarm.value = win(p, 0.84, 0.9, 1, 1.1) * 0.8 + win(p, 0.2, 0.25, 0.55, 0.6) * 0.3
  backdrop.mat.uniforms.uBright.value = inTunnel ? 0.15 : 1 - inMacro * 0.55
  dust.mat.uniforms.uTime.value = t
  dust.mat.uniforms.uPx.value = renderer.getPixelRatio()
  dust.mat.uniforms.uOpacity.value = 1 - inMacro * 0.4
  ribbons.group.position.copy(watch.root.position)
  ribbons.update(t, win(p, 0.83, 0.88, 0.995, 1.2) * (p > 0.93 ? 0.22 : 0.35))
  key.intensity = 1.6 + win(p, 0.85, 0.9, 1, 1.1) * 0.3
  {
    // work lights: strongest while the watch is open
    const open = win(p, 0.1, 0.16, 0.8, 0.86)
    const camRight = V(1, 0, 0).applyQuaternion(camera.quaternion), camUp = V(0, 1, 0).applyQuaternion(camera.quaternion)
    camKey.position.copy(camera.position).addScaledVector(camRight, -dist * 0.35).addScaledVector(camUp, dist * 0.45)
    camKey.target.position.copy(s.look)
    camKey.distance = dist * 4; camKey.intensity = inTunnel ? 0 : open * (inMacro > 0.5 ? 1.6 : 9) * Math.max(1, dist * 0.35)
    camRim.position.copy(s.look).addScaledVector(camRight, dist * 0.6).addScaledVector(camUp, dist * 0.25).add(V(0, 0, -dist * 0.5))
    camRim.distance = dist * 3; camRim.intensity = inTunnel ? 0 : open * (inMacro > 0.5 ? 1.2 : 5) * Math.max(1, dist * 0.3)
  }
  scene.environmentIntensity = inTunnel ? 0.55 : 0.75 - inMacro * 0.15

  // post
  const flash = bump(p, 0.5955, 0.008) + bump(p, 0.7345, 0.007)
  post.set({ focus: dist, aperture: s.ap, maxblur: inMacro > 0.5 ? 0.014 : 0.008, bloom: inTunnel ? 0.4 : 0.05 * (1 - inMacro * 0.7), flash: Math.min(1, flash * 1.4), t })
  op(flashEl, Math.min(reduceMotion ? 0.5 : 1, flash * 1.2))

  // audio
  audio.setPad(1)
  if (c !== lastChapter) { if (lastChapter && (c.id === 'inner' || c.id === 'explosion' || c.id === 'reassembly')) audio.whoosh(); lastChapter = c }

  // UI
  CH.forEach((ch, i) => {
    const fadeIn = i === 0 ? -1 : ch.a + 0.012, fadeOut = i === 8 ? 2 : ch.b - 0.012
    const o = i === 0 ? 1 - smooth(range(p, 0.07, 0.088)) : i === 8 ? smooth(range(p, ch.a, ch.a + 0.02)) : win(p, ch.a, fadeIn, fadeOut, ch.b)
    op(caps[i], o)
    css(caps[i], 'transform', `translate3d(0,${((1 - o) * 14).toFixed(1)}px,0)`)
    css(caps[i], 'visibility', o > 0.001 ? 'visible' : 'hidden')
    railBtns[i].classList.toggle('on', ch === c)
  })
  const ht = 1 - smooth(range(p, 0.035, 0.06))
  op(heroT, ht); heroT.classList.toggle('on', ht > 0.5)
  const et = smooth(range(p, 0.955, 0.985)); op(endT, et); endT.classList.toggle('on', et > 0.3)
  css(endT, 'pointerEvents', et > 0.5 ? 'auto' : 'none')
  op(cue, 1 - smooth(range(p, 0.005, 0.025)))
  op(hint, Q.touch ? 0 : (p < 0.06 ? 1 - smooth(range(p, 0.03, 0.06)) : 0) * 0.9)
  const so = c.spec ? win(p, c.a, c.a + 0.015, c.b - 0.015, c.b) : 0
  if (specTxt.textContent !== c.spec) specTxt.textContent = c.spec
  op(spec, c.id === 'hero' ? 1 - smooth(range(p, 0.07, 0.088)) : so)
  op(counter, win(p, 0.48, 0.495, 0.575, 0.59))
  { const v = Math.floor((now - realStart) / 125).toLocaleString('en-US'); if (counterB.textContent !== v) counterB.textContent = v }

  post.composer.render(dt)
}

// mobile browsers resize on every URL-bar show/hide: ignore small height-only changes
function onResize() {
  const w = innerWidth, h = innerHeight
  if (Q.touch && w === viewW && Math.abs(h - viewH) < 160) return
  viewW = w; viewH = h
  camera.aspect = w / h; camera.updateProjectionMatrix()
  renderer.setSize(w, h); post.setSize(w, h)
}
addEventListener('resize', onResize)
addEventListener('orientationchange', () => setTimeout(() => { viewW = -1; onResize() }, 250))

// warm up shaders then reveal
if (LOCK !== null) requestAnimationFrame(() => goTo(LOCK, false))
{
  const hidden = []
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
  tunnel.setActive(false)
  try { await renderer.compileAsync(scene, camera) } catch {}
  post.composer.render(0.016) // warm the post chain
  hidden.forEach((o) => (o.visible = false))
}
setLoad(1)
requestAnimationFrame(() => tick())
setTimeout(() => document.getElementById('loader').classList.add('done'), 500)
