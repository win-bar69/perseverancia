// El sol de Jezero al final de la tarde: baja con la geometría real, pero acelerado.
import { MathUtils } from 'three';
import { AZIMUT_SOL, ALTURA_SOL, DIR_SOL } from './escena.js';

const { degToRad, radToDeg, clamp, smoothstep } = MathUtils;
const LATITUD = degToRad(18.4);     // cráter Jezero
const DECLINACION = degToRad(16);   // primavera del norte de Marte, diciembre de 2026
const HORA = 3698.97;               // segundos de una hora marciana (1/24 de sol)
const ACELERACION = 7;
const RADIO = 0.31;                 // grados, del disco que dibuja cielo.js
const HORIZONTE = 0.6;              // grados, altura de las dunas lejanas bajo el sol
const CREPUSCULO = -5;              // aquí se detiene: queda luz para seguir conduciendo

// Hora solar (en horas) a la que el sol está a cierta altura por la tarde, y al revés.
const horaDe = (altura) => 12 + radToDeg(Math.acos(
  (Math.sin(degToRad(altura)) - Math.sin(LATITUD) * Math.sin(DECLINACION)) / (Math.cos(LATITUD) * Math.cos(DECLINACION)))) / 15;
const alturaDe = (hora) => radToDeg(Math.asin(
  Math.sin(LATITUD) * Math.sin(DECLINACION) + Math.cos(LATITUD) * Math.cos(DECLINACION) * Math.cos(degToRad((hora - 12) * 15))));

const INICIO = horaDe(ALTURA_SOL), CONTACTO = horaDe(HORIZONTE + RADIO);
const OCULTO = horaDe(HORIZONTE - RADIO), FINAL = horaDe(CREPUSCULO);

export function crearSol() {
  const estado = { hora: INICIO, altura: ALTURA_SOL, faltan: 0, fase: 'baja', luz: 1, directa: 1, ocaso: 0 };

  function fijar(hora) {
    estado.hora = clamp(hora, INICIO, FINAL);
    estado.altura = alturaDe(estado.hora);
    estado.faltan = Math.max(0, (CONTACTO - estado.hora) * HORA / ACELERACION); // segundos de reloj
    estado.fase = estado.hora < CONTACTO ? 'baja' : estado.hora < OCULTO ? 'toca' : 'puesto';
    const a = degToRad(estado.altura);
    DIR_SOL.set(Math.sin(AZIMUT_SOL) * Math.cos(a), Math.sin(a), Math.cos(AZIMUT_SOL) * Math.cos(a));
    // Los mismos umbrales que usa el cielo en cielo.js.
    estado.luz = 0.06 + 0.94 * smoothstep(DIR_SOL.y, -0.13, 0.14);
    estado.ocaso = 1 - smoothstep(DIR_SOL.y, 0, 0.14);
    estado.directa = smoothstep(DIR_SOL.y, -0.004, 0.07);
  }
  fijar(INICIO);

  return {
    estado,
    avanzar: (dt) => fijar(estado.hora + (dt * ACELERACION) / HORA),
    reiniciar: () => fijar(INICIO),
    ponerA: (altura) => fijar(horaDe(altura)),
  };
}
