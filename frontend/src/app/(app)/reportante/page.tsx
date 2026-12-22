"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApi } from "@/lib/api";
import { fechaHora } from "@/lib/formato";
import type { Ticket } from "@/lib/tipos";
import { InsigniaEstado } from "@/components/Insignias";

const ESTADOS_FINALIZADOS = new Set(["cerrado", "cancelado"]);

function SkeletonLista() {
  return (
    <div className="panel animate-pulse divide-y divide-borde">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="h-3 w-24 rounded bg-borde" />
            <div className="h-5 w-16 rounded-full bg-borde" />
          </div>
          <div className="h-4 w-2/3 rounded bg-borde" />
          <div className="h-3 w-1/3 rounded bg-borde" />
        </div>
      ))}
    </div>
  );
}

export default function MisSolicitudes() {
  const { datos, error, cargando, recargar } = useApi<{ tickets: Ticket[] }>("/tickets/mios");
  const [vista, setVista] = useState<"abiertos" | "cerrados">("abiertos");
  const recargarRef = useRef(recargar);

  useEffect(() => {
    recargarRef.current = recargar;
  });

  useEffect(() => {
    const actualizar = () => {
      if (document.visibilityState === "visible") recargarRef.current();
    };
    const intervalo = setInterval(actualizar, 15000);
    window.addEventListener("focus", actualizar);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener("focus", actualizar);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, []);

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
      {cargando && !datos && <SkeletonLista />}

      {datos && tickets.length === 0 && (
        <p className="panel p-6 text-center text-sm text-suave">Aún no se ha registrado ninguna solicitud.</p>
      )}

      {datos && tickets.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setVista("abiertos")}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all duration-150 active:scale-95 ${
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
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all duration-150 active:scale-95 ${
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
            <ul className="panel animar-desplegar divide-y divide-borde">
              {visibles.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/tickets/${t.id}`}
                    className="block px-4 py-4 transition-all duration-150 hover:translate-x-0.5 hover:bg-fondo"
                  >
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