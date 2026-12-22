"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { InsigniaEstado, Prioridad } from "@/components/Insignias";
import { useApi } from "@/lib/api";
import { fechaHora } from "@/lib/formato";

interface Opcion {
  id: number;
  nombre: string;
}

interface TicketFila {
  id: number;
  folio: string;
  titulo: string;
  estado: string;
  prioridad: string;
  creadoEn: string | null;
  cerradoEn: string | null;
  fechaObjetivo: string | null;
  sede: string;
  categoria: string;
  tecnico: string | null;
  reportante: string | null;
}

interface RespuestaTickets {
  tickets: TicketFila[];
  total: number;
  sedes: Opcion[];
  categorias: Opcion[];
  tecnicos: Opcion[];
}

type ColumnaOrden = "folio" | "titulo" | "sede" | "tecnico" | "prioridad" | "estado" | "fecha";
type DireccionOrden = "asc" | "desc";

const PERIODOS: [string, string][] = [
  ["dia", "Hoy (24 h)"],
  ["semana", "Semana"],
  ["mes", "Mes"],
  ["anio", "Año"],
  ["todo", "Todo el tiempo"],
];

const ESTADOS: [string, string][] = [
  ["todos", "Todos"],
  ["abiertos", "Solo abiertos"],
  ["nuevo", "Nuevo"],
  ["asignado", "Asignado"],
  ["en_proceso", "En proceso"],
  ["en_espera", "En espera"],
  ["cerrado", "Cerrado"],
  ["reabierto", "Reabierto"],
  ["cancelado", "Cancelado"],
];

const PESO_ESTADO: Record<string, number> = {
  nuevo: 1,
  asignado: 2,
  en_proceso: 3,
  reabierto: 4,
  en_espera: 5,
  cerrado: 6,
  cancelado: 7,
};

const PESO_PRIORIDAD: Record<string, number> = {
  alta: 1,
  normal: 2,
  baja: 3,
};

function EncabezadoOrdenable({
  columna,
  etiqueta,
  ordenActual,
  alAlternar,
  tituloAsc,
  tituloDesc,
}: {
  columna: ColumnaOrden;
  etiqueta: string;
  ordenActual: { columna: ColumnaOrden; dir: DireccionOrden } | null;
  alAlternar: (columna: ColumnaOrden) => void;
  tituloAsc: string;
  tituloDesc: string;
}) {
  const activo = ordenActual?.columna === columna;
  const dir = activo ? ordenActual.dir : null;

  return (
    <th className="px-4 py-2.5 font-medium">
      <button
        type="button"
        onClick={() => alAlternar(columna)}
        title={!dir ? tituloAsc : dir === "asc" ? tituloDesc : "Quitar orden"}
        className={`inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 transition-colors hover:bg-fondo hover:text-tinta ${
          activo ? "text-institucional" : ""
        }`}
      >
        <span>{etiqueta}</span>
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 2.5l3.5 4h-7l3.5-4z" className={dir === "asc" ? "opacity-100" : "opacity-35"} />
          <path d="M8 13.5l-3.5-4h7l-3.5 4z" className={dir === "desc" ? "opacity-100" : "opacity-35"} />
        </svg>
      </button>
    </th>
  );
}

