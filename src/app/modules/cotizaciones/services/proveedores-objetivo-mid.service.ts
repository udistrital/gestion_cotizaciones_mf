import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, map } from "rxjs";
import { environment } from "src/environments/environment";

export interface ActividadEconomicaMid {
  readonly Id: number;
  readonly SolicitudCotizacionId: number;
  readonly ActividadEconomicaId: number;
  readonly Activo: boolean;
}

export interface NucleoBasicoMid {
  readonly Id: number;
  readonly SolicitudCotizacionId: number;
  readonly NucleoBasicoId: number;
  readonly Activo: boolean;
}

export interface ProveedorCoincidenteMid {
  readonly ProveedorId: number;
  readonly TerceroId: number;
  readonly NombreCompleto: string;
  readonly NumeroDocumento: string;
  readonly TipoDocumento: string;
  readonly ActividadesEconomicas: readonly number[];
}

export interface ArchivoProveedoresMid {
  readonly nombreArchivo: string;
  readonly tipoArchivo: string;
  readonly contenidoBase64: string;
}

interface RespuestaMid<T> {
  readonly Success: boolean;
  readonly Status: string | number;
  readonly Message: string;
  readonly Data: T;
}

@Injectable({ providedIn: "root" })
export class ProveedoresObjetivoMidService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );

  listarActividades(
    solicitudId: number,
  ): Observable<readonly ActividadEconomicaMid[]> {
    const url = `${this.urlBase()}/actividad_economica/solicitud/${this.validarId(solicitudId)}`;

    return this.http
      .get<RespuestaMid<readonly ActividadEconomicaMid[]>>(url)
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
            throw new Error(
              respuesta.Message || "No fue posible consultar las actividades económicas.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  registrarActividad(
    solicitudId: number,
    actividadEconomicaId: number,
  ): Observable<ActividadEconomicaMid> {
    const url = `${this.urlBase()}/actividad_economica/solicitud/${this.validarId(solicitudId)}`;
    const idActividad = this.validarId(actividadEconomicaId);

    return this.http
      .post<RespuestaMid<ActividadEconomicaMid>>(url, {
        ActividadEconomicaId: idActividad,
      })
      .pipe(
        map((respuesta) => {
          if (
            !respuesta.Success ||
            !respuesta.Data ||
            !Number.isSafeInteger(respuesta.Data.Id)
          ) {
            throw new Error(
              respuesta.Message || "No fue posible registrar la actividad económica.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  listarNucleos(
    solicitudId: number,
  ): Observable<readonly NucleoBasicoMid[]> {
    const url = `${this.urlBase()}/nucleo_basico/solicitud/${this.validarId(solicitudId)}`;

    return this.http
      .get<RespuestaMid<readonly NucleoBasicoMid[]>>(url)
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
            throw new Error(
              respuesta.Message ||
                "No fue posible consultar los núcleos básicos de conocimiento.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  registrarNucleo(
    solicitudId: number,
    nucleoBasicoId: number,
  ): Observable<NucleoBasicoMid> {
    const url = `${this.urlBase()}/nucleo_basico/solicitud/${this.validarId(solicitudId)}`;
    const idNucleo = this.validarId(nucleoBasicoId);

    return this.http
      .post<RespuestaMid<NucleoBasicoMid>>(url, {
        NucleoBasicoId: idNucleo,
      })
      .pipe(
        map((respuesta) => {
          if (
            !respuesta.Success ||
            !respuesta.Data ||
            !Number.isSafeInteger(respuesta.Data.Id)
          ) {
            throw new Error(
              respuesta.Message ||
                "No fue posible registrar el núcleo básico de conocimiento.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  eliminarNucleo(
    solicitudId: number,
    idNucleo: number,
  ): Observable<NucleoBasicoMid> {
    const url = `${this.urlBase()}/nucleo_basico/solicitud/${this.validarId(solicitudId)}/${this.validarId(idNucleo)}`;

    return this.http.delete<RespuestaMid<NucleoBasicoMid>>(url).pipe(
      map((respuesta) => {
        if (
          !respuesta.Success ||
          !respuesta.Data ||
          !Number.isSafeInteger(respuesta.Data.Id)
        ) {
          throw new Error(
            respuesta.Message ||
              "No fue posible retirar el núcleo básico de conocimiento.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  buscarProveedores(
    solicitudId: number,
  ): Observable<readonly ProveedorCoincidenteMid[]> {
    const url = `${this.urlBase()}/proveedores/actividad_economica/solicitud/${this.validarId(solicitudId)}`;

    return this.http
      .get<RespuestaMid<readonly ProveedorCoincidenteMid[]>>(url)
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
            throw new Error(
              respuesta.Message || "No fue posible consultar los proveedores coincidentes.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  descargarArchivoProveedores(
    solicitudId: number,
  ): Observable<ArchivoProveedoresMid> {
    const url = `${this.urlBase()}/proveedores/actividad_economica/solicitud/archivo/${this.validarId(solicitudId)}`;

    return this.http
      .get<RespuestaMid<ArchivoProveedoresMid>>(url)
      .pipe(
        map((respuesta) => {
          const archivo = respuesta.Data;
          if (
            !respuesta.Success ||
            !archivo ||
            typeof archivo.nombreArchivo !== "string" ||
            typeof archivo.tipoArchivo !== "string" ||
            typeof archivo.contenidoBase64 !== "string" ||
            !archivo.contenidoBase64
          ) {
            throw new Error(
              respuesta.Message || "No fue posible generar el Excel de proveedores.",
            );
          }
          return archivo;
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
}
