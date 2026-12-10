import * as THREE from 'three'
import { rng } from '../lib/util.js'

function canvasTex(size, draw, { repeat = 1, color = false } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d'); draw(g, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

// circular graining (soleil) – roughness variation around centre
const sunburst = () => canvasTex(1024, (g, s) => {
  g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, s, s)
  const r = rng(7); g.translate(s / 2, s / 2)
  for (let i = 0; i < 2400; i++) {
    const a = r() * Math.PI * 2, v = 70 + r() * 90 | 0
    g.strokeStyle = `rgba(${v},${v},${v},0.35)`; g.lineWidth = 0.6 + r() * 1.4
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s, Math.sin(a) * s); g.stroke()
  }
  g.fillStyle = '#333'; g.beginPath(); g.arc(0, 0, s * 0.06, 0, 7); g.fill()
})

// côtes de Genève stripes
const cotes = () => canvasTex(512, (g, s) => {
  for (let x = 0; x < s; x++) {
    const ph = (x % 64) / 64, v = 60 + Math.pow(Math.sin(ph * Math.PI), 0.6) * 110
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, s)
  }
  g.globalAlpha = 0.08; const r = rng(3)
  for (let i = 0; i < 4000; i++) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(r() * s, r() * s, 1, 6 + r() * 30) }
}, { repeat: 3 })

// perlage – overlapping circular grained spots
const perlage = () => canvasTex(1024, (g, s) => {
  g.fillStyle = '#777'; g.fillRect(0, 0, s, s)
  const step = 34
  for (let y = -step; y < s + step; y += step * 0.8) for (let x = -step; x < s + step; x += step * 0.8) {
    const gr = g.createRadialGradient(x, y, 0, x, y, step * 0.75)
    gr.addColorStop(0, '#4a4a4a'); gr.addColorStop(0.55, '#9a9a9a'); gr.addColorStop(0.75, '#5c5c5c'); gr.addColorStop(1, '#7a7a7a')
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, step * 0.75, 0, 7); g.fill()
  }
}, { repeat: 2.5 })

// alligator leather scales – bump
const croc = () => canvasTex(1024, (g, s) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, s, s)
  const r = rng(11), rows = 14
  for (let j = 0; j < rows; j++) {
    const h = s / rows, cols = 5 + (r() * 2 | 0), w = s / cols
    for (let i = 0; i < cols; i++) {
      const x = i * w + 6, y = j * h + 6, ww = w - 12 + r() * 4, hh = h - 12
      const gr = g.createRadialGradient(x + ww / 2, y + hh / 2, 2, x + ww / 2, y + hh / 2, Math.max(ww, hh) * 0.6)
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#c8c8c8'); gr.addColorStop(1, '#555')
      g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, ww, hh, Math.min(ww, hh) * 0.35); g.fill()
    }
  }
}, { repeat: 1 })

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)
const loader = new THREE.TextureLoader()
const realTex = (name, srgb = false, rep = 1) => { const t = loader.load(import.meta.env.BASE_URL + 'tex/' + name); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
let cache = null
export function getMaterials(Q = {}) {
  if (cache) return cache
  const sun = sunburst(), stripes = cotes(), perl = perlage(), crocT = croc()
  crocT.repeat.set(1, 3)
  const M = {}
  M.gold = new THREE.MeshPhysicalMaterial({ color: lin(1.0, 0.74, 0.36), metalness: 1, roughness: 0.34, roughnessMap: sun, clearcoat: 0.25, clearcoatRoughness: 0.2 })
  M.goldPolish = new THREE.MeshPhysicalMaterial({ color: lin(1.0, 0.76, 0.4), metalness: 1, roughness: 0.16 })
  M.caseGold = new THREE.MeshPhysicalMaterial({ color: lin(0.98, 0.7, 0.42), metalness: 1, roughness: 0.2 })
  M.steel = new THREE.MeshPhysicalMaterial({ color: lin(0.62, 0.63, 0.65), metalness: 1, roughness: 0.32, roughnessMap: stripes, clearcoat: 0.2 })
  M.steelPolish = new THREE.MeshPhysicalMaterial({ color: lin(0.6, 0.61, 0.63), metalness: 1, roughness: 0.14 })
  M.plate = new THREE.MeshPhysicalMaterial({ color: lin(0.5, 0.51, 0.53), metalness: 1, roughness: 0.4, roughnessMap: perl })
  M.blued = new THREE.MeshPhysicalMaterial({ color: 0x2445b8, metalness: 1, roughness: 0.22, clearcoat: 1, iridescence: 0.4 })
  M.ruby = new THREE.MeshPhysicalMaterial({ color: 0xc2124a, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0, ior: 1.77, specularIntensity: 1, emissive: 0x7a0a3a, emissiveIntensity: 0.35, sheen: 0.5, sheenColor: 0xff4d9a })
  M.crystal = Q.transmission === false
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.12, depthWrite: false, specularIntensity: 1, clearcoat: 1, envMapIntensity: 2.2 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.06, ior: 1.6, transparent: true, opacity: 1, specularIntensity: 1, clearcoat: 1, envMapIntensity: 1.4 })
  M.leather = new THREE.MeshPhysicalMaterial({ color: 0x0b0908, metalness: 0, roughness: 1, roughnessMap: realTex('brown_leather_rough.jpg', false, 1.5), normalMap: realTex('brown_leather_nor_gl.jpg', false, 1.5), normalScale: new THREE.Vector2(1.2, 1.2), clearcoat: 0.3, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: 0x3a2a20, sheenRoughness: 0.7 })
  M.stitch = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.85 })
  M.lacquer = new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0.2, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 })
  return (cache = M)
}
