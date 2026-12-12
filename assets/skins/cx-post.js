// Filmische Nachbearbeitung für die 3D-Köpfe der Serien-Skins (Dez. 2026): Leuchten (Bloom) für Kerzen, Fenster und Funken,
// danach Farbstimmung, Vignette und feines Filmkorn, zuletzt Tone Mapping + sRGB (OutputPass). Kette nach dem Vorbild von
// Lemo-Opuscar core/three/post.js (MIT), ohne Tiefenunschärfe/Umgebungsverdeckung – die wären auf dem Handy zu teuer.
//   const post = makePost(renderer, scene, camera, { bloom: .8, threshold: .7, radius: .55, tint: [1.02, 1, .96], vignette: .35, grain: .035 });
//   post.setSize(w, h, dpr); post.render(t);   // statt renderer.render(scene, camera)
// Ohne WebGL2 oder bei sehr kleinem Gerät gibt makePost einen Ersatz zurück, der einfach renderer.render aufruft.
import * as THREE from "../vendor/three/three.module.min.js";
import { EffectComposer } from "../vendor/three/EffectComposer.js";
import { RenderPass } from "../vendor/three/RenderPass.js";
import { UnrealBloomPass } from "../vendor/three/UnrealBloomPass.js";
import { ShaderPass } from "../vendor/three/ShaderPass.js";
import { OutputPass } from "../vendor/three/OutputPass.js";

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) },
    vignette: { value: .3 }, grain: { value: .03 }, seed: { value: 0 }, aspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 tint, lift; uniform float vignette, grain, seed, aspect; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb * tint + lift * (1.0 - c.rgb);
      vec2 q = (vUv - .5) * vec2(aspect, 1.0);
      col *= 1.0 - vignette * smoothstep(.25, 1.05, length(q) * 1.25);
      col += (hash(vUv * 1024.0) - .5) * grain;
      gl_FragColor = vec4(col, c.a);
    }`,
};

export function makePost(renderer, scene, camera, o = {}){
  const gl2 = renderer.capabilities && renderer.capabilities.isWebGL2;
  const small = Math.min(screen.width, screen.height) < 330;
  if(!gl2 || small || o.off) return { setSize(){}, render(){ renderer.render(scene, camera); }, dispose(){}, plain: true };
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), o.bloom ?? .8, o.radius ?? .55, o.threshold ?? .7);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.tint.value.set(...(o.tint || [1, 1, 1]));
  grade.uniforms.lift.value.set(...(o.lift || [0, 0, 0]));
  grade.uniforms.vignette.value = o.vignette ?? .3;
  grade.uniforms.grain.value = o.grain ?? .03;
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  return {
    bloom, grade,
    setSize(w, h, dpr){
      composer.setPixelRatio(dpr); composer.setSize(w, h);
      bloom.setSize(Math.round(w * dpr / 2), Math.round(h * dpr / 2));   // Leuchten in halber Auflösung reicht und spart viel
      grade.uniforms.aspect.value = w / Math.max(1, h);
    },
    render(t){ grade.uniforms.seed.value = (Math.floor((t || 0) / 83) % 997) * .37; composer.render(); },
    dispose(){ composer.dispose(); rt.dispose(); },
  };
}
