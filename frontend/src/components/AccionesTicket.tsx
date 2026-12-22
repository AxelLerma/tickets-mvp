"use client";

import { useState } from "react";
import { api, useAccion, useApi } from "@/lib/api";
import type { Acciones, Catalogos } from "@/lib/tipos";

type AccionesExt = Acciones & {
  ponerEnEspera?: boolean;
  terminarEspera?: boolean;
};

export function AccionesTicket({ ticketId, acciones, recargar }: { ticketId: number; acciones: Acciones; recargar: () => void }) {
  const acc = acciones as AccionesExt;
  const { error, ocupado, ejecutar } = useAccion(recargar);
  const { datos: catalogos } = useApi<Catalogos>("/catalogos");
  const [modo, setModo] = useState<"reabrir" | "cancelar" | "espera" | null>(null);
  const [texto, setTexto] = useState("");
  const [motivoId, setMotivoId] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  if (!acc.reabrir && !acc.cancelar && !acc.ponerEnEspera && !acc.terminarEspera && !aviso) return null;

  function volver() {
    setModo(null);
    setTexto("");
    setMotivoId("");
  }

  function confirmar() {
    setAviso(null);
    if (modo === "reabrir") {
      ejecutar(async () => {
        await api(`/tickets/${ticketId}/reabrir`, { method: "POST", body: JSON.stringify({ motivo: texto }) });
        volver();
        setAviso("Ticket reabierto correctamente.");
      });
    } else if (modo === "cancelar") {
      ejecutar(async () => {
        await api(`/tickets/${ticketId}/cancelar`, {
          method: "POST",
          body: JSON.stringify({ motivoId: Number(motivoId), detalle: texto }),
        });
        volver();
        setAviso("Ticket cancelado correctamente.");
      });
    } else if (modo === "espera") {
      ejecutar(async () => {
        await api(`/tickets/${ticketId}/espera`, {
          method: "POST",
          body: JSON.stringify({ motivoId: Number(motivoId), detalle: texto }),
        });
        volver();
        setAviso("Ticket puesto en espera correctamente.");
      });
    }
  }

  const puedeConfirmar = modo === "reabrir" ? texto.trim().length >= 5 : motivoId !== "";

  return (
    <section className="panel space-y-3 p-5">
      {error && <div className="alerta-error">{error}</div>}
      {aviso && (
        <div className="rounded border border-institucional/40 bg-aqua-claro px-4 py-2.5 text-sm text-institucional-oscuro">
          {aviso}
        </div>
      )}
      {!modo ? (
        <div className="flex flex-wrap gap-3">
          {acc.ponerEnEspera && (
            <button
              onClick={() => {
                setAviso(null);
                setModo("espera");
              }}
              className="boton-secundario"
            >
              Poner en espera
            </button>
          )}
          {acc.terminarEspera && (
            <button
              disabled={ocupado}
              onClick={() => {
                setAviso(null);
                ejecutar(async () => {
                  await api(`/tickets/${ticketId}/espera/terminar`, { method: "POST" });
                  setAviso("Ticket reanudado correctamente.");
                });
              }}
              className="boton"
            >
              Reanudar ticket
            </button>
          )}
          {acc.reabrir && (
            <button
              onClick={() => {
                setAviso(null);
                setModo("reabrir");
              }}
              className="boton-secundario"
            >
              Reabrir ticket
            </button>
          )}
          {acc.cancelar && (
            <button
              onClick={() => {
                setAviso(null);
                setModo("cancelar");
              }}
              className="boton-secundario"
            >
              Cancelar ticket
            </button>
          )}
        </div>
      ) : (
        <>
          {(modo === "cancelar" || modo === "espera") && (
            <div>
              <label htmlFor="motivo-accion" className="etiqueta">
                {modo === "cancelar" ? "Motivo de la cancelación" : "Motivo de la espera"}
              </label>
              <select id="motivo-accion" value={motivoId} onChange={(e) => setMotivoId(e.target.value)} className="entrada">
                <option value="">Seleccione un motivo…</option>
                {(modo === "cancelar" ? catalogos?.motivos.cancelacion : catalogos?.motivos.espera)?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
          <label htmlFor="texto-accion" className="etiqueta">
            {modo === "reabrir" ? "Motivo de la reapertura" : "Detalle (opcional)"}
          </label>
          <textarea id="texto-accion" value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={1000} className="entrada" />
          <div className="flex gap-3">
            <button disabled={ocupado || !puedeConfirmar} onClick={confirmar} className="boton">
              Confirmar
            </button>
            <button onClick={volver} className="boton-secundario">
              Volver
            </button>
          </div>
        </>
      )}
    </section>
  );
}