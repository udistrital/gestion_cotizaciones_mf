import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import type {
  DatosEdicionSolicitud,
  ModificacionPendiente,
  ModificacionResuelta,
} from "./edicion-solicitud.model";
import {
  ContadoresPestanas,
  ContratacionDetalle,
  DocumentosDetalle,
  GeneralDetalle,
  HistorialDetalle,
  ItemsDetalle,
  PresupuestoDetalle,
  ProveedoresObjetivoDetalle,
} from "./detalle-solicitud.model";
import { ItemSolicitud, TipoNecesidadSolicitud } from "./items.model";
import type { DecisionSolicitud } from "./decision.model";
import type { Subsanacion } from "./subsanacion.model";

export type TipoCotizacion =
  | "BIEN"
  | "SERVICIO"
  | "BIEN_Y_SERVICIO"
  | "SIN_CLASIFICAR";

/** Datos de auditoría de una cancelación (el motivo es de uso interno). */
export interface DatosCancelacionSolicitud {
  readonly estadoAnterior: EstadoSolicitud;
  readonly justificacion: string;
  readonly fecha: string;
  readonly usuario: string;
  readonly autor: string;
  readonly rol: string;
  readonly destinatariosNotificados: number;
}

/** Modelo mínimo de una solicitud para el listado S-01 (y futuras pantallas). */
export interface Solicitud {
  /** Identificador en URL; para filas del MID es el Id de la versión. */
  readonly id: string;
  /** Número visible de la solicitud; null mientras el MID no lo asigne (Borrador). */
  readonly numeroSolicitud?: string | null;
  readonly vigencia: number;
  /** Código o nombre de la unidad ejecutora; el catálogo real se resuelve al mapear. */
  readonly unidadEjecutora: string;
  readonly titulo: string;
  /** Formato dd/MM/yyyy; null en borradores (la tabla muestra "-"). */
  readonly apertura: string | null;
  readonly cierre: string | null;
  readonly dependencia: string;
  readonly tipoCotizacion: TipoCotizacion;
  readonly estado: EstadoSolicitud;
  /** Estado al que vuelve una edición restringida abandonada sin radicar. */
  readonly estadoModificacionOrigen?: EstadoSolicitud;
  /**
   * Estado real del catálogo EST_SOL_COT. `estado` conserva el mapeo al
   * vocabulario interno para permisos y acciones; este campo permite mostrar
   * la etiqueta real del catálogo en el listado.
   */
  readonly estadoCatalogo?: {
    readonly codigo: string;
    readonly etiqueta: string;
  } | null;
  /** Versión visible del expediente ("v1.0"); las filas antiguas la omiten. */
  readonly version?: string;
  /** Número de revisión monotónico; arranca en 1. */
  readonly revision?: number;
  /** Total de versiones activas de la solicitud, cuando el MID lo informa. */
  readonly totalVersiones?: number;
  /** Última modificación formateada ("14/02/2026 09:12 COT"). */
  readonly ultimaModificacion?: string;
  /** Modificación restringida enviada y aún no aprobada (S-08). */
  readonly modificacionPendiente?: ModificacionPendiente;
  /** Modificaciones resueltas por el Ordenador del Gasto (O-04). */
  readonly modificacionesResueltas?: readonly ModificacionResuelta[];
  /** Registro de cancelación conservado en el expediente. */
  readonly cancelacion?: DatosCancelacionSolicitud;
  /** Cierre para formular observaciones; distinto del cierre de la solicitud. */
  readonly fechaLimiteObservaciones?: string | null;
  /** Envío a validación y, si existe, decisión final del Ordenador del Gasto. */
  readonly decision?: DecisionSolicitud;
  /** Decisiones anteriores cuando se reenvió a validación tras un rechazo. */
  readonly historialDecisiones?: readonly DecisionSolicitud[];
  /**
   * Código del ordenador del gasto asignado a la solicitud («ORD-0042»).
   *
   * Es independiente del usuario creador y de la dependencia (RN-02): la
   * bandeja de validación filtra por este código, no por el perfil del
   * usuario. La representación visible se resuelve en la capa de datos.
   */
  readonly ordenadorGastoId?: string;
  /** Último periodo de subsanación configurado (S-12). */
  readonly subsanacion?: Subsanacion | null;
  /**
   * Identificadores del MID de la versión guardada: `versionId` es el
   * `hist_mst_id` que usan los endpoints de ítems. Ausente si la solicitud aún
   * no tiene versión en el MID.
   */
  readonly mid?: {
    readonly versionId: number;
    readonly solicitudId: number;
    /**
     * Id del estado en Parámetros, tal como lo devolvió el MID. El cambio de
     * estado lo envía como `EstadoActualId`.
     */
    readonly estadoId?: number;
  };
  /** Id de la solicitud raíz (`mst_solicitud_cotizacion.id`) cuando viene del MID. */
  readonly solicitudId?: number;
  /** Id de la versión (`hist_mst_solicitud_cotizacion.id`) cuando viene del MID. */
  readonly versionId?: number;
  /** true si la versión consultada es la vigente; false si es histórica. */
  readonly registroActual?: boolean;
  /** true cuando la fila y su detalle provienen del MID real. */
  readonly origenMid?: boolean;
}

