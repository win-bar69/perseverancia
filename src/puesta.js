// Línea discreta con la cuenta atrás hasta que el sol de la escena toca el horizonte.
export function crearPuesta(sol) {
  const linea = document.createElement('div');
  linea.className = 'puesta';
  const texto = linea.appendChild(document.createElement('span'));
  const repetir = linea.appendChild(document.createElement('button'));
  repetir.type = 'button';
  repetir.textContent = 'Repetir atardecer';
  repetir.addEventListener('click', () => { sol.reiniciar(); repetir.blur(); });
  document.body.append(linea);

  return function actualizar() {
    const { fase, faltan } = sol.estado, s = Math.ceil(faltan);
    const nuevo = fase === 'baja' ? `El sol toca el horizonte en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
      : fase === 'toca' ? 'El sol está tocando el horizonte' : 'El sol se ha puesto';
    if (texto.textContent !== nuevo) texto.textContent = nuevo;
    repetir.hidden = fase !== 'puesto';
  };
}
