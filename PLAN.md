# Plan: paisaje marciano de película con el rover Perseverance

**Origen:** ejercicio de aprendizaje basado en el curso [Claude Code para Programadores](https://platzi.com/cursos/claude-code-dev/) de Platzi; no es una construcción propia.

**Intención:** abrir una página y ver Marte como en una escena de cine, con el rover como protagonista.

## Cómo ver el avance
- **La escena en vivo:** ejecuta `npm run dev` y, en VS Code, `Ctrl+Shift+P` → **Browser: Open Integrated Browser** → `http://localhost:5173`. Se recarga sola con cada cambio guardado.
- **Los pasos:** este archivo (`Ctrl+Shift+V` para verlo con formato). Las casillas se marcan al terminar y verificar cada paso.
- **Las capturas:** carpeta `capturas/`, que se renueva con cada `npm run check`.

## Primera versión (hecha)
- [x] 1. Base del proyecto y `npm run check`
- [x] 2. Terreno, cielo y atmósfera
- [x] 3. Rover y rocas
- [x] 4. Luz, sombras, polvo y encuadre

## Segunda versión: mejorar lo anterior
Puntos flojos de la primera: rover esquemático, RTG que no se distingue, montañas planas como recortes,
rocas de aspecto poligonal, colores muy saturados, cámara demasiado alta y movimiento sin comprobar.

- [x] 5. **Verificación más exigente:** tres capturas en momentos distintos, prueba de que la escena se mueve y fotogramas por segundo
- [x] 6. **Paisaje:** suelo con grano y guijarros, montañas con relieve, bruma que toma el color del cielo, sol más pequeño
- [x] 7. **Rocas angulosas** y polvo acumulado
- [x] 8. **Acabado de cine:** resplandor del sol, grano de película, viñeta y cámara más baja

## Tercera versión: el rover de verdad
- [x] 9. **Modelo oficial de la NASA** en `public/models/perseverance.glb`, a tamaño real (2,70 m de ancho, 2,23 m de alto)
- [x] 10. **Conducción con WASD:** las cuatro ruedas de las esquinas giran, el chasis se inclina con el terreno y las rocas grandes lo detienen
- [x] 11. **Huellas** de los 48 tacos de cada rueda
- [x] 12. **Cámara** que sigue al rover
- [x] 13. **Consola:** nombres de las piezas que son cámaras

## Cuarta versión: las cámaras de Percy
- [x] 14. **Puntos que brillan** sobre Mastcam-Z, NavCam, HazCam delantera y WATSON, con su nombre al pasar el mouse
- [x] 15. **Obturador, flash y revelado;** clic para ampliar, flechas para ver más y Esc para volver
- [x] 16. **23 fotos reales** de la API de la NASA, elegidas mirándolas: a color y sin cielo vacío, sol ni calibración
- [x] 17. **`npm run check`** hace clic en las cuatro cámaras y guarda cada foto abierta

## Quinta versión: control de misión
- [x] 18. **Telemetría al estilo de Open MCT** (`src/telemetria.js`): cada dato con nombre, unidad y proveedor
- [x] 19. **Cuatro datos reales de Percy:** distancia, altura e inclinación (historial de manejos de la NASA) y tiempo de luz Tierra–Marte (calculado en vivo)
- [x] 20. **Panel** con valor, gráfica de toda la misión y frase; la tecla T lo oculta
- [x] 21. **Puesta de sol:** el sol baja y una línea cuenta los minutos que faltan para que toque el horizonte
- [x] 22. **`npm run check`** confirma los cuatro datos, la tecla T y el atardecer

## Verificación
- `npm run check` abre la página en el Edge instalado, invisible y sin descargar ningún navegador.
- Se ejecuta tras cada mejora grande: mirar la captura y corregir, con un máximo de **tres rondas** por mejora.
- Si tras la tercera ronda algo sigue mal, se anota aquí abajo.

## Criterio de listo
Cero errores de consola y una captura que muestre:
1. Terreno con relieve, dunas, rocas y cráteres
2. Montañas lejanas entre la bruma
3. Cielo ocre y sol bajo y pequeño con halo azulado
4. Luz rasante, sombras largas y polvo en suspensión
5. Perseverance reconocible: seis ruedas, mástil con cámaras, brazo y RTG
6. Encuadre de cine: ángulo bajo, bandas negras y cámara en movimiento suave

**Fuera de alcance:** sonido, relieve real de Jezero y publicar en GitHub.

## Bitácora
- La animación del propio modelo despliega el mástil a los 2,5 s; se usa esa postura fija, con el brazo recogido.
- El modelo trae la suspensión rígida: el chasis se inclina entero, pero los brazos de las ruedas no se articulan.
- Velocidad de juego: 1,5 m/s. El rover real va a unos 4 cm/s.
- Se probó un remolino de polvo lejano y se quitó: parecía una mancha.
- Piezas que son cámaras: `Mastcam_Z_cams`, `NavCams`, `lens` (SuperCam), `hazcams_front`, `hazcams_rear`, `WATSON`, `Up_Look_Camera`, `Down_Look_Camera`.
- Las fotos están guardadas en `public/fotos/`, así que no cambian solas. Para renovarlas, se edita la lista de `scripts/fotos.mjs` y se ejecuta `npm run fotos`.
- A las fotos sólo se les recorta el marco negro del sensor; el color es el original de la NASA, de ahí el tono verdoso de NavCam y HazCam.
- El historial de manejos lo descarga el servidor de Vite, porque la NASA no siempre permite leerlo desde otra página. Sin conexión se usa `public/datos/manejos.json`; se renueva con `npm run manejos`.
- Distancia: se suman los tramos (`dist_m`). El total de la NASA (`dist_total_m`) coincide, pero vale 0 en las paradas a mitad de un manejo.
- Tiempo de luz: órbitas keplerianas de JPL, contrastadas con JPL Horizons entre 2021 y 2026; error máximo de 0,22 s.
- El atardecer va 7 veces más rápido que el real y el rumbo del sol es fijo, para conservar el encuadre.
