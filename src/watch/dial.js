import * as THREE from 'three'

export const APERTURE = { x: 0, y: -0.43, r: 0.25 }
const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']

function draw(g, S, R, mode) {
  // mode 'color' | 'metal' | 'rough'
  const c = S / 2, px = (v) => c + v * (S / 2) / R
  const ink = mode === 'color' ? '#e8bf7e' : mode === 'metal' ? '#fff' : '#2a2a2a'
  g.save()
  if (mode === 'color') {
    g.fillStyle = '#07080b'; g.fillRect(0, 0, S, S)
    // sunburst
    g.translate(c, c)
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * Math.PI * 2, v = 9 + ((i * 7919) % 13)
      g.strokeStyle = `rgba(${v + 10},${v + 12},${v + 22},0.55)`; g.lineWidth = 2
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * S, Math.sin(a) * S); g.stroke()
    }
    const vg = g.createRadialGradient(0, 0, S * 0.1, 0, 0, S * 0.5)
    vg.addColorStop(0, 'rgba(40,48,70,0.25)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)')
    g.fillStyle = vg; g.fillRect(-c, -c, S, S)
    g.setTransform(1, 0, 0, 1, 0, 0)
  } else { g.fillStyle = mode === 'metal' ? '#000' : '#4a4a4a'; g.fillRect(0, 0, S, S) }

  g.fillStyle = ink; g.strokeStyle = ink
  // minute track
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2, five = i % 5 === 0
    const r0 = five ? 0.835 : 0.85, r1 = 0.88
    g.lineWidth = five ? 7 : 3
    g.beginPath(); g.moveTo(px(Math.cos(a) * r0), px(Math.sin(a) * r0)); g.lineTo(px(Math.cos(a) * r1), px(Math.sin(a) * r1)); g.stroke()
  }
  g.lineWidth = 3
  for (const r of [0.825, 0.89]) { g.beginPath(); g.arc(c, c, r * (S / 2) / R, 0, Math.PI * 2); g.stroke() }
  // roman numerals
  g.textAlign = 'center'; g.textBaseline = 'middle'
  for (let i = 0; i < 12; i++) {
    if (i === 6) continue
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2, r = 0.69
    g.save(); g.translate(px(Math.cos(a) * r), px(Math.sin(a) * r)); g.rotate(a + Math.PI / 2)
    g.font = `600 ${S * 0.085}px "Cormorant Garamond", serif`
    g.fillText(ROMAN[i], 0, 0); g.restore()
  }
  // wordmark
  g.font = `500 ${S * 0.062}px "Cormorant Garamond", serif`
  g.letterSpacing = `${S * 0.02}px`
  g.fillText('TICK', c + S * 0.01, px(-0.36))
  g.font = `500 ${S * 0.018}px "Inter Variable", sans-serif`; g.letterSpacing = `${S * 0.008}px`
  g.fillText('INSIDE TIME', c + S * 0.004, px(-0.27))
  g.fillText('MANUFACTURE · 28 800 A/H', c + S * 0.004, px(0.06))
  // aperture ring engraving
  g.lineWidth = 4
  g.beginPath(); g.arc(px(APERTURE.x), px(-APERTURE.y), (APERTURE.r + 0.03) * (S / 2) / R, 0, Math.PI * 2); g.stroke()
  g.restore()
}

function tex(S, R, mode) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S
  draw(cv.getContext('2d'), S, R, mode)
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 16
  if (mode === 'color') t.colorSpace = THREE.SRGBColorSpace
  return t
}

export async function makeDial(R = 0.9, S = 2048) {
  try { await Promise.all([document.fonts.load('600 40px "Cormorant Garamond"'), document.fonts.load('500 20px "Inter Variable"')]) } catch {}
  const shape = new THREE.Shape(); shape.absarc(0, 0, R, 0, Math.PI * 2, false)
  const hole = new THREE.Path(); hole.absarc(APERTURE.x, APERTURE.y, APERTURE.r, 0, Math.PI * 2, true); shape.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.012, curveSegments: 96, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 })
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (2 * R) + 0.5, uv.getY(i) / (2 * R) + 0.5)
  geo.translate(0, 0, -0.006)
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex(S, R, 'color'), metalnessMap: tex(S, R, 'metal'), roughnessMap: tex(S, R, 'rough'),
    metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.04,
  })
  return new THREE.Mesh(geo, mat)
}
