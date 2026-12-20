// Datos reales de Percy con el patrón de Open MCT: cada dato es un objeto con nombre,
// unidad y proveedor; el panel sólo pide `request` (historial) o `subscribe` (en vivo)
// y no sabe de dónde sale cada número.
const MANEJOS = '/nasa/manejos.json'; // vite.config.js lo trae de mars.nasa.gov (M20_waypoints.json)
const ATERRIZAJE = Date.parse('2021-02-18T20:55:00Z');
const SOL = 88775.244e3;               // ms que dura un día marciano
const SOL_AL_ATERRIZAR = 15.9 / 24;    // aterrizó a media tarde del sol 0

export const solDe = (ms) => (ms - ATERRIZAJE) / SOL + SOL_AL_ATERRIZAR;
const fechaDe = (sol) => ATERRIZAJE + (sol - SOL_AL_ATERRIZAR) * SOL;

const objeto = (namespace, key, name, unit, proveedor) => ({
  identifier: { namespace, key },
  name,
  proveedor,
  telemetry: {
    values: [
      { key: 'sol', name: 'Sol', hints: { domain: 1 } },
      { key: 'valor', name, unit, hints: { range: 1 } },
    ],
  },
});
export const DATOS = [
  objeto('percy.manejos', 'distancia', 'Distancia recorrida', 'km', 'NASA/JPL'),
  objeto('percy.manejos', 'altura', 'Altura del terreno', 'm', 'NASA/JPL'),
  objeto('percy.manejos', 'inclinacion', 'Inclinación', '°', 'NASA/JPL'),
  objeto('percy.luz', 'luz', 'Tiempo de luz Tierra–Marte', 's', 'En vivo, órbitas de JPL'),
];

export function crearTelemetria() {
  const proveedores = [];
  const busca = (prueba, o) => {
    const p = proveedores.find((q) => q[prueba]?.(o));
    if (!p) throw new Error(`Sin proveedor para ${o.identifier.key}`);
    return p;
  };
  return {
    addProvider: (p) => proveedores.push(p),
    request: async (o) => busca('supportsRequest', o).request(o),
    subscribe: (o, alLlegar) => (proveedores.some((p) => p.supportsSubscribe?.(o))
      ? busca('supportsSubscribe', o).subscribe(o, alLlegar) : () => {}),
  };
}

// --- Proveedor 1: historial de manejos de la NASA. Sin red se usa la copia del proyecto.
export function proveedorManejos() {
  let descarga;
  async function descargar() {
    try {
      const r = await fetch(MANEJOS, { signal: AbortSignal.timeout(8000) });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const puntos = (await r.json()).features.map(({ properties: p }) => [p.sol, p.dist_m, p.elev_geoid, p.tilt]);
      if (!puntos.length) throw new Error('historial vacío');
      return { puntos, copia: null };
    } catch {
      const { guardado, puntos } = await (await fetch(`${import.meta.env.BASE_URL}datos/manejos.json`)).json();
      return { puntos, copia: guardado };
    }
  }
  return {
    supportsRequest: (o) => o.identifier.namespace === 'percy.manejos',
    async request(o) {
      const { puntos, copia } = await (descarga ??= descargar());
      let metros = 0;
      const serie = puntos.map(([sol, tramo, altura, inclinacion]) => {
        metros += tramo; // dist_total_m trae ceros a mitad de un manejo; la suma de tramos da el mismo total
        return { sol, valor: { distancia: metros / 1000, altura, inclinacion }[o.identifier.key] };
      }).filter((d) => Number.isFinite(d.valor) && d.valor > -9999);
      return Object.assign(serie, { copia });
    },
  };
}

// --- Proveedor 2: tiempo de luz. Órbitas keplerianas de JPL (Standish, válidas 1800–2050);
// contrastado con JPL Horizons para toda la misión: error máximo de 0,22 s.
const ORBITAS = { // valor en J2000 y cambio por siglo
  tierra: { a: [1.00000261, 0.00000562], e: [0.01671123, -0.00004392], i: [-0.00001531, -0.01294668], l: [100.46457166, 35999.37244981], p: [102.93768193, 0.32327364], n: [0, 0] },
  marte: { a: [1.52371034, 0.00001847], e: [0.09339410, 0.00007882], i: [1.84969142, -0.00813131], l: [-4.55343205, 19140.30268499], p: [-23.94362959, 0.44441088], n: [49.55953891, -0.29257343] },
};
const SEGUNDOS_POR_UA = 499.004784;
function posicion(orbita, ms) {
  const { sin, cos, sqrt, PI } = Math, g = PI / 180;
  const siglos = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const v = (k) => orbita[k][0] + orbita[k][1] * siglos;
  const e = v('e'), w = (v('p') - v('n')) * g, n = v('n') * g, i = v('i') * g;
  const media = ((v('l') - v('p')) % 360) * g;
  let E = media;
  for (let k = 0; k < 8; k++) E -= (E - e * sin(E) - media) / (1 - e * cos(E));
  const x = v('a') * (cos(E) - e), y = v('a') * sqrt(1 - e * e) * sin(E);
  return [
    (cos(w) * cos(n) - sin(w) * sin(n) * cos(i)) * x + (-sin(w) * cos(n) - cos(w) * sin(n) * cos(i)) * y,
    (cos(w) * sin(n) + sin(w) * cos(n) * cos(i)) * x + (-sin(w) * sin(n) + cos(w) * cos(n) * cos(i)) * y,
    sin(w) * sin(i) * x + cos(w) * sin(i) * y,
  ];
}
export function tiempoDeLuz(ms) {
  const t = posicion(ORBITAS.tierra, ms), m = posicion(ORBITAS.marte, ms);
  return Math.hypot(t[0] - m[0], t[1] - m[1], t[2] - m[2]) * SEGUNDOS_POR_UA;
}
export function proveedorLuz() {
  const ahora = () => ({ sol: solDe(Date.now()), valor: tiempoDeLuz(Date.now()) });
  const esLuz = (o) => o.identifier.namespace === 'percy.luz';
  return {
    supportsRequest: esLuz,
    async request() {
      const fin = ahora(), serie = [];
      for (let sol = 0; sol < fin.sol; sol += 5) serie.push({ sol, valor: tiempoDeLuz(fechaDe(sol)) });
      return [...serie, fin];
    },
    supportsSubscribe: esLuz,
    subscribe(o, alLlegar) {
      const id = setInterval(() => alLlegar(ahora()), 1000);
      return () => clearInterval(id);
    },
  };
}
