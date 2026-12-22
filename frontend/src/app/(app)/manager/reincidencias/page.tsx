"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, useApi } from "@/lib/api";
import { fechaHora } from "@/lib/formato";

interface Opcion {
  id: number;
  nombre: string;
}

interface FocoReincidencia {
  sedeId: number;
  sede: string;
  categoriaId: number;
  categoria: string;
  total: number;
  abiertos: number;
  folios: string[];
  ids: number[];
  ultimoTicketEn: string;
  gestionEstado: "resuelta" | "ignorada" | null;
  gestionNota: string | null;
  gestionadoEn: string | null;
  reactivada: boolean;
  estadoGestion: "activa" | "resuelta" | "ignorada";
}

interface ReincidenciaData {
  porSedeCategoria: FocoReincidencia[];
  porReportante: {
    reportanteId: number;
    reportante: string;
    categoria: string;
    total: number;
    folios: string[];
  }[];
  porTecnico: {
    tecnicoId: number;
    tecnico: string;
    categoria: string;
    total: number;
  }[];
  opciones: {
    sedes: Opcion[];
    categorias: Opcion[];
    tecnicos: Opcion[];
    reportantes: Opcion[];
  };
}

type NivelUrgencia = "critico" | "atencion" | "seguimiento";
type Pestana = "activa" | "resuelta";

function urgenciaDe(r: FocoReincidencia): NivelUrgencia {
  if (r.abiertos >= 2 || r.total >= 5) return "critico";
  if (r.abiertos === 1 || r.total >= 3) return "atencion";
  return "seguimiento";
}

const PESO_URGENCIA: Record<NivelUrgencia, number> = {
  critico: 0,
  atencion: 1,
  seguimiento: 2,
};

const COLOR_BARRA: Record<NivelUrgencia, string> = {
  critico: "#c2185b",
  atencion: "#d97706",
  seguimiento: "#6b3a9a",
};

const ESTILO_BADGE: Record<NivelUrgencia, { texto: string; clase: string; borde: string }> = {
  critico: {
    texto: "Crítico",
    clase: "bg-[#c2185b]/15 text-[#c2185b] border-[#c2185b]/40",
    borde: "border-l-4 border-l-[#c2185b]",
  },
  atencion: {
    texto: "Atención",
    clase: "bg-[#d97706]/15 text-[#d97706] border-[#d97706]/40",
    borde: "border-l-4 border-l-[#d97706]",
  },
  seguimiento: {
    texto: "Seguimiento",
    clase: "bg-[#0f766e]/15 text-[#0f766e] border-[#0f766e]/40",
    borde: "border-l-4 border-l-transparent",
  },
};

