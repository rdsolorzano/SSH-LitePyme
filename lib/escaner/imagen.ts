// Procesamiento de imagen del escáner. Todo ocurre en el navegador del teléfono:
// ninguna foto ni PDF se sube ni se guarda en LitePyme.

export type Filtro = 'documento' | 'color' | 'original'
export type Giro = 0 | 90 | 180 | 270

export const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'documento', etiqueta: 'Documento' },
  { valor: 'color', etiqueta: 'Color' },
  { valor: 'original', etiqueta: 'Original' },
]

// La foto del iPhone (12 a 48 MP) se reduce antes de trabajarla: suficiente para leer
// la letra más pequeña de una factura y liviano para la memoria del teléfono.
export const LADO_MAX_FOTO = 3000
// Tamaño final de cada página del PDF (lado más largo, en píxeles)
export const LADO_MAX_PAGINA = 2200
// Calidad JPEG de cada página (0 a 1)
export const CALIDAD_JPEG: Record<Filtro, number> = { documento: 0.75, color: 0.8, original: 0.8 }

// Abre la foto elegida (respeta la orientación del iPhone) y la reduce a LADO_MAX_FOTO
export function cargarFoto(archivo: Blob, ladoMax = LADO_MAX_FOTO): Promise<HTMLCanvasElement> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const escala = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight))
      const lienzo = document.createElement('canvas')
      lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala))
      lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala))
      const ctx = lienzo.getContext('2d')
      if (!ctx) return rechazar(new Error('Sin canvas'))
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height)
      resolver(lienzo)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      rechazar(new Error('No se pudo abrir la imagen'))
    }
    img.src = url
  })
}

// Gira, reduce a LADO_MAX_PAGINA y aplica el filtro. Dibuja en "destino" (o en un canvas nuevo).
export function renderizarPagina(
  origen: HTMLCanvasElement,
  filtro: Filtro,
  giro: Giro,
  destino: HTMLCanvasElement = document.createElement('canvas'),
  ladoMax = LADO_MAX_PAGINA
): HTMLCanvasElement {
  const escala = Math.min(1, ladoMax / Math.max(origen.width, origen.height))
  const ancho = Math.max(1, Math.round(origen.width * escala))
  const alto = Math.max(1, Math.round(origen.height * escala))
  const acostado = giro === 90 || giro === 270
  destino.width = acostado ? alto : ancho
  destino.height = acostado ? ancho : alto

  const ctx = destino.getContext('2d', { willReadFrequently: true })
  if (!ctx) return destino
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(destino.width / 2, destino.height / 2)
  ctx.rotate((giro * Math.PI) / 180)
  ctx.drawImage(origen, -ancho / 2, -alto / 2, ancho, alto)
  ctx.restore()

  if (filtro !== 'original') {
    const datos = ctx.getImageData(0, 0, destino.width, destino.height)
    limpiarFondo(datos, filtro === 'documento')
    ctx.putImageData(datos, 0, 0)
  }
  return destino
}

// Convierte el canvas en JPEG
export function aJpeg(lienzo: HTMLCanvasElement, calidad: number): Promise<Blob> {
  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo crear el JPEG'))), 'image/jpeg', calidad)
  )
}

type Punto = { x: number; y: number }
export type Esquinas = { topLeft: Punto; topRight: Punto; bottomRight: Punto; bottomLeft: Punto }
type V3 = [number, number, number]

