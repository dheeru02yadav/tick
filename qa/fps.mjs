import { createRequire } from 'module'
const require = createRequire('/home/ankit705yadav/web development/creatureverse/package.json')
const { chromium } = require('playwright')
const [q, W, H] = [process.argv[2], +process.argv[3], +process.argv[4]]
const b = await chromium.launch({ headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: W, height: H } })
await pg.goto(`http://localhost:5189/?q=${q}`); await pg.waitForTimeout(4000)
const r = await pg.evaluate(async () => {
  const out = []
  for (const p of [0.05, 0.15, 0.3, 0.42, 0.52, 0.66, 0.8, 0.9, 0.98]) {
    window.__tick.go(p); await new Promise((r) => setTimeout(r, 600))
    let n = 0, t0 = performance.now(), worst = 0, last = t0
    await new Promise((res) => { const f = (t) => { worst = Math.max(worst, t - last); last = t; if (++n < 90) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) })
    out.push(`${p}: ${(n / ((performance.now() - t0) / 1000)).toFixed(0)}fps worst ${worst.toFixed(0)}ms`)
  }
  return out.join(' | ')
})
console.log(q, W + 'x' + H, r); await b.close()
