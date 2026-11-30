'use client'

// Escáner de documentos: foto con la cámara (enfoque y disparo manual), esquinas ajustables
// con el dedo, filtro de documento, varias páginas y PDF listo para compartir.
// No guarda nada en LitePyme: al cerrar, las fotos y el PDF desaparecen del teléfono.

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CornerEditor, CornerPoints } from 'scanic'
import {
  aJpeg,
  CALIDAD_JPEG,
  cargarFoto,
  corregirProporcion,
  FILTROS,
  liberarLienzo,
  proporcionReal,
  recortarOrilla,
  renderizarPagina,
  type Filtro,
  type Giro,
} from '@/lib/escaner/imagen'
import { crearPdf } from '@/lib/escaner/pdf'
import { detectarEsquinas } from '@/lib/escaner/detectar'
import { nombreArchivoEscaneo, nombreFinalPdf } from '@/lib/escaner/nombre'
import { hoyHonduras } from '@/lib/indicadores'

type Pagina = { id: number; jpeg: Uint8Array; ancho: number; alto: number; url: string }
type Etapa = 'paginas' | 'cargando' | 'esquinas' | 'ajuste'

const ACENTO = '#14A3AF'

const tamano = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default function EscanerDocumento({
  nombreSugerido,
  onCerrar,
}: {
  nombreSugerido?: string
  onCerrar: () => void
}) {
  const [etapa, setEtapa] = useState<Etapa>('paginas')
  const [paginas, setPaginas] = useState<Pagina[]>([])
  const [nombre, setNombre] = useState(
    () => nombreSugerido || nombreArchivoEscaneo({ fecha: hoyHonduras(), tipo: 'Documento' })
  )
  const [filtro, setFiltro] = useState<Filtro>('documento')
  const [giro, setGiro] = useState<Giro>(0)
  const [detectado, setDetectado] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState<'' | 'compartido' | 'descargado'>('')
  const [confirmarSalida, setConfirmarSalida] = useState(false)

  const idCamara = useId()
  const idGaleria = useId()
  const fotoRef = useRef<HTMLCanvasElement | null>(null) // foto actual, ya reducida
  const detectadasRef = useRef<CornerPoints | null>(null) // esquinas que encontró el detector
  const esquinasRef = useRef<CornerPoints | null>(null) // esquinas actuales (ajustadas a mano)
  const recorteRef = useRef<HTMLCanvasElement | null>(null) // documento enderezado, sin filtro
  const editorHost = useRef<HTMLDivElement>(null)
  const editorRef = useRef<CornerEditor | null>(null)
  const vistaRef = useRef<HTMLCanvasElement>(null)
  const siguienteId = useRef(1)
  const paginasRef = useRef<Pagina[]>([])
  useEffect(() => {
    paginasRef.current = paginas
  }, [paginas])

  // Sin scroll de fondo mientras el escáner está abierto; al cerrar se libera todo
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = antes
      paginasRef.current.forEach((p) => URL.revokeObjectURL(p.url))
      liberarLienzo(fotoRef.current)
      liberarLienzo(recorteRef.current)
    }
  }, [])

  // Editor de esquinas (arrastrar con el dedo, con lupa)
  useEffect(() => {
    if (etapa !== 'esquinas') return
    let cancelado = false
    let editor: CornerEditor | null = null
    import('scanic').then(({ createCornerEditor }) => {
      if (cancelado || !editorHost.current || !fotoRef.current) return
      editor = createCornerEditor({
        container: editorHost.current,
        image: fotoRef.current,
        corners: esquinasRef.current ?? undefined,
        toolbar: { enabled: false },
        magnifier: { enabled: true, size: 120, zoom: 2.5 },
        handleHitArea: 48,
        theme: { accent: ACENTO, handleSize: 24, mask: 'rgba(0, 0, 0, 0.55)' },
        onChange: (c) => {
          esquinasRef.current = c
        },
      })
      editorRef.current = editor
    })
    return () => {
      cancelado = true
      editor?.destroy()
      editorRef.current = null
    }
  }, [etapa])

  // Vista previa con filtro y giro
  useEffect(() => {
    if (etapa !== 'ajuste' || !recorteRef.current || !vistaRef.current) return
    renderizarPagina(recorteRef.current, filtro, giro, vistaRef.current)
  }, [etapa, filtro, giro])

  // El PDF se arma de una vez (sin esperar al botón): en iPhone, "Compartir" debe abrirse
  // en el mismo toque, sin pasos intermedios.
  const pdf = useMemo(() => (paginas.length > 0 ? crearPdf(paginas, nombre) : null), [paginas, nombre])
  const archivo = useMemo(
    () => (pdf ? new File([pdf], nombreFinalPdf(nombre), { type: 'application/pdf' }) : null),
    [pdf, nombre]
  )

  async function alElegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const elegido = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir la misma foto
    if (!elegido) return
    setError('')
    setEtapa('cargando')
    try {
      liberarLienzo(fotoRef.current)
      const foto = await cargarFoto(elegido)
      fotoRef.current = foto
      let esquinas: CornerPoints | null = null
      try {
        esquinas = await detectarEsquinas(foto)
      } catch {
        // Sin detección automática: las esquinas se ajustan a mano
      }
      detectadasRef.current = esquinas
      esquinasRef.current = esquinas
      setDetectado(!!esquinas)
      setEtapa('esquinas')
    } catch {
      setError('No se pudo abrir la foto. Intenta tomarla de nuevo.')
      setEtapa('paginas')
    }
  }

  function usarTodaLaFoto() {
    const f = fotoRef.current
    if (!f || !editorRef.current) return
    const w = f.width - 1
    const h = f.height - 1
    editorRef.current.setCorners({
      topLeft: { x: 0, y: 0 },
      topRight: { x: w, y: 0 },
      bottomRight: { x: w, y: h },
      bottomLeft: { x: 0, y: h },
    })
    esquinasRef.current = editorRef.current.getCorners()
  }

  function restablecerEsquinas() {
    if (!editorRef.current) return
    if (detectadasRef.current) editorRef.current.setCorners(detectadasRef.current)
    else editorRef.current.reset()
    esquinasRef.current = editorRef.current.getCorners()
  }

  async function enderezar() {
    const foto = fotoRef.current
    if (!foto) return
    const esquinas = editorRef.current?.getCorners() ?? esquinasRef.current
    esquinasRef.current = esquinas
    setProcesando(true)
    try {
      const { extractDocument } = await import('scanic')
      const orilla = Math.max(foto.width, foto.height) * 0.005 // ~15 px en una foto de 3000
      const r = esquinas ? await extractDocument(foto, recortarOrilla(esquinas, orilla), { output: 'canvas' }) : null
      liberarLienzo(recorteRef.current)
      recorteRef.current =
        esquinas && r?.success && r.output instanceof HTMLCanvasElement
          ? corregirProporcion(r.output, proporcionReal(esquinas, foto.width, foto.height))
          : copiar(foto)
    } catch {
      recorteRef.current = copiar(foto)
    }
    setGiro(0)
    setProcesando(false)
    setEtapa('ajuste')
  }

  async function usarPagina() {
    const vista = vistaRef.current
    if (!vista) return
    setProcesando(true)
    try {
      const blob = await aJpeg(vista, CALIDAD_JPEG[filtro])
      const jpeg = new Uint8Array(await blob.arrayBuffer())
      const pagina = { id: siguienteId.current++, jpeg, ancho: vista.width, alto: vista.height, url: URL.createObjectURL(blob) }
      setPaginas((prev) => [...prev, pagina])
      setEnviado('')
      liberarLienzo(fotoRef.current)
      liberarLienzo(recorteRef.current)
      fotoRef.current = null
      recorteRef.current = null
      setEtapa('paginas')
    } catch {
      setError('No se pudo preparar la página. Intenta de nuevo.')
    }
    setProcesando(false)
  }

  function quitarPagina(id: number) {
    setPaginas((prev) => {
      const quitada = prev.find((p) => p.id === id)
      if (quitada) URL.revokeObjectURL(quitada.url)
      return prev.filter((p) => p.id !== id)
    })
    setEnviado('')
  }

  function nuevoEscaneo() {
    paginas.forEach((p) => URL.revokeObjectURL(p.url))
    setPaginas([])
    setEnviado('')
    setConfirmarSalida(false)
    setEtapa('paginas')
  }

  // Abre el menú Compartir del teléfono (Archivos, tu nube, correo, WhatsApp...).
  // Si el navegador no lo permite (por ejemplo en la computadora), descarga el PDF.
  async function compartir() {
    if (!archivo) return
    const datos = { files: [archivo] } // solo el archivo: con texto, iPhone guarda además un .txt
    if (typeof navigator.canShare === 'function' && navigator.canShare(datos)) {
      try {
        await navigator.share(datos)
        setEnviado('compartido')
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') descargar()
      }
    } else {
      descargar()
    }
  }

  function descargar() {
    if (!archivo) return
    const url = URL.createObjectURL(archivo)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = archivo.name
    document.body.appendChild(enlace)
    enlace.click()
    enlace.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    setEnviado('descargado')
  }

  function intentarCerrar() {
    if (paginas.length > 0 && !enviado) setConfirmarSalida(true)
    else onCerrar()
  }

  const titulos: Record<Etapa, string> = {
    paginas: paginas.length ? 'Tu documento' : 'Escanear documento',
    cargando: 'Buscando los bordes…',
    esquinas: 'Ajusta las esquinas',
    ajuste: 'Revisa la página',
  }

  const botonClaro = 'rounded-lg bg-white/10 px-3 py-3 text-sm font-medium text-white active:bg-white/20 disabled:opacity-40'
  const botonPrincipal = 'rounded-lg bg-acento px-4 py-3 text-sm font-semibold text-white active:bg-acento-oscuro disabled:opacity-40'

  const contenido = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escáner de documentos"
      className="fixed inset-0 z-[100] flex flex-col bg-neutral-950 text-white"
      style={{ height: '100dvh' }}
    >
      {/* Entradas de foto: cámara trasera (tú enfocas y disparas) o una foto que ya tengas */}
      <input id={idCamara} type="file" accept="image/*" capture="environment" className="sr-only" onChange={alElegirFoto} />
      <input id={idGaleria} type="file" accept="image/*" className="sr-only" onChange={alElegirFoto} />

      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <button type="button" onClick={intentarCerrar} className="text-sm text-white/70 active:text-white">
          ✕ Cerrar
        </button>
        <p className="truncate text-sm font-semibold">{titulos[etapa]}</p>
        <span className="min-w-12 text-right text-xs text-white/50">
          {paginas.length > 0 ? `${paginas.length} pág.` : ''}
        </span>
      </header>

      {confirmarSalida && (
        <div className="flex flex-wrap items-center gap-3 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
          <span className="flex-1">
            Aún no compartes el PDF. Si cierras se descartan {paginas.length === 1 ? 'la página' : `las ${paginas.length} páginas`}.
          </span>
          <button type="button" onClick={onCerrar} className="font-semibold text-amber-300">
            Cerrar igual
          </button>
          <button type="button" onClick={() => setConfirmarSalida(false)} className="text-white/70">
            Seguir
          </button>
        </div>
      )}

      <main className="relative min-h-0 flex-1">
        {etapa === 'paginas' && paginas.length === 0 && (
          <div className="absolute inset-0 mx-auto flex max-w-md flex-col justify-center gap-5 overflow-y-auto px-6 py-6">
            <div className="text-center text-5xl">📄</div>
            <ul className="space-y-3 text-sm text-white/80">
              <li>📍 Pon la factura sobre una superficie <strong>oscura</strong> y con buena luz.</li>
              <li>🎯 Toca la pantalla para enfocar y toma la foto tú mismo, de frente y sin sombras.</li>
              <li>✂️ Luego ajustas las esquinas, eliges el filtro y agregas más páginas si hace falta.</li>
              <li>🔒 Nada se guarda en LitePyme: el PDF se arma en tu teléfono y tú eliges dónde compartirlo.</li>
            </ul>
            {error && <p className="rounded bg-red-500/20 p-2 text-sm text-red-200">{error}</p>}
          </div>
        )}

        {etapa === 'paginas' && paginas.length > 0 && (
          <div className="absolute inset-0 mx-auto max-w-xl overflow-y-auto px-4 py-4">
            <div className="grid grid-cols-3 gap-3">
              {paginas.map((p, i) => (
                <div key={p.id} className="flex flex-col items-center gap-1">
                  <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded bg-white/5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura local (blob:) del teléfono */}
                    <img src={p.url} alt={`Página ${i + 1}`} className="max-h-full max-w-full object-contain" />
                    <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-xs">{i + 1}</span>
                  </div>
                  <button type="button" onClick={() => quitarPagina(p.id)} className="text-xs text-red-300 active:text-red-200">
                    Quitar
                  </button>
                </div>
              ))}
              <label
                htmlFor={idCamara}
                className="flex aspect-[3/4] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded border-2 border-dashed border-white/25 text-center text-xs text-white/70 active:bg-white/10"
              >
                <span className="text-2xl">＋</span>
                Agregar página
              </label>
            </div>

            <label className="mt-6 block text-xs text-white/60" htmlFor="nombre-pdf-escaneado">
              Nombre del archivo
            </label>
            <div className="mt-1 flex items-center rounded-lg bg-white/10 pr-3 ring-1 ring-white/15 focus-within:ring-acento-claro">
              <input
                id="nombre-pdf-escaneado"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="min-w-0 flex-1 bg-transparent px-3 py-3 font-mono text-sm text-white outline-none"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <span className="font-mono text-sm text-white/50">.pdf</span>
            </div>
            <p className="mt-2 text-xs text-white/50">
              {paginas.length} {paginas.length === 1 ? 'página' : 'páginas'}
              {pdf ? ` · ${tamano(pdf.length)}` : ''}
            </p>

            {enviado && (
              <p className="mt-4 rounded-lg bg-emerald-500/15 p-3 text-sm text-emerald-200">
                {enviado === 'compartido'
                  ? '✓ PDF compartido. Puedes cerrar o escanear otro documento.'
                  : '✓ PDF descargado. Puedes cerrar o escanear otro documento.'}
              </p>
            )}
            {error && <p className="mt-4 rounded bg-red-500/20 p-2 text-sm text-red-200">{error}</p>}
          </div>
        )}

        {etapa === 'cargando' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-white/70">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
            Buscando los bordes del documento…
          </div>
        )}

        {etapa === 'esquinas' && (
          <>
            <div ref={editorHost} className="absolute inset-0" />
            <p className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit max-w-[90%] rounded-full bg-black/70 px-3 py-1 text-center text-xs text-white/90">
              {detectado
                ? 'Revisa que las esquinas coincidan con el documento'
                : 'No encontré los bordes: arrastra cada círculo a una esquina'}
            </p>
          </>
        )}

        {etapa === 'ajuste' && (
          <div className="absolute inset-0 flex items-center justify-center p-3">
            <canvas ref={vistaRef} className="max-h-full max-w-full bg-white object-contain shadow-lg" />
          </div>
        )}

        {procesando && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          </div>
        )}
      </main>

      <footer className="border-t border-white/10 px-4 pt-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto max-w-xl">
          {etapa === 'paginas' && paginas.length === 0 && (
            <div className="flex flex-col gap-2">
              <label htmlFor={idCamara} className={`${botonPrincipal} cursor-pointer py-4 text-center text-base`}>
                📷 Tomar foto
              </label>
              <label htmlFor={idGaleria} className={`${botonClaro} cursor-pointer text-center`}>
                🖼️ Elegir una foto que ya tengo
              </label>
            </div>
          )}

          {etapa === 'paginas' && paginas.length > 0 && (
            <div className="flex flex-col gap-2">
              <button type="button" onClick={compartir} disabled={!archivo} className={`${botonPrincipal} py-4 text-base`}>
                ⬆️ Compartir PDF
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={descargar} disabled={!archivo} className={botonClaro}>
                  ⬇️ Descargar
                </button>
                <button type="button" onClick={nuevoEscaneo} className={botonClaro}>
                  🗑️ Empezar de nuevo
                </button>
              </div>
            </div>
          )}

          {etapa === 'esquinas' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-2">
                <label htmlFor={idCamara} className={`${botonClaro} cursor-pointer px-2 text-center text-xs`}>
                  ↺ Repetir foto
                </label>
                <button type="button" onClick={usarTodaLaFoto} className={`${botonClaro} px-2 text-xs`}>
                  ⛶ Toda la foto
                </button>
                <button type="button" onClick={restablecerEsquinas} className={`${botonClaro} px-2 text-xs`}>
                  ⟲ Restablecer
                </button>
              </div>
              <button type="button" onClick={enderezar} disabled={procesando} className={botonPrincipal}>
                Siguiente →
              </button>
            </div>
          )}

          {etapa === 'ajuste' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/10 p-1">
                {FILTROS.map((f) => (
                  <button
                    key={f.valor}
                    type="button"
                    onClick={() => setFiltro(f.valor)}
                    aria-pressed={filtro === f.valor}
                    className={`rounded-md py-2 text-xs font-medium ${
                      filtro === f.valor ? 'bg-white text-neutral-900' : 'text-white/80 active:bg-white/10'
                    }`}
                  >
                    {f.etiqueta}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[auto_auto_1fr] gap-2">
                <button type="button" onClick={() => setEtapa('esquinas')} disabled={procesando} className={`${botonClaro} whitespace-nowrap text-xs`}>
                  ← Esquinas
                </button>
                <button
                  type="button"
                  onClick={() => setGiro((g) => ((g + 90) % 360) as Giro)}
                  disabled={procesando}
                  className={`${botonClaro} whitespace-nowrap text-xs`}
                >
                  ⟳ Girar
                </button>
                <button type="button" onClick={usarPagina} disabled={procesando} className={botonPrincipal}>
                  ✓ Usar página
                </button>
              </div>
            </div>
          )}
        </div>
      </footer>
    </div>
  )

  return createPortal(contenido, document.body)
}

function copiar(origen: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = origen.width
  c.height = origen.height
  c.getContext('2d')?.drawImage(origen, 0, 0)
  return c
}
