import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import { estadoSolicitudDesdeCodigoMid } from "./solicitud-cotizacion-listado.mapper";
import { etiquetaVersionSolicitud } from "./version-solicitud.util";

/** Versión tal como la devuelve `GET /v1/solicitud/versiones/:idVersion`. */
export interface SolicitudVersionMid {
  readonly VersionId: number;
  readonly Numero: number;
  readonly EstadoId: number;
  readonly Estado?: string | null;
  readonly EstadoNombre?: string | null;
  readonly Vigente: boolean;
  readonly AnteriorId?: number | null;
  readonly FechaCreacion?: string | null;
  readonly FechaModificacion?: string | null;
  readonly UsuarioCreacionId?: number | null;
  readonly UsuarioNombre?: string | null;
}

/** Respuesta del listado de versiones de una solicitud. */
export interface SolicitudVersionesMid {
  readonly SolicitudId: number;
  readonly VersionActualId: number;
  readonly Total: number;
  readonly Versiones: readonly SolicitudVersionMid[];
}

/** Versión lista para pintar en el selector y el panel lateral. */
export interface VersionSolicitud {
  /** Id numérico en el MID o identificador sintético en una solicitud mock. */
  readonly id: number | string;
  readonly numero: number;
  /** Etiqueta visible en el MF: v1.0, v2.0, v3.0... */
  readonly etiqueta: string;
  readonly estado: EstadoSolicitud;
  readonly estadoCatalogo: {
    readonly codigo: string;
    readonly etiqueta: string;
  };
  readonly vigente: boolean;
  readonly borradorModificacion: boolean;
  readonly anteriorId: number | string | null;
  readonly fecha: string;
  readonly fechaIso: string;
  readonly usuario: string;
}

export { etiquetaVersionSolicitud } from "./version-solicitud.util";

function fechaHoraVersion(valor: string | null | undefined): string {
  if (!valor || !valor.trim()) {
    return "";
  }
  const fecha = new Date(valor.trim().replace(" ", "T"));
  if (Number.isNaN(fecha.getTime())) {
    return valor.trim();
  }
  const dos = (n: number) => String(n).padStart(2, "0");
  return (
    `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()} ` +
    `${dos(fecha.getHours())}:${dos(fecha.getMinutes())} COT`
  );
}

function fechaIsoVersion(valor: string | null | undefined): string {
  if (!valor || !valor.trim()) {
    return "";
  }
  const fecha = new Date(valor.trim().replace(" ", "T"));
  return Number.isNaN(fecha.getTime()) ? valor.trim() : fecha.toISOString();
}

/** Mapea una versión del MID al modelo de presentación. */
export function versionSolicitudDesdeMid(
  version: SolicitudVersionMid,
): VersionSolicitud {
  const codigo = (version.Estado ?? "").trim().toUpperCase();
  const estado = estadoSolicitudDesdeCodigoMid(codigo);
  const etiquetaEstado =
    (version.EstadoNombre ?? "").trim() || (version.Estado ?? "").trim() || "—";
  const fechaOrigen = version.FechaCreacion ?? version.FechaModificacion;
  return {
    id: version.VersionId,
    numero: version.Numero,
    etiqueta: etiquetaVersionSolicitud(version.Numero),
    estado,
    estadoCatalogo: {
      codigo: codigo || String(version.EstadoId),
      etiqueta: etiquetaEstado,
    },
    vigente: version.Vigente,
    borradorModificacion: !version.Vigente && estado === "borrador",
    anteriorId: version.AnteriorId ?? null,
    fecha: fechaHoraVersion(fechaOrigen),
    fechaIso: fechaIsoVersion(fechaOrigen),
    usuario: (version.UsuarioNombre ?? "").trim() || "No informado",
  };
}

/** Mapea la respuesta completa ordenada de la más reciente a la más antigua. */
export function versionesSolicitudDesdeMid(
  respuesta: SolicitudVersionesMid,
): readonly VersionSolicitud[] {
  return [...respuesta.Versiones]
    .sort((a, b) => b.Numero - a.Numero)
    .map(versionSolicitudDesdeMid);
}
