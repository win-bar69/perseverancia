// Parámetros de composición compartidos y ruido determinista.
import * as THREE from 'three';

export const CAMARA = { azimut: 0.6, distancia: 10.2, altura: 1.5, fov: 31 };
export const RUMBO_ROVER = CAMARA.azimut - 0.95; // vista de tres cuartos, mirando a la izquierda

// Sol bajo, detrás del rover y a la derecha del encuadre.
export const AZIMUT_SOL = CAMARA.azimut + Math.PI - 0.34;
export const ALTURA_SOL = 8.5; // grados al empezar
export const DIR_SOL = new THREE.Vector3(); // la mueve sol.js

export const COLOR_BRUMA = new THREE.Color(0xbd8c6a);
export const COLOR_POLVO = new THREE.Color(0xa8714c);

// Generador pseudoaleatorio con semilla: la escena es idéntica en cada carga.
export function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// `periodo` (opcional, entero) hace que el ruido se repita sin costuras.
export function ruido(x, y, periodo = 0) {
  let xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  let xj = xi + 1, yj = yi + 1;
  if (periodo) {
    xi = ((xi % periodo) + periodo) % periodo; yi = ((yi % periodo) + periodo) % periodo;
    xj = (xi + 1) % periodo; yj = (yi + 1) % periodo;
  }
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xj, yi), c = hash(xi, yj), d = hash(xj, yj);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, octavas = 5) {
  let suma = 0, amp = 0.5;
  for (let i = 0; i < octavas; i++) {
    suma += amp * ruido(x, y);
    x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; amp *= 0.5;
  }
  return suma;
}

// Ruido con crestas afiladas, para montañas erosionadas (0..1 aprox.).
export function crestas(x, y, octavas = 6) {
  let suma = 0, amp = 0.5, peso = 1;
  for (let i = 0; i < octavas; i++) {
    let n = 1 - Math.abs(ruido(x, y) * 2 - 1);
    n *= n * peso;
    peso = Math.min(1, n * 1.8);
    suma += n * amp;
    const nx = x * 1.62 + y * 1.22 + 3.7;
    y = y * 1.62 - x * 1.22 + 8.1; x = nx; amp *= 0.5;
  }
  return suma;
}
