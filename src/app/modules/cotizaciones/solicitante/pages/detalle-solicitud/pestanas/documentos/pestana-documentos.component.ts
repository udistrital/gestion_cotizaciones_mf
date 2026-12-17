import { Component, computed, inject } from "@angular/core";
import {
<<<<<<< HEAD
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { HttpErrorResponse } from "@angular/common/http";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  etiquetaClasificacion,
  nombreArchivoVisible,
  resumirDocumentosOferente,
} from "../../../../../models/documentos.model";
import type {
  AnexoSolicitud,
  DocumentoOferente,
} from "../../../../../models/documentos.model";
import type {
=======
  DocumentoOferente,
  etiquetaClasificacion,
  resumirDocumentosOferente,
} from "../../../../../models/documentos.model";
import type {
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
  DocumentoReferenciaDetalle,
  DocumentosDetalle,
} from "../../../../../models/detalle-solicitud.model";
import type { SolicitudDetalle } from "../../../../../models/solicitud.model";
<<<<<<< HEAD
import { DocumentosSolicitudService } from "../../../../../services/documentos-solicitud.service";
=======
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";

/**
 * Pestaña "Documentos" del detalle de una solicitud (S-03).
 *
<<<<<<< HEAD
 * Muestra las referencias y la matriz que devuelve el MID. Consulta por
 * separado los anexos informativos disponibles para ofrecer vista y descarga.
=======
 * Muestra en solo lectura las referencias documentales y la matriz de
 * documentos requeridos que devuelve la consulta del MID. No consulta binarios
 * ni usa la semilla simulada: si el archivo o sus metadatos no están
 * disponibles, lo indica explícitamente.
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
 */
@Component({
  selector: "app-pestana-documentos",
  templateUrl: "./pestana-documentos.component.html",
  styleUrls: ["./pestana-documentos.component.scss"],
  standalone: false,
})
export class PestanaDocumentosComponent {
  private readonly store = inject(SolicitudDetalleStore);

  /** Solicitud resuelta por el armazón. */
  readonly solicitud = computed<SolicitudDetalle | null>(() =>
    this.store.solicitud(),
  );

  /** Expediente documental persistido; `null` si no hay registros. */
  readonly documentos = computed<DocumentosDetalle | null>(
    () => this.solicitud()?.documentos ?? null,
  );

  /** Referencias documentales asociadas a la solicitud raíz. */
  readonly referencias = computed<readonly DocumentoReferenciaDetalle[]>(
    () => this.documentos()?.referencias ?? [],
  );
<<<<<<< HEAD

  /** Anexos informativos disponibles para vista previa o descarga. */
  readonly anexos = signal<readonly AnexoSolicitud[]>([]);
  readonly cargandoAnexos = signal(false);
=======
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion

  /** Documentos exigidos al oferente (matriz documental). */
  readonly requeridos = computed<readonly DocumentoOferente[]>(
    () => this.documentos()?.requeridos ?? [],
  );

  /** Resumen de la matriz del oferente (obligatorios y complementarios). */
  readonly resumenMatriz = computed(() =>
    resumirDocumentosOferente(this.requeridos()),
  );

  /** Etiqueta legible de la clasificación de un requisito. */
  readonly etiquetaClasificacion = etiquetaClasificacion;
<<<<<<< HEAD

  /** Estado y mensajes de las consultas documentales. */
  readonly descargando = signal<string | null>(null);
  readonly errorDescarga = signal("");
  readonly errorAnexos = signal("");

  constructor() {
    effect((onCleanup) => {
      const idSolicitud = this.solicitud()?.mid?.solicitudId;
      if (!idSolicitud) {
        this.anexos.set([]);
        this.cargandoAnexos.set(false);
        this.errorAnexos.set("");
        return;
      }

      this.anexos.set([]);
      this.cargandoAnexos.set(true);
      this.errorAnexos.set("");
      this.errorDescarga.set("");
      const subscription = this.servicioDocumentos
        .listar(idSolicitud)
        .subscribe({
          next: (documentos) => {
            this.anexos.set(
              documentos.map((documento) => ({
                id: String(documento.Id),
                documentoId: documento.Id,
                nombre: nombreArchivoVisible(documento.Nombre),
                pesoBytes: documento.TamanoBytes ?? 0,
                icono: "insert_drive_file",
                estado: "cargado",
                progreso: 100,
                subidoEl: documento.FechaCreacion ?? "Fecha no informada",
                autor: "No informado por el servicio",
              })),
            );
            this.cargandoAnexos.set(false);
          },
          error: (error: unknown) => {
            this.cargandoAnexos.set(false);
            this.errorAnexos.set(this.mensajeError(error));
          },
        });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Solo habilita acciones para documentos informativos activos del MID. */
  anexoPara(documentoId: number): AnexoSolicitud | undefined {
    return this.anexos().find((anexo) => anexo.documentoId === documentoId);
  }

  verDocumento(anexo: AnexoSolicitud): void {
    this.resolverDocumento(anexo, true);
  }

  descargarDocumento(anexo: AnexoSolicitud): void {
    this.resolverDocumento(anexo, false);
  }

  cerrarError(): void {
    this.errorDescarga.set("");
    this.errorAnexos.set("");
  }

  private resolverDocumento(
    anexo: AnexoSolicitud,
    previsualizar: boolean,
  ): void {
    const idSolicitud = this.solicitud()?.mid?.solicitudId;
    if (!idSolicitud || !anexo.documentoId) {
      this.errorDescarga.set(
        "El anexo no tiene un identificador documental asociado a esta solicitud.",
      );
      return;
    }

    this.errorDescarga.set("");
    this.descargando.set(anexo.id);
    this.servicioDocumentos
      .descargar(idSolicitud, anexo.documentoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ nombre, blob }) => {
          this.descargando.set(null);
          const extension = nombre.split(".").pop()?.toLowerCase();
          const puedePrevisualizar =
            previsualizar &&
            (extension === "pdf" || extension === "png" || extension === "jpg");
          const url = URL.createObjectURL(blob);
          if (puedePrevisualizar) {
            const ventana = window.open(url, "_blank");
            if (ventana) {
              ventana.opener = null;
            } else {
              this.iniciarDescarga(url, nombre);
            }
          } else {
            this.iniciarDescarga(url, nombre);
          }
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (error: unknown) => {
          this.descargando.set(null);
          this.errorDescarga.set(this.mensajeError(error));
        },
      });
  }

  private iniciarDescarga(url: string, nombre: string): void {
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    enlace.remove();
  }

  private mensajeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const mensaje = error.error?.Message;
      if (typeof mensaje === "string" && mensaje.length > 0) {
        return mensaje;
      }
    }
    return error instanceof Error
      ? error.message
      : "No fue posible consultar los anexos en el repositorio institucional.";
  }
=======
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
}
