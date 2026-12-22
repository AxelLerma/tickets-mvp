"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { InsigniaEstado, Prioridad } from "@/components/Insignias";
import { useApi } from "@/lib/api";
import { estaVencido, fechaHora } from "@/lib/formato";
import type { Ticket } from "@/lib/tipos";

function porFechaObjetivo(a: Ticket, b: Ticket): number {
  const ta = a.fechaObjetivo ? new Date(a.fechaObjetivo).getTime() : Number.MAX_SAFE_INTEGER;
  const tb = b.fechaObjetivo ? new Date(b.fechaObjetivo).getTime() : Number.MAX_SAFE_INTEGER;
  return ta - tb;
}

function SkeletonCola() {
  return (
    <div className="animate-pulse space-y-6">
      {[0, 1].map((g) => (
        <div key={g} className="space-y-2">
          <div className="h-4 w-36 rounded bg-borde" />
          <div className="panel divide-y divide-borde">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-2 px-4 py-4">
                <div className="flex justify-between">
                  <div className="h-3 w-24 rounded bg-borde" />
                  <div className="h-5 w-16 rounded-full bg-borde" />
                </div>
                <div className="h-4 w-3/4 rounded bg-borde" />
                <div className="h-3 w-1/2 rounded bg-borde" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Lista({
  tickets,
  mostrarTecnico,
  borde,
}: {
  tickets: Ticket[];
  mostrarTecnico?: boolean;
  borde?: string;
}) {
  return (
    <ul className={`panel divide-y divide-borde ${borde ?? ""}`}>
      {tickets.map((t) => (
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
              {t.sede} · {t.area}
              {t.pisoZona ? ` · ${t.pisoZona}` : ""} · Reporta: {t.reportante}
              {mostrarTecnico && ` · Atiende: ${t.tecnico ?? "—"}`}
            </p>
            <div className="mt-2 flex items-center justify-between gap-3 text-sm">
              <Prioridad valor={t.prioridad} />
              <span className={estaVencido(t) ? "font-medium text-error" : "text-suave"}>
                {estaVencido(t) ? "Vencido: " : "Vence: "}
                {fechaHora(t.fechaObjetivo)}
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SeccionCola({
  titulo,
  descripcion,
  tickets,
  claseTitulo,
  claseInsignia,
  bordeLista,
}: {
  titulo: string;
  descripcion: string;
  tickets: Ticket[];
  claseTitulo: string;
  claseInsignia: string;
  bordeLista: string;
}) {
  if (tickets.length === 0) return null;

  return (
    <section className="animar-desplegar space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className={`text-sm font-semibold uppercase tracking-wide ${claseTitulo}`}>{titulo}</h2>
          <p className="text-xs text-suave">{descripcion}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${claseInsignia}`}>
          {tickets.length}
        </span>
      </div>
      <Lista tickets={tickets} borde={bordeLista} />
    </section>
  );
}

export default function ColaTecnico() {
  const { datos, error, cargando, recargar } = useApi<{ tickets: Ticket[]; grupo: Ticket[] }>("/tecnico/cola");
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
  const vencidos = tickets.filter((t) => estaVencido(t)).sort(porFechaObjetivo);
  const prioridadAlta = tickets
    .filter((t) => !estaVencido(t) && t.prioridad === "alta")
    .sort(porFechaObjetivo);
  const aTiempo = tickets
    .filter((t) => !estaVencido(t) && t.prioridad !== "alta")
    .sort(porFechaObjetivo);

  return (
    <>
      <h1 className="titulo-pagina">Mi cola de trabajo</h1>
      <p className="-mt-4 mb-6 text-sm text-suave">
        Agrupada por urgencia: primero vencidos, después prioridad alta y al final los tickets a tiempo.
      </p>

      {error && <div className="alerta-error">{error}</div>}
      {cargando && !datos && <SkeletonCola />}
      {datos && tickets.length === 0 && (
        <p className="panel p-6 text-center text-sm text-suave">No hay tickets asignados por el momento.</p>
      )}

      {datos && tickets.length > 0 && (
        <div className="space-y-8">
          <SeccionCola
            titulo="Vencidos"
            descripcion="La fecha objetivo ya pasó. Atiéndelos primero."
            tickets={vencidos}
            claseTitulo="text-error"
            claseInsignia="bg-error/15 text-error"
            bordeLista="border-error/40"
          />
          <SeccionCola
            titulo="Prioridad alta (en riesgo)"
            descripcion="Tickets urgentes que aún no vencen."
            tickets={prioridadAlta}
            claseTitulo="text-rosa"
            claseInsignia="bg-rosa/15 text-rosa"
            bordeLista="border-rosa/40"
          />
          <SeccionCola
            titulo="A tiempo"
            descripcion="Tickets de prioridad normal o baja dentro de plazo."
            tickets={aTiempo}
            claseTitulo="text-[#0f766e]"
            claseInsignia="bg-[#0f766e]/15 text-[#0f766e]"
            bordeLista="border-borde"
          />
        </div>
      )}

      {datos && datos.grupo.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-suave">Tickets abiertos de mi grupo</h2>
          <p className="mb-3 text-xs text-suave">Solo consulta: los atiende el técnico asignado.</p>
          <Lista tickets={datos.grupo} mostrarTecnico />
        </section>
      )}
    </>
  );
}