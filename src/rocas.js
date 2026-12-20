import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { azar, fbm, ruido, CAMARA, RUMBO_ROVER } from './escena.js';
import { alturaSuelo, CERCANO } from './terreno.js';
import { empolvar } from './materiales.js';

// Roca angulosa: un bloque recortado por planos al azar y erosionado con ruido.
function formaRoca(semilla, detalle) {
  const r = azar(semilla);
  const planos = Array.from({ length: 15 }, () => {
    const y = r() * 2 - 1, a = r() * Math.PI * 2, k = Math.sqrt(1 - y * y);
    return { n: new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k), d: 0.55 + r() * 0.4 };
  });
  let geo = new THREE.IcosahedronGeometry(1, detalle);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let radio = 1.15;
    for (const { n, d } of planos) {
      const c = v.dot(n);
      if (c > 0.05) radio = Math.min(radio, d / c);
    }
    radio *= 0.9 + fbm(v.x * 2.6 + semilla + v.z * 1.3, v.y * 2.6 - v.z * 2.1, 4) * 0.2;
    v.multiplyScalar(radio);
    p.setXYZ(i, v.x, v.y * 0.72, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ¿Queda el punto libre del rover, sus huellas y el recorrido de la cámara?
function despejado(x, z, margen) {
  const u = x * Math.sin(RUMBO_ROVER) + z * Math.cos(RUMBO_ROVER);
  const v = x * Math.cos(RUMBO_ROVER) - z * Math.sin(RUMBO_ROVER);
  if (u > -1.7 - margen && u < 2.4 + margen && Math.abs(v) < 1.45 + margen) return false;
  if (u < 0 && u > -40 && Math.abs(Math.abs(v - Math.sin(u * 0.09) * u * 0.04) - 1.17) < 0.25 + margen) return false;
  if (margen > 0.06 && Math.hypot(x - CERCANO.x, z - CERCANO.z) < CERCANO.r) return false;
  const d = Math.hypot(x, z), ang = Math.atan2(x, z) - CAMARA.azimut;
  return !(d > 7.5 && d < 13 && Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) < 0.36);
}

export function crearRocas() {
  const grupo = new THREE.Group();
  const material = empolvar(new THREE.MeshStandardMaterial({ roughness: 0.92 }), { polvo: 0.55, bajos: 0, rugoso: 1 });
  const r = azar(42);
  const lista = []; // para que el rover las pise o las esquive
  const guia = new THREE.Object3D();
  const color = new THREE.Color();
  const tandas = [
    ...[101, 202, 303].map((semilla) => ({ semilla, detalle: 12, n: 34, grande: true })),
    ...[11, 22, 33, 44, 55, 66].map((semilla) => ({ semilla, detalle: 3, n: 950, grande: false })),
  ];
  for (const { semilla, detalle, n, grande } of tandas) {
    const malla = new THREE.InstancedMesh(formaRoca(semilla, detalle), material, n);
    for (let i = 0; i < n; i++) {
      let x, z, s;
      do {
        const d = grande ? 7 + r() ** 0.8 * 95 : 1.5 + r() ** 1.3 * 110;
        const a = r() * Math.PI * 2;
        x = Math.sin(a) * d; z = Math.cos(a) * d;
        s = grande ? 0.16 + r() ** 2 * Math.min(1.1, d * 0.03) : 0.018 + r() ** 5 * 0.17;
        // Agrupadas en pedregales, con claros de arena entre ellos.
      } while (!despejado(x, z, s) || (!grande && ruido(x * 0.35 + 7, z * 0.35) < r() * 0.8));
      guia.position.set(x, alturaSuelo(x, z) + s * 0.1, z);
      guia.rotation.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5);
      guia.scale.set(s * (0.8 + r() * 0.6), s * (0.65 + r() * 0.5), s * (0.75 + r() * 0.5));
      guia.updateMatrix();
      lista.push({ x, z, radio: Math.max(guia.scale.x, guia.scale.z) * 0.8, alto: s * 0.1 + guia.scale.y * 0.58 });
      malla.setMatrixAt(i, guia.matrix);
      malla.setColorAt(i, color.setHSL(0.045 + r() * 0.025, 0.28 + r() * 0.2, 0.13 + r() * 0.13));
    }
    malla.castShadow = malla.receiveShadow = true;
    malla.frustumCulled = false;
    grupo.add(malla);
  }
  grupo.userData.lista = lista;
  return grupo;
}
