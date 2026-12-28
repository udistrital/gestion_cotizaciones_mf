import {
  ESTADOS_POSTULACION_PROVEEDOR,
  estadoPostulacionDesdeCodigo,
} from "src/app/core/constants/estados-solicitud.const";
import {
  fechaMidADdMmYyyy,
  estadoSolicitudDesdeCodigoMid,
  tipoCotizacionDesdeCodigoMid,
} from "./solicitud-cotizacion-listado.mapper";
import { SolicitudCotizacionProveedorItem } from "./solicitud-cotizacion-mid.model";
import type { InvitacionProveedorConSolicitud } from "./invitacion-proveedor.model";
import type { Solicitud } from "./solicitud.model";

export interface CatalogosListadoProveedorMid {
  readonly unidadesPorId?: ReadonlyMap<number, string>;
  readonly dependenciasPorId?: ReadonlyMap<number, string>;
  /** Etiquetas reales de EST_POST_COT por código, cuando el catálogo está disponible. */
  readonly etiquetasPostulacionPorCodigo?: ReadonlyMap<string, string>;
}

/**
 * Mapea una fila del listado del proveedor del MID al modelo de la bandeja.
 *
 * El estado de la invitación es el estado de postulación derivado por el MID;
 * el estado global de la solicitud se conserva en `solicitud.estado` para las
 * reglas de recepción, cierre y foro.
 */
export function mapearInvitacionProveedorMid(
  item: SolicitudCotizacionProveedorItem,
  catalogos: CatalogosListadoProveedorMid = {},
): InvitacionProveedorConSolicitud {
  const solicitudId = String(item.Id);
  const codigoPostulacion = (item.EstadoPostulacion ?? "").trim().toUpperCase();
  const estadoPostulacion = estadoPostulacionDesdeCodigo(codigoPostulacion);
  const etiquetaPostulacion =
    catalogos.etiquetasPostulacionPorCodigo?.get(codigoPostulacion)?.trim() ||
    ESTADOS_POSTULACION_PROVEEDOR[estadoPostulacion].etiqueta;

  const unidad =
    item.UnidadEjecutoraId != null
      ? catalogos.unidadesPorId?.get(item.UnidadEjecutoraId) ??
        String(item.UnidadEjecutoraId)
      : "";
  const dependencia =
    item.DependenciaSolicitanteId != null
      ? catalogos.dependenciasPorId?.get(item.DependenciaSolicitanteId) ??
        `Dependencia #${item.DependenciaSolicitanteId}`
      : "—";

  const codigoSolicitud = (item.Estado ?? "").trim().toUpperCase();
  const solicitud: Solicitud = {
    id: solicitudId,
    numeroSolicitud: item.NumeroSolicitud?.trim() || null,
    vigencia: typeof item.Vigencia === "number" ? item.Vigencia : 0,
    unidadEjecutora: unidad,
    titulo: item.Titulo ?? "",
    apertura: fechaMidADdMmYyyy(item.FechaApertura),
    cierre: fechaMidADdMmYyyy(item.FechaCierre),
    dependencia,
    tipoCotizacion: tipoCotizacionDesdeCodigoMid(item.Tipo),
    estado: estadoSolicitudDesdeCodigoMid(codigoSolicitud),
    estadoCatalogo: {
      codigo: codigoSolicitud || String(item.EstadoId),
      etiqueta: codigoSolicitud || String(item.EstadoId),
    },
    fechaLimiteObservaciones: item.FechaLimiteObservaciones ?? null,
    ordenadorGastoId:
      item.OrdenadorGastoId != null ? String(item.OrdenadorGastoId) : undefined,
    origenMid: true,
    mid: { versionId: item.Id, solicitudId: item.SolicitudId },
    solicitudId: item.SolicitudId,
    versionId: item.Id,
  };

  return {
    invitacion: {
      id: `INV-${item.InvitacionId}`,
      solicitudId,
      estado: estadoPostulacion,
      estadoCatalogo: {
        codigo: codigoPostulacion,
        etiqueta: etiquetaPostulacion,
      },
    },
    solicitud,
    proveedorId: String(item.ProveedorId),
    ordenadorGasto:
      item.OrdenadorGastoId != null
        ? `Ordenador #${item.OrdenadorGastoId}`
        : "—",
  };
}
