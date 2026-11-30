// Nombre sugerido para el PDF escaneado. Empieza por la fecha (AAAA-MM-DD) para que
// en cualquier nube o carpeta los archivos queden ordenados solos.
// Ej: 2026-11-30_Gasto_Gasolinera-Puma_000-001-01-00012345.pdf

export function nombreArchivoEscaneo(datos: {
  fecha?: string | null
  tipo: string
  proveedor?: string | null
  numero?: string | null
}): string {
  return [datos.fecha, datos.tipo, datos.proveedor, datos.numero]
    .map((parte) => limpiarParte(parte || ''))
    .filter(Boolean)
    .join('_')
}

// Quita tildes, espacios y símbolos: "Ferretería El Éxito, S. de R.L." -> "Ferreteria-El-Exito-S-de-R-L"
function limpiarParte(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // tildes
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

// Nombre final con ".pdf", sin caracteres que Windows, iPhone o la nube no aceptan
export function nombreFinalPdf(nombre: string) {
  const base = nombre
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150)
  return `${base || 'Documento'}.pdf`
}
