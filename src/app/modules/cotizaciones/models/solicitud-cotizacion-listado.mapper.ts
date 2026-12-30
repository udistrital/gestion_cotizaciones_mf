import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import { Solicitud, TipoCotizacion } from "./solicitud.model";
import { SolicitudCotizacionListadoItem } from "./solicitud-cotizacion-mid.model";
import { etiquetaVersionSolicitud } from "./version-solicitud.util";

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
  BORRADOR_COT: "borrador",
  ENVIADA_PROV_COT: "enviada-proveedores",
  MODIFICANDO_SOL_COT: "modificando-solicitud",
  EN_REVISION_ORD_COT: "en-revision-ordenador",
  MODIF_RECHAZADA_COT: "modificacion-rechazada",
  ENVIADA_PROV_MOD_COT: "enviada-con-modificaciones",
  EN_EVALUACION_COT: "en-evaluacion",
  APROBACION_ORD_COT: "aprobacion-ordenador",
  ADJUDICADA_COT: "adjudicada",
  OBS_ADJUDICACION_COT: "observaciones-adjudicacion",
  ADJUDICADA_CONF_COT: "adjudicacion-confirmada",
  DESIERTA_COT: "desierta",
  CANCELADA_COT: "cancelada",
  // Alias de lectura para registros y respuestas de versiones anteriores.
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

const ESTADO_INTERNO_FALLBACK: EstadoSolicitud = "desconocido";

/** Código del catálogo EST_SOL_COT asociado al estado interno. */
export const CODIGO_MID_POR_ESTADO: Readonly<
  Partial<Record<EstadoSolicitud, string>>
> = {
  borrador: "BORRADOR_COT",
  "enviada-proveedores": "ENVIADA_PROV_COT",
  "modificando-solicitud": "MODIFICANDO_SOL_COT",
  "en-revision-ordenador": "EN_REVISION_ORD_COT",
  "modificacion-rechazada": "MODIF_RECHAZADA_COT",
  "enviada-con-modificaciones": "ENVIADA_PROV_MOD_COT",
  "en-evaluacion": "EN_EVALUACION_COT",
  "aprobacion-ordenador": "APROBACION_ORD_COT",
  adjudicada: "ADJUDICADA_COT",
  "observaciones-adjudicacion": "OBS_ADJUDICACION_COT",
  "adjudicacion-confirmada": "ADJUDICADA_CONF_COT",
  desierta: "DESIERTA_COT",
  cancelada: "CANCELADA_COT",
};

/** true si el estado permite escrituras de negocio. */
export function estadoEsConocido(estado: EstadoSolicitud): boolean {
  return estado !== "desconocido";
}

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
  const numeroVersion =
    typeof item.NumeroVersion === "number" &&
    Number.isSafeInteger(item.NumeroVersion) &&
    item.NumeroVersion > 0
      ? item.NumeroVersion
      : 0;
  const cantidadVersiones =
    typeof item.CantidadVersiones === "number" &&
    Number.isSafeInteger(item.CantidadVersiones) &&
    item.CantidadVersiones >= numeroVersion
      ? item.CantidadVersiones
      : 0;

  return {
    id: String(item.Id),
    numeroSolicitud,
    ...(numeroVersion > 0
      ? {
          version: etiquetaVersionSolicitud(numeroVersion),
          ...(cantidadVersiones > 0
            ? { totalVersiones: cantidadVersiones }
            : {}),
        }
      : {}),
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

/** Devuelve el código canónico del catálogo para un estado interno conocido. */
export function codigoCatalogoDesdeEstado(
  estado: EstadoSolicitud,
): string | undefined {
  return CODIGO_MID_POR_ESTADO[estado];
}
