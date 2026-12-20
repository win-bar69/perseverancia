// Guarda una copia ligera del historial de manejos, para cuando no hay conexión. Uso: npm run manejos
import { mkdir, writeFile } from 'node:fs/promises';
const r = await fetch('https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json');
if (!r.ok) throw new Error(`HTTP ${r.status}`);
const puntos = (await r.json()).features.map(({ properties: p }) => [p.sol, p.dist_m, p.elev_geoid, p.tilt]);
const guardado = new Date().toLocaleDateString('es');
await mkdir(new URL('../public/datos/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/datos/manejos.json', import.meta.url), JSON.stringify({ guardado, puntos }));
console.log(`${puntos.length} posiciones, hasta el sol ${puntos.at(-1)[0]}`);