// Proporción real (ancho / alto) del papel aunque la foto se haya tomado inclinada.
// Método de Zhang y He (escáner de pizarras, Microsoft Research): estima la distancia focal
// de la cámara con la perspectiva de las 4 esquinas. Sin esto, un documento fotografiado
// de lado sale más ancho o más angosto de lo que es. Devuelve null si no se puede calcular.
export function proporcionReal(e: Esquinas, anchoFoto: number, altoFoto: number): number | null {
  const m = (p: Punto): V3 => [p.x - anchoFoto / 2, p.y - altoFoto / 2, 1]
  const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const punto = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const m1 = m(e.topLeft)
  const m2 = m(e.topRight)
  const m3 = m(e.bottomLeft)
  const m4 = m(e.bottomRight)
  const k2 = punto(cruz(m1, m4), m3) / punto(cruz(m2, m4), m3)
  const k3 = punto(cruz(m1, m4), m2) / punto(cruz(m3, m4), m2)
  const n2: V3 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]]
  const n3: V3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]]

  // Foto casi de frente: basta con la relación de los lados
  let r = Math.hypot(n2[0], n2[1]) / Math.hypot(n3[0], n3[1])
  const den = n2[2] * n3[2]
  if (Math.abs(den) > 1e-9) {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / den
    const lado = Math.max(anchoFoto, altoFoto)
    // Distancia focal razonable para un teléfono (con o sin zoom); si no, nos quedamos con la simple
    if (f2 > 0 && Math.sqrt(f2) > 0.3 * lado && Math.sqrt(f2) < 8 * lado) {
      r = Math.sqrt((n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2) / (n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2))
    }
  }
  return Number.isFinite(r) && r > 0.05 && r < 20 ? r : null
}

// Mueve cada esquina unos píxeles hacia adentro, a lo largo de sus dos lados, para no arrastrar
// al PDF la línea oscura de la mesa que queda justo en el borde del papel.
// "pixeles" se limita al 2 % del lado más corto (un ticket pequeño no pierde contenido).
export function recortarOrilla(e: Esquinas, pixeles: number): Esquinas {
  const orden = [e.topLeft, e.topRight, e.bottomRight, e.bottomLeft]
  const largo = (a: Punto, b: Punto) => Math.hypot(b.x - a.x, b.y - a.y)
  const ladoCorto = Math.min(...orden.map((p, i) => largo(p, orden[(i + 1) % 4])))
  const d = Math.min(pixeles, ladoCorto * 0.02)
  const hacia = (p: Punto, q: Punto) => {
    const l = largo(p, q) || 1
    return { x: ((q.x - p.x) / l) * d, y: ((q.y - p.y) / l) * d }
  }
  const [tl, tr, br, bl] = orden.map((p, i) => {
    const a = hacia(p, orden[(i + 1) % 4])
    const b = hacia(p, orden[(i + 3) % 4])
    return { x: p.x + a.x + b.x, y: p.y + a.y + b.y }
  })
  return { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl }
}

// Estira o encoge el documento enderezado para que tenga la proporción real del papel
export function corregirProporcion(lienzo: HTMLCanvasElement, proporcion: number | null): HTMLCanvasElement {
  if (!proporcion) return lienzo
  const actual = lienzo.width / lienzo.height
  if (Math.abs(proporcion / actual - 1) < 0.01) return lienzo
  let ancho = lienzo.width
  let alto = lienzo.height
  if (ancho >= alto) alto = Math.max(1, Math.round(ancho / proporcion))
  else ancho = Math.max(1, Math.round(alto * proporcion))
  const nuevo = document.createElement('canvas')
  nuevo.width = ancho
  nuevo.height = alto
  const ctx = nuevo.getContext('2d')
  if (!ctx) return lienzo
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(lienzo, 0, 0, ancho, alto)
  liberarLienzo(lienzo)
  return nuevo
}

// Libera la memoria de un canvas grande (Safari en iPhone tiene un límite total)
export function liberarLienzo(lienzo: HTMLCanvasElement | null | undefined) {
  if (!lienzo) return
  lienzo.width = 0
  lienzo.height = 0
}

type Pixeles = { data: Uint8ClampedArray; width: number; height: number }

