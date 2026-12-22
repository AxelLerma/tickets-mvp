"use client";

import { useEffect, useRef, useState } from "react";
import { api, subirArchivo, useAccion, useApi } from "@/lib/api";
import { duracion, fechaHora } from "@/lib/formato";
import type { Catalogos, DatosTecnico, Detalle, Etapa } from "@/lib/tipos";
import { useSesion } from "./SesionProvider";
import { useToast } from "./Toast";

const MIN_ENCONTRO = 30;

function Dato({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{texto}</p>
    </div>
  );
}

function AvisoTiempo({ accion }: { accion: "Iniciar atención" | "Retomar atención" }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border-2 border-amber-400 bg-amber-400/15 px-4 py-3 text-sm text-amber-950 dark:text-amber-100"
    >
      <span className="mt-0.5 text-lg leading-none" aria-hidden="true">
        ⏱
      </span>
      <div className="space-y-1">
        <p className="font-semibold">Aviso importante sobre el tiempo de atención</p>
        <p className="text-xs leading-relaxed">
          Tu tiempo comenzará a contar en el momento en que pulses <strong>{accion}</strong> y{" "}
          <strong>seguirá corriendo de forma continua</strong> hasta que{" "}
          <strong>cierres el ticket</strong> o lo <strong>pongas en espera</strong>.
        </p>
      </div>
    </div>
  );
}

