"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { InsigniaEstado } from "@/components/Insignias";
import { useToast } from "@/components/Toast";
import { api, useAccion, useApi } from "@/lib/api";
import { duracion, fechaHora } from "@/lib/formato";
import type { Catalogos } from "@/lib/tipos";

type Prioridad = "baja" | "normal" | "alta";
type Capacidad = "disponible" | "balanceado" | "saturado";
type Riesgo = "vencido" | "riesgo" | null;

interface TicketGestion {
  id: number;
  folio: string;
  titulo: string;
  estado: string;
  prioridad: Prioridad;
  fechaObjetivo: string;
  tecnicoId: number | null;
  tecnico: string | null;
  sede: string;
  categoria: string;
  riesgo: Riesgo;
}

interface TecnicoCarga {
  id: number;
  nombre: string;
  region: string | null;
  activos: number;
  enProceso: number;
  vencidos: number;
  porVencer: number;
  minutosSemana: number;
  cierresSemana: number;
  prioridadMaxima: Prioridad | null;
  puntos: number;
  capacidad: Capacidad;
}

interface Periodos {
  nombre: string;
  hoy: number;
  semana: number;
  mes: number;
}

interface Panel {
  totales: { abiertos: number; sinAsignar: number; enRiesgo: number; vencidos: number; reabiertos: number };
  tickets: TicketGestion[];
  tecnicos: TecnicoCarga[];
  cierres: { porTecnico: Periodos[]; porCategoria: Periodos[] };
  reabiertos: { id: number; folio: string; titulo: string; reabiertoEn: string; categoria: string; tecnico: string | null }[];
  repetidos: {
    categoriaSede: { categoria: string; sede: string; total: number }[];
    equipos: { equipo: string; total: number }[];
  };
}

const ETIQUETA_CAPACIDAD: Record<Capacidad, string> = {
  disponible: "Disponible",
  balanceado: "Balanceado",
  saturado: "Sobrecargado",
};

const ESTILO_CAPACIDAD: Record<Capacidad, string> = {
  disponible: "border-[#98cdd0] bg-aqua-claro text-institucional-oscuro",
  balanceado: "border-[#b7a2d6] bg-lavanda text-ciruela",
  saturado: "border-rosa bg-rosa text-white",
};

const COLOR_CAPACIDAD: Record<Capacidad, string> = {
  disponible: "#0f766e",
  balanceado: "#6b3a9a",
  saturado: "#c2185b",
};

const ETIQUETA_PRIORIDAD: Record<Prioridad, string> = {
  baja: "Bajo (1 pt)",
  normal: "Medio (2 pts)",
  alta: "Alto (3 pts)",
};

function SkeletonPanel() {
  return (
    <div className="animate-pulse space-y-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="panel space-y-2 p-4">
            <div className="h-8 w-12 rounded bg-borde" />
            <div className="h-3 w-20 rounded bg-borde" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel h-64 p-5" />
        <div className="panel h-64 p-5" />
      </div>
      <div className="panel h-48 p-5" />
    </div>
  );
}

function Indicador({ valor, texto, alerta }: { valor: number; texto: string; alerta?: boolean }) {
  return (
    <div className="panel tarjeta-interactiva p-4">
      <p className={`text-3xl font-semibold ${alerta && valor > 0 ? "text-error" : "text-ciruela"}`}>{valor}</p>
      <p className="text-sm text-suave">{texto}</p>
    </div>
  );
}

