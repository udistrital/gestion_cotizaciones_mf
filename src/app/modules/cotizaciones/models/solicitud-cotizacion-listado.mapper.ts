import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import { Solicitud, TipoCotizacion } from "./solicitud.model";
import { SolicitudCotizacionListadoItem } from "./solicitud-cotizacion-mid.model";

/** Datos de catálogo para enriquecer las filas del listado. */
export interface CatalogosListadoMid {
  readonly unidadesPorId?: ReadonlyMap<number, string>;
  readonly dependenciasPorId?: ReadonlyMap<number, string>;
  readonly estadosPorId?: ReadonlyMap<
    number,
    { readonly codigo?: string; readonly nombre: string }
  >;
  readonly tiposPorId?: ReadonlyMap<number, string>;
}

const ESTADO_INTERNO_POR_CODIGO: Readonly<Record<string, EstadoSolicitud>> = {
  BORRADOR: "borrador",
  PUBLICADA: "enviada-proveedores",
  ABIERTA: "enviada-proveedores",
  CERRADA: "en-evaluacion",
  EN_EVALUACION: "en-evaluacion",
  SELECCIONADA: "adjudicada",
  VALIDADA: "adjudicada",
  DESIERTA: "desierta",
  CANCELADA: "cancelada",
};

const ESTADO_INTERNO_FALLBACK: EstadoSolicitud = "cancelada";

const TIPO_POR_CODIGO: Readonly<Record<string, TipoCotizacion>> = {
  BIEN: "BIEN",
  SERVICIO: "SERVICIO",
  BIENES_SERVICIOS: "BIEN_Y_SERVICIO",
  BIEN_Y_SERVICIO: "BIEN_Y_SERVICIO",
};

/** Estado interno del MF a partir del código del catálogo EST_SOL_COT. */
export function estadoSolicitudDesdeCodigoMid(
  codigo: string | null | undefined,
): EstadoSolicitud {
  return (
    ESTADO_INTERNO_POR_CODIGO[(codigo ?? "").trim().toUpperCase()] ??
    ESTADO_INTERNO_FALLBACK
  );
}

/** Tipo de cotización a partir del código del catálogo TIP_NEC_COT. */
export function tipoCotizacionDesdeCodigoMid(
  codigo: string | null | undefined,
): TipoCotizacion {
  return TIPO_POR_CODIGO[(codigo ?? "").trim().toUpperCase()] ?? "SIN_CLASIFICAR";
}

/** Convierte una fecha `YYYY-MM-DD` (o ISO con esa fecha) a `dd/MM/yyyy`. */
export function fechaMidADdMmYyyy(fecha: string | null | undefined): string | null {
  if (!fecha) {
    return null;
  }
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha.trim());
  if (!coincidencia) {
    return null;
  }
  const [, anio, mes, dia] = coincidencia;
  return `${dia}/${mes}/${anio}`;
}

/**
 * Mapea una fila del listado del MID al modelo `Solicitud` que consume la
 * vista. Mantiene el estado interno mapeado por código para permisos/acciones
 * y conserva la etiqueta real del catálogo en `estadoCatalogo`.
 */
export function mapearSolicitudListadoMid(
  item: SolicitudCotizacionListadoItem,
  catalogos: CatalogosListadoMid = {},
): Solicitud {
  const estadoCatalogo = catalogos.estadosPorId?.get(item.EstadoId);
  const codigoEstado = (
    item.Estado?.trim() ||
    estadoCatalogo?.codigo ||
    ""
  ).toUpperCase();
  const etiquetaEstado =
    estadoCatalogo?.nombre?.trim() ||
    item.Estado?.trim() ||
    String(item.EstadoId);

  const codigoTipo = (
    item.Tipo?.trim() ||
    (item.TipoBienServicioId != null
      ? catalogos.tiposPorId?.get(item.TipoBienServicioId)
      : undefined) ||
    ""
  ).toUpperCase();

  const unidad =
    item.UnidadEjecutoraId != null
      ? catalogos.unidadesPorId?.get(item.UnidadEjecutoraId) ??
        String(item.UnidadEjecutoraId)
      : "";
  const dependencia =
    item.DependenciaSolicitanteId != null
      ? catalogos.dependenciasPorId?.get(item.DependenciaSolicitanteId) ??
        String(item.DependenciaSolicitanteId)
      : "";

  const solicitudId = item.SolicitudId ?? 0;
  const numeroSolicitud = item.NumeroSolicitud?.trim() || null;

  return {
    id: String(item.Id),
    numeroSolicitud,
    vigencia: typeof item.Vigencia === "number" ? item.Vigencia : 0,
    unidadEjecutora: unidad,
    titulo: item.Titulo ?? "",
    apertura: fechaMidADdMmYyyy(item.FechaApertura),
    cierre: fechaMidADdMmYyyy(item.FechaCierre),
    dependencia,
    tipoCotizacion: tipoCotizacionDesdeCodigoMid(codigoTipo),
    estado: estadoSolicitudDesdeCodigoMid(codigoEstado),
    estadoCatalogo: {
      codigo: codigoEstado || String(item.EstadoId),
      etiqueta: etiquetaEstado || "---",
    },
    ...(item.Id > 0 && solicitudId > 0
      ? { mid: { versionId: item.Id, solicitudId } }
      : {}),
  };
}
