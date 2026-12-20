import { defineConfig } from 'vite';

// El servidor descarga el historial de manejos y lo entrega a la página: la NASA no siempre
// envía el permiso (CORS) para leerlo directamente. Se guarda una hora para no repetirlo.
const MANEJOS = 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json';
let guardado = null;
async function entregarManejos(peticion, respuesta) {
  try {
    if (!guardado || Date.now() - guardado.hora > 3600e3) {
      const r = await fetch(MANEJOS, { signal: AbortSignal.timeout(7000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      guardado = { hora: Date.now(), datos: await r.text() };
    }
    respuesta.setHeader('Content-Type', 'application/json');
    respuesta.end(guardado.datos);
  } catch { // sin conexión: la página usará su copia
    respuesta.statusCode = 204;
    respuesta.end();
  }
}
const manejos = {
  name: 'manejos-nasa',
  configureServer: (s) => { s.middlewares.use('/nasa/manejos.json', entregarManejos); },
  configurePreviewServer: (s) => { s.middlewares.use('/nasa/manejos.json', entregarManejos); },
};

export default defineConfig({
  plugins: [manejos],
  server: { port: 5173, watch: { ignored: ['**/capturas/**', '**/*.md'] } },
  // Preoptimizar evita que Vite recargue la página a mitad de la primera visita.
  optimizeDeps: {
    include: [
      'three',
      'three/addons/geometries/RoundedBoxGeometry.js',
      'three/addons/utils/BufferGeometryUtils.js',
      'three/addons/loaders/GLTFLoader.js',
      'three/addons/loaders/DRACOLoader.js',
      'three/addons/postprocessing/EffectComposer.js',
      'three/addons/postprocessing/RenderPass.js',
      'three/addons/postprocessing/UnrealBloomPass.js',
      'three/addons/postprocessing/OutputPass.js',
      'three/addons/postprocessing/ShaderPass.js',
    ],
  },
});
