/**
 * Acciones de `POST /v1/solicitud/{idSolicitud}/estado` del MID.
 *
 * Solo las transiciones de la documentación (#34) cuyos estados existen en
 * Parámetros. PENDIENTE: `ADJUDICAR` (solo el Ordenador del Gasto), cuando
 * Parámetros publique el estado Adjudicada.
 */
export type AccionEstadoMid = "ENVIAR" | "DECLARAR_DESIERTA" | "CANCELAR";

/** Cuerpo del cambio de estado. */
export interface CambioEstadoEntradaMid {
  readonly Accion: AccionEstadoMid;
  /** Id del estado que el usuario ve en pantalla (Parámetros). */
  readonly EstadoActualId: number;
  /** Motivo en texto plano; mínimo 20 caracteres cuando la acción lo exige. */
  readonly Justificacion: string;
}

/** Estado por Id y código de Parámetros (`EST_SOL_COT`). */
export interface EstadoSolicitudMid {
  readonly Id: number;
  readonly Codigo: string;
}

/** `Data` de la respuesta: trazabilidad del cambio registrado. */
export interface CambioEstadoMid {
  readonly SolicitudId: number;
  readonly VersionId: number;
  readonly Accion: AccionEstadoMid;
  readonly EstadoAnterior: EstadoSolicitudMid;
  readonly EstadoNuevo: EstadoSolicitudMid;
  readonly ResponsableTerceroId: number;
  readonly Justificacion: string;
  /** Fecha del registro en el historial, tal como la devuelve el CRUD. */
  readonly Fecha: string;
}
