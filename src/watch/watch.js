import * as THREE from 'three'
import { gearGeometry, pinionGeometry, plateGeometry, bridgeOutline } from './gearGeo.js'
import { getMaterials } from './materials.js'
import { makeDial, APERTURE } from './dial.js'
import { rng, clamp, smoother } from '../lib/util.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// bake a group's direct mesh children into one mesh per material (fewer draw calls)
function flatten(obj, base = new THREE.Matrix4()) {
  const out = []
  obj.updateMatrix()
  const walk = (o, m) => {
    for (const c of o.children) {
      c.updateMatrix()
      const cm = m.clone().multiply(c.matrix)
      if (c.isMesh && !c.isInstancedMesh) out.push({ geo: c.geometry, mat: c.material, m: cm })
      else if (!c.isInstancedMesh) walk(c, cm)
    }
  }
  if (obj.isMesh) out.push({ geo: obj.geometry, mat: obj.material, m: base.clone() })
  else walk(obj, base)
  return out
}
function mergeList(list) {
  const byMat = new Map()
  for (const it of list) { if (!byMat.has(it.mat)) byMat.set(it.mat, []); byMat.get(it.mat).push(it) }
  const res = []
  for (const [mat, items] of byMat) {
    const geos = items.map(({ geo, m }) => {
      let g = geo.index ? geo.toNonIndexed() : geo.clone()
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      g.clearGroups()
      return g.applyMatrix4(m)
    })
    res.push({ geo: geos.length > 1 ? mergeGeometries(geos, false) : geos[0], mat })
  }
  return res
}
function compact(group) {
  // only merges plain meshes; keeps instanced meshes as they are
  const keep = group.children.filter((c) => c.isInstancedMesh)
  const merged = mergeList(flatten(group))
  group.clear()
  for (const { geo, mat } of merged) group.add(new THREE.Mesh(geo, mat))
  for (const k of keep) group.add(k)
  return group
}

const V2 = (x, y) => new THREE.Vector2(x, y)
const TAU = Math.PI * 2

// movement layout (watch-local, face = +Z)
export const L = {
  C: V2(0, 0), barrel: V2(-0.228, 0.272), third: V2(0.287, 0.104), fourth: V2(0.349, -0.128),
  escape: V2(0.167, -0.233), balance: V2(APERTURE.x, APERTURE.y),
}
L.fork = L.escape.clone().lerp(L.balance, 0.42)

function lathe(profile, seg = 160) {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => V2(r, z)), seg)
  g.rotateX(Math.PI / 2)
  return g
}

function strapGeometry(sign, M) {
  // centreline in (y,z)
  const pts = [[1.12, -0.07], [1.5, -0.1], [1.9, -0.26], [2.22, -0.62], [2.38, -1.08], [2.36, -1.55]]
    .map(([y, z]) => new THREE.Vector3(0, y * sign, z))
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const N = 90, ring = 12, pos = [], uv = [], idx = [], H = 0.034
  const len = curve.getLength()
  const sec = []
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * TAU
    const cx = Math.cos(a), cy = Math.sin(a)
    sec.push([Math.sign(cx) * Math.pow(Math.abs(cx), 0.25), Math.sign(cy) * Math.pow(Math.abs(cy), 0.35)])
  }
  const frames = []
  for (let i = 0; i <= N; i++) {
    const s = i / N, p = curve.getPointAt(s), t = curve.getTangentAt(s)
    const n = new THREE.Vector3(0, -t.z, t.y).normalize().multiplyScalar(sign) // outward (front) normal
    const w = 0.25 - s * 0.05
    frames.push({ p, n, w })
    for (let k = 0; k < ring; k++) {
      const [sx, sy] = sec[k]
      pos.push(p.x + sx * w, p.y + n.y * sy * H, p.z + n.z * sy * H)
      uv.push(k / ring, s * len * 0.7)
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < ring; k++) {
    const a = i * ring + k, b = i * ring + ((k + 1) % ring), c = a + ring, d = b + ring
    if (sign > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  const strap = new THREE.Mesh(g, M.leather)
  // stitching
  const st = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.026, 0.008), M.stitch, 2 * 60)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  let n = 0
  for (let i = 0; i < 60; i++) {
    const s = 0.02 + (i / 60) * 0.95, p = curve.getPointAt(s), t = curve.getTangentAt(s)
    const nn = new THREE.Vector3(0, -t.z, t.y).normalize().multiplyScalar(sign)
    const w = (0.25 - s * 0.05) - 0.035
    q.setFromUnitVectors(up, t)
    for (const sx of [-1, 1]) { m4.compose(new THREE.Vector3(sx * w, p.y + nn.y * H * 0.95, p.z + nn.z * H * 0.95), q, new THREE.Vector3(1, 1, 1)); st.setMatrixAt(n++, m4) }
  }
  const grp = new THREE.Group(); grp.add(strap, st)
  return grp
}