function InsigniaCapacidad({ valor }: { valor: Capacidad }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${ESTILO_CAPACIDAD[valor]}`}>
      {ETIQUETA_CAPACIDAD[valor]}
    </span>
  );
}

function InsigniaRiesgo({ valor }: { valor: Riesgo }) {
  if (!valor) return null;
  return valor === "vencido" ? (
    <span className="animar-pulso-sutil mt-0.5 inline-block rounded border border-error/40 bg-error/10 px-1.5 py-0.5 text-[11px] font-semibold text-error">
      Vencido
    </span>
  ) : (
    <span className="mt-0.5 inline-block rounded border border-rosa/40 bg-rosa/10 px-1.5 py-0.5 text-[11px] font-semibold text-rosa">
      En riesgo
    </span>
  );
}

function TablaPeriodos({ titulo, filas }: { titulo: string; filas: Periodos[] }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b-2 border-borde text-suave">
          <tr>
            <th className="px-4 py-2 font-medium">{titulo}</th>
            <th className="px-4 py-2 text-right font-medium">Hoy</th>
            <th className="px-4 py-2 text-right font-medium">Semana</th>
            <th className="px-4 py-2 text-right font-medium">Mes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-borde">
          {filas.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-4 text-center text-suave">
                Sin cierres en el mes.
              </td>
            </tr>
          )}
          {filas.map((f) => (
            <tr key={f.nombre}>
              <td className="px-4 py-2">{f.nombre}</td>
              <td className="px-4 py-2 text-right">{f.hoy}</td>
              <td className="px-4 py-2 text-right">{f.semana}</td>
              <td className="px-4 py-2 text-right">{f.mes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PanelOperativo() {
  const { mostrarToast } = useToast();
  const [dias, setDias] = useState(30);
  const { datos, error, cargando, recargar } = useApi<Panel>(`/manager/dashboard?dias=${dias}`);
  const { datos: catalogos } = useApi<Catalogos>("/catalogos");
  const { error: errorAccion, ocupado, ejecutar } = useAccion(recargar);
  const [filtroRegion, setFiltroRegion] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [tecnicoId, setTecnicoId] = useState("");
  const [comentario, setComentario] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [modalAccion, setModalAccion] = useState<{
    tipo: "espera" | "cancelar" | "reasignar";
    ticket: TicketGestion;
  } | null>(null);
  const [motivoId, setMotivoId] = useState("");
  const [detalleAccion, setDetalleAccion] = useState("");
  const [tecnicoModalId, setTecnicoModalId] = useState("");

  const recargarRef = useRef(recargar);
  useEffect(() => {
    recargarRef.current = recargar;
  });
  useEffect(() => {
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") recargarRef.current();
    }, 30000);
    return () => clearInterval(intervalo);
  }, []);

  const regionesDisponibles = useMemo(() => {
    if (!datos) return [];
    const set = new Set<string>();
    for (const t of datos.tecnicos) {
      if (t.region) set.add(t.region);
    }
    return Array.from(set).sort();
  }, [datos]);

  const categoriasDisponibles = useMemo(() => {
    if (!datos) return [];
    const set = new Set<string>();
    for (const t of datos.tickets) {
      if (t.categoria) set.add(t.categoria);
    }
    return Array.from(set).sort();
  }, [datos]);

  const tecnicosFiltrados = useMemo(() => {
    if (!datos) return [];
    return datos.tecnicos.filter((t) => !filtroRegion || t.region === filtroRegion);
  }, [datos, filtroRegion]);

  const visibles = useMemo(() => {
    if (!datos) return [];
    return datos.tickets.filter((t) => !filtroCategoria || t.categoria === filtroCategoria);
  }, [datos, filtroCategoria]);

  const idsVisibles = new Set(visibles.map((t) => t.id));
  const elegidos = seleccion.filter((id) => idsVisibles.has(id));
  const todosElegidos = visibles.length > 0 && elegidos.length === visibles.length;

  const graficaCarga = useMemo(
    () =>
      tecnicosFiltrados.map((t) => ({
        nombre: t.nombre.split(" ")[0],
        completo: t.nombre,
        activos: t.activos,
        puntos: t.puntos,
        capacidad: t.capacidad,
      })),
    [tecnicosFiltrados],
  );

  function alternar(id: number) {
    setSeleccion((actual) => (actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]));
  }

  function elegirMenosCargado() {
    if (tecnicosFiltrados.length === 0) return;
    const ordenado = [...tecnicosFiltrados].sort((a, b) => a.puntos - b.puntos || a.activos - b.activos || a.vencidos - b.vencidos);
    setTecnicoId(String(ordenado[0].id));
  }

  function reasignar() {
    setAviso(null);
    ejecutar(async () => {
      const r = await api<{ reasignados: number }>("/manager/reasignar", {
        method: "POST",
        body: JSON.stringify({ ticketIds: elegidos, tecnicoId: Number(tecnicoId), comentario }),
      });
      const msg = `${r.reasignados} ticket(s) asignado(s) correctamente.`;
      setAviso(msg);
      mostrarToast(msg);
      setSeleccion([]);
      setComentario("");
    });
  }

  function cambiarPrioridad(t: TicketGestion, prioridad: string) {
    setAviso(null);
    ejecutar(async () => {
      await api(`/manager/tickets/${t.id}/prioridad`, { method: "PATCH", body: JSON.stringify({ prioridad }) });
      const msg = `Nivel de ${t.folio} actualizado a ${ETIQUETA_PRIORIDAD[prioridad as Prioridad]}.`;
      setAviso(msg);
      mostrarToast(msg);
    });
  }

  function cambiarModalidadTicket(t: TicketGestion, modalidad: "remoto" | "presencial") {
    setAviso(null);
    ejecutar(async () => {
      await api(`/manager/tickets/${t.id}/modalidad`, {
        method: "PATCH",
        body: JSON.stringify({ modalidad }),
      });
      const msg = `Modalidad de ${t.folio} marcada como ${modalidad === "presencial" ? "Presencial (Alto · 3 pts)" : "En línea (Bajo · 1 pt)"}.`;
      setAviso(msg);
      mostrarToast(msg);
    });
  }

  function reanudarTicket(t: TicketGestion) {
    setAviso(null);
    ejecutar(async () => {
      await api(`/tickets/${t.id}/espera/terminar`, { method: "POST" });
      const msg = `Ticket ${t.folio} reanudado.`;
      setAviso(msg);
      mostrarToast(msg);
    });
  }

  function confirmarModalAccion() {
    if (!modalAccion) return;
    const { tipo, ticket } = modalAccion;

    if (tipo === "reasignar") {
      if (!tecnicoModalId) return;
      setAviso(null);
      ejecutar(async () => {
        await api("/manager/reasignar", {
          method: "POST",
          body: JSON.stringify({
            ticketIds: [ticket.id],
            tecnicoId: Number(tecnicoModalId),
            comentario: detalleAccion,
          }),
        });
        const msg = `Ticket ${ticket.folio} reasignado correctamente.`;
        setAviso(msg);
        mostrarToast(msg);
        setModalAccion(null);
        setTecnicoModalId("");
        setDetalleAccion("");
      });
      return;
    }

    if (!motivoId) return;
    setAviso(null);
    ejecutar(async () => {
      if (tipo === "espera") {
        await api(`/tickets/${ticket.id}/espera`, {
          method: "POST",
          body: JSON.stringify({ motivoId: Number(motivoId), detalle: detalleAccion }),
        });
        const msg = `Ticket ${ticket.folio} puesto en espera.`;
        setAviso(msg);
        mostrarToast(msg);
      } else {
        await api(`/tickets/${ticket.id}/cancelar`, {
          method: "POST",
          body: JSON.stringify({ motivoId: Number(motivoId), detalle: detalleAccion }),
        });
        const msg = `Ticket ${ticket.folio} cancelado.`;
        setAviso(msg);
        mostrarToast(msg);
      }
      setModalAccion(null);
      setMotivoId("");
      setDetalleAccion("");
    });
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-ciruela">Panel operativo</h1>
        <div className="flex items-center gap-2">
          <label htmlFor="dias" className="text-sm text-suave">
            Periodo
          </label>
          <select id="dias" value={dias} onChange={(e) => setDias(Number(e.target.value))} className="entrada w-auto py-2">
            <option value={7}>7 días</option>
            <option value={30}>30 días</option>
            <option value={90}>90 días</option>
          </select>
        </div>
      </div>

      {error && <div className="alerta-error mb-4">{error}</div>}
      {errorAccion && <div className="alerta-error mb-4">{errorAccion}</div>}
      {aviso && <div className="animar-desplegar mb-4 border border-institucional/40 bg-aqua-claro px-4 py-3 text-sm text-institucional-oscuro">{aviso}</div>}
      {cargando && <SkeletonPanel />}

      {datos && (
        <div className="space-y-8">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Indicador valor={datos.totales.abiertos} texto="Abiertos" />
            <Indicador valor={datos.totales.sinAsignar} texto="Sin asignar" alerta />
            <Indicador valor={datos.totales.enRiesgo} texto="En riesgo" alerta />
            <Indicador valor={datos.totales.vencidos} texto="Vencidos" alerta />
            <Indicador valor={datos.totales.reabiertos} texto={`Reabiertos (${dias} días)`} />
            <Link href="/manager/reincidencias" className="block">
              <Indicador
                valor={datos.repetidos.categoriaSede.length + datos.repetidos.equipos.length}
                texto={`Reincidencias (${dias} días)`}
              />
            </Link>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="panel p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">Carga activa por técnico (tickets)</h2>
                <select
                  aria-label="Filtrar técnicos por zona"
                  value={filtroRegion}
                  onChange={(e) => setFiltroRegion(e.target.value)}
                  className="entrada w-auto py-1 text-xs"
                >
                  <option value="">Todas las zonas</option>
                  {regionesDisponibles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-64 w-full">
                {graficaCarga.length === 0 ? (
                  <p className="py-20 text-center text-sm text-suave">Sin técnicos para mostrar.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={graficaCarga} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2d8ee" />
                      <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip
                        formatter={(value) => [value, "Tickets activos"]}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.completo ?? ""}
                      />
                      <Bar dataKey="activos" radius={[4, 4, 0, 0]}>
                        {graficaCarga.map((entry, idx) => (
                          <Cell key={`cell-tickets-${idx}`} fill={COLOR_CAPACIDAD[entry.capacidad]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="panel p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">Puntos de trabajo por técnico</h2>
                <span className="text-xs text-suave">Bajo 1 · Medio 2 · Alto 3 · Sobrecargado ≥ 8 pts</span>
              </div>
              <div className="h-64 w-full">
                {graficaCarga.length === 0 ? (
                  <p className="py-20 text-center text-sm text-suave">Sin técnicos para mostrar.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={graficaCarga} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2d8ee" />
                      <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} domain={[0, (max: number) => Math.max(10, max + 1)]} />
                      <Tooltip
                        formatter={(value) => [`${value} pts`, "Carga"]}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.completo ?? ""}
                      />
                      <Bar dataKey="puntos" radius={[4, 4, 0, 0]}>
                        {graficaCarga.map((entry, idx) => (
                          <Cell key={`cell-pts-${idx}`} fill={entry.puntos >= 8 ? "#c2185b" : entry.puntos >= 4 ? "#6b3a9a" : "#0f766e"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">Tickets abiertos</h2>
                <span className="rounded-full bg-lavanda px-2 py-0.5 text-xs font-semibold text-ciruela">
                  {visibles.length}
                </span>
              </div>
              {categoriasDisponibles.length > 1 && (
                <select
                  aria-label="Filtrar por categoría"
                  value={filtroCategoria}
                  onChange={(e) => setFiltroCategoria(e.target.value)}
                  className="entrada w-auto py-1.5 text-sm"
                >
                  <option value="">Todas las categorías</option>
                  {categoriasDisponibles.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {elegidos.length > 0 && (
              <div className="panel animar-desplegar mb-3 grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                <div>
                  <label htmlFor="tecnico" className="etiqueta">
                    Asignar en bloque a ({elegidos.length})
                  </label>
                  <select id="tecnico" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)} className="entrada">
                    <option value="">Seleccione un técnico…</option>
                    {tecnicosFiltrados.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre} · {t.region ?? "Sin región"} · {ETIQUETA_CAPACIDAD[t.capacidad]} ({t.puntos} pts)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="motivo" className="etiqueta">
                    Comentario <span className="font-normal text-suave">(opcional)</span>
                  </label>
                  <input id="motivo" value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={500} className="entrada" />
                </div>
                <button type="button" onClick={elegirMenosCargado} className="boton-secundario">
                  Sugerir menos cargado
                </button>
                <button disabled={ocupado || !tecnicoId} onClick={reasignar} className="boton">
                  Asignar seleccionados ({elegidos.length})
                </button>
              </div>
            )}

            <div className="space-y-3 md:hidden">
              {visibles.length === 0 && (
                <div className="panel px-4 py-6 text-center text-sm text-suave">No hay tickets abiertos.</div>
              )}
              {visibles.map((t) => (
                <div
                  key={`mob-${t.id}`}
                  className={`panel tarjeta-interactiva space-y-3 p-4 ${elegidos.includes(t.id) ? "bg-lavanda" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${t.folio}`}
                        checked={elegidos.includes(t.id)}
                        onChange={() => alternar(t.id)}
                        className="accent-institucional"
                      />
                      <Link href={`/tickets/${t.id}`} className="font-mono text-xs underline underline-offset-2">
                        {t.folio}
                      </Link>
                    </div>
                    <InsigniaEstado estado={t.estado} />
                  </div>

                  <div>
                    <p className="font-medium leading-snug text-tinta">{t.titulo}</p>
                    <p className="mt-0.5 text-xs text-suave">
                      {t.sede} · Técnico: {t.tecnico ?? "Sin asignar"}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className={t.riesgo === "vencido" ? "font-medium text-error" : "text-suave"}>
                        Vence: {fechaHora(t.fechaObjetivo)}
                      </span>
                      <InsigniaRiesgo valor={t.riesgo} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Nivel de ${t.folio}`}
                      value={t.prioridad}
                      disabled={ocupado}
                      onChange={(e) => cambiarPrioridad(t, e.target.value)}
                      className="entrada w-auto py-1 text-xs"
                    >
                      {(Object.keys(ETIQUETA_PRIORIDAD) as Prioridad[]).map((p) => (
                        <option key={p} value={p}>
                          {ETIQUETA_PRIORIDAD[p]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => cambiarModalidadTicket(t, "remoto")}
                      className="cursor-pointer rounded border border-borde bg-white px-2 py-1 text-xs transition-colors hover:bg-aqua-claro"
                    >
                      En línea
                    </button>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => cambiarModalidadTicket(t, "presencial")}
                      className="cursor-pointer rounded border border-borde bg-white px-2 py-1 text-xs transition-colors hover:bg-lavanda"
                    >
                      Presencial
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => {
                        setTecnicoModalId("");
                        setDetalleAccion("");
                        setModalAccion({ tipo: "reasignar", ticket: t });
                      }}
                      className="cursor-pointer rounded border border-institucional bg-white px-2 py-1.5 text-center text-xs font-medium text-institucional transition-colors hover:bg-aqua-claro"
                    >
                      Reasignar
                    </button>
                    {t.estado === "en_espera" ? (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => reanudarTicket(t)}
                        className="cursor-pointer rounded border border-[#0f766e] bg-[#ccfbf1] px-2 py-1.5 text-center text-xs font-medium text-[#115e59] transition-colors hover:bg-[#99f6e4]"
                      >
                        Reanudar
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => {
                          setMotivoId("");
                          setDetalleAccion("");
                          setModalAccion({ tipo: "espera", ticket: t });
                        }}
                        className="cursor-pointer rounded border border-[#d97706] bg-[#fef3c7] px-2 py-1.5 text-center text-xs font-medium text-[#92400e] transition-colors hover:bg-[#fde68a]"
                      >
                        En espera
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => {
                        setMotivoId("");
                        setDetalleAccion("");
                        setModalAccion({ tipo: "cancelar", ticket: t });
                      }}
                      className="cursor-pointer rounded border border-error bg-white px-2 py-1.5 text-center text-xs font-medium text-error transition-colors hover:bg-error hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="panel hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b-2 border-borde text-suave">
                  <tr>
                    <th className="w-8 px-2.5 py-2">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todos"
                        checked={todosElegidos}
                        onChange={() => setSeleccion(todosElegidos ? [] : visibles.map((t) => t.id))}
                        className="accent-institucional"
                      />
                    </th>
                    <th className="px-2.5 py-2 font-medium">Folio</th>
                    <th className="px-2.5 py-2 font-medium">Problema y sede</th>
                    <th className="px-2.5 py-2 font-medium">Nivel y modalidad</th>
                    <th className="px-2.5 py-2 font-medium">Estado</th>
                    <th className="px-2.5 py-2 font-medium">Técnico</th>
                    <th className="px-2.5 py-2 font-medium">Vence / Riesgo</th>
                    <th className="px-2.5 py-2 font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-suave">
                        No hay tickets abiertos.
                      </td>
                    </tr>
                  )}
                  {visibles.map((t) => (
                    <tr key={t.id} className={`transition-colors duration-150 ${elegidos.includes(t.id) ? "bg-lavanda" : "hover:bg-fondo"}`}>
                      <td className="px-2.5 py-2.5 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${t.folio}`}
                          checked={elegidos.includes(t.id)}
                          onChange={() => alternar(t.id)}
                          className="accent-institucional"
                        />
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 align-top font-mono text-xs">
                        <Link href={`/tickets/${t.id}`} className="underline underline-offset-2">
                          {t.folio}
                        </Link>
                      </td>
                      <td className="min-w-[10rem] px-2.5 py-2.5 align-top">
                        <p className="font-medium leading-tight">{t.titulo}</p>
                        <p className="mt-0.5 text-xs text-suave">{t.sede}</p>
                      </td>
                      <td className="px-2.5 py-2.5 align-top">
                        <select
                          aria-label={`Nivel de ${t.folio}`}
                          value={t.prioridad}
                          disabled={ocupado}
                          onChange={(e) => cambiarPrioridad(t, e.target.value)}
                          className="entrada w-28 py-1 text-xs"
                        >
                          {(Object.keys(ETIQUETA_PRIORIDAD) as Prioridad[]).map((p) => (
                            <option key={p} value={p}>
                              {ETIQUETA_PRIORIDAD[p]}
                            </option>
                          ))}
                        </select>
                        <div className="mt-1 flex gap-1">
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => cambiarModalidadTicket(t, "remoto")}
                            className="cursor-pointer rounded border border-borde bg-white px-1.5 py-0.5 text-[10px] transition-colors hover:bg-aqua-claro"
                            title="En línea (Bajo · 1 pt)"
                          >
                            En línea
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => cambiarModalidadTicket(t, "presencial")}
                            className="cursor-pointer rounded border border-borde bg-white px-1.5 py-0.5 text-[10px] transition-colors hover:bg-lavanda"
                            title="Presencial (Alto · 3 pts)"
                          >
                            Presencial
                          </button>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 align-top">
                        <InsigniaEstado estado={t.estado} />
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 align-top">{t.tecnico ?? "—"}</td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 align-top text-xs">
                        <p className={t.riesgo === "vencido" ? "font-medium text-error" : ""}>
                          {fechaHora(t.fechaObjetivo)}
                        </p>
                        <InsigniaRiesgo valor={t.riesgo} />
                      </td>
                      <td className="px-2.5 py-2.5 align-top">
                        <div className="flex min-w-[7rem] flex-col gap-1">
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => {
                              setTecnicoModalId("");
                              setDetalleAccion("");
                              setModalAccion({ tipo: "reasignar", ticket: t });
                            }}
                            className="cursor-pointer rounded border border-institucional bg-white px-2 py-1 text-center text-xs font-medium text-institucional transition-colors hover:bg-aqua-claro"
                          >
                            Reasignar
                          </button>
                          {t.estado === "en_espera" ? (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => reanudarTicket(t)}
                              className="cursor-pointer rounded border border-[#0f766e] bg-[#ccfbf1] px-2 py-1 text-center text-xs font-medium text-[#115e59] transition-colors hover:bg-[#99f6e4]"
                            >
                              Reanudar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => {
                                setMotivoId("");
                                setDetalleAccion("");
                                setModalAccion({ tipo: "espera", ticket: t });
                              }}
                              className="cursor-pointer rounded border border-[#d97706] bg-[#fef3c7] px-2 py-1 text-center text-xs font-medium text-[#92400e] transition-colors hover:bg-[#fde68a]"
                            >
                              En espera
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => {
                              setMotivoId("");
                              setDetalleAccion("");
                              setModalAccion({ tipo: "cancelar", ticket: t });
                            }}
                            className="cursor-pointer rounded border border-error bg-white px-2 py-1 text-center text-xs font-medium text-error transition-colors hover:bg-error hover:text-white"
                          >
                            Cancelar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">Carga por técnico</h2>
            <div className="grid gap-3 md:hidden">
              {tecnicosFiltrados.map((t) => (
                <div key={`mob-tec-${t.id}`} className="panel tarjeta-interactiva space-y-2 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-tinta">{t.nombre}</p>
                      <p className="text-xs text-suave">{t.region ?? "Sin región"}</p>
                    </div>
                    <InsigniaCapacidad valor={t.capacidad} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-borde pt-2 text-center text-xs">
                    <div>
                      <p className={`text-base font-semibold ${t.puntos >= 8 ? "text-rosa" : "text-ciruela"}`}>{t.puntos}</p>
                      <p className="text-suave">Puntos</p>
                    </div>
                    <div>
                      <p className="text-base font-semibold text-tinta">{t.activos}</p>
                      <p className="text-suave">Activos</p>
                    </div>
                    <div>
                      <p className="text-base font-semibold text-tinta">
                        <span className={t.vencidos > 0 ? "text-error" : ""}>{t.vencidos}</span> / {t.porVencer}
                      </p>
                      <p className="text-suave">Venc. / Riesgo</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="panel hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b-2 border-borde text-suave">
                  <tr>
                    <th className="px-4 py-2 font-medium">Técnico</th>
                    <th className="px-4 py-2 font-medium">Región</th>
                    <th className="px-4 py-2 font-medium">Capacidad</th>
                    <th className="px-4 py-2 text-right font-medium">Puntos</th>
                    <th className="px-4 py-2 text-right font-medium">Activos</th>
                    <th className="px-4 py-2 text-right font-medium">En proceso</th>
                    <th className="px-4 py-2 text-right font-medium">Vencidos / por vencer</th>
                    <th className="px-4 py-2 text-right font-medium">Horas (semana)</th>
                    <th className="px-4 py-2 text-right font-medium">Cierres (semana)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {tecnicosFiltrados.map((t) => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap px-4 py-2">{t.nombre}</td>
                      <td className="px-4 py-2">{t.region ?? "—"}</td>
                      <td className="px-4 py-2">
                        <InsigniaCapacidad valor={t.capacidad} />
                      </td>
                      <td className={`px-4 py-2 text-right font-semibold ${t.puntos >= 8 ? "text-rosa" : ""}`}>{t.puntos}</td>
                      <td className="px-4 py-2 text-right">{t.activos}</td>
                      <td className="px-4 py-2 text-right">{t.enProceso}</td>
                      <td className="px-4 py-2 text-right">
                        <span className={t.vencidos > 0 ? "font-semibold text-error" : ""}>{t.vencidos}</span> / {t.porVencer}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">{duracion(t.minutosSemana)}</td>
                      <td className="px-4 py-2 text-right">{t.cierresSemana}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-suave">
              La carga en puntos suma los tickets abiertos por nivel: Bajo = 1 pt, Medio = 2 pts, Alto = 3 pts. De 8 a 10 o más puntos se marca como Sobrecargado.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">Cierres del periodo</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <TablaPeriodos titulo="Por técnico" filas={datos.cierres.porTecnico} />
              <TablaPeriodos titulo="Por categoría" filas={datos.cierres.porCategoria} />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">Reabiertos ({dias} días)</h2>
            <div className="panel">
              {datos.reabiertos.length === 0 && <p className="px-4 py-4 text-sm text-suave">Sin reaperturas en el periodo.</p>}
              <ul className="divide-y divide-borde text-sm">
                {datos.reabiertos.map((r) => (
                  <li key={r.id} className="px-4 py-3">
                    <Link href={`/tickets/${r.id}`} className="font-mono text-xs underline underline-offset-2">
                      {r.folio}
                    </Link>{" "}
                    {r.titulo}
                    <p className="text-xs text-suave">
                      {r.categoria} · {r.tecnico ?? "Sin técnico"} · {fechaHora(r.reabiertoEn)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      )}

      {modalAccion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalAccion(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="panel animar-entrada w-full max-w-md space-y-4 bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-ciruela">
              {modalAccion.tipo === "reasignar"
                ? `Reasignar ticket: ${modalAccion.ticket.folio}`
                : modalAccion.tipo === "espera"
                  ? `Poner en espera: ${modalAccion.ticket.folio}`
                  : `Cancelar ticket: ${modalAccion.ticket.folio}`}
            </h2>
            <p className="text-sm text-suave">
              {modalAccion.ticket.titulo} · {modalAccion.ticket.sede}
            </p>

            {modalAccion.tipo === "reasignar" ? (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="modal-tecnico" className="etiqueta mb-0">
                    Nuevo técnico
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (tecnicosFiltrados.length === 0) return;
                      const ordenado = [...tecnicosFiltrados].sort(
                        (a, b) => a.puntos - b.puntos || a.activos - b.activos || a.vencidos - b.vencidos,
                      );
                      setTecnicoModalId(String(ordenado[0].id));
                    }}
                    className="cursor-pointer text-xs font-medium text-institucional underline underline-offset-2"
                  >
                    Sugerir menos cargado
                  </button>
                </div>
                <select
                  id="modal-tecnico"
                  value={tecnicoModalId}
                  onChange={(e) => setTecnicoModalId(e.target.value)}
                  className="entrada"
                >
                  <option value="">Seleccione un técnico…</option>
                  {tecnicosFiltrados.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre} · {t.region ?? "Sin región"} · {ETIQUETA_CAPACIDAD[t.capacidad]} ({t.puntos} pts)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="modal-motivo" className="etiqueta">
                  {modalAccion.tipo === "espera" ? "Motivo de la espera" : "Motivo de la cancelación"}
                </label>
                <select
                  id="modal-motivo"
                  value={motivoId}
                  onChange={(e) => setMotivoId(e.target.value)}
                  className="entrada"
                >
                  <option value="">Seleccione un motivo…</option>
                  {(modalAccion.tipo === "espera"
                    ? catalogos?.motivos.espera
                    : catalogos?.motivos.cancelacion
                  )?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="modal-detalle" className="etiqueta">
                {modalAccion.tipo === "reasignar" ? "Comentario" : "Detalle"}{" "}
                <span className="font-normal text-suave">(opcional)</span>
              </label>
              <textarea
                id="modal-detalle"
                rows={3}
                maxLength={1000}
                value={detalleAccion}
                onChange={(e) => setDetalleAccion(e.target.value)}
                className="entrada"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setModalAccion(null)} className="boton-secundario">
                Volver
              </button>
              <button
                type="button"
                disabled={ocupado || (modalAccion.tipo === "reasignar" ? !tecnicoModalId : !motivoId)}
                onClick={confirmarModalAccion}
                className="boton"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}