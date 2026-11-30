import { createClient } from '@/lib/supabase/server'
import { nombreDocumento } from '@/lib/empresa'
import Link from 'next/link'
import BotonImprimir from '@/components/BotonImprimir'
import { formatearFecha, formatearMoneda } from '@/lib/formato'
import DescargarPdfBoton from './descargar-pdf-boton'
import BotonVolver from '@/components/BotonVolver'
import { formatearNumeroDocumento, nombreArchivoFactura } from '@/lib/formato'
import type { Metadata } from 'next'
import { numeroALetras } from '@/lib/numero-a-letras'
import { conVolver } from '@/lib/navegacion'

// El título de la página es el nombre que Chrome/Edge proponen al "Guardar como PDF" (ej. Fac-0005)
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()
  const { data } = await supabase.from('facturas').select('numero_correlativo').eq('id', id).single()
  return { title: nombreArchivoFactura(data?.numero_correlativo) }
}

export default async function DetalleFacturaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: factura } = await supabase
    .from('facturas')
    .select(`
      *,
      clientes(nombre, rtn, direccion, telefono, email),
      empresas(razon_social, nombre_comercial, nombre_impresion, nombre_documento_origen, rtn, direccion, telefono, correo_electronico, sitio_web, logo_url),
      cai_rangos(cai, punto_emision, rango_inicial, rango_final, fecha_limite_emision)
    `)
    .eq('id', id)
    .single()

  const { data: detalle } = await supabase
    .from('detalle_facturas')
    .select('*, productos_servicios(descripcion)')
    .eq('factura_id', id)

  if (!factura) {
    return <div className="p-8">Factura no encontrada.</div>
  }

  // Cotización de origen y su costeo interno (solo en pantalla, nunca se imprime)
  const { data: origenCotizacion } = factura.cotizacion_id
    ? await supabase
        .from('cotizaciones')
        .select('id, numero, costeos_cotizacion(id)')
        .eq('id', factura.cotizacion_id)
        .maybeSingle()
    : { data: null }
  const costeosOrigen = origenCotizacion?.costeos_cotizacion as unknown
  const tieneCosteo = Array.isArray(costeosOrigen) ? costeosOrigen.length > 0 : !!costeosOrigen

  const empresa = factura.empresas
  const nombreEmpresa = empresa ? nombreDocumento(empresa) : ''

  return (
    <div className="mx-auto max-w-3xl p-4 print:max-w-none print:p-0">
      <div className="mb-4 flex justify-between print:hidden">
        <BotonVolver href="/dashboard/facturas" />
        <div className="flex gap-2">
          <DescargarPdfBoton
            empresa={{
              nombre: nombreEmpresa,
              razonSocial: factura.empresas?.razon_social,
              rtn: factura.empresas?.rtn,
              direccion: factura.empresas?.direccion,
              telefono: factura.empresas?.telefono,
              correo_electronico: factura.empresas?.correo_electronico,
              sitio_web: factura.empresas?.sitio_web,
              logo_url: factura.empresas?.logo_url,
            }}
            cliente={{
              nombre: factura.clientes?.nombre,
              rtn: factura.clientes?.rtn,
              direccion: factura.clientes?.direccion,
              telefono: factura.clientes?.telefono,
              email: factura.clientes?.email,
            }}
            factura={factura}
            cai={factura.cai_rangos}
            items={(detalle || []).map((d: any) => ({
              descripcion: d.descripcion || d.productos_servicios?.descripcion,
              cantidad: d.cantidad,
              precio_unitario: d.precio_unitario,
              tasa_isv: d.tasa_isv,
              subtotal: d.subtotal,
            }))}
          />
          <BotonImprimir />
        </div>
      </div>

      {origenCotizacion && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-gray-50 px-3 py-2 text-sm ring-1 ring-gray-200 print:hidden">
          <span className="text-gray-500">
            Viene de la cotización{' '}
            <Link href={conVolver(`/dashboard/cotizaciones/${origenCotizacion.id}`, `/dashboard/facturas/${id}`)} className="font-mono text-acento hover:underline">
              {origenCotizacion.numero}
            </Link>
          </span>
          {tieneCosteo && (
            <Link href={conVolver(`/dashboard/cotizaciones/${origenCotizacion.id}/costeo`, `/dashboard/facturas/${id}`)} className="font-semibold text-acento hover:underline">
              Ver costeo de la cotización →
            </Link>
          )}
        </div>
      )}

      <div className="rounded-lg border bg-white p-10 print:rounded-none print:border-0 print:p-0">
        {/* Encabezado */}
        <div className="mb-8 flex items-start justify-between border-b-2 border-marca pb-6">
          <div className="flex items-start gap-4">
            {empresa?.logo_url && (
              <img src={empresa.logo_url} alt="" className="h-26 w-26 object-contain" />
            )}
            <div>
              <h1 className="text-lg font-bold text-marca">{nombreEmpresa}</h1>
              <p className="text-sm text-gray-600">RTN: {empresa?.rtn}</p>
              {empresa?.direccion && <p className="text-sm text-gray-600">{empresa.direccion}</p>}
              <p className="text-sm text-gray-600">
                {[empresa?.telefono, empresa?.correo_electronico, empresa?.sitio_web].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-acento">Factura · Original</p>
            <p className="font-mono text-lg font-bold text-red-600">{factura.numero_correlativo}</p>
            <p className="mt-1 text-sm text-gray-500">{formatearFecha(factura.fecha)}</p>
          </div>
        </div>

        {/* Cliente + CAI */}
        <div className="mb-6 grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="mb-1 text-xs uppercase tracking-wide text-gray-400">Cliente</p>
            <p className="font-bold text-marca">{factura.clientes?.nombre}</p>
            {factura.clientes?.rtn && <p className="text-gray-600">RTN: {factura.clientes.rtn}</p>}
            {factura.clientes?.direccion && <p className="text-gray-600">{factura.clientes.direccion}</p>}
            {factura.clientes?.telefono && <p className="text-gray-600">Tel: {factura.clientes.telefono}</p>}
            {factura.clientes?.email && <p className="text-gray-600">{factura.clientes.email}</p>}
          </div>
          <div>
            <p className="mb-1 text-xs uppercase tracking-wide text-gray-400">Datos de facturación</p>
            <p className="text-xs text-gray-600">{factura.empresas?.razon_social}</p>
            <p className="font-mono text-xs text-gray-600">CAI: {factura.cai_rangos?.cai}</p>
            {/* El rango va en su propia línea para que ningún número quede partido */}
            <p className="text-xs text-gray-600">Rango autorizado:</p>
            <p className="text-xs text-gray-600">
              <span className="whitespace-nowrap">{formatearNumeroDocumento(factura.cai_rangos?.punto_emision, factura.cai_rangos?.rango_inicial)}</span> al{' '}
              <span className="whitespace-nowrap">{formatearNumeroDocumento(factura.cai_rangos?.punto_emision, factura.cai_rangos?.rango_final)}</span>
            </p>
            <p className="text-xs text-gray-600">Fecha límite de emisión: {formatearFecha(factura.cai_rangos?.fecha_limite_emision)}</p>
          </div>
        </div>

        {/* Tabla de artículos */}
        {/* Mismos anchos que el PDF descargable (lib/pdf/comunes.tsx → TablaArticulos) */}
        <table className="mb-6 w-full table-fixed text-left text-sm">
          <thead>
            <tr className="border-b-2 border-marca text-xs uppercase tracking-wide text-gray-500">
              <th className="w-[58%] py-2 pr-2">Descripción</th>
              <th className="w-[10%] py-2 text-center">Cant.</th>
              <th className="w-[16%] py-2 text-right">P. Unit.</th>
              <th className="w-[16%] py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {detalle?.map((d: any) => (
              <tr key={d.id} className="border-b border-gray-100">
                <td className="py-2 pr-2">{d.descripcion || d.productos_servicios?.descripcion}</td>
                <td className="py-2 text-center font-mono">{d.cantidad}</td>
                <td className="py-2 text-right font-mono">L. {formatearMoneda(d.precio_unitario)}</td>
                <td className="py-2 text-right font-mono">L. {formatearMoneda(d.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totales */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between print:flex-row">
        <div className="flex-1 text-xs text-gray-600">
          {/* Siempre visible en la factura, aunque el cliente no sea exonerado (campos vacíos):
              Reglamento del Régimen de Facturación (Acuerdo 481-2017), Art. 10 num. 8 = requisito
              del formato; Art. 11 num. 4 = se llenan solo en ventas a exonerados. */}
          <div className="space-y-1 rounded border border-gray-200 p-3">
            <p className="font-semibold uppercase tracking-wide text-gray-500">Datos de exoneración</p>
            <p>No. Constancia Exonerado: <span className="font-mono">{factura.no_constancia_exonerado || (factura.exonerado ? '—' : '')}</span></p>
            <p>No. Registro S.A.G.: <span className="font-mono">{factura.no_registro_sag || ''}</span></p>
            <p>No. Orden de Compra Exenta: <span className="font-mono">{factura.no_orden_compra_exenta || (factura.exonerado ? '—' : '')}</span></p>
          </div>
        </div>
        <div className="w-full max-w-xs space-y-1 border-t border-gray-200 pt-3 text-sm">
          {factura.exonerado && (
            <div className="flex justify-between text-gray-600"><span>Importe Exonerado</span><span className="font-mono">L. {formatearMoneda(factura.subtotal_exonerado)}</span></div>
          )}
          <div className="flex justify-between text-gray-600"><span>Gravado 15%</span><span className="font-mono">L. {formatearMoneda(factura.subtotal_gravado_15)}</span></div>
          <div className="flex justify-between text-gray-600"><span>Gravado 18%</span><span className="font-mono">L. {formatearMoneda(factura.subtotal_gravado_18)}</span></div>
          <div className="flex justify-between text-gray-600"><span>Exento</span><span className="font-mono">L. {formatearMoneda(factura.subtotal_exento)}</span></div>
          <div className="flex justify-between text-gray-600"><span>ISV 15%</span><span className="font-mono">L. {formatearMoneda(factura.isv_15)}</span></div>
          <div className="flex justify-between text-gray-600"><span>ISV 18%</span><span className="font-mono">L. {formatearMoneda(factura.isv_18)}</span></div>
          <div className="flex justify-between border-t-2 border-marca pt-2 text-base font-bold text-marca">
            <span>Total</span><span className="font-mono">L. {formatearMoneda(factura.total)}</span>
          </div>
          <p className="pt-1 text-right text-[10px] italic text-gray-500">{numeroALetras(factura.total)}</p>
        </div>
        </div>
        {/*<p className="mt-10 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">ORIGINAL: CLIENTE &nbsp;·&nbsp; COPIA: EMISOR</p>*/}
        <p className="mt-2 text-center text-xs text-gray-400">Gracias por su preferencia.</p>
      </div>
    </div>
  )
}