import {
  Component,
  DestroyRef,
  Input,
  OnInit,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  catchError,
  concatMap,
  distinctUntilChanged,
  finalize,
  firstValueFrom,
  from,
  map,
  of,
  startWith,
  switchMap,
  tap,
  toArray,
} from "rxjs";
import {
  AbstractControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
} from "@angular/forms";
import { AlertService } from "src/app/shared/services/alert.service";
import { formatoFechaCorta } from "../../../../models/datos-generales.model";
import {
  ACTIVIDADES_CIIU,
  ActividadCiiu,
  ActividadVinculada,
  CODIGOS_AREAS_SNIES,
  NBC_SIN_IDONEIDAD,
  NUCLEOS_SNIES,
  OpcionSnies,
  ResumenSolicitudProveedores,
  etiquetaTipoNecesidad,
  exigeSnies,
  listarCodigos,
  perfilNbc,
} from "../../../../models/proveedores.model";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import {
  ProveedorCoincidenteMid,
  ProveedoresObjetivoMidService,
} from "src/app/modules/cotizaciones/services/proveedores-objetivo-mid.service";

/** Proveedores que despliega la muestra de la tarjeta 4 (mockup: 3). */
const PROVEEDORES_EN_MUESTRA = 3;

const AREAS_SNIES_ANTERIORES: Readonly<Record<string, string>> = {
  ING: "ING_ARQ_AFINES",
  CIEN: "CIENCIAS_EDUCACIÓN",
  ECON: "ECONO_ADMIN_AFINES",
  SOC: "CIENCIAS_HUMANAS",
  NAT: "MAT_NATURALES",
  SALUD: "CIENCIAS_SALUD",
};