// "Blanquea" el papel y quita sombras: estima el color del papel en cada zona
// (lo más claro de cada bloque, así el texto oscuro no cuenta) y divide cada píxel
// entre ese fondo. Con grises=true deja el documento en blanco y negro limpio;
// con grises=false conserva los colores (sellos, logos, firmas en azul).
export function limpiarFondo(img: Pixeles, grises: boolean) {
  const { data, width: w, height: h } = img
  const n = w * h
  const luz = new Uint8Array(n)
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    luz[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8
  }

  // 1) Fondo por bloques: el valor más claro de cada bloque
  const bloque = Math.max(4, Math.round(Math.max(w, h) / 100))
  const bw = Math.ceil(w / bloque)
  const bh = Math.ceil(h / bloque)
  let fondo = new Float32Array(bw * bh)
  for (let by = 0; by < bh; by++) {
    const y1 = Math.min(h, (by + 1) * bloque)
    for (let bx = 0; bx < bw; bx++) {
      const x1 = Math.min(w, (bx + 1) * bloque)
      let max = 0
      for (let y = by * bloque; y < y1; y++) {
        const fila = y * w
        for (let x = bx * bloque; x < x1; x++) if (luz[fila + x] > max) max = luz[fila + x]
      }
      fondo[by * bw + bx] = max
    }
  }
  // Brillo típico del papel en la foto (lo usa el paso 2)
  const ordenado = Float32Array.from(fondo).sort()
  const papelTipico = ordenado[Math.floor(ordenado.length * 0.9)] || 255

  // 2) Cubrir letras gruesas y logos (máximo de los vecinos) y suavizar (promedio de los vecinos)
  for (let i = 0; i < 3; i++) fondo = vecinos(fondo, bw, bh, 'max')
  fondo = vecinos(fondo, bw, bh, 'prom')
  fondo = vecinos(fondo, bw, bh, 'prom')
  // Una zona mucho más oscura que el papel no es sombra sino algo impreso (un recuadro de color):
  // no se blanquea
  const minimo = papelTipico * 0.55
  for (let i = 0; i < fondo.length; i++) if (fondo[i] < minimo) fondo[i] = minimo

  // 3) Cada píxel contra el fondo de su zona (interpolado para que no se noten los bloques)
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1, Math.max(0, (y + 0.5) / bloque - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(bh - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1, Math.max(0, (x + 0.5) / bloque - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(bw - 1, x0 + 1)
      const tx = fx - x0
      const arriba = fondo[y0 * bw + x0] * (1 - tx) + fondo[y0 * bw + x1] * tx
      const abajo = fondo[y1 * bw + x0] * (1 - tx) + fondo[y1 * bw + x1] * tx
      const papel = Math.max(48, arriba * (1 - ty) + abajo * ty)
      const i = y * w + x
      const p = i * 4
      if (grises) {
        const v = curvaDocumento(luz[i] / papel)
        data[p] = data[p + 1] = data[p + 2] = v
      } else {
        data[p] = curvaColor(data[p] / papel)
        data[p + 1] = curvaColor(data[p + 1] / papel)
        data[p + 2] = curvaColor(data[p + 2] / papel)
      }
    }
  }
}

// Texto negro firme, papel blanco; la impresión térmica tenue queda en gris visible
function curvaDocumento(v: number) {
  const t = Math.min(1, Math.max(0, (v - 0.35) / 0.53))
  return Math.round(Math.pow(t, 1.4) * 255)
}

// Papel blanco sin perder los colores
function curvaColor(v: number) {
  const t = Math.min(1, Math.max(0, (v - 0.08) / 0.84))
  return Math.round(t * 255)
}

function vecinos(origen: Float32Array, w: number, h: number, modo: 'max' | 'prom') {
  const destino = new Float32Array(origen.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let max = 0
      let suma = 0
      let cuenta = 0
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          if (xx < 0 || xx >= w) continue
          const v = origen[yy * w + xx]
          if (v > max) max = v
          suma += v
          cuenta++
        }
      }
      destino[y * w + x] = modo === 'max' ? max : suma / cuenta
    }
  }
  return destino
}
