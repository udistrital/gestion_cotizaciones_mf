import { SolicitudDetalle } from "../models/solicitud.model";

/**
 * Resultado de resolver la solicitud de `:id` (ver `solicitudDetalleResolver`).
 *
 * Distingue los tres desenlaces que las páginas deben saber pintar: carga
 * correcta, solicitud inexistente y error de la petición.
 */
export type ResultadoResolverSolicitud =
  | { readonly estado: "ok"; readonly solicitud: SolicitudDetalle }
  | { readonly estado: "no-encontrada" }
  | { readonly estado: "error"; readonly mensaje: string };
