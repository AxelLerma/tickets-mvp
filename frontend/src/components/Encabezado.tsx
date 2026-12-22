"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Campana } from "./Campana";
import { useSesion } from "./SesionProvider";
import { TemaToggle } from "./TemaToggle";
import type { Rol } from "@/lib/tipos";

const ENLACES: Record<Rol, { href: string; texto: string }[]> = {
  reportante: [
    { href: "/reportante", texto: "Mis solicitudes" },
    { href: "/reportante/nuevo", texto: "Reportar problema" },
  ],
  tecnico: [{ href: "/tecnico", texto: "Mi cola de trabajo" }],
  manager: [
    { href: "/manager", texto: "Panel operativo" },
    { href: "/manager/tickets", texto: "Tickets" },
    { href: "/manager/reincidencias", texto: "Reincidencias" },
    { href: "/manager/historial", texto: "Historial" },
    { href: "/manager/reportes", texto: "Reportes" },
  ],
  admin: [
    { href: "/admin", texto: "Usuarios" },
    { href: "/admin/catalogos", texto: "Catálogos" },
  ],
};

const NOMBRE_ROL: Record<Rol, string> = {
  reportante: "Reportante",
  tecnico: "Técnico",
  manager: "Coordinación",
  admin: "Administración",
};

export function Encabezado() {
  const { usuario, salir } = useSesion();
  const ruta = usePathname();

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-ciruela">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-white">
          <div>
            <p className="text-sm font-semibold tracking-wide">Instituto Electoral del Estado de Querétaro</p>
            <p className="text-xs text-white/70">Sistema interno de soporte y atención de tickets</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <TemaToggle className="hover:text-white/80" />
            <Campana />
            <span className="ml-1 text-white/85">
              {usuario.nombre} · {NOMBRE_ROL[usuario.rol]}
            </span>
            <button onClick={salir} className="ml-2 cursor-pointer underline underline-offset-2 hover:text-white/80">
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
      <div className="h-1.5 bg-rosa" />
      <nav className="border-b-2 border-borde bg-lavanda">
        <div className="mx-auto flex max-w-5xl gap-6 overflow-x-auto px-4">
          {ENLACES[usuario.rol].map((e) => (
            <Link
              key={e.href}
              href={e.href}
              className={`shrink-0 border-b-4 py-3 text-sm ${
                ruta === e.href ? "border-institucional font-semibold text-ciruela" : "border-transparent text-suave hover:text-tinta"
              }`}
            >
              {e.texto}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}