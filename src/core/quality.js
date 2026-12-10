// device quality tiers + live adaptive resolution
const TIERS = {
  high: { name: 'high', dprMax: 1.75, dprMin: 0.85, dof: true, bloom: true, bloomScale: 0.5, transmission: true, debris: 170, tunnelRings: 34, dust: 1400, tex: 2048, hairSeg: 1400, aa: true, ca: true },
  mid: { name: 'mid', dprMax: 1.4, dprMin: 0.75, dof: false, bloom: true, bloomScale: 0.35, transmission: false, debris: 110, tunnelRings: 26, dust: 800, tex: 1536, hairSeg: 700, aa: true, ca: true },
  low: { name: 'low', dprMax: 1.0, dprMin: 0.6, dof: false, bloom: false, bloomScale: 0.25, transmission: false, debris: 60, tunnelRings: 18, dust: 400, tex: 1024, hairSeg: 360, aa: false, ca: false },
}

function gpuString() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl')
    if (!gl) return ''
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const s = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return String(s || '').toLowerCase()
  } catch { return '' }
}

export function detectTier() {
  const q = new URLSearchParams(location.search).get('q')
  if (q && TIERS[q]) return { ...TIERS[q] }
  const ua = navigator.userAgent
  const touch = matchMedia('(pointer: coarse)').matches
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/i.test(ua)
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4
  const gpu = gpuString()
  const weakGpu = /(mali-[gt][0-9]{2}\b|mali-4|adreno \(tm\) [3-5][0-9]{2}|powervr|swiftshader|llvmpipe|intel\(r\) (hd|uhd) graphics [2-6]?[0-9]{2}\b|apple a(9|10|11))/.test(gpu)
  let tier = 'high'
  if (touch || iOS || android) tier = 'mid'
  if (weakGpu || mem <= 3 || cores <= 4 && (android || touch)) tier = 'low'
  if (iOS && !weakGpu && Math.min(screen.width, screen.height) >= 744) tier = 'mid' // iPads
  return { ...TIERS[tier], touch, iOS, android, gpu }
}

/** watches frame time; lowers / raises render scale so we keep ~55+ fps */
export function createGovernor(Q, apply) {
  let dpr = Math.min(devicePixelRatio, Q.dprMax), acc = 0, n = 0, cool = 0, slowStreak = 0
  apply(dpr)
  return {
    get dpr() { return dpr },
    sample(dt) {
      if (document.hidden) return
      acc += dt; n++; cool -= dt
      if (acc < 1.0) return
      const avg = acc / n; acc = 0; n = 0
      if (cool > 0) return
      if (avg > 1 / 45 && dpr > Q.dprMin) {
        dpr = Math.max(Q.dprMin, dpr - (avg > 1 / 30 ? 0.25 : 0.12)); apply(dpr); cool = 1.5
        if (++slowStreak >= 3 && dpr <= Q.dprMin + 0.01) Q.onStillSlow?.()
      } else if (avg < 1 / 58 && dpr < Math.min(devicePixelRatio, Q.dprMax) - 0.01) {
        dpr = Math.min(Math.min(devicePixelRatio, Q.dprMax), dpr + 0.1); apply(dpr); cool = 3; slowStreak = 0
      }
    },
  }
}
