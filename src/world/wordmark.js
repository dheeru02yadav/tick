import * as THREE from 'three'

// large "DK CREATION" signature that sits behind the watch
export async function createWordmark(text = 'DK CREATION') {
  try { await document.fonts.load('500 120px "Cormorant Garamond"') } catch {}
  const W = 2048, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  g.font = '500 210px "Cormorant Garamond", serif'; g.letterSpacing = '58px'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const grad = g.createLinearGradient(0, 40, 0, H - 40)
  grad.addColorStop(0, '#fbe6c0'); grad.addColorStop(0.5, '#d6a25e'); grad.addColorStop(1, '#7a4f25')
  g.fillStyle = grad; g.fillText(text, W / 2 + 29, H / 2 + 8)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false, fog: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.4 * H / W), mat)
  mesh.renderOrder = -1
  return { mesh, mat }
}
