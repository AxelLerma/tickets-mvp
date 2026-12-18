
-- 1. Nuevo estado 'en_espera' en tickets.estado
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_estado_check;
ALTER TABLE tickets
  ADD CONSTRAINT tickets_estado_check
  CHECK (estado IN
    ('nuevo', 'asignado', 'en_proceso', 'en_espera', 'listo_para_cerrar', 'cerrado', 'reabierto', 'cancelado'));

-- 2. Asignación real por sede (principal y respaldo)
ALTER TABLE sedes ADD COLUMN IF NOT EXISTS ing_principal_id INTEGER REFERENCES usuarios(id);
ALTER TABLE sedes ADD COLUMN IF NOT EXISTS ing_respaldo_id INTEGER REFERENCES usuarios(id);

-- 3. Campos opcionales en tickets (sin romper históricos)
ALTER TABLE tickets ALTER COLUMN area DROP NOT NULL;
ALTER TABLE tickets ALTER COLUMN area SET DEFAULT '';
-- crearTicket ya no escribe impacto (se reemplazó por alcance)
ALTER TABLE tickets ALTER COLUMN impacto DROP NOT NULL;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS alcance TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS modalidad TEXT CHECK (modalidad IN ('remoto', 'presencial'));
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS espera_respuesta_reportante BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Prioridad, modalidad y SLA por categoria/subcategoria
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS minutos_objetivo INTEGER NOT NULL DEFAULT 120;
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS modalidad_default TEXT NOT NULL DEFAULT 'presencial'
  CHECK (modalidad_default IN ('remoto', 'presencial'));
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS prioridad_default TEXT NOT NULL DEFAULT 'normal'
  CHECK (prioridad_default IN ('baja', 'normal', 'alta'));

ALTER TABLE subcategorias ADD COLUMN IF NOT EXISTS minutos_objetivo INTEGER;
ALTER TABLE subcategorias ADD COLUMN IF NOT EXISTS modalidad_default TEXT
  CHECK (modalidad_default IN ('remoto', 'presencial'));
ALTER TABLE subcategorias ADD COLUMN IF NOT EXISTS prioridad_default TEXT
  CHECK (prioridad_default IN ('baja', 'normal', 'alta'));

-- 5. ticket_esperas: quien puso en espera y respuesta del reportante
-- usuario_id ya existe en ticket_esperas
ALTER TABLE ticket_esperas ADD COLUMN IF NOT EXISTS requiere_reportante BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ticket_esperas ADD COLUMN IF NOT EXISTS respondido_en TIMESTAMPTZ;

-- 6. Motivo de cierre actualizado
UPDATE motivos SET nombre = 'Error del usuario'
  WHERE tipo = 'cierre' AND nombre = 'Orientación al usuario';

-- 7. Desactivar categorías retiradas (conservar históricos)
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS oculto BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE categorias SET activo = FALSE, oculto = TRUE
  WHERE nombre IN ('Instalaciones eléctricas', 'Mobiliario', 'Otro');

-- Reglas iniciales de prioridad/modalidad/SLA por categoria
UPDATE categorias SET minutos_objetivo = 60, modalidad_default = 'remoto', prioridad_default = 'baja'
  WHERE nombre IN ('Telefonía', 'Software y accesos');

UPDATE categorias SET minutos_objetivo = 120, modalidad_default = 'presencial', prioridad_default = 'alta'
  WHERE nombre IN ('Red e internet', 'Equipo de cómputo');

UPDATE categorias SET minutos_objetivo = 120, modalidad_default = 'presencial', prioridad_default = 'normal'
  WHERE nombre = 'Impresoras';

-- Reglas iniciales por subcategoria (Equipo de cómputo)
UPDATE subcategorias sc
SET minutos_objetivo = 120, modalidad_default = 'presencial', prioridad_default = 'alta'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Equipo de cómputo'
  AND sc.nombre IN ('No enciende', 'Falla de pantalla');

UPDATE subcategorias sc
SET minutos_objetivo = 60, modalidad_default = 'remoto', prioridad_default = 'normal'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Equipo de cómputo'
  AND sc.nombre = 'Lentitud';

-- Red e internet
UPDATE subcategorias sc
SET minutos_objetivo = 120, modalidad_default = 'presencial', prioridad_default = 'alta'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Red e internet';

-- Telefonía
UPDATE subcategorias sc
SET minutos_objetivo = 60, modalidad_default = 'remoto', prioridad_default = 'baja'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Telefonía';

-- Software y accesos
UPDATE subcategorias sc
SET minutos_objetivo = 60, modalidad_default = 'remoto', prioridad_default = 'baja'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Software y accesos';

-- Impresoras
UPDATE subcategorias sc
SET minutos_objetivo = 120, modalidad_default = 'presencial', prioridad_default = 'normal'
FROM categorias c
WHERE sc.categoria_id = c.id AND c.nombre = 'Impresoras';