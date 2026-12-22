import { Router } from "express";
import { z } from "zod";
import { ErrorNegocio } from "../core/errores";
import { ESTADOS, HORAS_OBJETIVO, SQL_ESTADOS_ABIERTOS } from "../core/estados";
import { consultar, uno } from "../db/connection";
import { autenticar, requiereRol } from "../middleware/auth";
import {
  cambiarModalidad,
  cambiarPrioridad,
  gestionarReincidencia,
  obtenerReincidencias,
  panelGestion,
  reactivarReincidencia,
  reasignarTickets,
} from "../services/gestion.service";

const router = Router();
router.use(autenticar, requiereRol("manager"));

function validar<T extends z.ZodType>(esquema: T, cuerpo: unknown): z.infer<T> {
  const r = esquema.safeParse(cuerpo);
  if (!r.success) throw new ErrorNegocio(r.error.issues[0].message);
  return r.data;
}

const reasignarSchema = z.object({
  ticketIds: z.array(z.number().int().positive()).min(1, "Seleccione al menos un ticket.").max(50, "Seleccione máximo 50 tickets a la vez."),
  tecnicoId: z.number({ message: "Seleccione un técnico." }).int().positive("Seleccione un técnico."),
  comentario: z.string().trim().max(500).default(""),
});

const prioridadSchema = z.object({
  prioridad: z.enum(["baja", "normal", "alta"], { message: "Seleccione una prioridad válida." }),
  comentario: z.string().trim().max(500).default(""),
});

const modalidadSchema = z.object({
  modalidad: z.enum(["remoto", "presencial"], { message: "Seleccione una modalidad válida." }),
});

const gestionarReincidenciaSchema = z.object({
  sedeId: z.number().int().positive(),
  categoriaId: z.number().int().positive(),
  estado: z.literal("resuelta").default("resuelta"),
  nota: z.string().trim().max(300).default(""),
});

router.get("/dashboard", async (req, res) => {
  const dias = [7, 30, 90].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
  res.json(await panelGestion(dias));
});

router.get("/reincidencias", async (req, res) => {
  const entero = (v: unknown) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  const dias = [7, 30, 90].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
  res.json(
    await obtenerReincidencias({
      dias,
      sedeId: entero(req.query.sedeId),
      tecnicoId: entero(req.query.tecnicoId),
      categoriaId: entero(req.query.categoriaId),
      reportanteId: entero(req.query.reportanteId),
    }),
  );
});

router.post("/reincidencias/gestionar", async (req, res) => {
  const d = validar(gestionarReincidenciaSchema, req.body);
  await gestionarReincidencia(req.usuario!, d.sedeId, d.categoriaId, d.estado, d.nota);
  res.json({ ok: true });
});

router.delete("/reincidencias/gestionar/:sedeId/:categoriaId", async (req, res) => {
  const sedeId = Number(req.params.sedeId);
  const categoriaId = Number(req.params.categoriaId);
  if (!Number.isInteger(sedeId) || sedeId <= 0 || !Number.isInteger(categoriaId) || categoriaId <= 0) {
    throw new ErrorNegocio("Identificadores no válidos.");
  }
  await reactivarReincidencia(req.usuario!, sedeId, categoriaId);
  res.json({ ok: true });
});

router.post("/reasignar", async (req, res) => {
  const d = validar(reasignarSchema, req.body);
  const reasignados = await reasignarTickets(req.usuario!, d.ticketIds, d.tecnicoId, d.comentario);
  res.json({ reasignados });
});

router.patch("/tickets/:id/prioridad", async (req, res) => {
  const d = validar(prioridadSchema, req.body);
  await cambiarPrioridad(req.usuario!, Number(req.params.id), d.prioridad, d.comentario);
  res.json({ ok: true });
});

router.patch("/tickets/:id/modalidad", async (req, res) => {
  const d = validar(modalidadSchema, req.body);
  await cambiarModalidad(req.usuario!, Number(req.params.id), d.modalidad);
  res.json({ ok: true });
});

