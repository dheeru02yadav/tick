import * as THREE from 'three'

const TAU = Math.PI * 2
const P = (r, a) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)

// tooth profiles: list of [fraction of pitch, radius factor 0=root 1=tip]
const PROFILES = {
  wheel: [[0, 0], [0.38, 0], [0.47, 0.82], [0.53, 0.98], [0.6, 1], [0.67, 0.98], [0.73, 0.82], [0.82, 0]],
  pinion: [[0, 0], [0.2, 0], [0.32, 0.85], [0.42, 1], [0.58, 1], [0.68, 0.85], [0.8, 0]],
  flat: [[0, 0]],
  club: [[0, 0], [0.08, 0.15], [0.42, 0.97], [0.5, 1], [0.62, 0.92], [0.64, 0.55], [0.7, 0]],
}

function outline(teeth, rootR, tipR, profile) {
  const pts = [], T = TAU / teeth, prof = PROFILES[profile]
  for (let i = 0; i < teeth; i++) for (const [f, h] of prof) pts.push(P(rootR + (tipR - rootR) * h, (i + f) * T))
  return pts
}

function arcPts(r, a0, a1, n) { const o = []; for (let i = 0; i <= n; i++) o.push(P(r, a0 + (a1 - a0) * (i / n))); return o }

/** Gear wheel with spokes. Returns BufferGeometry centred on z=0, axis = +Z. */
export function gearGeometry({ teeth = 60, r = 0.2, depth = null, spokes = 5, hub = null, rim = null, thick = 0.02, profile = 'wheel', spokeW = null, hole = null, bevel = true }) {
  depth ??= Math.max(0.006, (TAU * r / teeth) * 0.75)
  const rootR = r - depth * 0.55, tipR = r + depth * 0.45
  const shape = new THREE.Shape(outline(teeth, rootR, tipR, profile))
  rim ??= Math.max(0.012, r * 0.14)
  hub ??= Math.max(0.018, r * 0.2)
  spokeW ??= Math.max(0.01, r * 0.09)
  const rIn = rootR - rim
  if (spokes > 0 && rIn > hub + 0.01) {
    for (let k = 0; k < spokes; k++) {
      const a0 = (k / spokes) * TAU, a1 = ((k + 1) / spokes) * TAU
      const dO = Math.asin(Math.min(0.9, spokeW / 2 / rIn)), dI = Math.asin(Math.min(0.9, spokeW / 2 / hub))
      const pts = [...arcPts(rIn, a0 + dO, a1 - dO, 16), ...arcPts(hub, a1 - dI, a0 + dI, 6)]
      shape.holes.push(new THREE.Path(pts))
    }
  }
  if (hole !== 0) shape.holes.push(new THREE.Path(arcPts(hole ?? Math.max(0.004, r * 0.05), TAU, 0, 20)))
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick, curveSegments: 8, steps: 1,
    bevelEnabled: bevel, bevelThickness: thick * 0.12, bevelSize: Math.min(0.0025, thick * 0.1), bevelSegments: 2,
  })
  geo.translate(0, 0, -thick / 2)
  normaliseUV(geo, tipR)
  geo.computeVertexNormals()
  return geo
}

export function pinionGeometry({ leaves = 8, r = 0.04, length = 0.06 }) {
  const depth = (TAU * r / leaves) * 0.9
  const shape = new THREE.Shape(outline(leaves, r - depth * 0.6, r + depth * 0.4, 'pinion'))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, curveSegments: 4, bevelEnabled: false })
  geo.translate(0, 0, -length / 2)
  normaliseUV(geo, r)
  return geo
}

/** flat plate from an outline (Vector2 list) with optional circular holes [{x,y,r}] */
export function plateGeometry(points, holes = [], thick = 0.03, bevel = 0.006) {
  const shape = new THREE.Shape(points)
  for (const h of holes) shape.holes.push(new THREE.Path(arcPts(h.r, TAU + (h.a || 0), h.a || 0, 28).map((v) => v.add(new THREE.Vector2(h.x, h.y)))))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, curveSegments: 24, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 })
  geo.translate(0, 0, -thick / 2)
  return geo
}

export function normaliseUV(geo, R) {
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (2 * R) + 0.5, uv.getY(i) / (2 * R) + 0.5)
  uv.needsUpdate = true
}

/** capsule-ish bridge outline between points with given half-widths (rounded ends) */
export function bridgeOutline(nodes) {
  // nodes: [{x,y,w}] ; build a smooth hull by offsetting a polyline both sides + round caps
  const L = [], R = []
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(nodes.length - 1, i + 1)]
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len, n = nodes[i]
    L.push(new THREE.Vector2(n.x + nx * n.w, n.y + ny * n.w)); R.push(new THREE.Vector2(n.x - nx * n.w, n.y - ny * n.w))
  }
  const cap = (n, from, dirA, sign) => { const o = []; for (let k = 1; k < 12; k++) { const a = dirA + sign * Math.PI * (k / 12); o.push(new THREE.Vector2(n.x + Math.cos(a) * n.w, n.y + Math.sin(a) * n.w)) } return o }
  const first = nodes[0], second = nodes[1], last = nodes[nodes.length - 1], prev = nodes[nodes.length - 2]
  const aEnd = Math.atan2(last.y - prev.y, last.x - prev.x), aStart = Math.atan2(second.y - first.y, second.x - first.x)
  const curve = new THREE.SplineCurve([...L])
  const curveR = new THREE.SplineCurve([...R].reverse())
  return [...curve.getPoints(nodes.length * 10), ...cap(last, null, aEnd + Math.PI / 2, -1), ...curveR.getPoints(nodes.length * 10), ...cap(first, null, aStart - Math.PI / 2, -1)]
}
