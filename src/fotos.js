// Las cámaras de Percy: puntos que brillan sobre sus piezas y, al pulsarlos, una foto real de Marte.
import * as THREE from 'three';
import './fotos.css';
import FOTOS from './fotos.json';

const NOMBRES = {
  Mastcam_Z_cams: ['Mastcam-Z', 'Los ojos a color del mástil'],
  NavCams: ['NavCam', 'Mira el camino y el horizonte'],
  hazcams_front: ['HazCam delantera', 'Vigila el suelo ante las ruedas'],
  WATSON: ['WATSON', 'La lupa del brazo robótico'],
};
const SEPARACION = 30; // px mínimos entre dos puntos, para poder acertar con el mouse
const reducido = matchMedia('(prefers-reduced-motion: reduce)');
const espera = (ms) => new Promise((fin) => setTimeout(fin, ms));

function crear(etiqueta, clase, padre, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  padre?.append(e);
  return e;
}

// Días de calendario entre la foto y hoy.
export function haceCuanto(fecha, ahora = new Date()) {
  const dia = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const n = Math.max(0, Math.round((dia(ahora) - dia(new Date(fecha))) / 86400000));
  return n === 0 ? 'hoy' : n === 1 ? 'hace 1 día' : `hace ${n} días`;
}

// Punto de la pieza, en ejes del rover. Mastcam-Z y NavCam comparten la cabeza del mástil:
// se toma la lente de un extremo distinto en cada una para que no se pisen.
function ancla(rover, pieza, extremo) {
  const v = new THREE.Vector3();
  const aRover = rover.matrixWorld.clone().invert();
  if (extremo) {
    let mejor = null;
    pieza.traverse((o) => {
      if (!o.isMesh || !/^glass/.test(o.material.name)) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(aRover);
        if (!mejor || v.x * extremo > mejor.x * extremo) mejor = v.clone();
      }
    });
    if (mejor) return mejor;
  }
  return new THREE.Box3().setFromObject(pieza, true).getCenter(v).applyMatrix4(aRover).clone();
}

// Chasquido de obturador: dos golpes cortos de ruido filtrado.
let audio;
function sonidoObturador() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (const [retraso, tono, volumen] of [[0, 2600, 0.3], [0.085, 1700, 0.22]]) {
      const n = Math.floor(audio.sampleRate * 0.05);
      const ruido = audio.createBuffer(1, n, audio.sampleRate);
      const d = ruido.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 6;
      const fuente = audio.createBufferSource(), filtro = audio.createBiquadFilter(), nivel = audio.createGain();
      fuente.buffer = ruido;
      filtro.type = 'bandpass';
      filtro.frequency.value = tono;
      nivel.gain.value = volumen;
      fuente.connect(filtro).connect(nivel).connect(audio.destination);
      fuente.start(audio.currentTime + retraso);
    }
  } catch { /* sin sonido la foto se toma igual */ }
}

