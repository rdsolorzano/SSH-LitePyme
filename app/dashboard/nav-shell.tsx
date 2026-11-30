'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Logo from '@/components/Logo'
import { MARCA } from '@/lib/marca'

type Empresa = { id: string; razon_social: string; nombre_comercial: string | null; logo_url: string | null }

type ItemNav = { href: string; label: string; icon: string; soloAdmin?: boolean }

// soloAdmin: pantallas que Vendedor y Solo lectura no necesitan ver en el menú
const NAV_GRUPOS: { titulo: string; items: ItemNav[] }[] = [
  {
    titulo: 'Administrativo',
    items: [
      { href: '/dashboard/productos', label: 'Productos y servicios', icon: '📦' },
      { href: '/dashboard/proveedores', label: 'Proveedores', icon: '🚚', soloAdmin: true },
      { href: '/dashboard/clientes', label: 'Clientes', icon: '👤' },
      { href: '/dashboard/compras', label: 'Compras', icon: '🛒', soloAdmin: true },
      { href: '/dashboard/gastos', label: 'Gastos', icon: '💸', soloAdmin: true },
      { href: '/dashboard/escaner', label: 'Escáner de documentos', icon: '📷' },
    ],
  },
  {
    titulo: 'Gestion Comercial',
    items: [
      { href: '/dashboard/cotizaciones', label: 'Cotizaciones', icon: '📝' },
      { href: '/dashboard/facturas', label: 'Facturación', icon: '🧾' },
      { href: '/dashboard/recibos', label: 'Recibos', icon: '🧻' },
    ],
  },
  {
    titulo: 'Seguimiento',
    items: [
      { href: '/dashboard/ordenes', label: 'Órdenes de trabajo', icon: '🗒️' },
      { href: '/dashboard/costeos', label: 'Costeos', icon: '🧮' },
    ],
  },
  {
    titulo: 'Fiscal',
    items: [{ href: '/dashboard/reportes', label: 'Declaraciones SAR', icon: '🏛️' }],
  },
  {
    titulo: 'Configuración',
    items: [
      { href: '/dashboard/configuracion', label: 'Configuración de Empresa', icon: '⚙️', soloAdmin: true },
      { href: '/dashboard/empresas', label: 'Mis empresas', icon: '🏢', soloAdmin: true },
      { href: '/dashboard/perfil', label: 'Mi usuario', icon: '👤' },
    ],
  },
]