export default function ReincidenciasPage() {
  const [dias, setDias] = useState(30);
  const [sedeId, setSedeId] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [reportanteId, setReportanteId] = useState("");
  const [pestana, setPestana] = useState<Pestana>("activa");
  const [modal, setModal] = useState<{
    sedeId: number;
    categoriaId: number;
    sede: string;
    categoria: string;
  } | null>(null);
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const p = new URLSearchParams({ dias: String(dias) });
  if (sedeId) p.set("sedeId", sedeId);
  if (tecnicoId) p.set("tecnicoId", tecnicoId);
  if (categoriaId) p.set("categoriaId", categoriaId);
  if (reportanteId) p.set("reportanteId", reportanteId);

  const { datos, error, cargando, recargar } = useApi<ReincidenciaData>(`/manager/reincidencias?${p.toString()}`);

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

  const hayFiltros = Boolean(sedeId || tecnicoId || categoriaId || reportanteId || dias !== 30);

  function limpiarFiltros() {
    setDias(30);
    setSedeId("");
    setTecnicoId("");
    setCategoriaId("");
    setReportanteId("");
  }

  const todosFocos = datos?.porSedeCategoria ?? [];

  const { activas, resueltas, criticasCount } = useMemo(() => {
    const ordenar = (lista: FocoReincidencia[]) =>
      [...lista].sort(
        (a, b) =>
          PESO_URGENCIA[urgenciaDe(a)] - PESO_URGENCIA[urgenciaDe(b)] ||
          b.abiertos - a.abiertos ||
          b.total - a.total,
      );

    const act = ordenar(todosFocos.filter((r) => r.estadoGestion === "activa"));
    const res = ordenar(todosFocos.filter((r) => r.estadoGestion === "resuelta"));
    const crit = act.filter((r) => urgenciaDe(r) === "critico").length;

    return { activas: act, resueltas: res, criticasCount: crit };
  }, [todosFocos]);

  const visibles = pestana === "activa" ? activas : resueltas;

  const graficaSede = activas.slice(0, 10).map((r) => ({
    corto: r.sede.length > 18 ? `${r.sede.slice(0, 18)}…` : r.sede,
    etiqueta: `${r.sede} · ${r.categoria}`,
    total: r.total,
    urgencia: urgenciaDe(r),
  }));

  const graficaReportante = (datos?.porReportante ?? []).slice(0, 10).map((r) => ({
    corto: r.reportante.split(" ")[0],
    etiqueta: `${r.reportante} · ${r.categoria}`,
    total: r.total,
  }));

  const totalTicketsActivos = activas.reduce((s, r) => s + r.total, 0);
  const totalReportantes = datos?.porReportante.length ?? 0;

  async function confirmarAtendida() {
    if (!modal) return;
    setErrorAccion(null);
    setOcupado(true);
    try {
      await api("/manager/reincidencias/gestionar", {
        method: "POST",
        body: JSON.stringify({
          sedeId: modal.sedeId,
          categoriaId: modal.categoriaId,
          estado: "resuelta",
          nota: nota.trim(),
        }),
      });
      setModal(null);
      setNota("");
      recargar();
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo guardar el cambio.");
    } finally {
      setOcupado(false);
    }
  }

  async function reactivar(sede: number, categoria: number) {
    setErrorAccion(null);
    setOcupado(true);
    try {
      await api(`/manager/reincidencias/gestionar/${sede}/${categoria}`, { method: "DELETE" });
      recargar();
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo reactivar la reincidencia.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-ciruela">Reincidencias</h1>
        <div className="flex flex-wrap items-center gap-2">
          {hayFiltros && (
            <button type="button" onClick={limpiarFiltros} className="boton-secundario py-1.5 text-sm">
              Limpiar filtros
            </button>
          )}
          <label htmlFor="dias-reincidencias" className="text-sm text-suave">
            Periodo
          </label>
          <select
            id="dias-reincidencias"
            value={dias}
            onChange={(e) => setDias(Number(e.target.value))}
            className="entrada w-auto py-2"
          >
            <option value={7}>7 días</option>
            <option value={30}>30 días</option>
            <option value={90}>90 días</option>
          </select>
        </div>
      </div>

      <div className="panel mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="f-sede" className="etiqueta">
            Sede
          </label>
          <select id="f-sede" value={sedeId} onChange={(e) => setSedeId(e.target.value)} className="entrada">
            <option value="">Todas</option>
            {datos?.opciones.sedes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-categoria" className="etiqueta">
            Categoría
          </label>
          <select id="f-categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="entrada">
            <option value="">Todas</option>
            {datos?.opciones.categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-tecnico" className="etiqueta">
            Técnico
          </label>
          <select id="f-tecnico" value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)} className="entrada">
            <option value="">Todos</option>
            {datos?.opciones.tecnicos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-reportante" className="etiqueta">
            Reportante
          </label>
          <select id="f-reportante" value={reportanteId} onChange={(e) => setReportanteId(e.target.value)} className="entrada">
            <option value="">Todos</option>
            {datos?.opciones.reportantes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(error || errorAccion) && <div className="alerta-error mb-4">{error ?? errorAccion}</div>}
      {cargando && <p className="text-sm text-suave">Cargando…</p>}

      {datos && (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="panel p-4">
              <p className="text-3xl font-semibold text-ciruela">{activas.length}</p>
              <p className="text-sm text-suave">Focos activos</p>
            </div>
            <div className="panel p-4">
              <p className="text-3xl font-semibold text-[#c2185b]">{criticasCount}</p>
              <p className="text-sm text-suave">Prioridad crítica</p>
            </div>
            <div className="panel p-4">
              <p className="text-3xl font-semibold text-ciruela">{totalTicketsActivos}</p>
              <p className="text-sm text-suave">Tickets activos ({dias} días)</p>
            </div>
            <div className="panel p-4">
              <p className="text-3xl font-semibold text-ciruela">{totalReportantes}</p>
              <p className="text-sm text-suave">Reportantes con reincidencia</p>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="panel p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">
                  Por sede y categoría ({dias} días)
                </h2>
                <div className="flex items-center gap-2 text-[11px] text-suave">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#c2185b]" /> Crítico
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#d97706]" /> Atención
                  </span>
                </div>
              </div>
              <div className="h-64 w-full">
                {graficaSede.length === 0 ? (
                  <p className="py-20 text-center text-sm text-suave">Sin reincidencias activas con estos filtros.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={graficaSede} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2d8ee" />
                      <XAxis dataKey="corto" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip
                        formatter={(value) => [value, "Tickets"]}
                        labelFormatter={(_l, payload) => payload?.[0]?.payload?.etiqueta ?? ""}
                      />
                      <Bar dataKey="total" maxBarSize={72} radius={[4, 4, 0, 0]}>
                        {graficaSede.map((entry, idx) => (
                          <Cell key={idx} fill={COLOR_BARRA[entry.urgencia]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="panel p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-suave">
                Por reportante ({dias} días)
              </h2>
              <div className="h-64 w-full">
                {graficaReportante.length === 0 ? (
                  <p className="py-20 text-center text-sm text-suave">Sin reportantes con tickets repetidos.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={graficaReportante} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2d8ee" />
                      <XAxis dataKey="corto" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip
                        formatter={(value) => [value, "Tickets"]}
                        labelFormatter={(_l, payload) => payload?.[0]?.payload?.etiqueta ?? ""}
                      />
                      <Bar dataKey="total" fill="#0f766e" maxBarSize={72} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">
                Detalle por sede y categoría
              </h2>
              <div className="flex flex-wrap gap-2">
                {([
                  ["activa", `Activas (${activas.length})`],
                  ["resuelta", `Atendidas (${resueltas.length})`],
                ] as [Pestana, string][]).map(([clave, texto]) => (
                  <button
                    key={clave}
                    type="button"
                    onClick={() => setPestana(clave)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      pestana === clave
                        ? "border-institucional bg-institucional text-white"
                        : "border-borde bg-white text-suave hover:border-institucional hover:text-tinta"
                    }`}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 md:hidden">
              {visibles.length === 0 && (
                <div className="panel px-4 py-6 text-center text-sm text-suave">
                  {pestana === "activa"
                    ? "No hay reincidencias activas con los filtros seleccionados."
                    : "No hay reincidencias marcadas como atendidas."}
                </div>
              )}
              {visibles.map((r) => {
                const urgencia = urgenciaDe(r);
                const estilo = ESTILO_BADGE[urgencia];

                return (
                  <div
                    key={`mob-${r.sedeId}-${r.categoriaId}`}
                    className={`panel space-y-3 p-4 ${pestana === "activa" ? estilo.borde : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-tinta">{r.sede}</p>
                        <p className="text-xs text-suave">{r.categoria}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${estilo.clase}`}>
                          {estilo.texto}
                        </span>
                        {r.reactivada && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            Reactivada
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <span>
                        Total: <strong className="text-ciruela">{r.total}</strong>
                      </span>
                      <span>
                        Abiertos: <strong className={r.abiertos > 0 ? "text-[#c2185b]" : ""}>{r.abiertos}</strong>
                      </span>
                    </div>

                    {pestana !== "activa" && (r.gestionNota || r.gestionadoEn) && (
                      <p className="text-xs text-suave">
                        {r.gestionadoEn ? fechaHora(r.gestionadoEn) : ""}
                        {r.gestionNota ? ` · ${r.gestionNota}` : ""}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {r.folios.slice(0, 6).map((folio, i) => (
                        <Link
                          key={folio}
                          href={`/tickets/${r.ids[i]}`}
                          className="whitespace-nowrap rounded border border-borde bg-lavanda px-2 py-0.5 font-mono text-xs underline underline-offset-2"
                        >
                          {folio}
                        </Link>
                      ))}
                    </div>

                    <div className="flex justify-end pt-1">
                      {pestana === "activa" ? (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => {
                            setNota("");
                            setModal({
                              sedeId: r.sedeId,
                              categoriaId: r.categoriaId,
                              sede: r.sede,
                              categoria: r.categoria,
                            });
                          }}
                          className="cursor-pointer rounded border border-[#0f766e]/50 bg-[#0f766e]/10 px-3 py-1.5 text-xs font-medium text-[#0f766e]"
                        >
                          Atendida
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => reactivar(r.sedeId, r.categoriaId)}
                          className="boton-secundario px-3 py-1.5 text-xs"
                        >
                          Reactivar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="panel hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b-2 border-borde text-suave">
                  <tr>
                    <th className="px-4 py-2 font-medium">Prioridad</th>
                    <th className="px-4 py-2 font-medium">Sede / Categoría</th>
                    <th className="px-4 py-2 text-right font-medium">Total</th>
                    <th className="px-4 py-2 text-right font-medium">Abiertos</th>
                    <th className="px-4 py-2 font-medium">Folios</th>
                    <th className="px-4 py-2 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-suave">
                        {pestana === "activa"
                          ? "No hay reincidencias activas con los filtros seleccionados."
                          : "No hay reincidencias marcadas como atendidas."}
                      </td>
                    </tr>
                  )}
                  {visibles.map((r) => {
                    const urgencia = urgenciaDe(r);
                    const estilo = ESTILO_BADGE[urgencia];

                    return (
                      <tr
                        key={`${r.sedeId}-${r.categoriaId}`}
                        className={`hover:bg-fondo ${pestana === "activa" ? estilo.borde : ""}`}
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${estilo.clase}`}>
                              {estilo.texto}
                            </span>
                            {r.reactivada && (
                              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                Reactivada
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-tinta">{r.sede}</p>
                          <p className="text-xs text-suave">{r.categoria}</p>
                          {pestana !== "activa" && (r.gestionNota || r.gestionadoEn) && (
                            <p className="mt-1 text-xs text-suave">
                              {r.gestionadoEn ? fechaHora(r.gestionadoEn) : ""}
                              {r.gestionNota ? ` · ${r.gestionNota}` : ""}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ciruela">{r.total}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${r.abiertos > 0 ? "text-[#c2185b]" : ""}`}>
                          {r.abiertos}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {r.folios.slice(0, 6).map((folio, i) => (
                              <Link
                                key={folio}
                                href={`/tickets/${r.ids[i]}`}
                                className="whitespace-nowrap rounded border border-borde bg-lavanda px-2 py-0.5 font-mono text-xs underline underline-offset-2"
                              >
                                {folio}
                              </Link>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {pestana === "activa" ? (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => {
                                setNota("");
                                setModal({
                                  sedeId: r.sedeId,
                                  categoriaId: r.categoriaId,
                                  sede: r.sede,
                                  categoria: r.categoria,
                                });
                              }}
                              className="cursor-pointer rounded border border-[#0f766e]/50 bg-[#0f766e]/10 px-2.5 py-1 text-xs font-medium text-[#0f766e] hover:bg-[#0f766e] hover:text-white disabled:opacity-50"
                            >
                              Atendida
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => reactivar(r.sedeId, r.categoriaId)}
                              className="boton-secundario px-2.5 py-1 text-xs"
                            >
                              Reactivar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl border border-borde bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="text-base font-semibold text-tinta">Marcar reincidencia como atendida</h2>
              <p className="mt-1 text-xs text-suave">
                {modal.sede} · {modal.categoria}
              </p>
            </div>
            <div>
              <label htmlFor="nota-reincidencia" className="etiqueta">
                Nota o motivo <span className="font-normal text-suave">(opcional)</span>
              </label>
              <textarea
                id="nota-reincidencia"
                rows={3}
                maxLength={300}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Ej. Se reemplazó el equipo/switch de la sede."
                className="entrada"
              />
            </div>
            <p className="text-xs text-suave">
              Si entra un ticket nuevo en esta sede y categoría, el foco volverá a aparecer automáticamente en{" "}
              <strong>Activas</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModal(null)} className="boton-secundario py-1.5 text-sm">
                Cancelar
              </button>
              <button type="button" disabled={ocupado} onClick={confirmarAtendida} className="boton py-1.5 text-sm">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}