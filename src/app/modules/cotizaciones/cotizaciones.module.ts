import { NgModule } from "@angular/core";
import { CotizacionesRoutingModule } from "./cotizaciones-routing.module";
import {
  ObservacionesService,
  ObservacionesServiceMock,
} from "./services/observaciones.service";
import { OferentesService } from "./services/oferentes.service";
import { OferentesServiceMid } from "./services/oferentes-mid.service";
import { SolicitudesService } from "./services/solicitudes.service";
import { SolicitudesServiceMid } from "./services/solicitudes-mid.service";
import {
  EvaluacionService,
  EvaluacionServiceMock,
} from "./services/evaluacion.service";
import {
  ModificacionesService,
  ModificacionesServiceMock,
} from "./services/modificaciones.service";
import { EntradaCotizacionesComponent } from "./pages/entrada-cotizaciones/entrada-cotizaciones.component";
import { RespuestaProveedorService } from "./services/respuesta-proveedor.service";
import { RespuestaProveedorServiceMid } from "./services/respuesta-proveedor-mid.service";
import {
  ArchivosOfertaService,
  ArchivosOfertaServiceSimulado,
} from "./services/archivos-oferta.service";

/**
 * Módulo raíz del dominio de cotizaciones. Las áreas (solicitante,
 * proveedor, ordenador) se cargan de forma perezosa desde su routing.
 */
@NgModule({
  declarations: [EntradaCotizacionesComponent],
  imports: [CotizacionesRoutingModule],
  providers: [
    // El listado del solicitante sale del MID; el resto sigue simulado.
    { provide: SolicitudesService, useClass: SolicitudesServiceMid },
    // Único punto de enlace del trámite de decisión (S-11) y de la validación
    // final (O-03).
    { provide: EvaluacionService, useClass: EvaluacionServiceMock },
    // Único punto de enlace de las modificaciones por aprobar (O-04).
    {
      provide: ModificacionesService,
      useClass: ModificacionesServiceMock,
    },
    { provide: ObservacionesService, useClass: ObservacionesServiceMock },
    /*
     * Respuesta del proveedor (P-04 a P-06): las solicitudes reales registran,
     * envían, ajustan y consultan la oferta en el MID; las de ejemplo siguen
     * simuladas.
     */
    {
      provide: RespuestaProveedorService,
      useClass: RespuestaProveedorServiceMid,
    },
    /*
     * TEMPORAL: carga simulada (UUID y enlace inventados) para probar el
     * registro de la oferta en el MID. Reemplazar por la carga real al gestor
     * documental, o por ArchivosOfertaServicePendiente si aún no existe.
     */
    { provide: ArchivosOfertaService, useClass: ArchivosOfertaServiceSimulado },
    /*
     * Único punto de enlace del tablero de oferentes (S-07), el comparador
     * (S-09), el detalle del proveedor (S-10) y el resultado de la validación
     * (O-02). Vive aquí, y no en el área solicitante, porque el ordenador del
     * gasto también lo consume. El tablero y el detalle leen del MID; el resto
     * sigue simulado.
     */
    { provide: OferentesService, useClass: OferentesServiceMid },
  ],
})
export class CotizacionesModule {}
