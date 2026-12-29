import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, switchMap, throwError } from "rxjs";
import type {
  CambioEstadoEntradaMid,
  CambioEstadoMid,
} from "../models/cambio-estado-mid.model";
import type { RespuestaMidCotizaciones } from "../models/solicitud-cotizacion-mid.model";
import { SolicitudCotizacionMidError, urlBaseMid } from "./solicitud-cotizacion-mid.service";
import { SolicitudesListadoMidService } from "./solicitudes-listado-mid.service";

const MENSAJE_CAMBIO = "No fue posible cambiar el estado de la solicitud. Intente nuevamente.";

/**
 * Cliente de `POST /v1/solicitud/estado/{idSolicitud}` del MID.
 *
 * El MID valida el rol (desde el token), que el estado actual coincida con el
 * que ve el usuario, la transición y la justificación; registra el historial.
 * Los errores llegan como `SolicitudCotizacionMidError` con el mensaje público
 * del MID y su código HTTP (400, 401, 403, 404, 409 o 502).
 */
@Injectable({ providedIn: "root" })
export class EstadoSolicitudMidService {
  private readonly http = inject(HttpClient);
  private readonly listado = inject(SolicitudesListadoMidService);

  /**
   * Envía a proveedores una solicitud en borrador (acción ENVIAR), desde el
   * paso 7 del asistente.
   *
   * Consulta primero el estado vigente en el MID para enviarlo como
   * `EstadoActualId`. La justificación es opcional en esta acción: el MID
   * registra un motivo por defecto en el historial.
   */
  enviarBorrador(solicitudId: number): Observable<CambioEstadoMid> {
    return this.listado.listar({ solicitudId, limit: 1, offset: 0 }).pipe(
      switchMap(({ Solicitudes }) => {
        const fila = Solicitudes.find((s) => s.SolicitudId === solicitudId);
        if (!fila) {
          throw new SolicitudCotizacionMidError(
            "La solicitud no existe o ya no está disponible.",
            404,
          );
        }
        if (fila.EstadoCodigo !== "BORRADOR_COT") {
          throw new SolicitudCotizacionMidError(
            "La solicitud ya no está en borrador; actualice el listado para ver su estado.",
            409,
          );
        }
        return this.cambiarEstado(solicitudId, {
          Accion: "ENVIAR",
          EstadoActualId: fila.EstadoId,
          Justificacion: "",
        });
      }),
    );
  }

  cambiarEstado(
    solicitudId: number,
    entrada: CambioEstadoEntradaMid,
  ): Observable<CambioEstadoMid> {
    return defer(() => {
      if (!Number.isInteger(solicitudId) || solicitudId <= 0) {
        throw new SolicitudCotizacionMidError("El identificador de la solicitud no es válido.", 0);
      }
      return this.http
        .post<unknown>(`${urlBaseMid()}/solicitud/estado/${solicitudId}`, entrada)
        .pipe(map((respuesta) => this.interpretar(respuesta)));
    }).pipe(catchError((error: unknown) => throwError(() => this.traducir(error))));
  }

  private interpretar(respuesta: unknown): CambioEstadoMid {
    const envelope = respuesta as Partial<RespuestaMidCotizaciones<CambioEstadoMid>> | null;
    if (!envelope || typeof envelope !== "object" || envelope.Success !== true) {
      throw new SolicitudCotizacionMidError(
        (envelope && typeof envelope.Message === "string" && envelope.Message) || MENSAJE_CAMBIO,
        Number(envelope?.Status) || 0,
      );
    }
    const data = envelope.Data;
    if (!data || typeof data.EstadoNuevo?.Codigo !== "string" || typeof data.EstadoNuevo?.Id !== "number") {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene el nuevo estado de la solicitud.",
        0,
      );
    }
    return data;
  }

  private traducir(error: unknown): SolicitudCotizacionMidError {
    if (error instanceof SolicitudCotizacionMidError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      const mensaje = (error.error as { Message?: unknown } | null)?.Message;
      if (typeof mensaje === "string" && mensaje.trim()) {
        return new SolicitudCotizacionMidError(mensaje, error.status);
      }
      if (error.status === 0) {
        return new SolicitudCotizacionMidError(
          "No fue posible conectar con el servicio de cotizaciones. Verifique la red e intente nuevamente.",
          0,
        );
      }
      return new SolicitudCotizacionMidError(MENSAJE_CAMBIO, error.status);
    }
    return new SolicitudCotizacionMidError(MENSAJE_CAMBIO, 0);
  }
}
