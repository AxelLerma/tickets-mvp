"use client";

import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/api";
import { fechaHora } from "@/lib/formato";
import type { Ticket } from "@/lib/tipos";
import { InsigniaEstado } from "@/components/Insignias";

const ESTADOS_FINALIZADOS = new Set(["cerrado", "cancelado"]);

export default function MisSolicitudes() {
  const { datos, error, cargando } = useApi<{ tickets: Ticket[] }>("/tickets/mios");
  const [vista, setVista] = useState<"abiertos" | "cerrados">("abiertos");

  const tickets = datos?.tickets ?? [];
  const abiertos = tickets.filter((t) => !ESTADOS_FINALIZADOS.has(t.estado));
  const cerrados = tickets.filter((t) => ESTADOS_FINALIZADOS.has(t.estado));
  const visibles = vista === "abiertos" ? abiertos : cerrados;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Mis solicitudes</h1>
        <Link href="/reportante/nuevo" className="boton">
          Reportar problema
        </Link>
      </div>

      {error && <div className="alerta-error">{error}</div>}
      {cargando && <p className="text-sm text-suave">Cargando…</p>}

      {datos && tickets.length === 0 && (
        <p className="panel p-6 text-center text-sm text-suave">Aún no se ha registrado ninguna solicitud.</p>
      )}

      {datos && tickets.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setVista("abiertos")}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                vista === "abiertos"
                  ? "border-institucional bg-institucional text-white"
                  : "border-borde bg-white text-suave hover:border-institucional hover:text-tinta"
              }`}
            >
              Abiertos ({abiertos.length})
            </button>
            <button
              type="button"
              onClick={() => setVista("cerrados")}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                vista === "cerrados"
                  ? "border-institucional bg-institucional text-white"
                  : "border-borde bg-white text-suave hover:border-institucional hover:text-tinta"
              }`}
            >
              Cerrados / Historial ({cerrados.length})
            </button>
          </div>

          {visibles.length === 0 ? (
            <p className="panel p-6 text-center text-sm text-suave">
              {vista === "abiertos"
                ? "No tienes solicitudes abiertas por el momento."
                : "Aún no tienes solicitudes cerradas o canceladas."}
            </p>
          ) : (
            <ul className="panel divide-y divide-borde">
              {visibles.map((t) => (
                <li key={t.id}>
                  <Link href={`/tickets/${t.id}`} className="block px-4 py-4 hover:bg-fondo">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-suave">{t.folio}</span>
                      <InsigniaEstado estado={t.estado} />
                    </div>
                    <p className="mt-1 font-medium">{t.titulo}</p>
                    <p className="text-sm text-suave">
                      {t.sede} · {fechaHora(t.creadoEn)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}