// usage: node qa/shot.mjs p1,p2,... [outPrefix] [w] [h]
import { createRequire } from 'module'
const require = createRequire('/home/ankit705yadav/web development/creatureverse/package.json')
const { chromium } = require('playwright')
const ps = (process.argv[2] || '0').split(',').map(Number)
const pre = process.argv[3] || 'shot'
const W = +(process.argv[4] || 1280), H = +(process.argv[5] || 720)
const browser = await chromium.launch({ headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: W, height: H } })
const errs = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()) })
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
await page.goto('http://localhost:5189/?p=' + ps[0] + (process.env.QS || ''), { waitUntil: 'load' })
await page.waitForTimeout(4000)
for (const p of ps) {
  await page.evaluate((p) => { window.__tick.go(p); window.scrollTo(0, (document.body.scrollHeight - innerHeight) * p) }, p)
  await page.waitForTimeout(2600)
  await page.screenshot({ path: `${pre}-${p.toFixed(3)}.png` })
}
console.log(errs.slice(0, 15).join('\n') || 'no errors')
await browser.close()
