"use client";

import { useState, type FormEvent } from "react";
import { api, useApi } from "@/lib/api";

type Prioridad = "baja" | "normal" | "alta";

interface Elemento {
  id: number;
  nombre: string;
  activo: boolean;
  prioridad?: Prioridad;
  padreId?: number;
  padre?: string;
}

type Datos = Record<string, Elemento[]>;
type Accion = (peticion: () => Promise<unknown>, mensaje?: string) => Promise<boolean>;

interface Seccion {
  clave: string;
  titulo: string;
  padre?: { clave: string; etiqueta: string };
  conPrioridad?: boolean;
}

const ETIQUETA_PRIORIDAD: Record<Prioridad, string> = {
  baja: "Bajo (1 pt)",
  normal: "Medio (2 pts)",
  alta: "Alto (3 pts)",
};

const SECCIONES: Seccion[] = [
  { clave: "regiones", titulo: "Regiones" },
  { clave: "sedes", titulo: "Sedes", padre: { clave: "regiones", etiqueta: "Región" } },
  { clave: "categorias", titulo: "Categorías" },
  {
    clave: "subcategorias",
    titulo: "Subcategorías",
    padre: { clave: "categorias", etiqueta: "Categoría" },
    conPrioridad: true,
  },
  { clave: "grupos", titulo: "Grupos técnicos" },
  { clave: "motivos-espera", titulo: "Motivos de espera" },
  { clave: "motivos-cancelacion", titulo: "Motivos de cancelación" },
  { clave: "motivos-cierre", titulo: "Tipos de solución (motivos de cierre)" },
];

