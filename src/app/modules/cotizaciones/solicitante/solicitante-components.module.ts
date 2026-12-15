import { NgModule } from "@angular/core";
import { SharedModule } from "src/app/shared/shared.module";
import { DialogoCancelarSolicitudComponent } from "./components/dialogo-cancelar-solicitud/dialogo-cancelar-solicitud.component";
import { DialogoDeclararDesiertaComponent } from "./components/dialogo-declarar-desierta/dialogo-declarar-desierta.component";
import { DialogoSubsanacionComponent } from "./components/dialogo-subsanacion/dialogo-subsanacion.component";
import { TarjetaIdentidadProveedorModule } from "../components/tarjeta-identidad-proveedor/tarjeta-identidad-proveedor.module";

/** Componentes presentacionales compartidos entre S-01, S-03, S-10, S-11 y S-12. */
@NgModule({
  declarations: [
    DialogoCancelarSolicitudComponent,
    DialogoDeclararDesiertaComponent,
    DialogoSubsanacionComponent,
  ],
  imports: [SharedModule, TarjetaIdentidadProveedorModule],
  exports: [
    DialogoCancelarSolicitudComponent,
    DialogoDeclararDesiertaComponent,
    DialogoSubsanacionComponent,
    TarjetaIdentidadProveedorModule,
  ],
})
export class SolicitanteComponentsModule {}
