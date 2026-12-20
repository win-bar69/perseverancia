import * as THREE from 'three';
import { COLOR_POLVO } from './escena.js';

// Añade a un material estándar polvo posado en las caras que miran hacia arriba
// (`polvo`, 0..1), salpicaduras cerca del suelo (`bajos`) y superficie rugosa (`rugoso`).
export function empolvar(material, { polvo = 0.5, bajos = 0, rugoso = 0, inversa = new THREE.Matrix4() } = {}) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uPolvo = { value: new THREE.Vector3(polvo, bajos, rugoso) };
    s.uniforms.uInversa = { value: inversa }; // mundo → objeto
    s.uniforms.uColorPolvo = { value: COLOR_POLVO };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPolvo;
        uniform mat4 uInversa;
        uniform vec3 uColorPolvo;
        float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float ruido3(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float rugosidad(vec3 p) { return ruido3(p * 9.0) + ruido3(p * 23.0) * 0.45 + ruido3(p * 61.0) * 0.2; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 pm = (uInversa * vec4(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, 1.0)).xyz;
        vec3 nm = (vec4(normal, 0.0) * viewMatrix).xyz;
        ${rugoso > 0 ? `{
          float e = 0.012, b = rugosidad(pm);
          vec3 g = vec3(rugosidad(pm + vec3(e,0,0)), rugosidad(pm + vec3(0,e,0)), rugosidad(pm + vec3(0,0,e))) - b;
          float cerca = 1.0 - smoothstep(10.0, 45.0, length(vViewPosition));
          nm = normalize(nm - g / e * 0.032 * uPolvo.z * cerca);
          normal = normalize((viewMatrix * vec4(nm, 0.0)).xyz);
          diffuseColor.rgb *= 0.65 + b * 0.42;
        }` : ''}
        float mancha = ruido3(pm * 6.0) * 0.6 + ruido3(pm * 19.0) * 0.4;
        float posado = smoothstep(0.35, 0.95, nm.y + (mancha - 0.5) * 0.5) * uPolvo.x;
        posado = max(posado, (1.0 - smoothstep(0.05, 0.75, pm.y + (mancha - 0.5) * 0.5)) * uPolvo.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uColorPolvo * (0.75 + mancha * 0.5), posado);
        roughnessFactor = mix(roughnessFactor, 1.0, posado);
        metalnessFactor *= 1.0 - posado;`);
  };
  // Sin esto three reutilizaría el mismo programa para ambas variantes.
  material.customProgramCacheKey = () => (rugoso > 0 ? 'polvo-roca' : 'polvo-liso');
  return material;
}
