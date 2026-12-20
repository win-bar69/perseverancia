import * as THREE from 'three';
import { azar, COLOR_BRUMA } from './escena.js';

function mancha() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 128;
  const ctx = lienzo.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(lienzo);
}

export function crearPolvo() {
  const grupo = new THREE.Group();
  const textura = mancha();
  const r = azar(99);

  // Motas en suspensión que derivan con el viento, siempre alrededor del rover.
  const n = 1500, L = 34;
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) base.set([r() * L, r() ** 1.8 * 5, r() * L], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
  const motas = new THREE.Points(geo, new THREE.PointsMaterial({
    map: textura, color: 0xe8bf98, size: 0.03, transparent: true, opacity: 0.4, depthWrite: false,
  }));
  motas.frustumCulled = false;
  grupo.add(motas);

  // Velos bajos de polvo que el viento arrastra a media distancia.
  const velos = [];
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 20 + r() * 75;
    const velo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textura, color: COLOR_BRUMA, transparent: true, opacity: 0.08 + r() * 0.12, depthWrite: false,
    }));
    velo.position.set(Math.sin(a) * d, 0.4 + r() * 1.2, Math.cos(a) * d);
    velo.scale.set(10 + r() * 20, 1.5 + r() * 2.5, 1);
    velo.userData.x = velo.position.x;
    velos.push(velo);
    grupo.add(velo);
  }

  // El polvo no brilla solo: se apaga con la luz del cielo.
  const colorMotas = motas.material.color.clone();
  grupo.userData.iluminar = (luz) => {
    motas.material.color.copy(colorMotas).multiplyScalar(luz);
    for (const v of velos) v.material.color.copy(COLOR_BRUMA).multiplyScalar(luz);
  };

  const resto = (v) => ((v % L) + L) % L;
  grupo.userData.animar = (t, centro) => {
    const p = geo.attributes.position;
    for (let i = 0; i < n; i++) {
      const x = centro.x - L / 2 + resto(base[i * 3] + t * (0.25 + (i % 7) * 0.05) - centro.x);
      const z = centro.z - L / 2 + resto(base[i * 3 + 2] - centro.z);
      p.setXYZ(i, x, centro.y + base[i * 3 + 1] + Math.sin(t * 0.6 + i) * 0.08, z);
    }
    p.needsUpdate = true;
    velos.forEach((v, i) => { v.position.x = v.userData.x + Math.sin(t * 0.05 + i) * 4; });
  };
  return grupo;
}