function lugGeometry(sign) {
  let pts = [[0.78, -0.13], [1.1, -0.15], [1.22, -0.12], [1.25, -0.06], [1.18, 0.03], [1.02, 0.075], [0.84, 0.07]]
  pts = pts.map(([u, v]) => V2(u * sign, v)); if (sign < 0) pts.reverse()
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.13, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 12 })
  g.translate(0, 0, -0.065)
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1))
  return g
}

function handGeometry(kind) {
  const s = new THREE.Shape()
  if (kind === 'hour') { s.moveTo(0, -0.1); s.lineTo(0.042, 0.04); s.lineTo(0, 0.48); s.lineTo(-0.042, 0.04) }
  else if (kind === 'minute') { s.moveTo(0, -0.12); s.lineTo(0.032, 0.05); s.lineTo(0, 0.74); s.lineTo(-0.032, 0.05) }
  else { s.moveTo(-0.005, -0.2); s.lineTo(0.005, -0.2); s.lineTo(0.0035, 0.8); s.lineTo(-0.0035, 0.8) }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.004, bevelSize: kind === 'seconds' ? 0.001 : 0.012, bevelSegments: 2 })
  if (kind !== 'seconds') {
    // dauphine ridge: pull centre line up
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (p.getZ(i) > 0.004) p.setZ(i, p.getZ(i) + 0.012 * (1 - Math.min(1, Math.abs(x) / 0.04))) }
    g.computeVertexNormals()
  }
  return g
}

function jewel(M, r = 0.02) {
  const g = new THREE.Group()
  const chaton = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, r * 0.45, 12, 40), M.goldPolish)
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, r * 0.7, 32).rotateX(Math.PI / 2), M.ruby)
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.25, r * 0.8, 12).rotateX(Math.PI / 2), M.steelPolish)
  stone.position.z = r * 0.1; hole.position.z = r * 0.12
  g.add(chaton, stone, hole)
  return g
}

function screw(M, r = 0.022, blued = true) {
  const g = new THREE.Group()
  const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, r * 0.7, 28).rotateX(Math.PI / 2), blued ? M.blued : M.steelPolish)
  const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 2.1, r * 0.28, r * 0.5), new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 0.6 }))
  slot.position.z = r * 0.25
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, r * 2.2, 12).rotateX(Math.PI / 2), M.steelPolish)
  shank.position.z = -r * 1.3
  g.add(head, slot, shank)
  return g
}

