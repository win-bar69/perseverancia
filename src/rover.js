// Modelo oficial de Perseverance (NASA 3D Resources), a tamaño real: 1 unidad = 1 metro.
// Ejes del modelo: +z delante, +y arriba, +x izquierda.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { empolvar } from './materiales.js';

export const RADIO_RUEDA = 0.264;
// Centros de las seis ruedas. Las cuatro esquinas tienen dirección; las centrales no.
const RUEDAS = [
  { x: 1.063, z: 1.095, gira: true }, { x: -1.063, z: 1.095, gira: true },
  { x: 1.187, z: -0.09, gira: false }, { x: -1.187, z: -0.09, gira: false },
  { x: 1.063, z: -1.165, gira: true }, { x: -1.063, z: -1.165, gira: true },
];

// Piezas del modelo que son cámaras.
export const CAMARAS = {
  Mastcam_Z_cams: 'Mastcam-Z, par estéreo con zoom (cabeza del mástil)',
  NavCams: 'NavCam, cámaras de navegación (cabeza del mástil)',
  lens: 'SuperCam, objetivo del telescopio (cabeza del mástil)',
  hazcams_front: 'HazCam delanteras, evitan obstáculos',
  hazcams_rear: 'HazCam traseras, evitan obstáculos',
  WATSON: 'WATSON, primeros planos (torreta del brazo)',
  Up_Look_Camera: 'cámara del aterrizaje que mira hacia arriba',
  Down_Look_Camera: 'cámara del aterrizaje que mira hacia abajo',
};

// Separa una malla en grupos de piezas sueltas. `clasificar` recibe la caja de cada
// pieza conexa (en ejes del modelo) y devuelve la clave del grupo, o -1.
function repartir(malla, clasificar) {
  const geo = malla.geometry, pos = geo.attributes.position, indice = geo.index.array;
  const v = new THREE.Vector3();
  const vistos = new Map(), raiz = [], cajas = [], de = new Int32Array(pos.count);
  const buscar = (i) => { while (raiz[i] !== i) i = raiz[i] = raiz[raiz[i]]; return i; };
  for (let i = 0; i < pos.count; i++) { // suelda vértices duplicados por las aristas de textura
    v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrixWorld);
    const k = `${Math.round(v.x * 5000)},${Math.round(v.y * 5000)},${Math.round(v.z * 5000)}`;
    if (!vistos.has(k)) {
      vistos.set(k, raiz.length);
      raiz.push(raiz.length);
      cajas.push(new THREE.Box3().expandByPoint(v));
    }
    de[i] = vistos.get(k);
  }
  for (let t = 0; t < indice.length; t += 3) {
    const a = buscar(de[indice[t]]);
    for (const j of [1, 2]) {
      const b = buscar(de[indice[t + j]]);
      if (a !== b) { raiz[b] = a; }
    }
  }
  for (let i = 0; i < raiz.length; i++) if (buscar(i) !== i) cajas[buscar(i)].union(cajas[i]);
  const grupos = new Map(), clave = new Map();
  for (let t = 0; t < indice.length; t += 3) {
    const r = buscar(de[indice[t]]);
    if (!clave.has(r)) clave.set(r, clasificar(cajas[r]));
    const k = clave.get(r);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(indice[t], indice[t + 1], indice[t + 2]);
  }
  const salida = new Map();
  for (const [k, idx] of grupos) {
    const g = new THREE.BufferGeometry();
    for (const [nombre, atributo] of Object.entries(geo.attributes)) g.setAttribute(nombre, atributo);
    g.setIndex(idx);
    const m = new THREE.Mesh(g, malla.material);
    m.applyMatrix4(malla.matrixWorld);
    salida.set(k, m);
  }
  return salida;
}

const mallasDe = (objeto) => {
  const lista = [];
  objeto.traverse((o) => o.isMesh && lista.push(o));
  return lista;
};

function prepararMateriales(modelo, inversa) {
  const hechos = new Set();
  for (const m of mallasDe(modelo)) {
    m.castShadow = m.receiveShadow = true;
    const mat = m.material;
    if (hechos.has(mat)) continue;
    hechos.add(mat);
    if (mat.name === 'transparent') { mat.visible = false; continue; } // guías invisibles del modelo
    if (mat.transmission > 0) { // cristal: lente oscura, mucho más barata que refractar
      mat.transmission = 0;
      mat.color.set(0x0a1626);
      Object.assign(mat, { transparent: false, roughness: 0.05, metalness: 0.9, envMapIntensity: 2.5 });
      continue;
    }
    empolvar(mat, { polvo: 0.28, bajos: 0.3, inversa });
  }
}

export async function cargarRover() {
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const gltf = await new GLTFLoader().setDRACOLoader(draco)
    .loadAsync(`${import.meta.env.BASE_URL}models/perseverance.glb`);
  draco.dispose();
  const modelo = gltf.scene;

  // El modelo llega plegado como en el lanzamiento. A los 2,5 s de su propia animación
  // el mástil está desplegado, las tapas abiertas y el brazo aún recogido: listo para rodar.
  const mezclador = new THREE.AnimationMixer(modelo);
  for (const clip of gltf.animations) {
    const accion = mezclador.clipAction(clip);
    accion.setLoop(THREE.LoopOnce);
    accion.clampWhenFinished = true;
    accion.play();
  }
  mezclador.setTime(2.5);
  modelo.updateMatrixWorld(true);

  const rover = new THREE.Group();
  const inversa = new THREE.Matrix4(); // mundo → rover, para que el polvo viaje pegado a él
  prepararMateriales(modelo, inversa);

  // Un pivote de dirección por rueda y, dentro, el eje que rueda.
  const ruedas = RUEDAS.map((r) => {
    const pivote = new THREE.Group(), eje = new THREE.Group();
    pivote.position.set(r.x, 0, r.z);
    eje.position.y = RADIO_RUEDA;
    pivote.add(eje);
    modelo.add(pivote);
    return { ...r, pivote, eje, direccion: 0 };
  });
  modelo.updateMatrixWorld(true);

  const centro = new THREE.Vector3();
  const mover = (objeto, clasificar, destino) => {
    for (const malla of mallasDe(objeto)) {
      for (const [k, pieza] of repartir(malla, clasificar)) {
        pieza.castShadow = pieza.receiveShadow = true;
        modelo.add(pieza);
        pieza.updateMatrixWorld(true);
        if (k >= 0) destino(ruedas[k]).attach(pieza);
      }
    }
    objeto.removeFromParent();
  };
  const masCercana = (caja) => {
    caja.getCenter(centro);
    let mejor = 0, dMin = Infinity;
    ruedas.forEach((r, i) => {
      const d = Math.hypot(centro.x - r.x, centro.z - r.z);
      if (d < dMin) { dMin = d; mejor = i; }
    });
    return mejor;
  };
  mover(modelo.getObjectByName('Wheels_objs'), masCercana, (r) => r.eje);
  // De la suspensión sólo giran las horquillas: lo que queda bajo el actuador de cada esquina.
  mover(modelo.getObjectByName('suspension'), (caja) => {
    const i = masCercana(caja);
    const r = ruedas[i];
    const enEsquina = r.gira && caja.max.y < 0.665 && Math.abs(centro.z - r.z) < 0.2 && Math.abs(centro.x - r.x) < 0.45;
    return enEsquina ? i : -1;
  }, (r) => r.pivote);

  rover.add(modelo);
  const camaras = Object.keys(CAMARAS).map((nombre) => modelo.getObjectByName(nombre)).filter(Boolean);
  rover.userData = { ruedas, camaras, inversa };
  return rover;
}
