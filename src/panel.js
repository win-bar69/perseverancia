// Control de misión: cuatro datos reales de Percy, cada uno con su valor, la gráfica de
// toda la misión y una frase. La tecla T lo oculta.
import './panel.css';
import { DATOS, crearTelemetria, proveedorManejos, proveedorLuz, solDe } from './telemetria.js';

const num = (v, decimales = 0) => {
  const s = Math.abs(v).toFixed(decimales);
  return (v < 0 && Number(s) !== 0 ? '−' : '') + s.replace('.', ',');
};
const minutos = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s`; };
const MARATON = 42.195;

// Cómo se escribe cada dato, desde dónde arranca su eje y qué significa.
const VISTA = {
  distancia: {
    texto: (v) => `${num(v, 2)} km`, eje: (v) => `${num(v)} km`, base: 0,
    frase: (s) => `Todo lo que ha rodado desde que aterrizó en 2021${s.at(-1).valor > MARATON ? ': ya supera los 42,2 km de una maratón.' : '.'}`,
  },
  altura: {
    texto: (v) => `${num(v)} m`, eje: (v) => `${num(v)} m`,
    frase: (s) => {
      const sube = s.at(-1).valor - s[0].valor;
      return `Está ${num(Math.abs(sube))} m más ${sube < 0 ? 'abajo' : 'arriba'} que donde aterrizó.${
        s.at(-1).valor < 0 ? ' El menos indica que sigue bajo el nivel cero de Marte.' : ''}`;
    },
  },
  inclinacion: {
    texto: (v) => `${num(v, 1)}°`, eje: (v) => `${num(v)}°`, base: 0, barras: true,
    frase: (s) => {
      const v = s.at(-1).valor, r = s.reduce((a, d) => (d.valor > a.valor ? d : a));
      return `Está aparcado ${v < 5 ? 'casi en llano' : v < 12 ? 'en una cuesta suave' : 'en una cuesta fuerte'}. Su récord: ${num(r.valor, 1)}° en el sol ${r.sol}.`;
    },
  },
  luz: {
    texto: minutos, eje: (v) => `${num(v / 60)} min`, base: 0,
    frase: (s) => `Una orden enviada ahora le llega a las ${
      new Date(Date.now() + s.at(-1).valor * 1000).toLocaleTimeString('es', { hour12: false })}. Por eso nadie lo conduce en directo.`,
  },
};

const crear = (etiqueta, clase, padre, texto = '') => {
  const e = document.createElement(etiqueta);
  e.className = clase;
  e.textContent = texto;
  padre?.append(e);
  return e;
};
const pon = (e, texto) => { if (e.textContent !== texto) e.textContent = texto; };

function crearGrafica(padre, dato, vista) {
  const caja = crear('div', 'grafica', padre);
  const alto = crear('span', 'eje alto', caja), bajo = crear('span', 'eje bajo', caja);
  const trazo = crear('div', 'trazo', caja);
  const desde = crear('span', 'eje desde', caja, 'Aterrizaje'), hasta = crear('span', 'eje hasta', caja);
  trazo.innerHTML = '<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path class="relleno"/><path class="linea"/></svg>';
  const punto = crear('i', 'punto-final', trazo), guia = crear('i', 'guia', trazo), globo = crear('span', 'globo', trazo);
  trazo.setAttribute('role', 'img');
  let serie = [], x, y;

  trazo.addEventListener('pointermove', (e) => {
    if (!serie.length) return;
    const r = trazo.getBoundingClientRect();
    const sol = ((e.clientX - r.left) / r.width) * solDe(Date.now());
    const d = serie.reduce((a, b) => (Math.abs(b.sol - sol) < Math.abs(a.sol - sol) ? b : a));
    guia.style.left = `${x(d.sol) / 10}%`;
    globo.style.left = `${Math.min(80, Math.max(20, x(d.sol) / 10))}%`;
    globo.replaceChildren(crear('b', '', null, vista.texto(d.valor)), ` sol ${Math.floor(d.sol)}`);
    trazo.classList.add('leyendo');
  });
  trazo.addEventListener('pointerleave', () => trazo.classList.remove('leyendo'));

  return function dibujar(nueva) {
    serie = nueva;
    const hoy = solDe(Date.now()), valores = serie.map((d) => d.valor);
    const min = vista.base ?? Math.min(...valores), max = Math.max(...valores);
    x = (sol) => (sol / hoy) * 1000;
    y = (v) => 97 - ((v - min) / (max - min || 1)) * 94;
    const p = serie.map((d) => `${x(d.sol).toFixed(1)} ${y(d.valor).toFixed(1)}`);
    const [relleno, linea] = trazo.querySelectorAll('path');
    if (vista.barras) { // una parada por raya: entre paradas no hay medida que unir
      linea.setAttribute('d', serie.map((d, i) => `M${p[i]}V97`).join(''));
      linea.classList.add('barras');
    } else {
      linea.setAttribute('d', `M${p.join('L')}`);
      relleno.setAttribute('d', `M${x(serie[0].sol)} 100L${p.join('L')}V100Z`);
    }
    const fin = serie.at(-1);
    punto.style.left = `${x(fin.sol) / 10}%`;
    punto.style.top = `${y(fin.valor)}%`;
    pon(alto, vista.eje(max));
    pon(bajo, vista.eje(min));
    pon(hasta, `Hoy, sol ${Math.floor(hoy)}`);
    trazo.setAttribute('aria-label', `${dato.name} en toda la misión: entre ${vista.eje(Math.min(...valores))} y ${vista.eje(max)}; ahora, ${vista.texto(fin.valor)}.`);
  };
}

export function crearPanel({ bloqueado }) {
  const telemetria = crearTelemetria();
  telemetria.addProvider(proveedorManejos());
  telemetria.addProvider(proveedorLuz());

  const panel = crear('section', 'mision', document.body);
  panel.setAttribute('aria-label', 'Control de misión');
  for (const dato of DATOS) {
    const vista = VISTA[dato.identifier.key];
    const ficha = crear('article', 'dato', panel);
    ficha.dataset.dato = dato.identifier.key;
    ficha.dataset.estado = 'esperando';
    const cabeza = crear('header', '', ficha);
    crear('h2', '', cabeza, dato.name);
    const fuente = crear('span', 'fuente', cabeza, dato.proveedor);
    const valor = crear('p', 'valor', ficha, '…');
    const dibujar = crearGrafica(ficha, dato, vista);
    const frase = crear('p', 'frase', ficha, 'Recibiendo datos…');

    telemetria.request(dato).then((serie) => {
      const escribir = () => { pon(valor, vista.texto(serie.at(-1).valor)); pon(frase, vista.frase(serie)); };
      dibujar(serie);
      escribir();
      if (serie.copia !== undefined) {
        pon(fuente, `${dato.proveedor}${serie.copia ? `, copia del ${serie.copia}` : ''} · sol ${serie.at(-1).sol}`);
      }
      Object.assign(ficha.dataset, { estado: 'listo', puntos: serie.length, origen: serie.copia ? 'copia' : 'directo' });
      telemetria.subscribe(dato, (d) => { serie[serie.length - 1] = d; escribir(); });
    }).catch(() => {
      ficha.dataset.estado = 'fallo';
      pon(valor, 'Sin señal');
      pon(frase, 'No se pudo leer este dato. Recarga la página para volver a intentarlo.');
    });
  }

  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || bloqueado()) return;
    panel.classList.toggle('oculta');
  });
}
