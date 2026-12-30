import { HttpClient, HttpErrorResponse, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, throwError } from "rxjs";
import type { RespuestaMidCotizaciones } from "../models/solicitud-cotizacion-mid.model";
import type {
  FiltroListadoMid,
  ListadoSolicitudesMid,
} from "../models/solicitud-listado-mid.model";
import { SolicitudCotizacionMidError, urlBaseMid } from "./solicitud-cotizacion-mid.service";

const MENSAJE_LISTADO = "No fue posible consultar las solicitudes de cotización.";

/**
 * Cliente de `GET /v1/solicitud` del MID: lista la versión vigente de las
 * solicitudes con el código de su estado.
 */
@Injectable({ providedIn: "root" })
export class SolicitudesListadoMidService {
  private readonly http = inject(HttpClient);

  listar(filtro: FiltroListadoMid): Observable<ListadoSolicitudesMid> {
    return defer(() => {
      let params = new HttpParams()
        .set("limit", String(filtro.limit))
        .set("offset", String(filtro.offset));
      if (filtro.vigencia) {
        params = params.set("vigencia", String(filtro.vigencia));
      }
      if (filtro.estado) {
        params = params.set("estado", filtro.estado);
      }
      if (filtro.busqueda?.trim()) {
        params = params.set("busqueda", filtro.busqueda.trim());
      }
      if (filtro.solicitudId) {
        params = params.set("solicitudId", String(filtro.solicitudId));
      }
      if (filtro.numero?.trim()) {
        params = params.set("numero", filtro.numero.trim());
      }
      return this.http
        .get<unknown>(`${urlBaseMid()}/solicitud`, { params })
        .pipe(map((respuesta) => this.interpretar(respuesta)));
    }).pipe(catchError((error: unknown) => throwError(() => this.traducir(error))));
  }

  private interpretar(respuesta: unknown): ListadoSolicitudesMid {
    const envelope = respuesta as Partial<RespuestaMidCotizaciones<ListadoSolicitudesMid>> | null;
    if (!envelope || typeof envelope !== "object" || envelope.Success !== true) {
      throw new SolicitudCotizacionMidError(
        (envelope && typeof envelope.Message === "string" && envelope.Message) || MENSAJE_LISTADO,
        Number(envelope?.Status) || 0,
      );
    }
    const data = envelope.Data;
    if (!data || !Array.isArray(data.Solicitudes) || typeof data.Total !== "number") {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene el listado de solicitudes.",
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
      return new SolicitudCotizacionMidError(MENSAJE_LISTADO, error.status);
    }
    return new SolicitudCotizacionMidError(MENSAJE_LISTADO, 0);
  }
}
