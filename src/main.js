import * as THREE from 'three';
import { CAMARA, DIR_SOL, RUMBO_ROVER } from './escena.js';
import { crearTerreno, crearMontanas, alturaSuelo } from './terreno.js';
import { crearCielo, instalarBruma, orientarBruma } from './cielo.js';
import { crearSol } from './sol.js';
import { cargarRover, CAMARAS } from './rover.js';
import { crearConduccion } from './conduccion.js';
import { crearHuellas } from './huellas.js';
import { crearRocas } from './rocas.js';
import { crearPolvo } from './polvo.js';
import { crearAcabado } from './acabado.js';
import { crearFotos } from './fotos.js';
import { crearPanel } from './panel.js';
import { crearPuesta } from './puesta.js';

const tiempos = {};
const anota = (nombre) => { tiempos[nombre] = Math.round(performance.now()); };
let conduccion;
crearPanel({ bloqueado: () => conduccion?.estado.pausado }); // pide los datos mientras se prepara la escena
const descarga = cargarRover().finally(() => anota('rover')); // en paralelo con el paisaje

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
instalarBruma(scene);
const camara = new THREE.PerspectiveCamera(CAMARA.fov, 1, 0.1, 3000);

const tarde = crearSol(); // pone DIR_SOL en su sitio: va antes que el cielo
const LUZ_TARDE = new THREE.Color(0xffdcb8), LUZ_OCASO = new THREE.Color(0xbfd4f2);
const sol = new THREE.DirectionalLight(LUZ_TARDE, 5);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
Object.assign(sol.shadow.camera, { left: -30, right: 30, top: 12, bottom: -12, near: 5, far: 180 });
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.03;
const relleno = new THREE.DirectionalLight(0xffd8c0, 1.1); // llega desde el lado de la cámara
scene.add(sol, sol.target, relleno, relleno.target);

const cielo = crearCielo();
// El cielo y un suelo rojizo iluminan la escena por reflejo.
const entorno = new THREE.Scene();
const suelo = new THREE.Mesh(new THREE.CircleGeometry(1400, 48), new THREE.MeshBasicMaterial({ color: 0x8a5436 }));
suelo.rotation.x = -Math.PI / 2;
suelo.position.y = -4;
entorno.add(cielo.clone(), suelo);
scene.environmentIntensity = 1.1;

const polvo = crearPolvo();
const terreno = crearTerreno();
const rocas = crearRocas();
scene.add(cielo, terreno, crearMontanas(), rocas, polvo);
anota('paisaje');

// Todo lo que cambia al bajar el sol. Los reflejos se rehacen cada medio grado.
const generador = new THREE.PMREMGenerator(renderer), colorSuelo = suelo.material.color.clone();
let reflejos = null, alturaReflejos = Infinity;
function iluminar() {
  const { altura, luz, directa, ocaso } = tarde.estado;
  orientarBruma(scene);
  sol.intensity = 5 * directa;
  sol.color.lerpColors(LUZ_TARDE, LUZ_OCASO, ocaso);
  polvo.userData.iluminar(luz);
  renderer.toneMappingExposure = 1.15 + 0.75 * ocaso; // el ojo se acostumbra a la penumbra
  if (Math.abs(altura - alturaReflejos) < 0.5) return;
  alturaReflejos = altura;
  suelo.material.color.copy(colorSuelo).multiplyScalar(luz);
  const anterior = reflejos;
  reflejos = generador.fromScene(entorno, 0.02, 0.1, 2000);
  scene.environment = reflejos.texture;
  anterior?.dispose();
}
iluminar();

const rover = await descarga;
scene.add(rover);
console.log(`Cámaras del rover (${rover.userData.camaras.length} piezas):\n${
  rover.userData.camaras.map((c) => `  ${c.name} — ${CAMARAS[c.name]}`).join('\n')}`);

conduccion = crearConduccion(rover, rocas.userData.lista, RUMBO_ROVER);
const huellas = crearHuellas(renderer);
huellas.rastroPrevio(RUMBO_ROVER);
const acabado = crearAcabado(renderer, scene, camara);

// Al tomar una foto, la vista se acerca a la cámara elegida del rover.
const acercamiento = { punto: null, k: 0, meta: 0 };
const fotos = crearFotos({
  rover,
  camara,
  // Con una foto abierta también se detiene el sol, para no perderse el atardecer.
  alAbrir: (punto) => { conduccion.pausar(true); Object.assign(acercamiento, { punto, meta: 1 }); },
  alCerrar: () => { conduccion.pausar(false); acercamiento.meta = 0; },
});

const actualizarPuesta = crearPuesta(tarde);

