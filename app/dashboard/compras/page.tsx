import { createClient } from '@/lib/supabase/server'
import { obtenerEmpresaActiva } from '@/lib/empresa'
import NuevaCompraForm from './nueva-compra-form'
import Link from 'next/link'
import { formatearFecha, formatearMoneda } from '@/lib/formato'
import BuscadorLista from '@/app/dashboard/buscador-lista'
import { limpiarBusqueda } from '@/lib/busqueda'
import { conVolver, rutaConFiltros, rutaConOrigen } from '@/lib/navegacion'
import BotonEscaner from '@/components/BotonEscaner'
import { nombreArchivoEscaneo } from '@/lib/escaner/nombre'
import RtnProveedor from '@/components/RtnProveedor'

export default async function ComprasPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { empresaActiva } = await obtenerEmpresaActiva()

  if (!empresaActiva) {
    return <div className="p-8">Primero selecciona una empresa desde el dashboard.</div>
  }

  const supabase = await createClient()

  const { data: productos } = await supabase
    .from('productos_servicios')
    .select('id, descripcion, precio_unitario, serie')
    .eq('empresa_id', empresaActiva.id)
    .eq('activo', true)
    .order('descripcion')

  const { data: proveedores } = await supabase
    .from('proveedores')
    .select('id, nombre')
    .eq('empresa_id', empresaActiva.id)
    .eq('activo', true)
    .order('nombre')

  const q = limpiarBusqueda((await searchParams).q)

  let consultaCompras = supabase
    .from('compras')
    .select('id, fecha, total, numero_factura_proveedor, proveedores(nombre, rtn)')
    .eq('empresa_id', empresaActiva.id)

  if (q) {
    const { data: provsCoinciden } = await supabase
      .from('proveedores')
      .select('id')
      .eq('empresa_id', empresaActiva.id)
      .or(`nombre.ilike.%${q}%,rtn.ilike.%${q}%`)

    const ids = (provsCoinciden || []).map((p) => p.id)
    const filtros = [`numero_factura_proveedor.ilike.%${q}%`]
    if (ids.length > 0) filtros.push(`proveedor_id.in.(${ids.join(',')})`)
    consultaCompras = consultaCompras.or(filtros.join(','))
  }

  const { data: compras } = await consultaCompras
    .order('fecha', { ascending: false })
    .limit(q ? 100 : 20)

  // Cotizaciones de proveedor (no suman existencias ni cuentan para ISV)
  let consultaCotizaciones = supabase
    .from('cotizaciones_proveedor')
    .select('id, fecha, numero_cotizacion, actualizo_precios, proveedores(nombre, rtn), detalle_cotizaciones_proveedor(id)')
    .eq('empresa_id', empresaActiva.id)

  if (q) {
    const { data: provsCoinciden } = await supabase
      .from('proveedores')
      .select('id')
      .eq('empresa_id', empresaActiva.id)
      .or(`nombre.ilike.%${q}%,rtn.ilike.%${q}%`)
    const ids = (provsCoinciden || []).map((p) => p.id)
    const filtros = [`numero_cotizacion.ilike.%${q}%`]
    if (ids.length > 0) filtros.push(`proveedor_id.in.(${ids.join(',')})`)
    consultaCotizaciones = consultaCotizaciones.or(filtros.join(','))
  }

  const { data: cotizacionesProveedor } = await consultaCotizaciones
    .order('fecha', { ascending: false })
    .limit(q ? 100 : 20)

  return (
    <>

      <div className="my-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-marca">Compras</h1>
        <Link href="/dashboard/compras/historial" className="text-sm text-acento hover:underline">
          Ver historial de costos por producto →
        </Link>
      </div>

      {(!productos || productos.length === 0 || !proveedores || proveedores.length === 0) && (
        <p className="mb-4 text-sm text-amber-600">
          Necesitas al menos un producto y un proveedor registrados antes de crear una compra.
        </p>
      )}

      <NuevaCompraForm productos={productos || []} proveedores={proveedores || []} />

      <h2 className="mb-2 text-lg font-semibold">Historial {q ? 'de la búsqueda' : 'reciente'}</h2>
      <BuscadorLista placeholder="Buscar por proveedor, RTN, No. de factura o No. de cotización..." />
      <div className="overflow-x-auto rounded-lg bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="p-3">Fecha</th>
              <th className="p-3">Proveedor</th>
              <th className="p-3">No. Factura Prov.</th>
              <th className="p-3">Total</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {compras?.map((c: any) => (
              <tr key={c.id} className="border-t align-top">
                <td className="p-3">{formatearFecha(c.fecha)}</td>
                <td className="p-3">
                  {c.proveedores?.nombre || '—'}
                  <RtnProveedor rtn={c.proveedores?.rtn} avisarSiFalta={!!c.proveedores} />
                </td>
                <td className="p-3 font-mono">{c.numero_factura_proveedor || '—'}</td>
                <td className="p-3">L. {formatearMoneda(c.total)}</td>
                <td className="p-3">
                  <div className="flex flex-col items-start gap-2 whitespace-nowrap">
                    <Link href={conVolver(`/dashboard/compras/${c.id}`, rutaConFiltros('/dashboard/compras', { q }))} className="text-acento hover:underline">Ver detalle</Link>
                    <BotonEscaner
                      nombreSugerido={nombreArchivoEscaneo({ fecha: c.fecha, tipo: 'Compra', proveedor: c.proveedores?.nombre, numero: c.numero_factura_proveedor })}
                      className="text-xs text-acento hover:underline"
                    />
                  </div>
                </td>
              </tr>
            ))}
            {(!compras || compras.length === 0) && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-400">
                  {q ? 'No se encontraron compras con esa búsqueda.' : 'Todavía no has registrado compras.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 mt-8 text-lg font-semibold">Cotizaciones de proveedor {q ? 'de la búsqueda' : 'recientes'}</h2>
      <div className="overflow-x-auto rounded-lg bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="p-3">Fecha</th>
              <th className="p-3">Proveedor</th>
              <th className="p-3">No. Cotización</th>
              <th className="p-3">Productos</th>
              <th className="p-3">Precios</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {cotizacionesProveedor?.map((c: any) => (
              <tr key={c.id} className="border-t align-top">
                <td className="p-3">{formatearFecha(c.fecha)}</td>
                <td className="p-3">
                  {c.proveedores?.nombre || '—'}
                  <RtnProveedor rtn={c.proveedores?.rtn} />
                </td>
                <td className="p-3 font-mono">{c.numero_cotizacion}</td>
                <td className="p-3">{c.detalle_cotizaciones_proveedor?.length ?? 0}</td>
                <td className="p-3">{c.actualizo_precios ? 'Actualizados' : 'Solo registro'}</td>
                <td className="p-3"><Link href={conVolver(`/dashboard/compras/cotizaciones/${c.id}`, rutaConFiltros('/dashboard/compras', { q }))} className="text-acento hover:underline">Ver detalle</Link></td>
              </tr>
            ))}
            {(!cotizacionesProveedor || cotizacionesProveedor.length === 0) && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-gray-400">
                  {q ? 'No se encontraron cotizaciones con esa búsqueda.' : 'Todavía no has registrado cotizaciones de proveedor.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
