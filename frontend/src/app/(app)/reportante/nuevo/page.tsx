"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { api, subirArchivo, useApi } from "@/lib/api";
import type { Catalogos, Ticket } from "@/lib/tipos";

const MAX_MB = 50;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const FORMATOS_ACEPTADOS = "image/*,video/*,application/pdf";

interface ArchivoSeleccionado {
  id: string;
  file: File;
  previewUrl: string | null;
}

function formatearPeso(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function esFormatoValido(file: File): boolean {
  return file.type.startsWith("image/") || file.type.startsWith("video/") || file.type === "application/pdf";
}

function Formulario() {
  const router = useRouter();
  const parametros = useSearchParams();
  const relacionadoId = Number(parametros.get("relacionado")) || null;
  const { datos: catalogos, error: errorCatalogos } = useApi<Catalogos>("/catalogos");

  const [categoriaId, setCategoriaId] = useState("");
  const [archivos, setArchivos] = useState<ArchivoSeleccionado[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ id: number; mensaje: string; exito?: boolean } | null>(null);
  const [progreso, setProgreso] = useState<{ texto: string; porcentaje: number } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<{ id: number; folio: string; titulo: string } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const subcategorias = catalogos?.subcategorias.filter((s) => String(s.categoriaId) === categoriaId) ?? [];

  // Liberar URLs temporales de vista previa al desmontar
  const archivosRef = useRef<ArchivoSeleccionado[]>([]);
  useEffect(() => {
    archivosRef.current = archivos;
  }, [archivos]);
  useEffect(() => {
    return () => {
      for (const a of archivosRef.current) {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      }
    };
  }, []);

  function agregarArchivos(lista: FileList | File[]) {
    setErrorArchivo(null);
    const nuevos: ArchivoSeleccionado[] = [];
    const rechazados: string[] = [];

    for (const file of Array.from(lista)) {
      if (file.size === 0) continue;
      if (!esFormatoValido(file)) {
        rechazados.push(`"${file.name}" (formato no permitido)`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        rechazados.push(`"${file.name}" (supera los ${MAX_MB} MB)`);
        continue;
      }
      const duplicado = archivos.some(
        (a) => a.file.name === file.name && a.file.size === file.size && a.file.lastModified === file.lastModified,
      );
      if (duplicado) continue;

      nuevos.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      });
    }

    if (rechazados.length > 0) {
      setErrorArchivo(`No se agregaron: ${rechazados.join(", ")}.`);
    }
    if (nuevos.length > 0) {
      setArchivos((prev) => [...prev, ...nuevos]);
    }
  }

  function quitarArchivo(id: string) {
    setArchivos((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  }

  function limpiarArchivos() {
    for (const a of archivos) {
      if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
    }
    setArchivos([]);
    setErrorArchivo(null);
  }

  function manejarDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    e.stopPropagation();
    setArrastrando(false);
    if (enviando) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      agregarArchivos(e.dataTransfer.files);
    }
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const titulo = String(f.get("titulo") ?? "").trim();

    setError(null);
    setAviso(null);
    setConfirmacion(null);
    setProgreso(null);
    setEnviando(true);

    let ticket: Ticket;
    try {
      const r = await api<{ ticket: Ticket }>("/tickets", {
        method: "POST",
        body: JSON.stringify({
          titulo,
          categoriaId: Number(f.get("categoriaId")),
          subcategoriaId: Number(f.get("subcategoriaId")) || null,
          sedeId: Number(f.get("sedeId")),
          descripcion: String(f.get("descripcion") ?? "").trim(),
          relacionadoId,
        }),
      });
      ticket = r.ticket;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible registrar el reporte.");
      setEnviando(false);
      return;
    }

    try {
      for (const [i, item] of archivos.entries()) {
        await subirArchivo(
          item.file,
          { ticketId: String(ticket.id), etapa: "inicial_reportante" },
          (p) => {
            const texto =
              archivos.length > 1
                ? `Subiendo archivo ${i + 1} de ${archivos.length}… ${p}%`
                : `Subiendo evidencia… ${p}%`;
            setProgreso({ texto, porcentaje: p });
          },
        );
      }
    } catch (err) {
      setProgreso(null);
      setEnviando(false);
      setAviso({
        id: ticket.id,
        mensaje: `Su reporte ${ticket.folio} se registró, pero un archivo no pudo subirse: ${err instanceof Error ? err.message : "error desconocido"}`,
      });
      return;
    }

    setProgreso(null);
    setEnviando(false);
    form.reset();
    setCategoriaId("");
    limpiarArchivos();
    setConfirmacion({ id: ticket.id, folio: ticket.folio, titulo });
  }

  const tieneArchivos = archivos.length > 0;

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/reportante" className="text-sm text-suave hover:text-tinta">
        ← Mis solicitudes
      </Link>
      <h1 className="titulo-pagina mt-3">Reportar problema</h1>

      {relacionadoId && (
        <div className="mb-4 border border-borde bg-lavanda px-4 py-3 text-sm">
          Este reporte quedará relacionado con un reporte anterior, para dar seguimiento al mismo problema.
        </div>
      )}
      {(error || errorCatalogos) && <div className="alerta-error mb-4">{error ?? errorCatalogos}</div>}
      {aviso && (
        <div className={`mb-4 rounded border p-3 ${aviso.exito ? "border-institucional bg-aqua-claro text-institucional-oscuro" : "alerta-error"}`}>
          {aviso.mensaje}
          {!aviso.exito && (
            <Link href={`/tickets/${aviso.id}`} className="ml-2 underline">
              Ver reporte y adjuntar de nuevo
            </Link>
          )}
        </div>
      )}

      <form onSubmit={enviar} className="panel space-y-5 p-6">
        <div>
          <label htmlFor="titulo" className="etiqueta">
            ¿Qué ocurre o cuál es el problema?
          </label>
          <input
            id="titulo"
            name="titulo"
            maxLength={120}
            required
            placeholder="Ej. La impresora no imprime"
            className="entrada"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="categoriaId" className="etiqueta">
              Categoría
            </label>
            <select
              id="categoriaId"
              name="categoriaId"
              required
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              className="entrada"
            >
              <option value="" disabled>
                Seleccione…
              </option>
              {catalogos?.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="subcategoriaId" className="etiqueta">
              Subcategoría <span className="font-normal text-suave">(opcional)</span>
            </label>
            <select
              key={categoriaId}
              id="subcategoriaId"
              name="subcategoriaId"
              defaultValue=""
              disabled={subcategorias.length === 0}
              className="entrada"
            >
              <option value="">{subcategorias.length === 0 ? "Sin opciones" : "Seleccione…"}</option>
              {subcategorias.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="sedeId" className="etiqueta">
            Sede
          </label>
          <select id="sedeId" name="sedeId" required defaultValue="" className="entrada">
            <option value="" disabled>
              Seleccione…
            </option>
            {catalogos?.sedes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="descripcion" className="etiqueta">
            Qué sucede y detalles
          </label>
          <textarea
            id="descripcion"
            name="descripcion"
            rows={5}
            maxLength={4000}
            required
            placeholder="Describe qué sucede y cualquier detalle útil."
            className="entrada"
          />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="etiqueta mb-0">
              Evidencia <span className="font-normal text-suave">(opcional)</span>
            </span>
            {tieneArchivos && (
              <span className="rounded-full bg-[#0f766e]/20 px-2.5 py-0.5 text-xs font-semibold text-[#0f766e]">
                ✓ {archivos.length} {archivos.length === 1 ? "archivo listo para enviar" : "archivos listos para enviar"}
              </span>
            )}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              if (!enviando) setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={manejarDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-all duration-200 ${
              arrastrando
                ? "border-institucional bg-institucional/15 ring-2 ring-institucional/40"
                : tieneArchivos
                  ? "border-[#0f766e] bg-[#0f766e]/10 hover:bg-[#0f766e]/15"
                  : "border-institucional/60 bg-institucional/5 hover:border-institucional hover:bg-institucional/10"
            } ${enviando ? "pointer-events-none opacity-60" : ""}`}
          >
            <input
              ref={inputRef}
              id="archivos"
              type="file"
              multiple
              disabled={enviando}
              accept={FORMATOS_ACEPTADOS}
              className="sr-only"
              onChange={(e) => {
                if (e.target.files) agregarArchivos(e.target.files);
                e.target.value = "";
              }}
            />

            <span
              className={`mb-2 flex h-11 w-11 items-center justify-center rounded-full ${
                tieneArchivos ? "bg-[#0f766e] text-white" : "bg-institucional text-white"
              }`}
            >
              {tieneArchivos ? (
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                  />
                </svg>
              )}
            </span>

            <p className="text-sm font-semibold text-tinta">
              {arrastrando
                ? "Suelta tus archivos aquí"
                : tieneArchivos
                  ? "¡Evidencia cargada!"
                  : "Arrastra tus archivos aquí o haz clic para seleccionarlos"}
            </p>
            <p className="mt-1 text-xs text-suave">Fotos, capturas, PDF o video corto · máx. {MAX_MB} MB por archivo</p>

            <span
              className={`mt-3 rounded-full px-3.5 py-1 text-xs font-medium ${
                tieneArchivos ? "bg-[#0f766e] text-white" : "bg-institucional text-white"
              }`}
            >
              {tieneArchivos ? "Agregar otro archivo" : "Seleccionar archivos"}
            </span>
          </label>

          {errorArchivo && (
            <p className="rounded border border-error/40 bg-error/10 px-3 py-2 text-xs font-medium text-error">
              {errorArchivo}
            </p>
          )}

          {tieneArchivos && (
            <ul className="space-y-2">
              {archivos.map((item) => {
                const esVideo = item.file.type.startsWith("video/");
                const esPdf = item.file.type === "application/pdf";
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-borde bg-white p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-12 w-12 shrink-0 rounded object-cover ring-1 ring-borde"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-lavanda text-xs font-bold text-ciruela">
                          {esVideo ? "VIDEO" : esPdf ? "PDF" : "FILE"}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-tinta">{item.file.name}</p>
                        <p className="text-xs text-suave">
                          {formatearPeso(item.file.size)} ·{" "}
                          <span className="font-medium text-[#0f766e]">Listo para subir</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={enviando}
                      onClick={() => quitarArchivo(item.id)}
                      aria-label={`Quitar ${item.file.name}`}
                      title="Quitar archivo"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-borde text-sm text-suave transition-colors hover:border-error hover:bg-error hover:text-white disabled:opacity-50"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {progreso && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-suave">
              <span>{progreso.texto}</span>
              <span className="font-semibold text-tinta">{progreso.porcentaje}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-borde">
              <div
                className="h-full bg-institucional transition-[width] duration-150"
                style={{ width: `${progreso.porcentaje}%` }}
              />
            </div>
          </div>
        )}

        <button type="submit" disabled={enviando} className="boton w-full">
          {progreso
            ? progreso.texto
            : enviando
              ? "Registrando ticket…"
              : tieneArchivos
                ? `Enviar reporte con ${archivos.length} ${archivos.length === 1 ? "evidencia" : "evidencias"}`
                : "Enviar reporte"}
        </button>
      </form>

      {confirmacion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setConfirmacion(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-xl border border-borde bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-2 text-center text-xl font-bold text-tinta">Ticket registrado correctamente</h2>
            <p className="mb-4 text-center text-sm text-suave">
              Su solicitud ha sido creada y las evidencias se almacenaron de forma segura.
            </p>
            <div className="mb-6 space-y-2 text-sm">
              <div className="flex justify-between gap-3 border-b border-borde pb-2">
                <span className="text-suave">Folio</span>
                <span className="font-mono font-medium text-tinta">{confirmacion.folio}</span>
              </div>
              <div className="flex justify-between gap-3 border-b border-borde pb-2">
                <span className="text-suave">Problema</span>
                <span className="truncate font-medium text-tinta">{confirmacion.titulo}</span>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => {
                  setConfirmacion(null);
                  router.push(`/tickets/${confirmacion.id}`);
                }}
                className="boton w-full sm:w-auto"
              >
                Ver seguimiento
              </button>
              <button
                onClick={() => {
                  setConfirmacion(null);
                  router.push("/reportante/nuevo");
                }}
                className="w-full rounded-md bg-borde px-4 py-2 text-sm font-medium text-tinta transition-colors hover:bg-lavanda sm:w-auto"
              >
                Registrar otro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NuevoTicket() {
  return (
    <Suspense fallback={<p className="text-sm text-suave">Cargando…</p>}>
      <Formulario />
    </Suspense>
  );
}