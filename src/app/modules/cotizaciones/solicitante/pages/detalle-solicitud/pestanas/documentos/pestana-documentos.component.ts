import {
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
  AnexoSolicitud,
  DocumentoOferente,
  etiquetaClasificacion,
  etiquetaFormato,
  formatoPesoTotal,
  nombreArchivoVisible,
  resumirDocumentosOferente,
} from "../../../../../models/documentos.model";
import { DocumentosDetalle } from "../../../../../models/detalle-solicitud.model";
import { SolicitudDetalle } from "../../../../../models/solicitud.model";
import { formatoTamano } from "../../../../../models/items.model";
import { DocumentosSolicitudService } from "../../../../../services/documentos-solicitud.service";
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";

/**
 * Pestaña "Documentos" del detalle de una solicitud (S-03).
 *
 * Muestra en solo lectura el expediente documental: los anexos oficiales que
 * adjuntó la institución (sección 1) y la matriz de documentos que debe
 * presentar cada oferente al cotizar (sección 2).
 *
 * Los anexos y la matriz son los mismos del paso 6 del asistente (S-02), de
 * modo que no hay dos definiciones del mismo concepto. La solicitud la entrega
 * el armazón a través de `SolicitudDetalleStore`, así que la pestaña no repite
 * la petición.
 *
 * Ver y descargar consultan el MID documental con el número de negocio de la
 * solicitud; el UID físico del gestor no se expone a esta vista.
 */
@Component({
  selector: "app-pestana-documentos",
  templateUrl: "./pestana-documentos.component.html",
  styleUrls: ["./pestana-documentos.component.scss"],
  standalone: false,
})
export class PestanaDocumentosComponent {
  private readonly store = inject(SolicitudDetalleStore);
  private readonly servicioDocumentos = inject(DocumentosSolicitudService);
  private readonly destroyRef = inject(DestroyRef);

  /** Solicitud resuelta por el armazón. */
  readonly solicitud = computed<SolicitudDetalle | null>(() =>
    this.store.solicitud(),
  );

  /** Expediente documental; `null` cuando la solicitud aún no tiene soportes. */
  readonly documentos = computed<DocumentosDetalle | null>(
    () => this.solicitud()?.documentos ?? null,
  );

  /** Anexos oficiales realmente asociados a la solicitud (sección 1). */
  readonly anexos = signal<readonly AnexoSolicitud[]>([]);
  readonly cargandoAnexos = signal(false);

  /** Documentos exigidos al oferente (sección 2). */
  readonly requeridos = computed<readonly DocumentoOferente[]>(
    () => this.documentos()?.requeridos ?? [],
  );

  /** Resumen de la matriz del oferente (obligatorios y complementarios). */
  readonly resumenMatriz = computed(() =>
    resumirDocumentosOferente(this.requeridos()),
  );

  /** Peso total legible de los anexos ("5.2 MB cargados"). */
  readonly pesoTotal = computed(() => formatoPesoTotal(this.anexos()));

  /** Etiqueta legible de la clasificación de un requisito. */
  readonly etiquetaClasificacion = etiquetaClasificacion;

  /** Identificador del anexo cuya consulta está en curso. */
  readonly descargando = signal<string | null>(null);

  /** Mensaje del último error al ver o descargar un archivo. */
  readonly errorDescarga = signal<string>("");

  /** Mensaje del último error al consultar la lista de anexos. */
  readonly errorAnexos = signal<string>("");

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

  /** Etiqueta del formato de un archivo ("PDF", "DOCX"). */
  formato(nombre: string): string {
    return etiquetaFormato(nombre);
  }

  /** Peso legible de un anexo ("2.4 MB"). */
  peso(anexo: AnexoSolicitud): string {
    return anexo.pesoBytes > 0
      ? formatoTamano(anexo.pesoBytes)
      : "No informado";
  }

  /** Abre los formatos compatibles; descarga los demás formatos admitidos. */
  verDocumento(anexo: AnexoSolicitud): void {
    this.resolverDocumento(anexo, true);
  }

  /** Descarga un anexo. */
  descargarDocumento(anexo: AnexoSolicitud): void {
    this.resolverDocumento(anexo, false);
  }

  /** Cierra el aviso de error de la última consulta. */
  cerrarError(): void {
    this.errorDescarga.set("");
    this.errorAnexos.set("");
  }

  /**
   * Pide el documento al MID y traduce el resultado a la vista.
   */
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
}
