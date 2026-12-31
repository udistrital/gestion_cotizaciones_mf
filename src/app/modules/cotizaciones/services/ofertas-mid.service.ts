import { HttpClient, HttpErrorResponse, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, of, throwError } from "rxjs";
import type {
  CambioEstadoOfertaMid,
  ListadoOfertasMid,
  OfertaActualizacionMid,
  OfertaDetalleMid,
  OfertaRegistroMid,
} from "../models/oferta-mid.model";
import type { RespuestaMidCotizaciones } from "../models/solicitud-cotizacion-mid.model";
import { SolicitudCotizacionMidError, urlBaseMid } from "./solicitud-cotizacion-mid.service";

const MENSAJE_LISTADO = "No fue posible consultar las ofertas de la solicitud.";
const MENSAJE_DETALLE = "No fue posible consultar la oferta del proveedor.";
const MENSAJE_PROPIA = "No fue posible consultar su oferta.";
const MENSAJE_REGISTRO = "No fue posible registrar la oferta.";
const MENSAJE_ACTUALIZACION = "No fue posible actualizar la oferta.";
const MENSAJE_ENVIO = "No fue posible enviar la oferta.";

/** Única acción de la postulación que ejecuta el proveedor. */
export const ACCION_ENVIAR_OFERTA = "ENVIAR";

/**
 * Cliente de las ofertas de una solicitud en el MID.
 *
 * Solicitante y ordenador (solo lectura):
 * - `GET /v1/solicitud/oferta/{id}`: invitados y resumen de su oferta vigente.
 * - `GET /v1/solicitud/oferta/{id}/{proveedorId}[?version=]`: una oferta completa.
 *
 * El MID valida el rol y la regla RN-29: antes del cierre el listado llega sin
 * ofertas y el detalle responde 403.
 *
 * Proveedor invitado (el proveedor sale del token, nunca de la URL):
 * - `GET /v1/solicitud/oferta/proveedor/{id}[?version=]`: su oferta, también en borrador.
 * - `POST /v1/solicitud/oferta/{id}`: registra la oferta (queda en `APLICANDO_POST`).
 * - `PUT /v1/solicitud/oferta/{id}`: corrige el borrador, o ajusta/reconfirma la
 *   oferta enviada tras una modificación aprobada de la solicitud.
 * - `POST /v1/solicitud/oferta/estado/{id}`: `ENVIAR` la pasa a `OFERTA_ENVIADA_POST`.
 *
 * `{id}` es siempre el id raíz de la solicitud (`mst_solicitud_cotizacion.id`).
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

  /**
   * Oferta del proveedor de la sesión. `null` si todavía no la registró
   * (el MID responde 404).
   */
  obtenerPropia(
    solicitudId: number,
    versionId?: number,
  ): Observable<OfertaDetalleMid | null> {
    return defer(() => {
      const params = versionId
        ? new HttpParams().set("version", String(versionId))
        : undefined;
      return this.http
        .get<unknown>(`${urlBaseMid()}/solicitud/oferta/proveedor/${idRuta(solicitudId)}`, { params })
        .pipe(map((respuesta) => detalle(respuesta, MENSAJE_PROPIA)));
    }).pipe(
      catchError((error: unknown) => {
        const traducido = traducir(error, MENSAJE_PROPIA);
        return traducido.status === 404 && !versionId ? of(null) : throwError(() => traducido);
      }),
    );
  }

  /** Registra la oferta del proveedor de la sesión (`APLICANDO_POST`). */
  registrar(solicitudId: number, cuerpo: OfertaRegistroMid): Observable<OfertaDetalleMid> {
    return defer(() =>
      this.http
        .post<unknown>(`${urlBaseMid()}/solicitud/oferta/${idRuta(solicitudId)}`, cuerpo)
        .pipe(map((respuesta) => detalle(respuesta, MENSAJE_REGISTRO))),
    ).pipe(catchError((error: unknown) => throwError(() => traducir(error, MENSAJE_REGISTRO))));
  }

  /**
   * Corrige el borrador o ajusta la oferta enviada. Con la oferta completa;
   * para mantener la vigente sin cambios use `reconfirmar`.
   */
  actualizar(solicitudId: number, cuerpo: OfertaActualizacionMid): Observable<OfertaDetalleMid> {
    return defer(() =>
      this.http
        .put<unknown>(`${urlBaseMid()}/solicitud/oferta/${idRuta(solicitudId)}`, cuerpo)
        .pipe(map((respuesta) => detalle(respuesta, MENSAJE_ACTUALIZACION))),
    ).pipe(catchError((error: unknown) => throwError(() => traducir(error, MENSAJE_ACTUALIZACION))));
  }

  /** Mantiene la oferta vigente tras una modificación aprobada de la solicitud. */
  reconfirmar(solicitudId: number): Observable<OfertaDetalleMid> {
    return this.actualizar(solicitudId, { Reconfirmar: true });
  }

  /** Envía la oferta registrada: `APLICANDO_POST` → `OFERTA_ENVIADA_POST`. */
  enviar(solicitudId: number, justificacion = ""): Observable<CambioEstadoOfertaMid> {
    return defer(() =>
      this.http
        .post<unknown>(`${urlBaseMid()}/solicitud/oferta/estado/${idRuta(solicitudId)}`, {
          Accion: ACCION_ENVIAR_OFERTA,
          Justificacion: justificacion,
        })
        .pipe(
          map((respuesta) => {
            const data = datos<CambioEstadoOfertaMid>(respuesta, MENSAJE_ENVIO);
            if (!data?.EstadoNuevo?.Codigo || !data.VersionId) {
              throw new SolicitudCotizacionMidError(
                "La respuesta del MID no contiene el envío de la oferta.",
                0,
              );
            }
            return data;
          }),
        ),
    ).pipe(catchError((error: unknown) => throwError(() => traducir(error, MENSAJE_ENVIO))));
  }
}

/** Id raíz de la solicitud para la ruta; rechaza localmente uno inválido. */
function idRuta(solicitudId: number): string {
  if (!Number.isSafeInteger(solicitudId) || solicitudId <= 0) {
    throw new SolicitudCotizacionMidError("El identificador de la solicitud no es válido.", 0);
  }
  return String(solicitudId);
}

/** `Data` de una respuesta con una oferta completa. */
function detalle(respuesta: unknown, mensaje: string): OfertaDetalleMid {
  const data = datos<OfertaDetalleMid>(respuesta, mensaje);
  if (!data?.Version || !Array.isArray(data.Items) || !Array.isArray(data.Documentos)) {
    throw new SolicitudCotizacionMidError("La respuesta del MID no contiene la oferta.", 0);
  }
  return data;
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
