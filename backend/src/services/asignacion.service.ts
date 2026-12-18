import { SQL_ESTADOS_ABIERTOS } from "../core/estados";
import { consultar, ejecutar, uno } from "../db/connection";

export async function tecnicoParaRegion(regionId: number): Promise<{ id: number; nombre: string } | undefined> {
  return uno<{ id: number; nombre: string }>(
    `SELECT u.id, u.nombre
       FROM usuarios u
       LEFT JOIN tickets t ON t.tecnico_id = u.id AND t.estado IN (${SQL_ESTADOS_ABIERTOS})
      WHERE u.rol = 'tecnico' AND u.activo = TRUE AND u.region_id = ?
      GROUP BY u.id, u.nombre
      ORDER BY COUNT(t.id), u.id
      LIMIT 1`,
    [regionId],
  );
}

interface PuntajeTecnico {
  id: number;
  nombre: string;
  puntos: number;
  activos: number;
}

function puntosPorPrioridad(prioridad: string): number {
  return prioridad === "alta" ? 3 : prioridad === "normal" ? 2 : 1;
}

function puntosPorModalidad(modalidad: string | null): number {
  return modalidad === "presencial" ? 2 : 0;
}

export async function tecnicoParaSede(sedeId: number): Promise<{ id: number; nombre: string } | undefined> {
  const sede = await uno<{ ingPrincipalId: number | null; ingRespaldoId: number | null }>(
    `SELECT ing_principal_id, ing_respaldo_id FROM sedes WHERE id = ?`,
    [sedeId],
  );
  if (!sede) return undefined;

  const candidatos: number[] = [];
  if (sede.ingPrincipalId) candidatos.push(sede.ingPrincipalId);
  if (sede.ingRespaldoId) candidatos.push(sede.ingRespaldoId);

  if (candidatos.length > 0) {
    const filas = await consultar<PuntajeTecnico & { modalidad: string | null }>(
      `SELECT u.id, u.nombre,
              COUNT(t.id) AS activos,
              COALESCE(SUM(
                CASE t.prioridad WHEN 'alta' THEN 3 WHEN 'normal' THEN 2 ELSE 1 END
              ), 0) AS puntos,
              COALESCE(SUM(CASE t.modalidad WHEN 'presencial' THEN 2 ELSE 0 END), 0) AS modalidad_extra
         FROM usuarios u
         LEFT JOIN tickets t ON t.tecnico_id = u.id AND t.estado IN (${SQL_ESTADOS_ABIERTOS})
        WHERE u.id = ANY(?) AND u.activo = TRUE
        GROUP BY u.id, u.nombre
        ORDER BY (COALESCE(SUM(
          CASE t.prioridad WHEN 'alta' THEN 3 WHEN 'normal' THEN 2 ELSE 1 END
        ), 0) + COALESCE(SUM(CASE t.modalidad WHEN 'presencial' THEN 2 ELSE 0 END), 0)) ASC, u.id`,
      [candidatos],
    );

    const umbralSaturado = 8; // config.capacidadSaturado por defecto
    const principal = filas.find((f) => f.id === sede.ingPrincipalId);
    const respaldo = filas.find((f) => f.id === sede.ingRespaldoId);

    if (principal && respaldo && principal.puntos >= umbralSaturado && respaldo.puntos < umbralSaturado) {
      return { id: respaldo.id, nombre: respaldo.nombre };
    }
    if (principal && principal.puntos < umbralSaturado) {
      return { id: principal.id, nombre: principal.nombre };
    }
    if (respaldo) {
      return { id: respaldo.id, nombre: respaldo.nombre };
    }
    return filas[0] ? { id: filas[0].id, nombre: filas[0].nombre } : undefined;
  }

  // Fallback: balanceo por región
  const region = await uno<{ regionId: number | null }>(
    `SELECT region_id FROM sedes WHERE id = ?`,
    [sedeId],
  );
  if (!region?.regionId) return undefined;
  return tecnicoParaRegion(region.regionId);
}

export async function calcularPuntajeTecnico(tecnicoId: number): Promise<PuntajeTecnico | undefined> {
  return uno<PuntajeTecnico>(
    `SELECT u.id, u.nombre,
            COUNT(t.id) AS activos,
            COALESCE(SUM(
              CASE t.prioridad WHEN 'alta' THEN 3 WHEN 'normal' THEN 2 ELSE 1 END
            ), 0) AS puntos
       FROM usuarios u
       LEFT JOIN tickets t ON t.tecnico_id = u.id AND t.estado IN (${SQL_ESTADOS_ABIERTOS})
      WHERE u.id = ? AND u.activo = TRUE
      GROUP BY u.id, u.nombre`,
    [tecnicoId],
  );
}