/**
 * Modelos del paso 3 del asistente de solicitud (S-02).
 *
 * El paso 3 ("Bienes y servicios a cotizar") admite dos formas de registro
 * —individual y cargue masivo por plantilla— y una vista de resultado tras el
 * cargue. Este módulo reúne los contratos, los catálogos y los cálculos puros
 * que comparten esas tres vistas.
 */

/** Naturaleza de un ítem: bien tangible o servicio. */
export type TipoItem = "bien" | "servicio";

/** Forma de registro elegida por el solicitante (tarjeta 1). */
export type ModoRegistro = "individual" | "masivo";

/** Clasificación automática de la solicitud según los ítems agregados. */
export type TipoNecesidadSolicitud = "bienes" | "servicios" | "mixta";

/** Ítem del pliego de cotización. */
export interface ItemSolicitud {
  /** Identificador interno (para el seguimiento de la tabla). */
  readonly id: string;
  readonly tipo: TipoItem;
  readonly nombre: string;
  /** Descripción y ficha técnica (texto plano). */
  readonly descripcion: string;
  readonly unidad: string;
  /** Identificador numérico de UND_MED_COT, cuando la unidad viene del catálogo. */
  readonly unidadId?: number;
  readonly cantidad: number;
  /** DetSolicitudCotizacionId: identificador del ítem dentro de la solicitud, que ve el usuario. */
  readonly detalleId?: number;
  /** Valor unitario techo publicado, cuando el proceso lo informa. */
  readonly valorUnitarioTecho?: number | null;
  /** Icono Material de la nota ("format_image_left"); por defecto `verified`. */
  readonly iconoNota?: string;
}

/** Opción de los selects y del selector segmentado. */
export interface OpcionItem {
  readonly valor: string;
  readonly etiqueta: string;
  /** Icono Material representativo (clásicos, ya disponibles). */
  readonly icono: string;
}

/** Opción de unidad de medida de Parámetros. */
export interface OpcionUnidadMedida {
  readonly valor: number;
  readonly etiqueta: string;
  readonly icono: string;
}

/** Tipos de ítem del selector segmentado (tarjeta 1). */
export const TIPOS_ITEM: readonly OpcionItem[] = [
  { valor: "bien", etiqueta: "Bien", icono: "devices" },
  { valor: "servicio", etiqueta: "Servicio", icono: "build" },
];

/**
 * Estructura esperada por el parser del cargue masivo.
 *
 * Los mockups documentan dos hojas con distinto número de columnas.
 */
export interface EstructuraPlantilla {
  /** Hoja que se lee. El MID procesa siempre la primera hoja del archivo. */
  readonly hoja: string;
  readonly columnas: readonly string[];
  readonly resumenColumnas: string;
  /** Filas tal como aparecen en el archivo, de arriba hacia abajo. */
  readonly ejemplos: readonly string[];
}

/**
 * Forma de la plantilla que lee el cargue masivo: una sola hoja, con un título
 * opcional encima del encabezado, cinco columnas para bienes y servicios, y un
 * ítem por fila. El ejemplo sigue el archivo de verificación del MID.
 */
export const ESTRUCTURAS_PLANTILLA: readonly EstructuraPlantilla[] = [
  {
    hoja: "Primera hoja del archivo",
    columnas: ["Tipo", "Nombre", "Descripción", "Unidad", "Cantidad"],
    resumenColumnas: "5 columnas. Encabezado en las primeras 50 filas",
    ejemplos: [
      "Fila 1: Carga de ítems de solicitud",
      "Fila 2: Tipo | Nombre | Descripción | Unidad | Cantidad",
      "Fila 3: Bien | Monitor 27 IPS | Panel UHD 4K HDMI DP | UNIDAD | 12",
      "Fila 4: Servicio | Mantenimiento preventivo | Calibración anual de redes | HORA DE SERVICIO | 1",
    ],
  },
];

