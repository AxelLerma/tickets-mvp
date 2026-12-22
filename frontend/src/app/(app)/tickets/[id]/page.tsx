"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AccionesTicket } from "@/components/AccionesTicket";
import { Comentarios } from "@/components/Comentarios";
import { Evidencias } from "@/components/Evidencias";
import { Historial } from "@/components/Historial";
import { InsigniaEstado, Prioridad } from "@/components/Insignias";
import { PanelTecnico } from "@/components/PanelTecnico";
import { Relacionados } from "@/components/Relacionados";
import { useSesion } from "@/components/SesionProvider";
import { useApi } from "@/lib/api";
import { ETIQUETAS_ESTADO, ETIQUETAS_IMPACTO, fechaHora } from "@/lib/formato";
import { RUTA_INICIO } from "@/lib/roles";
import type { Detalle } from "@/lib/tipos";

const NIVEL_PUNTOS: Record<string, { texto: string; clase: string }> = {
  baja: { texto: "Bajo · 1 pt", clase: "border-[#98cdd0] bg-aqua-claro text-institucional-oscuro" },
  normal: { texto: "Medio · 2 pts", clase: "border-[#b7a2d6] bg-lavanda text-ciruela" },
  alta: { texto: "Alto · 3 pts", clase: "border-rosa bg-rosa/15 text-rosa" },
};

function estadoFechaObjetivo(
  fechaObjetivo: string | null | undefined,
  estado: string,
): "vencido" | "riesgo" | null {
  if (!fechaObjetivo) return null;
  if (estado === "cerrado" || estado === "cancelado") return null;
  const restanteMs = new Date(fechaObjetivo).getTime() - Date.now();
  if (Number.isNaN(restanteMs)) return null;
  if (restanteMs < 0) return "vencido";
  if (restanteMs <= 4 * 3_600_000) return "riesgo";
  return null;
}

function enlaceWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  if (!telefono) return null;
  const digitos = telefono.replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const numero = digitos.length === 10 ? `52${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

function SkeletonTicket() {
  return (
    <div className="mt-3 grid animate-pulse gap-6 lg:grid-cols-[19rem_1fr]">
      <aside className="panel space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-3 w-24 rounded bg-borde" />
          <div className="h-5 w-16 rounded-full bg-borde" />
        </div>
        <div className="h-5 w-3/4 rounded bg-borde" />
        <div className="flex gap-2">
          <div className="h-5 w-16 rounded-full bg-borde" />
          <div className="h-5 w-20 rounded-full bg-borde" />
        </div>
        <div className="space-y-3 pt-2">
          <div className="h-3 w-1/3 rounded bg-borde" />
          <div className="h-4 w-2/3 rounded bg-borde" />
          <div className="h-3 w-1/3 rounded bg-borde" />
          <div className="h-4 w-1/2 rounded bg-borde" />
          <div className="h-3 w-1/3 rounded bg-borde" />
          <div className="h-4 w-3/4 rounded bg-borde" />
        </div>
      </aside>
      <div className="space-y-6">
        <div className="panel space-y-3 p-5">
          <div className="h-4 w-40 rounded bg-borde" />
          <div className="h-4 w-full rounded bg-borde" />
          <div className="h-4 w-5/6 rounded bg-borde" />
        </div>
        <div className="panel space-y-3 p-5">
          <div className="h-4 w-32 rounded bg-borde" />
          <div className="h-20 w-full rounded bg-borde" />
        </div>
      </div>
    </div>
  );
}

export default function PaginaTicket() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useSesion();
  const { datos, error, cargando, recargar } = useApi<Detalle>(`/tickets/${id}`);
  const [resaltarChat, setResaltarChat] = useState(false);
  const chatEnfocadoRef = useRef(false);

  const recargarRef = useRef(recargar);
  useEffect(() => {
    recargarRef.current = recargar;
  });
  useEffect(() => {
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") recargarRef.current();
    }, 15000);
    return () => clearInterval(intervalo);
  }, []);

  useEffect(() => {
    if (!datos || chatEnfocadoRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("chat") !== "1") return;
    chatEnfocadoRef.current = true;
    const el = document.getElementById("seccion-comentarios");
    if (!el) return;
    setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      const campo = el.querySelector("textarea, input") as HTMLElement | null;
      campo?.focus({ preventScroll: true });
      setResaltarChat(true);
      setTimeout(() => setResaltarChat(false), 2500);
    }, 150);
  }, [datos]);

  const t = datos?.ticket;
  const esManager = usuario.rol === "manager";
  const tecnicoTelefono = (t as { tecnicoTelefono?: string | null } | undefined)?.tecnicoTelefono ?? null;
  const esperaRespuestaReportante = Boolean(
    (t as { esperaRespuestaReportante?: boolean } | undefined)?.esperaRespuestaReportante,
  );
  const nivelInfo = t ? NIVEL_PUNTOS[t.prioridad] : null;
  const alertaFecha = t ? estadoFechaObjetivo(t.fechaObjetivo, t.estado) : null;

  const waReportante =
    t && usuario.rol !== "reportante"
      ? enlaceWhatsApp(
          t.reportanteTelefono,
          `Hola ${t.reportante}, te escribo respecto al ticket ${t.folio} (${t.titulo}) del sistema de soporte.`,
        )
      : null;

  const waTecnico =
    t && usuario.rol === "reportante"
      ? enlaceWhatsApp(
          tecnicoTelefono,
          `Hola ${t.tecnico ?? ""}, te escribo sobre mi ticket ${t.folio} (${t.titulo}) registrado en la app de soporte.`,
        )
      : null;

  const accionesVisibles = datos
    ? usuario.rol === "reportante"
      ? { ...datos.acciones, reabrir: false }
      : datos.acciones
    : null;

  return (
    <>
      <Link href={RUTA_INICIO[usuario.rol]} className="inline-flex items-center gap-1 text-sm text-suave transition-colors hover:text-tinta">
        ← Volver
      </Link>

      {error && <div className="alerta-error mt-4">{error}</div>}
      {cargando && <SkeletonTicket />}

      {datos && t && accionesVisibles && (
        <div className="mt-3 grid gap-6 lg:grid-cols-[19rem_1fr]">
          <aside className="panel self-start p-5 lg:sticky lg:top-32">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-suave">{t.folio}</span>
              <InsigniaEstado estado={t.estado} />
            </div>
            <h1 className="mt-2 text-lg font-semibold tracking-tight">{t.titulo}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Prioridad valor={t.prioridad} />
              {nivelInfo && (
                <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${nivelInfo.clase}`}>
                  {nivelInfo.texto}
                </span>
              )}
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              {(
                [
                  ["Categoría", t.subcategoria ? `${t.categoria} · ${t.subcategoria}` : t.categoria],
                  ["Ubicación", [t.sede, t.area, t.pisoZona].filter(Boolean).join(" · ")],
                  ...(t.equipoActivo ? ([["Equipo", t.equipoActivo]] as [string, string][]) : []),
                  ...(t.impacto && ETIQUETAS_IMPACTO[t.impacto]
                    ? ([["Impacto", ETIQUETAS_IMPACTO[t.impacto]]] as [string, string][])
                    : []),
                  ["Reporta", t.reportante],
                ] as [string, string][]
              ).map(([etiqueta, valor]) => (
                <div key={etiqueta}>
                  <dt className="text-xs text-suave">{etiqueta}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
              {usuario.rol !== "reportante" && (
                <>
                  <div>
                    <dt className="text-xs text-suave">Correo de contacto</dt>
                    <dd>
                      <a href={`mailto:${t.reportanteCorreo}`} className="break-all underline underline-offset-2">
                        {t.reportanteCorreo}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-suave">Teléfono de contacto</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      {t.reportanteTelefono ? (
                        <a href={`tel:${t.reportanteTelefono}`} className="underline underline-offset-2">
                          {t.reportanteTelefono}
                        </a>
                      ) : (
                        "—"
                      )}
                      {waReportante && (
                        <a
                          href={waReportante}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-[#15803d] bg-[#dcfce7] px-2 py-0.5 text-xs font-medium text-[#166534] transition-colors hover:bg-[#bbf7d0]"
                        >
                          WhatsApp
                        </a>
                      )}
                    </dd>
                  </div>
                  {esManager && t.similares && t.similares.length > 0 && (
                    <div className="mt-3 border-t border-borde pt-3">
                      <dt className="text-xs text-suave">Tickets similares (antecedentes)</dt>
                      <ul className="mt-1 space-y-1 text-sm">
                        {t.similares.map((s) => (
                          <li key={s.id}>
                            <Link href={`/tickets/${s.id}`} className="text-xs underline underline-offset-2 hover:text-tinta">
                              {s.folio} — {s.titulo}
                            </Link>
                            <span className="ml-1 text-[11px] text-suave">{ETIQUETAS_ESTADO[s.estado] ?? s.estado}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
              <div>
                <dt className="text-xs text-suave">Atiende</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span>{t.tecnico ?? "Pendiente de asignación"}</span>
                  {waTecnico && (
                    <a
                      href={waTecnico}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border border-[#15803d] bg-[#dcfce7] px-2 py-0.5 text-xs font-medium text-[#166534] transition-colors hover:bg-[#bbf7d0]"
                    >
                      WhatsApp
                    </a>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-suave">Registrado</dt>
                <dd>{fechaHora(t.creadoEn)}</dd>
              </div>
              <div>
                <dt className="text-xs text-suave">Fecha objetivo</dt>
                <dd
                  className={
                    alertaFecha === "vencido"
                      ? "font-semibold text-error"
                      : alertaFecha === "riesgo"
                        ? "font-semibold text-rosa"
                        : ""
                  }
                >
                  {fechaHora(t.fechaObjetivo)}
                  {alertaFecha === "vencido" && (
                    <span className="animar-pulso-sutil ml-2 inline-block rounded border border-error/40 bg-error/10 px-1.5 py-0.5 text-[11px] font-medium text-error">
                      Vencido
                    </span>
                  )}
                  {alertaFecha === "riesgo" && (
                    <span className="ml-2 rounded border border-rosa/40 bg-rosa/10 px-1.5 py-0.5 text-[11px] font-medium text-rosa">
                      Por vencer
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </aside>

          <div className="min-w-0 space-y-6">
            <section className="panel p-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">Qué sucede y detalles</h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{t.descripcion}</p>
            </section>

            <Evidencias ticketId={t.id} evidencias={datos.evidencias} etapasPermitidas={datos.acciones.etapasEvidencia} alCambiar={recargar} />

            {datos.tecnico && <PanelTecnico key={t.estado} detalle={datos} tecnico={datos.tecnico} recargar={recargar} />}

            {usuario.rol !== "tecnico" && (
              <AccionesTicket ticketId={t.id} acciones={accionesVisibles} recargar={recargar} />
            )}

            {usuario.rol === "reportante" && t.estado === "cerrado" && (
              <section className="panel flex flex-col items-start justify-between gap-4 border-l-4 border-l-institucional p-5 sm:flex-row sm:items-center">
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-ciruela">
                    Este reporte ya está cerrado
                  </p>
                  <p className="text-suave">
                    Si el problema continúa, puedes abrir un nuevo ticket vinculado a este antecedente.
                  </p>
                </div>
                <Link
                  href={`/reportante/nuevo?relacionado=${t.id}`}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-institucional px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-all duration-150 hover:-translate-y-0.5 hover:bg-institucional-oscuro hover:shadow-lg active:translate-y-0"
                >
                  <span>Registrar nuevo reporte relacionado</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </section>
            )}

            {esManager && <Relacionados ticketId={t.id} />}

            <div
              id="seccion-comentarios"
              className={`scroll-mt-36 rounded-lg transition-all duration-300 ${
                resaltarChat ? "ring-2 ring-institucional" : ""
              }`}
            >
              <Comentarios
                ticketId={t.id}
                comentarios={datos.comentarios}
                puedeComentar={datos.acciones.comentar}
                obligarRespuesta={usuario.rol === "reportante" && esperaRespuestaReportante}
                recargar={recargar}
              />
            </div>

            {esManager && datos.historial && <Historial eventos={datos.historial} />}
          </div>
        </div>
      )}
    </>
  );
}