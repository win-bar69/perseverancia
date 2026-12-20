import * as THREE from 'three';
import { RADIO_RUEDA } from './rover.js';
import { alturaSuelo, LIMITE } from './terreno.js';

// El rover real avanza a unos 4 cm/s; aquí va a paso humano para que se pueda jugar.
const VELOCIDAD = 1.5;       // m/s
const RADIO_GIRO = 3.2;      // m, curva más cerrada en marcha
const GIRO_PARADO = 0.4;     // rad/s al girar sobre sí mismo
const acercar = (a, b, paso) => a + THREE.MathUtils.clamp(b - a, -paso, paso);

export function crearConduccion(rover, rocas, rumboInicial) {
  const teclas = new Set();
  const USADAS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  addEventListener('keydown', (e) => {
    if (estado.pausado || e.ctrlKey || e.metaKey || e.altKey || !USADAS.includes(e.code)) return;
    teclas.add(e.code);
    e.preventDefault();
  });
  addEventListener('keyup', (e) => teclas.delete(e.code));
  addEventListener('blur', () => teclas.clear());

  const { ruedas, inversa } = rover.userData;
  const estado = { x: 0, z: 0, rumbo: rumboInicial, v: 0, giro: 0, haConducido: false, enMarcha: false, pausado: false };
  let y = null;
  const normal = new THREE.Vector3(0, 1, 0), normalMeta = new THREE.Vector3();
  const ejeY = new THREE.Vector3(0, 1, 0);
  const qRumbo = new THREE.Quaternion(), qPlano = new THREE.Quaternion();

  // Rocas en una rejilla de 2 m para consultar sólo las cercanas.
  const rejilla = new Map();
  const celda = (x, z) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
  for (const r of rocas) {
    const k = celda(r.x, r.z);
    if (!rejilla.has(k)) rejilla.set(k, []);
    rejilla.get(k).push(r);
  }
  function* cercanas(x, z, alcance = 1) {
    for (let i = -alcance; i <= alcance; i++) {
      for (let j = -alcance; j <= alcance; j++) yield* rejilla.get(celda(x + i * 2, z + j * 2)) ?? [];
    }
  }

  // Altura a la que apoya una rueda: el suelo o la piedra que esté pisando.
  function apoyo(x, z) {
    const suelo = alturaSuelo(x, z);
    let h = 0;
    for (const r of cercanas(x, z)) {
      if (r.alto > 0.25) continue;
      const q = 1 - ((r.x - x) ** 2 + (r.z - z) ** 2) / (r.radio + 0.12) ** 2;
      if (q > 0) h = Math.max(h, r.alto * Math.sqrt(q));
    }
    return suelo + h;
  }

  // Cuánto se mete el rover dentro de rocas que no puede salvar.
  function choque(x, z, rumbo) {
    let peor = 0;
    for (const d of [-0.8, 0.5]) {
      const cx = x + Math.sin(rumbo) * d, cz = z + Math.cos(rumbo) * d;
      for (const r of cercanas(cx, cz, 2)) {
        if (r.alto > 0.25) peor = Math.max(peor, 1.15 + r.radio - Math.hypot(r.x - cx, r.z - cz));
      }
    }
    return peor;
  }

  function actualizar(dt) {
    const avance = teclas.has('KeyW') - teclas.has('KeyS');
    const lado = teclas.has('KeyA') - teclas.has('KeyD'); // + izquierda
    estado.enMarcha = avance !== 0 || lado !== 0;
    estado.haConducido ||= estado.enMarcha;

    const vMeta = avance * VELOCIDAD;
    const signo = avance || Math.sign(Math.abs(estado.v) > 0.05 ? estado.v : 0);
    const giroMeta = signo ? (lado * signo * Math.max(Math.abs(estado.v), 0.3)) / RADIO_GIRO : lado * GIRO_PARADO;

    // Cada esquina se orienta según el movimiento pedido; hasta que no están
    // alineadas el rover no tracciona, igual que el de verdad.
    let desvio = 0;
    for (const r of ruedas) {
      if (!r.gira) continue;
      let meta = r.direccion;
      if (estado.enMarcha) {
        const base = signo * Math.max(Math.abs(estado.v), 0.3);
        meta = Math.atan2(giroMeta * r.z, base - giroMeta * r.x);
        if (meta > Math.PI / 2) meta -= Math.PI;
        if (meta < -Math.PI / 2) meta += Math.PI;
      }
      desvio = Math.max(desvio, Math.abs(meta - r.direccion));
      r.direccion = acercar(r.direccion, meta, dt * 1.3);
      r.pivote.rotation.y = r.direccion;
    }
    const agarre = THREE.MathUtils.clamp(1.25 - desvio * 2, 0, 1);
    estado.v = acercar(estado.v, vMeta * agarre, dt * (avance ? 1.1 : 2.2));
    estado.giro = acercar(estado.giro, giroMeta * agarre, dt * 1.2);

    const rumbo = estado.rumbo + estado.giro * dt;
    const x = estado.x + Math.sin(rumbo) * estado.v * dt;
    const z = estado.z + Math.cos(rumbo) * estado.v * dt;
    const antes = choque(estado.x, estado.z, estado.rumbo), despues = choque(x, z, rumbo);
    if ((despues > 0 && despues > antes) || Math.max(Math.abs(x), Math.abs(z)) > LIMITE) {
      estado.v = estado.giro = 0; // roca grande o borde del terreno
    } else {
      Object.assign(estado, { x, z, rumbo });
    }

    // Asienta el chasis en el plano que mejor se ajusta a los seis apoyos.
    const s = Math.sin(estado.rumbo), c = Math.cos(estado.rumbo);
    let n = 0, sy = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
    for (const r of ruedas) {
      r.mx = estado.x + r.x * c + r.z * s;
      r.mz = estado.z - r.x * s + r.z * c;
      r.alto = apoyo(r.mx, r.mz);
      const dx = r.mx - estado.x, dz = r.mz - estado.z;
      n++; sy += r.alto; sx += dx; sz += dz;
      sxx += dx * dx; szz += dz * dz; sxz += dx * dz; sxy += dx * r.alto; szy += dz * r.alto;
    }
    const mxx = sxx - sx * sx / n, mzz = szz - sz * sz / n, mxz = sxz - sx * sz / n;
    const mxy = sxy - sx * sy / n, mzy = szy - sz * sy / n, det = mxx * mzz - mxz * mxz;
    const px = (mxy * mzz - mzy * mxz) / det, pz = (mzy * mxx - mxy * mxz) / det;
    const p0 = (sy - px * sx - pz * sz) / n;
    const k = y === null ? 1 : 1 - Math.exp(-dt * 9);
    y = y === null ? p0 : y + (p0 - y) * k;
    normal.lerp(normalMeta.set(-px, 1, -pz).normalize(), k).normalize();

    rover.position.set(estado.x, y - 0.012, estado.z); // las ruedas se hunden un poco
    qRumbo.setFromAxisAngle(ejeY, estado.rumbo);
    rover.quaternion.copy(qPlano.setFromUnitVectors(ejeY, normal)).multiply(qRumbo);

    for (const r of ruedas) {
      const plano = p0 + px * (r.mx - estado.x) + pz * (r.mz - estado.z);
      r.eje.position.y += (RADIO_RUEDA + THREE.MathUtils.clamp(r.alto - plano, -0.035, 0.035) - r.eje.position.y) * k;
      // Velocidad del cubo proyectada en la dirección de rodadura.
      r.v = estado.giro * r.z * Math.sin(r.direccion) + (estado.v - estado.giro * r.x) * Math.cos(r.direccion);
      r.eje.rotation.x += (r.v / RADIO_RUEDA) * dt;
    }
    rover.updateMatrixWorld(true);
    inversa.copy(rover.matrixWorld).invert();
  }

  // Con una foto abierta las teclas no mueven el rover.
  function pausar(si) {
    estado.pausado = si;
    teclas.clear();
  }

  return { estado, actualizar, pausar };
}
