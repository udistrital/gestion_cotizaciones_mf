import { Component, computed, inject } from "@angular/core";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ActividadVinculada } from "../../../../../models/proveedores.model";
import type { ProveedoresObjetivoDetalle } from "../../../../../models/detalle-solicitud.model";
import type { SolicitudDetalle } from "../../../../../models/solicitud.model";
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";

/**
 * Pestaña "Proveedores objetivo" del detalle de una solicitud (S-03).
 *
 * Muestra únicamente la segmentación persistida: actividades CIIU y núcleos
 * básicos SNIES. El cruce de proveedores habilitados y las notificaciones no
 * forman parte del contrato de consulta actual, así que se indican como no
 * disponibles en lugar de calcularse con datos simulados.
 */
@Component({
  selector: "app-pestana-proveedores-objetivo",
  templateUrl: "./pestana-proveedores-objetivo.component.html",
  styleUrls: ["./pestana-proveedores-objetivo.component.scss"],
  standalone: false,
})
export class PestanaProveedoresObjetivoComponent {
  private readonly store = inject(SolicitudDetalleStore);
  private readonly alerta = inject(AlertService);

  /** Solicitud resuelta por el armazón. */
  readonly solicitud = computed<SolicitudDetalle | null>(
    () => this.store.solicitud(),
  );

  /** Segmentación persistida; `null` si no hay actividades ni SNIES. */
  readonly detalle = computed<ProveedoresObjetivoDetalle | null>(
    () => this.solicitud()?.proveedores ?? null,
  );

  /** Criterios de segmentación registrados (CIIU y SNIES). */
  readonly segmentacion = computed(
    () => this.detalle()?.segmentacion ?? null,
  );

  /** Actividades económicas CIIU vinculadas a la solicitud. */
  readonly actividades = computed<readonly ActividadVinculada[]>(
    () => this.segmentacion()?.actividades ?? [],
  );

  /** true cuando la solicitud registra un núcleo básico SNIES. */
  readonly aplicaSnies = computed<boolean>(
    () => this.detalle()?.requiereIdoneidad === true,
  );

  /** Nombre o código del núcleo básico persistido. */
  readonly nucleoSnies = computed<string>(
    () => this.segmentacion()?.nucleoSnies || "No disponible",
  );

  /** Etiqueta visible del área SNIES (no persistida en el CRUD). */
  readonly areaSnies = "No disponible";

  /** Descarga simulada del registro de segmentación. */
  descargarRegistro(): void {
    this.alerta.showAlert(
      "Descarga en preparación",
      "El registro de segmentación de proveedores objetivo se generará cuando el gestor documental institucional esté conectado.",
    );
  }
}