/** Criterios del formulario de filtros de S-01. */
export interface FiltroSolicitudes {
  /** '2026' | '2025' | '2024' | 'historico' */
  vigencia: string;
  /** '' = todas */
  unidadEjecutora: string;
  /** '' = todos; valor = EstadoSolicitud */
  estado: string;
  /** '' = todos | 'bienes' | 'servicios' | 'mixto' */
  tipoCotizacion: string;
  /** Texto libre (número, palabra clave o título). */
  busqueda: string;
}

export interface ResultadoListado {
  readonly solicitudes: readonly Solicitud[];
  /** Total de filas que coinciden con el filtro (antes de paginar). */
  readonly total: number;
}

/**
 * Solicitud con la información ampliada que consume el detalle (S-03).
 *
 * Extiende la fila del listado con los datos de cabecera que sólo necesita el
 * detalle, el contenido de cada pestaña y los contadores de la barra de
 * pestañas. Las siete pestañas leen de aquí, de modo que el armazón hace una
 * sola petición por solicitud.
 */
export interface SolicitudDetalle extends Solicitud {
  /** Número de cotizaciones recibidas (tarjeta métrica de la cabecera). */
  readonly cotizacionesRecibidas: number;
  readonly general: GeneralDetalle;
  /** Presupuesto SICAPITAL de la pestaña 2; `null` si aún no hay CDP. */
  readonly presupuesto: PresupuestoDetalle | null;
  /** Cabecera de la pestaña 3 (unidad ejecutora y sede de entrega). */
  readonly itemsDetalle: ItemsDetalle;
  /** Ítems del pliego de la pestaña 3; lista vacía ⇒ estado vacío. */
  readonly items: readonly ItemSolicitud[];
  /** Contratación y pagos de la pestaña 4; `null` si aún no está definida. */
  readonly contratacion: ContratacionDetalle | null;
  /** Proveedores objetivo de la pestaña 5; `null` si aún no hay segmentación. */
  readonly proveedores: ProveedoresObjetivoDetalle | null;
  /** Documentos de la pestaña 6; `null` si aún no hay expediente documental. */
  readonly documentos: DocumentosDetalle | null;
  /** Bitácora de la pestaña 7; `null` si la solicitud aún no tiene eventos. */
  readonly historial: HistorialDetalle | null;
  readonly contadores: ContadoresPestanas;
  /**
   * Fotografía editable de la solicitud (S-04).
   *
   * La capa de datos la entrega armada para que el asistente de edición no
   * tenga que reconstruir el formulario desde las vistas de solo lectura.
   */
  readonly edicion?: DatosEdicionSolicitud;
}

export interface UnidadEjecutora {
  readonly valor: string;
  readonly etiqueta: string;
}

/**
 * Catálogo de unidades ejecutoras de respaldo.
 *
 * La fuente real es el catálogo `UND_EJEC_COT` de Parámetros, filtrado por el
 * área `COTIZACIONES`. Esta constante solo resuelve etiquetas cuando el
 * catálogo no está disponible (por ejemplo, en datos históricos del mock).
 */
export const UNIDADES_EJECUTORAS: readonly UnidadEjecutora[] = [
  { valor: "RECTORIA", etiqueta: "Rectoría" },
  { valor: "IDEXUD", etiqueta: "IDEXUD" },
];

