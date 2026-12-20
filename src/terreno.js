import * as THREE from 'three';
import { azar, fbm, ruido, crestas, CAMARA, AZIMUT_SOL } from './escena.js';

const suave = THREE.MathUtils.smoothstep;

export const ESCALA_HUELLAS = 200;                // m que cubre la textura de huellas
export const LIMITE = ESCALA_HUELLAS / 2 - 6;     // hasta dónde puede llegar el rover
export const texturaHuellas = { value: null };    // la rellena huellas.js

// Cráteres: [ángulo relativo a la vista (rad), distancia (m), radio (m)]
const CRATERES = [
  [-0.34, 21, 7], [0.22, 48, 12], [-0.55, 75, 20], [0.05, 130, 30], [0.6, 38, 6], [1.8, 30, 9], [-2.2, 40, 11],
].map(([ang, d, r]) => {
  const a = CAMARA.azimut + Math.PI + ang;
  return { x: Math.sin(a) * d, z: Math.cos(a) * d, r };
});

// Cráter pequeño junto al rover, visible en primer término.
export const CERCANO = { x: 4.9, z: -2.1, r: 2.0 };

function relieveCercano(x, z) {
  const dx = x - CERCANO.x, dz = z - CERCANO.z;
  // Contorno irregular: un círculo perfecto delata el truco.
  const t = Math.hypot(dx, dz) / CERCANO.r * (0.9 + ruido(x * 0.7 + 9, z * 0.7) * 0.2);
  const cuenco = t < 1 ? (1 - t * t) ** 0.8 : 0;
  const borde = Math.exp(-((t - 1.02) ** 2) / (t < 1.02 ? 0.05 : 0.09));
  return { cuenco, borde };
}

export function altura(x, z) {
  const d = Math.hypot(x, z);
  const libre = suave(d, 3.5, 14); // zona llana bajo el rover
  let h = (fbm(x * 0.035, z * 0.035) - 0.5) * 3.2;
  // Dunas: crestas asimétricas deformadas con ruido.
  const fase = (x * 0.8 + z * 0.6) * 0.16 + fbm(x * 0.02, z * 0.02) * 9;
  h += Math.pow(1 - Math.abs(Math.sin(fase)), 2.2) * 1.1 * suave(fbm(x * 0.012 + 5, z * 0.012), 0.35, 0.62);
  for (const c of CRATERES) {
    const t = Math.hypot(x - c.x, z - c.z) / c.r;
    if (t > 2) continue;
    const cuenco = t < 1 ? (t * t - 1) * 0.16 : 0;
    const borde = Math.exp(-((t - 1) ** 2) / 0.05) * 0.09;
    h += (cuenco + borde) * c.r;
  }
  h += suave(d, 120, 420) * (fbm(x * 0.008, z * 0.008) - 0.4) * 22;
  h *= libre;
  h += (fbm(x * 0.9, z * 0.9, 4) - 0.47) * 0.13 * suave(d, 1.5, 5);
  // Rizos de arena arrastrada por el viento.
  h += Math.sin((x * 0.6 - z * 0.8) * 9 + ruido(x * 0.7, z * 0.7) * 6) * 0.014 * suave(ruido(x * 0.15, z * 0.15), 0.4, 0.7);
  const c = relieveCercano(x, z);
  h += c.borde * 0.2 - c.cuenco * 0.42;
  return h;
}