// Cámara: plano de cine mientras nadie conduce; al arrancar se coloca detrás y sigue al rover.
const vista = { azimut: CAMARA.azimut, distancia: CAMARA.distancia, altura: CAMARA.altura, lado: 1.1, foco: 1.5, mezcla: 0 };
const derecha = new THREE.Vector3(), objetivo = new THREE.Vector3(), centro = new THREE.Vector3();
const angulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function colocarCamara(t, dt) {
  const { estado } = conduccion;
  const suaviza = (ritmo) => 1 - Math.exp(-dt * ritmo);
  centro.lerp(rover.position, dt ? suaviza(7) : 1);
  if (estado.haConducido) {
    vista.mezcla += (1 - vista.mezcla) * suaviza(0.9);
    if (estado.enMarcha) vista.azimut += angulo(estado.rumbo + Math.PI - 0.3 - vista.azimut) * suaviza(1.1);
    vista.distancia += (10 - vista.distancia) * suaviza(0.9);
    vista.altura += (2.6 - vista.altura) * suaviza(0.9);
    vista.lado += (0 - vista.lado) * suaviza(0.9);
    vista.foco += (1.15 - vista.foco) * suaviza(0.9);
  }
  const libre = 1 - vista.mezcla; // vaivén lento del plano inicial
  const a = vista.azimut + (Math.sin(t * 0.09) * 0.1 - 0.12) * libre;
  const d = vista.distancia + Math.sin(t * 0.06) * 0.7 * libre;
  camara.position.set(centro.x + Math.sin(a) * d, 0, centro.z + Math.cos(a) * d);
  camara.position.y = Math.max(centro.y + vista.altura + Math.sin(t * 0.05) * 0.15 * libre,
    alturaSuelo(camara.position.x, camara.position.z) + 0.7);
  derecha.set(Math.cos(a), 0, -Math.sin(a));
  objetivo.set(centro.x, centro.y + vista.foco, centro.z).addScaledVector(derecha, vista.lado);
  acercamiento.k += (acercamiento.meta - acercamiento.k) * suaviza(5);
  if (acercamiento.k < 0.001) acercamiento.k = 0;
  if (acercamiento.k) objetivo.lerp(acercamiento.punto.mundo, acercamiento.k);
  const zoom = 1 + acercamiento.k * 1.6;
  if (zoom !== camara.zoom) { camara.zoom = zoom; camara.updateProjectionMatrix(); }
  camara.lookAt(objetivo);
  camara.updateMatrixWorld();

  // El cielo, la luz y las sombras acompañan al rover.
  cielo.position.copy(camara.position);
  sol.target.position.copy(centro);
  sol.position.copy(centro).addScaledVector(DIR_SOL, 80);
  sol.position.y = Math.max(sol.position.y, centro.y + 1.5); // ya apagada, no baja del suelo
  // A contraluz ayuda a leer el rover; con el sol a la espalda sobra.
  relleno.intensity = 1.1 * tarde.estado.luz * THREE.MathUtils.smoothstep(-(Math.sin(a) * DIR_SOL.x + Math.cos(a) * DIR_SOL.z), -0.6, 0.6);
  relleno.target.position.copy(centro);
  relleno.position.set(centro.x + Math.sin(a - 0.8) * 9, centro.y + 4, centro.z + Math.cos(a - 0.8) * 9);
}

function redimensionar() {
  camara.aspect = innerWidth / innerHeight;
  // En pantallas estrechas se abre el ángulo para que el rover no se corte.
  const medio = Math.tan(THREE.MathUtils.degToRad(CAMARA.fov / 2)) * Math.max(1, 1.6 / camara.aspect);
  camara.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(medio));
  camara.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  acabado.tamano(innerWidth, innerHeight);
}
addEventListener('resize', redimensionar);
redimensionar();

const reloj = new THREE.Timer();
let cuadros = 0, desfase = 0;
renderer.setAnimationLoop((marca) => {
  reloj.update(marca);
  if (!cuadros) desfase = -reloj.getElapsed(); // el plano empieza cuando se ve
  const t = reloj.getElapsed() + desfase;
  const dt = cuadros ? Math.min(reloj.getDelta(), 0.05) : 0;
  conduccion.actualizar(dt);
  if (cuadros && !conduccion.estado.pausado) tarde.avanzar(Math.min(reloj.getDelta(), 1)); // cuenta en tiempo de reloj
  iluminar();
  huellas.actualizar(rover.userData.ruedas, conduccion.estado.rumbo);
  colocarCamara(t, dt);
  fotos.actualizar();
  actualizarPuesta();
  polvo.userData.animar(t, centro);
  acabado.dibujar(t);
  if (++cuadros === 3) {
    document.body.classList.add('listo');
    anota('primer plano');
    window.__listo = true;
  }
  if (conduccion.estado.haConducido) document.body.classList.add('conduciendo');
});

// Acceso para `npm run check`.
window.__escena = {
  tiempos,
  irA: (t) => { desfase = t - reloj.getElapsed(); },
  camara: () => camara.position.toArray(),
  sol: () => ({ ...tarde.estado }),
  ponerSol: (altura) => tarde.ponerA(altura),
  rover: () => ({ ...conduccion.estado, alto: new THREE.Box3().setFromObject(rover, true).getSize(new THREE.Vector3()).y }),
};
