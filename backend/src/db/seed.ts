import bcrypt from "bcryptjs";
import { cerrarConexion, ejecutar, iniciarEsquema, insertar, transaccion, uno } from "./connection";

const PASSWORD_DEMO = "Demo1234!";

interface Regla {
  minutos: number;
  modalidad: "remoto" | "presencial";
  prioridad: "baja" | "normal" | "alta";
}

const PRESENCIAL_ALTA: Regla = { minutos: 120, modalidad: "presencial", prioridad: "alta" };
const PRESENCIAL_NORMAL: Regla = { minutos: 120, modalidad: "presencial", prioridad: "normal" };
const REMOTO_NORMAL: Regla = { minutos: 60, modalidad: "remoto", prioridad: "normal" };
const REMOTO_BAJA: Regla = { minutos: 60, modalidad: "remoto", prioridad: "baja" };

interface CategoriaSeed {
  nombre: string;
  regla: Regla;
  /** Cada subcategoría hereda la regla de su categoría salvo que indique otra. */
  subcategorias: [nombre: string, regla?: Regla][];
}

// Mismas reglas que schema_cambios_v2.sql; esa migración corre antes de que existan los datos.
const CATEGORIAS: CategoriaSeed[] = [
  { nombre: "Red e internet", regla: PRESENCIAL_ALTA, subcategorias: [["Sin conexión"], ["Conexión lenta"], ["Wi-Fi"]] },
  {
    nombre: "Equipo de cómputo",
    regla: PRESENCIAL_ALTA,
    subcategorias: [["No enciende"], ["Lentitud", REMOTO_NORMAL], ["Falla de pantalla"]],
  },
  { nombre: "Impresoras", regla: PRESENCIAL_NORMAL, subcategorias: [["Atasco de papel"], ["Sin tóner"], ["No imprime"]] },
  { nombre: "Telefonía", regla: REMOTO_BAJA, subcategorias: [["Sin tono"], ["Extensión"]] },
  {
    nombre: "Software y accesos",
    regla: REMOTO_BAJA,
    subcategorias: [["Contraseña o acceso"], ["Instalación de programa"]],
  },
];

interface Ingeniero {
  nombre: string;
  correo: string;
  telefono: string;
}

// Fuente: datos.xlsx (ING. PRINCIPAL e ING. DE RESPALDO). Los correos son de demostración.
const INGENIEROS: Record<string, Ingeniero> = {
  ALEJANDRO: { nombre: "Alejandro", correo: "alejandro@demo.mx", telefono: "4191054281" },
  ANTONIO: { nombre: "Antonio", correo: "antonio@demo.mx", telefono: "4411220937" },
  EDGAR: { nombre: "Edgar Orta", correo: "edgar.orta@demo.mx", telefono: "4411160157" },
  GERARDO: { nombre: "Gerardo", correo: "gerardo@demo.mx", telefono: "4425575641" },
  MARIA: { nombre: "María", correo: "maria@demo.mx", telefono: "4428079804" },
  MARTIN: { nombre: "Martín", correo: "martin@demo.mx", telefono: "4141143386" },
  MIGUEL: { nombre: "Miguel", correo: "miguel@demo.mx", telefono: "4424347652" },
  ROSS: { nombre: "Ross", correo: "ross@demo.mx", telefono: "4428646829" },
  VICTOR: { nombre: "Víctor Gerardo", correo: "victor.gerardo@demo.mx", telefono: "4411157988" },
};

// [zona, consejo electoral, ingeniero principal, ingeniero de respaldo]
// Respaldo en null: el Excel indica "NA" o repite al principal (Distrital 12 y San Joaquín).
const CONSEJOS: [zona: number, nombre: string, principal: string, respaldo: string | null][] = [
  [7, "Distrital 13", "ALEJANDRO", "GERARDO"],
  [7, "Municipal de El Marqués", "ALEJANDRO", "MIGUEL"],
  [5, "Municipal de Huimilpan", "ALEJANDRO", "MIGUEL"],
  [5, "Municipal de Pedro Escobedo", "ALEJANDRO", "GERARDO"],
  [3, "Municipal de Colón", "ANTONIO", "ROSS"],
  [3, "Municipal de Peñamiller", "ANTONIO", "ROSS"],
  [3, "Municipal de Tolimán", "ANTONIO", "MIGUEL"],
  [1, "Distrital 15", "EDGAR", "MARIA"],
  [1, "Municipal de Arroyo Seco", "EDGAR", "ALEJANDRO"],
  [1, "Municipal de Landa de Matamoros", "EDGAR", "ALEJANDRO"],
  [1, "Municipal de Pinal de Amoles", "EDGAR", "ALEJANDRO"],
  [9, "Distrital 02", "GERARDO", "ALEJANDRO"],
  [9, "Distrital 03", "GERARDO", "MARTIN"],
  [9, "Distrital 07", "GERARDO", "ANTONIO"],
  [8, "Distrital 05", "MARIA", "ANTONIO"],
  [6, "Distrital 06", "MARIA", null],
  [5, "Distrital 09", "MARTIN", "ANTONIO"],
  [4, "Distrital 10", "MARTIN", "VICTOR"],
  [4, "Distrital 11", "MARTIN", "MARIA"],
  [4, "Distrital 12", "MARTIN", null],
  [8, "Distrital 01", "MIGUEL", "MARTIN"],
  [7, "Distrital 04", "MIGUEL", null],
  [6, "Distrital 08", "ROSS", "MARTIN"],
  [6, "Municipal de Corregidora", "ROSS", "VICTOR"],
  [2, "Distrital 14", "VICTOR", "ANTONIO"],
  [2, "Municipal de Cadereyta de Montes", "VICTOR", "ANTONIO"],
  [2, "Municipal de San Joaquín", "VICTOR", null],
];

