import { Component, Input } from "@angular/core";
import { ProveedorCoincidenteMid } from "src/app/modules/cotizaciones/services/proveedores-objetivo-mid.service";

/**
 * Tarjeta presentacional de un proveedor objetivo (tarjeta 4 del paso 5).
 *
 * Solo pinta los datos del proveedor habilitado: la lógica de cruce y de
 * despliegue vive en el paso.
 */
@Component({
  selector: "tarjeta-proveedor",
  templateUrl: "./tarjeta-proveedor.component.html",
  styleUrls: ["./tarjeta-proveedor.component.scss"],
  standalone: false,
})
export class TarjetaProveedorComponent {
  /** Proveedor coincidente devuelto por el MID. */
  @Input({ required: true }) proveedor!: ProveedorCoincidenteMid;

  /** Identificadores de las actividades económicas coincidentes. */
  get actividadesEconomicas(): string {
    return this.proveedor.ActividadesEconomicas.join(", ") || "Sin actividades reportadas";
  }

  /** Identificación reportada por el MID. */
  get identificacion(): string {
    const tipo = this.proveedor.TipoDocumento?.trim();
    const numero = this.proveedor.NumeroDocumento?.trim();

    if (!tipo && !numero) {
      return "Documento no disponible";
    }

    return [tipo, numero].filter(Boolean).join(": ");
  }
}
