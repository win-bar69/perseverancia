// Acabado de cine: resplandor de las luces intensas, revelado y grano de película.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function crearAcabado(renderer, scene, camara) {
  const destino = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const pases = new EffectComposer(renderer, destino);
  pases.addPass(new RenderPass(scene, camara));
  pases.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.75, 1.5));
  pases.addPass(new OutputPass());
  const pelicula = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv;
      float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }
      void main() {
        vec2 d = vUv - 0.5;
        vec2 ca = d * dot(d, d) * 0.0035;
        vec3 c = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);                          // algo más de contraste
        float luz = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(luz), c, 0.94);
        c *= 1.0 - smoothstep(0.22, 0.75, dot(d, d) * 1.7) * 0.6;            // viñeta
        c += (azar(gl_FragCoord.xy) - 0.5) * 0.032 * (1.0 - luz * 0.6);      // grano
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  pases.addPass(pelicula);
  return {
    tamano(ancho, alto) { pases.setPixelRatio(renderer.getPixelRatio()); pases.setSize(ancho, alto); },
    dibujar(t) { pelicula.uniforms.uT.value = t % 10; pases.render(); },
  };
}
