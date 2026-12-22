"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, useApi } from "@/lib/api";
import { fechaHora } from "@/lib/formato";

interface Notificacion {
  id: number;
  ticketId: number | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  creadaEn: string;
  leidaEn: string | null;
  evidenciaId?: number | null;
}

interface Respuesta {
  notificaciones: Notificacion[];
  sinLeer: number;
}

const TITULO_BASE = "Soporte interno · IEEQ";
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export function Campana() {
  const router = useRouter();
  const { datos, recargar } = useApi<Respuesta>("/notificaciones");
  const [abierta, setAbierta] = useState(false);
  const [contadorOculto, setContadorOculto] = useState(false);
  const [leidasLocal, setLeidasLocal] = useState<Set<number>>(new Set());
  const [imagenesFallidas, setImagenesFallidas] = useState<Set<number>>(new Set());
  const contenedor = useRef<HTMLDivElement>(null);
  const recargarRef = useRef(recargar);
  const ultimoSinLeerRef = useRef(0);

  useEffect(() => {
    recargarRef.current = recargar;
  });

  useEffect(() => {
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") recargarRef.current();
    }, 10000);
    return () => clearInterval(intervalo);
  }, []);

  const notificaciones = datos?.notificaciones ?? [];
  const sinLeerReal = notificaciones.filter((n) => !n.leidaEn && !leidasLocal.has(n.id)).length;

  useEffect(() => {
    if (sinLeerReal > ultimoSinLeerRef.current && !abierta) {
      setContadorOculto(false);
    }
    ultimoSinLeerRef.current = sinLeerReal;
  }, [sinLeerReal, abierta]);

  const mostrarContador = sinLeerReal > 0 && !contadorOculto && !abierta;

  useEffect(() => {
    document.title = mostrarContador ? `(${sinLeerReal}) ${TITULO_BASE}` : TITULO_BASE;
    return () => {
      document.title = TITULO_BASE;
    };
  }, [mostrarContador, sinLeerReal]);

  useEffect(() => {
    if (!abierta) return;
    const cerrarFuera = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierta(false);
    };
    document.addEventListener("mousedown", cerrarFuera);
    return () => document.removeEventListener("mousedown", cerrarFuera);
  }, [abierta]);

  function alternarPanel() {
    setAbierta((prev) => {
      const siguiente = !prev;
      if (siguiente) setContadorOculto(true);
      return siguiente;
    });
  }

  function marcarLeidaAlPasar(n: Notificacion) {
    if (n.leidaEn || leidasLocal.has(n.id)) return;
    setLeidasLocal((prev) => {
      const copia = new Set(prev);
      copia.add(n.id);
      return copia;
    });
    api(`/notificaciones/${n.id}/leer`, { method: "POST" }).catch(() => undefined);
  }

  async function abrir(n: Notificacion) {
    if (!n.leidaEn && !leidasLocal.has(n.id)) {
      setLeidasLocal((prev) => new Set(prev).add(n.id));
      await api(`/notificaciones/${n.id}/leer`, { method: "POST" }).catch(() => undefined);
    }
    setAbierta(false);
    recargar();
    if (n.ticketId) {
      const destino = n.tipo === "comentario" ? `/tickets/${n.ticketId}?chat=1` : `/tickets/${n.ticketId}`;
      router.push(destino);
    } else {
      router.push("/admin");
    }
  }

  async function leerTodas() {
    setLeidasLocal(new Set(notificaciones.map((n) => n.id)));
    await api("/notificaciones/leer-todas", { method: "POST" }).catch(() => undefined);
    recargar();
  }

  return (
    <div ref={contenedor} className="relative">
      <button
        type="button"
        onClick={alternarPanel}
        aria-label={`Notificaciones${mostrarContador ? `, ${sinLeerReal} sin leer` : ""}`}
        className="relative cursor-pointer p-1.5 hover:text-white/80"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {mostrarContador && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rosa px-1 text-[10px] font-semibold text-white">
            {sinLeerReal > 9 ? "9+" : sinLeerReal}
          </span>
        )}
      </button>

      {abierta && (
        <div className="panel fixed left-4 right-4 top-16 z-50 text-tinta shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b-2 border-borde px-4 py-2">
            <p className="text-sm font-semibold text-ciruela">Notificaciones</p>
            {sinLeerReal > 0 && (
              <button onClick={leerTodas} className="cursor-pointer text-xs text-institucional underline underline-offset-2">
                Marcar todas como leídas
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-borde overflow-y-auto">
            {notificaciones.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-suave">No tiene notificaciones.</li>
            )}
            {notificaciones.map((n) => {
              const noLeida = !n.leidaEn && !leidasLocal.has(n.id);
              const mostrarMiniatura = Boolean(n.evidenciaId) && !imagenesFallidas.has(n.evidenciaId!);
              return (
                <li key={n.id}>
                  <button
                    onClick={() => abrir(n)}
                    onMouseEnter={() => marcarLeidaAlPasar(n)}
                    className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-lavanda ${
                      noLeida ? "border-l-4 border-l-institucional bg-white" : "border-l-4 border-l-transparent"
                    }`}
                  >
                    {mostrarMiniatura && (
                      <img
                        src={`${API_BASE}/evidencias/${n.evidenciaId}/miniatura`}
                        alt="Evidencia inicial"
                        onError={() =>
                          setImagenesFallidas((prev) => new Set(prev).add(n.evidenciaId!))
                        }
                        className="h-11 w-11 shrink-0 rounded border border-borde object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={noLeida ? "font-semibold" : "text-suave"}>{n.titulo}</p>
                      <p className="mt-0.5 text-xs text-suave">{n.mensaje}</p>
                      <p className="mt-1 text-[11px] text-suave">{fechaHora(n.creadaEn)}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}