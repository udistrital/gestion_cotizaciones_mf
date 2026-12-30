import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ViewChild,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, FormGroup, Validators } from "@angular/forms";
import { Router } from "@angular/router";
import { debounceTime, firstValueFrom, Observable, throwError } from "rxjs";
import { AlertService } from "src/app/shared/services/alert.service";
import { UserService } from "src/app/core/services/user.service";
import { DependenciasService } from "../../../services/dependencias.service";
import {
  OpcionCatalogo,
  RegistroPersonaJuridicaCatalogosService,
} from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { EstadoSolicitudMidService } from "../../../services/estado-solicitud-mid.service";
import {
  CamposParcialesBorrador,
  construirActualizacionParcialMid,
  construirActualizacionPaso1,
  construirActualizacionPaso2,
  construirCreacionConPaso2,
  construirCreacionPaso1,
  ContextoPaso1Mid,
  DatosPaso2Mid,
  SolicitudCotizacionData,
} from "../../../models/solicitud-cotizacion-mid.model";
import { textoPlanoDesdeHtml } from "src/app/shared/utils/texto-plano";
import { BorradorSolicitudService } from "../../../services/borrador-solicitud.service";
import { CalendarioFestivosService } from "../../../services/calendario-festivos.service";
import type {
  ContextoEdicionSolicitud,
  DatosEdicionSolicitud,
  ModoEdicionSolicitud,
  ResumenDiferencias,
  ResultadoGuardadoSolicitud,
} from "../../../models/edicion-solicitud.model";
import { DiferenciasSolicitudService } from "../../../services/diferencias-solicitud.service";
import { ReglasEdicionSolicitudService } from "../../../services/reglas-edicion-solicitud.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { ResultadoCruce, formatoCop } from "../../../models/necesidad.model";
import { aniosDelRango } from "../../../models/calendario.model";
import {
  MIN_CARACTERES_CRITERIO,
  diasHabilesEntre,
  formatoFechaLarga,
} from "../../../models/datos-generales.model";
import { OpcionDependencia } from "../../../models/dependencia.model";
import { ItemSolicitud, resumirItems } from "../../../models/items.model";
import {
  ActividadVinculada,
  ResumenSolicitudProveedores,
} from "../../../models/proveedores.model";
import {
  FORMA_PAGO_CONTRAENTREGA,
  MEDIOS_PAGO,
  ParametroPago,
  TIPOS_CONTRATO,
  etiquetaCorta,
} from "../../../models/contratacion.model";
import {
  AnexoSolicitud,
  DOCUMENTOS_OFERENTE_SEMILLA,
  DocumentoOferente,
} from "../../../models/documentos.model";
import { PASOS_SOLICITUD } from "./asistente-solicitud.const";
import {
  DatosRevision,
  ResumenRadicacion,
  datosRevisionVacios,
} from "../../../models/revision.model";
import {
  actividadesDesdeDetalleMid,
  anexosDesdeDetalleMid,
  documentosRequeridosDesdeDetalleMid,
  itemsDesdeDetalleMid,
  parametrosPagoDesdeDetalleMid,
  resumenProveedoresDesdeDetalleMid,
} from "../../../models/revision-persistida.util";
import type { ItemVerificacion } from "../../../models/revision.model";
import {
  EstadoCruce,
  PasoNecesidadComponent,
} from "./paso-1-necesidad/paso-necesidad.component";
import {
  minCaracteres,
  validadorCronograma,
} from "./paso-2-datos-generales/paso-datos-generales.component";
import { alMenosUnItem } from "./paso-3-items/paso-items.component";
import { sumaPorcentajes } from "./paso-4-contratacion/paso-contratacion.component";
import { criteriosProveedores } from "./paso-5-proveedores/paso-proveedores.component";
import { PasoRevisionComponent } from "./paso-7-revision/paso-revision.component";
import { PasoContratacionComponent } from "./paso-4-contratacion/paso-contratacion.component";
import { PasoProveedoresComponent } from "./paso-5-proveedores/paso-proveedores.component";
import { PasoDocumentosComponent } from "./paso-6-documentos/paso-documentos.component";
import { PasoItemsComponent } from "./paso-3-items/paso-items.component";
import { ProveedoresObjetivoMidService } from "../../../services/proveedores-objetivo-mid.service";
import type { SolicitudCotizacionDetalleData } from "../../../models/solicitud-cotizacion-detalle.model";
import { numeroNecesidadDesdeMid } from "../../../models/edicion-solicitud-mid.mapper";

const PRIMER_PASO = 1;
const SEGUNDO_PASO = 2;
const TERCER_PASO = 3;
const CUARTO_PASO = 4;
const QUINTO_PASO = 5;
const SEXTO_PASO = 6;
const SEPTIMO_PASO = 7;
const ULTIMO_PASO = 7;

interface ValidacionPaso extends ItemVerificacion {
  readonly paso: number;
}

/**
 * Asistente de nueva solicitud de cotización (S-02).
 */
@Component({
  selector: "asistente-solicitud",
  templateUrl: "./asistente-solicitud.component.html",
  styleUrls: ["./asistente-solicitud.component.scss"],
  standalone: false,
})
export class AsistenteSolicitudComponent implements OnInit {
  readonly pasos = PASOS_SOLICITUD;
  readonly dependencias = signal<readonly OpcionDependencia[]>([]);

  /**
   * Contexto de edición (S-04). `null` cuando el asistente crea una solicitud.
   *
   * El armazón de edición entrega la solicitud, el modo habilitado por el
   * estado y la fotografía editable ya armada; el asistente reutiliza el mismo
   * formulario, los mismos pasos y las mismas validaciones de S-02.
   */
  @Input() contextoEdicion: ContextoEdicionSolicitud | null = null;

  /** Notifica que la edición se guardó; el armazón navega al detalle. */
  @Output() guardado = new EventEmitter<ResultadoGuardadoSolicitud>();

  /** Notifica que el usuario descartó los cambios y quiere salir. */
  @Output() descartado = new EventEmitter<void>();

  /** true mientras se persiste la edición en la capa de datos. */
  readonly guardando = signal(false);

  /** Mensaje del último fallo al guardar la edición (vacío = sin error). */
  readonly errorGuardado = signal("");

  /** Cambios calculados contra la última versión guardada. */
  readonly diferencias = signal<ResumenDiferencias>({ grupos: [], total: 0 });

  private readonly reglas = inject(ReglasEdicionSolicitudService);
  private readonly diferenciasSvc = inject(DiferenciasSolicitudService);
  private readonly solicitudes = inject(SolicitudesService);
  private readonly usuario = inject(UserService);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly mid = inject(SolicitudCotizacionMidService);
  private readonly estadoMid = inject(EstadoSolicitudMidService);
  private readonly proveedoresObjetivo = inject(ProveedoresObjetivoMidService);

  /**
   * Envío real del paso 7 ("Procesar solicitud"): pasa la solicitud guardada
   * en el MID de Borrador a Enviada a proveedores (acción ENVIAR, #34). Es una
   * función flecha para entregarla como entrada al componente de revisión.
   */
  readonly enviarSolicitudMid = (): Observable<unknown> => {
    const solicitudId = this.solicitudId();
    if (solicitudId === null) {
      return throwError(
        () =>
          new Error(
            "La solicitud aún no está guardada en el servicio de cotizaciones. Vuelva al paso 1 y continúe para guardarla.",
          ),
      );
    }
    return this.estadoMid.enviarBorrador(solicitudId);
  };

  readonly breadcrumb =
    "<p>Gestión Proveedor › Cotizaciones › Mis Solicitudes de Cotización › <b>Nueva solicitud</b></p>";

  readonly asistenteForm: FormGroup;

  /** Paso visible. */
  pasoActual = PRIMER_PASO;

  /** Último paso alcanzado; el stepper no permite saltarse los intermedios. */
  pasoAlcanzado = PRIMER_PASO;

  /** Estado del cruce con SICAPITAL (lo informa el paso 1). */
  readonly estadoCruce = signal<EstadoCruce>("inicial");

  /** true cuando el acuerdo marco (si lo hay) ya fue aceptado. */
  readonly acuerdoAceptado = signal(false);

  /** Resultado del cruce del paso 1; alimenta las tarjetas de solo lectura del paso 2. */
  readonly resultadoCruce = signal<ResultadoCruce | null>(null);

  /** Catálogo `UND_EJEC_COT` cargado desde Parámetros. */
  readonly unidadesEjecutoras = signal<readonly OpcionCatalogo[]>([]);
  readonly cargandoUnidades = signal(true);
  readonly unidadesError = signal(false);

  /** Opciones del selector del paso 1, con el código como valor estable. */
  readonly opcionesUnidades = computed(() =>
    this.unidadesEjecutoras().map((unidad) => ({
      valor: unidad.codigo ?? String(unidad.id),
      etiqueta: unidad.nombre,
    })),
  );

  /** true mientras se registra o actualiza el borrador en el MID. */
  readonly registrando = signal(false);

  /** Identificadores del borrador materializado en el MID. */
  readonly versionId = signal<number | null>(null);
  readonly solicitudId = signal<number | null>(null);

  /**
   * true cuando la solicitud ya quedó radicada. Se deriva del formulario para
   * que el estado sobreviva a la navegación entre pasos y a un borrador
   * restaurado (la radicación es definitiva).
   */
  get solicitudRadicada(): boolean {
    return this.revisionForm.get("radicada")?.value === true;
  }

  /**
   * true cuando el paso 7 muestra la vista de éxito.
   *
   * La vista de éxito sustituye la barra de acciones (el expediente ya está
   * radicado), así que el paso 7 notifica el cambio de vista.
   */
  readonly vistaExitosa = signal(false);

  /** Componente del paso 1; el armazón le pide reabrir el acuerdo marco. */
  @ViewChild(PasoNecesidadComponent)
  private pasoNecesidad?: PasoNecesidadComponent;

  /** Componente del paso 7; el asistente le delega el procesamiento. */
  @ViewChild(PasoRevisionComponent)
  private pasoRevision?: PasoRevisionComponent;

  @ViewChild(PasoItemsComponent)
  private pasoItems?: PasoItemsComponent;

  @ViewChild(PasoContratacionComponent)
  private pasoContratacion?: PasoContratacionComponent;

  @ViewChild(PasoProveedoresComponent)
  private pasoProveedores?: PasoProveedoresComponent;

  @ViewChild(PasoDocumentosComponent)
  private pasoDocumentos?: PasoDocumentosComponent;

  /** Detalle persistido de la versión consultado al entrar al paso 7. */
  readonly detallePersistido = signal<SolicitudCotizacionDetalleData | null>(
    null,
  );
  readonly cargandoDetalle = signal(false);
  readonly errorDetalle = signal("");
  readonly proveedoresCoincidentes = signal<number | null>(null);

  /** Textos del bloque de estado de la barra de acciones. */
  readonly estadoMensaje = signal("Borrador sin guardar");
  readonly estadoDetalle = signal(
    "Pulse Guardar Borrador para persistir los cambios en el sistema",
  );

