// Huellas de las ruedas, pintadas en una textura que cubre todo el terreno transitable.
// Cada punto guarda en qué parte del dibujo cae (giro de la rueda y posición a lo ancho);
// el material del suelo reconstruye con eso los surcos de los 48 tacos con detalle nítido.
import * as THREE from 'three';
import { ESCALA_HUELLAS, texturaHuellas } from './terreno.js';

const MEDIO_ANCHO = 0.17;
const VUELTA = 1.65; // m que avanza una rueda por vuelta
const MAX = 4096;    // tramos por tanda

export function crearHuellas(renderer) {
  const destino = new THREE.WebGLRenderTarget(4096, 4096, { depthBuffer: false, generateMipmaps: false });
  destino.texture.anisotropy = 4;
  texturaHuellas.value = destino.texture;

  const pos = new THREE.BufferAttribute(new Float32Array(MAX * 6 * 2), 2);
  const dato = new THREE.BufferAttribute(new Float32Array(MAX * 6 * 2), 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', pos);
  geo.setAttribute('dato', dato);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity); // siempre visible
  const malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec2 dato;
      varying vec2 vDato;
      void main() {
        vDato = dato;
        gl_Position = vec4(position.xy * ${(2 / ESCALA_HUELLAS).toFixed(8)}, 0.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vDato;
      void main() {
        float a = vDato.x * ${((2 * Math.PI) / VUELTA).toFixed(8)};
        gl_FragColor = vec4(cos(a) * 0.5 + 0.5, sin(a) * 0.5 + 0.5, vDato.y * 0.5 + 0.5, 1.0);
      }`,
  }));
  malla.frustumCulled = false;
  const escena = new THREE.Scene().add(malla);
  const camara = new THREE.Camera();
  let n = 0;

  function tramo(a, b) {
    if (n >= MAX) volcar();
    const esquinas = [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]];
    esquinas.forEach(([p, lado], i) => {
      pos.setXY(n * 6 + i, p.x + p.lx * lado * MEDIO_ANCHO, p.z + p.lz * lado * MEDIO_ANCHO);
      dato.setXY(n * 6 + i, p.s, lado);
    });
    n++;
  }

  function volcar() {
    if (!n) return;
    geo.setDrawRange(0, n * 6);
    pos.needsUpdate = dato.needsUpdate = true;
    const limpiar = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(destino);
    renderer.render(escena, camara);
    renderer.setRenderTarget(null);
    renderer.autoClear = limpiar;
    n = 0;
  }

  // Parte de la textura vacía.
  const color = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha();
  renderer.setRenderTarget(destino);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.setRenderTarget(null);
  renderer.setClearColor(color, alfa);

  // Rastro del camino que el rover ya traía al empezar la escena.
  function rastroPrevio(rumbo) {
    const fx = Math.sin(rumbo), fz = Math.cos(rumbo);
    for (const lado of [-1.07, 1.07]) {
      let previo = null, s = 0;
      for (let u = -60; u <= -1.1; u += 0.12) {
        const desvio = Math.sin(u * 0.09) * u * 0.04, v = desvio + lado;
        const p = { x: u * fx + v * fz, z: u * fz - v * fx, lx: fz, lz: -fx, s };
        if (previo) { s += Math.hypot(p.x - previo.x, p.z - previo.z); p.s = s; tramo(previo, p); }
        previo = p;
      }
    }
    volcar();
  }

  function actualizar(ruedas, rumbo) {
    for (const r of ruedas) {
      const a = rumbo + r.direccion;
      const p = { x: r.mx, z: r.mz, lx: Math.cos(a), lz: -Math.sin(a), s: r.recorrido ?? 0 };
      if (!r.marca) { r.marca = p; continue; }
      const d = Math.hypot(p.x - r.marca.x, p.z - r.marca.z);
      if (d < 0.03) continue;
      p.s += d * (Math.sign(r.v) || 1);
      r.recorrido = p.s;
      tramo(r.marca, p);
      r.marca = p;
    }
    volcar();
  }

  return { rastroPrevio, actualizar };
}