// Textura repetible de suelo: RG = pendiente, B = máscara de guijarros, A = tono.
function texturaSuelo() {
  const n = 512;
  const alto = new Float32Array(n * n), guijarro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let s = 0, amp = 1;
      for (let p = 16; p <= 256; p *= 2) { s += ruido((x / n) * p, (y / n) * p, p) * amp; amp *= 0.62; }
      alto[y * n + x] = s * 1.5;
    }
  }
  const r = azar(7);
  for (let i = 0; i < 1500; i++) {
    const cx = r() * n, cy = r() * n, radio = 1.5 + r() ** 5 * 11, aplaste = 0.65 + r() * 0.35, giro = r() * 3.14;
    const c = Math.cos(giro), s = Math.sin(giro), R = Math.ceil(radio / aplaste);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const u = (dx * c + dy * s) * aplaste, v = -dx * s + dy * c;
        const q = 1 - (u * u + v * v) / (radio * radio);
        if (q <= 0) continue;
        const k = (((Math.floor(cy) + dy) % n + n) % n) * n + (((Math.floor(cx) + dx) % n + n) % n);
        alto[k] = Math.max(alto[k], 1.6 + Math.sqrt(q) * radio * 0.7);
        guijarro[k] = Math.max(guijarro[k], Math.min(1, q * 2.5));
      }
    }
  }
  const datos = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      const gx = alto[y * n + ((x + 1) % n)] - alto[y * n + ((x + n - 1) % n)];
      const gy = alto[((y + 1) % n) * n + x] - alto[((y + n - 1) % n) * n + x];
      datos[k * 4] = THREE.MathUtils.clamp(127.5 - gx * 45, 0, 255);
      datos[k * 4 + 1] = THREE.MathUtils.clamp(127.5 - gy * 45, 0, 255);
      datos[k * 4 + 2] = guijarro[k] * 255;
      datos[k * 4 + 3] = THREE.MathUtils.clamp(alto[k] * 62, 0, 255);
    }
  }
  const t = new THREE.DataTexture(datos, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 12;
  t.needsUpdate = true;
  return t;
}

function materialSuelo() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.6 });
  const suelo = { value: texturaSuelo() };
  material.onBeforeCompile = (s) => {
    s.uniforms.uSuelo = suelo;
    s.uniforms.uHuellas = texturaHuellas;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nuniform sampler2D uSuelo;\nuniform sampler2D uHuellas;')
      .replace('#include <normal_fragment_maps>', `
        // Dos escalas giradas entre sí para que no se note la repetición.
        vec2 p = vMundo.xz;
        vec4 fino = texture2D(uSuelo, p / 2.3);
        vec4 medio = texture2D(uSuelo, mat2(0.8, 0.6, -0.6, 0.8) * p / 8.7);
        vec2 pendiente = (fino.xy - 0.5) * 0.5 + (medio.xy - 0.5) * 0.35;
        // Ondas pequeñas de arena, atenuadas donde serían más finas que un píxel.
        float fase = dot(p, vec2(0.55, -0.83)) * 38.0 + medio.a * 7.0 + sin(p.x * 1.3 + p.y * 0.7) * 2.5;
        float zona = smoothstep(0.1, 0.8, sin(p.x * 0.23 + 1.7) * sin(p.y * 0.19 + 0.4) + 0.35);
        pendiente += vec2(0.55, -0.83) * cos(fase) * 0.1 * zona * (1.0 - smoothstep(0.6, 2.2, fwidth(fase)));
        vec3 nm = (vec4(normal, 0.0) * viewMatrix).xyz;
        nm = normalize(nm + vec3(pendiente.x, 0.0, pendiente.y));

        // Huellas: la textura dice en qué punto del dibujo estamos; aquí se esculpe.
        vec2 ph = p / ${ESCALA_HUELLAS.toFixed(1)} + 0.5;
        vec4 hu = texture2D(uHuellas, ph) * step(max(abs(ph.x - 0.5), abs(ph.y - 0.5)), 0.499);
        float pisada = smoothstep(0.1, 0.95, hu.a);
        vec3 dibujo = hu.rgb / max(hu.a, 0.01) * 2.0 - 1.0;
        float vuelta = atan(dibujo.y, dibujo.x);
        float nitidez = 1.0 - smoothstep(0.006, 0.026, length(fwidth(p)));
        nm = normalize(mix(nm, vec3(0.0, 1.0, 0.0), pisada * 0.45));
        float taco = smoothstep(-0.2, 0.9, cos(vuelta * 48.0 + sin(dibujo.z * 3.0) * 1.1)) * nitidez;
        float reborde = smoothstep(0.0, 0.4, hu.a) * (1.0 - pisada);
        float hondo = -pisada * taco * 0.006;
        // Paredes del surco: pendiente de la máscara promediada en 10 cm, para que no salga dentada.
        const float e = ${(0.05 / ESCALA_HUELLAS).toFixed(7)};
        vec2 pared = vec2(
          texture2D(uHuellas, ph + vec2(e, 0.0)).a - texture2D(uHuellas, ph - vec2(e, 0.0)).a,
          texture2D(uHuellas, ph + vec2(0.0, e)).a - texture2D(uHuellas, ph - vec2(0.0, e)).a);
        nm = normalize(nm + vec3(pared.x, 0.0, pared.y) * 0.45);
        vec3 dx = dFdx(vMundo), dy = dFdy(vMundo);
        vec3 r1 = cross(dy, nm), r2 = cross(nm, dx);
        float det = dot(dx, r1);
        vec3 grad = sign(det) * (dFdx(hondo) * r1 + dFdy(hondo) * r2);
        vec3 cuesta = grad / max(abs(det), 1e-9);
        cuesta *= min(1.0, 0.5 / max(length(cuesta), 1e-4)); // sin destellos en los bordes
        nm = normalize(nm - cuesta);
        normal = normalize((viewMatrix * vec4(nm, 0.0)).xyz);
        diffuseColor.rgb *= 0.72 + fino.a * 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.58, 0.58), fino.b * 0.75 * (1.0 - pisada));
        diffuseColor.rgb *= 1.0 - pisada * (0.5 + taco * 0.3) + reborde * 0.2;`);
  };
  return material;
}