function ContenidoTickets() {
  const searchParams = useSearchParams();
  const [busquedaInput, setBusquedaInput] = useState("");
  const [q, setQ] = useState("");
  const [periodo, setPeriodo] = useState("todo");
  const [estado, setEstado] = useState(searchParams.get("estado") ?? "todos");
  const [riesgo, setRiesgo] = useState(searchParams.get("riesgo") ?? "");
  const [prioridad, setPrioridad] = useState(searchParams.get("prioridad") ?? "");
  const [sedeId, setSedeId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [orden, setOrden] = useState("recientes");
  const [ordenTabla, setOrdenTabla] = useState<{ columna: ColumnaOrden; dir: DireccionOrden } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(busquedaInput.trim()), 250);
    return () => clearTimeout(t);
  }, [busquedaInput]);

  const params = new URLSearchParams();
  params.set("estado", estado);
  params.set("periodo", periodo);
  params.set("orden", orden);
  if (q) params.set("q", q);
  if (riesgo) params.set("riesgo", riesgo);
  if (prioridad) params.set("prioridad", prioridad);
  if (sedeId) params.set("sedeId", sedeId);
  if (categoriaId) params.set("categoriaId", categoriaId);
  if (tecnicoId) params.set("tecnicoId", tecnicoId);

  const { datos, error, cargando, recargar } = useApi<RespuestaTickets>(`/manager/tickets?${params.toString()}`);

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

  const ticketsOrdenados = useMemo(() => {
    const lista = datos?.tickets ?? [];
    if (!ordenTabla) return lista;

    const factor = ordenTabla.dir === "asc" ? 1 : -1;

    return [...lista].sort((a, b) => {
      switch (ordenTabla.columna) {
        case "folio":
          return a.folio.localeCompare(b.folio, "es", { numeric: true }) * factor;
        case "titulo":
          return a.titulo.localeCompare(b.titulo, "es", { sensitivity: "base" }) * factor;
        case "sede": {
          const cmpSede = a.sede.localeCompare(b.sede, "es", { sensitivity: "base" });
          if (cmpSede !== 0) return cmpSede * factor;
          return (a.reportante ?? "").localeCompare(b.reportante ?? "", "es", { sensitivity: "base" }) * factor;
        }
        case "tecnico": {
          if (!a.tecnico && !b.tecnico) return 0;
          if (!a.tecnico) return 1;
          if (!b.tecnico) return -1;
          return a.tecnico.localeCompare(b.tecnico, "es", { sensitivity: "base" }) * factor;
        }
        case "prioridad":
          return ((PESO_PRIORIDAD[a.prioridad] ?? 99) - (PESO_PRIORIDAD[b.prioridad] ?? 99)) * factor;
        case "estado":
          return ((PESO_ESTADO[a.estado] ?? 99) - (PESO_ESTADO[b.estado] ?? 99)) * factor;
        case "fecha": {
          const fa = new Date(a.cerradoEn ?? a.creadoEn ?? 0).getTime();
          const fb = new Date(b.cerradoEn ?? b.creadoEn ?? 0).getTime();
          return (fb - fa) * factor;
        }
        default:
          return 0;
      }
    });
  }, [datos?.tickets, ordenTabla]);

  const hayFiltrosActivos =
    Boolean(busquedaInput) ||
    periodo !== "todo" ||
    estado !== "todos" ||
    Boolean(riesgo) ||
    Boolean(prioridad) ||
    Boolean(sedeId) ||
    Boolean(categoriaId) ||
    Boolean(tecnicoId) ||
    orden !== "recientes" ||
    ordenTabla !== null;

  function limpiarFiltros() {
    setBusquedaInput("");
    setQ("");
    setPeriodo("todo");
    setEstado("todos");
    setRiesgo("");
    setPrioridad("");
    setSedeId("");
    setCategoriaId("");
    setTecnicoId("");
    setOrden("recientes");
    setOrdenTabla(null);
  }

  function alternarOrdenTabla(columna: ColumnaOrden) {
    setOrdenTabla((actual) => {
      if (!actual || actual.columna !== columna) return { columna, dir: "asc" };
      if (actual.dir === "asc") return { columna, dir: "desc" };
      return null;
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ciruela">Todos los tickets</h1>
          <p className="text-sm text-suave">Busca y filtra tickets abiertos, en espera, cerrados o cancelados.</p>
        </div>
        {hayFiltrosActivos && (
          <button type="button" onClick={limpiarFiltros} className="boton-secundario py-1.5 text-sm">
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="panel mb-6 space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {PERIODOS.map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setPeriodo(valor)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  periodo === valor
                    ? "border-institucional bg-institucional text-white"
                    : "border-borde bg-white text-suave hover:border-institucional hover:text-tinta"
                }`}
              >
                {etiqueta}
              </button>
            ))}
            {riesgo && (
              <button
                type="button"
                onClick={() => setRiesgo("")}
                className="cursor-pointer rounded-full border border-rosa/50 bg-rosa/15 px-3 py-1 text-xs font-medium text-rosa"
              >
                {riesgo === "vencido" ? "Solo vencidos" : "Solo en riesgo"} ×
              </button>
            )}
          </div>
          {datos && (
            <span className="text-xs text-suave">
              Mostrando <strong className="text-tinta">{datos.tickets.length}</strong> de{" "}
              <strong className="text-tinta">{datos.total}</strong> ticket(s)
            </span>
          )}
        </div>

        <div>
          <label htmlFor="buscador-tickets" className="etiqueta">
            Buscar en todo
          </label>
          <input
            id="buscador-tickets"
            type="search"
            value={busquedaInput}
            onChange={(e) => setBusquedaInput(e.target.value)}
            placeholder="Folio, título, descripción, técnico, reportante, sede o categoría…"
            className="entrada"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="f-estado" className="etiqueta">
              Estado
            </label>
            <select id="f-estado" value={estado} onChange={(e) => setEstado(e.target.value)} className="entrada">
              {ESTADOS.map(([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-prioridad" className="etiqueta">
              Prioridad
            </label>
            <select id="f-prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value)} className="entrada">
              <option value="">Todas</option>
              <option value="alta">Alta</option>
              <option value="normal">Normal</option>
              <option value="baja">Baja</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-categoria" className="etiqueta">
              Categoría
            </label>
            <select id="f-categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="entrada">
              <option value="">Todas</option>
              {datos?.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-sede" className="etiqueta">
              Sede
            </label>
            <select id="f-sede" value={sedeId} onChange={(e) => setSedeId(e.target.value)} className="entrada">
              <option value="">Todas</option>
              {datos?.sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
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
              {datos?.tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-orden" className="etiqueta">
              Ordenar por
            </label>
            <select
              id="f-orden"
              value={orden}
              onChange={(e) => {
                setOrden(e.target.value);
                setOrdenTabla(null);
              }}
              className="entrada"
            >
              <option value="recientes">Más recientes</option>
              <option value="antiguos">Más antiguos</option>
              <option value="vence">Próximos a vencer</option>
            </select>
          </div>
        </div>
      </div>

      {error && <div className="alerta-error mb-4">{error}</div>}
      {cargando && <p className="text-sm text-suave">Cargando…</p>}

      {datos && (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-borde text-suave">
              <tr>
                <EncabezadoOrdenable
                  columna="folio"
                  etiqueta="Folio"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar por folio ascendente"
                  tituloDesc="Ordenar por folio descendente"
                />
                <EncabezadoOrdenable
                  columna="titulo"
                  etiqueta="Problema y categoría"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar A–Z"
                  tituloDesc="Ordenar Z–A"
                />
                <EncabezadoOrdenable
                  columna="sede"
                  etiqueta="Sede / Reporta"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar por sede A–Z"
                  tituloDesc="Ordenar por sede Z–A"
                />
                <EncabezadoOrdenable
                  columna="tecnico"
                  etiqueta="Técnico"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar por técnico A–Z"
                  tituloDesc="Ordenar por técnico Z–A"
                />
                <EncabezadoOrdenable
                  columna="prioridad"
                  etiqueta="Prioridad"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar: alta primero"
                  tituloDesc="Ordenar: baja primero"
                />
                <EncabezadoOrdenable
                  columna="estado"
                  etiqueta="Estado"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar: abiertos primero"
                  tituloDesc="Ordenar: cerrados primero"
                />
                <EncabezadoOrdenable
                  columna="fecha"
                  etiqueta="Fecha"
                  ordenActual={ordenTabla}
                  alAlternar={alternarOrdenTabla}
                  tituloAsc="Ordenar: más recientes"
                  tituloDesc="Ordenar: más antiguos"
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {ticketsOrdenados.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-suave">
                    No se encontraron tickets con esos filtros.
                  </td>
                </tr>
              )}
              {ticketsOrdenados.map((t) => (
                <tr key={t.id} className="hover:bg-fondo">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                    <Link href={`/tickets/${t.id}`} className="underline underline-offset-2">
                      {t.folio}
                    </Link>
                  </td>
                  <td className="min-w-[12rem] px-4 py-3">
                    <Link href={`/tickets/${t.id}`} className="font-medium hover:underline">
                      {t.titulo}
                    </Link>
                    <p className="text-xs text-suave">{t.categoria}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p>{t.sede}</p>
                    <p className="text-suave">{t.reportante ?? "—"}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{t.tecnico ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Prioridad valor={t.prioridad} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <InsigniaEstado estado={t.estado} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-suave">
                    <p>
                      {t.cerradoEn
                        ? `Cerrado: ${fechaHora(t.cerradoEn)}`
                        : `Creado: ${t.creadoEn ? fechaHora(t.creadoEn) : "—"}`}
                    </p>
                    {!t.cerradoEn && t.fechaObjetivo && <p>Vence: {fechaHora(t.fechaObjetivo)}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function TodosLosTickets() {
  return (
    <Suspense fallback={<p className="text-sm text-suave">Cargando…</p>}>
      <ContenidoTickets />
    </Suspense>
  );
}