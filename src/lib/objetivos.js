export function parsearObjetivos(texto) {
  if (!texto || !texto.trim()) return [];
  const limpio = texto.trim();

  if (limpio.includes('\n')) {
    return limpio
      .split(/\r?\n/)
      .map((linea) => linea.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
      .filter(Boolean);
  }

  const porPuntos = limpio
    .split(/(?<=\.)\s+/)
    .map((linea) => linea.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);

  return porPuntos.length > 0 ? porPuntos : [limpio];
}

export function formatearObjetivosParaGuardar(lista) {
  return (lista || [])
    .map((item) => item.trim())
    .filter(Boolean)
    .join('\n');
}
