// Detección automática de los bordes del documento (librería scanic, corre en el teléfono).
// Si no está segura devuelve null, y tú ajustas las esquinas a mano.
import type { CornerPoints } from 'scanic'

// Se prueba en orden hasta encontrar un recuadro creíble
const INTENTOS = [
  // Bordes firmes: ignora la veta de la madera y otras texturas de la mesa
  { maxProcessingDimension: 1000, lowThreshold: 50, highThreshold: 150 },
  { maxProcessingDimension: 800, lowThreshold: 70, highThreshold: 180 },
  // Umbral automático: papel claro sobre una mesa clara (poco contraste)
  { maxProcessingDimension: 1000 },
  { maxProcessingDimension: 600 },
]

export async function detectarEsquinas(foto: HTMLCanvasElement): Promise<CornerPoints | null> {
  const { scanDocument } = await import('scanic')
  const ancho = foto.width
  const alto = foto.height
  const mx = ancho * 0.015
  const my = alto * 0.015
  for (const opciones of INTENTOS) {
    try {
      const r = await scanDocument(foto, { mode: 'detect', ...opciones })
      const k = r.corners
      if (!r.success || !k || r.isValid === false) continue
      // Un recuadro pegado al borde de la foto casi nunca es el documento (suele ser la textura de la mesa)
      const enBorde = [k.topLeft, k.topRight, k.bottomRight, k.bottomLeft].filter(
        (p) => p.x < mx || p.x > ancho - mx || p.y < my || p.y > alto - my
      ).length
      if (enBorde >= 2) continue
      return k
    } catch {
      // probar con el siguiente ajuste
    }
  }
  return null
}