  constructor(
    fb: FormBuilder,
    private readonly borrador: BorradorSolicitudService,
    private readonly router: Router,
    private readonly alerta: AlertService,
    private readonly destroyRef: DestroyRef,
    private readonly calendarioFestivos: CalendarioFestivosService,
    private readonly dependenciasService: DependenciasService,
    private readonly cdr: ChangeDetectorRef,
  ) {
    this.asistenteForm = fb.group({
      // Paso 1 (implementado)
      necesidad: fb.group({
        unidadEjecutora: ["", Validators.required],
        vigencia: ["", Validators.required],
        numeroNecesidad: ["", Validators.required],
      }),
      // Paso 2 (implementado)
      datosGenerales: fb.group(
        {
          dependenciaSolicitante: [null, Validators.required],
          dependenciaDestino: [null, Validators.required],
          fechaApertura: ["", Validators.required],
          fechaCierre: ["", Validators.required],
          criterioSeleccion: ["", minCaracteres(MIN_CARACTERES_CRITERIO)],
          planAccion: [""],
        },
        {
          validators: validadorCronograma(() =>
            this.calendarioFestivos.fechasFestivas(),
          ),
        },
      ),
      // Pasos 3 en adelante: se habilitan con su implementación.
      items: fb.group(
        {
          modo: ["individual", Validators.required],
          archivo: [""],
          procesado: [false],
          registros: [[]],
        },
        { validators: alMenosUnItem() },
      ),
      // Paso 4 (implementado)
      contratacion: fb.group(
        {
          tipoContrato: ["", Validators.required],
          medioPago: ["", Validators.required],
          formaPago: ["", Validators.required],
          // Ids de catálogo que viajan al MID (`TipoContratoId`, `MedioPagoId`).
          tipoContratoId: [null as number | null],
          medioPagoId: [null as number | null],
          // Arreglo plano de parámetros de pago; el validador de grupo exige
          // que sumen exactamente 100 %.
          parametros: [[]],
        },
        { validators: sumaPorcentajes() },
      ),
      proveedores: fb.group(
        {
          // Arreglo plano de actividades CIIU vinculadas; el validador de
          // grupo exige al menos una. El SNIES obligatorio se evalúa en el
          // asistente porque depende del tipo de necesidad del paso 3.
          actividades: [[]],
          areaSnies: [""],
          nucleoSnies: [""],
        },
        { validators: criteriosProveedores() },
      ),
      // Paso 6 (implementado): los anexos y la matriz documental se guardan
      // como arreglos planos para que el borrador los restaure con un
      // `patchValue` simple.
      documentos: fb.group({
        anexos: [[]],
        requeridos: [[]],
      }),
      // Paso 7 (implementado): la revisión no captura datos nuevos; el
      // subgrupo solo guarda el radicado cuando la solicitud se procesa.
      revision: fb.group({
        radicado: [""],
        radicada: [false],
      }),
    });
  }

  // ── Edición de una solicitud existente (S-04) ────────────────────────────

  /** true cuando el asistente modifica una solicitud existente. */
  get esEdicion(): boolean {
    return this.contextoEdicion !== null;
  }

  /** Modo habilitado por el estado de la solicitud (`null` al crear). */
  get modoEdicion(): ModoEdicionSolicitud | null {
    return this.contextoEdicion?.modo ?? null;
  }

  /** Pasos que admiten cambios en el modo actual. */
  get pasosEditables(): readonly number[] {
    const modo = this.modoEdicion;
    return modo ? this.reglas.pasosEditables(modo) : [];
  }

  /** true si el paso admite cambios (siempre en creación). */
  pasoEditable(paso: number): boolean {
    const modo = this.modoEdicion;
    return !modo || this.reglas.pasoEditable(paso, modo);
  }

  /** true si el paso se muestra en solo lectura durante la edición. */
  pasoBloqueado(paso: number): boolean {
    return this.esEdicion && !this.pasoEditable(paso);
  }

  /** true si el campo del paso 2 se puede modificar. */
  campoDatosGeneralesEditable(campo: string): boolean {
    const modo = this.modoEdicion;
    return !modo || this.reglas.campoDatosGeneralesEditable(campo, modo);
  }

  /** true cuando no hay diferencias contra la versión guardada. */
  get sinCambios(): boolean {
    return this.diferencias().total === 0;
  }

  /** Título del modo de edición (cabecera del asistente). */
  get tituloModoEdicion(): string {
    return this.modoEdicion === "restringida"
      ? "Modificación restringida"
      : "Edición completa del borrador";
  }

  /** Texto de apoyo del modo de edición. */
  get descripcionModoEdicion(): string {
    return this.modoEdicion === "restringida"
      ? "Esta solicitud ya fue enviada a proveedores: solo puede modificar los bienes y servicios (paso 3) y la fecha de cierre (paso 2). El cambio queda pendiente de aprobación."
      : "Puede ajustar los pasos 2 a 6. La necesidad y el CDP de SICAPITAL (paso 1) se conservan sin cambios.";
  }

  /** Versión vigente del expediente. */
  get versionEdicion(): string {
    return this.contextoEdicion?.solicitud.version ?? "v1.0";
  }

  /**
   * Habilita el guardado del paso 7.
   *
   * En la edición restringida se exige que el cronograma y los ítems sean
   * válidos; en la edición completa se permite guardar avances parciales (es
   * un borrador). La ausencia de cambios no deshabilita el botón: al pulsarlo
   * el asistente explica que la solicitud no se modifica. La justificación del
   * paso 7 se valida en su componente.
   */
  get puedeGuardarEdicion(): boolean {
    if (!this.esEdicion || this.guardando()) {
      return false;
    }
    if (this.modoEdicion === "restringida") {
      return this.datosGeneralesForm.valid && this.itemsForm.valid;
    }
    return true;
  }

  /** Motivo por el que el guardado de la edición está deshabilitado. */
  get ayudaGuardarEdicion(): string {
    if (this.guardando()) {
      return "Guardando los cambios de la solicitud…";
    }
    if (this.sinCambios) {
      return "Sin cambios respecto de la versión guardada: al guardar se indicará que la solicitud no se modifica.";
    }
    if (this.modoEdicion === "restringida") {
      if (!this.datosGeneralesForm.valid) {
        return this.ayudaPaso2();
      }
      if (!this.itemsForm.valid) {
        return this.ayudaPaso3();
      }
    }
    return "";
  }

  /** Carga la fotografía editable del expediente en el formulario. */
  private hidratarEdicion(): void {
    const contexto = this.contextoEdicion;
    if (!contexto) {
      return;
    }

    const datos = contexto.valores;

    if (contexto.solicitud.origenMid && contexto.solicitud.mid) {
      this.versionId.set(contexto.solicitud.mid.versionId);
      this.solicitudId.set(contexto.solicitud.mid.solicitudId);
    }

    this.asistenteForm.patchValue({
      necesidad: datos.necesidad,
      datosGenerales: datos.datosGenerales,
      items: datos.items,
      contratacion: datos.contratacion,
      proveedores: datos.proveedores,
      documentos: datos.documentos,
    });

    if (
      contexto.solicitud.origenMid &&
      this.dependencias().length > 0
    ) {
      this.normalizarDependencias(this.dependencias());
    }

    this.resultadoCruce.set(datos.resultadoCruce);
    this.estadoCruce.set("cargado");
    this.acuerdoAceptado.set(true);

    this.pasoActual = SEGUNDO_PASO;
    this.pasoAlcanzado = ULTIMO_PASO;
    this.estadoMensaje.set("Edición en curso");
    this.estadoDetalle.set(
      "Los cambios se guardan en el sistema al pulsar Guardar avance",
    );

    this.aplicarBloqueos();
    this.actualizarDiferencias();
    this.cargarCalendario();
  }

  /**
   * Deshabilita los campos que no admite el modo de edición.
   *
   * En la modificación restringida solo queda activa la fecha de cierre del
   * paso 2 y los ítems del paso 3; el resto de pasos se deshabilita en bloque.
   * Los valores siguen disponibles con `getRawValue`, así que el borrador y el
   * diff no pierden información.
   */
  private aplicarBloqueos(): void {
    const modo = this.modoEdicion;
    if (!modo) {
      return;
    }

    if (modo === "restringida") {
      [
        "dependenciaSolicitante",
        "dependenciaDestino",
        "fechaApertura",
        "criterioSeleccion",
        "planAccion",
      ].forEach((campo) =>
        this.datosGeneralesForm.get(campo)?.disable({ emitEvent: false }),
      );
      this.datosGeneralesForm.get("fechaCierre")?.enable({ emitEvent: false });
      this.contratacionForm.disable({ emitEvent: false });
      this.proveedoresForm.disable({ emitEvent: false });
      this.documentosForm.disable({ emitEvent: false });
      return;
    }

    this.datosGeneralesForm.enable({ emitEvent: false });
    this.contratacionForm.enable({ emitEvent: false });
    this.proveedoresForm.enable({ emitEvent: false });
    this.documentosForm.enable({ emitEvent: false });
  }

  /** Fotografía editable construida desde el formulario actual. */
  private datosEdicionActuales(): DatosEdicionSolicitud {
    const {
      necesidad,
      datosGenerales,
      items,
      contratacion,
      proveedores,
      documentos,
    } = this.asistenteForm.getRawValue() as Omit<
      DatosEdicionSolicitud,
      "resultadoCruce"
    >;

    const esMid = !!this.contextoEdicion?.solicitud.origenMid;
    return {
      necesidad,
      // El mock conserva la etiqueta visible de la dependencia; la edición
      // real mantiene los Ids para poder persistir cambios parciales.
      datosGenerales: esMid
        ? datosGenerales
        : {
            ...datosGenerales,
            dependenciaSolicitante: this.etiquetaDependencia(
              datosGenerales.dependenciaSolicitante,
            ),
            dependenciaDestino: this.etiquetaDependencia(
              datosGenerales.dependenciaDestino,
            ),
          },
      items,
      contratacion,
      proveedores,
      documentos,
      resultadoCruce: this.cruceEdicion(),
    };
  }

  /** Cruce de SICAPITAL del expediente (la edición no consulta de nuevo). */
  private cruceEdicion(): ResultadoCruce {
    const cruce =
      this.resultadoCruce() ?? this.contextoEdicion?.valores.resultadoCruce;
    if (!cruce) {
      throw new Error(
        "La edición requiere el cruce de SICAPITAL guardado en el expediente.",
      );
    }
    return cruce;
  }

  /** Recalcula el resumen de diferencias contra la versión guardada. */
  private actualizarDiferencias(): void {
    const base = this.contextoEdicion?.valores;
    if (!base) {
      return;
    }
    this.diferencias.set(
      this.diferenciasSvc.calcular(base, this.datosEdicionActuales()),
    );
  }

