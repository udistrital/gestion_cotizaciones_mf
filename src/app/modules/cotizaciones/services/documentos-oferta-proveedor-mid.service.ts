import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, catchError, defer, map, throwError } from "rxjs";
import type {
  ArchivoOfertaPersistido,
  DocumentoOfertaCargaMidRequest,
  DocumentoOfertaPersistido,
  DocumentoOfertaResultadoParcial,
} from "../models/documentos.model";
import { urlBaseMid } from "./solicitud-cotizacion-mid.service";

interface RespuestaMid<T> {
  readonly Success: boolean;
  readonly Message: string;
  readonly Data: T | null;
}

export class ErrorCargaDocumentoOferta extends Error {
  readonly permiteReintento: boolean;

  constructor(
    message: string,
    readonly resultadoIncierto: boolean,
    readonly detalle?: DocumentoOfertaResultadoParcial,
    readonly status = 502,
  ) {
    super(message);
    this.name = "ErrorCargaDocumentoOferta";
    this.permiteReintento =
      detalle?.Etapa === "carga_gestor" &&
      detalle.EstadoGestor === "fallida";
  }
}

export class ErrorRechazoFuncionalDocumentoOferta extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ErrorRechazoFuncionalDocumentoOferta";
  }
}

function resultadoIncierto(
  detalle: DocumentoOfertaResultadoParcial,
): boolean {
  return [
    detalle.EstadoGestor,
    detalle.EstadoReferencia,
    detalle.EstadoAsociacion,
  ].includes("desconocida");
}

function mensajeResultadoParcial(
  detalle: DocumentoOfertaResultadoParcial,
): string {
  switch (detalle.Etapa) {
    case "carga_gestor":
      return detalle.EstadoGestor === "fallida"
        ? "Gestor rechazó el archivo; no se creó una referencia en Cotizaciones y el archivo no se cargó."
        : "No se pudo confirmar el resultado de Gestor. No vuelva a enviar el mismo archivo hasta verificar si fue almacenado.";
    case "referencia_cotizaciones":
      return detalle.EstadoReferencia === "fallida"
        ? "Gestor confirmó el archivo, pero Cotizaciones rechazó la creación de su referencia. El archivo puede quedar huérfano; no vuelva a enviarlo."
        : "Gestor confirmó el archivo, pero no se pudo determinar si Cotizaciones creó su referencia. No vuelva a enviar el mismo archivo hasta verificar su estado.";
    case "asociacion_cotizacion":
      return detalle.EstadoAsociacion === "fallida"
        ? "Gestor y la referencia documental están confirmados, pero Cotizaciones rechazó la asociación al requisito. No vuelva a enviar el mismo archivo."
        : "Gestor y la referencia documental están confirmados, pero no se pudo confirmar la asociación al requisito. No vuelva a enviar el mismo archivo hasta verificar su estado.";
  }
}

/** Cliente de las lecturas documentales de una oferta persistida del proveedor. */
@Injectable({ providedIn: "root" })
export class DocumentosOfertaProveedorMidService {
  private readonly http = inject(HttpClient);

  obtenerCotizacionId(
    solicitudID: number,
    proveedorID: number,
  ): Observable<number> {
    return defer(() => {
      const ids = this.validarIDs(solicitudID, proveedorID);
      return this.http
        .get<RespuestaMid<{ readonly Id: number }>>(
          `${urlBaseMid()}/solicitud/oferta/${ids.join("/")}`,
        )
        .pipe(
          map((respuesta) => {
            if (!respuesta.Success || !respuesta.Data ||
                !Number.isInteger(respuesta.Data.Id) ||
                respuesta.Data.Id <= 0) {
              throw new Error(
                respuesta.Message ||
                  "No fue posible obtener la cotización persistida del proveedor.",
              );
            }
            return respuesta.Data.Id;
          }),
        );
    });
  }

