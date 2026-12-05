// RTN del proveedor en letra pequeña y gris, debajo de su nombre, para validarlo
// en las listas sin tener que abrir el detalle de la compra o el gasto.
// avisarSiFalta: en compras y en gastos con factura, si no hay RTN se indica para completarlo.
export default function RtnProveedor({ rtn, avisarSiFalta = false }: { rtn?: string | null; avisarSiFalta?: boolean }) {
  const valor = rtn?.trim()
  if (valor) return <p className="font-mono text-xs text-gray-400">RTN: {valor}</p>
  if (avisarSiFalta) return <p className="text-xs text-amber-600">Sin RTN registrado</p>
  return null
}
