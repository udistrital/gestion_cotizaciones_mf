import { Injectable } from "@angular/core";
import { Observable, of, throwError } from "rxjs";

/** Archivo de la oferta ya cargado en el gestor documental. */
export interface ArchivoOfertaCargado {
  /** UUID del documento en el gestor documental (`SoporteCotizacion`). */
  readonly uuid: string;
  /** Referencia que el MID guarda como `Enlace` del documento. */
  readonly enlace: string;
  /** Nombre original del archivo. */
  readonly nombre: string;
}

/** Para qué se carga el archivo: el soporte de la cotización o un documento requerido. */
export type UsoArchivoOferta =
  | { readonly tipo: "soporte" }
  | { readonly tipo: "documento"; readonly documentoRequeridoId: number };

/**
 * Carga los archivos de la oferta del proveedor al gestor documental.
 *
 * El MID de ofertas no recibe archivos: espera el UUID del soporte
 * (`SoporteCotizacion`) y el `Enlace` de cada documento requerido, ya
 * cargados. Esta clase es el único punto de enlace de esa carga.
 */
export abstract class ArchivosOfertaService {
  abstract cargar(
    solicitudId: number,
    archivo: File,
    uso: UsoArchivoOferta,
  ): Observable<ArchivoOfertaCargado>;
}

/** El gestor documental aún no recibe los archivos de la oferta. */
export class CargaArchivosOfertaNoDisponibleError extends Error {
  constructor() {
    super(
      "La carga de archivos de la oferta al gestor documental aún no está disponible. " +
        "Su oferta no se registró; intente de nuevo cuando el servicio esté habilitado.",
    );
    this.name = "CargaArchivosOfertaNoDisponibleError";
  }
}

/**
 * Implementación provisional: ni el MID ni el MF exponen todavía un servicio
 * para que el proveedor cargue archivos al gestor documental. Falla de forma
 * explícita, antes de escribir nada en el MID, en lugar de enviar referencias
 * inventadas.
 *
 * PENDIENTE: reemplazar por la carga real cuando exista el endpoint.
 */
@Injectable()
export class ArchivosOfertaServicePendiente extends ArchivosOfertaService {
  cargar(): Observable<ArchivoOfertaCargado> {
    return throwError(() => new CargaArchivosOfertaNoDisponibleError());
  }
}

/**
 * Implementación SIMULADA, solo para probar de punta a punta el registro y la
 * actualización de la oferta en el MID mientras no exista la carga real.
 *
 * No sube nada: devuelve un UUID aleatorio y un enlace inventado
 * (`simulado://oferta/<solicitud>/<uuid>/<archivo>`). Los documentos quedan
 * registrados en el MID con esas referencias y no se pueden descargar.
 *
 * TEMPORAL: reemplazar por la carga real al gestor documental antes de pasar a
 * producción (y volver a `ArchivosOfertaServicePendiente` si aún no existe).
 */
@Injectable()
export class ArchivosOfertaServiceSimulado extends ArchivosOfertaService {
  cargar(solicitudId: number, archivo: File): Observable<ArchivoOfertaCargado> {
    const uuid = uuidAleatorio();
    const nombre = archivo.name || "archivo";
    return of({
      uuid,
      enlace: `simulado://oferta/${solicitudId}/${uuid}/${encodeURIComponent(nombre)}`,
      nombre,
    });
  }
}

/** UUID v4; usa `crypto.randomUUID` cuando el entorno lo ofrece. */
function uuidAleatorio(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