/** Pluraliza el contador de actividades vinculadas. */
function formatoVinculadas(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? "vinculada" : "vinculadas"}`;
}

/**
 * Validador del paso 5: exige al menos una actividad económica (CIIU).
 *
 * El SNIES obligatorio no vive aquí porque depende del tipo de necesidad que
 * calcula el paso 3; el asistente lo evalúa con esa información.
 */
export function criteriosProveedores(): ValidatorFn {
  return (grupo: AbstractControl): ValidationErrors | null => {
    const lista = grupo.get("actividades")?.value;
    if (!Array.isArray(lista) || lista.length === 0) {
      return { sinActividades: true };
    }
    return null;
  };
}

/**
 * Paso 5 del asistente: "Proveedores objetivo".
 *
 * Reúne los tres estados del mockup aprobado sobre un mismo componente: la
 * segmentación de servicios (exige SNIES), la de bienes (solo CIIU) y el cruce
 * sin coincidencias. El tipo de necesidad decide si el SNIES aplica y el cruce
 * del banco de proveedores decide el estado de la tarjeta 4.
 */
@Component({
  selector: "paso-proveedores",
  templateUrl: "./paso-proveedores.component.html",
  styleUrls: ["./paso-proveedores.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class PasoProveedoresComponent implements OnInit, OnChanges {
  catalogoCiiu: readonly ActividadCiiu[] = [];

  /** Opciones del selector CIIU (lista estable para `app-search-selection`). */
  opcionesCiiuLista: readonly { codigo: string; etiqueta: string }[] = [];
  readonly areasSnies = signal<readonly OpcionSnies[]>([]);
  readonly nucleosSnies = signal<readonly OpcionSnies[]>([]);
  readonly formatoVinculadas = formatoVinculadas;

  /** Subgrupo `proveedores` del `FormGroup` raíz del asistente. */
  @Input({ required: true }) form!: FormGroup;

  /** Resumen de solo lectura que alimenta la tarjeta 1. */
  @Input() resumen: ResumenSolicitudProveedores | null = null;

  /** Identificador interno de la solicitud en el MID. */
  @Input() solicitudId: number | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private readonly alerta = inject(AlertService);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly proveedoresMid = inject(ProveedoresObjetivoMidService);

  /** Última solicitud cuya lista de actividades se consultó en el MID. */
  private solicitudIdConsultada: number | null = null;

  /** Solicitud que tiene una sincronización en curso. */
  private solicitudSincronizandoId: number | null = null;

  /** Indica que hubo cambios durante la sincronización y debe repetirse. */
  private sincronizacionPendiente = false;

  /** Solicitud cuyos núcleos SNIES remotos ya se consultaron. */
  private nucleosCargadosParaSolicitud: number | null = null;

  /** Núcleos SNIES remotos activos (ids de asociación en el CRUD). */
  private readonly nucleosRemotos = signal<readonly number[]>([]);

  /** Cola serializada de sincronización de SNIES. */
  private sniesPendiente = false;
  private sniesSincronizando = false;
  private sniesPromesa: Promise<boolean> = Promise.resolve(true);
  private ultimoSniesOk = true;

  /** Actividades económicas vinculadas (tabla de la tarjeta 2). */
  readonly actividades = signal<readonly ActividadVinculada[]>([]);

  /** Indica si se está generando el archivo Excel de proveedores. */
  readonly descargandoArchivo = signal(false);

  /** Proveedores reales devueltos por el MID. */
  readonly proveedoresReales = signal<readonly ProveedorCoincidenteMid[]>([]);

  /** Código CIIU elegido para vincular a la solicitud. */
  readonly actividadSeleccionada = signal("");

  /** true cuando la muestra de proveedores está desplegada. */
  readonly mostrarProveedores = signal(false);

  /** Dispara el recálculo cuando cambian los selectores del SNIES. */
  private readonly marcas = signal(0);

  ngOnChanges(changes: SimpleChanges): void {
    const cambioSolicitud = changes["solicitudId"];

    if (!cambioSolicitud) {
      return;
    }

    const solicitudAnterior = cambioSolicitud.previousValue as number | null;
    const solicitudActual = cambioSolicitud.currentValue as number | null;

    if (
      solicitudAnterior !== null &&
      solicitudAnterior !== undefined &&
      solicitudAnterior !== solicitudActual
    ) {
      this.actividades.set([]);
      this.sincronizarLista();
      this.proveedoresReales.set([]);
      this.mostrarProveedores.set(false);
      this.solicitudIdConsultada = null;
    }

    this.cargarActividadesRemotasSiDisponibles();
    this.cargarNucleosRemotosSiDisponibles();
  }

  ngOnInit(): void {
    this.catalogos
      .obtenerCatalogoParametro("CIIU")
      .pipe(
        map((opciones) =>
          opciones.map((opcion) => {
            if (!opcion.codigo) {
              throw new Error(
                `El parámetro CIIU con Id ${opcion.id} no contiene CodigoAbreviacion.`,
              );
            }
            const existente = ACTIVIDADES_CIIU.find(
              (actividad) => actividad.codigo === opcion.codigo,
            );
            return {
              parametroId: opcion.id,
              codigo: opcion.codigo,
              descripcion: opcion.descripcion || opcion.nombre,
              clase: existente?.clase ?? "CIIU",
            };
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (opciones) => {
          this.catalogoCiiu = opciones;
          this.opcionesCiiuLista = opciones.map((actividad) => ({
            codigo: actividad.codigo,
            etiqueta: `${actividad.codigo} - ${actividad.descripcion}`,
          }));
          this.cargarActividadesRemotasSiDisponibles();
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar el catálogo CIIU.",
          );
        },
      });

    this.catalogos
      .obtenerTiposParametroPorArea("SNIES", CODIGOS_AREAS_SNIES)
      .pipe(
        map((opciones) => {
          const porCodigo = new Map<
            string,
            (typeof opciones)[number]
          >();
          for (const opcion of opciones) {
            if (typeof opcion.codigo === "string") {
              porCodigo.set(opcion.codigo, opcion);
            }
          }
          const faltantes = CODIGOS_AREAS_SNIES.filter(
            (codigo) => !porCodigo.has(codigo),
          );
          if (faltantes.length > 0) {
            throw new Error(
              `No se encontraron tipos de parámetro SNIES: ${faltantes.join(", ")}.`,
            );
          }
          return CODIGOS_AREAS_SNIES.map((codigo) => {
            const opcion = porCodigo.get(codigo);
            if (!opcion) {
              throw new Error(
                `No se encontró el tipo de parámetro SNIES "${codigo}".`,
              );
            }
            return {
              valor: codigo,
              etiqueta: opcion.nombre,
              icono: "school",
            };
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (opciones) => {
          this.areasSnies.set(opciones);
          this.cargarNucleosSnies();
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las áreas de conocimiento SNIES.",
          );
        },
      });

    const guardadas = this.controlOpcional("actividades")?.value;
    if (Array.isArray(guardadas) && guardadas.length > 0) {
      this.actividades.set(guardadas as readonly ActividadVinculada[]);
    }

    for (const nombre of ["areaSnies", "nucleoSnies"]) {
      this.controlOpcional(nombre)
        ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          this.mostrarProveedores.set(false);
          this.marcas.update((cantidad) => cantidad + 1);
          if (nombre === "nucleoSnies") {
            this.programarSincronizacionSnies();
          }
        });
    }

    this.cargarNucleosRemotosSiDisponibles();
  }

  /**
   * Consulta las actividades persistidas cuando ya están disponibles
   * tanto el identificador de la solicitud como el catálogo CIIU.
   */
  private cargarActividadesRemotasSiDisponibles(): void {
    const solicitudId = this.solicitudId;

    if (!solicitudId || !Number.isSafeInteger(solicitudId) || solicitudId <= 0) {
      this.solicitudIdConsultada = null;
      return;
    }

    if (this.catalogoCiiu.length === 0) {
      return;
    }

    // Una sola sincronización activa. Los cambios posteriores se procesan
    // en una segunda pasada cuando termine la operación actual.
    if (this.solicitudSincronizandoId !== null) {
      this.sincronizacionPendiente = true;
      return;
    }

    if (this.solicitudIdConsultada === solicitudId) {
      return;
    }

    this.solicitudSincronizandoId = solicitudId;
    this.sincronizacionPendiente = false;
    this.solicitudIdConsultada = solicitudId;

    this.proveedoresMid
      .listarActividades(solicitudId)
      .pipe(
        switchMap((registros) => {
          if (this.solicitudId !== solicitudId) {
            return of({
              actividadesRemotas: [] as ActividadVinculada[],
              confirmadas: [] as ActividadVinculada[],
              idsNoEncontrados: [] as number[],
            });
          }

          const actividadesRemotas: ActividadVinculada[] = [];
          const idsRemotos = new Set<number>();
          const idsNoEncontrados: number[] = [];

          for (const registro of registros) {
            idsRemotos.add(registro.ActividadEconomicaId);

            const actividad = this.catalogoCiiu.find(
              (opcion) => opcion.parametroId === registro.ActividadEconomicaId,
            );

            if (!actividad) {
              idsNoEncontrados.push(registro.ActividadEconomicaId);
              continue;
            }

            actividadesRemotas.push({
              ...actividad,
              id: `mid-${registro.Id}`,
              idRemoto: registro.Id,
            });
          }

          const actividadesLocales = this.actividades().filter(
            (actividad) => actividad.idRemoto === undefined,
          );

          const pendientes = actividadesLocales.filter(
            (actividad) =>
              actividad.parametroId !== undefined &&
              !idsRemotos.has(actividad.parametroId),
          );

          return from(pendientes).pipe(
            concatMap((actividad) =>
              this.proveedoresMid
                .registrarActividad(solicitudId, actividad.parametroId!)
                .pipe(
                  map((registro) => ({ actividad, registro })),
                  catchError(() => of({ actividad, registro: null })),
                ),
            ),
            toArray(),
            map((resultados) => {
              const confirmadas: ActividadVinculada[] = [];

              for (const resultado of resultados) {
                if (resultado.registro === null) {
                  continue;
                }

                confirmadas.push({
                  ...resultado.actividad,
                  id: `mid-${resultado.registro.Id}`,
                  idRemoto: resultado.registro.Id,
                });
              }

              return {
                actividadesRemotas,
                confirmadas,
                idsNoEncontrados,
              };
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.solicitudSincronizandoId = null;

          const repetir = this.sincronizacionPendiente;
          this.sincronizacionPendiente = false;

          if (repetir && !this.destroyRef.destroyed) {
            this.solicitudIdConsultada = null;
            this.cargarActividadesRemotasSiDisponibles();
          }
        }),
      )
      .subscribe({
        next: (resultado) => {
          if (this.solicitudId !== solicitudId) {
            return;
          }

          const idsPersistidos = new Set<number>();

          for (const actividad of resultado.actividadesRemotas) {
            if (actividad.parametroId !== undefined) {
              idsPersistidos.add(actividad.parametroId);
            }
          }

          for (const actividad of resultado.confirmadas) {
            if (actividad.parametroId !== undefined) {
              idsPersistidos.add(actividad.parametroId);
            }
          }

          // Lee el estado actual, no una copia anterior a las peticiones.
          // Así conserva las actividades agregadas mientras se sincronizaba.
          const localesPendientes = this.actividades().filter(
            (actividad) =>
              actividad.idRemoto === undefined &&
              (actividad.parametroId === undefined ||
                !idsPersistidos.has(actividad.parametroId)),
          );

          this.actividades.set([
            ...resultado.actividadesRemotas,
            ...resultado.confirmadas,
            ...localesPendientes,
          ]);

          this.sincronizarLista();
          this.cargarProveedoresRemotos(solicitudId);

          const cantidadFallidas = localesPendientes.filter(
            (actividad) => actividad.parametroId !== undefined,
          ).length;

          if (cantidadFallidas > 0) {
            this.alerta.showAlert(
              "Sincronización incompleta",
              `${cantidadFallidas} actividad(es) permanecen en el borrador porque MID no confirmó su registro. Puedes intentarlo nuevamente.`,
            );
          }

          if (resultado.idsNoEncontrados.length > 0) {
            this.alerta.showAlert(
              "Actividades no disponibles",
              `No se encontraron en el catálogo CIIU los identificadores: ${resultado.idsNoEncontrados.join(", ")}.`,
            );
          }
        },
        error: () => {
          if (this.solicitudId === solicitudId) {
            this.solicitudIdConsultada = null;
            this.alerta.showAlert(
              "Actividades no disponibles",
              "No fue posible recuperar las actividades económicas registradas en la solicitud.",
            );
          }
        },
      });
  }

  /** Consulta al MID los proveedores coincidentes de la solicitud. */
  private cargarProveedoresRemotos(solicitudId: number): void {
    this.proveedoresReales.set([]);

    this.proveedoresMid
      .buscarProveedores(solicitudId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (proveedores) => {
          if (this.solicitudId !== solicitudId) {
            return;
          }

          this.proveedoresReales.set(proveedores);
          this.marcas.update((cantidad) => cantidad + 1);
        },
        error: () => {
          if (this.solicitudId === solicitudId) {
            this.proveedoresReales.set([]);
            this.alerta.showAlert(
              "Búsqueda no disponible",
              "No fue posible consultar los proveedores coincidentes en el MID.",
            );
          }
        },
      });
  }

  private cargarNucleosSnies(): void {
    const controlArea = this.controlOpcional("areaSnies");
    if (!controlArea) {
        return;
    }

    const areaGuardada = String(controlArea.value ?? "");
    const areaMigrada = AREAS_SNIES_ANTERIORES[areaGuardada] ?? areaGuardada;
    if (this.areasSnies().some((area) => area.valor === areaMigrada)) {
        if (areaMigrada !== areaGuardada) {
          controlArea.setValue(areaMigrada, { emitEvent: false });
        }
    } else if (areaGuardada) {
        controlArea.setValue("", { emitEvent: false });
        this.controlOpcional("nucleoSnies")?.setValue("", {
          emitEvent: false,
        });
    }

    let primeraSeleccion = true;
    controlArea.valueChanges
        .pipe(
          startWith(controlArea.value),
          distinctUntilChanged(),
          tap(() => {
            this.nucleosSnies.set([]);
            if (!primeraSeleccion) {
              this.controlOpcional("nucleoSnies")?.setValue("", {
                emitEvent: false,
              });
            }
            primeraSeleccion = false;
          }),
          switchMap((valor: unknown) => {
            const area = this.areasSnies().find(
              (opcion) => opcion.valor === String(valor ?? ""),
            );
            if (!area) {
              return of([]);
            }
            return this.catalogos
              .obtenerCatalogoParametro(area.valor, "SNIES")
              .pipe(
                map((opciones) =>
                  opciones.map((opcion) => {
                    if (!opcion.codigo) {
                      throw new Error(
                        `El núcleo SNIES con Id ${opcion.id} no contiene CodigoAbreviacion.`,
                      );
                    }
                    const existente = NUCLEOS_SNIES.find(
                      (nucleo) => nucleo.valor === opcion.codigo,
                    );
                    return {
                      valor: opcion.codigo,
                      etiqueta: opcion.nombre,
                      icono: existente?.icono ?? "school",
                      parametroId: opcion.id,
                    };
                  }),
                ),
              );
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (opciones) => {
            this.nucleosSnies.set(opciones);
            const controlNucleo = this.controlOpcional("nucleoSnies");
            if (
              controlNucleo?.value &&
              !opciones.some(
                (opcion) => opcion.valor === controlNucleo.value,
              )
            ) {
              controlNucleo.setValue("", { emitEvent: false });
            }
            this.cargarNucleosRemotosSiDisponibles();
          },
          error: () => {
            this.alerta.showAlert(
              "Catálogo no disponible",
              "No fue posible cargar los núcleos básicos de conocimiento para el área seleccionada.",
            );
          },
        });
  }

  /**
   * Consulta los núcleos SNIES ya persistidos de la solicitud para conocer el
   * estado real antes de sincronizar cambios del formulario.
   */
  private cargarNucleosRemotosSiDisponibles(): void {
    const solicitudId = this.solicitudId;
    if (
      !solicitudId ||
      !Number.isSafeInteger(solicitudId) ||
      solicitudId <= 0 ||
      this.nucleosCargadosParaSolicitud === solicitudId
    ) {
      return;
    }
    this.nucleosCargadosParaSolicitud = solicitudId;

    this.proveedoresMid
      .listarNucleos(solicitudId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (nucleos) => {
          if (this.solicitudId !== solicitudId) {
            return;
          }
          const activos = nucleos.filter((n) => n.Activo && n.Id > 0);
          this.nucleosRemotos.set(activos.map((n) => n.Id));

          const controlNucleo = this.controlOpcional("nucleoSnies");
          if (controlNucleo && !String(controlNucleo.value ?? "")) {
            const remoto = activos[0];
            const opcion = remoto
              ? this.nucleosSnies().find(
                  (o) => o.parametroId === remoto.NucleoBasicoId,
                )
              : undefined;
            if (opcion) {
              controlNucleo.setValue(opcion.valor, { emitEvent: false });
              this.sincronizarLista();
            }
          }
        },
        error: () => {
          // La lectura remota es best-effort; una escritura posterior reintenta.
          this.nucleosCargadosParaSolicitud = null;
        },
      });
  }

  /**
   * Garantiza que el núcleo SNIES seleccionado en el formulario quede
   * persistido (o retirado) en el MID. La consumen el asistente al navegar y
   * la propia vista cuando cambia la selección.
   */
  asegurarSniesSincronizado(): Promise<boolean> {
    if (
      !this.solicitudId ||
      !Number.isSafeInteger(this.solicitudId) ||
      this.solicitudId <= 0
    ) {
      return Promise.resolve(true);
    }
    this.programarSincronizacionSnies();
    return this.sniesPromesa;
  }

  private programarSincronizacionSnies(): void {
    if (
      !this.solicitudId ||
      !Number.isSafeInteger(this.solicitudId) ||
      this.solicitudId <= 0
    ) {
      return;
    }
    this.sniesPendiente = true;
    if (!this.sniesSincronizando) {
      this.sniesPromesa = this.ejecutarSincronizacionSnies();
    }
  }

  private async ejecutarSincronizacionSnies(): Promise<boolean> {
    this.sniesSincronizando = true;
    let ok = true;
    try {
      do {
        this.sniesPendiente = false;
        ok = await this.sincronizarSniesUnaVez();
        if (!ok) {
          break;
        }
      } while (this.sniesPendiente);
    } finally {
      this.sniesSincronizando = false;
      this.sniesPendiente = false;
    }
    this.ultimoSniesOk = ok;
    return ok;
  }

  private async sincronizarSniesUnaVez(): Promise<boolean> {
    const solicitudId = this.solicitudId;
    if (!solicitudId || solicitudId <= 0) {
      return true;
    }
    const codigo = String(this.controlOpcional("nucleoSnies")?.value ?? "");
    const opcion = this.nucleosSnies().find((o) => o.valor === codigo);
    const deseado =
      this.sniesAplica && opcion?.parametroId && opcion.parametroId > 0
        ? opcion.parametroId
        : null;

    try {
      const remotos = await firstValueFrom(
        this.proveedoresMid.listarNucleos(solicitudId),
      );
      const activos = remotos.filter((n) => n.Activo && n.Id > 0);

      if (deseado === null) {
        for (const remoto of activos) {
          await firstValueFrom(
            this.proveedoresMid.eliminarNucleo(solicitudId, remoto.Id),
          );
        }
      } else {
        const coincidencias = activos.filter(
          (n) => n.NucleoBasicoId === deseado,
        );
        for (const sobrante of activos.filter(
          (n) => n.NucleoBasicoId !== deseado,
        )) {
          await firstValueFrom(
            this.proveedoresMid.eliminarNucleo(solicitudId, sobrante.Id),
          );
        }
        if (coincidencias.length === 0) {
          await firstValueFrom(
            this.proveedoresMid.registrarNucleo(solicitudId, deseado),
          );
        }
      }
      const actualizados = await firstValueFrom(
        this.proveedoresMid.listarNucleos(solicitudId),
      );
      this.nucleosRemotos.set(
        actualizados.filter((n) => n.Activo).map((n) => n.Id),
      );
      return true;
    } catch (error) {
      const mensaje =
        error instanceof Error
          ? error.message
          : "No fue posible guardar el núcleo básico de conocimiento.";
      this.alerta.showAlert("Sincronización SNIES", mensaje);
      this.nucleosCargadosParaSolicitud = null;
      return false;
    }
  }

  // ── Estado derivado ──────────────────────────────────────────────────────

  /** Tipo de necesidad calculado en el paso 3 ("bienes" por defecto). */
  get tipoNecesidad(): "bienes" | "servicios" | "mixta" {
    return this.resumen?.tipoNecesidad ?? "bienes";
  }

  /** true cuando la solicitud exige idoneidad técnica certificada (SNIES). */
  get sniesAplica(): boolean {
    return exigeSnies(this.tipoNecesidad);
  }

  /** Etiqueta del tipo de necesidad para la cabecera de la tarjeta 1. */
  get etiquetaNecesidad(): string {
    return etiquetaTipoNecesidad(this.tipoNecesidad);
  }

  /** Códigos CIIU vinculados ("6201, 6202, 6209"). */
  get codigosVinculados(): string {
    return listarCodigos(this.actividades());
  }

  /** Proveedores coincidentes consultados al MID. */
  readonly proveedores = computed<readonly ProveedorCoincidenteMid[]>(() => {
    this.marcas();
    return this.proveedoresReales();
  });

  /** Muestra acotada que despliega la tarjeta 4. */
  readonly muestraProveedores = computed(() =>
    this.proveedores().slice(0, PROVEEDORES_EN_MUESTRA),
  );

  /** true cuando el cruce no devolvió coincidencias. */
  readonly sinCoincidencias = computed(() => this.proveedores().length === 0);

  /** Perfil técnico inferido del NBC elegido. */
  readonly perfil = computed(() => {
    this.marcas();
    return perfilNbc(String(this.controlOpcional("nucleoSnies")?.value ?? ""));
  });

  /** Fecha de apertura ya formateada (o guion cuando falta). */
  get fechaAperturaTexto(): string {
    return this.resumen?.fechaApertura
      ? formatoFechaCorta(this.resumen.fechaApertura)
      : "—";
  }

  /** Fecha de cierre ya formateada (o guion cuando falta). */
  get fechaCierreTexto(): string {
    return this.resumen?.fechaCierre
      ? formatoFechaCorta(this.resumen.fechaCierre)
      : "—";
  }

  /** Registra el código elegido en el selector de actividades. */
  seleccionarActividad(codigo: string): void {
    this.actividadSeleccionada.set(codigo);
  }

  // ── Acciones de la tarjeta 2 (CIIU) ──────────────────────────────────────

  /** Vincula la actividad seleccionada del catálogo CIIU. */
  agregarActividad(): void {
    const codigo = this.actividadSeleccionada();
    if (!codigo) {
      return;
    }

    const objetivo = this.catalogoCiiu.find(
      (actividad) => actividad.codigo === codigo,
    );

    if (!objetivo) {
      this.alerta.showAlert(
        "Actividad no encontrada",
        "No se halló la actividad CIIU seleccionada. Verifique el catálogo DANE (Revisión 4 A.C.).",
      );
      return;
    }

    const solicitudId = this.solicitudId;
    const existente = this.actividades().find(
      (actividad) => actividad.codigo === objetivo.codigo,
    );

    if (existente) {
      // Permite reintentar la sincronización de una actividad local pendiente.
      if (
        solicitudId &&
        existente.idRemoto === undefined &&
        this.solicitudIdConsultada === solicitudId
      ) {
        this.solicitudIdConsultada = null;
        this.cargarActividadesRemotasSiDisponibles();
      }

      this.alerta.showAlert(
        "Actividad ya vinculada",
        existente.idRemoto === undefined && solicitudId
          ? "La actividad permanece en el borrador. Se verificará nuevamente su sincronización con el MID."
          : `El código CIIU ${objetivo.codigo} ya hace parte de la segmentación de la solicitud.`,
      );
      return;
    }

    if (
      solicitudId &&
      (!objetivo.parametroId ||
        !Number.isSafeInteger(objetivo.parametroId) ||
        objetivo.parametroId <= 0)
    ) {
      this.alerta.showAlert(
        "Actividad no disponible",
        "No se encontró un identificador válido del parámetro CIIU requerido para registrar la actividad.",
      );
      return;
    }

    // La actividad se conserva primero en el formulario. Si existe solicitud,
    // el método centralizado se encarga de persistirla y confirmar el resultado.
    this.actividades.update((lista) => [
      ...lista,
      { ...objetivo, id: `${objetivo.codigo}-${Date.now()}` },
    ]);
    this.sincronizarLista();
    this.actividadSeleccionada.set("");

    if (solicitudId) {
      this.solicitudIdConsultada = null;
      this.cargarActividadesRemotasSiDisponibles();
    }
  }

  /** Quita una actividad local; las persistidas requieren eliminación en el MID. */
  eliminarActividad(id: string): void {
    const actividad = this.actividades().find((item) => item.id === id);

    if (!actividad) {
      return;
    }

    if (actividad.idRemoto) {
      this.alerta.showAlert(
        "Actividad registrada en la solicitud",
        "Esta actividad ya está guardada en el MID. No se puede eliminar desde la interfaz porque el servicio todavía no ofrece esa operación.",
      );
      return;
    }

    this.actividades.update((lista) =>
      lista.filter((item) => item.id !== id),
    );
    this.sincronizarLista();
  }

  /** Genera y descarga el Excel de proveedores coincidentes desde el MID. */
  descargarArchivoProveedores(): void {
    const solicitudId = this.solicitudId;

    if (
      !solicitudId ||
      !Number.isSafeInteger(solicitudId) ||
      solicitudId <= 0 ||
      this.proveedores().length === 0 ||
      this.descargandoArchivo()
    ) {
      return;
    }

    this.descargandoArchivo.set(true);

    this.proveedoresMid
      .descargarArchivoProveedores(solicitudId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (archivo) => {
          if (this.solicitudId !== solicitudId) {
            this.descargandoArchivo.set(false);
            return;
          }

          try {
            const binario = atob(archivo.contenidoBase64);
            const bytes = Uint8Array.from(
              binario,
              (caracter) => caracter.charCodeAt(0),
            );
            const blob = new Blob([bytes], { type: archivo.tipoArchivo });
            const url = URL.createObjectURL(blob);
            const enlace = document.createElement("a");

            enlace.href = url;
            enlace.download = archivo.nombreArchivo;
            document.body.appendChild(enlace);
            enlace.click();
            enlace.remove();
            URL.revokeObjectURL(url);

            this.alerta.showAlert(
              "Archivo generado",
              "El Excel de proveedores coincidentes se descargó correctamente.",
            );
          } catch {
            this.alerta.showAlert(
              "Error al descargar",
              "El archivo fue recibido, pero no fue posible procesar su contenido.",
            );
          } finally {
            this.descargandoArchivo.set(false);
          }
        },
        error: () => {
          this.descargandoArchivo.set(false);

          if (this.solicitudId === solicitudId) {
            this.alerta.showAlert(
              "Error al generar el archivo",
              "No fue posible generar o descargar el Excel de proveedores coincidentes.",
            );
          }
        },
      });
  }

  /** Alterna la visibilidad de la muestra de proveedores. */
  alternarProveedores(): void {
    this.mostrarProveedores.update((visible) => !visible);
  }

  // ── Acciones de la barra contextual (estado sin coincidencias) ────────────

  /** Restablece los filtros sin descartar actividades persistidas en el MID. */
  restablecerFiltros(): void {
    this.actividades.update((lista) =>
      lista.filter((actividad) => actividad.idRemoto !== undefined),
    );
    this.actividadSeleccionada.set("");
    this.controlOpcional("areaSnies")?.setValue("");
    this.controlOpcional("nucleoSnies")?.setValue("");
    this.mostrarProveedores.set(false);
    this.sincronizarLista();
    this.marcas.update((cantidad) => cantidad + 1);
  }

  /** Aplica el perfil general (sin idoneidad técnica certificada). */
  usarPerfilGeneral(): void {
    if (!this.sniesAplica) {
      return;
    }
    this.controlOpcional("areaSnies")?.setValue("SIN");
    this.controlOpcional("nucleoSnies")?.setValue(NBC_SIN_IDONEIDAD);
    this.mostrarProveedores.set(false);
    this.marcas.update((cantidad) => cantidad + 1);
  }

  // ── Apoyo ────────────────────────────────────────────────────────────────

  /**
   * Escribe la lista de actividades en el control `actividades` del formulario.
   *
   * Se guarda como un arreglo plano (no `FormArray`) para que el borrador
   * pueda restaurarlo con un simple `patchValue`.
   */
  private sincronizarLista(): void {
    this.controlOpcional("actividades")?.setValue([...this.actividades()]);
  }

  private controlOpcional(nombre: string): AbstractControl | null {
    return this.form.get(nombre);
  }
}