export default function NavShell({
  children,
  empresas,
  empresaActiva,
  cerrarSesion,
  seleccionarEmpresa,
  esSuperAdmin,
  rol = 'admin',
}: {
  children: React.ReactNode
  empresas: Empresa[]
  empresaActiva: Empresa | null
  cerrarSesion: () => Promise<void>
  seleccionarEmpresa: (formData: FormData) => Promise<void>
  esSuperAdmin: boolean
  rol?: 'admin' | 'vendedor' | 'solo_lectura'
}) {
  // Menú según el rol del usuario en la empresa activa
  const gruposVisibles = NAV_GRUPOS.map((g) => ({
    ...g,
    items: g.items.filter((i) => rol === 'admin' || !i.soloAdmin),
  })).filter((g) => g.items.length > 0)

  const [menuAbierto, setMenuAbierto] = useState(false)
  const pathname = usePathname()

  // Activo también en subrutas: /dashboard/facturas/123 resalta "Facturación"
  const esActivo = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname.startsWith(href + '/'))

  // Grupo que contiene la pantalla actual (se abre solo)
  // Aviso de rol: solo lectura siempre; vendedor solo en pantallas donde no puede guardar
  const enPantallaAdmin = [
    '/dashboard/productos',
    ...NAV_GRUPOS.flatMap((g) => g.items.filter((i) => i.soloAdmin).map((i) => i.href)),
  ].some((href) => esActivo(href))
  const mostrarAvisoRol = rol === 'solo_lectura' || (rol === 'vendedor' && enPantallaAdmin)

  const grupoDeRuta = NAV_GRUPOS.find((g) => g.items.some((i) => esActivo(i.href)))?.titulo ?? null
  const [grupoAbierto, setGrupoAbierto] = useState<string | null>(grupoDeRuta ?? 'Gestion Comercial')

  useEffect(() => {
    if (grupoDeRuta) setGrupoAbierto(grupoDeRuta)
  }, [grupoDeRuta])

  const nombreEmpresa =
    empresaActiva?.nombre_comercial || empresaActiva?.razon_social || 'Mi Sistema'

  function alternarGrupo(titulo: string) {
    setGrupoAbierto((prev) => (prev === titulo ? null : titulo))
  }

  return (
    <div className="min-h-screen bg-fondo print:bg-white">
      {/* Barra superior — solo en móvil */}
      <header className="flex items-center justify-between bg-marca px-4 py-3 text-white md:hidden print:hidden">
        <button onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" className="text-2xl leading-none">
          ☰
        </button>
        <span className="truncate text-sm font-semibold">{nombreEmpresa}</span>
        <div className="w-6" />
      </header>

      {/* Fondo oscuro al abrir el menú en móvil */}
      {menuAbierto && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMenuAbierto(false)} />
      )}

      {/* Menú lateral (fijo en escritorio, deslizable en móvil) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-marca text-white transition-transform duration-200 md:translate-x-0 print:hidden ${
          menuAbierto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-white/10 p-5">
          <p className="text-xs uppercase tracking-wide text-white/50">Empresa activa</p>
          <div className="mt-2 flex items-center gap-2">
            {empresaActiva?.logo_url && (
              <img src={empresaActiva.logo_url} alt="" className="h-8 w-8 rounded bg-white object-contain p-0.5" />
            )}
            <p className="truncate font-semibold">{nombreEmpresa}</p>
          </div>

          {empresas.length > 1 && (
            <div className="mt-3 space-y-1">
              {empresas.map((e) => (
                <form key={e.id} action={seleccionarEmpresa}>
                  <input type="hidden" name="empresaId" value={e.id} />
                  <button
                    type="submit"
                    className={`w-full rounded px-2 py-1 text-left text-xs ${
                      e.id === empresaActiva?.id
                        ? 'bg-acento text-white'
                        : 'text-white/60 hover:bg-white/5'
                    }`}
                  >
                    {e.nombre_comercial || e.razon_social}
                  </button>
                </form>
              ))}
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <Link
            href="/dashboard"
            onClick={() => setMenuAbierto(false)}
            className={`flex items-center gap-3 rounded-lg border-l-4 px-3 py-2 text-sm transition-colors ${
              pathname === '/dashboard'
                ? 'border-acento-claro bg-white/5 font-medium text-white'
                : 'border-transparent text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            <span>🏠</span>
            Inicio
          </Link>

          {gruposVisibles.map((grupo) => {
            const abierto = grupoAbierto === grupo.titulo
            return (
              <div key={grupo.titulo} className="mt-2">
                <button
                  type="button"
                  onClick={() => alternarGrupo(grupo.titulo)}
                  className="flex w-full items-center justify-between px-3 py-1 text-xs uppercase tracking-wide text-white/40 hover:text-white/70"
                >
                  <span>{grupo.titulo}</span>
                  <span className="text-[10px]">{abierto ? '▾' : '▸'}</span>
                </button>

                {abierto && (
                  <div className="space-y-1">
                    {grupo.items.map((item) => {
                      const activo = esActivo(item.href)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMenuAbierto(false)}
                          className={`flex items-center gap-3 rounded-lg border-l-4 px-3 py-2 text-sm transition-colors ${
                            activo
                              ? 'border-acento-claro bg-white/5 font-medium text-white'
                              : 'border-transparent text-white/60 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span>{item.icon}</span>
                          {item.label}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {esSuperAdmin && (
            <div className="mt-2">
              <p className="px-3 py-1 text-xs uppercase tracking-wide text-white/30">Administrador general</p>
              <Link
                href="/dashboard/tenant-admin"
                onClick={() => setMenuAbierto(false)}
                className={`flex items-center gap-3 rounded-lg border-l-4 px-3 py-2 text-sm transition-colors ${
                  esActivo('/dashboard/tenant-admin')
                    ? 'border-amber-400 bg-white/5 font-medium text-white'
                    : 'border-transparent text-amber-200/70 hover:bg-white/5 hover:text-amber-100'
                }`}
              >
                <span>🛡️</span>
                Tenant Admin
              </Link>
            </div>
          )}
        </nav>

        <div className="flex flex-col items-center gap-1 px-3 pt-2 text-center">
          <Logo tamano={20} claseTexto="text-[10px] uppercase tracking-widest text-white/40" />
          <span className="text-[10px] text-white/30">Ver. {MARCA.version}</span>
        </div>

        <form action={cerrarSesion} className="border-t border-white/10 p-3">
          <button
            type="submit"
            className="w-full rounded-lg px-3 py-2 text-left text-sm text-white/60 hover:bg-white/5 hover:text-white"
          >
            👋 Cerrar sesión
          </button>
        </form>
      </aside>

      {/* Contenido de cada pantalla */}
      <main className="md:ml-64 print:ml-0">
        <div className="mx-auto max-w-5xl p-4 md:p-8 print:max-w-none print:p-0">
          {mostrarAvisoRol && (
            <div className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-300 print:hidden">
              {rol === 'solo_lectura'
                ? 'Tu usuario es de solo lectura en esta empresa: puedes consultar, pero no modificar.'
                : 'Tu usuario es Vendedor: puedes consultar esta pantalla, pero solo un administrador puede modificarla.'}
            </div>
          )}
          {children}
          <footer className="mt-10 border-t pt-4 text-center text-xs text-gray-400 print:hidden">
            © {new Date().getFullYear()} {MARCA.nombreCompleto}. Todos los derechos reservados.
          </footer>
        </div>
      </main>
    </div>
  )
}