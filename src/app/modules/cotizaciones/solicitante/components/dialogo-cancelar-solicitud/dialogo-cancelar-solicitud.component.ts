import { Component, DestroyRef, OnInit, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, Validators } from "@angular/forms";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatCheckboxChange } from "@angular/material/checkbox";
import { from, map, switchMap } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { UserService } from "src/app/core/services/user.service";
import {
  justificacionMinima,
  MIN_CARACTERES_JUSTIFICACION,
} from "src/app/shared/validators/justificacion.validator";
import { textoPlanoDesdeHtml } from "src/app/shared/utils/texto-plano";
import { mapearSolicitudDetalleMid } from "../../../models/solicitud-cotizacion-detalle.mapper";
import { estadoSolicitudDesdeCodigoMid } from "../../../models/solicitud-cotizacion-listado.mapper";
import { SolicitudDetalle } from "../../../models/solicitud.model";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";

export type OrigenDialogoCancelacion = "listado" | "detalle";
type EstadoDialogo = "cargando" | "listo" | "bloqueada" | "error" | "exito";

export interface DialogoCancelarSolicitudDatos {
  readonly solicitudId: string;
  readonly origen: OrigenDialogoCancelacion;
}

function esIdVersionMid(id: string): boolean {
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

/** Confirmación y constancia simulada de cancelación (S-05). */
@Component({
  selector: "app-dialogo-cancelar-solicitud",
  templateUrl: "./dialogo-cancelar-solicitud.component.html",
  styleUrls: ["./dialogo-cancelar-solicitud.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class DialogoCancelarSolicitudComponent implements OnInit {
  private readonly servicio = inject(SolicitudesService);
  private readonly mid = inject(SolicitudCotizacionMidService);
  private readonly usuario = inject(UserService);
  private readonly permisos = inject(PermisosSolicitudService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef = inject(
    MatDialogRef<DialogoCancelarSolicitudComponent, SolicitudDetalle>,
  );
  readonly datos = inject<DialogoCancelarSolicitudDatos>(MAT_DIALOG_DATA);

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
    this.dialogRef
      .keydownEvents()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((evento) => {
        if (evento.key === "Escape" && this.vista() === "exito") {
          evento.preventDefault();
          evento.stopPropagation();
          this.volver();
        }
      });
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

  get usaMid(): boolean {
    return esIdVersionMid(this.datos.solicitudId);
  }

  get origenEnviado(): boolean {
    const estado = this.solicitud()?.estado;
    return (
      estado === "enviada-proveedores" ||
      estado === "enviada-con-modificaciones"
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

    if (this.usaMid) {
      this.cargarSolicitudMid();
      return;
    }

    this.servicio
      .obtenerPorId(this.datos.solicitudId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (solicitud) => {
          this.aplicarSolicitudCargada(solicitud);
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

  /** Carga el borrador real desde el getOne del MID con la visibilidad del tercero. */
  private cargarSolicitudMid(): void {
    const versionId = Number(this.datos.solicitudId);
    from(this.usuario.getPersonaId())
      .pipe(
        switchMap((terceroId) =>
          this.mid
            .obtenerDetalle(versionId, terceroId)
            .pipe(map((detalle) => mapearSolicitudDetalleMid(detalle))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (solicitud) => this.aplicarSolicitudCargada(solicitud),
        error: (error: unknown) => {
          this.error.set(
            error instanceof SolicitudCotizacionMidError
              ? error.message
              : error instanceof Error
                ? error.message
                : "No fue posible cargar la solicitud. Intente nuevamente.",
          );
          this.vista.set("error");
        },
      });
  }

  private aplicarSolicitudCargada(
    solicitud: SolicitudDetalle | null,
  ): void {
    this.solicitud.set(solicitud);
    if (!solicitud) {
      this.vista.set("error");
      this.error.set("La solicitud no existe o ya no está disponible.");
      return;
    }
    this.vista.set(
      this.permisos.puede("cancelar", solicitud) ? "listo" : "bloqueada",
    );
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
    if (this.usaMid) {
      this.confirmarCancellationMid();
      return;
    }
    this.servicio
      .cancelarSolicitud(
        this.datos.solicitudId,
        this.formulario.controls.justificacion.value,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (solicitud) => {
          this.solicitud.set(solicitud);
          this.enviando.set(false);
          this.dialogRef.disableClose = true;
          this.vista.set("exito");
        },
        error: (error: Error) => {
          this.error.set(
            error.message ||
              "No fue posible cancelar la solicitud. Intente nuevamente.",
          );
          this.enviando.set(false);
          this.dialogRef.disableClose = false;
        },
      });
  }

  /** Cancela la versión real en el MID y compone la constancia de éxito. */
  private confirmarCancellationMid(): void {
    const versionId = Number(this.datos.solicitudId);
    const justificacion = textoPlanoDesdeHtml(
      this.formulario.controls.justificacion.value,
    ).trim();
    from(this.usuario.getPersonaId())
      .pipe(
        switchMap((usuarioId) =>
          this.mid.cancelar(versionId, {
            UsuarioModificacionId: usuarioId,
            Justificacion: justificacion,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (respuestaMid) => {
          const actual = this.solicitud();
          if (actual) {
            const codigo =
              respuestaMid.Estado?.trim().toUpperCase() || "CANCELADA_COT";
            const estado = estadoSolicitudDesdeCodigoMid(codigo);
            const fecha = new Date().toLocaleString("es-CO", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            this.solicitud.set({
              ...actual,
              estado,
              estadoCatalogo: {
                codigo,
                etiqueta:
                  estado === "cancelada" ? "Cancelada" : codigo,
              },
              cancelacion: {
                estadoAnterior: actual.estado,
                justificacion,
                fecha,
                usuario: "sesion",
                autor: "Usuario autenticado",
                rol: "Solicitante (JD u OG)",
                destinatariosNotificados:
                  actual.estado === "borrador"
                    ? 0
                    : actual.contadores.proveedores,
              },
            });
          }
          this.enviando.set(false);
          this.dialogRef.disableClose = true;
          this.vista.set("exito");
        },
        error: (error: unknown) => {
          this.error.set(
            error instanceof Error
              ? error.message
              : "No fue posible cancelar la solicitud. Intente nuevamente.",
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
      solicitud?.estado === "cancelada" ? solicitud : undefined,
    );
  }
}
