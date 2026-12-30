import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { environment } from "src/environments/environment";
import { Observable, defer, from, map, of, switchMap } from "rxjs";
import { normalizarMimeDocumental } from "src/app/shared/utils/mime-documental";
import {
  type ArchivoGestionDocumentalRemoto,
  type ReferenciaGestionDocumentalRemota,
  type RespuestaGestionDocumental,
} from "../models/gestion-documental.model";

export class ErrorCargaGestionDocumental extends Error {
  readonly resultadoIncierto = true;
}

@Injectable({ providedIn: "root" })
export class GestionDocumentalService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );

  listar(
    idSolicitud: number,
    tipoDocumentoId: number,
  ): Observable<readonly ReferenciaGestionDocumentalRemota[]> {
    return this.urlSolicitud(idSolicitud, tipoDocumentoId).pipe(
      switchMap((url) =>
        this.http.get<
          RespuestaGestionDocumental<
            readonly ReferenciaGestionDocumentalRemota[]
          >
        >(url),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !Array.isArray(respuesta.Data)) {
          throw new Error(
            respuesta.Message || "La respuesta documental no es válida.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  cargar(
    idSolicitud: number,
    tipoDocumentoId: number,
    archivo: File,
    operacionId: string,
  ): Observable<ReferenciaGestionDocumentalRemota> {
    return this.aBase64(archivo).pipe(
      switchMap((contenido) =>
        this.urlSolicitud(idSolicitud, tipoDocumentoId).pipe(
          switchMap((url) =>
            this.http.post<
              RespuestaGestionDocumental<ReferenciaGestionDocumentalRemota>
            >(
              url,
              {
                Nombre: archivo.name,
                MimeType:
                  normalizarMimeDocumental(archivo.name, archivo.type) ??
                  archivo.type,
                File: contenido,
              },
              { headers: { "X-Operacion-Id": operacionId } },
            ),
          ),
        ),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.Id) {
          throw new ErrorCargaGestionDocumental(
            respuesta.Message || "No fue posible asociar el archivo.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  descargar(
    idSolicitud: number,
    documentoId: number,
    tipoDocumentoId: number,
  ): Observable<{ readonly nombre: string; readonly blob: Blob }> {
    return this.urlContenido(idSolicitud, documentoId, tipoDocumentoId).pipe(
      switchMap((url) =>
        this.http.get<
          RespuestaGestionDocumental<ArchivoGestionDocumentalRemoto>
        >(url),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.File) {
          throw new Error(
            respuesta.Message || "No fue posible recuperar el archivo.",
          );
        }
        const bytes = this.deBase64(respuesta.Data.File);
        const nombre = respuesta.Data.Nombre;
        return {
          nombre,
          blob: new Blob([bytes], {
            type: respuesta.Data.MimeType || this.mimeTypePorNombre(nombre),
          }),
        };
      }),
    );
  }

  retirar(
    idSolicitud: number,
    documentoId: number,
    tipoDocumentoId: number,
  ): Observable<void> {
    return this.urlDocumento(idSolicitud, documentoId, tipoDocumentoId).pipe(
      switchMap((url) =>
        this.http.delete<RespuestaGestionDocumental<null>>(url),
      ),
      map((respuesta) => {
        if (!respuesta.Success) {
          throw new Error(
            respuesta.Message || "No fue posible retirar la asociación.",
          );
        }
      }),
    );
  }

  private urlSolicitud(
    idSolicitud: number,
    tipoDocumentoId: number,
  ): Observable<string> {
    return defer(() => {
      this.validarId(idSolicitud, "solicitud");
      this.validarId(tipoDocumentoId, "tipo documental");
      return of(
        this.urlConTipoDocumento(
          `${this.urlBase()}/solicitudes/documentos/${idSolicitud}`,
          tipoDocumentoId,
        ),
      );
    });
  }

  private urlContenido(
    idSolicitud: number,
    documentoId: number,
    tipoDocumentoId: number,
  ): Observable<string> {
    return defer(() => {
      this.validarId(documentoId, "documento");
      this.validarId(idSolicitud, "solicitud");
      this.validarId(tipoDocumentoId, "tipo documental");
      return of(
        this.urlConTipoDocumento(
          `${this.urlBase()}/solicitudes/documentos/contenido/${idSolicitud}/${documentoId}`,
          tipoDocumentoId,
        ),
      );
    });
  }

  private urlDocumento(
    idSolicitud: number,
    documentoId: number,
    tipoDocumentoId: number,
  ): Observable<string> {
    return defer(() => {
      this.validarId(documentoId, "documento");
      this.validarId(idSolicitud, "solicitud");
      this.validarId(tipoDocumentoId, "tipo documental");
      return of(
        this.urlConTipoDocumento(
          `${this.urlBase()}/solicitudes/documentos/${idSolicitud}/${documentoId}`,
          tipoDocumentoId,
        ),
      );
    });
  }

  private urlConTipoDocumento(url: string, tipoDocumentoId: number): string {
    return `${url}?${new HttpParams()
      .set("tipoDocumentoId", String(tipoDocumentoId))
      .toString()}`;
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
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error(`El identificador de ${entidad} no es válido.`);
    }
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