export function crearFotos({ rover, camara, alAbrir, alCerrar }) {
  // --- puntos sobre el rover
  const capa = crear('div', 'puntos', document.body);
  const extremos = { Mastcam_Z_cams: 1, NavCams: -1 };
  rover.updateMatrixWorld(true);
  const puntos = Object.keys(NOMBRES).map((pieza) => {
    const objeto = rover.getObjectByName(pieza);
    const boton = crear('button', 'punto', capa);
    boton.type = 'button';
    boton.dataset.pieza = pieza;
    boton.setAttribute('aria-label', `Tomar una foto con ${NOMBRES[pieza][0]}`);
    const rotulo = crear('span', 'punto-nombre', boton);
    crear('b', '', rotulo, NOMBRES[pieza][0]);
    crear('i', '', rotulo, NOMBRES[pieza][1]);
    boton.addEventListener('click', () => abrir(pieza));
    return { pieza, boton, local: ancla(rover, objeto, extremos[pieza]), mundo: new THREE.Vector3(), x: 0, y: 0 };
  });
  const frente = new THREE.Vector3(), haciaCamara = new THREE.Vector3(), p = new THREE.Vector3();

  function actualizar() {
    if (abierta) return;
    frente.set(0, 0, 1).transformDirection(rover.matrixWorld);
    haciaCamara.subVectors(camara.position, rover.position).normalize();
    for (const q of puntos) {
      q.mundo.copy(q.local).applyMatrix4(rover.matrixWorld);
      p.copy(q.mundo).project(camara);
      q.x = (p.x * 0.5 + 0.5) * innerWidth;
      q.y = (-p.y * 0.5 + 0.5) * innerHeight;
    }
    for (let i = 0; i < puntos.length; i++) {
      for (let j = i + 1; j < puntos.length; j++) {
        const a = puntos[i], b = puntos[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= SEPARACION) continue;
        const k = (SEPARACION - d) / 2, ux = d > 0.5 ? dx / d : 1, uy = d > 0.5 ? dy / d : 0;
        a.x -= ux * k; a.y -= uy * k; b.x += ux * k; b.y += uy * k;
      }
    }
    for (const q of puntos) {
      q.boton.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      // Vistas desde atrás, las piezas delanteras quedan tapadas: su punto se atenúa.
      const tapada = (q.pieza === 'hazcams_front' || q.pieza === 'WATSON') && frente.dot(haciaCamara) < -0.25;
      q.boton.classList.toggle('tapado', tapada);
    }
  }

  // --- visor
  const visor = crear('div', 'visor', document.body);
  visor.setAttribute('role', 'dialog');
  visor.setAttribute('aria-modal', 'true');
  visor.hidden = true;
  const copia = crear('figure', 'copia', visor);
  const marco = crear('button', 'marco', copia);
  marco.type = 'button';
  const pie = crear('figcaption', 'pie', copia);
  const titulo = crear('div', 'pie-titulo', pie);
  const detalle = crear('div', 'pie-detalle', pie);
  const previa = crear('button', 'flecha previa', visor, '‹');
  const siguiente = crear('button', 'flecha siguiente', visor, '›');
  const cerrarBoton = crear('button', 'cerrar', visor, 'Esc · volver');
  for (const b of [previa, siguiente, cerrarBoton]) b.type = 'button';
  previa.setAttribute('aria-label', 'Foto anterior');
  siguiente.setAttribute('aria-label', 'Foto siguiente');
  const obturador = crear('div', 'obturador', document.body);
  const destello = crear('div', 'destello', document.body);

  let abierta = null, indice = 0, turno = 0;
  const ruta = (foto) => `${import.meta.env.BASE_URL}fotos/${foto.id}.jpg`;

  async function mostrar(i, revelado) {
    const mio = ++turno;
    const fotos = FOTOS[abierta];
    indice = (i + fotos.length) % fotos.length;
    const foto = fotos[indice];
    const img = new Image();
    img.alt = `${foto.texto}. Foto de ${NOMBRES[abierta][0]}, sol ${foto.sol}.`;
    img.className = revelado;
    img.src = ruta(foto);
    marco.style.setProperty('--ancho', foto.ancho);
    marco.style.setProperty('--alto', foto.alto);
    titulo.replaceChildren(crear('b', '', null, NOMBRES[abierta][0]), ` · Sol ${foto.sol} · ${haceCuanto(foto.fecha)}`);
    const origen = crear('a', '', null, 'NASA/JPL-Caltech');
    origen.href = foto.enlace;
    origen.target = '_blank';
    origen.rel = 'noreferrer';
    detalle.replaceChildren(`${foto.texto} · ${indice + 1} de ${fotos.length} · `, origen);
    marco.classList.remove('fallo');
    marco.replaceChildren();
    try {
      await img.decode();
    } catch {
      if (mio === turno && abierta) { marco.classList.add('fallo'); marco.textContent = 'No se pudo cargar esta foto'; }
      return;
    }
    if (mio !== turno || !abierta) return;
    marco.replaceChildren(img);
    for (const j of [indice + 1, indice - 1]) new Image().src = ruta(fotos[(j + fotos.length) % fotos.length]); // vecinas
  }

  async function abrir(pieza) {
    if (abierta) return;
    abierta = pieza;
    const mio = ++turno;
    document.body.classList.add('con-foto');
    new Image().src = ruta(FOTOS[pieza][0]);
    alAbrir(puntos.find((q) => q.pieza === pieza));
    if (!reducido.matches) {
      await espera(520); // la cámara de la escena se acerca a la pieza
      if (mio !== turno) return;
      sonidoObturador();
      obturador.classList.add('dispara');
      await espera(130);
      if (mio !== turno) { obturador.classList.remove('dispara'); return; }
      destello.classList.remove('dispara');
      void destello.offsetWidth; // reinicia la animación
      destello.classList.add('dispara');
    }
    visor.hidden = false;
    visor.setAttribute('aria-label', `Fotos de ${NOMBRES[pieza][0]}`);
    marco.focus({ preventScroll: true });
    mostrar(0, 'revelado');
    await espera(160);
    obturador.classList.remove('dispara');
  }

  function cerrar() {
    if (!abierta) return;
    turno++;
    abierta = null;
    visor.hidden = true;
    visor.classList.remove('ampliada');
    obturador.classList.remove('dispara');
    marco.replaceChildren();
    document.body.classList.remove('con-foto');
    document.activeElement?.blur();
    alCerrar();
  }

  const pasar = (d) => { if (abierta && !visor.hidden) mostrar(indice + d, 'revelado rapido'); };
  previa.addEventListener('click', () => pasar(-1));
  siguiente.addEventListener('click', () => pasar(1));
  cerrarBoton.addEventListener('click', cerrar);
  visor.addEventListener('click', (e) => { if (e.target === visor) cerrar(); });
  marco.addEventListener('click', () => {
    if (!marco.querySelector('img')) return;
    visor.classList.toggle('ampliada');
  });
  // Ampliada, la foto llena la pantalla y se recorre moviendo el mouse.
  visor.addEventListener('pointermove', (e) => {
    marco.style.setProperty('--px', `${((e.clientX / innerWidth) * 100).toFixed(1)}%`);
    marco.style.setProperty('--py', `${((e.clientY / innerHeight) * 100).toFixed(1)}%`);
  });
  addEventListener('keydown', (e) => {
    if (!abierta) return;
    if (e.key === 'Escape') cerrar();
    else if (e.key === 'ArrowLeft') pasar(-1);
    else if (e.key === 'ArrowRight') pasar(1);
    else return;
    e.preventDefault();
  });

  return { actualizar };
}
