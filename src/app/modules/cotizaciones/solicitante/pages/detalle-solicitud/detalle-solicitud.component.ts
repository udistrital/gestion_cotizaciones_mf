import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router } from "@angular/router";
import { MatDialog } from "@angular/material/dialog";
import {
  ACCIONES_SOLICITUD,
  AccionSolicitud,
} from "src/app/core/constants/estados-solicitud.const";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { ResultadoResolverSolicitud } from "../../../resolvers/solicitud.resolver";
import {
  etiquetaUnidadEjecutora,
  SolicitudDetalle,
} from "../../../models/solicitud.model";
import {
  ResultadoGuardadoSolicitud,
  revisionSolicitud,
  versionSolicitud,
} from "../../../models/edicion-solicitud.model";
import {
  PESTANAS_DETALLE,
  PestanaDetalleMeta,
} from "./detalle-solicitud.const";
import { SolicitudDetalleStore } from "./solicitud-detalle.store";
import {
  AccionDialogoGuardado,
  DialogoGuardadoComponent,
  DialogoGuardadoDatos,
} from "./components/dialogo-guardado/dialogo-guardado.component";
import {
  DialogoCancelarSolicitudComponent,
  DialogoCancelarSolicitudDatos,
} from "../../components/dialogo-cancelar-solicitud/dialogo-cancelar-solicitud.component";
import {
  DialogoDeclararDesiertaComponent,
  DialogoDeclararDesiertaDatos,
} from "../../components/dialogo-declarar-desierta/dialogo-declarar-desierta.component";

/** Estados de vista del armazón del detalle. */
type EstadoVista = "listo" | "no-encontrada" | "error";

/**
 * Armazón del detalle de una solicitud (S-03).
 *
 * Carga la solicitud con `solicitudResolver` (una sola vez para todas las
 * pestañas), pinta el encabezado de página, la barra de las 7 pestañas y las
 * acciones según estado y rol, y deja el contenido a las pestañas hijas vía
 * `router-outlet`.
 *
 * Toda decisión por estado se resuelve en TypeScript con
 * `PermisosSolicitudService`; las plantillas de las pestañas no conocen estados.
 */
