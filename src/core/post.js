import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 1 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(0.85, 0.75, 1) }, uFade: { value: 0 }, uCA: { value: 0.0015 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uFlash, uFade, uCA; uniform vec3 uFlashCol; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 d = vUv - .5; float r2 = dot(d,d);
      vec2 o = d * uCA * (1. + r2*4.);
      vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      // split tone: cool shadows, warm highlights
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(c, c*vec3(0.92,0.97,1.08), (1.-smoothstep(0.,.35,l))*.6);
      c = mix(c, c*vec3(1.05,1.0,0.92), smoothstep(.45,1.,l)*.5);
      c = mix(c, c*c*(3.-2.*c), 0.35); // gentle S-curve for contrast
      c *= mix(1., smoothstep(0.95, 0.15, r2*2.2), uVig);
      c += (h(vUv*uRes + fract(uTime)*91.7) - .5) * 0.035;
      c = mix(c, uFlashCol, clamp(uFlash,0.,1.));
      c *= 1. - uFade;
      gl_FragColor = vec4(c, 1.);
    }`,
}

export function createPost(renderer, scene, camera, Q = { dof: true, bloom: true, bloomScale: 0.5, ca: true }) {
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: Q.aa ? 4 : 0 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.0, maxblur: 0.01 })
  if (Q.dof) composer.addPass(bokeh)
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth * Q.bloomScale, innerHeight * Q.bloomScale), 0.25, 0.5, 1.0)
  if (Q.bloom) composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const grade = new ShaderPass(GradeShader)
  composer.addPass(grade)
  if (!Q.ca) grade.uniforms.uCA.value = 0
  return {
    composer, bokeh, bloom, grade,
    setSize(w, h) { composer.setSize(w, h); if (Q.bloom) bloom.setSize(w * Q.bloomScale, h * Q.bloomScale); grade.uniforms.uRes.value.set(w, h) },
    set({ focus, aperture, maxblur = 0.012, bloom: b, flash = 0, fade = 0, t = 0 }) {
      bokeh.enabled = Q.dof && aperture > 0.00005
      bokeh.uniforms.focus.value = focus
      bokeh.uniforms.aperture.value = aperture
      bokeh.uniforms.maxblur.value = maxblur
      if (b !== undefined) bloom.strength = b
      grade.uniforms.uFlash.value = flash
      grade.uniforms.uFade.value = fade
      grade.uniforms.uTime.value = t
    },
  }
}
