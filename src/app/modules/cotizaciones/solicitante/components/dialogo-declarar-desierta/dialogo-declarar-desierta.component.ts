import { Component, DestroyRef, OnInit, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, Validators } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatCheckboxChange } from "@angular/material/checkbox";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import {
  justificacionMinima,
  MIN_CARACTERES_JUSTIFICACION,
} from "src/app/shared/validators/justificacion.validator";
import { SolicitudDetalle } from "../../../models/solicitud.model";
import { SolicitudesService } from "../../../services/solicitudes.service";
import type { OrigenDialogoCancelacion } from "../dialogo-cancelar-solicitud/dialogo-cancelar-solicitud.component";

type EstadoDialogo = "cargando" | "listo" | "bloqueada" | "error" | "exito";

export interface DialogoDeclararDesiertaDatos {
  readonly solicitudId: string;
  readonly origen: OrigenDialogoCancelacion;
}

/**
 * Declaratoria de desierta (#34: En Evaluación → Desierta).
 *
 * El JD u OG la declara con justificación cuando no se alcanzó el mínimo de
 * ofertas o no hay ofertas válidas. Reutiliza los estilos del diálogo de
 * cancelación. Devuelve la solicitud actualizada al cerrar si quedó desierta.
 */
@Component({
  selector: "app-dialogo-declarar-desierta",
  templateUrl: "./dialogo-declarar-desierta.component.html",
  styleUrls: ["../dialogo-cancelar-solicitud/dialogo-cancelar-solicitud.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class DialogoDeclararDesiertaComponent implements OnInit {
  private readonly servicio = inject(SolicitudesService);
  private readonly permisos = inject(PermisosSolicitudService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef = inject(
    MatDialogRef<DialogoDeclararDesiertaComponent, SolicitudDetalle>,
  );
  readonly datos = inject<DialogoDeclararDesiertaDatos>(MAT_DIALOG_DATA);

  readonly vista = signal<EstadoDialogo>("cargando");
  readonly solicitud = signal<SolicitudDetalle | null>(null);
  readonly enviando = signal(false);
  readonly error = signal("");
  readonly aceptado = signal(false);
  readonly minimoJustificacion = MIN_CARACTERES_JUSTIFICACION;

  readonly formulario = new FormGroup({
    justificacion: new FormControl("", {
      nonNullable: true,
      validators: [
        Validators.required,
        justificacionMinima(MIN_CARACTERES_JUSTIFICACION),
      ],
    }),
  });

  ngOnInit(): void {
    this.cargarSolicitud();
  }

  get puedeConfirmar(): boolean {
    return (
      this.vista() === "listo" &&
      !this.enviando() &&
      this.formulario.valid &&
      this.aceptado()
    );
  }

  get tituloAccionVolver(): string {
    return this.datos.origen === "listado"
      ? "Volver al listado de solicitudes"
      : "Volver al detalle de la solicitud";
  }

  cargarSolicitud(): void {
    this.vista.set("cargando");
    this.error.set("");
    this.servicio
      .obtenerPorId(this.datos.solicitudId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (solicitud) => {
          this.solicitud.set(solicitud);
          if (!solicitud) {
            this.vista.set("error");
            this.error.set("La solicitud no existe o ya no está disponible.");
            return;
          }
          this.vista.set(
            this.permisos.puede("declarar-desierta", solicitud)
              ? "listo"
              : "bloqueada",
          );
        },
        error: (error: Error) => {
          this.error.set(
            error.message ||
              "No fue posible cargar la solicitud. Intente nuevamente.",
          );
          this.vista.set("error");
        },
      });
  }

  alCambiarAceptacion(evento: MatCheckboxChange): void {
    this.aceptado.set(evento.checked);
  }

  alSalirJustificacion(): void {
    this.formulario.controls.justificacion.markAsTouched();
  }

  confirmar(): void {
    if (this.enviando() || this.vista() !== "listo") {
      return;
    }
    this.formulario.markAllAsTouched();
    if (!this.formulario.valid || !this.aceptado()) {
      return;
    }

    this.error.set("");
    this.enviando.set(true);
    this.dialogRef.disableClose = true;
    this.servicio
      .declararDesierta(
        this.datos.solicitudId,
        this.formulario.controls.justificacion.value,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (solicitud) => {
          this.solicitud.set(solicitud);
          this.enviando.set(false);
          this.vista.set("exito");
        },
        error: (error: Error) => {
          this.error.set(
            error.message ||
              "No fue posible declarar desierta la solicitud. Intente nuevamente.",
          );
          this.enviando.set(false);
          this.dialogRef.disableClose = false;
        },
      });
  }

  volver(): void {
    if (this.enviando()) {
      return;
    }
    const solicitud = this.solicitud();
    this.dialogRef.close(
      solicitud?.estado === "desierta" ? solicitud : undefined,
    );
  }
}
