import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { nombreArchivoVisible } from "../models/documentos.model";
import { RegistroPersonaJuridicaCatalogosService } from "./catalogos/registro-persona-juridica-catalogos.service";
import { environment } from "src/environments/environment";
import {
  Observable,
  defer,
  from,
  map,
  shareReplay,
  switchMap,
} from "rxjs";

export interface AnexoSolicitudRemoto {
  readonly Id: number;
  readonly Nombre: string;
  readonly TamanoBytes?: number;
  readonly FechaCreacion?: string;
}

export interface ArchivoSolicitudRemoto {
  readonly Nombre: string;
  readonly MimeType: string;
  readonly File: string;
}

interface RespuestaMid<T> {
  readonly Success: boolean;
  readonly Message: string;
  readonly Data: T;
}

export class ErrorCargaDocumentoSolicitud extends Error {
  readonly resultadoIncierto = true;
}

@Injectable({ providedIn: "root" })
export class DocumentosSolicitudService {
  private readonly http = inject(HttpClient);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );
  private readonly tipoDocumentoInformativoId$ = defer(() =>
    this.catalogos.obtenerCatalogoParametro("TIP_DOC_COT", "COTIZACIONES"),
  ).pipe(
    map((opciones) => {
      const documentosInformativos = opciones.filter(
        (opcion) => opcion.codigo === "DOC_INFOR",
      );
      if (documentosInformativos.length !== 1) {
        throw new Error(
          documentosInformativos.length === 0
            ? "El catálogo de tipos documentales no contiene DOC_INFOR."
            : "El catálogo de tipos documentales contiene más de un registro DOC_INFOR.",
        );
      }
      const id = documentosInformativos[0].id;
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("El identificador del tipo DOC_INFOR no es válido.");
      }
      return id;
    }),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  listar(idSolicitud: number): Observable<readonly AnexoSolicitudRemoto[]> {
    return this.urlConTipoDocumento(() => this.urlSolicitud(idSolicitud))
      .pipe(
        switchMap((url) =>
          this.http.get<RespuestaMid<readonly AnexoSolicitudRemoto[]>>(url),
        ),
      )
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
            throw new Error(
              respuesta.Message || "La respuesta de anexos no es válida.",
            );
          }
          return respuesta.Data;
        }),
      );
  }

  cargar(
    idSolicitud: number,
    archivo: File,
  ): Observable<AnexoSolicitudRemoto> {
    return this.aBase64(archivo).pipe(
      switchMap((contenido) =>
        this.urlConTipoDocumento(() => this.urlSolicitud(idSolicitud)).pipe(
          switchMap((url) =>
            this.http.post<RespuestaMid<AnexoSolicitudRemoto>>(url, {
              Nombre: archivo.name,
              MimeType: archivo.type,
              File: contenido,
            }),
          ),
        ),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.Id) {
          throw new ErrorCargaDocumentoSolicitud(
            respuesta.Message || "No fue posible asociar el anexo.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  descargar(
    idSolicitud: number,
    documentoId: number,
  ): Observable<{ readonly nombre: string; readonly blob: Blob }> {
    return this.urlConTipoDocumento(() =>
      this.urlContenido(idSolicitud, documentoId),
    )
      .pipe(
        switchMap((url) =>
          this.http.get<RespuestaMid<ArchivoSolicitudRemoto>>(url),
        ),
      )
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success || !respuesta.Data?.File) {
            throw new Error(
              respuesta.Message || "No fue posible recuperar el archivo.",
            );
          }
          const bytes = this.deBase64(respuesta.Data.File);
          const nombre = nombreArchivoVisible(respuesta.Data.Nombre);
          return {
            nombre,
            blob: new Blob([bytes], {
              type: respuesta.Data.MimeType || this.mimeTypePorNombre(nombre),
            }),
          };
        }),
      );
  }

  retirar(idSolicitud: number, documentoId: number): Observable<void> {
    return this.urlConTipoDocumento(() =>
      this.urlDocumento(idSolicitud, documentoId),
    )
      .pipe(
        switchMap((url) =>
          this.http.delete<RespuestaMid<null>>(url),
        ),
      )
      .pipe(
        map((respuesta) => {
          if (!respuesta.Success) {
            throw new Error(
              respuesta.Message || "No fue posible retirar el anexo.",
            );
          }
        }),
      );
  }

  private urlSolicitud(idSolicitud: number): string {
    this.validarId(idSolicitud, "solicitud");
    return `${this.urlBase()}/solicitudes/documentos/${idSolicitud}`;
  }

  private urlContenido(idSolicitud: number, documentoId: number): string {
    this.validarId(idSolicitud, "solicitud");
    this.validarId(documentoId, "documento");
    return `${this.urlBase()}/solicitudes/documentos/contenido/${idSolicitud}/${documentoId}`;
  }

  private urlDocumento(idSolicitud: number, documentoId: number): string {
    this.validarId(documentoId, "documento");
    return `${this.urlSolicitud(idSolicitud)}/${documentoId}`;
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

  private validarId(id: number, entidad: string): void {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(`El identificador de ${entidad} no es válido.`);
    }
  }

  private urlConTipoDocumento(url: () => string): Observable<string> {
    return defer(() => {
      const urlBase = url();
      return this.tipoDocumentoInformativoId$.pipe(
        map((tipoDocumentoId) =>
          `${urlBase}?${new HttpParams()
            .set("tipoDocumentoId", String(tipoDocumentoId))
            .toString()}`,
        ),
      );
    });
  }

  private aBase64(archivo: File): Observable<string> {
    return from(
      new Promise<string>((resolve, reject) => {
        const lector = new FileReader();
        lector.onload = () => {
          const resultado = lector.result;
          if (typeof resultado !== "string") {
            reject(new Error("No fue posible leer el archivo seleccionado."));
            return;
          }
          const separador = resultado.indexOf(",");
          if (separador < 0) {
            reject(new Error("El archivo no produjo contenido Base64 válido."));
            return;
          }
          resolve(resultado.slice(separador + 1));
        };
        lector.onerror = () =>
          reject(lector.error ?? new Error("No fue posible leer el archivo."));
        lector.readAsDataURL(archivo);
      }),
    );
  }

  private deBase64(contenido: string): ArrayBuffer {
    const binario = atob(contenido);
    const bytes = new Uint8Array(new ArrayBuffer(binario.length));
    for (let indice = 0; indice < binario.length; indice += 1) {
      bytes[indice] = binario.charCodeAt(indice);
    }
    return bytes.buffer;
  }

  private mimeTypePorNombre(nombre: string): string {
    switch (nombre.split(".").pop()?.toLowerCase()) {
      case "pdf":
        return "application/pdf";
      case "png":
        return "image/png";
      case "jpg":
        return "image/jpeg";
      case "html":
        return "text/html";
      case "xlsx":
        return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      default:
        return "application/octet-stream";
    }
  }
}
