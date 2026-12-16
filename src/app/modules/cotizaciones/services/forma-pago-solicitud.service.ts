import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, defer, map, of, switchMap, throwError } from "rxjs";
import { environment } from "src/environments/environment";

export interface FormaPagoRemota {
  readonly Id: number;
  readonly MstSolicitudCotizacionId: {
    readonly Id: number;
  };
  readonly TipoFormaPagoId: number;
  readonly Condicion: string;
  readonly PorcentajePago: number;
  readonly Activo: boolean;
  readonly FechaCreacion?: string;
  readonly FechaModificacion?: string;
  readonly UsuarioCreacionId?: number | null;
  readonly UsuarioModificacionId?: number | null;
}

export interface FormaPagoSolicitudPayload {
  readonly MstSolicitudCotizacionId: {
    readonly Id: number;
  };
  readonly TipoFormaPagoId: number;
  readonly Condicion: string;
  /**
   * Porcentaje de pago expresado en escala de 0 a 100,
   * conforme al contrato del MID y al campo NUMERIC(7,4) del CRUD.
   */
  readonly PorcentajePago: number;
}

interface ResolucionSolicitudMid {
  readonly SolicitudId: number;
}

interface RespuestaMid<T> {
  readonly Success: boolean;
  readonly Message: string;
  readonly Data: T;
}

@Injectable({ providedIn: "root" })
export class FormaPagoSolicitudService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );

  resolverSolicitudId(numeroSolicitud: string): Observable<number> {
    return this.urlObservable(() => {
      const numero = numeroSolicitud.trim();
      if (!numero) {
        throw new Error("El número de solicitud es obligatorio.");
      }
      return `${this.urlBase()}/solicitud/id/${encodeURIComponent(numero)}`;
    }).pipe(
      switchMap((url) =>
        this.http.get<RespuestaMid<ResolucionSolicitudMid>>(url),
      ),
      map((respuesta) => {
        const id = respuesta.Data?.SolicitudId;
        if (
          !respuesta.Success ||
          !Number.isSafeInteger(id) ||
          id <= 0
        ) {
          throw new Error(
            respuesta.Message || "No fue posible resolver la solicitud.",
          );
        }
        return id;
      }),
    );
  }

  listar(
    solicitudId: number,
  ): Observable<readonly FormaPagoRemota[]> {
    return this.urlObservable(() =>
      `${this.urlBase()}/forma_pago/solicitud/${this.validarId(solicitudId)}`,
    ).pipe(
      switchMap((url) =>
        this.http.get<RespuestaMid<readonly FormaPagoRemota[]>>(url),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
          throw new Error(
            respuesta.Message || "No fue posible consultar las formas de pago.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  registrar(
    payload: FormaPagoSolicitudPayload,
  ): Observable<FormaPagoRemota> {
    return this.urlObservable(() => `${this.urlBase()}/forma_pago/`).pipe(
      switchMap((url) =>
        this.http.post<RespuestaMid<FormaPagoRemota>>(url, payload),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.Id) {
          throw new Error(
            respuesta.Message || "No fue posible registrar la forma de pago.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  actualizar(
    id: number,
    payload: FormaPagoSolicitudPayload,
  ): Observable<FormaPagoRemota> {
    return this.urlObservable(
      () => `${this.urlBase()}/forma_pago/${this.validarId(id)}`,
    ).pipe(
      switchMap((url) =>
        this.http.put<RespuestaMid<FormaPagoRemota>>(url, payload),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.Id) {
          throw new Error(
            respuesta.Message || "No fue posible actualizar la forma de pago.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  eliminar(id: number): Observable<void> {
    return this.urlObservable(
      () => `${this.urlBase()}/forma_pago/${this.validarId(id)}`,
    ).pipe(
      switchMap((url) =>
        this.http.delete<RespuestaMid<null>>(url),
      ),
      map((respuesta) => {
        if (!respuesta.Success) {
          throw new Error(
            respuesta.Message || "No fue posible retirar la forma de pago.",
          );
        }
      }),
    );
  }

  private validarId(id: number): number {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error("El identificador debe ser un entero positivo.");
    }
    return id;
  }

  private urlBase(): string {
    if (
      !this.baseUrl.startsWith("http://") &&
      !this.baseUrl.startsWith("https://")
    ) {
      throw new Error(
        "El servicio MID de Cotizaciones no está configurado para este entorno.",
      );
    }
    return this.baseUrl;
  }

  private urlObservable(url: () => string): Observable<string> {
    return defer(() => {
      try {
        return of(url());
      } catch (error) {
        return throwError(() => error);
      }
    });
  }
}
