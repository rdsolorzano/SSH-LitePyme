'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { estiloBotonSecundario } from '@/lib/estilos'

// El escáner (y su detector de bordes) solo se descarga cuando tocas el botón
const EscanerDocumento = dynamic(() => import('./EscanerDocumento'), { ssr: false })

// Botón que abre el escáner. "nombreSugerido" es el nombre del PDF (ver lib/escaner/nombre.ts).
export default function BotonEscaner({
  nombreSugerido,
  etiqueta = '📷 Escanear',
  className = estiloBotonSecundario,
}: {
  nombreSugerido?: string
  etiqueta?: string
  className?: string
}) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={className}>
        {etiqueta}
      </button>
      {abierto && <EscanerDocumento nombreSugerido={nombreSugerido} onCerrar={() => setAbierto(false)} />}
    </>
  )
}