/** Reglas de validación del paso 3. */
export const MIN_CARACTERES_NOMBRE_ITEM = 3;
export const MIN_CARACTERES_DESCRIPCION_ITEM = 15;
export const CANTIDAD_MINIMA = 1;
export const MAX_ARCHIVO_MB = 5;

/** Nombre canónico de la plantilla institucional del cargue (mockup). */
export const PLANTILLA_MASIVA = "Plantilla Oficial ÁGORA v3.4 (2025)";

/** Fila del cargue masivo que no se creó, con el motivo que devuelve el MID. */
export interface RechazoMasivo {
  /** Número de fila en el archivo, contando título y encabezado. */
  readonly fila: number;
  /** Letra de la columna del archivo con el error. Vacía en un motivo de lote. */
  readonly columna: string;
  /** Texto de la celda. Null cuando no se muestra. */
  readonly valor: string | null;
  readonly motivo: string;
}

/** Fila del cargue masivo que se creó, con el identificador de solicitud que ve el usuario. */
export interface FilaIncorporadaMasiva {
  /** Número de fila en el archivo, contando título y encabezado. */
  readonly fila: number;
  /** DetSolicitudCotizacionId asignado al ítem. */
  readonly detalleId: number;
  /** Identificador del registro en la versión (HistDetSolicitudCotizacionId), que usa la lista de ítems. */
  readonly histDetId: number;
}

/** Resultado de un cargue masivo, con los tres estados de la presentación de plan_anual_auditoria_mf. */
export interface BalanceMasivo {
  /** exito: todas las filas se crearon. observaciones: algunas sí. fallido: ninguna. */
  readonly estado: "exito" | "observaciones" | "fallido";
  readonly aceptados: number;
  readonly rechazados: number;
  readonly total: number;
  /** Nombre del archivo procesado. */
  readonly archivo: string;
  /** Tamaño legible del archivo. */
  readonly tamano: string;
  readonly rechazos: readonly RechazoMasivo[];
  readonly creados: readonly FilaIncorporadaMasiva[];
}

/** Resumen numérico de los ítems agregados. */
export interface ResumenItems {
  readonly totalItems: number;
  readonly totalCantidad: number;
  readonly bienes: number;
  readonly servicios: number;
  readonly tipo: TipoNecesidadSolicitud;
}

/** Cuenta los ítems por tipo y acumula sus cantidades. */
export function resumirItems(items: readonly ItemSolicitud[]): ResumenItems {
  let bienes = 0;
  let servicios = 0;
  let totalCantidad = 0;

  for (const item of items) {
    if (item.tipo === "bien") {
      bienes += 1;
    } else {
      servicios += 1;
    }
    totalCantidad += item.cantidad;
  }

  return {
    totalItems: items.length,
    totalCantidad,
    bienes,
    servicios,
    tipo: calcularTipoNecesidad(bienes, servicios),
  };
}

/**
 * Clasifica la solicitud según la mezcla de ítems: solo bienes, solo
 * servicios o mixta. Sin ítems se informa como "bienes" por defecto.
 */
export function calcularTipoNecesidad(
  bienes: number,
  servicios: number,
): TipoNecesidadSolicitud {
  if (bienes > 0 && servicios > 0) {
    return "mixta";
  }
  if (servicios > 0) {
    return "servicios";
  }
  return "bienes";
}

/** Etiqueta visible de cada clasificación. */
export const ETIQUETAS_TIPO_NECESIDAD: Record<TipoNecesidadSolicitud, string> = {
  bienes: "Bienes",
  servicios: "Servicios",
  mixta: "Bienes y servicios (Mixta)",
};

/** Formatea una cantidad con dos decimales ("4.00"), como el mockup. */
export function formatoCantidad(valor: number): string {
  return valor.toFixed(2);
}

/** Tamaño legible de un archivo ("148 KB"). */
export function formatoTamano(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${bytes} B`;
}
