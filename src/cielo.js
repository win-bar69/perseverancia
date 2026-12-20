import * as THREE from 'three';
import { DIR_SOL, COLOR_BRUMA } from './escena.js';

const vec3 = (v) => `vec3(${v.toArray().map((n) => n.toFixed(6)).join(', ')})`;

// Color del cielo en una dirección. Lo usan la bóveda y la bruma, para que el
// horizonte y las montañas lejanas se fundan sin costura. SOL es la dirección del sol:
// al bajar, el ocre se apaga y el resplandor azul crece, como en los atardeceres de Marte.
const GLSL_CIELO = `
  vec3 cieloMarte(vec3 d) {
    float alto = clamp(d.y, 0.0, 1.0);
    float c = max(dot(d, SOL), 0.0);
    float dia = smoothstep(-0.13, 0.14, SOL.y), ocaso = 1.0 - smoothstep(0.0, 0.14, SOL.y);
    float halo = smoothstep(-0.13, 0.03, SOL.y);
    vec3 col = mix(${vec3(COLOR_BRUMA)}, vec3(0.30, 0.165, 0.10), smoothstep(0.0, 0.24, alto));
    col = mix(col, vec3(0.085, 0.052, 0.045), smoothstep(0.15, 0.8, alto));
    col *= 0.8 + 0.5 * pow(c, 5.0);                                   // el polvo dispersa hacia delante
    col = mix(col, dot(col, vec3(0.3, 0.59, 0.11)) * vec3(1.06, 0.97, 0.98), ocaso * 0.5) * mix(0.06, 1.0, dia);
    col = mix(col, mix(vec3(0.33, 0.43, 0.56), vec3(0.19, 0.34, 0.54), ocaso), pow(c, mix(46.0, 18.0, ocaso)) * 0.8 * halo); // halo azulado
    col += vec3(0.42, 0.55, 0.72) * pow(c, mix(420.0, 180.0, ocaso)) * 0.75 * halo;
    return col;
  }`;

// Bruma propia: toma el color del cielo en la dirección de la mirada y se
// acumula cerca del suelo. Sustituye a la niebla estándar en todos los materiales.
// El color de la niebla (fogColor) no se usa como color: lleva la dirección del sol,
// porque es el único dato de la niebla que three reparte solo a todos los materiales.
export function instalarBruma(scene) {
  scene.fog = new THREE.FogExp2(COLOR_BRUMA, 0.0034);
  THREE.ShaderChunk.fog_pars_vertex = `
    #ifdef USE_FOG
      varying vec3 vBruma;
    #endif`;
  THREE.ShaderChunk.fog_vertex = `
    #ifdef USE_FOG
      vBruma = transpose(mat3(viewMatrix)) * mvPosition.xyz;
    #endif`;
  THREE.ShaderChunk.fog_pars_fragment = `
    #ifdef USE_FOG
      varying vec3 vBruma;
      uniform float fogDensity;
      uniform vec3 fogColor;
      #define SOL fogColor
      ${GLSL_CIELO}
    #endif`;
  THREE.ShaderChunk.fog_fragment = `
    #ifdef USE_FOG
      float lejos = length(vBruma);
      float densidad = fogDensity * mix(1.0, 0.42, smoothstep(0.0, 75.0, vBruma.y));
      float bruma = 1.0 - exp(-densidad * lejos);
      vec3 haciaBruma = vBruma / max(lejos, 0.001);
      haciaBruma.y = max(haciaBruma.y, 0.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, cieloMarte(normalize(haciaBruma)), bruma);
    #endif`;
}

export const orientarBruma = (scene) => scene.fog.color.setRGB(DIR_SOL.x, DIR_SOL.y, DIR_SOL.z);

export function crearCielo() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSol: { value: DIR_SOL } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSol;
      #define SOL uSol
      ${GLSL_CIELO}
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float ruido(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * ruido(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = cieloMarte(d);
        // Cirros tenues, estirados por el viento.
        vec2 p = d.xz / (max(d.y, 0.0) + 0.12);
        p = mat2(0.8, 0.6, -0.6, 0.8) * p;
        float nube = smoothstep(0.42, 0.85, fbm(vec2(p.x * 0.7, p.y * 3.4) + fbm(p * 1.3) * 1.2));
        col *= 1.0 + nube * 0.38 * smoothstep(0.03, 0.18, d.y);
        float c = dot(d, SOL);
        vec3 disco = mix(vec3(5.0, 6.2, 7.6), vec3(14.0, 13.3, 12.3), smoothstep(0.0, 0.14, SOL.y));
        col += disco * smoothstep(0.999980, 0.999989, c);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 48), material);
  cielo.frustumCulled = false;
  return cielo;
}