function ZonaEvidencia({
  id,
  ticketId,
  etapa,
  titulo,
  descripcion,
  cantidadActual,
  resaltado,
  recargar,
}: {
  id?: string;
  ticketId: number;
  etapa: Etapa;
  titulo: string;
  descripcion: string;
  cantidadActual: number;
  resaltado?: boolean;
  recargar: () => void;
}) {
  const { mostrarToast } = useToast();
  const [progreso, setProgreso] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const completa = cantidadActual > 0;

  async function manejarArchivo(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setProgreso(0);
    try {
      await subirArchivo(archivo, { ticketId: String(ticketId), etapa }, setProgreso);
      mostrarToast("Evidencia subida correctamente");
      recargar();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "No fue posible subir la evidencia.";
      setError(msg);
      mostrarToast(msg, "error");
    } finally {
      setProgreso(null);
    }
  }

  return (
    <div id={id} className="scroll-mt-36 space-y-2 rounded-lg transition-all duration-300">
      <label
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-5 text-center transition-all duration-200 ${
          resaltado
            ? "border-amber-400 bg-amber-400/15 ring-2 ring-amber-400/70"
            : completa
              ? "border-[#0f766e] bg-[#0f766e]/10 hover:bg-[#0f766e]/15"
              : "border-institucional bg-institucional/5 hover:bg-institucional/10"
        }`}
      >
        <input
          type="file"
          accept="image/*,video/*,application/pdf"
          disabled={progreso !== null}
          className="sr-only"
          onChange={(e) => {
            manejarArchivo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <span
          className={`mb-2 flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 ${
            completa ? "bg-[#0f766e] text-white" : "bg-institucional text-white"
          }`}
        >
          {progreso !== null ? (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : completa ? (
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
              />
            </svg>
          )}
        </span>
        <span className="text-sm font-semibold text-tinta">{titulo}</span>
        <span className="mt-0.5 text-xs text-suave">{descripcion}</span>
        <span
          className={`mt-2 rounded-full px-3 py-1 text-xs font-medium ${
            completa ? "bg-[#0f766e]/20 text-[#0f766e]" : "bg-institucional text-white"
          }`}
        >
          {progreso !== null
            ? `Subiendo… ${progreso}%`
            : completa
              ? `✓ ${cantidadActual} archivo(s) cargado(s) — Clic para agregar otro`
              : "Seleccionar foto, PDF o video"}
        </span>
      </label>

      {progreso !== null && (
        <div className="animar-desplegar h-2 w-full overflow-hidden rounded-full bg-borde">
          {progreso > 0 && progreso < 100 ? (
            <div className="h-full bg-institucional transition-[width] duration-150" style={{ width: `${progreso}%` }} />
          ) : (
            <div className="barra-subida h-full w-1/3 rounded-full bg-institucional" />
          )}
        </div>
      )}
      {error && <p className="text-xs font-medium text-error">{error}</p>}
    </div>
  );
}

function FormularioPaso({
  ticketId,
  numeroPaso,
  ocupado,
  ejecutar,
  mostrarToast,
}: {
  ticketId: number;
  numeroPaso: number;
  ocupado: boolean;
  ejecutar: (accion: () => Promise<unknown>) => Promise<void>;
  mostrarToast: (texto: string, tipo?: "exito" | "error" | "info") => void;
}) {
  const [descripcion, setDescripcion] = useState("");
  const [resultado, setResultado] = useState("");
  const [guardado, setGuardado] = useState(false);
  const haySinGuardar = descripcion.trim().length > 0 || resultado.trim().length > 0;
  const valido = descripcion.trim().length > 0 && resultado.trim().length > 0;

  useEffect(() => {
    if (!haySinGuardar) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [haySinGuardar]);

  return (
    <div className="space-y-3 border-2 border-borde bg-white p-4">
      <p className="text-sm font-medium">Agregar paso {numeroPaso}</p>
      <textarea
        value={descripcion}
        onChange={(e) => setDescripcion(e.target.value)}
        rows={2}
        placeholder="Ejemplo: Revisé cable de corriente y fuente de poder"
        className="entrada"
      />
      <textarea
        value={resultado}
        onChange={(e) => setResultado(e.target.value)}
        rows={2}
        placeholder="Ejemplo: El cable estaba flojo; se reconectó y el equipo ya enciende"
        className="entrada"
      />
      {haySinGuardar && (
        <div className="animar-desplegar rounded border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-xs text-[#92400e]">
          Tienes texto sin guardar en este paso. Pulsa <strong>Guardar paso {numeroPaso}</strong> antes de salir para no perderlo.
        </div>
      )}
      <button
        disabled={ocupado || !valido}
        onClick={() =>
          ejecutar(async () => {
            await api(`/tickets/${ticketId}/pasos`, {
              method: "POST",
              body: JSON.stringify({ descripcion: descripcion.trim(), resultado: resultado.trim() }),
            });
            setDescripcion("");
            setResultado("");
            setGuardado(true);
            mostrarToast(`Paso ${numeroPaso} guardado`);
            setTimeout(() => setGuardado(false), 1500);
          })
        }
        className={`boton ${guardado ? "bg-[#0f766e] hover:bg-[#0f766e]" : ""}`}
      >
        {guardado ? "✓ Paso guardado" : `Guardar paso ${numeroPaso}`}
      </button>
    </div>
  );
}

export function PanelTecnico({ detalle, tecnico, recargar }: { detalle: Detalle; tecnico: DatosTecnico; recargar: () => void }) {
  const { usuario } = useSesion();
  const { mostrarToast } = useToast();
  const { ticket, acciones, evidencias } = detalle;
  const { intervencion, pasos, esperas, cierre } = tecnico;
  const { error, ocupado, ejecutar } = useAccion(recargar);
  const { datos: catalogos } = useApi<Catalogos>("/catalogos");

  const [encontro, setEncontro] = useState(intervencion.comoSeEncontro ?? "");
  const [queSeHizo, setQueSeHizo] = useState(intervencion.queSeHizo ?? "");
  const [comoSeDejo, setComoSeDejo] = useState(intervencion.comoSeDejo ?? "");
  const [materiales, setMateriales] = useState(intervencion.materiales ?? "");
  const [motivoCierre, setMotivoCierre] = useState(intervencion.motivoCierreId ? String(intervencion.motivoCierreId) : "");
  const [motivoEspera, setMotivoEspera] = useState("");
  const [detalleEspera, setDetalleEspera] = useState("");
  const [mostrarEspera, setMostrarEspera] = useState(false);
  const [estadoAutoguardado, setEstadoAutoguardado] = useState<string | null>(null);
  const [borradorGuardado, setBorradorGuardado] = useState(false);
  const [avisoEspera, setAvisoEspera] = useState<string | null>(null);
  const [resaltado, setResaltado] = useState<string | null>(null);
  const timerResaltado = useRef<ReturnType<typeof setTimeout> | null>(null);

  const base = `/tickets/${ticket.id}`;
  const esManager = usuario.rol === "manager";
  const esperaAbierta = esperas.find((e) => !e.fin);
  const cantInicial = evidencias.filter((e) => e.etapa !== "cierre" && !e.reemplazadaPor).length;
  const cantCierre = evidencias.filter((e) => e.etapa === "cierre" && !e.reemplazadaPor).length;
  const hayEvidenciaInicial = cantInicial > 0;
  const totalMinutos = esManager ? pasos.reduce((suma, p) => suma + (p.minutos ?? 0), 0) : 0;
  const encontroValido = encontro.trim().length >= MIN_ENCONTRO;
  const inicioCompletado =
    Boolean(intervencion.comoSeEncontro) ||
    ticket.estado === "en_proceso" ||
    ticket.estado === "en_espera" ||
    ticket.estado === "cerrado";
  const tienePasos = pasos.length > 0;

  const intervencionExtra = intervencion as { iniciadoEn?: string | null; inicio?: string | null };
  const horaInicio = intervencionExtra.iniciadoEn ?? intervencionExtra.inicio ?? null;

  function irARequisito(targetId: string) {
    const el = document.getElementById(targetId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
      setTimeout(() => el.focus({ preventScroll: true }), 250);
    }
    setResaltado(targetId);
    if (timerResaltado.current) clearTimeout(timerResaltado.current);
    timerResaltado.current = setTimeout(() => setResaltado(null), 2500);
  }

  useEffect(() => {
    return () => {
      if (timerResaltado.current) clearTimeout(timerResaltado.current);
    };
  }, []);

  const controles: { nombre: string; detalle: string; targetId: string; ok: boolean }[] = [
    {
      nombre: "Paso de troubleshooting",
      detalle: "Registrado en la sección 2",
      targetId: "seccion-troubleshooting",
      ok: cierre?.troubleshooting ?? tienePasos,
    },
    {
      nombre: "Qué se hizo",
      detalle: "Llena el primer cuadro de texto",
      targetId: "que",
      ok: queSeHizo.trim().length > 0,
    },
    {
      nombre: "Cómo se dejó",
      detalle: "Llena el segundo cuadro de texto",
      targetId: "dejo",
      ok: comoSeDejo.trim().length > 0,
    },
    {
      nombre: "Evidencia final de cierre",
      detalle: "Sube al menos una foto, PDF o video",
      targetId: "zona-evidencia-cierre",
      ok: cierre?.evidencia ?? cantCierre > 0,
    },
  ];
  const completados = controles.filter((c) => c.ok).length;
  const completo = completados === controles.length;
  const datosCierre = { queSeHizo, comoSeDejo, materiales, motivoCierreId: motivoCierre ? Number(motivoCierre) : null };

  const inicializado = useRef(false);
  useEffect(() => {
    if (!acciones.registrarTrabajo || !tienePasos) return;
    if (!inicializado.current) {
      inicializado.current = true;
      return;
    }
    const timer = setTimeout(async () => {
      setEstadoAutoguardado("Guardando borrador…");
      try {
        await api(`${base}/cierre`, {
          method: "PUT",
          body: JSON.stringify(datosCierre),
        });
        const hora = new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
        setEstadoAutoguardado(`Borrador guardado automáticamente (${hora})`);
      } catch {
        setEstadoAutoguardado("No se pudo autoguardar el borrador.");
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [queSeHizo, comoSeDejo, materiales, motivoCierre]);

  return (
    <section className="panel space-y-8 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">Atención técnica</h2>
      {error && <div className="alerta-error">{error}</div>}
      {avisoEspera && (
        <div className="animar-desplegar rounded border border-institucional/40 bg-aqua-claro px-4 py-2.5 text-sm text-institucional-oscuro">
          {avisoEspera}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">1. Cómo se encontró</h3>
          {inicioCompletado && horaInicio && (
            <span className="rounded-full border border-borde bg-fondo px-2.5 py-0.5 text-xs text-suave">
              Atención iniciada: <strong className="text-tinta">{fechaHora(horaInicio)}</strong>
              {ticket.estado === "en_espera" && " · En pausa (en espera)"}
              {ticket.estado === "cerrado" && " · Finalizada"}
            </span>
          )}
        </div>

        {ticket.estado === "asignado" && acciones.iniciar ? (
          <>
            <textarea
              value={encontro}
              onChange={(e) => setEncontro(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="Describa la condición inicial del equipo o servicio al llegar."
              className="entrada"
            />

            <ZonaEvidencia
              ticketId={ticket.id}
              etapa="inicial_tecnico"
              titulo="Subir evidencia inicial (antes de reparar)"
              descripcion="Toma o adjunta una foto del estado en que encontraste el equipo."
              cantidadActual={cantInicial}
              recargar={recargar}
            />

            <p className={`text-xs ${encontroValido && hayEvidenciaInicial ? "text-institucional" : "text-suave"}`}>
              {encontro.trim().length} de {MIN_ENCONTRO} caracteres mínimos
              {!hayEvidenciaInicial && " · Falta subir la evidencia inicial."}
            </p>

            <AvisoTiempo accion="Iniciar atención" />

            <button
              disabled={ocupado || !encontroValido || !hayEvidenciaInicial}
              onClick={() =>
                ejecutar(async () => {
                  await api(`${base}/iniciar`, { method: "POST", body: JSON.stringify({ comoSeEncontro: encontro }) });
                  mostrarToast("Atención iniciada");
                })
              }
              className="boton"
            >
              Iniciar atención
            </button>
          </>
        ) : ticket.estado === "reabierto" && acciones.iniciar ? (
          <>
            <Dato titulo="Condición registrada originalmente" texto={intervencion.comoSeEncontro} />
            <AvisoTiempo accion="Retomar atención" />
            <button
              disabled={ocupado}
              onClick={() =>
                ejecutar(async () => {
                  await api(`${base}/iniciar`, { method: "POST", body: "{}" });
                  mostrarToast("Atención retomada");
                })
              }
              className="boton"
            >
              Retomar atención
            </button>
          </>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{intervencion.comoSeEncontro ?? "Aún no se ha iniciado la atención."}</p>
        )}
      </div>

      {inicioCompletado && (pasos.length > 0 || acciones.registrarTrabajo) && (
        <div
          id="seccion-troubleshooting"
          className={`scroll-mt-36 space-y-4 border-t border-borde pt-6 transition-all duration-300 ${
            resaltado === "seccion-troubleshooting" ? "rounded-lg bg-amber-400/10 p-3 ring-2 ring-amber-400/70" : ""
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold">2. Troubleshooting (paso a paso)</h3>
              {esManager && totalMinutos > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-institucional/50 bg-institucional/15 px-3 py-1 text-xs font-semibold text-institucional">
                  <svg
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 6v6l4 2" />
                  </svg>
                  Tiempo total: {duracion(totalMinutos)}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-suave">
              Registra aquí cada acción o prueba que realices por separado (Paso 1, Paso 2, Paso 3…). No es necesario escribir todo en un solo cuadro: puedes ir agregando pasos conforme avanzas.
            </p>
          </div>

          {pasos.length > 0 && (
            <ol className="divide-y divide-borde border border-borde bg-white">
              {pasos.map((p, idx) => (
                <li key={p.id} className="animar-desplegar px-3 py-3 text-sm">
                  <p className="text-xs text-suave">
                    <span className="font-semibold text-tinta">Paso {idx + 1}</span> · {fechaHora(p.creadoEn)} · {p.autor}
                    {esManager && p.minutos != null ? ` · ${duracion(p.minutos)}` : ""}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{p.descripcion}</p>
                  <p className="mt-1 whitespace-pre-wrap text-suave">Resultado: {p.resultado}</p>
                </li>
              ))}
            </ol>
          )}

          {esManager && totalMinutos > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-institucional/40 bg-institucional/10 px-4 py-2.5">
              <span className="text-xs font-medium uppercase tracking-wide text-suave">
                Tiempo total invertido
              </span>
              <span className="text-lg font-bold text-institucional">
                {duracion(totalMinutos)}
              </span>
            </div>
          )}

          {acciones.registrarTrabajo && (
            <FormularioPaso
              ticketId={ticket.id}
              numeroPaso={pasos.length + 1}
              ocupado={ocupado}
              ejecutar={ejecutar}
              mostrarToast={mostrarToast}
            />
          )}
        </div>
      )}

      {inicioCompletado && (
        acciones.registrarTrabajo ? (
          tienePasos ? (
            <div className="space-y-4 border-t border-borde pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold">3. Cierre</h3>
                {estadoAutoguardado && <span className="text-xs text-suave">{estadoAutoguardado}</span>}
              </div>
              <div>
                <label htmlFor="que" className="etiqueta">
                  Qué se hizo
                </label>
                <textarea
                  id="que"
                  value={queSeHizo}
                  onChange={(e) => setQueSeHizo(e.target.value)}
                  rows={3}
                  maxLength={4000}
                  className={`entrada scroll-mt-36 transition-all duration-300 ${
                    resaltado === "que" ? "!border-amber-400 !bg-amber-400/10 ring-2 ring-amber-400/80" : ""
                  }`}
                />
              </div>
              <div>
                <label htmlFor="dejo" className="etiqueta">
                  Cómo se dejó (condición final y prueba realizada)
                </label>
                <textarea
                  id="dejo"
                  value={comoSeDejo}
                  onChange={(e) => setComoSeDejo(e.target.value)}
                  rows={3}
                  maxLength={4000}
                  className={`entrada scroll-mt-36 transition-all duration-300 ${
                    resaltado === "dejo" ? "!border-amber-400 !bg-amber-400/10 ring-2 ring-amber-400/80" : ""
                  }`}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="motivo-cierre" className="etiqueta">
                    Tipo de solución <span className="font-normal text-suave">(opcional)</span>
                  </label>
                  <select id="motivo-cierre" value={motivoCierre} onChange={(e) => setMotivoCierre(e.target.value)} className="entrada">
                    <option value="">Sin especificar</option>
                    {catalogos?.motivos.cierre.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mat" className="etiqueta">
                    Materiales o refacciones <span className="font-normal text-suave">(opcional)</span>
                  </label>
                  <input id="mat" value={materiales} onChange={(e) => setMateriales(e.target.value)} maxLength={1000} className="entrada" />
                </div>
              </div>

              <ZonaEvidencia
                id="zona-evidencia-cierre"
                ticketId={ticket.id}
                etapa="cierre"
                titulo="Subir evidencia final de cierre"
                descripcion="Adjunta la foto, PDF o video que demuestre que el problema quedó resuelto."
                cantidadActual={cantCierre}
                resaltado={resaltado === "zona-evidencia-cierre"}
                recargar={recargar}
              />

              <div
                className={`rounded-lg border-2 p-4 transition-colors duration-200 ${
                  completo
                    ? "border-[#0f766e]/50 bg-[#0f766e]/5"
                    : "border-borde bg-white"
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-tinta">
                    Requisitos para cerrar el ticket
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors duration-200 ${
                      completo
                        ? "bg-[#0f766e] text-white"
                        : "bg-lavanda text-ciruela"
                    }`}
                  >
                    {completados} / {controles.length} listos
                  </span>
                </div>

                <ul className="space-y-1.5 text-sm">
                  {controles.map((c) => (
                    <li key={c.nombre}>
                      <button
                        type="button"
                        onClick={() => irARequisito(c.targetId)}
                        className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-fondo"
                      >
                        <span className="flex items-start gap-2">
                          <span
                            className={`mt-0.5 font-bold ${
                              c.ok ? "text-[#0f766e]" : "text-suave"
                            }`}
                          >
                            {c.ok ? "✓" : "○"}
                          </span>
                          <span>
                            <span
                              className={`font-medium ${
                                c.ok ? "text-[#0f766e]" : "text-tinta"
                              }`}
                            >
                              {c.nombre}
                            </span>
                            {!c.ok && (
                              <span className="block text-xs text-suave">
                                {c.detalle}
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 text-xs font-medium ${
                            c.ok ? "text-[#0f766e]" : "text-amber-500"
                          }`}
                        >
                          {c.ok ? "Listo" : "Falta · Ir →"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                {completo && (
                  <p className="mt-3 text-xs font-medium text-[#0f766e]">
                    Todo listo. Ya puedes pulsar «Cerrar ticket».
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  disabled={ocupado}
                  onClick={() =>
                    ejecutar(async () => {
                      await api(`${base}/cierre`, { method: "PUT", body: JSON.stringify(datosCierre) });
                      const hora = new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
                      setEstadoAutoguardado(`Borrador guardado (${hora})`);
                      setBorradorGuardado(true);
                      mostrarToast("Borrador guardado");
                      setTimeout(() => setBorradorGuardado(false), 1500);
                    })
                  }
                  className="boton-secundario"
                >
                  {borradorGuardado ? "✓ Guardado" : "Guardar borrador"}
                </button>
                <button
                  disabled={ocupado || !completo}
                  onClick={() =>
                    ejecutar(async () => {
                      await api(`${base}/cierre`, { method: "PUT", body: JSON.stringify(datosCierre) });
                      await api(`${base}/cerrar`, { method: "POST" });
                      mostrarToast("Ticket cerrado correctamente");
                    })
                  }
                  className="boton"
                >
                  Cerrar ticket
                </button>
              </div>
            </div>
          ) : (
            <div className="border-t border-borde pt-6">
              <h3 className="text-base font-semibold text-suave">3. Cierre</h3>
              <p className="mt-1 text-sm text-suave">
                Registre al menos un paso de troubleshooting en la sección 2 para desbloquear el formulario de cierre.
              </p>
            </div>
          )
        ) : (
          (intervencion.queSeHizo || intervencion.comoSeDejo) && (
            <div className="space-y-4 border-t border-borde pt-6">
              <h3 className="text-base font-semibold">3. Cierre</h3>
              <Dato titulo="Qué se hizo" texto={intervencion.queSeHizo} />
              <Dato titulo="Cómo se dejó" texto={intervencion.comoSeDejo} />
              <Dato titulo="Tipo de solución" texto={intervencion.motivoCierre} />
              <Dato titulo="Materiales o refacciones" texto={intervencion.materiales} />
            </div>
          )
        )
      )}

      {inicioCompletado && (esperas.length > 0 || acciones.registrarTrabajo || ticket.estado === "en_espera") && (
        <div className="space-y-3 border-t border-borde pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">¿Necesitas información del reportante?</h3>
              <p className="text-xs text-suave">Pon el ticket en espera para pausar el tiempo y avisarle automáticamente.</p>
            </div>
            {!esperaAbierta && acciones.registrarTrabajo && (
              <button
                type="button"
                onClick={() => setMostrarEspera((v) => !v)}
                className="boton-secundario py-1.5 text-xs"
              >
                {mostrarEspera ? "Ocultar" : "Poner en espera"}
              </button>
            )}
          </div>

          {esperas.length > 0 && (
            <ul className="space-y-1 text-xs text-suave">
              {esperas.map((e) => (
                <li key={e.id}>
                  <span className="font-medium text-tinta">{e.motivo}</span> · {fechaHora(e.inicio)} → {e.fin ? fechaHora(e.fin) : "en espera"}
                </li>
              ))}
            </ul>
          )}

          {esperaAbierta && (acciones.registrarTrabajo || ticket.estado === "en_espera") ? (
            <button
              disabled={ocupado}
              onClick={() => {
                setAvisoEspera(null);
                ejecutar(async () => {
                  await api(`${base}/espera/terminar`, { method: "POST" });
                  setAvisoEspera("Atención reanudada correctamente.");
                  mostrarToast("Atención reanudada");
                });
              }}
              className="boton-secundario"
            >
              Ya recibí la información: reanudar atención
            </button>
          ) : (
            mostrarEspera &&
            acciones.registrarTrabajo && (
              <div className="animar-desplegar space-y-2 rounded-md border border-borde p-3">
                <select value={motivoEspera} onChange={(e) => setMotivoEspera(e.target.value)} aria-label="Motivo de la espera" className="entrada">
                  <option value="">Motivo de la espera…</option>
                  {catalogos?.motivos.espera.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
                <textarea
                  value={detalleEspera}
                  onChange={(e) => setDetalleEspera(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Detalle o pregunta para el reportante (opcional)"
                  className="entrada"
                />
                <button
                  disabled={ocupado || !motivoEspera}
                  onClick={() => {
                    setAvisoEspera(null);
                    ejecutar(async () => {
                      await api(`${base}/espera`, {
                        method: "POST",
                        body: JSON.stringify({ motivoId: Number(motivoEspera), detalle: detalleEspera }),
                      });
                      setMotivoEspera("");
                      setDetalleEspera("");
                      setMostrarEspera(false);
                      setAvisoEspera("Ticket puesto en espera correctamente. El tiempo quedó en pausa.");
                      mostrarToast("Ticket puesto en espera");
                    });
                  }}
                  className="boton-secundario"
                >
                  Confirmar espera y avisar al reportante
                </button>
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
}