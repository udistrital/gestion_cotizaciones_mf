import { NgModule } from "@angular/core";
import { RouterModule, Routes } from "@angular/router";
import { APP_BASE_HREF } from "@angular/common";
import { AuthGuard } from "./core/_guards/auth.guard";

const routes: Routes = [
  {
    path: "cotizaciones",
    canActivate: [AuthGuard],
    loadChildren: () =>
      import("./modules/cotizaciones/cotizaciones.module").then(
        (m) => m.CotizacionesModule
      ),
  },
  {
    path: "",
    redirectTo: "cotizaciones",
    pathMatch: "full",
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
  providers: [{ provide: APP_BASE_HREF, useValue: "/gestion-cotizaciones" }],
})
export class AppRoutingModule {}
