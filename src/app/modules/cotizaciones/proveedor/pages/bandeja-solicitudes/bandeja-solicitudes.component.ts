import { Component, DestroyRef, OnInit, computed, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { Observable, Subscription, catchError, forkJoin, from, map, of } from "rxjs";
import {
  ACCIONES_INVITACION_PROVEEDOR,
  AccionInvitacionProveedor,
  CODIGO_POSTULACION_POR_ESTADO,
  ESTADOS_POSTULACION_PROVEEDOR,
  ESTADOS_POSTULACION_PROVEEDOR_LISTA,
  EstadoPostulacionProveedor,
} from "src/app/core/constants/estados-solicitud.const";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { ACCIONES_INVITACION_POR_ROL_Y_ESTADO } from "src/app/core/constants/acciones-por-rol-y-estado.const";
import {
  CampoFiltro,
  FiltroRapido,
} from "src/app/shared/components/listado-filtros/listado-filtros.component";
import { AlertService } from "src/app/shared/services/alert.service";
import {
  ConteosFiltrosInvitaciones,
  FiltroInvitacionesProveedor,
  GrupoFiltroInvitacion,
  InvitacionProveedorConSolicitud,
  ResultadoListadoInvitaciones,
  GRUPOS_FILTRO_INVITACION,
  TIPOS_COTIZACION_PROVEEDOR,
  etiquetaTipoCotizacionProveedor,
  grupoDeInvitacion,
} from "../../../models/invitacion-proveedor.model";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import {
  SolicitudCotizacionProveedorFiltros,
  SolicitudCotizacionProveedorItem,
} from "../../../models/solicitud-cotizacion-mid.model";
import {
  CatalogosListadoProveedorMid,
  mapearInvitacionProveedorMid,
} from "../../../models/solicitud-proveedor-mid.mapper";
import {
  etiquetaAvanceSubsanacion,
  resumenSubsanacionProveedor,
} from "../../../models/subsanacion-proveedor.model";
import type { ResumenSubsanacionProveedor } from "../../../models/subsanacion-proveedor.model";

type EstadoVista = "cargando" | "listo" | "error";

const VIGENCIA_ACTUAL = String(new Date().getFullYear());
const CODIGOS_POSTULACION_VIGENTES = new Set(
  Object.values(CODIGO_POSTULACION_POR_ESTADO).filter(
    (codigo): codigo is string => typeof codigo === "string",
  ),
);

@Component({
  selector: "app-bandeja-solicitudes-proveedor",
  templateUrl: "./bandeja-solicitudes.component.html",
  styleUrls: ["./bandeja-solicitudes.component.scss"],
  standalone: false,
})
export class BandejaSolicitudesComponent implements OnInit {
  constructor(
    private readonly servicio: SolicitudesService,
    private readonly mid: SolicitudCotizacionMidService,
    private readonly usuario: UserService,
    private readonly dependenciasService: DependenciasService,
    private readonly catalogos: RegistroPersonaJuridicaCatalogosService,
    readonly permisos: PermisosSolicitudService,
    private readonly rol: RolService,
    private readonly router: Router,
    private readonly alerta: AlertService,
    private readonly destroyRef: DestroyRef,
  ) {}

  readonly breadcrumb =
    "<p>Gestión Proveedor › Cotizaciones › <b>Bandeja de solicitudes de cotización</b></p>";
  readonly acciones = ACCIONES_INVITACION_PROVEEDOR;

  /**
   * La columna de acciones solo aparece si el rol del usuario tiene algo que
   * ofrecer en la matriz rol+estado de invitaciones.
   */
  readonly hayColumnaAcciones = computed(() =>
    this.rol.mostrarAcciones(ACCIONES_INVITACION_POR_ROL_Y_ESTADO),
  );

  readonly vigenciaActual = VIGENCIA_ACTUAL;
  readonly grupos = GRUPOS_FILTRO_INVITACION;
  readonly opcionesVigencia = [
    { valor: VIGENCIA_ACTUAL, etiqueta: `${VIGENCIA_ACTUAL} (Actual)` },
    { valor: String(Number(VIGENCIA_ACTUAL) - 1), etiqueta: String(Number(VIGENCIA_ACTUAL) - 1) },
    { valor: String(Number(VIGENCIA_ACTUAL) - 2), etiqueta: String(Number(VIGENCIA_ACTUAL) - 2) },
    { valor: "todas", etiqueta: "Todas las vigencias" },
  ];
  readonly tipos = TIPOS_COTIZACION_PROVEEDOR;

  vista = signal<EstadoVista>("cargando");
  invitaciones: readonly InvitacionProveedorConSolicitud[] = [];
  total = 0;
  conteos = {
    todas: 0,
    "por-responder": 0,
    respondidas: 0,
    "con-modificaciones": 0,
    cerradas: 0,
  };
  dependencias: readonly { valor: string; etiqueta: string }[] = [];
  pagina = 0;
  porPagina = 10;
  filtroRapidoActivo: GrupoFiltroInvitacion = "todas";
  criterios: FiltroInvitacionesProveedor = {
    vigencia: VIGENCIA_ACTUAL,
    estado: "",
    tipoCotizacion: "",
    dependencia: "",
    busqueda: "",
    grupo: "todas",
    ordenNumero: "desc",
  };
  mensajeError = "";
  resultadoAnunciable = "";
  filaMenuAbierto: string | null = null;
  private cargaActual?: Subscription;
  private terceroId: number | null = null;
  private readonly dependenciasPorId = new Map<number, string>();
  private readonly etiquetasPostulacionPorCodigo = new Map<string, string>();

  camposFiltro: readonly CampoFiltro[] = [];

  private construirCamposFiltro(): readonly CampoFiltro[] {
    return [
      {
        clave: "busqueda",
        etiqueta: "Búsqueda rápida",
        tipo: "texto",
        placeholder: "Código, objeto o dependencia...",
      },
      {
        clave: "vigencia",
        etiqueta: "Vigencia",
        tipo: "select",
        requerido: true,
        opciones: this.opcionesVigencia,
      },
      {
        clave: "estado",
        etiqueta: "Estado",
        tipo: "select",
        opciones: [
          { valor: "", etiqueta: "Todos los estados" },
          ...ESTADOS_POSTULACION_PROVEEDOR_LISTA.map((valor) => ({
            valor,
            etiqueta:
              this.etiquetasPostulacionPorCodigo.get(
                CODIGO_POSTULACION_POR_ESTADO[valor] ?? "",
              ) ?? ESTADOS_POSTULACION_PROVEEDOR[valor].etiqueta,
          })),
        ],
      },
      {
        clave: "tipoCotizacion",
        etiqueta: "Tipo de cotización",
        tipo: "select",
        opciones: this.tipos,
      },
      {
        clave: "dependencia",
        etiqueta: "Dependencia",
        tipo: "search-select",
        placeholder: "Buscar dependencia...",
        opciones: [
          { valor: "", etiqueta: "Todas las dependencias" },
          ...this.dependencias,
        ],
      },
    ];
  }

  get filtrosRapidos(): readonly FiltroRapido[] {
    return this.grupos.map((grupo) => ({
      ...grupo,
      conteo: this.conteos[grupo.valor],
    }));
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / this.porPagina));
  }

  get rangoInicio(): number {
    return this.total === 0 ? 0 : this.pagina * this.porPagina + 1;
  }

  get rangoFin(): number {
    return Math.min(this.total, (this.pagina + 1) * this.porPagina);
  }

  get paginasVisibles(): readonly number[] {
    const total = this.totalPaginas;
    const inicio = Math.max(1, this.pagina + 1 - 2);
    const fin = Math.min(total, inicio + 4);
    const paginas: number[] = [];
    for (let numero = Math.max(1, fin - 4); numero <= fin; numero += 1) {
      paginas.push(numero);
    }
    return paginas;
  }

  get hayFiltrosAplicados(): boolean {
    return (
      this.criterios.vigencia !== VIGENCIA_ACTUAL ||
      this.criterios.estado !== "" ||
      this.criterios.tipoCotizacion !== "" ||
      this.criterios.dependencia !== "" ||
      this.criterios.busqueda.trim() !== "" ||
      this.criterios.grupo !== "todas"
    );
  }

  ngOnInit(): void {
    this.inicializar();
  }

  private inicializar(): void {
    this.cargaActual?.unsubscribe();
    this.vista.set("cargando");
    this.mensajeError = "";
    this.terceroId = null;
    this.camposFiltro = this.construirCamposFiltro();

    forkJoin({
      terceroId: from(this.usuario.getPersonaId()),
      catalogos: this.cargarCatalogosPostulacion(),
      dependencias: this.cargarDependencias(),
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
          this.camposFiltro = this.construirCamposFiltro();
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

  private cargarCatalogosPostulacion(): Observable<void> {
    this.etiquetasPostulacionPorCodigo.clear();
    return this.catalogos
      .obtenerCatalogoParametro("EST_POST_COT", "COTIZACIONES")
      .pipe(
        map((opciones) => {
          for (const opcion of opciones) {
            const codigo = opcion.codigo?.trim().toUpperCase() ?? "";
            if (!CODIGOS_POSTULACION_VIGENTES.has(codigo)) {
              continue;
            }
            const etiqueta = opcion.nombre?.trim();
            if (etiqueta) {
              this.etiquetasPostulacionPorCodigo.set(codigo, etiqueta);
            }
          }
        }),
        catchError(() => of(void 0)),
        map(() => void 0),
      );
  }

  private cargarDependencias(): Observable<void> {
    return this.dependenciasService.obtenerDependencias().pipe(
      map((opciones) => {
        this.dependenciasPorId.clear();
        this.dependencias = opciones
          .map((opcion) => {
            const id = Number(opcion.valor);
            if (!Number.isSafeInteger(id) || id <= 0) {
              return null;
            }
            this.dependenciasPorId.set(id, opcion.etiqueta);
            return { valor: String(id), etiqueta: opcion.etiqueta };
          })
          .filter(
            (opcion): opcion is { valor: string; etiqueta: string } =>
              opcion !== null,
          )
          .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es-CO"));
      }),
      catchError(() => {
        this.dependencias = [];
        void this.alerta.showAlert(
          "Dependencias no disponibles",
          "No fue posible consultar las dependencias de OIKOS. La bandeja se cargará sin ese filtro.",
        );
        return of(void 0);
      }),
      map(() => void 0),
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

    const filtrosMid = this.construirFiltrosMid();
    const criteriosMock = this.construirCriteriosMock();

    this.cargaActual = forkJoin({
      real: this.mid.listarProveedor(this.terceroId, filtrosMid),
      mock: this.servicio.listarInvitacionesProveedor(criteriosMock, 0, 1000),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ real, mock }) => {
          const catalogos = this.catalogosListado;
          const reales = real.Data.map((item: SolicitudCotizacionProveedorItem) =>
            mapearInvitacionProveedorMid(item, catalogos),
          );
          const mocksFiltrados = mock.invitaciones.filter(
            (fila) =>
              this.criterios.grupo === "todas" ||
              grupoDeInvitacion(fila.invitacion.estado) ===
                this.criterios.grupo,
          );
          const inicioPagina = this.pagina * this.porPagina;
          const offsetMock = Math.max(0, inicioPagina - real.Total);
          const espacioMock = Math.max(0, this.porPagina - reales.length);
          const mockPagina = mocksFiltrados.slice(
            offsetMock,
            offsetMock + espacioMock,
          );
          this.invitaciones = [...reales, ...mockPagina];
          this.total = real.Total + mocksFiltrados.length;
          this.conteos = this.combinarConteos(mock, real.Conteos);
          this.vista.set("listo");
          this.resultadoAnunciable = `${this.total} solicitudes de cotización encontradas.`;
        },
        error: (error: unknown) => {
          this.mensajeError =
            error instanceof Error && error.message
              ? error.message
              : "No fue posible consultar las solicitudes asignadas al proveedor.";
          this.vista.set("error");
        },
      });
  }

  private construirFiltrosMid(): SolicitudCotizacionProveedorFiltros {
    const filtros: SolicitudCotizacionProveedorFiltros = {
      pagina: this.pagina,
      tamanio: this.porPagina,
      orden: this.criterios.ordenNumero === "asc" ? "asc" : "desc",
    };
    if (
      this.criterios.vigencia &&
      this.criterios.vigencia !== "todas" &&
      this.criterios.vigencia !== "historico"
    ) {
      const vigencia = Number(this.criterios.vigencia);
      if (Number.isSafeInteger(vigencia) && vigencia > 0) {
        filtros.vigencia = vigencia;
      }
    }
    if (this.criterios.dependencia) {
      const dependencia = Number(this.criterios.dependencia);
      if (Number.isSafeInteger(dependencia) && dependencia > 0) {
        filtros.dependencia = dependencia;
      }
    }
    if (this.criterios.estado) {
      const codigo =
        CODIGO_POSTULACION_POR_ESTADO[
          this.criterios.estado as EstadoPostulacionProveedor
        ];
      if (codigo) {
        filtros.estado = codigo;
      }
    }
    if (this.criterios.tipoCotizacion) {
      filtros.tipo =
        this.criterios.tipoCotizacion === "BIEN_Y_SERVICIO"
          ? "BIENES_SERVICIOS"
          : this.criterios.tipoCotizacion;
    }
    if (this.criterios.busqueda.trim()) {
      filtros.busqueda = this.criterios.busqueda.trim();
    }
    if (this.criterios.grupo !== "todas") {
      filtros.grupo = this.criterios.grupo;
    }
    return filtros;
  }

  private construirCriteriosMock(): Partial<FiltroInvitacionesProveedor> {
    const dependenciaId = Number(this.criterios.dependencia);
    const dependenciaMock = this.criterios.dependencia
      ? this.dependenciasPorId.get(dependenciaId) ?? this.criterios.dependencia
      : "";
    return {
      ...this.criterios,
      dependencia: dependenciaMock,
      grupo: "todas",
      ordenNumero: this.criterios.ordenNumero,
    };
  }

  private combinarConteos(
    mock: ResultadoListadoInvitaciones,
    reales?: Partial<Record<string, number>>,
  ): ConteosFiltrosInvitaciones {
    const combinados = { ...mock.conteos };
    for (const clave of Object.keys(
      combinados,
    ) as (keyof ConteosFiltrosInvitaciones)[]) {
      const adicional = reales?.[clave];
      if (typeof adicional === "number" && Number.isFinite(adicional)) {
        combinados[clave] += adicional;
      }
    }
    return combinados;
  }

  private get catalogosListado(): CatalogosListadoProveedorMid {
    return {
      dependenciasPorId: this.dependenciasPorId,
      etiquetasPostulacionPorCodigo: this.etiquetasPostulacionPorCodigo,
    };
  }

  filtrar(valores: Record<string, string>): void {
    this.criterios = {
      ...this.criterios,
      vigencia: valores["vigencia"] ?? VIGENCIA_ACTUAL,
      estado: valores["estado"] ?? "",
      tipoCotizacion: valores["tipoCotizacion"] ?? "",
      dependencia: valores["dependencia"] ?? "",
      busqueda: valores["busqueda"] ?? "",
      grupo: "todas",
    };
    this.filtroRapidoActivo = "todas";
    this.pagina = 0;
    this.cargar();
  }

  filtrarRapido(valor: string): void {
    const grupo = this.grupos.find((opcion) => opcion.valor === valor);
    if (!grupo) {
      return;
    }
    this.filtroRapidoActivo = grupo.valor;
    this.criterios = { ...this.criterios, grupo: grupo.valor };
    this.pagina = 0;
    this.cargar();
  }

  limpiar(): void {
    this.criterios = {
      vigencia: VIGENCIA_ACTUAL,
      estado: "",
      tipoCotizacion: "",
      dependencia: "",
      busqueda: "",
      grupo: "todas",
      ordenNumero: "desc",
    };
    this.filtroRapidoActivo = "todas";
    this.pagina = 0;
    this.cargar();
  }

  ordenarPorNumero(): void {
    const ordenNumero = this.criterios.ordenNumero === "desc" ? "asc" : "desc";
    this.criterios = { ...this.criterios, ordenNumero };
    this.pagina = 0;
    this.cargar();
  }

  cambiarPorPagina(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    if (![10, 25, 50].includes(valor) || valor === this.porPagina) {
      return;
    }
    this.porPagina = valor;
    this.pagina = 0;
    this.cargar();
  }

  irAPagina(indice: number): void {
    const destino = Math.min(Math.max(0, indice), this.totalPaginas - 1);
    if (destino === this.pagina) {
      return;
    }
    this.pagina = destino;
    this.cargar();
  }

  abrirMenuAcciones(id: string): void {
    this.filaMenuAbierto = id;
  }

  cerrarMenuAcciones(): void {
    this.filaMenuAbierto = null;
  }

  accionesDe(
    fila: InvitacionProveedorConSolicitud,
  ): readonly AccionInvitacionProveedor[] {
    return this.permisos.accionesInvitacionPermitidas(
      fila.invitacion,
      fila.solicitud,
      fila.proveedorId,
    );
  }

  /** Resumen del periodo de subsanación de la fila, si involucra al proveedor. */
  subsanacionDe(fila: InvitacionProveedorConSolicitud) {
    const periodo = fila.solicitud.subsanacion;
    return periodo && fila.proveedorId
      ? resumenSubsanacionProveedor(periodo, fila.proveedorId)
      : null;
  }

  etiquetaSubsanacion(resumen: ResumenSubsanacionProveedor): string {
    return resumen.radicada
      ? "Subsanación radicada"
      : etiquetaAvanceSubsanacion(resumen.estadoProveedor);
  }

  ejecutarAccion(
    accion: AccionInvitacionProveedor,
    fila: InvitacionProveedorConSolicitud,
  ): void {
    const ruta = this.permisos.rutaAccionInvitacion(accion);
    if (!ruta) {
      void this.alerta.showAlert(
        this.permisos.etiquetaAccionInvitacion(accion),
        "Esta pantalla aún no está implementada. Corresponde a una fase posterior del módulo.",
      );
      return;
    }
    const comandos = ruta
      .split("/")
      .map((segmento) =>
        segmento === ":id" ? fila.solicitud.id : segmento,
      );
    void this.router.navigate(comandos);
  }

  etiquetaTipo(fila: InvitacionProveedorConSolicitud): string {
    return etiquetaTipoCotizacionProveedor(fila.solicitud.tipoCotizacion);
  }

  etiquetaEstadoInvitacion(fila: InvitacionProveedorConSolicitud): string {
    return (
      fila.invitacion.estadoCatalogo?.etiqueta ??
      ESTADOS_POSTULACION_PROVEEDOR[fila.invitacion.estado].etiqueta
    );
  }

  fechaCierreIso(cierre: string | null): string | null {
    if (!cierre) {
      return null;
    }
    const [dia, mes, anio] = cierre.split("/");
    return dia && mes && anio ? `${anio}-${mes}-${dia}` : null;
  }
}