export async function createWatch(Q = {}) {
  const M = getMaterials(Q)
  const root = new THREE.Group()          // positioned by director
  const parts = []                         // exploding parts
  const spin = {}                          // animated sub-objects
  const anchors = {}
  const R = rng(42)

  const add = (obj, { pos = [0, 0, 0], rot = [0, 0, 0], off = [0, 0, 0], tilt = 0.3, delay = R(), name = null, spinZ = 0 } = {}) => {
    const holder = new THREE.Group()
    if (obj.isGroup && obj.children.length > 1) compact(obj)
    holder.position.set(...pos); holder.rotation.set(...rot); holder.add(obj)
    root.add(holder)
    const o = new THREE.Vector3(...off)
    // stream diagonally so the cloud reads in 3/4 view
    o.x += o.z * 0.22; o.y += o.z * 0.1
    const rr = new THREE.Vector3((R() - 0.5) * tilt, (R() - 0.5) * tilt, (R() - 0.5) * tilt * 2 + spinZ)
    const part = { holder, p0: holder.position.clone(), r0: holder.rotation.clone(), off: o, rr, delay, seed: R() * 100 }
    parts.push(part)
    if (name) anchors[name] = holder
    return holder
  }

  // ---- case -------------------------------------------------------------
  const caseMid = new THREE.Mesh(lathe([[0.9, -0.16], [0.985, -0.16], [1.02, -0.13], [1.035, -0.05], [1.03, 0.04], [1.0, 0.1], [0.9, 0.1], [0.9, -0.16]]), M.caseGold)
  const lugs = new THREE.Group()
  for (const sy of [1, -1]) for (const sx of [1, -1]) { const l = new THREE.Mesh(lugGeometry(sy), M.caseGold); l.position.x = sx * 0.56; lugs.add(l) }
  // spring bars
  for (const sy of [1, -1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 12).rotateZ(Math.PI / 2), M.steelPolish); b.position.set(0, sy * 1.14, -0.06); lugs.add(b) }
  const caseGrp = new THREE.Group(); caseGrp.add(caseMid, lugs)
  add(caseGrp, { off: [0, 0, -0.25], tilt: 0.12, delay: 0.05, name: 'case' })

  const back = new THREE.Mesh(lathe([[0.0, -0.205], [0.55, -0.205], [0.86, -0.195], [0.95, -0.165], [0.95, -0.155], [0.0, -0.155]]), M.caseGold)
  add(back, { off: [0, 0, -1.5], tilt: 0.4, delay: 0.1 })

  const bezel = new THREE.Mesh(lathe([[0.86, 0.098], [1.0, 0.098], [1.005, 0.13], [0.97, 0.165], [0.91, 0.172], [0.865, 0.155], [0.86, 0.098]]), M.caseGold)
  add(bezel, { off: [0, 0, 2.45], tilt: 0.5, delay: 0.15, name: 'bezel' })

  const crystal = new THREE.Mesh(lathe([[0, 0.205], [0.45, 0.2], [0.75, 0.185], [0.875, 0.165], [0.875, 0.15], [0.75, 0.168], [0.45, 0.183], [0, 0.188]], 96), M.crystal)
  add(crystal, { off: [0, 0, 3.0], tilt: 0.6, delay: 0.0, name: 'crystal' })

  // crown
  const crown = new THREE.Group()
  const cg = new THREE.CylinderGeometry(0.085, 0.085, 0.11, 36, 1)
  { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.06 * Math.max(0, Math.cos(a * 18)); const r = Math.hypot(p.getX(i), p.getZ(i)); if (r > 0.08) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } } cg.computeVertexNormals() }
  const cm = new THREE.Mesh(cg, M.caseGold); cm.rotation.z = Math.PI / 2; cm.position.x = 0.07
  const cstem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16), M.goldPolish); cstem.rotation.z = Math.PI / 2
  const cjewel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 12), M.ruby); cjewel.position.x = 0.13; cjewel.scale.x = 0.5
  crown.add(cm, cstem, cjewel)
  add(crown, { pos: [1.06, 0, -0.03], off: [1.3, 0.1, 0.3], tilt: 0.6, delay: 0.2 })

  // straps
  add(strapGeometry(1, M), { off: [0, 1.4, -0.6], tilt: 0.25, delay: 0.25 })
  add(strapGeometry(-1, M), { off: [0, -1.4, -0.6], tilt: 0.25, delay: 0.25 })

  // ---- dial + hands ------------------------------------------------------
  const dial = await makeDial(0.9, Q.tex || 2048)
  add(dial, { pos: [0, 0, 0.06], off: [0, 0, 1.55], tilt: 0.35, delay: 0.3, name: 'dial' })
  const aRing = new THREE.Mesh(new THREE.TorusGeometry(APERTURE.r + 0.008, 0.014, 16, 96), M.goldPolish)
  add(aRing, { pos: [APERTURE.x, APERTURE.y, 0.07], off: [0.1, -0.2, 1.75], tilt: 0.5, delay: 0.32 })

  const hands = {}
  const handDefs = [['hour', 0.08, 1.95], ['minute', 0.092, 2.1], ['seconds', 0.104, 2.25]]
  for (const [k, z, oz] of handDefs) {
    const sp = new THREE.Group(); sp.add(new THREE.Mesh(handGeometry(k), k === 'seconds' ? M.blued : M.goldPolish))
    if (k === 'seconds') { const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 24).rotateX(Math.PI / 2), M.blued); cw.position.y = -0.16; sp.add(cw) }
    hands[k] = sp
    add(sp, { pos: [0, 0, z], off: [0, 0, oz], tilt: 0.4, delay: 0.35 + R() * 0.1 })
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.02, 32).rotateX(Math.PI / 2), M.goldPolish)
  add(cap, { pos: [0, 0, 0.112], off: [0, 0, 2.4], tilt: 0.8, delay: 0.4 })

  // ---- movement -----------------------------------------------------------
  const plate = new THREE.Mesh(plateGeometry(new THREE.Path().absarc(0, 0, 0.9, 0, TAU).getPoints(160), [
    { x: L.balance.x, y: L.balance.y, r: 0.12 }, { x: -0.55, y: -0.4, r: 0.07 }, { x: 0.55, y: 0.45, r: 0.06 },
  ], 0.03, 0.006), M.plate)
  add(plate, { pos: [0, 0, -0.11], off: [0, 0, -0.75], tilt: 0.15, delay: 0.5, name: 'plate' })

  const wheel = (name, at, opts, z, pinion, color = 'gold', extraOff = [0, 0, 0]) => {
    const sp = new THREE.Group()
    sp.add(new THREE.Mesh(gearGeometry(opts), M[color]))
    const arbor = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 12).rotateX(Math.PI / 2), M.steelPolish)
    sp.add(arbor)
    if (pinion) { const pm = new THREE.Mesh(pinionGeometry(pinion), M.steelPolish); pm.position.z = -0.03; sp.add(pm) }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(opts.r * 0.16, opts.r * 0.2, 0.012, 32).rotateX(Math.PI / 2), M.goldPolish)
    hub.position.z = opts.thick * 0.6; sp.add(hub)
    spin[name] = sp
    return add(sp, { pos: [at.x, at.y, z], off: [extraOff[0], extraOff[1], 0.35 + extraOff[2]], tilt: 0.18, delay: 0.55 + R() * 0.15, name })
  }
  // barrel: drum with toothed rim + engraved cover
  {
    const sp = new THREE.Group()
    sp.add(new THREE.Mesh(gearGeometry({ teeth: 84, r: 0.3, spokes: 0, thick: 0.05, hole: 0 }), M.gold))
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.006, 96).rotateX(Math.PI / 2), M.steel); cover.position.z = 0.027; sp.add(cover)
    for (let i = 0; i < 3; i++) { const rr = new THREE.Mesh(new THREE.TorusGeometry(0.08 + i * 0.07, 0.003, 6, 96), M.steelPolish); rr.position.z = 0.03; sp.add(rr) }
    const sq = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), M.steelPolish); sq.position.z = 0.035; sp.add(sq)
    spin.barrel = sp
    add(sp, { pos: [L.barrel.x, L.barrel.y, -0.06], off: [-0.25, 0.2, 0.35], tilt: 0.2, delay: 0.6, name: 'barrel' })
  }
  wheel('center', L.C, { teeth: 80, r: 0.26, spokes: 4, thick: 0.018 }, -0.045, { leaves: 10, r: 0.055, length: 0.05 })
  wheel('third', L.third, { teeth: 75, r: 0.2, spokes: 5, thick: 0.016 }, -0.07, { leaves: 10, r: 0.045, length: 0.05 }, 'gold', [0.08, 0.05, -0.05])
  wheel('fourth', L.fourth, { teeth: 70, r: 0.18, spokes: 5, thick: 0.016 }, -0.045, { leaves: 8, r: 0.04, length: 0.05 }, 'gold', [0.12, -0.04, 0.03])
  wheel('escape', L.escape, { teeth: 15, r: 0.1, spokes: 5, thick: 0.014, profile: 'club', depth: 0.03, rim: 0.012, hub: 0.022, spokeW: 0.009 }, -0.03, { leaves: 7, r: 0.03, length: 0.04 }, 'steelPolish', [0.05, -0.05, 0.08])

  // pallet fork (lever) – local frame: pivot at origin
  {
    const sp = new THREE.Group()
    const toE = L.escape.clone().sub(L.fork), dE = toE.length(), aE = Math.atan2(toE.y, toE.x)
    const toB = L.balance.clone().sub(L.fork), aB = Math.atan2(toB.y, toB.x), dB = toB.length()
    const ePt = (da) => V2(toE.x + Math.cos(aE + Math.PI + da) * 0.098, toE.y + Math.sin(aE + Math.PI + da) * 0.098)
    const pIn = ePt(0.62), pOut = ePt(-0.62)
    const arms = plateGeometry(bridgeOutline([{ x: pIn.x, y: pIn.y, w: 0.011 }, { x: 0, y: 0, w: 0.02 }, { x: pOut.x, y: pOut.y, w: 0.011 }]), [], 0.012, 0.002)
    const lever = plateGeometry(bridgeOutline([{ x: 0, y: 0, w: 0.012 }, { x: Math.cos(aB) * dB * 0.55, y: Math.sin(aB) * dB * 0.55, w: 0.008 }, { x: Math.cos(aB) * dB * 0.78, y: Math.sin(aB) * dB * 0.78, w: 0.014 }]), [], 0.012, 0.002)
    sp.add(new THREE.Mesh(arms, M.steelPolish), new THREE.Mesh(lever, M.steelPolish))
    for (const p of [pIn, pOut]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.016), M.ruby); st.position.set(p.x, p.y, 0.002); st.rotation.z = Math.atan2(p.y, p.x); sp.add(st) }
    const piv = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 10).rotateX(Math.PI / 2), M.steelPolish); sp.add(piv)
    spin.fork = sp
    add(sp, { pos: [L.fork.x, L.fork.y, -0.02], off: [0.05, -0.12, 0.62], tilt: 0.15, delay: 0.62, name: 'fork' })
  }

  // balance wheel + hairspring
  {
    const sp = new THREE.Group()
    sp.add(new THREE.Mesh(gearGeometry({ teeth: 120, r: 0.19, profile: 'flat', depth: 0.012, spokes: 3, rim: 0.026, hub: 0.03, spokeW: 0.018, thick: 0.022 }), M.gold))
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, s = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 14), i % 4 === 0 ? M.blued : M.goldPolish)
      s.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0); s.rotation.z = a - Math.PI / 2; sp.add(s)
    }
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 12).rotateX(Math.PI / 2), M.steelPolish); sp.add(staff)
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 32).rotateX(Math.PI / 2), M.steelPolish); roller.position.z = -0.02; sp.add(roller)
    const rp = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.02), M.ruby); rp.position.set(0, -0.03, -0.022); sp.add(rp)
    spin.balance = sp
    // hairspring (doesn't spin rigidly: breathes)
    const pts = []
    for (let i = 0; i <= 900; i++) { const t = i / 900, a = t * 11 * TAU, r = 0.025 + t * 0.105; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)) }
    const hs = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Q.hairSeg || 1400, 0.0018, 5), M.blued)
    hs.position.z = 0.022
    spin.hairspring = hs
    const holder = add(sp, { pos: [L.balance.x, L.balance.y, 0.012], off: [0, -0.15, 1.0], tilt: 0.12, delay: 0.7, name: 'balance' })
    holder.add(hs)
  }

  // bridges
  const bridges = [
    { nodes: [{ x: L.barrel.x, y: L.barrel.y, w: 0.2 }, { x: -0.55, y: 0.58, w: 0.12 }], z: -0.005, off: [-0.4, 0.4, 0.75] },
    { nodes: [{ x: 0, y: 0.02, w: 0.07 }, { x: L.third.x, y: L.third.y, w: 0.065 }, { x: L.fourth.x + 0.02, y: L.fourth.y, w: 0.06 }, { x: 0.7, y: -0.32, w: 0.075 }], z: -0.0, off: [0.35, 0.2, 0.82] },
    { nodes: [{ x: L.escape.x, y: L.escape.y, w: 0.05 }, { x: L.fork.x + 0.05, y: L.fork.y + 0.02, w: 0.04 }, { x: 0.45, y: -0.55, w: 0.06 }], z: 0.002, off: [0.3, -0.3, 0.9] },
  ]
  bridges.forEach((b, i) => {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(plateGeometry(bridgeOutline(b.nodes), [], 0.02, 0.006), M.steel))
    for (const n of b.nodes) { const j = jewel(M, 0.016); j.position.set(n.x, n.y, 0.017); g.add(j) }
    const last = b.nodes[b.nodes.length - 1]
    const s = screw(M, 0.024); s.position.set(last.x, last.y, 0.02); g.add(s)
    add(g, { pos: [0, 0, b.z], off: b.off, tilt: 0.25, delay: 0.5 + i * 0.05, name: 'bridge' + i })
  })
  // balance cock
  {
    const g = new THREE.Group()
    const ns = [{ x: L.balance.x, y: L.balance.y, w: 0.055 }, { x: -0.25, y: -0.62, w: 0.05 }, { x: -0.5, y: -0.6, w: 0.08 }]
    g.add(new THREE.Mesh(plateGeometry(bridgeOutline(ns), [], 0.016, 0.005), M.gold))
    const j = jewel(M, 0.02); j.position.set(L.balance.x, L.balance.y, 0.014); g.add(j)
    const s = screw(M, 0.026); s.position.set(-0.5, -0.6, 0.016); g.add(s)
    add(g, { pos: [0, 0, 0.042], off: [-0.25, -0.35, 1.25], tilt: 0.35, delay: 0.75, name: 'cock' })
  }

  // ---- debris: hundreds of micro parts (instanced: ~12 draw calls) -------
  const smallGears = [0.035, 0.05, 0.07, 0.09].map((r, i) => gearGeometry({ teeth: 12 + i * 8, r, spokes: i > 1 ? 4 : 0, thick: 0.01, bevel: false }))
  const protos = [
    ...smallGears.map((g) => mergeList([{ geo: g, mat: M.gold, m: new THREE.Matrix4() }])),
    ...smallGears.slice(0, 2).map((g) => mergeList([{ geo: g, mat: M.steelPolish, m: new THREE.Matrix4() }])),
    mergeList(flatten(screw(M, 0.016, true))), mergeList(flatten(screw(M, 0.016, false))),
    mergeList(flatten(jewel(M, 0.014))),
    mergeList([{ geo: new THREE.TorusGeometry(0.045, 0.003, 6, 40), mat: M.steelPolish, m: new THREE.Matrix4() }]),
    mergeList([{ geo: new THREE.CylinderGeometry(0.004, 0.004, 0.13, 8), mat: M.steelPolish, m: new THREE.Matrix4() }]),
  ]
  const debrisCount = Q.debris ?? 170
  const debris = [], perProto = protos.map(() => [])
  for (let i = 0; i < debrisCount; i++) {
    const k = R(), pi = k < 0.42 ? (R() * 6) | 0 : k < 0.66 ? 6 + (R() > 0.4 ? 0 : 1) : k < 0.8 ? 8 : k < 0.9 ? 9 : 10
    const a = R() * TAU, r = R() * 0.75, dist = 0.6 + R() * 2.2
    const d = {
      pi, idx: perProto[pi].length, sc: pi >= 6 ? 0.7 + R() * 0.7 : 1,
      p0: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -0.09 + R() * 0.07),
      off: new THREE.Vector3(Math.cos(a) * dist, Math.sin(a) * dist * 0.8, (R() - 0.35) * 3.4),
      rr: new THREE.Vector3((R() - 0.5) * 3, (R() - 0.5) * 3, (R() - 0.5) * 6), delay: R(), seed: R() * 100,
    }
    d.off.x += d.off.z * 0.22; d.off.y += d.off.z * 0.1
    perProto[pi].push(d); debris.push(d)
  }
  const debrisGroup = new THREE.Group(); root.add(debrisGroup)
  const debrisMeshes = protos.map((list, pi) => list.map(({ geo, mat }) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, perProto[pi].length))
    im.count = perProto[pi].length; im.frustumCulled = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    debrisGroup.add(im); return im
  }))
  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), de = new THREE.Euler(), dpv = new THREE.Vector3(), dsv = new THREE.Vector3()
  const updateDebris = (E, t) => {
    for (const d of debris) {
      const e = smoother(clamp(E * 1.45 - d.delay * 0.45)), fl = e * 0.035
      dpv.set(d.p0.x + d.off.x * e + Math.sin(t * 0.6 + d.seed) * fl, d.p0.y + d.off.y * e + Math.cos(t * 0.5 + d.seed * 1.3) * fl, d.p0.z + d.off.z * e)
      dq.setFromEuler(de.set(d.rr.x * e + t * 0.2 * e, d.rr.y * e, d.rr.z * e))
      dm.compose(dpv, dq, dsv.setScalar(d.sc))
      for (const im of debrisMeshes[d.pi]) im.setMatrixAt(d.idx, dm)
    }
    for (const l of debrisMeshes) for (const im of l) im.instanceMatrix.needsUpdate = true
  }
  debrisGroup.visible = false

  // ---- mechanism state ----------------------------------------------------
  const sim = { phase: 0, esc: 0, escT: 0, fork: 0, forkT: 0.18, boost: 0, drive: 0, ticks: 0, lastSign: 1 }
  const API = {
    root, parts, anchors, spin, hands, sim,
    onTick: null,
    explode: 0,
    update(E, dt, { timeScale = 1, boost = 0, now = new Date(), t = 0 } = {}) {
      // explosion
      const moving = E > 0 || this.explode > 0
      this.explode = E
      debrisGroup.visible = E > 0.0005
      if (moving) updateDebris(E, t)
      if (moving) for (const p of parts) {
        const e = smoother(clamp(E * 1.45 - p.delay * 0.45))
        const fl = e * 0.035
        p.holder.position.set(
          p.p0.x + p.off.x * e + Math.sin(t * 0.6 + p.seed) * fl,
          p.p0.y + p.off.y * e + Math.cos(t * 0.5 + p.seed * 1.3) * fl,
          p.p0.z + p.off.z * e,
        )
        p.holder.rotation.set(p.r0.x + p.rr.x * e, p.r0.y + p.rr.y * e, p.r0.z + p.rr.z * e)
      }
      // balance / escapement
      const sdt = Math.min(dt, 0.05) * timeScale
      sim.phase += TAU * 4 * sdt
      const s = Math.sin(sim.phase)
      const sign = s >= 0 ? 1 : -1
      if (sign !== sim.lastSign) {
        sim.lastSign = sign; sim.ticks++
        sim.escT -= TAU / 30; sim.forkT = -sim.forkT
        this.onTick && this.onTick(sim.ticks)
      }
      const k = 1 - Math.exp(-sdt * 55)
      sim.esc += (sim.escT - sim.esc) * k
      sim.fork += (sim.forkT - sim.fork) * k
      sim.drive = sim.esc - (sim.boost += boost * dt)
      const bal = Math.sin(sim.phase) * 3.6
      spin.balance.rotation.z = bal
      spin.hairspring.rotation.z = bal * 0.5
      spin.hairspring.scale.setScalar(1 + Math.sin(sim.phase) * 0.035)
      spin.escape.rotation.z = sim.drive
      spin.fork.rotation.z = sim.fork
      spin.fourth.rotation.z = -sim.drive * 0.32
      spin.third.rotation.z = sim.drive * 0.11
      spin.center.rotation.z = -sim.drive * 0.035
      spin.barrel.rotation.z = sim.drive * 0.008
      // hands – local time
      const sec = now.getSeconds() + Math.floor(now.getMilliseconds() / 125) / 8
      const min = now.getMinutes() + sec / 60, hr = (now.getHours() % 12) + min / 60
      hands.seconds.rotation.z = -sec / 60 * TAU
      hands.minute.rotation.z = -min / 60 * TAU
      hands.hour.rotation.z = -hr / 12 * TAU
    },
    worldPos(name, out = new THREE.Vector3()) { return anchors[name].getWorldPosition(out) },
    worldNormal(name, out = new THREE.Vector3()) { const q = new THREE.Quaternion(); anchors[name].getWorldQuaternion(q); return out.set(0, 0, 1).applyQuaternion(q) },
  }
  return API
}