export const VIGENCIAS: readonly { valor: string; etiqueta: string }[] = [
  { valor: "2026", etiqueta: "2026 (Predeterminada)" },
  { valor: "2025", etiqueta: "2025" },
  { valor: "2024", etiqueta: "2024" },
  { valor: "historico", etiqueta: "Todas las vigencias" },
];

export const TIPOS_COTIZACION_FILTRO: readonly {
  valor: string;
  etiqueta: string;
}[] = [
  { valor: "", etiqueta: "Todos los tipos" },
  { valor: "bienes", etiqueta: "Bien" },
  { valor: "servicios", etiqueta: "Servicio" },
  { valor: "mixto", etiqueta: "Bien y servicio" },
];

/** Etiqueta legible del tipo de cotización (badge de la tabla). */
export function etiquetaTipoCotizacion(tipo: TipoCotizacion): string {
  switch (tipo) {
    case "BIEN":
      return "BIEN";
    case "SERVICIO":
      return "SERVICIO";
    case "BIEN_Y_SERVICIO":
      return "BIEN Y SERVICIO";
    case "SIN_CLASIFICAR":
      return "SIN CLASIFICAR";
  }
}

/**
 * Naturaleza de la solicitud expresada como clasificación de necesidad.
 *
 * Es la traducción que usa el paso 5 del asistente (S-02) para decidir si
 * la segmentación exige idoneidad técnica (SNIES) además de la actividad
 * económica (CIIU).
 */
export function tipoNecesidad(tipo: TipoCotizacion): TipoNecesidadSolicitud {
  switch (tipo) {
    case "SERVICIO":
      return "servicios";
    case "BIEN_Y_SERVICIO":
      return "mixta";
    case "BIEN":
      return "bienes";
    case "SIN_CLASIFICAR":
      return "mixta";
  }
}

/** Etiqueta legible de la unidad ejecutora. */
export function etiquetaUnidadEjecutora(valor: string): string {
  return (
    UNIDADES_EJECUTORAS.find((unidad) => unidad.valor === valor)?.etiqueta ??
    valor
  );
}

/**
 * Marca temporal del cierre visible `dd/MM/yyyy` (23:59:59 -05:00).
 *
 * Es la fuente única de la regla temporal del módulo: la usan los permisos del
 * foro, la respuesta del proveedor y el bloqueo del tablero de oferentes
 * (RN-29). Devuelve `null` si la fecha no existe o está mal formada.
 */
export function fechaCierreSolicitud(cierre: string | null): number | null {
  if (!cierre) {
    return null;
  }

  const [dia, mes, anio] = cierre.split("/").map(Number);
  const fechaValidacion = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    !dia ||
    !mes ||
    !anio ||
    fechaValidacion.getUTCDate() !== dia ||
    fechaValidacion.getUTCMonth() !== mes - 1 ||
    fechaValidacion.getUTCFullYear() !== anio
  ) {
    return null;
  }

  const fechaIso = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  return Date.parse(`${fechaIso}T23:59:59.999-05:00`);
}

/** true cuando el periodo de cotización terminó (RN-29). */
export function cierreSolicitudVencido(cierre: string | null): boolean {
  const marca = fechaCierreSolicitud(cierre);
  return marca !== null && marca <= Date.now();
}

/** Estados terminales en los que la solicitud ya no admite participación. */
const ESTADOS_SOLICITUD_TERMINALES = [
  "aprobacion-ordenador",
  "adjudicada",
  "observaciones-adjudicacion",
  "adjudicacion-confirmada",
  "desierta",
  "cancelada",
  "desconocido",
] as const;

/**
 * true cuando la solicitud está cerrada para el proveedor.
 *
 * Combina el estado terminal con el vencimiento del plazo de recepción: una
 * solicitud `en-evaluacion` o `enviada-con-modificaciones` con el cierre
 * vencido ya no admite respuestas ni actualizaciones. Lo comparten el detalle
 * del proveedor (P-02) y la consulta de su respuesta (P-06).
 */
export function solicitudCerrada(
  solicitud: Pick<Solicitud, "estado" | "cierre">,
): boolean {
  return (
    (ESTADOS_SOLICITUD_TERMINALES as readonly string[]).includes(
      solicitud.estado,
    ) || cierreSolicitudVencido(solicitud.cierre)
  );
}
