// Arma un PDF con una foto JPEG por página, sin librerías.
// El PDF se crea en la memoria del teléfono y solo sale de ahí cuando tú lo compartes.

export type PaginaPdf = { jpeg: Uint8Array; ancho: number; alto: number }

// Ancho de cada página: 612 puntos = 8.5 pulgadas (ancho carta).
// El alto sigue la proporción del documento (un ticket largo da una página larga).
const ANCHO_PAGINA = 612

export function crearPdf(paginas: PaginaPdf[], titulo = ''): Uint8Array<ArrayBuffer> {
  const codificador = new TextEncoder()
  const partes: Uint8Array[] = []
  const posiciones: number[] = []
  let largo = 0

  const agregar = (parte: string | Uint8Array) => {
    const bytes = typeof parte === 'string' ? codificador.encode(parte) : parte
    partes.push(bytes)
    largo += bytes.length
  }
  const objeto = (num: number, cuerpo: string) => {
    posiciones[num] = largo
    agregar(`${num} 0 obj\n${cuerpo}\nendobj\n`)
  }

  // Objetos: 1 catálogo, 2 páginas, 3 datos del documento; luego 3 por página
  const totalObjetos = 3 + paginas.length * 3
  const idPagina = (i: number) => 4 + i * 3

  agregar('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n') // la 2.ª línea marca el archivo como binario
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>')
  objeto(
    2,
    `<< /Type /Pages /Kids [${paginas.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] /Count ${paginas.length} >>`
  )
  objeto(3, `<< /Title ${textoPdf(titulo)} /Producer (LitePyme) /CreationDate (D:${fechaPdf(new Date())}) >>`)

  paginas.forEach((p, i) => {
    const id = idPagina(i)
    const ancho = ANCHO_PAGINA
    const alto = numero((ANCHO_PAGINA * p.alto) / p.ancho)
    objeto(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ancho} ${alto}] ` +
        `/Resources << /XObject << /Im0 ${id + 1} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${id + 2} 0 R >>`
    )
    posiciones[id + 1] = largo
    agregar(
      `${id + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`
    )
    agregar(p.jpeg)
    agregar('\nendstream\nendobj\n')
    const dibujo = `q ${ancho} 0 0 ${alto} 0 0 cm /Im0 Do Q`
    objeto(id + 2, `<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`)
  })

  const inicioXref = largo
  let xref = `xref\n0 ${totalObjetos + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= totalObjetos; i++) xref += `${String(posiciones[i]).padStart(10, '0')} 00000 n \n`
  agregar(xref)
  agregar(`trailer\n<< /Size ${totalObjetos + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`)

  const pdf = new Uint8Array(new ArrayBuffer(largo))
  let pos = 0
  for (const parte of partes) {
    pdf.set(parte, pos)
    pos += parte.length
  }
  return pdf
}

const numero = (v: number) => String(Math.round(v * 100) / 100)

// Texto para el PDF: ASCII entre paréntesis; con tildes o ñ, en UTF-16
function textoPdf(texto: string) {
  if (/^[\x20-\x7e]*$/.test(texto)) return `(${texto.replace(/[\\()]/g, (c) => `\\${c}`)})`
  let hex = 'FEFF'
  for (let i = 0; i < texto.length; i++) hex += texto.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  return `<${hex}>`
}

function fechaPdf(d: Date) {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}`
}
