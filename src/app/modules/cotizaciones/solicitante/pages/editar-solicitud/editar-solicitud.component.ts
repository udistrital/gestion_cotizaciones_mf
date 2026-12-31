import { Component, DestroyRef, OnInit, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router } from "@angular/router";
import { catchError, forkJoin, from, map, of, switchMap, throwError } from "rxjs";
import { AlertService } from "src/app/shared/services/alert.service";
import { UserService } from "src/app/core/services/user.service";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import type {
  ContextoEdicionSolicitud,
  DatosEdicionSolicitud,
  ResultadoGuardadoSolicitud,
} from "../../../models/edicion-solicitud.model";
import { mapearValoresEdicionMid } from "../../../models/edicion-solicitud-mid.mapper";
import { mapearSolicitudDetalleMid } from "../../../models/solicitud-cotizacion-detalle.mapper";
import {
  etiquetaUnidadEjecutora,
  SolicitudDetalle,
} from "../../../models/solicitud.model";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { ReglasEdicionSolicitudService } from "../../../services/reglas-edicion-solicitud.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";

function esIdVersionMid(id: string): boolean {
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

/** Estados de vista del armazón de edición (S-04). */
type EstadoVista =
  | "cargando"
  | "listo"
  | "no-encontrada"
  | "error"
  | "bloqueada";

/**
 * Armazón de la edición de una solicitud (S-04).
 *
 * Carga la solicitud, decide con `ReglasEdicionSolicitudService` si el estado y
 * el rol permiten modificarla y, cuando sí, monta el asistente de S-02 en modo
 * edición. Si el estado no admite cambios muestra la pantalla de bloqueo con el
 * motivo normativo, sin permitir llegar al formulario.
 *
 * El modo lo decide el estado real de la solicitud (no la ruta): entrar por
 * `/:id/editar` a una solicitud ya enviada abre la modificación restringida.
 */
@Component({
  selector: "editar-solicitud",
  templateUrl: "./editar-solicitud.component.html",
  styleUrls: ["./editar-solicitud.component.scss"],
  standalone: false,
})
export class EditarSolicitudComponent implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly solicitudes = inject(SolicitudesService);
  private readonly mid = inject(SolicitudCotizacionMidService);
  private readonly usuario = inject(UserService);
  private readonly dependencias = inject(DependenciasService);
  private readonly catalogos = inject(
    RegistroPersonaJuridicaCatalogosService,
  );
  private readonly reglas = inject(ReglasEdicionSolicitudService);
  private readonly permisos = inject(PermisosSolicitudService);
  private readonly alerta = inject(AlertService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Id de la versión que se está editando.
   *
   * Nace con el id de la ruta y se actualiza cuando se abre una modificación,
   * para que guardar y volver al detalle apunten a la versión editada.
   */
  solicitudId = this.ruta.snapshot.paramMap.get("id") ?? "";

  readonly breadcrumb =
    "<p>Gestión Proveedor › Cotizaciones › Mis Solicitudes de Cotización › <b>Modificar solicitud</b></p>";

  readonly vista = signal<EstadoVista>("cargando");

  /** Solicitud cargada (también se conserva en la pantalla de bloqueo). */
  readonly solicitud = signal<SolicitudDetalle | null>(null);

  /** Contexto que recibe el asistente reutilizado de S-02. */
  readonly contexto = signal<ContextoEdicionSolicitud | null>(null);

  readonly mensajeError = signal("");
  readonly tituloBloqueo = signal("Esta solicitud ya fue procesada");
  readonly motivoBloqueo = signal("");

  ngOnInit(): void {
    this.cargar();
  }

  /** Título visible de la cabecera según el modo habilitado. */
  get tituloPagina(): string {
    return this.contexto()?.modo === "restringida"
      ? "Solicitar modificación de la solicitud"
      : "Modificar borrador de solicitud";
  }

  /** Carga la solicitud del id de la ruta y resuelve el modo de edición habilitado. */
  cargar(): void {
    const idRuta = this.ruta.snapshot.paramMap.get("id") ?? "";
    this.vista.set("cargando");
    this.mensajeError.set("");
    this.contexto.set(null);

    if (esIdVersionMid(idRuta)) {
      this.cargarSolicitudMid(Number(idRuta));
      return;
    }

    this.solicitudes
      .obtenerPorId(idRuta)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (solicitud) => {
          if (!solicitud) {
            this.solicitud.set(null);
            this.vista.set("no-encontrada");
            return;
          }
          this.evaluar(solicitud);
        },
        error: (error: Error) => {
          this.mensajeError.set(
            error.message ||
              "No fue posible consultar la solicitud. Intente nuevamente.",
          );
          this.vista.set("error");
        },
      });
  }

  /** Carga un borrador real desde el getOne del MID con el tercero de la sesión. */
  private cargarSolicitudMid(versionId: number): void {
    from(this.usuario.getPersonaId())
      .pipe(
        switchMap((terceroId) =>
          forkJoin({
            detalle: this.mid.obtenerDetalle(versionId, terceroId),
            dependencias: this.dependencias
              .obtenerDependencias()
              .pipe(catchError(() => of([]))),
            unidades: this.catalogos
              .obtenerCatalogoParametro("UND_EJEC_COT", "COTIZACIONES")
              .pipe(catchError(() => of([]))),
          }),
        ),
        map(({ detalle, dependencias, unidades }) => {
          const solicitud = mapearSolicitudDetalleMid(detalle, {
            dependenciasPorId: new Map(
              dependencias.map((dependencia) => [
                Number(dependencia.valor),
                dependencia.etiqueta,
              ]),
            ),
          });
          const valores = mapearValoresEdicionMid(
            detalle,
            solicitud,
            unidades,
          );
          return { solicitud, valores };
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ solicitud, valores }) => this.evaluar(solicitud, valores),
        error: (error: unknown) => {
          if (
            error instanceof SolicitudCotizacionMidError &&
            error.status === 404
          ) {
            this.solicitud.set(null);
            this.vista.set("no-encontrada");
            return;
          }
          this.mensajeError.set(
            error instanceof Error
              ? error.message
              : "No fue posible consultar la solicitud. Intente nuevamente.",
          );
          this.vista.set("error");
        },
      });
  }

  /**
   * Aviso cuando la dirección no cambia tras crear la modificación.
   *
   * La modificación ya quedó creada en el MID: el editor se abre de todos
   * modos y solo se informa que la URL no se actualizó.
   */
  private avisoRutaApertura(): void {
    this.alerta.showAlert(
      "Dirección no actualizada",
      "La modificación ya fue creada, pero no pudimos cambiar la dirección de la pantalla. Puede continuar en el editor; si la cierra, vuelva al listado para encontrarla.",
    );
  }

  /** Decide si la solicitud se puede editar y en qué modo. */
  private evaluar(
    solicitud: SolicitudDetalle,
    valores?: DatosEdicionSolicitud,
  ): void {
    this.solicitud.set(solicitud);

    // La versión abierta de una modificación nace con RegistroActual=false,
    // pero sí es editable. Las históricas cerradas siguen siendo solo lectura.
    const esModificacionAbierta =
      solicitud.estado === "modificando-solicitud";
    if (solicitud.registroActual === false && !esModificacionAbierta) {
      this.tituloBloqueo.set("Versión histórica");
      this.motivoBloqueo.set(
        "Esta versión se conserva como registro de la solicitud y es de solo lectura. Para modificar la solicitud abra la versión vigente desde el detalle.",
      );
      this.vista.set("bloqueada");
      return;
    }

    if (!this.reglas.puedeEditarPorRol()) {
      this.tituloBloqueo.set("No tiene permisos para modificar");
      this.motivoBloqueo.set(
        "Su rol no pertenece al área solicitante, que es la única habilitada para modificar solicitudes de cotización.",
      );
      this.vista.set("bloqueada");
      return;
    }

    const rutaModificacion =
      this.ruta.snapshot.routeConfig?.path?.includes("solicitar-modificacion") ??
      false;
    const modo = rutaModificacion
      ? "restringida"
      : this.reglas.modoEdicion(solicitud.estado);
    if (!modo) {
      this.tituloBloqueo.set("Esta solicitud ya fue procesada");
      this.motivoBloqueo.set(this.reglas.motivoBloqueo(solicitud.estado));
      this.vista.set("bloqueada");
      return;
    }

    // Una versión que ya es la modificación abierta entra al editor sin
    // volver a llamar al MID; los demás estados de origen sí lo llaman.
    if (
      solicitud.origenMid &&
      modo === "restringida" &&
      solicitud.estado !== "borrador" &&
      solicitud.estado !== "modificando-solicitud"
    ) {
      const idMst = solicitud.solicitudId ?? solicitud.mid?.solicitudId;
      if (!idMst || !Number.isSafeInteger(idMst) || idMst <= 0) {
        this.mensajeError.set(
          "No fue posible identificar la solicitud que debe modificarse.",
        );
        this.vista.set("error");
        return;
      }

      this.vista.set("cargando");
      from(this.usuario.getPersonaId())
        .pipe(
          switchMap((usuarioId) => {
            if (
              !Number.isSafeInteger(usuarioId) ||
              usuarioId <= 0
            ) {
              return throwError(() => new Error("Usuario no disponible."));
            }
            return this.mid.modificar(idMst, {
              UsuarioCreacionId: usuarioId,
            });
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (respuesta) => {
            this.solicitudId = String(respuesta.Id);
            this.router
              .navigate(
                [
                  "cotizaciones",
                  "solicitudes",
                  String(respuesta.Id),
                  "solicitar-modificacion",
                ],
                { replaceUrl: true },
              )
              .then(
                (navego) => {
                  if (!navego) {
                    this.avisoRutaApertura();
                  }
                },
                () => this.avisoRutaApertura(),
              );
            this.cargarSolicitudMid(respuesta.Id);
          },
          error: (error: unknown) => {
            this.mensajeError.set(
              error instanceof Error
                ? error.message
                : "No fue posible iniciar la modificación. Intente nuevamente.",
            );
            this.vista.set("error");
          },
        });
      return;
    }

    const datosEdicion = valores ?? solicitud.edicion;
    if (!datosEdicion) {
      this.mensajeError.set(
        "La solicitud no tiene una versión editable disponible. Vuelva al detalle e intente de nuevo.",
      );
      this.vista.set("error");
      return;
    }

    const abrirEdicion = (solicitudVigente: SolicitudDetalle): void => {
      this.solicitud.set(solicitudVigente);
      this.contexto.set({
        solicitud: solicitudVigente,
        modo,
        valores: datosEdicion,
      });
      this.vista.set("listo");
    };

    if (modo === "restringida" && !solicitud.origenMid) {
      this.solicitudes
        .iniciarEdicionRestringida(solicitud.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (actualizada) => abrirEdicion(actualizada),
          error: (error: Error) => {
            this.mensajeError.set(
              error.message ||
                "No fue posible iniciar la modificación. Intente nuevamente.",
            );
            this.vista.set("error");
          },
        });
      return;
    }

    abrirEdicion(solicitud);
  }

  /** Navega al detalle con el resultado del guardado (lo lee el diálogo S-04). */
  alGuardar(resultado: ResultadoGuardadoSolicitud): void {
    void this.router.navigate(["cotizaciones", "solicitudes", this.solicitudId], {
      state: { guardado: resultado },
    });
  }

  /** El asistente descartó los cambios: se vuelve al detalle sin aviso. */
  alDescartar(): void {
    const contexto = this.contexto();
    if (
      contexto?.modo === "restringida" &&
      !contexto.solicitud.origenMid
    ) {
      this.solicitudes.descartarEdicionRestringida(contexto.solicitud.id);
    }
    this.volverAlDetalle();
  }

  volverAlDetalle(): void {
    void this.router.navigate(["cotizaciones", "solicitudes", this.solicitudId]);
  }

  volverAlListado(): void {
    void this.router.navigate(["cotizaciones", "solicitudes"]);
  }

  /** Etiqueta legible de la unidad ejecutora (cabecera de la pantalla bloqueada). */
  etiquetaUnidad(valor: string): string {
    return etiquetaUnidadEjecutora(valor);
  }

  /** Etiqueta visible del estado actual de la solicitud. */
  etiquetaEstado(): string {
    const solicitud = this.solicitud();
    return solicitud ? this.permisos.etiquetaEstado(solicitud.estado) : "—";
  }

  /**
   * Solicitud de excepción para estados bloqueados.
   *
   * La matriz de excepciones (RF-016) aún no existe; las modificaciones
   * radicadas se resuelven en O-04. El botón informa el estado real en vez de
   * simular un flujo inexistente.
   */
  solicitarExcepcion(): void {
    void this.alerta.showAlert(
      "Solicitud de excepción",
      "La modificación de solicitudes ya procesadas se gestiona con el Ordenador del Gasto y se habilitará con la matriz de excepciones (RF-016).",
    );
  }
}