function Bloque({
  seccion,
  elementos,
  padres,
  accion,
  busqueda,
}: {
  seccion: Seccion;
  elementos: Elemento[];
  padres: Elemento[];
  accion: Accion;
  busqueda: string;
}) {
  const [mostrarAgregar, setMostrarAgregar] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [guardadoId, setGuardadoId] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const [padreEditado, setPadreEditado] = useState("");
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const agruparPorPadre = Boolean(seccion.padre);

  const termino = busqueda.trim().toLowerCase();
  const filtrados = termino
    ? elementos.filter(
        (el) =>
          el.nombre.toLowerCase().includes(termino) ||
          (el.padre?.toLowerCase().includes(termino) ?? false),
      )
    : elementos;

  function marcarGuardado(id: number) {
    setGuardadoId(id);
    setTimeout(() => {
      setGuardadoId((actual) => (actual === id ? null : actual));
    }, 1500);
  }

  function agregar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const f = new FormData(formulario);
    accion(async () => {
      await api(`/admin/catalogos/${seccion.clave}`, {
        method: "POST",
        body: JSON.stringify({
          nombre: f.get("nombre"),
          padreId: seccion.padre ? Number(f.get("padreId")) : undefined,
          prioridad: seccion.conPrioridad ? String(f.get("prioridad") ?? "normal") : undefined,
        }),
      });
      formulario.reset();
      setMostrarAgregar(false);
    }, "Elemento agregado");
  }

  function iniciarEdicion(el: Elemento) {
    setEditando(el.id);
    setTexto(el.nombre);
    if (seccion.padre) {
      const idPadre = el.padreId ?? padres.find((p) => p.nombre === el.padre)?.id;
      setPadreEditado(idPadre ? String(idPadre) : "");
    }
  }

  function guardarEdicion(id: number) {
    accion(async () => {
      const cuerpo: { nombre: string; padreId?: number } = { nombre: texto };
      if (seccion.padre && padreEditado) {
        cuerpo.padreId = Number(padreEditado);
      }
      await api(`/admin/catalogos/${seccion.clave}/${id}`, {
        method: "PATCH",
        body: JSON.stringify(cuerpo),
      });
      setEditando(null);
      setPadreEditado("");
    }, "Cambios guardados").then((ok) => {
      if (ok) marcarGuardado(id);
    });
  }

  function cambiarPrioridad(el: Elemento, prioridad: Prioridad) {
    accion(() =>
      api(`/admin/catalogos/${seccion.clave}/${el.id}`, {
        method: "PATCH",
        body: JSON.stringify({ prioridad }),
      }),
    "Prioridad actualizada").then((ok) => {
      if (ok) marcarGuardado(el.id);
    });
  }

  function cambiarEstado(el: Elemento) {
    accion(
      () => api(`/admin/catalogos/${seccion.clave}/${el.id}`, { method: "PATCH", body: JSON.stringify({ activo: !el.activo }) }),
      el.activo ? "Elemento desactivado" : "Elemento activado",
    );
  }

  async function quitarElemento(el: Elemento) {
    const confirmar = window.confirm(`¿Quitar '${el.nombre}' del catálogo? Ya no aparecerá en la lista ni en los formularios.`);
    if (!confirmar) return;
    accion(async () => {
      await api(`/admin/catalogos/${seccion.clave}/${el.id}`, { method: "DELETE" });
    }, "Elemento quitado");
  }

  function alternarGrupo(grupo: string) {
    setAbiertos((prev) => ({ ...prev, [grupo]: !prev[grupo] }));
  }

  function renderFila(el: Elemento) {
    const recienGuardado = guardadoId === el.id;
    return (
      <li key={el.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors duration-150">
        {editando === el.id ? (
          <div className="flex min-w-48 flex-1 flex-wrap gap-2">
            <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={120} className="entrada min-w-48 flex-1" />
            {seccion.padre && (
              <select
                value={padreEditado}
                onChange={(e) => setPadreEditado(e.target.value)}
                aria-label={seccion.padre.etiqueta}
                className="entrada w-auto"
              >
                <option value="" disabled>
                  {seccion.padre.etiqueta}…
                </option>
                {padres.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}{!p.activo ? " (inactivo)" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <span className={el.activo ? "" : "text-suave line-through"}>
            {el.nombre}
            {!agruparPorPadre && el.padre && <span className="text-suave"> · {el.padre}</span>}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-4">
          {seccion.conPrioridad && editando !== el.id && (
            <select
              aria-label={`Nivel de riesgo de ${el.nombre}`}
              value={el.prioridad ?? "normal"}
              onChange={(e) => cambiarPrioridad(el, e.target.value as Prioridad)}
              className="entrada w-32 py-1 text-xs"
            >
              {(Object.keys(ETIQUETA_PRIORIDAD) as Prioridad[]).map((p) => (
                <option key={p} value={p}>
                  {ETIQUETA_PRIORIDAD[p]}
                </option>
              ))}
            </select>
          )}
          {editando === el.id ? (
            <>
              <button
                onClick={() => guardarEdicion(el.id)}
                disabled={!texto.trim() || (Boolean(seccion.padre) && !padreEditado)}
                className="cursor-pointer text-institucional underline underline-offset-2 disabled:opacity-50"
              >
                Guardar
              </button>
              <button onClick={() => setEditando(null)} className="cursor-pointer text-suave underline underline-offset-2">
                Cancelar
              </button>
            </>
          ) : (
            <>
              {recienGuardado && (
                <span className="animar-desplegar rounded-full bg-institucional/15 px-2 py-0.5 text-xs font-medium text-institucional">
                  ✓ Guardado
                </span>
              )}
              <button onClick={() => iniciarEdicion(el)} className="cursor-pointer text-institucional underline underline-offset-2">
                {seccion.padre ? "Editar" : "Renombrar"}
              </button>
              <button onClick={() => cambiarEstado(el)} className="cursor-pointer text-institucional underline underline-offset-2">
                {el.activo ? "Desactivar" : "Activar"}
              </button>
              <button onClick={() => quitarElemento(el)} className="cursor-pointer border-error text-error underline underline-offset-2 hover:bg-error hover:text-white">
                Quitar
              </button>
            </>
          )}
        </span>
      </li>
    );
  }

  const sinPadreEtiqueta = seccion.padre ? `Sin ${seccion.padre.etiqueta.toLowerCase()}` : "Sin grupo";
  const grupos = agruparPorPadre
    ? Array.from(
        filtrados.reduce((mapa, el) => {
          const clave = el.padre ?? sinPadreEtiqueta;
          const lista = mapa.get(clave) ?? [];
          lista.push(el);
          mapa.set(clave, lista);
          return mapa;
        }, new Map<string, Elemento[]>()),
      ).sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true }))
    : [];

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">{seccion.titulo}</h2>
          <span className="rounded-full bg-lavanda px-2 py-0.5 text-[11px] font-medium text-ciruela">
            {filtrados.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMostrarAgregar((v) => !v)}
          className={mostrarAgregar ? "boton-secundario px-3 py-1 text-xs" : "boton px-3 py-1 text-xs"}
        >
          {mostrarAgregar ? "Cancelar" : "+ Agregar"}
        </button>
      </div>

      <div className="panel">
        {mostrarAgregar && (
          <form onSubmit={agregar} className="animar-desplegar space-y-3 border-b-2 border-borde bg-fondo/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ciruela">
              Nuevo elemento en {seccion.titulo.toLowerCase()}
            </p>
            <div className="flex flex-wrap gap-3">
              <input
                name="nombre"
                required
                autoFocus
                maxLength={120}
                placeholder="Nombre del nuevo elemento"
                className="entrada min-w-48 flex-1"
              />
              {seccion.padre && (
                <select name="padreId" required defaultValue="" aria-label={seccion.padre.etiqueta} className="entrada w-auto">
                  <option value="" disabled>
                    {seccion.padre.etiqueta}…
                  </option>
                  {padres
                    .filter((p) => p.activo)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                </select>
              )}
              {seccion.conPrioridad && (
                <select name="prioridad" defaultValue="normal" aria-label="Nivel de riesgo" className="entrada w-auto">
                  {(Object.keys(ETIQUETA_PRIORIDAD) as Prioridad[]).map((p) => (
                    <option key={p} value={p}>
                      {ETIQUETA_PRIORIDAD[p]}
                    </option>
                  ))}
                </select>
              )}
              <button type="submit" className="boton">Guardar</button>
            </div>
          </form>
        )}

        {elementos.length === 0 && <p className="px-4 py-4 text-sm text-suave">Aún no hay elementos.</p>}
        {elementos.length > 0 && filtrados.length === 0 && (
          <p className="px-4 py-4 text-sm text-suave">Sin coincidencias para «{busqueda.trim()}».</p>
        )}

        {filtrados.length > 0 && agruparPorPadre && (
          <div className="divide-y-2 divide-borde">
            {grupos.map(([grupo, items]) => {
              const expandido = Boolean(termino) || Boolean(abiertos[grupo]);
              return (
                <div key={grupo}>
                  <button
                    type="button"
                    onClick={() => alternarGrupo(grupo)}
                    aria-expanded={expandido}
                    className="flex w-full cursor-pointer items-center justify-between border-b border-borde bg-fondo px-4 py-2.5 text-left transition-colors hover:bg-fondo/80"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ciruela">
                      <span className={`inline-block transition-transform duration-150 ${expandido ? "rotate-90" : ""}`}>
                        ▸
                      </span>
                      {grupo}
                    </span>
                    <span className="rounded-full bg-lavanda px-2 py-0.5 text-[11px] font-medium text-ciruela">
                      {items.length}
                    </span>
                  </button>
                  {expandido && (
                    <ul className="animar-desplegar divide-y divide-borde">
                      {items.map((el) => renderFila(el))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {filtrados.length > 0 && !agruparPorPadre && (
          <ul className="divide-y divide-borde">
            {filtrados.map((el) => renderFila(el))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default function Catalogos() {
  const { datos, error, cargando, recargar } = useApi<Datos>("/admin/catalogos");
  const [fallo, setFallo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");

  const accion: Accion = async (peticion, mensaje) => {
    setFallo(null);
    try {
      await peticion();
      recargar();
      if (mensaje) {
        setAviso(mensaje);
        setTimeout(() => {
          setAviso((actual) => (actual === mensaje ? null : actual));
        }, 2600);
      }
      return true;
    } catch (e) {
      setFallo(e instanceof Error ? e.message : "No fue posible completar la acción.");
      return false;
    }
  };

  return (
    <>
      <h1 className="titulo-pagina">Catálogos</h1>
      <p className="-mt-4 mb-5 text-sm text-suave">
        Los elementos no se eliminan: al desactivarlos dejan de ofrecerse en los formularios, pero se conserva el historial de los tickets.
      </p>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, región o categoría…"
          aria-label="Buscar en catálogos"
          className="entrada max-w-md flex-1"
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda("")}
            className="boton-secundario py-2 text-xs"
          >
            Limpiar
          </button>
        )}
      </div>

      {(error || fallo) && <div className="alerta-error mb-4">{error ?? fallo}</div>}
      {cargando && <p className="text-sm text-suave">Cargando…</p>}

      {datos && (
        <div className="space-y-8">
          {SECCIONES.map((s) => (
            <Bloque
              key={s.clave}
              seccion={s}
              elementos={datos[s.clave] ?? []}
              padres={s.padre ? (datos[s.padre.clave] ?? []) : []}
              accion={accion}
              busqueda={busqueda}
            />
          ))}
        </div>
      )}

      {aviso && (
        <div
          role="status"
          className="animar-toast fixed bottom-4 left-4 z-50 rounded-md border border-institucional bg-institucional px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          ✓ {aviso}
        </div>
      )}
    </>
  );
}