import * as THREE from 'three'
import { gearGeometry } from '../watch/gearGeo.js'
import { getMaterials } from '../watch/materials.js'
import { rng } from '../lib/util.js'

export const TUNNEL = { origin: new THREE.Vector3(0, 0, -90), rings: 34, gap: 1.15 }

export function createTunnel(Q = {}) {
  const M = getMaterials(), R = rng(101)
  const grp = new THREE.Group(); grp.position.copy(TUNNEL.origin)
  const geos = [
    gearGeometry({ teeth: 72, r: 0.55, spokes: 5, thick: 0.06 }),
    gearGeometry({ teeth: 48, r: 0.36, spokes: 4, thick: 0.05 }),
    gearGeometry({ teeth: 15, r: 0.28, spokes: 5, thick: 0.05, profile: 'club', depth: 0.08 }),
    gearGeometry({ teeth: 30, r: 0.2, spokes: 0, thick: 0.05 }),
  ]
  const mats = [M.gold, M.steelPolish, M.goldPolish]
  const buckets = new Map()
  const inst = []
  const put = (gi, mi, pos, quat, scale, speed) => {
    const key = gi + ':' + mi; if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push({ pos, quat, scale, speed, ang: R() * 6 })
  }
  const N = (TUNNEL.rings = Q.tunnelRings || 34)
  for (let i = 0; i < N; i++) {
    const z = -i * TUNNEL.gap, k = 9 + (i % 3)
    for (let j = 0; j < k; j++) {
      const a = (j / k) * Math.PI * 2 + i * 0.37, rad = 2.15 + R() * 0.9
      const pos = new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, z + (R() - 0.5) * 0.4)
      const quat = new THREE.Quaternion()
      if (R() < 0.55) quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1))
      else quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0))
      const gi = (R() * 4) | 0
      put(gi, (R() * 3) | 0, pos, quat, 0.7 + R() * 0.9, (R() > 0.5 ? 1 : -1) * (0.2 + R() * 0.6) / (gi === 0 ? 1.6 : 1))
    }
  }
  const dummy = new THREE.Object3D()
  for (const [key, list] of buckets) {
    const [gi, mi] = key.split(':').map(Number)
    const im = new THREE.InstancedMesh(geos[gi], mats[mi], list.length)
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    inst.push({ im, list }); grp.add(im)
  }
  // ring bands + jewels
  const band = new THREE.InstancedMesh(new THREE.TorusGeometry(3.15, 0.045, 10, 140), M.caseGold, N)
  const band2 = new THREE.InstancedMesh(new THREE.TorusGeometry(2.0, 0.018, 8, 140), M.steelPolish, N)
  const jew = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 16, 10), M.ruby, N * 8)
  let jn = 0
  for (let i = 0; i < N; i++) {
    dummy.position.set(0, 0, -i * TUNNEL.gap - 0.5); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix()
    band.setMatrixAt(i, dummy.matrix); band2.setMatrixAt(i, dummy.matrix)
    for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2 + i * 0.2; dummy.position.set(Math.cos(a) * 3.15, Math.sin(a) * 3.15, -i * TUNNEL.gap - 0.5); dummy.updateMatrix(); jew.setMatrixAt(jn++, dummy.matrix) }
  }
  grp.add(band, band2, jew)
  // end light
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(220,200,255,0.9)'); gr.addColorStop(0.4, 'rgba(140,90,255,0.35)'); gr.addColorStop(1, 'rgba(60,20,160,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t })()
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
  glow.scale.setScalar(9); glow.position.z = -N * TUNNEL.gap - 3; grp.add(glow)
  // lights live in the scene (not the hidden group) so the light count never changes -> no shader recompiles
  const vio = new THREE.PointLight(0xa070ff, 0, 30, 1.6); vio.position.copy(TUNNEL.origin).add(new THREE.Vector3(0, 0, -N * TUNNEL.gap))
  const camLight = new THREE.PointLight(0xffc58a, 0, 7, 1.5)

  const spinQ = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1)
  return {
    group: grp, lights: [vio, camLight], length: N * TUNNEL.gap,
    setActive(on) { vio.intensity = on ? 60 : 0; camLight.intensity = on ? 14 : 0 },
    update(t, dt, camLocalZ) {
      for (const { im, list } of inst) {
        for (let i = 0; i < list.length; i++) {
          const it = list[i]; it.ang += it.speed * dt
          spinQ.setFromAxisAngle(zAxis, it.ang)
          dummy.position.copy(it.pos); dummy.quaternion.copy(it.quat).multiply(spinQ); dummy.scale.setScalar(it.scale)
          dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix)
        }
        im.instanceMatrix.needsUpdate = true
      }
      camLight.position.set(0.4, 0.6, camLocalZ - 0.4).add(TUNNEL.origin)
      glow.material.rotation = t * 0.05
    },
  }
}
