import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, defer, map, of, switchMap, throwError } from "rxjs";
import { environment } from "src/environments/environment";

/**
 * Documento que el oferente debe presentar, tal como lo devuelve el MID
 * (`models.DocumentoRequerido`).
 */
export interface DocumentoRequeridoRemoto {
  readonly Id: number;
  /** Id de `mst_solicitud_cotizacion`, no el de la versión. */
  readonly SolicitudCotizacionId: number;
  readonly TipoDocumentoId: number;
  readonly Descripcion: string;
  readonly Obligatorio: boolean;
  readonly Activo: boolean;
}

/**
 * Cuerpo que el MID recibe al registrar o actualizar un documento requerido
 * (`models.DocumentoRequeridoEntrada`). La solicitud viaja en la ruta.
 */
export interface DocumentoRequeridoEntrada {
  readonly TipoDocumentoId: number;
  readonly Descripcion: string;
  readonly Obligatorio: boolean;
}

interface RespuestaMid<T> {
  readonly Success: boolean;
  readonly Message: string;
  readonly Data: T;
}

/**
 * Consume los endpoints del MID de Cotizaciones para la matriz de documentos
 * que debe presentar el oferente:
 *
 * - `GET    /documento/solicitud/{idSolicitud}`
 * - `POST   /documento/solicitud/{idSolicitud}`
 * - `PUT    /documento/solicitud/{idSolicitud}/{idDocumento}`
 * - `DELETE /documento/solicitud/{idSolicitud}/{idDocumento}` (borrado lógico)
 *
 * El token lo agrega el interceptor; los errores HTTP llegan como
 * `HttpErrorResponse` con el `Message` del MID en `error.error`.
 */
@Injectable({ providedIn: "root" })
export class DocumentosRequeridosService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );

  /** Lista los documentos requeridos activos de la solicitud. */
  listar(idSolicitud: number): Observable<readonly DocumentoRequeridoRemoto[]> {
    return this.url(idSolicitud).pipe(
      switchMap((url) =>
        this.http.get<RespuestaMid<readonly DocumentoRequeridoRemoto[] | null>>(
          url,
        ),
      ),
      map((respuesta) => {
        if (!respuesta.Success) {
          throw new Error(
            respuesta.Message ||
              "No fue posible consultar los documentos requeridos.",
          );
        }
        // Una solicitud sin documentos puede llegar como null.
        return respuesta.Data ?? [];
      }),
    );
  }

  /** Registra un documento requerido en la solicitud. */
  crear(
    idSolicitud: number,
    documento: DocumentoRequeridoEntrada,
  ): Observable<DocumentoRequeridoRemoto> {
    return defer(() => {
      this.validarTipoDocumentoId(documento.TipoDocumentoId);
      return this.url(idSolicitud).pipe(
        switchMap((url) =>
          this.http.post<RespuestaMid<DocumentoRequeridoRemoto>>(url, documento),
        ),
        map((respuesta) =>
          this.documentoValido(
            respuesta,
            "No fue posible registrar el documento requerido.",
          ),
        ),
      );
    });
  }

  /** Actualiza un documento requerido de la solicitud. */
  actualizar(
    idSolicitud: number,
    idDocumento: number,
    documento: DocumentoRequeridoEntrada,
  ): Observable<DocumentoRequeridoRemoto> {
    return defer(() => {
      this.validarTipoDocumentoId(documento.TipoDocumentoId);
      return this.url(idSolicitud, idDocumento).pipe(
        switchMap((url) =>
          this.http.put<RespuestaMid<DocumentoRequeridoRemoto>>(url, documento),
        ),
        map((respuesta) =>
          this.documentoValido(
            respuesta,
            "No fue posible actualizar el documento requerido.",
          ),
        ),
      );
    });
  }

  /** Inactiva (borrado lógico) un documento requerido de la solicitud. */
  eliminar(
    idSolicitud: number,
    idDocumento: number,
  ): Observable<DocumentoRequeridoRemoto> {
    return this.url(idSolicitud, idDocumento).pipe(
      switchMap((url) =>
        this.http.delete<RespuestaMid<DocumentoRequeridoRemoto>>(url),
      ),
      map((respuesta) =>
        this.documentoValido(
          respuesta,
          "No fue posible eliminar el documento requerido.",
        ),
      ),
    );
  }

  private documentoValido(
    respuesta: RespuestaMid<DocumentoRequeridoRemoto>,
    mensajePorDefecto: string,
  ): DocumentoRequeridoRemoto {
    if (!respuesta.Success || !respuesta.Data?.Id) {
      throw new Error(respuesta.Message || mensajePorDefecto);
    }
    return respuesta.Data;
  }

  private validarTipoDocumentoId(id: number): void {
    if (!esIdValido(id)) {
      throw new Error("El identificador del tipo documental no es válido.");
    }
  }

  /**
   * Arma la URL validando la configuración y los ids. Se evalúa al
   * suscribirse para que un error llegue por el flujo y no como excepción.
   */
  private url(idSolicitud: number, idDocumento?: number): Observable<string> {
    return defer(() => {
      if (
        !this.baseUrl.startsWith("http://") &&
        !this.baseUrl.startsWith("https://")
      ) {
        return throwError(
          () =>
            new Error(
              "El servicio MID de Cotizaciones no está configurado para este entorno.",
            ),
        );
      }
      if (!esIdValido(idSolicitud)) {
        return throwError(
          () => new Error("El identificador de la solicitud no es válido."),
        );
      }
      if (idDocumento !== undefined && !esIdValido(idDocumento)) {
        return throwError(
          () => new Error("El identificador del documento no es válido."),
        );
      }
      const base = `${this.baseUrl}/documento/solicitud/${idSolicitud}`;
      return of(idDocumento === undefined ? base : `${base}/${idDocumento}`);
    });
  }
}

function esIdValido(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0;
}