  /** Identificador del usuario autenticado, o null si la sesión no lo trae. */
  private async usuarioIdSesion(): Promise<number | null> {
    let usuarioId: number;
    try {
      usuarioId = await this.usuario.getPersonaId();
    } catch {
      void this.alerta.showAlert(
        "Sesión no identificada",
        "No fue posible identificar al usuario de la sesión. Inicie sesión nuevamente.",
      );
      return null;
    }
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
      void this.alerta.showAlert(
        "Sesión no identificada",
        "El identificador del usuario de la sesión no es válido.",
      );
      return null;
    }
    return usuarioId;
  }

  /** Campos diligenciados que viajan en el guardado parcial del borrador. */
  private camposParcialesBorrador(): CamposParcialesBorrador {
    const necesidad = this.necesidadForm.getRawValue() as {
      unidadEjecutora?: string;
      vigencia?: string;
      numeroNecesidad?: string;
    };
    const general = this.datosGeneralesForm.getRawValue() as {
      dependenciaSolicitante?: number | string | null;
      dependenciaDestino?: number | string | null;
      fechaApertura?: string;
      fechaCierre?: string;
      criterioSeleccion?: string;
      planAccion?: string;
    };
    const campos: CamposParcialesBorrador = {};

    const vigencia = Number(necesidad.vigencia);
    if (Number.isSafeInteger(vigencia) && vigencia > 0) {
      campos.Vigencia = vigencia;
    }
    const unidadValor = String(necesidad.unidadEjecutora ?? "").trim();
    const unidad = this.unidadesEjecutoras().find(
      (opcion) =>
        (opcion.codigo ?? String(opcion.id)) === unidadValor ||
        String(opcion.id) === unidadValor,
    );
    if (unidad) {
      campos.UnidadEjecutoraId = unidad.id;
    }
    const numeroNecesidad = String(necesidad.numeroNecesidad ?? "").trim();
    if (numeroNecesidad) {
      campos.NumeroNecesidad = numeroNecesidad;
    }

    const cruce = this.resultadoCruce();
    if (cruce) {
      if (cruce.solicitud.titulo.trim()) {
        campos.Titulo = cruce.solicitud.titulo;
      }
      const caracteristicas = cruce.caracteristicas;
      if (caracteristicas.objetivo?.trim()) {
        campos.Objetivo = caracteristicas.objetivo;
      }
      if (caracteristicas.requisitos?.trim()) {
        campos.Requisitos = caracteristicas.requisitos;
      }
      if (caracteristicas.observaciones?.trim()) {
        campos.Observaciones = caracteristicas.observaciones;
      }
      if (caracteristicas.plazoEjecucion?.trim()) {
        campos.PlazoEjecucion = caracteristicas.plazoEjecucion;
      }
      const ordenador = cruce.responsable.ordenadorGastoId;
      if (Number.isSafeInteger(ordenador) && ordenador > 0) {
        campos.OrdenadorGastoId = ordenador;
      }
    }

    const enteroPositivo = (valor: unknown): number | null => {
      const numero = Number(valor);
      return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
    };
    const contratacion = this.contratacionForm.getRawValue() as {
      tipoContratoId?: number | null;
      medioPagoId?: number | null;
    };
    const tipoContratoId = enteroPositivo(contratacion.tipoContratoId);
    if (tipoContratoId !== null) {
      campos.TipoContratoId = tipoContratoId;
    }
    const medioPagoId = enteroPositivo(contratacion.medioPagoId);
    if (medioPagoId !== null) {
      campos.MedioPagoId = medioPagoId;
    }
    const dependenciaSolicitante = enteroPositivo(
      general.dependenciaSolicitante,
    );
    if (dependenciaSolicitante !== null) {
      campos.DependenciaSolicitanteId = dependenciaSolicitante;
    }
    const dependenciaDestino = enteroPositivo(general.dependenciaDestino);
    if (dependenciaDestino !== null) {
      campos.DependenciaDestinoId = dependenciaDestino;
    }
    const fechaIso = (valor: unknown): string | null => {
      const texto = String(valor ?? "").trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto : null;
    };
    const apertura = fechaIso(general.fechaApertura);
    if (apertura) {
      campos.FechaApertura = apertura;
    }
    const cierre = fechaIso(general.fechaCierre);
    if (cierre) {
      campos.FechaCierre = cierre;
    }
    const criterio = String(general.criterioSeleccion ?? "");
    if (textoPlanoDesdeHtml(criterio).trim()) {
      campos.CriterioSeleccion = criterio;
    }
    const plan = String(general.planAccion ?? "");
    if (textoPlanoDesdeHtml(plan).trim()) {
      campos.PlanAccion = plan;
    }
    return campos;
  }

  /** Persiste en el MID un subconjunto de campos de la solicitud. */
  private async guardarParcialMid(mostrarAlerta: boolean): Promise<boolean> {
    if (this.registrando()) {
      return false;
    }
    const version = this.versionId();
    if (version === null) {
      void this.alerta.showAlert(
        "Borrador no creado",
        "Complete el paso 1 y pulse Continuar para crear el borrador en el sistema.",
      );
      return false;
    }
    this.registrando.set(true);
    try {
      const usuarioId = await this.usuarioIdSesion();
      if (usuarioId === null) {
        return false;
      }
      const data = await firstValueFrom(
        this.mid.actualizar(
          version,
          construirActualizacionParcialMid(
            usuarioId,
            this.camposParcialesBorrador(),
          ),
        ),
      );
      this.aplicarRespuestaMid(data);
      this.marcarSincronizado();
      if (mostrarAlerta) {
        void this.alerta.showAlert(
          "Borrador guardado",
          "Los cambios diligenciados quedan guardados en el sistema.",
        );
      }
      return true;
    } catch (error) {
      this.mostrarErrorMid(error, "No fue posible guardar el borrador");
      return false;
    } finally {
      this.registrando.set(false);
    }
  }

  /** Guarda el avance de la edición en el MID cuando la solicitud es real. */
  private async guardarAvanceEdicion(): Promise<boolean> {
    if (this.contextoEdicion?.solicitud.origenMid) {
      this.errorGuardado.set("");
      return this.guardarParcialMid(true);
    }
    this.estadoMensaje.set("Avance de la edición en memoria");
    this.estadoDetalle.set(
      "Los borradores de ejemplo no se persisten en base de datos",
    );
    return true;
  }

  /**
   * Guarda la edición en la capa de datos (paso 7).
   *
   * `justificacion` llega del paso 7 en texto plano y se conserva en la
   * propuesta pendiente (S-08) o en la versión guardada del borrador.
   * Al completarse emite `guardado` para que el armazón navegue al detalle; el
   * detalle abre la confirmación con el resultado de la nueva versión.
   */
  guardarCambios(justificacion = ""): void {
    const contexto = this.contextoEdicion;
    const modo = this.modoEdicion;
    if (!contexto || !modo || this.guardando()) {
      return;
    }

    // El diff se recalcula en el momento de guardar: el debounce del formulario
    // puede no haber alcanzado a reflejar el último cambio antes de pulsar.
    this.actualizarDiferencias();
    this.errorGuardado.set("");

    if (contexto.solicitud.origenMid) {
      // En el borrador real el avance se persiste parcialmente en el MID.
      void this.guardarParcialMid(true);
      return;
    }

    if (this.sinCambios) {
      this.errorGuardado.set(
        modo === "restringida"
          ? "No se registró ninguna modificación. Ajuste al menos un ítem del paso 3 o la fecha de cierre del paso 2 antes de solicitar la modificación; la solicitud permanece sin cambios."
          : "No se registró ningún cambio. Ajuste al menos un campo antes de guardar; la solicitud permanece igual.",
      );
      return;
    }

    if (!this.puedeGuardarEdicion) {
      return;
    }

    this.guardando.set(true);

    this.solicitudes
      .guardarEdicion(
        contexto.solicitud.id,
        this.datosEdicionActuales(),
        modo,
        justificacion,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          this.guardando.set(false);
          this.guardado.emit(resultado);
        },
        error: (error: Error) => {
          this.guardando.set(false);
          this.errorGuardado.set(
            error.message ||
              "No fue posible guardar los cambios de la solicitud. Intente nuevamente.",
          );
        },
      });
  }

  /** Sale de la edición sin guardar y vuelve al detalle de la solicitud. */
  salirEdicion(): void {
    this.descartado.emit();
  }

  ngOnInit(): void {
    this.dependenciasService
      .obtenerDependencias()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dependencias) => {
          this.dependencias.set(dependencias);
          if (this.normalizarDependencias(dependencias)) {
            void this.alerta.showAlert(
              "Dependencias actualizadas",
              "Una dependencia guardada ya no está disponible. Seleccione nuevamente las dependencias del proceso.",
            );
          }
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las dependencias institucionales.",
          );
        },
      });

    this.catalogos
      .obtenerCatalogoParametro("UND_EJEC_COT", "COTIZACIONES")
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (unidades) => {
          this.unidadesEjecutoras.set(unidades);
          this.cargandoUnidades.set(false);
          this.unidadesError.set(false);
        },
        error: () => {
          this.unidadesEjecutoras.set([]);
          this.cargandoUnidades.set(false);
          this.unidadesError.set(true);
          void this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las unidades ejecutoras de cotización. Recargue la página para intentarlo de nuevo.",
          );
        },
      });
    // La hidratación ocurre antes de que los pasos se instancien (el
    // `ngOnInit` del padre corre antes del de sus hijos), así que el paso 1 ya
    // encuentra los valores del expediente.
    if (this.esEdicion) {
      this.hidratarEdicion();
    } else {
      // La creación siempre arranca desde cero; cualquier borrador anterior
      // quedó eliminado del almacenamiento local.
      this.borrador.eliminar();
      this.estadoMensaje.set("Borrador sin guardar");
      this.estadoDetalle.set(
        "Pulse Guardar Borrador para persistir los cambios en el sistema",
      );
    }

    this.asistenteForm.valueChanges
      .pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.esEdicion) {
          return;
        }
        this.errorGuardado.set("");
        this.actualizarDiferencias();
      });

    // Las fechas del cronograma determinan los años del calendario: al
    // cambiarlas se consultan los que falten.
    this.datosGeneralesForm.valueChanges
      .pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cargarCalendario());

    // Cuando llegan los festivos, la regla de días hábiles se reevalúa: el
    // validador del cronograma los tiene en cuenta.
    this.calendarioFestivos.cambios$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.datosGeneralesForm.updateValueAndValidity());

    // Un borrador restaurado con la solicitud ya radicada abre el paso 7 en
    // la vista de éxito.
    this.vistaExitosa.set(this.solicitudRadicada);
  }

  /**
   * Consulta el calendario de días festivos que necesita el cronograma.
   *
   * Se piden los años que abrange el rango apertura→cierre más la vigencia
   * elegida: un proceso que abre en diciembre y cierra en enero necesita
   * ambos años. El servicio cachea por año, así que mover las fechas no
   * dispara consultas repetidas.
   */
  private cargarCalendario(): void {
    const vigencia = String(this.resultadoCruce()?.necesidad.vigencia ?? "");
    const apertura = String(
      this.datosGeneralesForm.get("fechaApertura")?.value ?? "",
    );
    const cierre = String(
      this.datosGeneralesForm.get("fechaCierre")?.value ?? "",
    );

    const anios = new Set<number>(aniosDelRango(apertura, cierre));
    if (/^\d{4}$/.test(vigencia)) {
      anios.add(Number(vigencia));
    }

    if (anios.size > 0) {
      this.calendarioFestivos.cargar([...anios].sort((a, b) => a - b));
    }
  }

  get necesidadForm(): FormGroup {
    return this.asistenteForm.get("necesidad") as FormGroup;
  }

  get datosGeneralesForm(): FormGroup {
    return this.asistenteForm.get("datosGenerales") as FormGroup;
  }

  get itemsForm(): FormGroup {
    return this.asistenteForm.get("items") as FormGroup;
  }

  get contratacionForm(): FormGroup {
    return this.asistenteForm.get("contratacion") as FormGroup;
  }

  get proveedoresForm(): FormGroup {
    return this.asistenteForm.get("proveedores") as FormGroup;
  }

  get documentosForm(): FormGroup {
    return this.asistenteForm.get("documentos") as FormGroup;
  }

  get revisionForm(): FormGroup {
    return this.asistenteForm.get("revision") as FormGroup;
  }

  /**
   * Resumen de solo lectura que alimenta la tarjeta 1 del paso 5.
   *
   * Mezcla el cruce de SICAPITAL (objeto y responsable), los datos generales
   * del paso 2 (dependencias y cronograma) y el tipo de necesidad calculado en
   * el paso 3. Cada dato faltante cae a una cadena vacía y la tarjeta lo
   * muestra como guion.
   */
  get resumenProveedores(): ResumenSolicitudProveedores {
    const cruce = this.resultadoCruce();
    const datos = this.datosGeneralesForm.getRawValue() as {
      dependenciaSolicitante?: number | null;
      fechaApertura?: string;
      fechaCierre?: string;
    };
    const registros = (this.itemsForm.get("registros")?.value ??
      []) as readonly ItemSolicitud[];
    const dependencia =
      this.dependencias().find(
        (opcion) => opcion.valor === datos.dependenciaSolicitante,
      )?.etiqueta ??
      (datos.dependenciaSolicitante == null
        ? ""
        : String(datos.dependenciaSolicitante));

    return {
      objeto: cruce?.solicitud.objeto ?? "",
      numeroCotizacion: cruce?.necesidad.valor ?? "",
      vigencia: cruce?.necesidad.vigencia
        ? String(cruce.necesidad.vigencia)
        : "",
      unidadEjecutora: cruce?.responsable.unidadEjecutora ?? "",
      responsable: cruce
        ? `${cruce.responsable.nombres} ${cruce.responsable.apellidos}`
        : "",
      dependenciaSolicitante: dependencia,
      ordenadorGasto: cruce?.responsable.ordenadorGasto ?? "",
      fechaApertura: datos.fechaApertura ?? "",
      fechaCierre: datos.fechaCierre ?? "",
      tipoNecesidad: resumirItems(registros).tipo,
    };
  }

  // ── Datos persistidos del paso 7 ─────────────────────────────────────────

  get itemsPersistidos(): readonly ItemSolicitud[] {
    const detalle = this.detallePersistido();
    return detalle ? itemsDesdeDetalleMid(detalle) : this.itemsRegistrados;
  }

  get resumenItemsPersistido(): ReturnType<typeof resumirItems> {
    return resumirItems(this.itemsPersistidos);
  }

  get parametrosPagoPersistidos(): readonly ParametroPago[] {
    const detalle = this.detallePersistido();
    return detalle
      ? parametrosPagoDesdeDetalleMid(detalle)
      : this.parametrosPago;
  }

  get actividadesPersistidas(): readonly ActividadVinculada[] {
    const detalle = this.detallePersistido();
    return detalle
      ? actividadesDesdeDetalleMid(detalle)
      : this.actividadesVinculadas;
  }

  get anexosPersistidos(): readonly AnexoSolicitud[] {
    const detalle = this.detallePersistido();
    return detalle ? anexosDesdeDetalleMid(detalle) : this.anexosCargados;
  }

  get documentosRequeridosPersistidos(): readonly DocumentoOferente[] {
    const detalle = this.detallePersistido();
    if (!detalle) {
      return this.documentosRequeridos;
    }
    const fijos = DOCUMENTOS_OFERENTE_SEMILLA.filter((doc) => doc.fijo);
    return [
      ...fijos,
      ...documentosRequeridosDesdeDetalleMid(detalle),
    ];
  }

  get resumenProveedoresPersistido(): ResumenSolicitudProveedores {
    const detalle = this.detallePersistido();
    if (!detalle) {
      return this.resumenProveedores;
    }
    const dependencia = this.etiquetaDependencia(
      detalle.DependenciaSolicitanteId ?? null,
    );
    return resumenProveedoresDesdeDetalleMid(
      detalle,
      dependencia,
      resumirItems(this.itemsPersistidos).tipo,
    );
  }

  get datosRevisionPersistidos(): DatosRevision {
    const detalle = this.detallePersistido();
    if (!detalle) {
      return this.datosRevision;
    }
    const proveedores = this.proveedoresForm.getRawValue() as {
      areaSnies?: string;
    };
    const cruce = this.resultadoCruce();
    const disponibilidad = cruce?.presupuesto.disponibilidades[0];
    const unidad =
      detalle.UnidadEjecutoraNombre ||
      this.unidadesEjecutoras().find(
        (opcion) => opcion.id === detalle.UnidadEjecutoraId,
      )?.nombre ||
      (detalle.UnidadEjecutoraId != null
        ? String(detalle.UnidadEjecutoraId)
        : "");
    const nucleos = detalle.NucleosBasicos ?? [];
    const nucleoTexto = nucleos
      .map((nucleo) => nucleo.Nombre || nucleo.Codigo || "")
      .filter(Boolean)
      .join(", ");
    const areaTexto = nucleos.length > 0 ? String(proveedores.areaSnies ?? "") : "";
    const formas = detalle.FormasPago ?? [];
    const primeraForma = formas[0];
    const fechaApertura = detalle.FechaApertura ?? "";
    const fechaCierre = detalle.FechaCierre ?? "";
    return {
      numeroNecesidad:
        numeroNecesidadDesdeMid(detalle) || String(detalle.NumeroSolicitud ?? ""),
      numeroCdp: disponibilidad?.numeroDisponibilidad ?? "",
      rubro: disponibilidad
        ? `${disponibilidad.rubro} - ${disponibilidad.rubroNombre}`
        : "",
      unidadEjecutora: unidad,
      valorCdp: cruce?.presupuesto.valorCdp
        ? formatoCop(cruce.presupuesto.valorCdp)
        : "",
      sede: cruce?.solicitud.sede ?? "",
      dependenciaSolicitante: this.etiquetaDependencia(
        detalle.DependenciaSolicitanteId ?? null,
      ),
      dependenciaDestino: this.etiquetaDependencia(
        detalle.DependenciaDestinoId ?? null,
      ),
      fechaAperturaLarga: fechaApertura
        ? formatoFechaLarga(fechaApertura.slice(0, 10))
        : "",
      fechaCierreLarga: fechaCierre
        ? formatoFechaLarga(fechaCierre.slice(0, 10))
        : "",
      diasPlazo:
        fechaApertura && fechaCierre
          ? diasHabilesEntre(
              fechaApertura.slice(0, 10),
              fechaCierre.slice(0, 10),
              this.calendarioFestivos.fechasFestivas(),
            )
          : 0,
      criterioSeleccion: textoPlanoDesdeHtml(detalle.CriterioSeleccion ?? ""),
      planAccion: textoPlanoDesdeHtml(detalle.PlanAccion ?? ""),
      tipoContrato:
        detalle.TipoContratoNombre || detalle.TipoContrato || "",
      medioPago: detalle.MedioPagoNombre || detalle.MedioPago || "",
      formaPago: primeraForma
        ? primeraForma.TipoFormaPagoNombre || primeraForma.TipoFormaPago || ""
        : "",
      areaSnies: areaTexto,
      nucleoSnies: nucleoTexto,
      archivoMatriz: "",
    };
  }

  get identificadorSolicitud(): string {
    const detalle = this.detallePersistido();
    if (detalle) {
      return (
        detalle.NumeroSolicitud?.trim() ||
        `Solicitud #${detalle.SolicitudId}`
      );
    }
    return this.solicitudId() != null
      ? `Solicitud #${this.solicitudId()}`
      : "Solicitud sin guardar";
  }

  get estadoSolicitudPersistido(): string {
    const detalle = this.detallePersistido();
    return detalle?.EstadoNombre || detalle?.Estado || "Borrador";
  }

  get responsableSolicitudPersistido(): string {
    const detalle = this.detallePersistido();
    return (
      detalle?.ResponsableTerceroNombre ||
      detalle?.UsuarioCreacionNombre ||
      "No disponible"
    );
  }

  /** Siguiente componente según el paso activo. */
  get nombrePasoActual(): string {
    return (
      this.pasos.find((paso) => paso.numero === this.pasoActual)?.nombre ?? ""
    );
  }

  /** Paso resaltado en rojo cuando el cruce con SICAPITAL falló. */
  get pasoConError(): number | null {
    return this.estadoCruce() === "error" && this.pasoActual === PRIMER_PASO
      ? PRIMER_PASO
      : null;
  }

  /**
   * Habilita la acción del paso actual: en el paso 7 se exige que la validación
   * final de los pasos editables esté completa.
   *
   * En edición, los pasos que el modo no permite modificar nunca bloquean el
   * avance: se conservan tal como están en el expediente.
   */
  get pasoValido(): boolean {
    if (this.pasoActual === PRIMER_PASO) {
      // El acuerdo marco se exige al avanzar (continuar/irAlPaso), no para
      // habilitar el botón: así el usuario puede pulsar Continuar y reabrir
      // el modal si lo cerró sin aceptarlo.
      return (
        !!this.necesidadForm.valid &&
        this.estadoCruce() === "cargado" &&
        this.opcionesUnidades().length > 0
      );
    }
    if (this.pasoActual === SEGUNDO_PASO) {
      return (
        !this.pasoEditable(SEGUNDO_PASO) || !!this.datosGeneralesForm.valid
      );
    }
    if (this.pasoActual === TERCER_PASO) {
      return !this.pasoEditable(TERCER_PASO) || !!this.itemsForm.valid;
    }
    if (this.pasoActual === CUARTO_PASO) {
      return !this.pasoEditable(CUARTO_PASO) || !!this.contratacionForm.valid;
    }
    if (this.pasoActual === QUINTO_PASO) {
      return !this.pasoEditable(QUINTO_PASO) || this.proveedoresCompleto;
    }
    if (this.pasoActual === SEXTO_PASO) {
      // El paso 6 no exige validaciones: el diseño no marca documentos
      // obligatorios en la solicitud (ambos bloques figuran "Por definir").
      return true;
    }
    if (this.pasoActual === SEPTIMO_PASO) {
      return (
        !this.cargandoDetalle() &&
        !this.errorDetalle() &&
        this.pasoPendienteValidacion === null
      );
    }
    return false;
  }

  /**
   * true si el paso cuenta como válido con el alcance de la edición actual.
   *
   * Un formulario deshabilitado (pasos 4 a 6 en la modificación restringida)
   * informa `valid === false`; por eso los pasos fuera del alcance se excluyen
   * de la validación en lugar de exigirles un estado que no pueden alcanzar.
   */
  private cumplePaso(paso: number, cumple: boolean): boolean {
    return !this.pasoEditable(paso) || cumple;
  }

  /**
   * Validación final centralizada. En creación compara el formulario local
   * contra el detalle persistido del MID y distingue guardado, pendiente de
   * guardar e incompleto. En edición conserva la validación local de S-04.
   */
  get validacionFinal(): readonly ValidacionPaso[] {
    if (this.esEdicion) {
      return this.validacionLocalEdicion();
    }
    const detalle = this.detallePersistido();
    if (!detalle) {
      const motivo =
        this.errorDetalle() ||
        "Guarde la solicitud en el sistema antes de procesarla.";
      return [
        this.verificacion(
          PRIMER_PASO,
          "Solicitud guardada en el sistema",
          false,
          "pendiente",
          motivo,
        ),
      ];
    }

    const cruce = this.resultadoCruce();
    const presupuestoValido =
      this.necesidadForm.valid &&
      this.estadoCruce() === "cargado" &&
      !!cruce &&
      cruce.presupuesto.disponibilidades.length > 0 &&
      cruce.presupuesto.valorCdp > 0;
    const datosPaso1 = this.necesidadForm.getRawValue() as {
      unidadEjecutora?: string;
      vigencia?: string;
      numeroNecesidad?: string;
    };
    const unidadLocal = this.unidadesEjecutoras().find(
      (opcion) =>
        (opcion.codigo ?? String(opcion.id)) ===
          String(datosPaso1.unidadEjecutora ?? "") ||
        String(opcion.id) === String(datosPaso1.unidadEjecutora ?? ""),
    );
    const paso1Guardado =
      (detalle.Vigencia ?? 0) > 0 &&
      (detalle.UnidadEjecutoraId ?? 0) > 0 &&
      detalle.NumeroNecesidad != null &&
      !!detalle.Titulo?.trim() &&
      (detalle.OrdenadorGastoId ?? 0) > 0;
    const paso1Coincide =
      unidadLocal?.id === detalle.UnidadEjecutoraId &&
      Number(datosPaso1.vigencia) === (detalle.Vigencia ?? 0) &&
      this.mismoNumeroNecesidad(
        String(datosPaso1.numeroNecesidad ?? ""),
        detalle.NumeroNecesidad,
      ) &&
      this.textoIgual(cruce?.solicitud.titulo, detalle.Titulo) &&
      this.textoIgual(cruce?.caracteristicas.objetivo, detalle.Objetivo) &&
      this.textoIgual(cruce?.caracteristicas.requisitos, detalle.Requisitos) &&
      this.textoIgual(
        cruce?.caracteristicas.observaciones,
        detalle.Observaciones,
      ) &&
      this.textoIgual(
        cruce?.caracteristicas.plazoEjecucion,
        detalle.PlazoEjecucion,
      ) &&
      (cruce?.responsable.ordenadorGastoId ?? 0) ===
        (detalle.OrdenadorGastoId ?? 0);
    const paso1Completo = presupuestoValido && paso1Guardado;

    const acuerdoMarcoAplica = !!cruce?.acuerdoMarco;
    const acuerdoOk = !acuerdoMarcoAplica || this.acuerdoAceptado();

    const datosPaso2 = this.datosGeneralesForm.getRawValue() as {
      dependenciaSolicitante?: number | null;
      dependenciaDestino?: number | null;
      fechaApertura?: string;
      fechaCierre?: string;
      criterioSeleccion?: string;
      planAccion?: string;
    };
    const paso2Guardado =
      (detalle.DependenciaSolicitanteId ?? 0) > 0 &&
      (detalle.DependenciaDestinoId ?? 0) > 0 &&
      !!detalle.FechaApertura &&
      !!detalle.FechaCierre &&
      !!detalle.CriterioSeleccion?.trim() &&
      this.datosGeneralesForm.valid;
    const paso2Coincide =
      Number(datosPaso2.dependenciaSolicitante) ===
        detalle.DependenciaSolicitanteId &&
      Number(datosPaso2.dependenciaDestino) ===
        detalle.DependenciaDestinoId &&
      this.textoIgual(datosPaso2.fechaApertura, detalle.FechaApertura) &&
      this.textoIgual(datosPaso2.fechaCierre, detalle.FechaCierre) &&
      this.textoIgual(datosPaso2.criterioSeleccion, detalle.CriterioSeleccion) &&
      this.textoIgual(datosPaso2.planAccion, detalle.PlanAccion);

    const itemsPersistidos = this.itemsPersistidos;
    const itemsLocales = this.itemsRegistrados;
    const paso3Guardado = itemsPersistidos.length > 0;
    const paso3Coincide = this.mismosItems(itemsLocales, itemsPersistidos);

    const formasPersistidas = this.parametrosPagoPersistidos;
    const totalPagos = formasPersistidas.reduce(
      (total, parametro) => total + Number(parametro.porcentaje ?? 0),
      0,
    );
    const contratacionLocal = this.contratacionForm.getRawValue() as {
      tipoContrato?: string;
      medioPago?: string;
      formaPago?: string;
    };
    const paso4Guardado =
      (detalle.TipoContratoId ?? 0) > 0 &&
      (detalle.MedioPagoId ?? 0) > 0 &&
      formasPersistidas.length > 0 &&
      Math.abs(totalPagos - 100) < 0.0001;
    const paso4Coincide =
      this.mismoCodigo(
        contratacionLocal.tipoContrato,
        detalle.TipoContrato,
      ) &&
      this.mismoCodigo(contratacionLocal.medioPago, detalle.MedioPago) &&
      this.mismosPagos(this.parametrosPago, formasPersistidas) &&
      this.formaPagoCoincide(
        contratacionLocal.formaPago,
        (detalle.FormasPago ?? [])[0]?.TipoFormaPago,
      );

    const actividadesPersistidas = this.actividadesPersistidas;
    const actividadesLocales = this.actividadesVinculadas;
    const tipoNecesidadPersistido = this.resumenItemsPersistido.tipo;
    const sniesRequeridoPersistido =
      tipoNecesidadPersistido === "servicios" ||
      tipoNecesidadPersistido === "mixta";
    const nucleosPersistidos = detalle.NucleosBasicos ?? [];
    const paso5Guardado =
      actividadesPersistidas.length > 0 &&
      (!sniesRequeridoPersistido || nucleosPersistidos.length > 0);
    const proveedoresLocal = this.proveedoresForm.getRawValue() as {
      areaSnies?: string;
      nucleoSnies?: string;
    };
    const paso5Coincide =
      this.mismasActividades(actividadesLocales, actividadesPersistidas) &&
      (sniesRequeridoPersistido
        ? nucleosPersistidos.some(
            (nucleo) =>
              (nucleo.Codigo ?? "").trim() ===
                String(proveedoresLocal.nucleoSnies ?? "").trim() ||
              (nucleo.Nombre ?? "").trim() ===
                String(proveedoresLocal.nucleoSnies ?? "").trim(),
          )
        : true);

    const docsPersistidos = detalle.DocumentosRequeridos ?? [];
    const docsLocales = this.documentosRequeridos.filter(
      (documento) => !documento.fijo,
    );
    const anexosPersistidos = this.anexosPersistidos;
    const anexosLocales = this.anexosCargados.filter(
      (anexo) => anexo.estado !== "error",
    );
    const paso6Coincide =
      this.mismosDocs(docsLocales, docsPersistidos) &&
      anexosLocales.every((anexo) => anexo.documentoId != null) &&
      anexosLocales.length === anexosPersistidos.length;

    return [
      this.verificacionPersistida(
        PRIMER_PASO,
        "Presupuesto y datos generales persistidos",
        paso1Completo,
        paso1Coincide,
        "Datos del paso 1 guardados y cruce SICAPITAL vigente.",
        "Faltan datos de la necesidad o el cruce presupuestal en el paso 1.",
        "Hay cambios del paso 1 sin guardar en el sistema.",
      ),
      this.verificacionPersistida(
        PRIMER_PASO,
        "Acuerdo marco aceptado",
        acuerdoOk,
        true,
        !acuerdoMarcoAplica
          ? "No aplica a esta necesidad"
          : "Acuerdo marco aceptado",
        "Debe aceptar el acuerdo marco en el paso 1.",
        "Debe aceptar el acuerdo marco en el paso 1.",
      ),
      this.verificacionPersistida(
        SEGUNDO_PASO,
        "Datos generales y cronograma persistentes",
        paso2Guardado,
        paso2Coincide,
        "Dependencias, fechas y criterio de selección guardados.",
        "Complete los campos obligatorios y corrija el cronograma en el paso 2.",
        "Hay cambios del paso 2 sin guardar en el sistema.",
      ),
      this.verificacionPersistida(
        TERCER_PASO,
        "Al menos un ítem persistido",
        paso3Guardado,
        paso3Coincide,
        `${itemsPersistidos.length} ítems guardados en la solicitud.`,
        "Registre al menos un ítem en el paso 3.",
        "Los ítems del formulario no coinciden con los guardados en el sistema.",
      ),
      this.verificacionPersistida(
        CUARTO_PASO,
        "Contratación y forma de pago persistentes",
        paso4Guardado,
        paso4Coincide,
        "Contratación y pagos guardados (100 %).",
        `Complete la contratación y ajuste los pagos al 100 % en el paso 4 (actual: ${totalPagos} %).`,
        "Hay cambios de contratación o pagos pendientes de guardar.",
      ),
      this.verificacionPersistida(
        QUINTO_PASO,
        "Proveedores objetivo persistidos",
        paso5Guardado,
        paso5Coincide,
        `${actividadesPersistidas.length} actividades CIIU${sniesRequeridoPersistido ? " y criterio SNIES" : ""} guardados.`,
        "Complete las actividades CIIU y los criterios SNIES requeridos en el paso 5.",
        "Las actividades o el núcleo SNIES del formulario no coinciden con los guardados.",
      ),
      this.verificacionPersistida(
        SEXTO_PASO,
        "Matriz documental sincronizada",
        true,
        paso6Coincide,
        docsPersistidos.length > 0
          ? `${docsPersistidos.length} documentos requeridos guardados y anexos sincronizados.`
          : "Matriz mínima de norma y anexos sincronizados.",
        "Revise la matriz documental del paso 6.",
        "Hay documentos o anexos locales pendientes de guardar.",
      ),
    ];
  }

  private verificacion(
    paso: number,
    titulo: string,
    cumple: boolean,
    estado: ItemVerificacion["estado"],
    detalle: string,
  ): ValidacionPaso {
    return { paso, titulo, detalle, cumple, estado };
  }

  private verificacionPersistida(
    paso: number,
    titulo: string,
    guardadoCompleto: boolean,
    coincideLocal: boolean,
    detalleGuardado: string,
    detalleIncompleto: string,
    detallePendiente: string,
  ): ValidacionPaso {
    if (!guardadoCompleto) {
      return this.verificacion(
        paso,
        titulo,
        false,
        "incompleto",
        detalleIncompleto,
      );
    }
    if (!coincideLocal) {
      return this.verificacion(
        paso,
        titulo,
        false,
        "pendiente",
        detallePendiente,
      );
    }
    return this.verificacion(paso, titulo, true, "guardado", detalleGuardado);
  }

  private textoIgual(
    a: string | null | undefined,
    b: string | null | undefined,
  ): boolean {
    return (a ?? "").trim() === (b ?? "").trim();
  }

  private mismoNumeroNecesidad(
    local: string,
    persistido: number | null | undefined,
  ): boolean {
    const digitosLocal = (local.match(/\d+/g) ?? []).join("");
    const persistidoTexto =
      persistido != null && Number.isFinite(persistido)
        ? String(Math.trunc(persistido))
        : "";
    if (!digitosLocal && !persistidoTexto) {
      return true;
    }
    return (
      Number(digitosLocal.slice(-5).replace(/^0+/, "") || "0") ===
      Number(persistidoTexto.replace(/^0+/, "") || "0")
    );
  }

  private mismoCodigo(
    local: string | null | undefined,
    persistido: string | null | undefined,
  ): boolean {
    const a = (local ?? "").trim().toUpperCase();
    const b = (persistido ?? "").trim().toUpperCase();
    return a === b || (a === "" && b === "");
  }

  private formaPagoCoincide(
    local: string | null | undefined,
    persistido: string | null | undefined,
  ): boolean {
    const normalizar = (valor: string | null | undefined): string =>
      (valor ?? "")
        .trim()
        .toUpperCase()
        .replace(/_/g, "")
        .replace("CONTRAENTREGA", "CONTRAENTREGA")
        .replace("PAGOSPARCIALES", "PAGOSPARCIALES");
    const a = normalizar(local).replace("PAGOSPARCIALES", "PAGOSPARCIALES");
    const b = normalizar(persistido);
    return a === b;
  }

  private mismasActividades(
    locales: readonly ActividadVinculada[],
    persistidas: readonly ActividadVinculada[],
  ): boolean {
    if (locales.length !== persistidas.length) {
      return false;
    }
    const claves = new Set(
      persistidas.map(
        (actividad) =>
          `${actividad.parametroId ?? ""}|${(actividad.codigo ?? "").trim()}`,
      ),
    );
    return locales.every((actividad) =>
      claves.has(
        `${actividad.parametroId ?? ""}|${(actividad.codigo ?? "").trim()}`,
      ),
    );
  }

  private mismosItems(
    locales: readonly ItemSolicitud[],
    persistidos: readonly ItemSolicitud[],
  ): boolean {
    if (locales.length !== persistidos.length) {
      return false;
    }
    const clave = (item: ItemSolicitud): string =>
      `${(item.tipo ?? "").trim()}|${(item.nombre ?? "").trim()}|${Number(item.cantidad || 0)}|${(item.unidad ?? "").trim()}`;
    const persistidas = new Map<string, number>();
    for (const item of persistidos) {
      const k = clave(item);
      persistidas.set(k, (persistidas.get(k) ?? 0) + 1);
    }
    for (const item of locales) {
      const k = clave(item);
      const cantidad = persistidas.get(k) ?? 0;
      if (cantidad <= 0) {
        return false;
      }
      persistidas.set(k, cantidad - 1);
    }
    return true;
  }

  private mismosPagos(
    locales: readonly ParametroPago[],
    persistidos: readonly ParametroPago[],
  ): boolean {
    return (
      locales.length === persistidos.length &&
      locales.every(
        (local, indice) =>
          local.condicion.trim() ===
            (persistidos[indice]?.condicion ?? "").trim() &&
          Math.abs(
            Number(local.porcentaje) -
              Number(persistidos[indice]?.porcentaje ?? 0),
          ) < 0.0001,
      )
    );
  }

  private mismosDocs(
    locales: readonly DocumentoOferente[],
    persistidos: readonly {
      readonly Descripcion: string;
      readonly Obligatorio: boolean;
    }[],
  ): boolean {
    if (locales.length !== persistidos.length) {
      return false;
    }
    return locales.every(
      (local, indice) =>
        !!local.documentoId &&
        local.instruccion.trim() ===
          (persistidos[indice]?.Descripcion ?? "").trim() &&
        (local.clasificacion === "obligatorio") ===
          !!persistidos[indice]?.Obligatorio,
    );
  }

  private validacionLocalEdicion(): readonly ValidacionPaso[] {
    const cruce = this.resultadoCruce();
    const presupuestoValido =
      this.necesidadForm.valid &&
      this.estadoCruce() === "cargado" &&
      !!cruce &&
      cruce.presupuesto.disponibilidades.length > 0 &&
      cruce.presupuesto.valorCdp > 0;
    const acuerdoMarcoAplica = !!cruce?.acuerdoMarco;
    const totalPagos = this.parametrosPago.reduce(
      (total, parametro) => total + Number(parametro.porcentaje ?? 0),
      0,
    );
    const actividades = this.actividadesVinculadas.length;
    const detalleFijo = (paso: number, detalle: string): string =>
      this.pasoEditable(paso)
        ? detalle
        : "Se conserva sin cambios: este paso no forma parte de la modificación.";

    return [
      {
        paso: PRIMER_PASO,
        titulo: "Presupuesto asociado",
        detalle: this.cumplePaso(PRIMER_PASO, presupuestoValido)
          ? "CDP vigente sincronizado con SICAPITAL"
          : "Revise los datos de la necesidad y el cruce presupuestal en el paso 1.",
        cumple: this.cumplePaso(PRIMER_PASO, presupuestoValido),
        estado: presupuestoValido ? "guardado" : "incompleto",
      },
      {
        paso: PRIMER_PASO,
        titulo: "Acuerdo marco aceptado",
        detalle: detalleFijo(
          PRIMER_PASO,
          !acuerdoMarcoAplica
            ? "No aplica a esta necesidad"
            : this.acuerdoAceptado()
              ? "Acuerdo marco aceptado"
              : "Debe aceptar el acuerdo marco en el paso 1.",
        ),
        cumple: this.cumplePaso(
          PRIMER_PASO,
          !acuerdoMarcoAplica || this.acuerdoAceptado(),
        ),
        estado:
          !acuerdoMarcoAplica || this.acuerdoAceptado()
            ? "guardado"
            : "incompleto",
      },
      {
        paso: SEGUNDO_PASO,
        titulo: "Datos generales y cronograma válidos",
        detalle: this.cumplePaso(SEGUNDO_PASO, this.datosGeneralesForm.valid)
          ? `Plazo mínimo legal cumplido${this.datosRevision.diasPlazo ? ` (${this.datosRevision.diasPlazo} días)` : ""}`
          : "Complete los campos obligatorios y corrija el cronograma en el paso 2.",
        cumple: this.cumplePaso(SEGUNDO_PASO, this.datosGeneralesForm.valid),
        estado: this.datosGeneralesForm.valid ? "guardado" : "incompleto",
      },
      {
        paso: TERCER_PASO,
        titulo: "Al menos un ítem registrado",
        detalle: this.cumplePaso(TERCER_PASO, this.itemsForm.valid)
          ? `${this.resumenItems.totalItems} ítems cargados exitosamente`
          : "Agregue al menos un ítem al pliego en el paso 3.",
        cumple: this.cumplePaso(TERCER_PASO, this.itemsForm.valid),
        estado: this.itemsForm.valid ? "guardado" : "incompleto",
      },
      {
        paso: CUARTO_PASO,
        titulo: "Contratación y forma de pago válidas",
        detalle: detalleFijo(
          CUARTO_PASO,
          this.contratacionForm.valid
            ? "Consolidado financiero balanceado (100 %)"
            : `Complete la contratación y ajuste los pagos al 100 % en el paso 4 (actual: ${totalPagos} %).`,
        ),
        cumple: this.cumplePaso(CUARTO_PASO, this.contratacionForm.valid),
        estado: this.contratacionForm.valid ? "guardado" : "incompleto",
      },
      {
        paso: QUINTO_PASO,
        titulo: "Proveedores objetivo definidos",
        detalle: detalleFijo(
          QUINTO_PASO,
          this.proveedoresCompleto
            ? `${actividades} actividades CIIU${this.sniesAplicaProveedores ? " y criterios SNIES" : ""} definidos`
            : "Complete las actividades CIIU y los criterios SNIES requeridos en el paso 5.",
        ),
        cumple: this.cumplePaso(QUINTO_PASO, this.proveedoresCompleto),
        estado: this.proveedoresCompleto ? "guardado" : "incompleto",
      },
      {
        paso: SEXTO_PASO,
        titulo: "Documentos requeridos definidos",
        detalle: detalleFijo(
          SEXTO_PASO,
          this.documentosForm.valid && this.documentosRequeridos.length > 0
            ? "Matriz de oferente parametrizada"
            : "Revise la matriz documental del paso 6.",
        ),
        cumple: this.cumplePaso(
          SEXTO_PASO,
          this.documentosForm.valid && this.documentosRequeridos.length > 0,
        ),
        estado:
          this.documentosForm.valid && this.documentosRequeridos.length > 0
            ? "guardado"
            : "incompleto",
      },
    ];
  }

  /** Primer paso que debe corregirse antes de permitir el procesamiento. */
  private get pasoPendienteValidacion(): number | null {
    return (
      this.validacionFinal.find((validacion) => !validacion.cumple)?.paso ??
      null
    );
  }

  /** Paso 5: valida CIIU y SNIES cuando el tipo de necesidad lo exige. */
  private get proveedoresCompleto(): boolean {
    if (!this.proveedoresForm.valid) {
      return false;
    }
    if (!this.sniesAplicaProveedores) {
      return true;
    }
    return (
      !!this.proveedoresForm.get("areaSnies")?.value &&
      !!this.proveedoresForm.get("nucleoSnies")?.value
    );
  }

  /** true cuando el tipo de necesidad del paso 3 exige idoneidad (SNIES). */
  private get sniesAplicaProveedores(): boolean {
    const tipo = this.resumenProveedores.tipoNecesidad;
    return tipo === "servicios" || tipo === "mixta";
  }

  /** Motivo por el que "Continuar" está deshabilitado (título del botón). */
  get ayudaContinuar(): string {
    if (this.pasoActual === SEGUNDO_PASO) {
      return this.ayudaPaso2();
    }
    if (this.pasoActual === TERCER_PASO) {
      return this.ayudaPaso3();
    }
    if (this.pasoActual === CUARTO_PASO) {
      return this.ayudaPaso4();
    }
    if (this.pasoActual === QUINTO_PASO) {
      return this.ayudaPaso5();
    }
    if (this.pasoActual === SEXTO_PASO) {
      return this.ayudaPaso6();
    }
    if (this.pasoActual === SEPTIMO_PASO) {
      return this.ayudaPaso7();
    }
    if (this.pasoActual !== PRIMER_PASO) {
      return "Este paso aún no está implementado en esta fase del desarrollo.";
    }
    if (this.cargandoUnidades()) {
      return "Espere a que carguen las unidades ejecutoras.";
    }
    if (this.unidadesError()) {
      return "No fue posible cargar las unidades ejecutoras de cotización.";
    }
    switch (this.estadoCruce()) {
      case "error":
        return "Acción bloqueada: debe resolver la sincronización con SICAPITAL.";
      case "cargando":
        return "Espere a que finalice el cruce con SICAPITAL.";
      case "inicial":
        return "Seleccione la necesidad presupuestal para validar el paso.";
      case "cargado":
        break;
    }
    if (!this.necesidadForm.valid) {
      return "Complete los campos obligatorios del paso 1.";
    }
    if (!this.acuerdoAceptado()) {
      return "Debe aceptar el acuerdo marco para continuar.";
    }
    return "";
  }

  /** Explica el bloqueo del paso 2 según el primer error encontrado. */
  private ayudaPaso2(): string {
    const form = this.datosGeneralesForm;
    if (form.get("dependenciaSolicitante")?.invalid) {
      return "Seleccione la dependencia solicitante.";
    }
    if (form.get("dependenciaDestino")?.invalid) {
      return "Seleccione la dependencia destino.";
    }
    if (!form.get("fechaApertura")?.value) {
      return "Indique la fecha de apertura del proceso.";
    }
    if (!form.get("fechaCierre")?.value) {
      return "Indique la fecha de cierre del proceso.";
    }
    if (form.hasError("cronogramaInsuficiente")) {
      return "El cierre debe estar al menos 3 días hábiles después de la apertura.";
    }
    if (form.get("criterioSeleccion")?.invalid) {
      return `El criterio de selección requiere al menos ${MIN_CARACTERES_CRITERIO} caracteres.`;
    }
    return "";
  }

  /** Explica el bloqueo del paso 3 (siempre: falta al menos un ítem). */
  private ayudaPaso3(): string {
    return "Agregue al menos un ítem al pliego de cotización para continuar.";
  }

  /** Explica el bloqueo del paso 4 según el primer error encontrado. */
  private ayudaPaso4(): string {
    const form = this.contratacionForm;
    if (form.get("tipoContrato")?.invalid) {
      return "Seleccione el tipo de contratación asociada.";
    }
    if (form.get("medioPago")?.invalid) {
      return "Seleccione el medio de pago autorizado por la Tesorería.";
    }
    if (form.get("formaPago")?.invalid) {
      return "Seleccione la forma de pago del contrato.";
    }
    if (form.hasError("sinParametros")) {
      return form.get("formaPago")?.value === FORMA_PAGO_CONTRAENTREGA
        ? "Registre la condición del pago único (100 %) de la contraentrega."
        : "Agregue al menos un parámetro de la forma de pago.";
    }
    if (form.hasError("pagoUnicoIncompleto")) {
      return "La contraentrega admite un único parámetro de pago al 100 %: registre solo la condición del pago final.";
    }
    if (form.hasError("sumaPorcentajes")) {
      const error = form.getError("sumaPorcentajes") as { total: number };
      return `Los porcentajes deben sumar exactamente 100 % (actual: ${error.total} %).`;
    }
    return "";
  }

  /** Explica el bloqueo del paso 5 según el primer criterio faltante. */
  private ayudaPaso5(): string {
    const form = this.proveedoresForm;
    if (form.hasError("sinActividades")) {
      return "Vincule al menos una actividad económica (CIIU).";
    }
    if (this.sniesAplicaProveedores) {
      if (!form.get("areaSnies")?.value) {
        return "Seleccione el área de conocimiento del SNIES.";
      }
      if (!form.get("nucleoSnies")?.value) {
        return "Seleccione el núcleo básico de conocimiento (NBC).";
      }
    }
    return "";
  }

  /** El paso 6 no bloquea el avance: informa el estado de la carga. */
  private ayudaPaso6(): string {
    const anexos = (this.documentosForm.get("anexos")?.value ??
      []) as readonly { estado: string }[];
    if (anexos.some((anexo) => anexo.estado === "subiendo")) {
      return "Espere a que finalicen la carga y asociación documental en curso.";
    }
    return "";
  }

  /** Explica qué paso debe corregirse antes de procesar. */
  private ayudaPaso7(): string {
    if (this.cargandoDetalle()) {
      return "Consultando los datos persistidos de la solicitud…";
    }
    if (this.errorDetalle()) {
      return this.errorDetalle();
    }
    const pendiente = this.validacionFinal.find(
      (validacion) => !validacion.cumple,
    );
    if (!pendiente) {
      return "";
    }
    if (pendiente.estado === "pendiente") {
      return `Hay cambios pendientes de guardar en el paso ${pendiente.paso} (${pendiente.titulo}).`;
    }
    return `Solicitud incompleta: corrija el paso ${pendiente.paso} (${pendiente.titulo}).`;
  }

  // ── Datos del paso 7 (revisión y procesar) ───────────────────────────────

  /** Ítems cargados en el paso 3 (acordeón y lista de verificación). */
  get itemsRegistrados(): readonly ItemSolicitud[] {
    return (this.itemsForm.get("registros")?.value ??
      []) as readonly ItemSolicitud[];
  }

  /** Resumen numérico de los ítems del paso 3. */
  get resumenItems(): ReturnType<typeof resumirItems> {
    return resumirItems(this.itemsRegistrados);
  }

  /** Parámetros de pago del paso 4 (distribución porcentual). */
  get parametrosPago(): readonly ParametroPago[] {
    return (this.contratacionForm.get("parametros")?.value ??
      []) as readonly ParametroPago[];
  }

  /** Actividades CIIU vinculadas en el paso 5. */
  get actividadesVinculadas(): readonly ActividadVinculada[] {
    return (this.proveedoresForm.get("actividades")?.value ??
      []) as readonly ActividadVinculada[];
  }

  /** Anexos cargados en el paso 6. */
  get anexosCargados(): readonly AnexoSolicitud[] {
    const anexos = this.documentosForm.get("anexos")?.value as
      readonly AnexoSolicitud[] | null | undefined;
    return anexos ?? [];
  }

  /** Matriz de documentos del oferente del paso 6. */
  get documentosRequeridos(): readonly DocumentoOferente[] {
    const requeridos = this.documentosForm.get("requeridos")?.value as
      readonly DocumentoOferente[] | null | undefined;
    return requeridos?.length ? requeridos : DOCUMENTOS_OFERENTE_SEMILLA;
  }

  /**
   * Datos crudos de los pasos 1, 2, 4 y 5 que el acordeón del paso 7 muestra.
   *
   * El acordeón no depende de los catálogos: aquí se resuelven de una vez las
   * etiquetas legibles (medio de pago, tipo de contrato, área y núcleo SNIES) y
   * los formatos de fecha que necesita la vista de revisión.
   */
  get datosRevision(): DatosRevision {
    const contratacion = this.contratacionForm.getRawValue() as {
      tipoContrato?: string;
      medioPago?: string;
    };
    const proveedores = this.proveedoresForm.getRawValue() as {
      areaSnies?: string;
      nucleoSnies?: string;
    };
    const datosGenerales = this.datosGeneralesForm.getRawValue() as {
      dependenciaDestino?: number | null;
      fechaApertura?: string;
      fechaCierre?: string;
      criterioSeleccion?: string;
      planAccion?: string;
    };
    const necesidad = this.necesidadForm.getRawValue() as {
      numeroNecesidad?: string;
    };
    const cruce = this.resultadoCruce();

    const tipo = TIPOS_CONTRATO.find(
      (opcion) => opcion.valor === contratacion.tipoContrato,
    );
    // El CDP vigente es la primera disponibilidad del cruce; el valor oficial
    // lo reporta el resumen presupuestal de SICAPITAL.
    const disponibilidad = cruce?.presupuesto.disponibilidades[0];

    return {
      numeroNecesidad:
        cruce?.necesidad.valor ?? necesidad.numeroNecesidad ?? "",
      numeroCdp: disponibilidad?.numeroDisponibilidad ?? "",
      rubro: disponibilidad
        ? `${disponibilidad.rubro} - ${disponibilidad.rubroNombre}`
        : "",
      unidadEjecutora: cruce?.responsable.unidadEjecutora ?? "",
      valorCdp: cruce?.presupuesto.valorCdp
        ? formatoCop(cruce.presupuesto.valorCdp)
        : "",
      sede: cruce?.solicitud.sede ?? "",
      dependenciaDestino: this.etiquetaDependencia(
        datosGenerales.dependenciaDestino,
      ),
      fechaAperturaLarga: datosGenerales.fechaApertura
        ? formatoFechaLarga(datosGenerales.fechaApertura)
        : "",
      fechaCierreLarga: datosGenerales.fechaCierre
        ? formatoFechaLarga(datosGenerales.fechaCierre)
        : "",
      diasPlazo:
        datosGenerales.fechaApertura && datosGenerales.fechaCierre
          ? diasHabilesEntre(
              datosGenerales.fechaApertura,
              datosGenerales.fechaCierre,
              this.calendarioFestivos.fechasFestivas(),
            )
          : 0,
      // Los dos campos del paso 2 son editores de texto enriquecido: su valor
      // es HTML, así que se convierte a texto plano para la vista de revisión.
      criterioSeleccion: textoPlanoDesdeHtml(
        datosGenerales.criterioSeleccion ?? "",
      ),
      planAccion: textoPlanoDesdeHtml(datosGenerales.planAccion ?? ""),
      tipoContrato: tipo?.etiqueta ?? contratacion.tipoContrato ?? "",
      medioPago: etiquetaCorta(MEDIOS_PAGO, contratacion.medioPago ?? ""),
      areaSnies: proveedores.areaSnies ?? "",
      nucleoSnies: proveedores.nucleoSnies ?? "",
      archivoMatriz: (this.itemsForm.get("archivo")?.value as string) ?? "",
    };
  }

  /**
   * Etiqueta visible de una dependencia a partir del valor del formulario.
   *
   * El selector guarda el `Id` de Oikos (número) y la fotografía editable del
   * mock guarda la etiqueta; se aceptan ambos para rehidratar sin perder el
   * dato cuando el catálogo todavía no ha llegado. Sin dependencia → "".
   */
  private etiquetaDependencia(
    valor: number | string | null | undefined,
  ): string {
    if (valor === null || valor === undefined || valor === "") {
      return "";
    }
    const id = typeof valor === "number" ? valor : Number(valor);
    if (Number.isInteger(id)) {
      return (
        this.dependencias().find((opcion) => opcion.valor === id)?.etiqueta ??
        String(valor)
      );
    }
    return String(valor);
  }

  private normalizarDependencias(
    opciones: readonly OpcionDependencia[],
  ): boolean {
    let habiaDependenciaInvalida = false;
    for (const nombreControl of [
      "dependenciaSolicitante",
      "dependenciaDestino",
    ]) {
      const control = this.datosGeneralesForm.get(nombreControl);
      const valor = control?.value;
      if (valor === null || valor === undefined || valor === "") {
        control?.setValue(null, { emitEvent: false });
        continue;
      }

      const texto = typeof valor === "string" ? valor.trim() : "";
      let id = Number.NaN;
      if (typeof valor === "number") {
        id = valor;
      } else if (/^\d+$/.test(texto)) {
        id = Number(texto);
      } else if (texto !== "") {
        // La fotografía editable guarda la etiqueta: se resuelve contra el
        // catálogo de Oikos para preseleccionar el selector.
        id =
          opciones.find((opcion) => opcion.etiqueta === texto)?.valor ??
          Number.NaN;
      }
      if (
        !Number.isInteger(id) ||
        !opciones.some((opcion) => opcion.valor === id)
      ) {
        control?.setValue(null, { emitEvent: false });
        habiaDependenciaInvalida = true;
      } else if (valor !== id) {
        control?.setValue(id, { emitEvent: false });
      }
    }
    return habiaDependenciaInvalida;
  }

  /** true si existe un acuerdo marco pendiente de aceptar en el paso 1. */
  private acuerdoMarcoPendiente(): boolean {
    return (
      this.pasoActual === PRIMER_PASO &&
      !!this.resultadoCruce()?.acuerdoMarco &&
      !this.acuerdoAceptado()
    );
  }

  /**
   * Fuerza la detección de cambios tras mover `pasoActual`.
   *
   * El cambio de paso ocurre después de una espera asíncrona (sincronización
   * con el MID) y no siempre coincide con una señal; sin esto, el pie y el
   * cuerpo pueden quedar mostrando el paso anterior hasta la siguiente
   * interacción.
   */
  private refrescarPaso(): void {
    this.cdr.detectChanges();
  }

  /** Navega a cualquier paso dentro del rango del asistente. */
  async irAlPaso(paso: number): Promise<void> {
    if (paso < PRIMER_PASO || paso > ULTIMO_PASO || paso === this.pasoActual) {
      return;
    }
    if (this.registrando()) {
      return;
    }
    if (
      this.acuerdoMarcoPendiente() &&
      paso > PRIMER_PASO
    ) {
      this.pasoNecesidad?.reabrirAcuerdoPendiente();
      return;
    }
    if (!this.esEdicion && !(await this.sincronizarPasoActual())) {
      return;
    }
    this.pasoActual = paso;
    this.pasoAlcanzado = Math.max(this.pasoAlcanzado, paso);
    this.refrescarPaso();

    /** Avanza al siguiente paso sin bloquear la navegación por validaciones. */
    if (this.esEdicion) {
      this.actualizarDiferencias();
    } else if (this.pasoActual === SEPTIMO_PASO) {
      await this.cargarResumenPersistido();
    }
  }

  /**
   * Persiste el paso actual antes de navegar. Los pasos 3 y 6 ya escriben de
   * forma inmediata contra el MID; aquí se espera su sincronización cuando
   * existe una operación en curso.
   */
  private async sincronizarPasoActual(): Promise<boolean> {
    if (this.esEdicion) {
      return true;
    }
    switch (this.pasoActual) {
      case PRIMER_PASO: {
        if (
          !this.necesidadForm.valid ||
          this.estadoCruce() !== "cargado" ||
          this.opcionesUnidades().length === 0
        ) {
          // Sin los mínimos no se puede crear; se permite navegar para que el
          // resumen señale la información incompleta.
          return true;
        }
        return this.sincronizarPaso1();
      }
      case SEGUNDO_PASO: {
        if (this.versionId() === null) {
          return true;
        }
        if (
          this.datosGeneralesForm.valid &&
          this.datosPaso2() !== null
        ) {
          return this.sincronizarPaso2();
        }
        // Guarda el avance parcial de los campos ya diligenciados.
        return this.guardarParcialMid(false);
      }
      case TERCER_PASO: {
        const ok = await (this.pasoItems?.asegurarSincronizado() ??
          Promise.resolve(true));
        return ok;
      }
      case CUARTO_PASO: {
        await this.esperarOperacionPaso4();
        if (this.versionId() === null) {
          return true;
        }
        return this.guardarParcialMid(false);
      }
      case QUINTO_PASO: {
        const ok = await (this.pasoProveedores?.asegurarSniesSincronizado() ??
          Promise.resolve(true));
        return ok;
      }
      case SEXTO_PASO: {
        const ok = await (this.pasoDocumentos?.asegurarSincronizado() ??
          Promise.resolve(true));
        return ok;
      }
      default:
        return true;
    }
  }

  private async esperarOperacionPaso4(): Promise<void> {
    const inicio = Date.now();
    while (
      this.pasoContratacion?.operacionRemotaEnCurso() &&
      Date.now() - inicio < 10_000
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  /**
   * Consulta el detalle persistido de la versión y los proveedores objetivo
   * coincidentes por CIIU para construir el resumen del paso 7.
   */
  async cargarResumenPersistido(): Promise<void> {
    const versionId = this.versionId();
    if (versionId === null || versionId <= 0) {
      this.detallePersistido.set(null);
      this.errorDetalle.set(
        "La solicitud aún no está guardada en el servicio de cotizaciones.",
      );
      return;
    }
    this.cargandoDetalle.set(true);
    this.errorDetalle.set("");
    try {
      const terceroId = await this.usuario.getPersonaId();
      const detalle = await firstValueFrom(
        this.mid.obtenerDetalle(versionId, terceroId),
      );
      this.detallePersistido.set(detalle);
      const raiz = this.solicitudId() ?? detalle.SolicitudId;
      this.solicitudId.set(raiz);
      if (raiz > 0) {
        try {
          const proveedores = await firstValueFrom(
            this.proveedoresObjetivo.buscarProveedores(raiz),
          );
          this.proveedoresCoincidentes.set(proveedores.length);
        } catch {
          this.proveedoresCoincidentes.set(null);
        }
      }
    } catch (error) {
      this.detallePersistido.set(null);
      this.errorDetalle.set(
        error instanceof Error
          ? error.message
          : "No fue posible consultar el detalle persistido de la solicitud.",
      );
    } finally {
      this.cargandoDetalle.set(false);
    }
  }

  /**
   * Avanza tras validar el paso actual.
   *
   * En la creación, los pasos 1 y 2 sincronizan con el MID antes de avanzar:
   * el paso 1 registra o corrige la necesidad y el paso 2 completa el borrador.
   * Si el MID falla, el asistente permanece en el paso para reintentar.
   */
  async continuar(): Promise<void> {
    if (this.registrando()) {
      return;
    }
    if (this.acuerdoMarcoPendiente()) {
      this.pasoNecesidad?.reabrirAcuerdoPendiente();
      return;
    }
    if (!this.esEdicion) {
      if (!(await this.sincronizarPasoActual())) {
        return;
      }
    }
    this.pasoActual = Math.min(ULTIMO_PASO, this.pasoActual + 1);
    this.pasoAlcanzado = Math.max(this.pasoAlcanzado, this.pasoActual);
    this.refrescarPaso();
    if (this.esEdicion) {
      this.actualizarDiferencias();
      return;
    }
    if (this.pasoActual === SEPTIMO_PASO) {
      await this.cargarResumenPersistido();
    }
  }

  /**
   * Registra o corrige el paso 1 en el MID.
   *
   * Si la versión ya existe, el `PUT` reemplaza los campos del paso 1 sobre la
   * misma solicitud. Así el usuario puede corregir la vigencia, la unidad o la
   * necesidad sin crear otro registro.
   */
  private async sincronizarPaso1(): Promise<boolean> {
    if (this.registrando()) {
      return false;
    }
    this.registrando.set(true);
    try {
      const contexto = await this.contextoPaso1();
      if (!contexto) {
        return false;
      }
      const version = this.versionId();
      const data =
        version === null
          ? await firstValueFrom(
              this.mid.crear(construirCreacionPaso1(contexto)),
            )
          : await firstValueFrom(
              this.mid.actualizar(
                version,
                construirActualizacionPaso1(contexto),
              ),
            );
      this.aplicarRespuestaMid(data);
      this.marcarSincronizado();
      return true;
    } catch (error) {
      this.mostrarErrorMid(error, "No fue posible registrar la solicitud");
      return false;
    } finally {
      this.registrando.set(false);
    }
  }

  /** Completa o corrige el paso 2 sobre la versión vigente. */
  private async sincronizarPaso2(): Promise<boolean> {
    if (this.registrando()) {
      return false;
    }
    this.registrando.set(true);
    try {
      const contexto = await this.contextoPaso1();
      if (!contexto) {
        return false;
      }
      const datos = this.datosPaso2();
      if (!datos) {
        void this.alerta.showAlert(
          "Paso 2 incompleto",
          "Complete dependencias, fechas y criterio de selección antes de guardar el paso 2.",
        );
        return false;
      }
      const version = this.versionId();
      const data =
        version === null
          ? await firstValueFrom(
              this.mid.crear(construirCreacionConPaso2(contexto, datos)),
            )
          : await firstValueFrom(
              this.mid.actualizar(
                version,
                construirActualizacionPaso2(contexto, datos),
              ),
            );
      this.aplicarRespuestaMid(data);
      this.marcarSincronizado();
      return true;
    } catch (error) {
      this.mostrarErrorMid(error, "No fue posible actualizar la solicitud");
      return false;
    } finally {
      this.registrando.set(false);
    }
  }

  /** Contexto común del MID: usuario, unidad y cruce de SICAPITAL. */
  private async contextoPaso1(): Promise<ContextoPaso1Mid | null> {
    const cruce = this.resultadoCruce();
    if (!cruce) {
      void this.alerta.showAlert(
        "Paso 1 incompleto",
        "Seleccione una necesidad y complete el cruce con SICAPITAL antes de guardar.",
      );
      return null;
    }
    const valor = String(
      this.necesidadForm.get("unidadEjecutora")?.value ?? "",
    );
    const unidad = this.unidadesEjecutoras().find(
      (opcion) => (opcion.codigo ?? String(opcion.id)) === valor,
    );
    if (!unidad) {
      void this.alerta.showAlert(
        "Unidad ejecutora no válida",
        "Seleccione una unidad ejecutora del catálogo antes de guardar.",
      );
      return null;
    }
    let usuarioId: number;
    try {
      usuarioId = await this.usuario.getPersonaId();
    } catch {
      void this.alerta.showAlert(
        "Sesión no identificada",
        "No fue posible identificar al usuario de la sesión. Inicie sesión nuevamente.",
      );
      return null;
    }
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
      void this.alerta.showAlert(
        "Sesión no identificada",
        "El identificador del usuario de la sesión no es válido.",
      );
      return null;
    }
    return { usuarioId, unidadEjecutoraId: unidad.id, cruce };
  }

  /** Datos mínimos del paso 2 para el MID. */
  private datosPaso2(): DatosPaso2Mid | null {
    const datos = this.datosGeneralesForm.getRawValue() as {
      dependenciaSolicitante?: number | null;
      dependenciaDestino?: number | null;
      fechaApertura?: string;
      fechaCierre?: string;
      criterioSeleccion?: string;
      planAccion?: string;
    };
    const solicitante = Number(datos.dependenciaSolicitante);
    const destino = Number(datos.dependenciaDestino);
    const criterio = String(datos.criterioSeleccion ?? "");
    if (
      !Number.isSafeInteger(solicitante) ||
      solicitante <= 0 ||
      !Number.isSafeInteger(destino) ||
      destino <= 0 ||
      !datos.fechaApertura ||
      !datos.fechaCierre ||
      !textoPlanoDesdeHtml(criterio).trim()
    ) {
      return null;
    }
    return {
      dependenciaSolicitanteId: solicitante,
      dependenciaDestinoId: destino,
      fechaApertura: datos.fechaApertura,
      fechaCierre: datos.fechaCierre,
      criterioSeleccion: criterio,
      planAccion: String(datos.planAccion ?? ""),
    };
  }

  private aplicarRespuestaMid(data: SolicitudCotizacionData): void {
    this.versionId.set(data.Id);
    this.solicitudId.set(data.SolicitudId);
  }

  private marcarSincronizado(): void {
    this.estadoMensaje.set("Borrador guardado en el sistema");
    this.estadoDetalle.set(
      "Cambios parciales persistidos en estado BORRADOR · Sesión cifrada SSL 256-bit Universidad Distrital",
    );
  }

  private mostrarErrorMid(error: unknown, titulo: string): void {
    const mensaje =
      error instanceof SolicitudCotizacionMidError
        ? error.message
        : "No fue posible sincronizar el borrador con el sistema.";
    this.estadoMensaje.set("No fue posible sincronizar el borrador");
    this.estadoDetalle.set(mensaje);
    void this.alerta.showAlert(titulo, mensaje);
  }

  /** Revalida el paso 3 tras una actualización de ítems desde su componente. */
  alCambiarItems(): void {
    this.itemsForm.updateValueAndValidity();
    if (this.esEdicion) {
      this.actualizarDiferencias();
    }
  }

  /** Vuelve al paso anterior o al listado desde el paso 1. */
  async regresar(): Promise<void> {
    if (this.registrando()) {
      return;
    }
    if (this.pasoActual > PRIMER_PASO) {
      if (!this.esEdicion && !(await this.sincronizarPasoActual())) {
        return;
      }
      this.pasoActual -= 1;
      this.refrescarPaso();
      return;
    }
    if (this.esEdicion) {
      this.salirEdicion();
      return;
    }
    void this.router.navigate(["cotizaciones", "solicitudes"]);
  }

  /**
   * Acción del botón principal. En los pasos 1 a 6 avanza; en el paso 7 delega
   * en el componente de revisión, que abre el diálogo de confirmación.
   */
  finalizarPaso(): void {
    if (this.esEdicion) {
      // En la edición, el paso 7 tiene su propio pie (justificación y
      // guardado); la barra del asistente no ofrece "Procesar solicitud".
      if (this.pasoActual !== SEPTIMO_PASO) {
        void this.continuar();
      }
      return;
    }
    if (this.pasoActual === SEPTIMO_PASO) {
      const pasoPendiente = this.pasoPendienteValidacion;
      if (pasoPendiente !== null) {
        this.pasoActual = pasoPendiente;
        this.refrescarPaso();
        this.asistenteForm
          .get(this.grupoFormularioPorPaso(pasoPendiente))
          ?.markAllAsTouched();
        const nombrePaso =
          this.pasos.find((paso) => paso.numero === pasoPendiente)?.nombre ??
          `Paso ${pasoPendiente}`;
        const pendiente = this.validacionFinal.find(
          (validacion) => !validacion.cumple,
        );
        void this.alerta.showAlert(
          pendiente?.estado === "pendiente"
            ? "Cambios pendientes de guardar"
            : "Solicitud incompleta",
          pendiente?.estado === "pendiente"
            ? `Guarde los cambios pendientes de ${nombrePaso} antes de procesar.`
            : `Corrija las validaciones pendientes de ${nombrePaso} antes de procesar.`,
        );
        return;
      }
      this.pasoRevision?.procesar();
      return;
    }
    void this.continuar();
  }

  private grupoFormularioPorPaso(paso: number): string {
    switch (paso) {
      case PRIMER_PASO:
        return "necesidad";
      case SEGUNDO_PASO:
        return "datosGenerales";
      case TERCER_PASO:
        return "items";
      case CUARTO_PASO:
        return "contratacion";
      case QUINTO_PASO:
        return "proveedores";
      case SEXTO_PASO:
        return "documentos";
      default:
        return "";
    }
  }

  /** Subtítulo del botón "Procesar solicitud" (proveedores objetivo reales). */
  get subtituloProcesar(): string {
    const proveedores = this.proveedoresCoincidentes();
    if (proveedores == null) {
      return "";
    }
    return proveedores === 1
      ? "1 proveedor objetivo"
      : `${proveedores} proveedores objetivo`;
  }

  /** Marca la solicitud como radicada tras la confirmación del paso 7. */
  alRadicar(radicacion: ResumenRadicacion): void {
    this.revisionForm.patchValue({
      radicado: radicacion.numeroCotizacion,
      radicada: true,
    });
  }

  /** Sincroniza la vista del paso 7 (revisión ↔ éxito). */
  alCambiarVistaExitosa(exitosa: boolean): void {
    this.vistaExitosa.set(exitosa);
  }

  /** Navega al listado de solicitudes de cotización. */
  irAMisSolicitudes(): void {
    void this.router.navigate(["cotizaciones", "solicitudes"]);
  }

  alCambiarEstadoCruce(estado: EstadoCruce): void {
    this.estadoCruce.set(estado);
  }

  alCambiarAcuerdo(aceptado: boolean): void {
    this.acuerdoAceptado.set(aceptado);
  }

  alCambiarResultadoCruce(resultado: ResultadoCruce | null): void {
    this.resultadoCruce.set(resultado);
    // La vigencia del cruce determina el año del calendario de festivos.
    this.cargarCalendario();
  }

  /**
   * Guarda el borrador en el MID.
   *
   * En creación, la primera vez crea la solicitud con los mínimos del paso 1
   * (POST) y después cada pulsación envía un PUT parcial con los campos
   * diligenciados. En edición de un borrador real guarda el avance sobre la
   * misma versión. No se usa almacenamiento local.
   */
  async guardarBorrador(): Promise<void> {
    if (this.registrando()) {
      return;
    }
    if (this.esEdicion) {
      await this.guardarAvanceEdicion();
      return;
    }
    if (this.versionId() === null) {
      const ok = await this.sincronizarPaso1();
      if (ok) {
        void this.alerta.showAlert(
          "Borrador guardado",
          "La solicitud quedó registrada en estado Borrador en el sistema.",
        );
      }
      return;
    }
    await this.esperarOperacionPaso4();
    await this.pasoProveedores?.asegurarSniesSincronizado();
    await this.pasoDocumentos?.asegurarSincronizado();
    const ok = await this.guardarParcialMid(true);
    if (ok && this.pasoActual === SEPTIMO_PASO) {
      await this.cargarResumenPersistido();
    }
  }
}
