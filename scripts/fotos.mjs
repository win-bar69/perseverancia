// Descarga las fotos elegidas (a mano, mirándolas) desde la API de imágenes crudas de la NASA
// y deja listos public/fotos/*.jpg y src/fotos.json. Uso: npm run fotos
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const API = 'https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&id=';
const ELEGIDAS = {
  Mastcam_Z_cams: [
    ['ZR0_2073_0850969160_988EBY_N0940000ZCAM10072_1100LMJ', 'Cristales que brillan al sol'],
    ['ZR0_2063_0850077570_144EBY_N0930226ZCAM04507_1100LMJ', 'Rocas afiladas en la ladera'],
    ['ZR0_2065_0850261311_956EBY_N0930254ZCAM10066_1100LMJ', 'Una gran losa sobre la arena'],
    ['ZL0_2064_0850173773_430EBY_N0930254ZCAM05065_0480LMJ', 'Las herramientas del rover y el horizonte'],
    ['ZR0_2072_0850875141_785EBY_N0930254ZCAM04513_1100LMJ', 'Rocas redondeadas y porosas'],
    ['ZL0_2064_0850169389_910EBY_N0930254ZCAM10065_1100LMJ', 'Bloques medio enterrados'],
  ],
  NavCams: [
    ['NLF_2072_0850880529_847ECM_N0940000NCAM14072_04_195J', 'La montaña tras la loma'],
    ['NLF_2070_0850717589_351ECM_N0930254NCAM00347_01_195J', 'El brazo trabajando sobre las rocas'],
    ['NLF_2072_0850880186_784ECM_N0940000NCAM02072_01_195J', 'La cubierta del rover y la llanura'],
    ['NLF_2071_0850806309_897ECM_N0930254NCAM00347_04_195J', 'Las huellas de sus ruedas'],
    ['NLF_2068_0850537693_550ECM_N0930254NCAM00347_01_195J', 'El brazo extendido sobre el suelo'],
    ['NLF_2072_0850880442_849ECM_N0940000NCAM14072_04_195J', 'Roca clara bajo la colina'],
  ],
  hazcams_front: [
    ['FLF_2073_0850970963_802ECM_N0940000FHAZ00206_01_295J', 'El brazo y su sombra sobre la roca'],
    ['FLF_2060_0849814260_758ECM_N0930000FHAZ00206_01_295J', 'Los instrumentos, en primer plano'],
    ['FLF_2071_0850808110_804ECM_N0930254FHAZ00206_01_295J', 'Última luz de la tarde'],
    ['FLF_2068_0850537865_133ECM_N0930254FHAZ00206_01_295J', 'La sombra alargada del brazo'],
    ['FLF_2067_0850431610_441ECM_N0930254FHAZ00206_01_295J', 'Una mañana de trabajo'],
  ],
  WATSON: [
    ['SIF_2068_0850539281_312EBY_N0930254SRLC00361_0000LMJ', 'Cristales vistos de muy cerca'],
    ['SIF_2073_0851000150_417EBY_N0940000SRLC08061_0000LMJ', 'De noche, con sus propias luces'],
    ['SIF_2073_0850973414_425EBY_N0940000SRLC02500_0000LMJ', 'Entre el sol y la sombra'],
    ['SIF_2071_0850823495_738EBY_N0930254SRLC08057_0000LMJ', 'Un bulto de roca iluminado de noche'],
    ['SIF_2071_0850822636_007EBY_N0930254SRLC08057_0000LMJ', 'Grietas llenas de arena'],
    ['SIF_2071_0850808211_000EBY_N0930254SRLC00539_0000LMJ', 'Relieves con luz rasante'],
  ],
};

const raiz = new URL('..', import.meta.url);
await mkdir(new URL('public/fotos/', raiz), { recursive: true });
const navegador = await chromium.launch({ channel: 'msedge', headless: true });
const pagina = await navegador.newPage();
const salida = {};
try {
  for (const [pieza, fotos] of Object.entries(ELEGIDAS)) {
    salida[pieza] = [];
    for (const [id, texto] of fotos) {
      const respuesta = await fetch(API + id);
      const foto = (await respuesta.json()).image?.[0]; // al pedir una sola, el campo va en singular
      if (!foto) throw new Error(`La API no devuelve ${id}`);
      const original = await fetch(foto.image_files.full_res);
      if (!original.ok) throw new Error(`HTTP ${original.status}: ${foto.image_files.full_res}`);
      const datos = `data:image/png;base64,${Buffer.from(await original.arrayBuffer()).toString('base64')}`;
      // De PNG a JPEG sin tocar el color. Sólo se recorta el marco negro del sensor, si lo hay.
      const { jpeg, ancho, alto } = await pagina.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        const x = c.getContext('2d', { willReadFrequently: true });
        c.width = img.width; c.height = img.height;
        x.drawImage(img, 0, 0);
        const { data } = x.getImageData(0, 0, c.width, c.height);
        const negra = (desde, paso, n) => {
          let s = 0;
          for (let i = 0; i < n; i++) { const k = (desde + i * paso) * 4; s += data[k] + data[k + 1] + data[k + 2]; }
          return s / n / 3 < 7;
        };
        const W = c.width, H = c.height, TOPE = 48;
        let iz = 0, de = 0, ar = 0, ab = 0;
        for (let i = 0; i < TOPE; i++) { // hasta la última línea negra: el borde puede traer ruido
          if (negra(i, W, H)) iz = i + 1;
          if (negra(W - 1 - i, W, H)) de = i + 1;
          if (negra(i * W, 1, W)) ar = i + 1;
          if (negra((H - 1 - i) * W, 1, W)) ab = i + 1;
        }
        if (iz + de + ar + ab) { iz += 2; de += 2; ar += 2; ab += 2; }
        const s = document.createElement('canvas');
        s.width = W - iz - de; s.height = H - ar - ab;
        s.getContext('2d').drawImage(img, -iz, -ar);
        return { jpeg: s.toDataURL('image/jpeg', 0.9), ancho: s.width, alto: s.height };
      }, datos);
      const bytes = Buffer.from(jpeg.split(',')[1], 'base64');
      await writeFile(new URL(`public/fotos/${id}.jpg`, raiz), bytes);
      salida[pieza].push({ id, texto, sol: foto.sol, fecha: `${foto.date_taken_utc.slice(0, 19)}Z`, ancho, alto, enlace: foto.link });
      console.log(`${pieza} · sol ${foto.sol} · ${ancho}×${alto} · ${(bytes.length / 1024).toFixed(0)} KB · ${texto}`);
    }
  }
  await writeFile(new URL('src/fotos.json', raiz), `${JSON.stringify(salida, null, 2)}\n`);
} finally {
  await navegador.close();
}