  cargar(
    solicitudID: number,
    proveedorID: number,
    cotizacionID: number,
    cuerpo: DocumentoOfertaCargaMidRequest,
  ): Observable<DocumentoOfertaPersistido> {
    return defer(() => {
      const ids = this.validarIDs(solicitudID, proveedorID, cotizacionID);
      return this.http
        .post<RespuestaMid<DocumentoOfertaPersistido>>(
          `${urlBaseMid()}/solicitud/oferta/documentos/${ids.join("/")}`,
          cuerpo,
        )
        .pipe(
          map((respuesta) => {
            if (!respuesta.Success || !respuesta.Data) {
              const detalle = respuesta.Data as
                | DocumentoOfertaResultadoParcial
                | null;
              if (detalle?.ResultadoParcial === true) {
                throw new ErrorCargaDocumentoOferta(
                  mensajeResultadoParcial(detalle),
                  resultadoIncierto(detalle),
                  detalle,
                );
              }
              throw new Error(
                respuesta.Message ||
                  "No fue posible cargar el documento de la oferta.",
              );
            }
            return respuesta.Data;
          }),
        )
        .pipe(
          catchError((error: unknown) =>
            throwError(() => this.interpretarErrorCarga(error)),
          ),
        );
    });
  }

  listar(
    solicitudID: number,
    proveedorID: number,
    cotizacionID: number,
  ): Observable<readonly DocumentoOfertaPersistido[]> {
    return defer(() => {
      const ids = this.validarIDs(solicitudID, proveedorID, cotizacionID);
      return this.http
        .get<RespuestaMid<readonly DocumentoOfertaPersistido[]>>(
          `${urlBaseMid()}/solicitud/oferta/documentos/${ids.join("/")}`,
        )
        .pipe(
          map((respuesta) => {
            if (!respuesta.Success) {
              throw new Error(
                respuesta.Message ||
                  "No fue posible consultar los documentos de la oferta.",
              );
            }
            return respuesta.Data ?? [];
          }),
        );
    });
  }

  descargar(
    solicitudID: number,
    proveedorID: number,
    cotizacionID: number,
    documentoCotizacionID: number,
  ): Observable<ArchivoOfertaPersistido> {
    return defer(() => {
      const ids = this.validarIDs(
        solicitudID,
        proveedorID,
        cotizacionID,
        documentoCotizacionID,
      );
      return this.http
        .get<RespuestaMid<ArchivoOfertaPersistido>>(
          `${urlBaseMid()}/solicitud/oferta/documentos/contenido/${ids.join("/")}`,
        )
        .pipe(
          map((respuesta) => {
            const archivo = respuesta.Data;
            if (
              !respuesta.Success ||
              !archivo ||
              typeof archivo.Nombre !== "string" ||
              typeof archivo.MimeType !== "string" ||
              typeof archivo.File !== "string" ||
              archivo.File === ""
            ) {
              throw new Error(
                respuesta.Message ||
                  "No fue posible recuperar el documento de la oferta.",
              );
            }
            return archivo;
          }),
        );
    });
  }

  private interpretarErrorCarga(error: unknown): Error {
    if (!(error instanceof HttpErrorResponse)) {
      return error instanceof Error
        ? error
        : new Error("No fue posible cargar el documento de la oferta.");
    }
    const cuerpo = error.error as
      | { readonly Message?: string; readonly Data?: unknown }
      | null;
    const detalle = cuerpo?.Data as
      | DocumentoOfertaResultadoParcial
      | undefined;
    if (detalle?.ResultadoParcial === true) {
      return new ErrorCargaDocumentoOferta(
        mensajeResultadoParcial(detalle),
        resultadoIncierto(detalle),
        detalle,
        error.status || 502,
      );
    }
    if (error.status === 0 || error.status >= 500) {
      return new ErrorCargaDocumentoOferta(
        "No fue posible confirmar el resultado de la carga documental. No vuelva a enviar los mismos archivos hasta verificar su estado.",
        true,
        undefined,
        error.status || 502,
      );
    }
    if (error.status >= 400 && error.status < 500) {
      return new ErrorRechazoFuncionalDocumentoOferta(
        cuerpo?.Message || "La carga documental fue rechazada.",
        error.status,
      );
    }
    return new Error(
      cuerpo?.Message ||
        "No fue posible cargar el documento de la oferta.",
    );
  }

  private validarIDs(...ids: number[]): number[] {
    if (!ids.every((id) => Number.isInteger(id) && id > 0)) {
      throw new Error("Los identificadores de la oferta no son válidos.");
    }
    return ids;
  }
}
