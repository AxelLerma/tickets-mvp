"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { api, useAccion } from "@/lib/api";
import { fechaHora } from "@/lib/formato";
import type { Comentario } from "@/lib/tipos";
import { useSesion } from "./SesionProvider";

const ROL: Record<string, { nombre: string; borde: string; texto: string }> = {
  reportante: { nombre: "Reportante", borde: "border-rosa", texto: "text-rosa" },
  tecnico: { nombre: "Técnico", borde: "border-institucional", texto: "text-institucional" },
  manager: { nombre: "Coordinación", borde: "border-ciruela", texto: "text-ciruela" },
  admin: { nombre: "Administración", borde: "border-ciruela", texto: "text-ciruela" },
};

export function Comentarios({
  ticketId,
  comentarios,
  puedeComentar,
  obligarRespuesta = false,
  recargar,
}: {
  ticketId: number;
  comentarios: Comentario[];
  puedeComentar: boolean;
  obligarRespuesta?: boolean;
  recargar: () => void;
}) {
  const { usuario } = useSesion();
  const { error, ocupado, ejecutar } = useAccion(recargar);
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(obligarRespuesta);
  const [ultimoVistoId, setUltimoVistoId] = useState<number>(0);
  const conversacion = useRef<HTMLUListElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);

  const claveStorage = `chat_visto_${usuario.id}_${ticketId}`;

  useEffect(() => {
    try {
      const guardado = Number(localStorage.getItem(claveStorage) ?? "0");
      setUltimoVistoId(Number.isFinite(guardado) ? guardado : 0);
    } catch {
      setUltimoVistoId(0);
    }
  }, [claveStorage]);

  useEffect(() => {
    if (obligarRespuesta) setAbierto(true);
  }, [obligarRespuesta]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("chat") !== "1") return;
    setAbierto(true);
    url.searchParams.delete("chat");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setTimeout(() => {
      campoTexto.current?.focus();
    }, 100);
  }, [ticketId]);

  const mensajesAjenos = comentarios.filter(
    (c) => c.tipo !== "sistema" && c.autorId !== usuario.id,
  );
  const ultimoAjenoId =
    mensajesAjenos.length > 0 ? Math.max(...mensajesAjenos.map((c) => c.id)) : 0;

  useEffect(() => {
    if (!abierto) return;
    const el = conversacion.current;
    if (el) el.scrollTop = el.scrollHeight;

    if (ultimoAjenoId > ultimoVistoId) {
      setUltimoVistoId(ultimoAjenoId);
      try {
        localStorage.setItem(claveStorage, String(ultimoAjenoId));
      } catch {
      }
    }
  }, [abierto, comentarios.length, ultimoAjenoId, ultimoVistoId, claveStorage]);

  const noLeidos = abierto
    ? 0
    : mensajesAjenos.filter((c) => c.id > ultimoVistoId).length;

  function enviarMensaje() {
    if (ocupado || !texto.trim()) return;
    ejecutar(async () => {
      await api(`/tickets/${ticketId}/comentarios`, { method: "POST", body: JSON.stringify({ texto }) });
      setTexto("");
    });
  }

  function manejarTecla(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      enviarMensaje();
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end">
      {abierto && (
        <section className="animar-entrada mb-3 flex w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-xl border-2 border-ciruela/30 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-ciruela px-4 py-3 text-white">
            <div>
              <h2 className="text-sm font-semibold">Mensajes del ticket</h2>
              <p className="text-[11px] text-white/75">Reportante, técnico y coordinación</p>
            </div>
            {!obligarRespuesta && (
              <button
                type="button"
                onClick={() => setAbierto(false)}
                aria-label="Cerrar mensajes"
                className="cursor-pointer px-1 text-lg leading-none transition-opacity hover:opacity-80"
              >
                ×
              </button>
            )}
          </header>

          {obligarRespuesta && (
            <div className="border-b border-[#d97706] bg-[#fef3c7] px-3 py-2 text-xs font-medium text-[#92400e]">
              El equipo de soporte espera tu respuesta para continuar con la atención de este ticket.
            </div>
          )}

          <ul ref={conversacion} className="max-h-80 min-h-40 space-y-3 overflow-y-auto bg-lavanda p-3">
            {comentarios.length === 0 && <li className="py-4 text-center text-sm text-suave">Aún no hay mensajes.</li>}
            {comentarios.map((c, idx) => {
              const retraso = { animationDelay: `${Math.min(idx * 20, 120)}ms` };
              if (c.tipo === "sistema") {
                return (
                  <li
                    key={c.id}
                    style={retraso}
                    className="animar-burbuja mx-auto w-fit max-w-[90%] border border-dashed border-ciruela/50 px-3 py-1 text-center text-xs text-suave"
                  >
                    {c.texto} · {fechaHora(c.creadoEn)}
                  </li>
                );
              }
              const mio = c.autorId === usuario.id;
              const rol = ROL[c.rolAutor ?? "manager"];
              return (
                <li
                  key={c.id}
                  style={retraso}
                  className={`animar-burbuja flex ${mio ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg border-2 bg-white px-3 py-2 text-sm shadow-[2px_2px_0_rgba(75,35,119,0.2)] ${rol.borde} ${
                      mio ? "rounded-br-none" : "rounded-bl-none"
                    }`}
                  >
                    <p className="text-[11px]">
                      <span className={`font-semibold ${rol.texto}`}>{mio ? "Usted" : c.autor}</span>
                      <span className="text-suave"> · {fechaHora(c.creadoEn)}</span>
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{c.texto}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          {puedeComentar && (
            <div className="space-y-2 border-t border-borde bg-white p-3">
              {error && <div className="alerta-error text-xs">{error}</div>}
              <textarea
                ref={campoTexto}
                id="comentario"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={manejarTecla}
                rows={2}
                maxLength={2000}
                placeholder={obligarRespuesta ? "Escribe tu respuesta obligatoria…" : "Escribe un mensaje… (Enter para enviar)"}
                className="entrada text-sm"
              />
              <button
                disabled={ocupado || !texto.trim()}
                onClick={enviarMensaje}
                className="boton w-full"
              >
                {obligarRespuesta ? "Responder y continuar" : "Enviar"}
              </button>
            </div>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex cursor-pointer items-center gap-2 rounded-full bg-ciruela px-4 py-3 text-sm font-semibold text-white shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:bg-institucional active:translate-y-0 active:scale-95"
      >
        <span>{abierto ? "Ocultar chat" : "Mensajes"}</span>
        {noLeidos > 0 && (
          <span className="animar-pulso-sutil flex h-5 min-w-5 items-center justify-center rounded-full bg-rosa px-1.5 text-xs">
            {noLeidos}
          </span>
        )}
      </button>
    </div>
  );
}