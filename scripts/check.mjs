// Verificación: sirve la página, la abre en Edge invisible, guarda capturas, comprueba
// que la escena se mueve, mide los fotogramas por segundo y lista los errores.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ruta = (nombre) => fileURLToPath(new URL(`../capturas/${nombre}`, import.meta.url));
const errores = [];
const avisos = [];
let servidor, navegador;

try {
  // Caché propia para no interferir con un `npm run dev` abierto a la vez.
  servidor = await createServer({
    root: raiz, logLevel: 'error', cacheDir: 'node_modules/.vite-check',
    server: { port: 5199, open: false, hmr: false },
  });
  await servidor.listen();

  // channel 'msedge' usa el Edge instalado: no se descarga ningún navegador.
  navegador = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 } });
  pagina.on('console', (m) => {
    if (m.type() === 'log') console.log(`[página] ${m.text()}`);
    if (m.type() === 'error') errores.push(`consola: ${m.text()}`);
    if (m.type() === 'warning') avisos.push(m.text());
  });
  pagina.on('pageerror', (e) => errores.push(`página: ${e.message}`));
  pagina.on('requestfailed', (r) => errores.push(`petición fallida: ${r.url()}`));
  pagina.on('response', (r) => { if (r.status() >= 400) errores.push(`HTTP ${r.status()}: ${r.url()}`); });

  const inicio = Date.now();
  await pagina.goto(servidor.resolvedUrls.local[0]);
  await pagina.waitForFunction(() => window.__listo === true, null, { timeout: 30000 });
  console.log(`Carga: ${((Date.now() - inicio) / 1000).toFixed(1)} s`, await pagina.evaluate(() => window.__escena.tiempos));
  await pagina.waitForTimeout(1800); // fundido de entrada
  await mkdir(new URL('../capturas/', import.meta.url), { recursive: true });

  // Captura principal y prueba de movimiento: la cámara debe desplazarse sola.
  const antes = await pagina.evaluate(() => window.__escena.camara());
  await pagina.screenshot({ path: ruta('escena.png') });
  const medida = await pagina.evaluate(() => new Promise((fin) => {
    const t0 = performance.now();
    let n = 0;
    const paso = () => {
      n++;
      const dt = performance.now() - t0;
      if (dt < 2000) requestAnimationFrame(paso); else fin(n / (dt / 1000));
    };
    requestAnimationFrame(paso);
  }));
  const despues = await pagina.evaluate(() => window.__escena.camara());
  const recorrido = Math.hypot(...antes.map((v, i) => v - despues[i]));
  if (recorrido < 0.01) errores.push('movimiento: la cámara no se mueve');
  console.log(`Movimiento de cámara: ${recorrido.toFixed(2)} m · Fotogramas: ${medida.toFixed(0)} por segundo`);

  // Control de misión: los cuatro datos con valor real, historial, gráfica y frase; T lo oculta.
  await pagina.waitForFunction(() => [...document.querySelectorAll('.dato')].every((d) => d.dataset.estado !== 'esperando'), null, { timeout: 12000 }).catch(() => {});
  const datos = await pagina.evaluate(() => [...document.querySelectorAll('.dato')].map((d) => ({
    ...d.dataset,
    nombre: d.querySelector('h2').textContent,
    valor: d.querySelector('.valor').textContent,
    frase: d.querySelector('.frase').textContent,
    trazo: d.querySelector('.linea').getAttribute('d')?.length ?? 0,
  })));
  const FORMA = { distancia: /^\d+,\d\d km$/, altura: /^−\d{4} m$/, inclinacion: /^\d+,\d°$/, luz: /^\d+ min \d\d s$/ };
  for (const [clave, forma] of Object.entries(FORMA)) {
    const d = datos.find((x) => x.dato === clave);
    if (d?.estado !== 'listo' || !forma.test(d.valor) || d.puntos < 300 || d.trazo < 1000 || d.frase.length < 20) {
      errores.push(`misión: ${clave} no cargó bien (${JSON.stringify(d)})`);
    } else console.log(`Misión: ${d.nombre} ${d.valor} · ${d.puntos} puntos · ${d.origen} · ${d.frase}`);
    if (d?.origen === 'copia') avisos.push('misión: la NASA no respondió y se usó la copia guardada');
  }
  const misionVisible = () => pagina.evaluate(() => {
    const e = document.querySelector('.mision'), r = e.getBoundingClientRect();
    return getComputedStyle(e).visibility === 'visible' && Number(getComputedStyle(e).opacity) > 0.9 && r.bottom > 50;
  });
  const frase1 = await pagina.textContent('[data-dato="luz"] .frase');
  if (!await misionVisible()) errores.push('misión: el panel no se ve al empezar');
  await pagina.screenshot({ path: ruta('mision.png') });
  await pagina.keyboard.press('t');
  await pagina.waitForTimeout(900);
  if (await misionVisible()) errores.push('misión: T no oculta el panel');
  await pagina.screenshot({ path: ruta('mision-oculta.png') });
  await pagina.keyboard.press('t');
  await pagina.waitForTimeout(1200);
  if (!await misionVisible()) errores.push('misión: T no vuelve a mostrar el panel');
  if (await pagina.textContent('[data-dato="luz"] .frase') === frase1) errores.push('misión: el tiempo de luz no se actualiza en vivo');

  // Cámaras del rover: cada punto debe abrir una foto real y grande.
  const PIEZAS = ['Mastcam_Z_cams', 'NavCams', 'hazcams_front', 'WATSON'];
  const centroDe = (pieza) => pagina.evaluate((p) => {
    const r = document.querySelector(`.punto[data-pieza="${p}"]`).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, pieza);
  const leerFoto = () => pagina.evaluate(() => {
    const img = document.querySelector('.visor:not([hidden]) .marco img');
    return img && { src: img.src, ancho: img.naturalWidth, enPantalla: Math.round(img.getBoundingClientRect().width), pie: document.querySelector('.pie-titulo').textContent };
  });
  for (const pieza of PIEZAS) {
    await pagina.mouse.move(...await centroDe(pieza));
    await pagina.waitForTimeout(350);
    const rotulo = await pagina.evaluate((p) => {
      const e = document.querySelector(`.punto[data-pieza="${p}"] .punto-nombre`);
      return getComputedStyle(e).opacity > 0.9 ? e.querySelector('b').textContent : '';
    }, pieza);
    if (!rotulo) errores.push(`fotos: ${pieza} no muestra su nombre al pasar el mouse`);
    if (pieza === 'Mastcam_Z_cams') await pagina.screenshot({ path: ruta('puntos.png') });
    await pagina.mouse.click(...await centroDe(pieza));
    if (pieza === 'Mastcam_Z_cams') { // a medio revelar
      await pagina.waitForSelector('.marco img', { timeout: 8000 });
      await pagina.waitForTimeout(1300);
      await pagina.screenshot({ path: ruta('revelado.png') });
    }
    await pagina.waitForFunction(() => {
      const img = document.querySelector('.visor:not([hidden]) .marco img');
      return img?.naturalWidth && img.getAnimations().every((a) => a.playState === 'finished');
    }, null, { timeout: 12000 }).catch(() => {});
    const foto = await leerFoto();
    if (!foto || foto.ancho < 1000 || !/ · Sol \d+ · (hoy|hace \d+ días?)$/.test(foto.pie)) {
      errores.push(`fotos: ${pieza} no abre una foto válida (${JSON.stringify(foto)})`);
      await pagina.keyboard.press('Escape');
      continue;
    }
    console.log(`Foto ${rotulo}: "${foto.pie}" · ${foto.ancho} px, ${foto.enPantalla} en pantalla`);
    await pagina.screenshot({ path: ruta(`foto-${pieza}.png`) });
    if (pieza === 'Mastcam_Z_cams') {
      const quieto = await pagina.evaluate(() => window.__escena.rover());
      await pagina.keyboard.press('ArrowRight');
      await pagina.waitForTimeout(1500);
      const otra = await leerFoto();
      if (!otra || otra.src === foto.src) errores.push('fotos: la flecha no pasa a otra foto');
      await pagina.mouse.click(800, 400);
      await pagina.waitForTimeout(300);
      if ((await leerFoto())?.enPantalla < 1590) errores.push('fotos: el clic no amplía');
      await pagina.screenshot({ path: ruta('foto-ampliada.png') });
      await pagina.keyboard.down('w');
      await pagina.waitForTimeout(500);
      await pagina.keyboard.up('w');
      const luego = await pagina.evaluate(() => window.__escena.rover());
      if (Math.hypot(luego.x - quieto.x, luego.z - quieto.z) > 0.01) errores.push('fotos: el rover se mueve con una foto abierta');
    }
    await pagina.keyboard.press('Escape');
    await pagina.waitForTimeout(1300);
    if (await leerFoto()) errores.push('fotos: Esc no vuelve al juego');
  }
  await pagina.mouse.move(5, 5);

  // Atardecer: la cuenta atrás corre y el sol llega al horizonte.
  const sol1 = await pagina.evaluate(() => window.__escena.sol());
  await pagina.waitForTimeout(3000);
  const sol2 = await pagina.evaluate(() => window.__escena.sol());
  if (Math.abs(sol1.faltan - sol2.faltan - 3) > 0.6) errores.push(`sol: en 3 s la cuenta atrás bajó ${(sol1.faltan - sol2.faltan).toFixed(1)} s`);
  for (const [altura, nombre] of [[0.75, 'atardecer.png'], [-3, 'crepusculo.png']]) {
    await pagina.evaluate((a) => window.__escena.ponerSol(a), altura);
    await pagina.waitForTimeout(500);
    await pagina.screenshot({ path: ruta(nombre) });
  }
  await pagina.click('.puesta button');
  await pagina.waitForTimeout(300);
  if ((await pagina.evaluate(() => window.__escena.sol())).fase !== 'baja') errores.push('sol: no se puede repetir el atardecer');

  // Extremos del vaivén de la cámara.
  for (const [t, nombre] of [[17.5, 'escena-derecha.png'], [52.4, 'escena-izquierda.png']]) {
    await pagina.evaluate((s) => window.__escena.irA(s), t);
    await pagina.waitForTimeout(200);
    await pagina.screenshot({ path: ruta(nombre) });
  }
  // Conducción: recto, curva a la izquierda y giro sobre sí mismo.
  const tecla = async (teclas, ms) => {
    for (const k of teclas) await pagina.keyboard.down(k);
    await pagina.waitForTimeout(ms);
    for (const k of teclas) await pagina.keyboard.up(k);
  };
  const p0 = await pagina.evaluate(() => window.__escena.rover());
  await tecla(['w'], 6000);
  await pagina.screenshot({ path: ruta('huellas.png') });
  const p1 = await pagina.evaluate(() => window.__escena.rover());
  await tecla(['w', 'a'], 4500);
  await pagina.screenshot({ path: ruta('conduciendo.png') });
  const p2 = await pagina.evaluate(() => window.__escena.rover());
  await pagina.waitForTimeout(800);
  const p3 = await pagina.evaluate(() => window.__escena.rover());
  await tecla(['d'], 2500);
  await pagina.waitForTimeout(700);
  await pagina.screenshot({ path: ruta('giro.png') });
  const p4 = await pagina.evaluate(() => window.__escena.rover());
  const tramo = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  console.log(`Rover: ${p0.alto.toFixed(2)} m de alto · W avanza ${tramo(p0, p1).toFixed(1)} m · W+A gira ${((p2.rumbo - p1.rumbo) * 57.3).toFixed(0)}° · D parado gira ${((p4.rumbo - p3.rumbo) * 57.3).toFixed(0)}° y se desplaza ${tramo(p3, p4).toFixed(2)} m`);
  if (tramo(p0, p1) < 1) errores.push('conducción: W no hace avanzar al rover');
  if (p2.rumbo - p1.rumbo < 0.2) errores.push('conducción: A no gira a la izquierda');
  if (p4.rumbo - p3.rumbo > -0.1) errores.push('conducción: D no gira a la derecha');
  console.log(`Capturas en: ${ruta('')}`);
} catch (e) {
  errores.push(`verificación: ${e.message}`);
} finally {
  await navegador?.close();
  await servidor?.close();
}

if (avisos.length) console.log(`Avisos (${avisos.length}):\n- ${[...new Set(avisos)].join('\n- ')}`);
console.log(errores.length ? `Errores (${errores.length}):\n- ${errores.join('\n- ')}` : 'Errores de consola: 0');
process.exitCode = errores.length ? 1 : 0;
