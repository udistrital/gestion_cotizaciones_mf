import { Component, Inject } from "@angular/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { VersionSolicitud } from "../../../../../models/solicitud-version.model";

export interface DatosPanelVersiones {
  readonly versiones: readonly VersionSolicitud[];
  readonly seleccionadaId: number | string;
  readonly versionActualId: number | string;
}

export type ResultadoPanelVersiones =
  | { readonly tipo: "seleccionar"; readonly versionId: number | string }
  | { readonly tipo: "vigente" }
  | null;

/**
 * Panel lateral con el historial de versiones de una solicitud.
 *
 * La selección no modifica la versión: solo devuelve el Id elegido para que el
 * armazón del detalle navegue a esa versión conservando la pestaña activa.
 */
@Component({
  selector: "app-panel-versiones",
  templateUrl: "./panel-versiones.component.html",
  styleUrls: ["./panel-versiones.component.scss"],
  standalone: false,
})
export class PanelVersionesComponent {
  readonly versiones: readonly VersionSolicitud[];
  readonly seleccionadaId: number | string;
  readonly versionActualId: number | string;

  constructor(
    private readonly ref: MatDialogRef<
      PanelVersionesComponent,
      ResultadoPanelVersiones
    >,
    @Inject(MAT_DIALOG_DATA) datos: DatosPanelVersiones,
  ) {
    this.versiones = [...datos.versiones].sort((a, b) => b.numero - a.numero);
    this.seleccionadaId = datos.seleccionadaId;
    this.versionActualId = datos.versionActualId;
  }

  get vigente(): VersionSolicitud | null {
    return (
      this.versiones.find((version) => version.id === this.versionActualId) ??
      this.versiones.find((version) => version.vigente) ??
      null
    );
  }

  get consultandoHistorica(): boolean {
    return this.versionActualId !== this.seleccionadaId;
  }

  get etiquetaSeleccionada(): string {
    return (
      this.versiones.find((version) => version.id === this.seleccionadaId)
        ?.etiqueta ?? "—"
    );
  }

  seleccionar(version: VersionSolicitud): void {
    this.ref.close({ tipo: "seleccionar", versionId: version.id });
  }

  irAVigente(): void {
    if (
      (typeof this.versionActualId === "number" && this.versionActualId > 0) ||
      (typeof this.versionActualId === "string" && this.versionActualId !== "")
    ) {
      this.ref.close({ tipo: "vigente" });
    }
  }

  cerrar(): void {
    this.ref.close(null);
  }

  trackVersion(_: number, version: VersionSolicitud): number | string {
    return version.id;
  }
}