const oscuro = new THREE.Color(0x5c3524), medio = new THREE.Color(0x9c6040), claro = new THREE.Color(0xc59468);
function colorSuelo(c, x, z) {
  c.lerpColors(oscuro, medio, suave(fbm(x * 0.06, z * 0.06), 0.28, 0.56));
  c.lerp(claro, suave(fbm(x * 0.022 + 40, z * 0.022), 0.42, 0.7));
  c.multiplyScalar(0.82 + fbm(x * 1.4, z * 1.4, 3) * 0.4);
  const crater = relieveCercano(x, z);
  return c.multiplyScalar(1 - crater.cuenco * 0.35 + crater.borde * 0.25);
}

// Zona transitable: cuadrado de 200 m con detalle uniforme, guardado en una rejilla
// de alturas que también usan el rover, las rocas y la cámara.
const LADO = ESCALA_HUELLAS, N = 600, PASO = LADO / N, M = N + 3;
const rejilla = new Float32Array(M * M);
const nodo = (i, j) => rejilla[(j + 1) * M + i + 1];

export function alturaSuelo(x, z) {
  const u = (x + LADO / 2) / PASO, v = (z + LADO / 2) / PASO;
  const i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= N || j >= N) return altura(x, z);
  const a = u - i, b = v - j;
  // Misma diagonal que los triángulos de la malla, para apoyar exactamente en ella.
  return a + b <= 1
    ? nodo(i, j) + (nodo(i + 1, j) - nodo(i, j)) * a + (nodo(i, j + 1) - nodo(i, j)) * b
    : nodo(i + 1, j + 1) + (nodo(i, j + 1) - nodo(i + 1, j + 1)) * (1 - a) + (nodo(i + 1, j) - nodo(i + 1, j + 1)) * (1 - b);
}

function malla(pos, nor, col, idx, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  if (nor) geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  else geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.receiveShadow = true;
  return m;
}