@Component({
  selector: "app-detalle-solicitud",
  templateUrl: "./detalle-solicitud.component.html",
  styleUrls: ["./detalle-solicitud.component.scss"],
  standalone: false,
  providers: [SolicitudDetalleStore],
})
export class DetalleSolicitudComponent implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permisos = inject(PermisosSolicitudService);
  private readonly alerta = inject(AlertService);
  private readonly store = inject(SolicitudDetalleStore);
  private readonly dialogo = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  /** Catálogo de pestañas que pinta la barra. */
  readonly pestanas = PESTANAS_DETALLE;

  /** Ruta de navegación (mismo formato HTML que usa S-01). */
  readonly breadcrumb =
    "<p>Gestión Proveedor › Cotizaciones › <b>Detalle de la solicitud</b></p>";

  /** Acciones del menú "Más acciones" (etiquetas, iconos, peligro). */
  readonly ACCIONES = ACCIONES_SOLICITUD;

  /** Estado de vista de la página. */
  readonly vista = signal<EstadoVista>("listo");

  /** Mensaje de error cuando `vista() === 'error'`. */
  readonly mensajeError = signal("");

  /** Solicitud resuelta; `null` = no encontrada o error. */
  readonly solicitud = computed<SolicitudDetalle | null>(() =>
    this.store.solicitud(),
  );

  /** Acciones permitidas por el estado actual de la solicitud. */
  readonly acciones = computed<readonly AccionSolicitud[]>(() => {
    const solicitud = this.store.solicitud();
    if (!solicitud) {
      return [];
    }
    // `ver-detalle` apunta a esta misma pantalla: no tiene sentido en el menú.
    return this.permisos
      .accionesPermitidas(solicitud)
      .filter((accion) => accion !== "ver-detalle");
  });

  ngOnInit(): void {
    // El resolver ya dejó el resultado en los datos de la ruta.
    const resultado = this.ruta.snapshot.data[
      "solicitud"
    ] as ResultadoResolverSolicitud;

    if (resultado.estado === "ok") {
      this.store.establecer(resultado.solicitud);
      this.abrirConfirmacionGuardado();
      return;
    }

    this.store.establecer(null);
    this.vista.set(resultado.estado === "error" ? "error" : "no-encontrada");
    if (resultado.estado === "error") {
      this.mensajeError.set(resultado.mensaje);
    }
  }

  /** Contador visible de una pestaña; `null` si no lleva badge. */
  contadorDe(pestana: PestanaDetalleMeta): number | null {
    if (!pestana.contador) {
      return null;
    }
    return this.store.solicitud()?.contadores[pestana.contador] ?? null;
  }

  /** Etiqueta legible del tipo de cotización (formato del mockup de S-03). */
  etiquetaTipo(): string {
    const solicitud = this.store.solicitud();
    if (!solicitud) {
      return "—";
    }
    switch (solicitud.tipoCotizacion) {
      case "BIEN":
        return "Bienes";
      case "SERVICIO":
        return "Servicios";
      case "BIEN_Y_SERVICIO":
        return "Bienes y servicios";
    }
  }

  /** Etiqueta legible de la unidad ejecutora. */
  etiquetaUnidad(): string {
    const solicitud = this.store.solicitud();
    return solicitud ? etiquetaUnidadEjecutora(solicitud.unidadEjecutora) : "—";
  }

  /** true si la acción se pinta como destructiva. */
  esPeligro(accion: AccionSolicitud): boolean {
    return ACCIONES_SOLICITUD[accion].peligro === true;
  }

  /** Etiqueta contextual de la acción ("Modificar" / "Solicitar modificación"). */
  etiquetaAccion(accion: AccionSolicitud): string {
    const solicitud = this.store.solicitud();
    return solicitud
      ? this.permisos.etiquetaAccion(accion, solicitud)
      : ACCIONES_SOLICITUD[accion].etiqueta;
  }

  /** Versión vigente del expediente ("" si aún no se cargó). */
  versionActual(): string {
    const solicitud = this.store.solicitud();
    return solicitud ? versionSolicitud(solicitud) : "";
  }

  /** Revisión vigente del expediente (0 si aún no se cargó). */
  revisionActual(): number {
    const solicitud = this.store.solicitud();
    return solicitud ? revisionSolicitud(solicitud) : 0;
  }

  /**
   * true si hay una modificación restringida esperando aprobación (S-08).
   *
   * El detalle sigue mostrando la versión publicada: la propuesta vive en
   * `modificacionPendiente` hasta que el Ordenador del Gasto la resuelva (O-04).
   */
  readonly tieneModificacionPendiente = computed<boolean>(
    () => !!this.store.solicitud()?.modificacionPendiente,
  );

  /**
   * true si el estado permite abrir el foro de observaciones.
   *
   * "Ver observaciones" del encabezado es la acción `foro`; su visibilidad la
   * decide `PermisosSolicitudService` según el estado (y, más adelante, el rol).
   */
  readonly puedeVerObservaciones = computed<boolean>(() => {
    const solicitud = this.store.solicitud();
    return solicitud ? this.permisos.puede("foro", solicitud) : false;
  });

  /** true si el estado permite consultar el tablero de oferentes (S-07). */
  readonly puedeVerOferentes = computed<boolean>(() => {
    const solicitud = this.store.solicitud();
    return solicitud ? this.permisos.puede("oferentes", solicitud) : false;
  });

  /** true si el usuario puede abrir el comparador de cotizaciones (S-09). */
  readonly puedeVerComparador = computed<boolean>(() => {
    const solicitud = this.store.solicitud();
    return solicitud ? this.permisos.puedeAccederComparador(solicitud) : false;
  });

  /**
   * Ejecuta una acción del menú. Las pantallas aún no implementadas avisan por
   * `AlertService` (misma estrategia que S-01).
   */
  ejecutarAccion(accion: AccionSolicitud): void {
    const meta = ACCIONES_SOLICITUD[accion];
    const solicitud = this.store.solicitud();
    if (accion === "cancelar" && solicitud) {
      const ref = this.dialogo.open<
        DialogoCancelarSolicitudComponent,
        DialogoCancelarSolicitudDatos,
        SolicitudDetalle
      >(DialogoCancelarSolicitudComponent, {
        data: { solicitudId: solicitud.id, origen: "detalle" },
        width: "38rem",
        maxWidth: "96vw",
        autoFocus: ".dialogo__cerrar",
        restoreFocus: true,
        ariaLabelledBy: "dialogo-cancelacion-titulo",
        ariaDescribedBy: "dialogo-cancelacion-descripcion",
      });
      ref
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((resultado) => {
          if (resultado?.estado === "cancelada") {
            this.store.establecer(resultado);
          }
        });
      return;
    }

    if (accion === "declarar-desierta" && solicitud) {
      this.dialogo
        .open<
          DialogoDeclararDesiertaComponent,
          DialogoDeclararDesiertaDatos,
          SolicitudDetalle
        >(DialogoDeclararDesiertaComponent, {
          data: { solicitudId: solicitud.id, origen: "detalle" },
          width: "38rem",
          maxWidth: "96vw",
          autoFocus: ".dialogo__cerrar",
          restoreFocus: true,
          ariaLabelledBy: "dialogo-desierta-titulo",
          ariaDescribedBy: "dialogo-desierta-descripcion",
        })
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((resultado) => {
          if (resultado?.estado === "desierta") {
            this.store.establecer(resultado);
          }
        });
      return;
    }

    // La ruta la resuelve la matriz: en un borrador `modificar` apunta a la
    // edición completa y en una solicitud enviada a la modificación restringida.
    const ruta = solicitud
      ? this.permisos.rutaAccion(accion, solicitud)
      : meta.ruta;
    if (ruta && solicitud) {
      const comandos = ruta
        .split("/")
        .map((segmento) => (segmento === ":id" ? solicitud.id : segmento));
      void this.router.navigate(comandos);
      return;
    }
    // TODO issue #34: destino aún no implementado (S-05…S-08).
    void this.alerta.showAlert(
      this.etiquetaAccion(accion),
      "Esta pantalla aún no está implementada. Corresponde a una fase posterior del módulo.",
    );
  }

  /**
   * Abre la confirmación de guardado que dejó la edición en el estado de la
   * navegación (S-04).
   *
   * Se limpia el estado enseguida para que el diálogo no reaparezca al recargar
   * ni al volver atrás. "Continuar editando borrador" regresa al asistente.
   */
  private abrirConfirmacionGuardado(): void {
    const solicitud = this.store.solicitud();
    const estado = window.history.state as {
      guardado?: ResultadoGuardadoSolicitud | null;
    } | null;
    const resultado = estado?.guardado;
    if (!solicitud || !resultado) {
      return;
    }

    window.history.replaceState({ ...estado, guardado: null }, "");

    this.dialogo
      .open<
        DialogoGuardadoComponent,
        DialogoGuardadoDatos,
        AccionDialogoGuardado
      >(DialogoGuardadoComponent, {
        data: { solicitudId: solicitud.id, resultado },
        autoFocus: "first-tabbable",
        restoreFocus: true,
        width: "34rem",
        maxWidth: "95vw",
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accion) => {
        if (accion === "continuar") {
          this.ejecutarAccion("modificar");
        }
      });
  }

  /** Descarga provisional del expediente (no implementada). */
  descargarPdf(): void {
    // TODO issue #34: generación del PDF institucional pendiente.
    void this.alerta.showAlert(
      "Descargar solicitud (PDF)",
      "La generación del PDF institucional aún no está implementada. Corresponde a una fase posterior del módulo.",
    );
  }

  /** Abre el comparador de cotizaciones (S-09). */
  abrirComparador(): void {
    const solicitud = this.store.solicitud();
    if (solicitud) {
      void this.router.navigate([
        "/cotizaciones",
        "solicitudes",
        solicitud.id,
        "evaluacion",
      ]);
    }
  }

  /** Vuelve al listado de solicitudes de cotización. */
  volver(): void {
    void this.router.navigate(["/cotizaciones", "solicitudes"]);
  }

  /**
   * Reintenta la carga resolviendo de nuevo la solicitud.
   *
   * Se navega a la misma ruta con un parámetro de consulta distinto: al cambiar
   * la URL, el router vuelve a ejecutar `solicitudResolver` sin tocar la
   * configuración global del router.
   */
  reintentar(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { reintento: Date.now() },
      queryParamsHandling: "merge",
    });
  }
}