router.get("/tickets", async (req, res) => {
  const estado = String(req.query.estado ?? "todos");
  const prioridad = String(req.query.prioridad ?? "");
  const riesgo = String(req.query.riesgo ?? "");
  const sedeId = Number(req.query.sedeId) || null;
  const categoriaId = Number(req.query.categoriaId) || null;
  const tecnicoId = Number(req.query.tecnicoId) || null;
  const periodo = String(req.query.periodo ?? "todo");
  const orden = String(req.query.orden ?? "recientes");
  const texto = String(req.query.q ?? "").trim().slice(0, 100);

  const condiciones: string[] = [];
  const parametros: (string | number)[] = [];

  if (estado === "abiertos") {
    condiciones.push(`t.estado IN (${SQL_ESTADOS_ABIERTOS})`);
  } else if (estado !== "todos") {
    if (!(Object.values(ESTADOS) as string[]).includes(estado)) throw new ErrorNegocio("Estado no válido.");
    condiciones.push("t.estado = ?");
    parametros.push(estado);
  }
  if (prioridad && ["baja", "normal", "alta"].includes(prioridad)) {
    condiciones.push("t.prioridad = ?");
    parametros.push(prioridad);
  }
  if (riesgo === "vencido") {
    condiciones.push(`t.estado IN (${SQL_ESTADOS_ABIERTOS}) AND t.fecha_objetivo < NOW()`);
  } else if (riesgo === "riesgo") {
    condiciones.push(
      `t.estado IN (${SQL_ESTADOS_ABIERTOS}) AND t.fecha_objetivo >= NOW() AND t.fecha_objetivo <= NOW() + (CASE t.prioridad WHEN 'alta' THEN ${HORAS_OBJETIVO.alta} WHEN 'baja' THEN ${HORAS_OBJETIVO.baja} ELSE ${HORAS_OBJETIVO.normal} END * 0.25) * INTERVAL '1 hour'`,
    );
  }
  if (sedeId) {
    condiciones.push("t.sede_id = ?");
    parametros.push(sedeId);
  }
  if (categoriaId) {
    condiciones.push("t.categoria_id = ?");
    parametros.push(categoriaId);
  }
  if (tecnicoId) {
    condiciones.push("t.tecnico_id = ?");
    parametros.push(tecnicoId);
  }

  const horasPeriodo: Record<string, number> = {
    dia: 24,
    semana: 24 * 7,
    mes: 24 * 30,
    anio: 24 * 365,
  };
  if (horasPeriodo[periodo]) {
    const desde = new Date(Date.now() - horasPeriodo[periodo] * 3_600_000).toISOString();
    condiciones.push("t.creado_en >= ?");
    parametros.push(desde);
  }

  if (texto) {
    const like = `%${texto}%`;
    condiciones.push(
      "(t.folio ILIKE ? OR t.titulo ILIKE ? OR COALESCE(t.descripcion, '') ILIKE ? OR COALESCE(tec.nombre, '') ILIKE ? OR COALESCE(rep.nombre, '') ILIKE ? OR s.nombre ILIKE ? OR c.nombre ILIKE ?)",
    );
    parametros.push(like, like, like, like, like, like, like);
  }

  const orderBy =
    orden === "antiguos"
      ? "t.creado_en ASC"
      : orden === "vence"
        ? "t.fecha_objetivo ASC NULLS LAST"
        : "COALESCE(t.cerrado_en, t.creado_en) DESC";

  const joins = `
    FROM tickets t
    JOIN sedes s ON s.id = t.sede_id
    JOIN categorias c ON c.id = t.categoria_id
    LEFT JOIN usuarios tec ON tec.id = t.tecnico_id
    LEFT JOIN usuarios rep ON rep.id = t.reportante_id
  `;
  const donde = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";

  const totalRow = await uno<{ n: number }>(`SELECT COUNT(*)::int AS n ${joins} ${donde}`, parametros);
  const tickets = await consultar(
    `SELECT t.id, t.folio, t.titulo, t.estado, t.prioridad, t.creado_en, t.cerrado_en, t.fecha_objetivo,
            s.nombre AS sede, c.nombre AS categoria, tec.nombre AS tecnico, rep.nombre AS reportante
       ${joins}
       ${donde}
      ORDER BY ${orderBy}
      LIMIT 200`,
    parametros,
  );

  const cierres = async (horas: number) =>
    (await uno<{ n: number }>("SELECT COUNT(*)::int AS n FROM tickets WHERE cerrado_en >= ?", [new Date(Date.now() - horas * 3_600_000).toISOString()]))?.n ?? 0;

  res.json({
    tickets,
    total: totalRow?.n ?? tickets.length,
    resumen: { ultimas24h: await cierres(24), ultimos7d: await cierres(24 * 7), ultimos30d: await cierres(24 * 30) },
    sedes: await consultar("SELECT id, nombre FROM sedes ORDER BY nombre"),
    categorias: await consultar("SELECT id, nombre FROM categorias ORDER BY nombre"),
    tecnicos: await consultar("SELECT id, nombre FROM usuarios WHERE rol = 'tecnico' ORDER BY nombre"),
  });
});

export default router;