import { HttpClient, HttpErrorResponse, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, throwError } from "rxjs";
import type {
  ListadoOfertasMid,
  OfertaDetalleMid,
} from "../models/oferta-mid.model";
import type { RespuestaMidCotizaciones } from "../models/solicitud-cotizacion-mid.model";
import { SolicitudCotizacionMidError, urlBaseMid } from "./solicitud-cotizacion-mid.service";

const MENSAJE_LISTADO = "No fue posible consultar las ofertas de la solicitud.";
const MENSAJE_DETALLE = "No fue posible consultar la oferta del proveedor.";

/**
 * Cliente de las ofertas de una solicitud en el MID. Solo lectura.
 *
 * - `GET /v1/solicitud/oferta/{id}`: invitados y resumen de su oferta vigente.
 * - `GET /v1/solicitud/oferta/{id}/{proveedorId}[?version=]`: una oferta completa.
 *
 * El MID valida el rol y la regla RN-29: antes del cierre el listado llega sin
 * ofertas y el detalle responde 403.
 */
@Injectable({ providedIn: "root" })
export class OfertasMidService {
  private readonly http = inject(HttpClient);

  listar(solicitudId: string): Observable<ListadoOfertasMid> {
    return defer(() =>
      this.http
        .get<unknown>(`${urlBaseMid()}/solicitud/oferta/${encodeURIComponent(solicitudId)}`)
        .pipe(
          map((respuesta) => {
            const data = datos<ListadoOfertasMid>(respuesta, MENSAJE_LISTADO);
            if (!Array.isArray(data?.Invitaciones) || typeof data.OfertasVisibles !== "boolean") {
              throw new SolicitudCotizacionMidError(
                "La respuesta del MID no contiene el listado de ofertas.",
                0,
              );
            }
            return data;
          }),
        ),
    ).pipe(catchError((error: unknown) => throwError(() => traducir(error, MENSAJE_LISTADO))));
  }

  obtener(
    solicitudId: string,
    proveedorId: string,
    versionId?: number,
  ): Observable<OfertaDetalleMid> {
    return defer(() => {
      const params = versionId
        ? new HttpParams().set("version", String(versionId))
        : undefined;
      const url =
        `${urlBaseMid()}/solicitud/oferta/${encodeURIComponent(solicitudId)}` +
        `/${encodeURIComponent(proveedorId)}`;
      return this.http.get<unknown>(url, { params }).pipe(
        map((respuesta) => {
          const data = datos<OfertaDetalleMid>(respuesta, MENSAJE_DETALLE);
          if (!data?.Version || !Array.isArray(data.Items) || !Array.isArray(data.Documentos)) {
            throw new SolicitudCotizacionMidError(
              "La respuesta del MID no contiene la oferta.",
              0,
            );
          }
          return data;
        }),
      );
    }).pipe(catchError((error: unknown) => throwError(() => traducir(error, MENSAJE_DETALLE))));
  }
}

function datos<T>(respuesta: unknown, mensaje: string): T {
  const envelope = respuesta as Partial<RespuestaMidCotizaciones<T>> | null;
  if (!envelope || typeof envelope !== "object" || envelope.Success !== true) {
    throw new SolicitudCotizacionMidError(
      (envelope && typeof envelope.Message === "string" && envelope.Message) || mensaje,
      Number(envelope?.Status) || 0,
    );
  }
  return envelope.Data as T;
}

function traducir(error: unknown, mensajeGenerico: string): SolicitudCotizacionMidError {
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
    return new SolicitudCotizacionMidError(mensajeGenerico, error.status);
  }
  return new SolicitudCotizacionMidError(mensajeGenerico, 0);
}
