# Perseverancia

Un juego en 3D para el navegador: conduces el rover Perseverance por Marte, tomas fotos reales con sus cámaras y lees los datos de su misión.

> **Proyecto de aprendizaje.** Está basado en el curso [Claude Code para Programadores](https://platzi.com/cursos/claude-code-dev/) de Platzi. No es una idea ni una construcción propia: lo realicé para aprender, siguiendo ese curso.

![Control de misión sobre la escena, con el rover al atardecer](docs/control-de-mision.jpg)

## Propósito

Aprender a programar con Claude Code practicando lo que enseña el curso. El ejercicio consiste en acercar la misión a cualquiera, sin conocimientos previos: en vez de leer una tabla de datos o buscar entre miles de fotos, te pones a los mandos del rover y los descubres jugando.

## Qué hace

- **Conducir.** El modelo oficial de la NASA, a tamaño real, se mueve con `W` `A` `S` `D`, se inclina con el terreno y deja huellas.
- **Tomar fotos.** Cuatro cámaras brillan sobre el rover: Mastcam-Z, NavCam, HazCam delantera y WATSON. Al pulsar una se abre una foto real de Marte, con su cámara, su sol (día marciano) y hace cuántos días se tomó. Hay 23.
- **Control de misión.** Distancia recorrida, altura del terreno, inclinación y tiempo de luz entre la Tierra y Marte. Cada dato lleva su valor, la gráfica de toda la misión y una frase que lo explica. La tecla `T` lo oculta.
- **Atardecer marciano.** El sol baja en unos cinco minutos y el cielo se vuelve azulado.

| Foto real de la HazCam delantera | Puesta de sol |
|---|---|
| ![Foto tomada por el rover en Marte](docs/foto-hazcam.jpg) | ![El sol toca el horizonte en el juego](docs/atardecer.jpg) |

## Cómo usarlo

Necesitas [Node.js](https://nodejs.org) 22.12 o posterior.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`.

| Control | Acción |
|---|---|
| `W` `A` `S` `D` | Conducir |
| Clic en un punto brillante | Tomar una foto |
| Clic en la foto, `←` `→`, `Esc` | Ampliar, ver más, volver |
| `T` | Mostrar u ocultar el control de misión |

| Comando | Para qué |
|---|---|
| `npm run check` | Prueba el juego en un Microsoft Edge invisible y guarda imágenes en `capturas/` |
| `npm run fotos` | Vuelve a descargar las fotos elegidas en `scripts/fotos.mjs` |
| `npm run manejos` | Renueva la copia sin conexión del historial de manejos |

## Cómo se construyó

Con [Three.js](https://threejs.org) y [Vite](https://vite.dev), trabajando con Claude Code. Cada mejora pasó por el mismo ciclo: construir, ejecutar `npm run check`, mirar la captura y corregir.

- **Paisaje:** terreno, rocas, cielo y polvo se generan por código.
- **Fotos:** se eligieron a mano a partir de unos 3400 registros de la API de imágenes crudas de la NASA. Solo se recortó el borde negro del sensor.
- **Datos:** siguen el patrón de [Open MCT](https://github.com/nasa/openmct), con nombre, unidad y proveedor para cada uno. Sin conexión se usa una copia y el panel lo avisa.
- **Tiempo de luz:** se calcula con las órbitas publicadas por JPL; frente a JPL Horizons difiere como máximo 0,22 s entre 2021 y 2026.

Para verlo con diagramas, descarga y abre [`como-se-hizo.html`](como-se-hizo.html). Los pasos y las decisiones están en [`PLAN.md`](PLAN.md).

## Qué no es real

El terreno no copia el cráter Jezero. El rover va a 1,5 m/s, cuando el de verdad avanza a unos 4 cm/s. El atardecer va siete veces más rápido, y las frases que describen cada foto son de este proyecto, no de la NASA.

## Créditos

- **Curso en el que se basa:** [Claude Code para Programadores](https://platzi.com/cursos/claude-code-dev/), de Platzi.
- **Modelo 3D, fotografías e historial de manejos:** NASA/JPL-Caltech.

Es un ejercicio personal de aprendizaje, sin relación oficial con Platzi ni con la NASA, ni respaldo suyo.

## Licencia

El código se publica con licencia [MIT](LICENSE). La licencia no cubre el material de terceros, que conserva sus propias condiciones: el contenido del curso de Platzi, el modelo, las fotos y los datos de la NASA (`public/models`, `public/fotos`, `public/datos` y las imágenes de `docs`) y el decodificador Draco de Google (`public/draco`, Apache 2.0).