/** Zona en la que el ingeniero es principal con más frecuencia; en empate, la menor. */
function zonaBaseDe(clave: string): number {
  const conteo = new Map<number, number>();
  for (const [zona, , principal] of CONSEJOS) {
    if (principal === clave) conteo.set(zona, (conteo.get(zona) ?? 0) + 1);
  }
  const ordenadas = [...conteo.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return ordenadas[0][0];
}

async function sembrar(): Promise<void> {
  await iniciarEsquema();

  const existe = await uno("SELECT 1 AS ok FROM usuarios LIMIT 1");
  if (existe) {
    console.log("La base ya tiene datos; no se hizo nada.");
    return;
  }

  await transaccion(async () => {
    const regiones = new Map<number, number>();
    for (const zona of [...new Set(CONSEJOS.map(([z]) => z))].sort((a, b) => a - b)) {
      regiones.set(zona, await insertar("INSERT INTO regiones (nombre) VALUES (?)", [`Zona ${zona}`]));
    }

    for (const categoria of CATEGORIAS) {
      const sql = "INSERT INTO categorias (nombre, minutos_objetivo, modalidad_default, prioridad_default) VALUES (?, ?, ?, ?)";
      const categoriaId = await insertar(sql, [
        categoria.nombre,
        categoria.regla.minutos,
        categoria.regla.modalidad,
        categoria.regla.prioridad,
      ]);
      for (const [nombre, excepcion] of categoria.subcategorias) {
        const regla = excepcion ?? categoria.regla;
        await insertar(
          "INSERT INTO subcategorias (categoria_id, nombre, minutos_objetivo, modalidad_default, prioridad_default) VALUES (?, ?, ?, ?, ?)",
          [categoriaId, nombre, regla.minutos, regla.modalidad, regla.prioridad],
        );
      }
    }

    const grupoId = await insertar("INSERT INTO grupos_tecnicos (nombre) VALUES (?)", ["Soporte técnico"]);

    const clave = bcrypt.hashSync(PASSWORD_DEMO, 10);
    const crearUsuario = (nombre: string, correo: string, telefono: string, rol: string, regionId: number | null, grupo: number | null) =>
      insertar(
        "INSERT INTO usuarios (nombre, correo, telefono, password_hash, rol, region_id, grupo_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [nombre, correo, telefono, clave, rol, regionId, grupo],
      );

    await crearUsuario("Laura Méndez", "reportante@demo.mx", "5511111111", "reportante", null, null);
    await crearUsuario("Jorge Salas", "manager@demo.mx", "5544444444", "manager", null, null);
    await crearUsuario("Administrador", "admin@demo.mx", "5555555555", "admin", null, null);

    const idsIngeniero = new Map<string, number>();
    for (const [claveIng, ing] of Object.entries(INGENIEROS)) {
      const regionId = regiones.get(zonaBaseDe(claveIng)) ?? null;
      idsIngeniero.set(claveIng, await crearUsuario(ing.nombre, ing.correo, ing.telefono, "tecnico", regionId, grupoId));
    }

    for (const [zona, nombre, principal, respaldo] of CONSEJOS) {
      await ejecutar("INSERT INTO sedes (nombre, region_id, ing_principal_id, ing_respaldo_id) VALUES (?, ?, ?, ?)", [
        nombre,
        regiones.get(zona),
        idsIngeniero.get(principal),
        respaldo ? idsIngeniero.get(respaldo) : null,
      ]);
    }
  });

  console.log(`Listo. ${CONSEJOS.length} sedes y ${Object.keys(INGENIEROS).length} ingenieros cargados.`);
  console.log(`Usuarios demo (reportante, manager, admin y los ingenieros) con contraseña: ${PASSWORD_DEMO}`);
}

sembrar()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => cerrarConexion());