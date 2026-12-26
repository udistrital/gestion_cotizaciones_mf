import { Component, computed, inject } from "@angular/core";
import {
  DocumentoOferente,
  etiquetaClasificacion,
  resumirDocumentosOferente,
} from "../../../../../models/documentos.model";
import type {
  DocumentoReferenciaDetalle,
  DocumentosDetalle,
} from "../../../../../models/detalle-solicitud.model";
import type { SolicitudDetalle } from "../../../../../models/solicitud.model";
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";

/**
 * Pestaña "Documentos" del detalle de una solicitud (S-03).
 *
 * Muestra en solo lectura las referencias documentales y la matriz de
 * documentos requeridos que devuelve la consulta del MID. No consulta binarios
 * ni usa la semilla simulada: si el archivo o sus metadatos no están
 * disponibles, lo indica explícitamente.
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
}
