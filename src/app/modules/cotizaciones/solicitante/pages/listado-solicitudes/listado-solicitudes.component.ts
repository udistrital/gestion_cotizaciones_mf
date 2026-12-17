import { Component, DestroyRef, OnInit, computed, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { MatDialog } from "@angular/material/dialog";
import { Observable, Subscription, catchError, forkJoin, from, map, of } from "rxjs";
import {
  ACCIONES_SOLICITUD,
  AccionSolicitud,
} from "src/app/core/constants/estados-solicitud.const";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { ROLES_CREACION_SOLICITUD, ROLES_SOLICITANTE } from "src/app/core/constants/roles.const";
import { ACCIONES_SOLICITUD_POR_ROL_Y_ESTADO } from "src/app/core/constants/acciones-por-rol-y-estado.const";
import { CampoFiltro } from "src/app/shared/components/listado-filtros/listado-filtros.component";
import { AlertService } from "src/app/shared/services/alert.service";
import {
  etiquetaTipoCotizacion,
  etiquetaUnidadEjecutora,
  FiltroSolicitudes,
  Solicitud,
  SolicitudDetalle,
  VIGENCIAS,
} from "../../../models/solicitud.model";
import {
  CatalogosListadoMid,
  estadoSolicitudDesdeCodigoMid,
  mapearSolicitudListadoMid,
} from "../../../models/solicitud-cotizacion-listado.mapper";
import { SolicitudCotizacionListadoFiltros } from "../../../models/solicitud-cotizacion-mid.model";
import { versionSolicitud } from "../../../models/edicion-solicitud.model";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import {
  DialogoCancelarSolicitudComponent,
  DialogoCancelarSolicitudDatos,
} from "../../components/dialogo-cancelar-solicitud/dialogo-cancelar-solicitud.component";

type EstadoVista = "cargando" | "listo" | "error";

/** Códigos del catálogo TIP_NEC_COT que entiende el filtro del MID. */
const CODIGOS_TIPO_MID = new Set(["BIEN", "SERVICIO", "BIENES_SERVICIOS"]);

@Component({
  selector: "app-listado-solicitudes",
  templateUrl: "./listado-solicitudes.component.html",
  styleUrls: ["./listado-solicitudes.component.scss"],
  standalone: false,
})
export class ListadoSolicitudesComponent implements OnInit {
  constructor(
    private readonly servicio: SolicitudesService,
    private readonly mid: SolicitudCotizacionMidService,
    private readonly usuario: UserService,
    private readonly catalogos: RegistroPersonaJuridicaCatalogosService,
    private readonly dependenciasService: DependenciasService,
    private readonly permisos: PermisosSolicitudService,
    private readonly rol: RolService,
    private readonly router: Router,
    private readonly alerta: AlertService,
    private readonly destroyRef: DestroyRef,
    private readonly dialogo: MatDialog,
  ) {}

  /** Acceso a la matriz desde la plantilla (etiquetas, iconos, peligro). */
  readonly ACCIONES = ACCIONES_SOLICITUD;

  /**
   * La columna de acciones solo aparece si algún rol del usuario tiene algo
   * que ofrecer en la matriz rol+estado.
   */
  readonly hayColumnaAcciones = computed(() =>
    this.rol.mostrarAcciones(ACCIONES_SOLICITUD_POR_ROL_Y_ESTADO),
  );

  /** Crear solicitudes: roles declarados en `environment.ROLES_CREACION`. */
  readonly puedeCrearSolicitud = computed(() =>
    this.rol.permisoCreacion(ROLES_CREACION_SOLICITUD),
  );

  /** Entrada al área de estudios de mercado (S-13). */
  readonly puedeVerEstudios = computed(() =>
    this.rol.tieneAlgunRol(ROLES_SOLICITANTE),
  );

  readonly breadcrumb =
    "<p>Gestión Proveedor › Cotizaciones › <b>Mis Solicitudes de Cotización</b></p>";

  camposFiltro: readonly CampoFiltro[] = [
    {
      clave: "vigencia",
      etiqueta: "Vigencia",
      tipo: "select",
      opciones: VIGENCIAS,
      requerido: true,
    },
    {
      clave: "unidadEjecutora",
      etiqueta: "Unidad ejecutora",
      tipo: "select",
      opciones: [{ valor: "", etiqueta: "Todas las unidades" }],
    },
    {
      clave: "estado",
      etiqueta: "Estado",
      tipo: "select",
      opciones: [{ valor: "", etiqueta: "Todos los estados" }],
    },
    {
      clave: "tipoCotizacion",
      etiqueta: "Tipo de cotización",
      tipo: "select",
      opciones: [{ valor: "", etiqueta: "Todos los tipos" }],
    },
    {
      clave: "busqueda",
      etiqueta: "Buscar por título",
      tipo: "texto",
      placeholder: "Ej. equipos de red",
    },
  ];

  /** Anchos aproximados de las columnas reales, para el esqueleto de carga. */
  readonly columnasEsqueleto: readonly number[] = [
    150, 70, 160, 280, 100, 100, 180, 130, 120, 56,
  ];

  vista = signal<EstadoVista>("cargando");
  solicitudes: readonly Solicitud[] = [];
  total = 0;
  pagina = 0;
  porPagina = 10;
  criterios: Partial<FiltroSolicitudes> = { vigencia: "2026" };
  ordenNumero: "asc" | "desc" = "desc";
  mensajeError = "";

  /** Id de la fila cuyo menú de acciones está abierto (resalta su botón). */
  filaMenuAbierto: string | null = null;

  /** Opciones del selector "Mostrar N por página" del pie del listado. */
  readonly opcionesPorPagina: readonly number[] = [10, 25, 50];
  private cargaActual?: Subscription;
  private terceroId: number | null = null;

  /** Mapas reales de catálogo para las opciones de filtro y las etiquetas de fila. */
  private readonly unidadesPorId = new Map<number, string>();
  private readonly unidadesCodigoPorId = new Map<number, string>();
  private readonly dependenciasPorId = new Map<number, string>();
  private readonly estadosPorId = new Map<
    number,
    { readonly codigo?: string; readonly nombre: string }
  >();
  private readonly tiposPorId = new Map<number, string>();

  ngOnInit(): void {
    this.inicializar();
  }

  private inicializar(): void {
    this.cargaActual?.unsubscribe();
    this.vista.set("cargando");
    this.mensajeError = "";
    this.terceroId = null;

    forkJoin({
      catalogos: this.cargarCatalogosFiltro(),
      terceroId: from(this.usuario.getPersonaId()),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ terceroId }) => {
          if (
            typeof terceroId !== "number" ||
            !Number.isSafeInteger(terceroId) ||
            terceroId <= 0
          ) {
            this.mostrarErrorUsuario();
            return;
          }
          this.terceroId = terceroId;
          this.cargar();
        },
        error: () => this.mostrarErrorUsuario(),
      });
  }

  private mostrarErrorUsuario(): void {
    this.mensajeError =
      "No fue posible identificar al usuario autenticado. Inicie sesión nuevamente e intente de nuevo.";
    this.vista.set("error");
  }

  private cargarCatalogosFiltro(): Observable<void> {
    const unidades$ = this.catalogos
      .obtenerCatalogoParametro("UND_EJEC_COT", "COTIZACIONES")
      .pipe(
        map((opciones) => {
          this.unidadesPorId.clear();
          this.unidadesCodigoPorId.clear();
          const filtro = opciones.map((opcion) => {
            this.unidadesPorId.set(opcion.id, opcion.nombre);
            if (opcion.codigo) {
              this.unidadesCodigoPorId.set(
                opcion.id,
                opcion.codigo.trim().toUpperCase(),
              );
            }
            return { valor: String(opcion.id), etiqueta: opcion.nombre };
          });
          this.actualizarOpcionesFiltro(
            "unidadEjecutora",
            "Todas las unidades",
            filtro,
          );
        }),
        catchError(() => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las unidades ejecutoras de cotización.",
          );
          return of(void 0);
        }),
      );

    const estados$ = this.catalogos
      .obtenerCatalogoParametro("EST_SOL_COT", "COTIZACIONES")
      .pipe(
        map((opciones) => {
          this.estadosPorId.clear();
          const filtro = opciones.map((opcion) => {
            this.estadosPorId.set(opcion.id, {
              codigo: opcion.codigo,
              nombre: opcion.nombre,
            });
            return { valor: String(opcion.id), etiqueta: opcion.nombre };
          });
          this.actualizarOpcionesFiltro("estado", "Todos los estados", filtro);
        }),
        catchError(() => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar los estados de la solicitud.",
          );
          return of(void 0);
        }),
      );

    const tipos$ = this.catalogos
      .obtenerCatalogoParametro("TIP_NEC_COT", "COTIZACIONES")
      .pipe(
        map((opciones) => {
          this.tiposPorId.clear();
          const filtro: { valor: string; etiqueta: string }[] = [];
          for (const opcion of opciones) {
            const codigo = opcion.codigo?.trim().toUpperCase();
            if (!codigo) {
              continue;
            }
            this.tiposPorId.set(opcion.id, codigo);
            if (CODIGOS_TIPO_MID.has(codigo)) {
              filtro.push({ valor: codigo, etiqueta: opcion.nombre });
            }
          }
          this.actualizarOpcionesFiltro(
            "tipoCotizacion",
            "Todos los tipos",
            filtro,
          );
        }),
        catchError(() => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar los tipos de cotización.",
          );
          return of(void 0);
        }),
      );

    const dependencias$ = this.dependenciasService.obtenerDependencias().pipe(
      map((opciones) => {
        this.dependenciasPorId.clear();
        for (const opcion of opciones) {
          this.dependenciasPorId.set(opcion.valor, opcion.etiqueta);
        }
      }),
      catchError(() => of(void 0)),
    );

    return forkJoin([unidades$, estados$, tipos$, dependencias$]).pipe(
      map(() => void 0),
    );
  }

  private actualizarOpcionesFiltro(
    clave: string,
    etiquetaInicial: string,
    opciones: readonly { valor: string; etiqueta: string }[],
  ): void {
    this.camposFiltro = this.camposFiltro.map((campo) =>
      campo.clave === clave
        ? {
            ...campo,
            opciones: [
              { valor: "", etiqueta: etiquetaInicial },
              ...opciones,
            ],
          }
        : campo,
    );
  }

  /** Catálogos actuales para enriquecer las filas del MID. */
  private get catalogosListado(): CatalogosListadoMid {
    return {
      unidadesPorId: this.unidadesPorId,
      dependenciasPorId: this.dependenciasPorId,
      estadosPorId: this.estadosPorId,
      tiposPorId: this.tiposPorId,
    };
  }

  /** Traduce los criterios del formulario a los parámetros del listado del MID. */
  private construirFiltrosMid(): SolicitudCotizacionListadoFiltros {
    const filtros: SolicitudCotizacionListadoFiltros = {
      pagina: this.pagina,
      tamanio: this.porPagina,
    };
    const vigencia = this.criterios.vigencia?.trim();
    if (vigencia && vigencia !== "historico" && vigencia !== "todas") {
      const valor = Number(vigencia);
      if (Number.isSafeInteger(valor) && valor > 0) {
        filtros.vigencia = valor;
      }
    }
    const unidad = this.criterios.unidadEjecutora?.trim();
    if (unidad) {
      const valor = Number(unidad);
      if (Number.isSafeInteger(valor) && valor > 0) {
        filtros.unidadEjecutora = valor;
      }
    }
    const estado = this.criterios.estado?.trim();
    if (estado) {
      const valor = Number(estado);
      if (Number.isSafeInteger(valor) && valor > 0) {
        filtros.estado = valor;
      }
    }
    const tipo = this.criterios.tipoCotizacion?.trim();
    if (tipo) {
      filtros.tipo = tipo;
    }
    const busqueda = this.criterios.busqueda?.trim();
    if (busqueda) {
      filtros.busqueda = busqueda;
    }
    return filtros;
  }

  /**
   * Traduce los criterios de la tabla al formato que espera la capa mock.
   *
   * El listado real envía Ids de catálogo y códigos; el mock usa códigos de
   * unidad, estados internos y los valores `bienes`/`servicios`/`mixto`.
   * La búsqueda se aplica localmente por título para mantener la misma regla
   * del listado real.
   */
  private construirCriteriosMock(): Partial<FiltroSolicitudes> {
    const criterios: Partial<FiltroSolicitudes> = {};
    const vigencia = this.criterios.vigencia?.trim();
    if (vigencia) {
      criterios.vigencia = vigencia === "todas" ? "historico" : vigencia;
    }
    const unidad = this.criterios.unidadEjecutora?.trim();
    if (unidad) {
      const id = Number(unidad);
      const codigo = this.unidadesCodigoPorId.get(id);
      criterios.unidadEjecutora = codigo ?? unidad;
    }
    const estado = this.criterios.estado?.trim();
    if (estado) {
      const id = Number(estado);
      const catalogo = this.estadosPorId.get(id);
      if (catalogo?.codigo) {
        criterios.estado = estadoSolicitudDesdeCodigoMid(catalogo.codigo);
      }
    }
    const tipo = this.criterios.tipoCotizacion?.trim().toUpperCase();
    if (tipo) {
      const mapa: Readonly<Record<string, string>> = {
        BIEN: "bienes",
        SERVICIO: "servicios",
        BIENES_SERVICIOS: "mixto",
      };
      criterios.tipoCotizacion = mapa[tipo] ?? this.criterios.tipoCotizacion;
    }
    return criterios;
  }

  /** Filas mock que cumplen la búsqueda por título de la tabla. */
  private filtrarMockPorTitulo(
    solicitudes: readonly Solicitud[],
  ): readonly Solicitud[] {
    const texto = this.criterios.busqueda?.trim().toLowerCase() ?? "";
    if (!texto) {
      return solicitudes;
    }
    return solicitudes.filter((solicitud) =>
      solicitud.titulo.toLowerCase().includes(texto),
    );
  }

  cargar(): void {
    if (this.terceroId === null) {
      this.inicializar();
      return;
    }
    this.cargaActual?.unsubscribe();
    this.vista.set("cargando");
    this.mensajeError = "";

    this.cargaActual = forkJoin({
      real: this.mid.listarSolicitante(
        this.terceroId,
        this.construirFiltrosMid(),
      ),
      mock: this.servicio.listar(this.construirCriteriosMock(), 0, 1000),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ real, mock }) => {
          const catalogos = this.catalogosListado;
          const reales = real.Data.map((fila) =>
            mapearSolicitudListadoMid(fila, catalogos),
          );
          const mockeadas = this.filtrarMockPorTitulo(mock.solicitudes);
          const inicioPagina = this.pagina * this.porPagina;
          const offsetMock = Math.max(0, inicioPagina - real.Total);
          const espacioMock = Math.max(0, this.porPagina - reales.length);
          const mockPagina = mockeadas.slice(
            offsetMock,
            offsetMock + espacioMock,
          );
          this.solicitudes = [...reales, ...mockPagina];
          this.total = real.Total + mockeadas.length;
          this.vista.set("listo");
        },
        error: (error: unknown) => {
          this.mensajeError =
            error instanceof Error && error.message
              ? error.message
              : "Ocurrió un problema al consultar el listado. Intente nuevamente.";
          this.vista.set("error");
        },
      });
  }

  /** Reintenta la carga; si falló la identificación del usuario, reinicializa. */
  reintentar(): void {
    if (this.terceroId === null) {
      this.inicializar();
      return;
    }
    this.cargar();
  }

  filtrar(criterios: Record<string, string>): void {
    this.criterios = { ...criterios } as Partial<FiltroSolicitudes>;
    this.pagina = 0;
    if (this.terceroId === null) {
      this.inicializar();
      return;
    }
    this.cargar();
  }

  limpiar(): void {
    this.criterios = { vigencia: "2026" };
    this.pagina = 0;
    if (this.terceroId === null) {
      this.inicializar();
      return;
    }
    this.cargar();
  }

  /** Total de páginas según el tamaño de página actual. */
  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / this.porPagina));
  }

  /** Rango visible (1-based) de registros: "1–10". */
  get rangoInicio(): number {
    return this.total === 0 ? 0 : this.pagina * this.porPagina + 1;
  }

  get rangoFin(): number {
    return Math.min(this.total, (this.pagina + 1) * this.porPagina);
  }

  /** Números de página a mostrar (ventana de 5 alrededor de la actual). */
  get paginasVisibles(): readonly number[] {
    const total = this.totalPaginas;
    const ventana = 5;
    let inicio = Math.max(1, this.pagina + 1 - Math.floor(ventana / 2));
    const fin = Math.min(total, inicio + ventana - 1);
    inicio = Math.max(1, fin - ventana + 1);
    const paginas: number[] = [];
    for (let i = inicio; i <= fin; i++) paginas.push(i);
    return paginas;
  }

  irAPagina(indice: number): void {
    const destino = Math.min(Math.max(0, indice), this.totalPaginas - 1);
    if (destino === this.pagina) return;
    this.pagina = destino;
    this.cargar();
  }

  paginaAnterior(): void {
    this.irAPagina(this.pagina - 1);
  }

  paginaSiguiente(): void {
    this.irAPagina(this.pagina + 1);
  }

  primeraPagina(): void {
    this.irAPagina(0);
  }

  ultimaPagina(): void {
    this.irAPagina(this.totalPaginas - 1);
  }

  cambiarPorPagina(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    if (!Number.isFinite(valor) || valor === this.porPagina) return;
    this.porPagina = valor;
    this.pagina = 0;
    this.cargar();
  }

  /** Marca/desmarca la fila con el menú de acciones abierto. */
  abrirMenuAcciones(id: string): void {
    this.filaMenuAbierto = id;
  }

  cerrarMenuAcciones(): void {
    this.filaMenuAbierto = null;
  }

  ordenarPorNumero(): void {
    this.ordenNumero = this.ordenNumero === "desc" ? "asc" : "desc";
  }

  get filasVisibles(): readonly Solicitud[] {
    const factor = this.ordenNumero === "desc" ? -1 : 1;
    return [...this.solicitudes].sort((a, b) => {
      const numeroA = Number(a.id);
      const numeroB = Number(b.id);
      if (
        a.id.trim() !== "" &&
        b.id.trim() !== "" &&
        Number.isSafeInteger(numeroA) &&
        Number.isSafeInteger(numeroB)
      ) {
        return factor * (numeroA - numeroB);
      }
      return factor * a.id.localeCompare(b.id);
    });
  }

  accionesDe(solicitud: Solicitud): readonly AccionSolicitud[] {
    return this.permisos.accionesPermitidas(solicitud);
  }

  /** Etiqueta contextual de la acción ("Modificar" / "Solicitar modificación"). */
  etiquetaAccion(accion: AccionSolicitud, solicitud: Solicitud): string {
    return this.permisos.etiquetaAccion(accion, solicitud);
  }

  /** Versión vigente del expediente ("v1.0" en las filas antiguas). */
  versionDe(solicitud: Solicitud): string {
    return versionSolicitud(solicitud);
  }

  esPeligro(accion: AccionSolicitud): boolean {
    return ACCIONES_SOLICITUD[accion].peligro === true;
  }

  ejecutarAccion(accion: AccionSolicitud, solicitud: Solicitud): void {
    if (accion === "cancelar") {
      this.abrirDialogoCancelacion(solicitud);
      return;
    }

    // La ruta depende del estado (borrador → /editar; enviada →
    // /solicitar-modificacion); la resuelve la matriz, no la plantilla.
    const ruta = this.permisos.rutaAccion(accion, solicitud);
    if (ruta) {
      const comandos = ruta
        .split("/")
        .map((segmento) => (segmento === ":id" ? solicitud.id : segmento));
      void this.router.navigate(comandos);
      return;
    }
    // TODO issue #34: destino aún no implementado (S-05…S-08).
    void this.alerta.showAlert(
      this.etiquetaAccion(accion, solicitud),
      "Esta pantalla aún no está implementada. Corresponde a una fase posterior del módulo.",
    );
  }

  private abrirDialogoCancelacion(solicitud: Solicitud): void {
    const ref = this.dialogo.open<
      DialogoCancelarSolicitudComponent,
      DialogoCancelarSolicitudDatos,
      SolicitudDetalle
    >(DialogoCancelarSolicitudComponent, {
      data: { solicitudId: solicitud.id, origen: "listado" },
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
          this.cargar();
        }
      });
  }

  nuevaSolicitud(): void {
    void this.router.navigate(["cotizaciones", "solicitudes", "nueva"]);
  }

  irAEstudiosMercado(): void {
    void this.router.navigate(["cotizaciones", "estudios-mercado"]);
  }

  etiquetaUnidad(valor: string): string {
    return etiquetaUnidadEjecutora(valor);
  }

  etiquetaTipo(valor: Solicitud["tipoCotizacion"]): string {
    return etiquetaTipoCotizacion(valor);
  }
}
