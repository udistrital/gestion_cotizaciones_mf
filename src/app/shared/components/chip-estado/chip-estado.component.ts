import { Component, Input } from "@angular/core";
import {
  ESTADOS_CHIP,
  EstadoSolicitudMeta,
} from "src/app/core/constants/estados-solicitud.const";

/**
 * Chip de estado de solicitud/cotización/oferente.
 * El color sale de los tokens `--agora-*` según `tono` definido en
 * `estados-solicitud.const.ts`; no lleva colores sueltos.
 */
@Component({
  selector: "chip-estado",
  templateUrl: "./chip-estado.component.html",
  styleUrls: ["./chip-estado.component.scss"],
  standalone: false,
})
export class ChipEstadoComponent {
  @Input({ required: true }) set estado(estado: keyof typeof ESTADOS_CHIP) {
    this.meta = ESTADOS_CHIP[estado];
  }

  /** Etiqueta real del catálogo cuando difiere del estado interno del MF. */
  @Input() etiqueta?: string | null;

  meta!: EstadoSolicitudMeta;
}
