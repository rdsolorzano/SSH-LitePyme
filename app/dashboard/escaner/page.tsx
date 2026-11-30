import BotonEscaner from '@/components/BotonEscaner'
import { estiloBoton } from '@/lib/estilos'

// Escáner de documentos: no guarda nada en LitePyme, solo arma el PDF y lo comparte.
export default function EscanerPage() {
  return (
    <>
      <h1 className="my-4 text-2xl font-bold text-marca">Escáner de documentos</h1>
      <div className="max-w-2xl rounded-lg bg-white p-4 shadow-sm sm:p-6">
        <p className="text-sm text-gray-600">
          Escanea facturas, recibos o cualquier documento con la cámara del teléfono y compártelo como PDF a tu nube,
          correo o WhatsApp.
        </p>
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-gray-600">
          <li>Toma la foto tú mismo (tocas para enfocar y disparas).</li>
          <li>Ajusta las esquinas con el dedo: la página se endereza sola.</li>
          <li>Elige el filtro (Documento, Color u Original) y agrega más páginas si hace falta.</li>
          <li>Toca <strong>Compartir PDF</strong> y elige dónde guardarlo (Archivos, tu nube, correo...).</li>
        </ol>
        <div className="mt-5">
          <BotonEscaner etiqueta="📷 Escanear documento" className={`${estiloBoton} w-full py-3 text-base sm:w-auto`} />
        </div>
        <p className="mt-4 rounded bg-gray-50 p-3 text-xs text-gray-500">
          🔒 LitePyme no guarda ninguna foto ni PDF: todo se hace en tu teléfono y al cerrar el escáner se descarta.
          Si escaneas desde <strong>Gastos</strong> o <strong>Compras</strong> (botón 📷), el PDF ya sale nombrado con
          la fecha, el proveedor y el número de factura.
        </p>
      </div>
    </>
  )
}