export function crearTerreno() {
  const grupo = new THREE.Group();
  const material = materialSuelo();
  const c = new THREE.Color(), n = new THREE.Vector3();
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < M; i++) rejilla[j * M + i] = altura((i - 1) * PASO - LADO / 2, (j - 1) * PASO - LADO / 2);
  }

  // Trozos de 20 m: los que no se ven no se dibujan.
  const T = 60;
  for (let tj = 0; tj < N; tj += T) {
    for (let ti = 0; ti < N; ti += T) {
      const pos = [], nor = [], col = [], idx = [];
      for (let j = tj; j <= tj + T; j++) {
        for (let i = ti; i <= ti + T; i++) {
          const x = i * PASO - LADO / 2, z = j * PASO - LADO / 2;
          pos.push(x, nodo(i, j), z);
          n.set(nodo(i - 1, j) - nodo(i + 1, j), 2 * PASO, nodo(i, j - 1) - nodo(i, j + 1)).normalize();
          nor.push(n.x, n.y, n.z);
          colorSuelo(c, x, z);
          col.push(c.r, c.g, c.b);
          if (i < ti + T && j < tj + T) {
            const p = (j - tj) * (T + 1) + i - ti, q = p + T + 1;
            idx.push(p, q, p + 1, p + 1, q, q + 1);
          }
        }
      }
      const trozo = malla(pos, nor, col, idx, material);
      trozo.castShadow = true; // dunas y bordes de cráter también dan sombra
      grupo.add(trozo);
    }
  }

  // Llanura exterior, cada vez menos densa. Por dentro baja un escalón oculto
  // bajo la zona transitable, y así no queda rendija en la unión.
  const ejes = [];
  for (let k = 0; k <= 50; k++) ejes.push(-LADO / 2 + k * 4);
  for (let k = 1; k <= 44; k++) {
    const d = LADO / 2 + 3 * k + (k / 44) ** 3 * 700;
    ejes.push(d);
    ejes.unshift(-d);
  }
  const E = ejes.length, pos = [], col = [], idx = [];
  ejes.forEach((z, j) => ejes.forEach((x, i) => {
    const borde = Math.max(Math.abs(x), Math.abs(z)) - LADO / 2;
    pos.push(x, altura(x, z) - (borde < -0.01 ? 3 : 0), z);
    colorSuelo(c, x, z);
    col.push(c.r, c.g, c.b);
    if (i === E - 1 || j === E - 1) return;
    const dentro = (a) => a >= 46 && a < 44 + 48;
    if (dentro(i) && dentro(j)) return;
    const p = j * E + i, q = p + E;
    idx.push(p, q, p + 1, p + 1, q, q + 1);
  }));
  grupo.add(malla(pos, null, col, idx, material));
  return grupo;
}

// Macizos erosionados alrededor de toda la llanura; la bruma los aleja.
export function crearMontanas() {
  const nA = 1900, nR = 90, arco = 2 * Math.PI, r0 = 230, r1 = 980;
  const pos = new Float32Array((nA + 1) * (nR + 1) * 3), col = new Float32Array(pos.length);
  const roca = new THREE.Color(0x6d4230), estrato = new THREE.Color(0xa87350), c = new THREE.Color();
  const idx = [];
  let k = 0;
  for (let j = 0; j <= nR; j++) {
    const r = r0 + (r1 - r0) * (j / nR) ** 1.25;
    for (let i = 0; i <= nA; i++, k += 3) {
      const a = CAMARA.azimut + Math.PI + (i / nA - 0.5) * arco;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const macizo = suave(fbm(x * 0.0042 + 3.3, z * 0.0042 + 1.7, 4), 0.3, 0.68);
      const paso = 1 - 0.82 * Math.exp(-((Math.atan2(Math.sin(a - AZIMUT_SOL), Math.cos(a - AZIMUT_SOL)) / 0.17) ** 2)); // valle bajo el sol
      const sube = suave(r, r0, 560) * (1 - suave(r, 820, r1) * 0.6);
      const h = -7 + sube * paso * (16 + macizo * 125) * (0.3 + crestas(x * 0.0062, z * 0.0062) * 0.62);
      pos.set([x, h, z], k);
      const banda = suave(Math.sin(h * 0.75 + fbm(x * 0.02, z * 0.02) * 7), -0.2, 0.9);
      c.lerpColors(roca, estrato, banda * 0.55 + fbm(x * 0.03, z * 0.03, 3) * 0.4);
      c.toArray(col, k);
      if (i < nA && j < nR) {
        const p = j * (nA + 1) + i, q = p + nA + 1;
        idx.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(nA >> 1) < 0) { // asegura que las caras miren hacia arriba
    geo.index.array.reverse();
    geo.computeVertexNormals();
  }
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.6 }));
}
