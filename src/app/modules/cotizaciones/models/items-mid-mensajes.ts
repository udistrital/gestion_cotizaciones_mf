import { SolicitudCotizacionMidError } from "../services/solicitud-cotizacion-mid.service";

/** Acción de ítems que produjo el error. */
export type AccionItem = "agregar" | "editar" | "eliminar";

/**
 * Cómo presentar un error de escritura de ítems.
 *
 * - `aviso`: el MID rechazó los datos. Se muestra junto al formulario.
 * - `bloqueo`: la versión ya no está en Borrador. Las acciones se deshabilitan.
 * - `reintento`: el MID no confirmó la operación. Hay que recargar antes de reintentar.
 * - `desconocido`: no hubo respuesta. La operación pudo completarse.
 * - `no-existe`: el ítem ya no está relacionado con la versión.
 * - `general`: cualquier otro código.
 */
export type TipoMensajeItem =
  "aviso" | "bloqueo" | "reintento" | "desconocido" | "no-existe" | "general";

/** Texto y acciones que resultan de un error de escritura de ítems. */
export interface MensajeErrorItem {
  readonly tipo: TipoMensajeItem;
  readonly titulo: string;
  readonly mensaje: string;
  /** true cuando la lista debe recargarse desde el MID. */
  readonly recargar: boolean;
  /** true cuando las acciones de escritura deben deshabilitarse. */
  readonly bloquear: boolean;
}

/**
 * Traduce un error del cliente de ítems a un mensaje para el usuario.
 *
 * Los errores que no son `SolicitudCotizacionMidError` se tratan como `general`
 * y muestran su propio mensaje.
 *
 * @param error Error recibido del cliente de ítems.
 * @param accion Acción que se intentaba. Ajusta el título del caso general.
 */
export function mensajeErrorItem(
  error: unknown,
  accion: AccionItem,
): MensajeErrorItem {
  const estado =
    error instanceof SolicitudCotizacionMidError ? error.status : -1;
  const mensajeMid = error instanceof Error ? error.message : "";

  switch (estado) {
    case 400:
      return {
        tipo: "aviso",
        titulo: "Revise los datos del ítem",
        mensaje: mensajeMid || "Revise los datos del ítem.",
        recargar: false,
        bloquear: false,
      };
    case 409:
      return {
        tipo: "bloqueo",
        titulo: "Solicitud fuera de Borrador",
        mensaje:
          mensajeMid ||
          "La versión ya no está en Borrador. Las acciones de ítems están bloqueadas.",
        recargar: false,
        bloquear: true,
      };
    case 404:
      return {
        tipo: "no-existe",
        titulo: "Ítem no encontrado",
        mensaje: "El ítem ya no existe en la solicitud. Se recargó la lista.",
        recargar: true,
        bloquear: false,
      };
    case 502:
      return {
        tipo: "reintento",
        titulo: "Operación no confirmada",
        mensaje:
          "No fue posible confirmar la operación. Se recargará la lista antes de reintentar.",
        recargar: true,
        bloquear: false,
      };
    case 0:
      return {
        tipo: "desconocido",
        titulo: "Resultado desconocido",
        mensaje:
          "No se recibió respuesta del servicio. La operación pudo completarse. Se recargará la lista antes de reintentar.",
        recargar: true,
        bloquear: false,
      };
    default:
      return {
        tipo: "general",
        titulo: tituloGeneral(accion),
        mensaje: mensajeMid,
        recargar: false,
        bloquear: false,
      };
  }
}

/** Título del caso general según la acción que falló. */
function tituloGeneral(accion: AccionItem): string {
  return accion === "eliminar"
    ? "No se eliminó el ítem"
    : "No se guardó el ítem";
}
