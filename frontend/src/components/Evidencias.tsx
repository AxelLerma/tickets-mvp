"use client";

import { useState } from "react";
import { subirArchivo } from "@/lib/api";
import { ETIQUETAS_ETAPA, fechaHora, tamanoLegible } from "@/lib/formato";
import type { Etapa, Evidencia } from "@/lib/tipos";
import { useSesion } from "./SesionProvider";
import { useToast } from "./Toast";

interface Props {
  ticketId: number;
  evidencias: Evidencia[];
  etapasPermitidas: Etapa[];
  alCambiar: () => void;
}

const AYUDA_ETAPA: Record<string, string> = {
  inicial_reportante: "Foto o archivo del problema reportado.",
  inicial_tecnico: "Evidencia inicial del estado en que se encontró el equipo.",
  cierre: "Evidencia final del resultado (requerida únicamente al concluir y cerrar el ticket).",
};

function tipoCorto(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  return mime.startsWith("video/") ? "Video" : "Imagen";
}

export function Evidencias({ ticketId, evidencias, etapasPermitidas, alCambiar }: Props) {
  const { usuario } = useSesion();
  const { mostrarToast } = useToast();
  const [progreso, setProgreso] = useState<number | null>(null);
  const [etapaSubiendo, setEtapaSubiendo] = useState<Etapa | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visor, setVisor] = useState<Evidencia | null>(null);

  async function subir(archivo: File, etapaSubida: Etapa, reemplazaId?: number) {
    setError(null);
    setEtapaSubiendo(etapaSubida);
    setProgreso(0);
    try {
      await subirArchivo(
        archivo,
        { ticketId: String(ticketId), etapa: etapaSubida, ...(reemplazaId ? { reemplazaId: String(reemplazaId) } : {}) },
        setProgreso,
      );
      mostrarToast(reemplazaId ? "Evidencia reemplazada" : "Evidencia subida correctamente");
      alCambiar();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "No fue posible subir el archivo.";
      setError(msg);
      mostrarToast(msg, "error");
    } finally {
      setProgreso(null);
      setEtapaSubiendo(null);
    }
  }

  return (
    <section className="panel p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-suave">Evidencias</h2>
      {error && <div className="alerta-error mb-3">{error}</div>}

      {evidencias.length === 0 ? (
        <p className="text-sm text-suave">Aún no hay evidencias adjuntas.</p>
      ) : (
        <ul className="divide-y divide-borde">
          {evidencias.map((ev) => (
            <li key={ev.id} className={`flex gap-3 py-3 transition-opacity duration-150 ${ev.reemplazadaPor ? "opacity-60" : ""}`}>
              <a
                href={`/api/evidencias/${ev.id}/archivo`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 transition-transform duration-150 hover:scale-[1.03]"
                onClick={(e) => {
                  if (ev.mime.startsWith("image/")) {
                    e.preventDefault();
                    setVisor(ev);
                  }
                }}
              >
                {ev.tieneMiniatura ? (
                  <img
                    src={`/api/evidencias/${ev.id}/miniatura`}
                    alt={ev.nombre}
                    loading="lazy"
                    className="h-14 w-14 rounded-md border border-borde object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-md border border-borde bg-lavanda text-xs text-suave">
                    {tipoCorto(ev.mime)}
                  </span>
                )}
              </a>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{ev.nombre}</p>
                <p className="text-xs text-suave">
                  {ETIQUETAS_ETAPA[ev.etapa] ?? ev.etapa} · {ev.autor} · {fechaHora(ev.creadoEn)} · {tamanoLegible(ev.tamano)}
                  {ev.reemplazadaPor && " · Reemplazada"}
                </p>
              </div>
              {!ev.reemplazadaPor && ev.autorId === usuario.id && etapasPermitidas.includes(ev.etapa) && (
                <label className="cursor-pointer self-center text-sm text-institucional underline underline-offset-2 transition-opacity hover:opacity-80">
                  Reemplazar
                  <input
                    type="file"
                    accept="image/*,video/*,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const archivo = e.target.files?.[0];
                      if (archivo) subir(archivo, ev.etapa, ev.id);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
      )}

      {usuario.rol !== "tecnico" && etapasPermitidas.length > 0 && (
        <div className="mt-4 space-y-3 border-t border-borde pt-4">
          <div className={`grid gap-3 ${etapasPermitidas.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {etapasPermitidas.map((etapa) => (
              <div key={etapa} className="rounded-md border border-borde p-3 transition-colors duration-150 hover:border-institucional">
                <label htmlFor={`archivo-${etapa}`} className="etiqueta mb-1">
                  {ETIQUETAS_ETAPA[etapa] ?? etapa}
                </label>
                {AYUDA_ETAPA[etapa] && <p className="mb-2 text-xs text-suave">{AYUDA_ETAPA[etapa]}</p>}
                <input
                  id={`archivo-${etapa}`}
                  type="file"
                  accept="image/*,video/*,application/pdf"
                  disabled={progreso !== null}
                  onChange={(e) => {
                    const archivo = e.target.files?.[0];
                    if (archivo) subir(archivo, etapa);
                    e.target.value = "";
                  }}
                  className="entrada text-xs"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-suave">Imagen, PDF o video corto. Los archivos se almacenan de forma privada y no se eliminan.</p>
          {progreso !== null && (
            <div className="animar-desplegar">
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-borde">
                {progreso > 0 && progreso < 100 ? (
                  <div className="h-full bg-institucional transition-[width] duration-150" style={{ width: `${progreso}%` }} />
                ) : (
                  <div className="barra-subida h-full w-1/3 rounded-full bg-institucional" />
                )}
              </div>
              <p className="mt-1.5 flex items-center gap-2 text-xs text-suave">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-institucional border-t-transparent" />
                <span>
                  Subiendo {etapaSubiendo ? `(${ETIQUETAS_ETAPA[etapaSubiendo] ?? etapaSubiendo})` : ""}… {progreso}%
                </span>
              </p>
            </div>
          )}
        </div>
      )}

      {visor && (
        <div className="animar-entrada fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setVisor(null)}>
          <button
            className="absolute right-4 top-4 cursor-pointer text-3xl text-white transition-opacity hover:text-gray-300"
            onClick={() => setVisor(null)}
            aria-label="Cerrar visor"
          >
            &times;
          </button>
          <img
            src={`/api/evidencias/${visor.id}/archivo`}
            alt={visor.nombre}
            className="max-h-full max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </section>
  );
}