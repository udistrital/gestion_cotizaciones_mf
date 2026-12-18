import type { Solicitud, TipoCotizacion } from "./solicitud.model";
import { estadoDesdeCodigoMid } from "./estado-solicitud-mid.mapper";

/** Fila de `GET /v1/solicitud`: la versión vigente de una solicitud. */
export interface SolicitudResumenMid {
  /** Id de `mst_solicitud_cotizacion`: el del cambio de estado. */
  readonly SolicitudId: number;
  /** Id de la versión vigente: el de los endpoints de la solicitud e ítems. */
  readonly VersionId: number;
  readonly NumeroSolicitud: string | null;
  readonly Vigencia: number | null;
  readonly Titulo: string | null;
  /** Formato AAAA-MM-DD. */
  readonly FechaApertura: string | null;
  readonly FechaCierre: string | null;
  readonly EstadoId: number;
  /** Código del estado en Parámetros (`BORRADOR_COT`, `ENVIADA_PROV_COT`...). */
  readonly EstadoCodigo: string;
  readonly UnidadEjecutoraId: number | null;
  readonly DependenciaSolicitanteId: number | null;
  readonly OrdenadorGastoId: number | null;
  readonly FechaModificacion: string;
}

/** `Data` de `GET /v1/solicitud`. */
export interface ListadoSolicitudesMid {
  readonly Solicitudes: readonly SolicitudResumenMid[];
  readonly Total: number;
}

/** Filtros que acepta `GET /v1/solicitud`. */
export interface FiltroListadoMid {
  readonly vigencia?: number;
  /** Código del estado en Parámetros. */
  readonly estado?: string;
  readonly busqueda?: string;
  /** Id de `mst_solicitud_cotizacion`: para cargar una sola solicitud. */
  readonly solicitudId?: number;
  /** Número exacto de la solicitud: para cargar una sola solicitud. */
  readonly numero?: string;
  readonly limit: number;
  readonly offset: number;
}

/**
 * Convierte una fila del MID en la fila del listado del MF.
 *
 * Devuelve `null` si el estado no tiene traducción (el MID no debería enviar
 * esas filas; es una defensa).
 *
 * Campos que la base aún no permite resolver y se muestran vacíos:
 * - `tipoCotizacion`: la versión guarda `TipoNecesidadId` (Parámetros), que el
 *   listado del MID todavía no devuelve.
 * - `unidadEjecutora` y `dependencia`: se guardan como Ids; falta resolver su
 *   nombre (Parámetros y Oikos). Se muestra el Id mientras tanto.
 */
export function solicitudDesdeMid(fila: SolicitudResumenMid): Solicitud | null {
  const estado = estadoDesdeCodigoMid(fila.EstadoCodigo);
  if (!estado) {
    return null;
  }
  const numero = (fila.NumeroSolicitud ?? "").trim();
  return {
    // Identificador de la fila y de la URL. Sin número asignado se usa el Id
    // de la solicitud para no repetir filas.
    id: numero || String(fila.SolicitudId),
    vigencia: fila.Vigencia ?? 0,
    unidadEjecutora: fila.UnidadEjecutoraId ? String(fila.UnidadEjecutoraId) : "",
    titulo: (fila.Titulo ?? "").trim() || "(Sin título)",
    apertura: fechaListado(fila.FechaApertura),
    cierre: fechaListado(fila.FechaCierre),
    dependencia: fila.DependenciaSolicitanteId ? String(fila.DependenciaSolicitanteId) : "-",
    // Sin dato en la base: la celda queda vacía (ver comentario de la función).
    tipoCotizacion: "" as TipoCotizacion,
    estado,
    mid: {
      versionId: fila.VersionId,
      solicitudId: fila.SolicitudId,
      estadoId: fila.EstadoId,
    },
  };
}

/** "2026-12-01" → "01/12/2026"; `null` si no hay fecha válida. */
function fechaListado(fecha: string | null): string | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? "");
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : null;
}
