export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10) }
export const range = (p, a, b) => clamp((p - a) / (b - a))
export const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3)
export const easeIn = (t) => Math.pow(clamp(t), 3)
// window: 0 outside [a,d], ramps up a..b, holds, ramps down c..d
export const win = (p, a, b, c, d) => (p < a || p > d ? 0 : p < b ? smooth((p - a) / (b - a)) : p > c ? 1 - smooth((p - c) / (d - c)) : 1)
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
