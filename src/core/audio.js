// synthesized mechanical tick + ambient pad, all WebAudio (no assets)
export function createAudio() {
  let ctx = null, master = null, padGain = null, on = false, noiseBuf = null
  const init = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    // pad
    padGain = ctx.createGain(); padGain.gain.value = 0.0
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4
    padGain.connect(lp); lp.connect(master)
    for (const [f, g] of [[55, 0.3], [82.41, 0.18], [110.3, 0.12], [164.8, 0.05], [220.6, 0.03]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f
      const og = ctx.createGain(); og.gain.value = g
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.08
      const lg = ctx.createGain(); lg.gain.value = g * 0.5; lfo.connect(lg); lg.connect(og.gain)
      o.connect(og); og.connect(padGain); o.start(); lfo.start()
    }
    const air = ctx.createBufferSource(); const ab = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const ad = ab.getChannelData(0); for (let i = 0; i < ad.length; i++) ad[i] = Math.random() * 2 - 1
    air.buffer = ab; air.loop = true
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6
    const ag = ctx.createGain(); ag.gain.value = 0.012; air.connect(bp); bp.connect(ag); ag.connect(master); air.start()
  }
  return {
    get on() { return on },
    toggle() {
      if (!ctx) init()
      on = !on
      ctx.resume()
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.4)
      return on
    },
    setPad(v) { if (ctx) padGain.gain.setTargetAtTime(v * 0.5, ctx.currentTime, 0.5) },
    tick(n, vol = 1, slow = false) {
      if (!ctx || !on || vol < 0.01) return
      const t = ctx.currentTime, tock = n % 2 === 0
      const src = ctx.createBufferSource(); src.buffer = noiseBuf
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (tock ? 2600 : 3400) * (slow ? 0.55 : 1); bp.Q.value = 9
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + (slow ? 0.12 : 0.035))
      src.connect(bp); bp.connect(g); g.connect(master); src.start(t); src.stop(t + 0.2)
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = (tock ? 1250 : 1580) * (slow ? 0.5 : 1)
      const og = ctx.createGain(); og.gain.setValueAtTime(0.12 * vol, t); og.gain.exponentialRampToValueAtTime(0.0001, t + (slow ? 0.18 : 0.05))
      o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.25)
    },
    whoosh(vol = 1) {
      if (!ctx || !on) return
      const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2
      f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.9)
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * vol, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + 1.5)
    },
  }
}
