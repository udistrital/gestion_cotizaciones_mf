import { HttpClient } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { environment } from "src/environments/environment";
import { Observable, defer, from, map, of, switchMap, throwError } from "rxjs";

export interface AnexoSolicitudRemoto {
  readonly Id: number;
  readonly Nombre: string;
  readonly TamanoBytes?: number;
  readonly FechaCreacion?: string;
  readonly OperacionId?: string;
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

@Injectable({ providedIn: "root" })
export class DocumentosSolicitudService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(
    /\/+$/,
    "",
  );

  listar(numeroSolicitud: string): Observable<readonly AnexoSolicitudRemoto[]> {
    return this.urlSolicitudObservable(numeroSolicitud)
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
    numeroSolicitud: string,
    archivo: File | null,
    operacionId: string,
    reconciliar: boolean,
  ): Observable<AnexoSolicitudRemoto> {
    const archivoBase64 = archivo
      ? this.aBase64(archivo)
      : from(Promise.resolve(""));
    return archivoBase64.pipe(
      switchMap((contenido) =>
        this.urlSolicitudObservable(numeroSolicitud).pipe(
          switchMap((url) =>
            this.http.post<RespuestaMid<AnexoSolicitudRemoto>>(url, {
              Nombre: archivo?.name ?? "",
              MimeType: archivo?.type ?? "",
              File: contenido,
              OperacionId: operacionId,
              Reconciliar: reconciliar,
            }),
          ),
        ),
      ),
      map((respuesta) => {
        if (!respuesta.Success || !respuesta.Data?.Id) {
          throw new Error(
            respuesta.Message || "No fue posible asociar el anexo.",
          );
        }
        return respuesta.Data;
      }),
    );
  }

  descargar(
    numeroSolicitud: string,
    documentoId: number,
  ): Observable<{ readonly nombre: string; readonly blob: Blob }> {
    return this.urlObservable(() =>
      this.urlContenido(numeroSolicitud, documentoId),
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

  retirar(numeroSolicitud: string, documentoId: number): Observable<void> {
    return this.urlSolicitudObservable(numeroSolicitud)
      .pipe(
        switchMap((url) =>
          this.http.delete<RespuestaMid<null>>(`${url}/${documentoId}`),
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

  private urlSolicitud(numeroSolicitud: string): string {
    return `${this.urlBase()}/solicitudes/documentos/${encodeURIComponent(numeroSolicitud)}`;
  }

  private urlContenido(numeroSolicitud: string, documentoId: number): string {
    return `${this.urlBase()}/solicitudes/documentos/contenido/${encodeURIComponent(numeroSolicitud)}/${documentoId}`;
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

  private urlSolicitudObservable(numeroSolicitud: string): Observable<string> {
    return this.urlObservable(() => this.urlSolicitud(numeroSolicitud));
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
