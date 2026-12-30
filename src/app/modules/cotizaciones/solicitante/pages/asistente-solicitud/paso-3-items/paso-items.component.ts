import {
  Component,
  DestroyRef,
  ElementRef,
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
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from "@angular/forms";
import { finalize, map, Observable } from "rxjs";
import { AlertService } from "src/app/shared/services/alert.service";
import { UserService } from "src/app/core/services/user.service";
import {
  BalanceMasivo,
  CANTIDAD_MINIMA,
  ESTRUCTURAS_PLANTILLA,
  ETIQUETAS_TIPO_NECESIDAD,
  ItemSolicitud,
  MAX_ARCHIVO_MB,
  MIN_CARACTERES_DESCRIPCION_ITEM,
  MIN_CARACTERES_NOMBRE_ITEM,
  ModoRegistro,
  OpcionUnidadMedida,
  PLANTILLA_MASIVA,
  TIPOS_ITEM,
  TipoItem,
  formatoCantidad,
  formatoTamano,
  resumirItems,
} from "../../../../models/items.model";
import { OpcionCatalogo, RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import { RegistroPersonaJuridicaUnspscService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-unspsc.service";
import {
  CargueMasivoError,
  SolicitudItemsMidService,
} from "src/app/modules/cotizaciones/services/solicitud-items-mid.service";
import { SolicitudCotizacionMidError } from "src/app/modules/cotizaciones/services/solicitud-cotizacion-mid.service";
import {
  archivoABase64,
  prepararCargue,
} from "src/app/modules/cotizaciones/services/cargue-masivo-plantilla";
import { ResultadoCargueMasivo } from "src/app/modules/cotizaciones/models/cargue-masivo.model";
import { filasRechazadas, rechazosDesdeLote } from "./rechazos-cargue";
import { environment } from "src/environments/environment";
import {
  AccionItem,
  mensajeErrorItem,
} from "src/app/modules/cotizaciones/models/items-mid-mensajes";
import {
  ItemSolicitudEntrada,
  ItemSolicitudMidCreacion,
  ItemSolicitudMidEdicion,
  construirCreacionItemMid,
  construirEdicionItemMid,
  esEnteroPositivo,
  itemDesdeMid,
} from "src/app/modules/cotizaciones/models/items-mid.mapper";

/** Máximo de ítems que caben en una página de la tabla (mockup: 5). */
const ITEMS_POR_PAGINA = 5;

type TipoBusquedaCatalogo = "CIIU" | "UNSPSC";

/** true si el id de la tabla es un entero positivo, es decir, el `Id` que devolvió el MID. */
function esIdMid(id: string): boolean {
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

/** true cuando el MID no confirmó si la operación se completó (502 o sin respuesta). */
function resultadoIncierto(error: unknown): boolean {
  return (
    error instanceof SolicitudCotizacionMidError &&
    (error.status === 502 || error.status === 0)
  );
}

/**
 * Validador del paso 3: exige al menos un ítem en el pliego.
 *
 * Es un validador de grupo porque el paso se considera completo cuando la
 * lista de ítems (cargados o diligenciados) deja de estar vacía.
 */
export function alMenosUnItem(): ValidatorFn {
  return (grupo: AbstractControl): ValidationErrors | null => {
    const lista = grupo.get("registros")?.value;
    return Array.isArray(lista) && lista.length > 0 ? null : { sinItems: true };
  };
}

/**
 * Validador de longitud mínima sobre el texto plano de un control.
 *
 * A diferencia del validador del paso 2 (que limpia etiquetas HTML del editor
 * enriquecido), los campos del paso 3 son texto plano y bastan un trim.
 */
export function minCaracteresTexto(minimo: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const texto = String(control.value ?? "").trim();
    if (!texto) {
      return { required: true };
    }
    return texto.length >= minimo ? null : { minCaracteres: { minimo } };
  };
}

/**
 * Paso 3 del asistente: "Bienes y servicios a cotizar".
 *
 * Replica las tres vistas del mockup aprobado sobre un mismo componente:
 * registro individual, parámetros del cargue masivo y resultado del lote
 * importado. El modo, el formulario individual y la lista de ítems viven en el
 * subgrupo `items` del formulario raíz para que el borrador los conserve.
 */
@Component({
  selector: "paso-items",
  templateUrl: "./paso-items.component.html",
  styleUrls: ["./paso-items.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class PasoItemsComponent implements OnInit {
  readonly tipos = TIPOS_ITEM;
  unidades: readonly OpcionUnidadMedida[] = [];
  readonly catalogoBusqueda = signal<readonly {
    tipo: TipoBusquedaCatalogo;
    codigo: string;
    etiqueta: string;
  }[]>([]);
  readonly estructuras = ESTRUCTURAS_PLANTILLA;
  readonly plantillaMasiva = PLANTILLA_MASIVA;
  readonly maxArchivoMb = MAX_ARCHIVO_MB;
  readonly minNombre = MIN_CARACTERES_NOMBRE_ITEM;
  readonly minDescripcion = MIN_CARACTERES_DESCRIPCION_ITEM;
  readonly etiquetasTipo = ETIQUETAS_TIPO_NECESIDAD;
  readonly formatoCantidad = formatoCantidad;

  /** Tarjetas del selector de modo de registro (tarjeta 1). */
  readonly modos = [
    {
      valor: "individual" as ModoRegistro,
      icono: "add_box",
      titulo: "Solo un elemento",
      descripcion:
        "Diligencie el formulario para registrar ítems individualmente con sus especificaciones técnicas y unidades de entrega.",
      disponible: true,
    },
    {
      valor: "masivo" as ModoRegistro,
      icono: "upload_file",
      titulo: "Cargue masivo de elementos",
      descripcion:
        "Importe múltiples bienes o servicios mediante la plantilla institucional oficial en formato Excel (.xlsx).",
      disponible: true,
    },
  ];

  /** Subgrupo `items` del `FormGroup` raíz del asistente. */
  @Input({ required: true }) form!: FormGroup;

  /**
   * Identificador de la versión en el MID (`hist_mst_id`). Null mientras el
   * borrador no se ha guardado en el MID: en ese caso las acciones de ítems no
   * escriben y piden guardar el borrador primero.
   */
  @Input() versionId: number | null = null;

  /** Notifica al asistente cuando cambia la lista que determina la validez. */
  @Output() itemsCambiados = new EventEmitter<void>();

  @ViewChild("archivo") private entradaArchivo?: ElementRef<HTMLInputElement>;

  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerta = inject(AlertService);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly unspsc = inject(RegistroPersonaJuridicaUnspscService);
  private readonly midItems = inject(SolicitudItemsMidService);
  private readonly usuarioSesion = inject(UserService);

  /** Ítems agregados al pliego (alimenta la tabla consolidada). */
  readonly items = signal<readonly ItemSolicitud[]>([]);

  /** Catálogo asociado a la selección Bien/Servicio. */
  readonly tipoBusqueda = signal<TipoBusquedaCatalogo>("CIIU");

  /** Nombre actualmente seleccionado en el ítem (para conservar valores heredados). */
  private readonly nombreActual = signal("");

  /** Subformulario del ítem individual (creado una sola vez). */
  readonly itemForm: FormGroup;

  /** Nombre del archivo elegido para el cargue masivo. */
  readonly nombreArchivo = signal("");

  /** Archivo elegido para el cargue masivo, que se envía al MID al procesarlo. */
  private archivoSeleccionado: File | null = null;

  /** Tamaño legible del archivo elegido. */
  readonly tamanoArchivo = signal("");

  /** Balance del último cargue procesado (vista de resultado). */
  readonly balance = signal<BalanceMasivo | null>(null);

  /** true mientras se simula el procesamiento del archivo. */
  readonly procesando = signal(false);

  /** Peticiones de ítems en curso (altas, ediciones, bajas y recargas). */
  readonly operacionesPendientes = signal(0);

  /** Id del ítem que se está editando en el formulario individual. */
  readonly editandoId = signal<string | null>(null);

  /** Página activa de la tabla de ítems aceptados. */
  readonly pagina = signal(1);

  /** Filtro de texto de la tabla de resultados. */
  readonly filtro = signal("");

  /** Dispara el recálculo cuando cambian modo o ítems. */
  private readonly marcas = signal(0);

  /**
   * Mensaje del último 409 del MID. Con valor, las acciones de escritura quedan
   * deshabilitadas porque la versión ya no está en Borrador.
   */
  readonly estadoBloqueo = signal<string | null>(null);

  /** true cuando el MID bloqueó las escrituras de la versión. */
  readonly accionesBloqueadas = computed(() => this.estadoBloqueo() !== null);

  /**
   * `DetSolicitudCotizacionId` de un alta cuyo POST no se confirmó (502 o error
   * de red). Un reintento lo reutiliza en lugar de leer el máximo otra vez.
   */
  private detIdPendiente: number | null = null;

  constructor() {
    this.itemForm = this.fb.group({
      tipo: ["bien", Validators.required],
      nombre: [
        "",
        [Validators.required, minCaracteresTexto(MIN_CARACTERES_NOMBRE_ITEM)],
      ],
      descripcion: [
        "",
        [
          Validators.required,
          minCaracteresTexto(MIN_CARACTERES_DESCRIPCION_ITEM),
        ],
      ],
      unidad: [null, Validators.required],
      cantidad: [1, [Validators.required, Validators.min(CANTIDAD_MINIMA)]],
    });
  }

  ngOnInit(): void {
    this.itemForm
      .get("nombre")
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((valor) => this.nombreActual.set(String(valor ?? "")));

    this.catalogos
      .obtenerCatalogoParametro("UND_MED_COT", "COTIZACIONES")
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (opciones) => {
          this.unidades = opciones.map((opcion) => ({
            valor: opcion.id,
            etiqueta: opcion.nombre,
            icono: "category",
          }));
          const unidad = this.itemForm.get("unidad");
          if (unidad?.value === null && this.unidades.length > 0) {
            unidad?.setValue(this.valorUnidadPredeterminada(), {
              emitEvent: false,
            });
          }
          this.recargarSiHayVersion();
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las unidades de medida.",
          );
          this.recargarSiHayVersion();
        },
      });

    this.catalogos
      .obtenerCatalogoParametro("CIIU")
      .pipe(
        map((opciones) => opciones.map((opcion) => this.opcionCiiu(opcion))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (opciones) => {
          this.catalogoBusqueda.update((actuales) => [
            ...actuales.filter((opcion) => opcion.tipo !== "CIIU"),
            ...opciones,
          ]);
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar el catálogo CIIU.",
          );
        },
      });
    this.unspsc
      .obtenerCatalogo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (opciones) => {
          this.catalogoBusqueda.update((actuales) => [
            ...actuales.filter((opcion) => opcion.tipo !== "UNSPSC"),
            ...opciones.map((opcion) => ({
              tipo: "UNSPSC" as const,
              codigo: opcion.codigo,
              etiqueta: `${opcion.codigo} - ${opcion.titulo}`,
            })),
          ]);
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar el catálogo UNSPSC.",
          );
        },
      });

    // Restaura los ítems que el borrador dejó en el formulario.
    const guardados = this.controlOpcional("registros")?.value;
    if (Array.isArray(guardados) && guardados.length > 0) {
      this.items.set(guardados as readonly ItemSolicitud[]);
    }

    // Un borrador guardado en modo masivo vuelve al registro individual.
    const modo = this.controlOpcional("modo");
    if (modo?.value === "masivo") {
      modo.setValue("individual", { emitEvent: false });
    }
    modo?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.alCambiarModo());
  }

  // ── Estado derivado ──────────────────────────────────────────────────────

  /** Modo de registro activo ("individual" o "masivo"). */
  readonly modo = computed<ModoRegistro>(() => {
    this.marcas();
    const valor = String(this.controlOpcional("modo")?.value ?? "individual");
    return valor === "masivo" ? "masivo" : "individual";
  });

  /** Resumen numérico de los ítems agregados. */
  readonly resumen = computed(() => resumirItems(this.items()));

  /** Ítems aceptados que cumplen el filtro de la vista de resultado. */
  readonly itemsFiltrados = computed(() => {
    const termino = this.filtro().trim().toLowerCase();
    if (!termino) {
      return this.items();
    }
    return this.items().filter(
      (item) =>
        item.nombre.toLowerCase().includes(termino) ||
        item.descripcion.toLowerCase().includes(termino),
    );
  });

  /** Opciones locales del catálogo según clasificación (bien/servicio). */
  readonly opcionesCatalogoFiltradas = computed(() =>
    this.catalogoBusqueda().filter(
      (opcion) => opcion.tipo === this.tipoBusqueda(),
    ),
  );

  /**
   * Opciones del selector de nombre. Añade el valor actual cuando no existe en
   * el catálogo (ítems heredados o diligenciados antes del catálogo local).
   */
  readonly opcionesNombre = computed(() => {
    const opciones = this.opcionesCatalogoFiltradas();
    const nombre = this.nombreActual().trim();
    if (!nombre || opciones.some((opcion) => opcion.etiqueta === nombre)) {
      return opciones;
    }
    return [{ etiqueta: nombre }, ...opciones];
  });

  /** Número total de páginas de la tabla de resultados. */
  readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.itemsFiltrados().length / ITEMS_POR_PAGINA)),
  );

  /** Ítems visibles en la página activa. */
  readonly itemsPagina = computed(() => {
    const inicio = (this.pagina() - 1) * ITEMS_POR_PAGINA;
    return this.itemsFiltrados().slice(inicio, inicio + ITEMS_POR_PAGINA);
  });

  /** Rango visible en la tabla ("1–5 de 18"). */
  readonly rangoPagina = computed(() => {
    const total = this.itemsFiltrados().length;
    if (!total) {
      return { desde: 0, hasta: 0, total };
    }
    const desde = (this.pagina() - 1) * ITEMS_POR_PAGINA + 1;
    return {
      desde,
      hasta: Math.min(desde + ITEMS_POR_PAGINA - 1, total),
      total,
    };
  });

  /** Lista de páginas para el paginador del mockup. */
  readonly paginas = computed(() =>
    Array.from({ length: this.totalPaginas() }, (_, indice) => indice + 1),
  );

  /** Icono de cada tipo de ítem ("devices" / "build"). */
  iconoTipo(tipo: TipoItem): string {
    return tipo === "bien" ? "devices" : "build";
  }

  /** Etiqueta legible del tipo ("Bien" / "Servicio"). */
  etiquetaTipo(tipo: TipoItem): string {
    return tipo === "bien" ? "Bien" : "Servicio";
  }

  /** true si el campo ya recibió interacción y es inválido. */
  mostrarError(nombre: string, form: FormGroup): boolean {
    const control = form.get(nombre);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  /** Actualiza el catálogo según Bien/Servicio y limpia la selección anterior. */
  seleccionarTipoNecesidad(tipo: string): void {
    if (tipo !== "bien" && tipo !== "servicio") {
      return;
    }
    const tipoBusqueda: TipoBusquedaCatalogo =
      tipo === "bien" ? "CIIU" : "UNSPSC";
    if (this.tipoBusqueda() !== tipoBusqueda) {
      this.tipoBusqueda.set(tipoBusqueda);
      this.itemForm.get("nombre")?.setValue("");
    }
    this.itemForm.patchValue({ tipo });
  }

  private opcionCiiu(opcion: OpcionCatalogo): {
    tipo: "CIIU";
    codigo: string;
    etiqueta: string;
  } {
    if (!opcion.codigo) {
      throw new Error(
        `El parámetro CIIU con Id ${opcion.id} no contiene CodigoAbreviacion.`,
      );
    }
    return {
      tipo: "CIIU",
      codigo: opcion.codigo,
      etiqueta: `${opcion.codigo} - ${opcion.nombre}`,
    };
  }

  /** true cuando el archivo del cargue ya fue elegido. */
  get hayArchivo(): boolean {
    return !!this.controlOpcional("archivo")?.value;
  }

  // ── Ítem individual ──────────────────────────────────────────────────────

  /**
   * Registra el ítem diligenciado en el MID, o guarda la edición del ítem en
   * curso. La tabla cambia solo con la respuesta del MID.
   *
   * Sin versión no hay escritura: se pide guardar el borrador primero.
   */
  async agregarItem(form: FormGroup): Promise<void> {
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const valores = form.getRawValue() as {
      tipo: TipoItem;
      nombre: string;
      descripcion: string;
      unidad: number;
      cantidad: number;
    };
    const unidad = this.unidades.find(
      (opcion) => opcion.valor === valores.unidad,
    );
    if (!unidad) {
      this.alerta.showAlert(
        "Unidad no disponible",
        "Seleccione una unidad de medida disponible en el catálogo.",
      );
      return;
    }
    const versionId = this.versionId;
    if (versionId === null) {
      this.avisarSinVersion();
      return;
    }

    const entrada: ItemSolicitudEntrada = {
      tipo: valores.tipo,
      nombre: valores.nombre,
      descripcion: valores.descripcion,
      unidadId: unidad.valor,
      cantidad: Number(valores.cantidad),
    };
    const usuarioId = await this.usuarioDeSesion();
    if (usuarioId === null) {
      return;
    }
    const id = this.editandoId();
    if (id) {
      this.guardarEdicion(versionId, id, entrada, form, usuarioId);
    } else {
      this.registrarNuevo(versionId, entrada, form, usuarioId);
    }
  }

  /**
   * Lee el persona_id de la sesión, que el MID registra como usuario de
   * auditoría. Si no está disponible, avisa y devuelve null para no escribir.
   */
  private async usuarioDeSesion(): Promise<number | null> {
    const usuarioId = await this.usuarioSesion.getPersonaId().catch(() => null);
    if (usuarioId !== null && esEnteroPositivo(usuarioId)) {
      return usuarioId;
    }
    this.alerta.showAlert(
      "Usuario no disponible",
      "No fue posible identificar al usuario de la sesión. Renueve la sesión e intente nuevamente.",
    );
    return null;
  }

  /** Quita un ítem del pliego en el MID y, al confirmarse, de la tabla. */
  eliminarItem(id: string): void {
    const versionId = this.versionId;
    if (versionId === null) {
      this.avisarSinVersion();
      return;
    }
    if (!esIdMid(id)) {
      this.avisarItemNoGuardado();
      return;
    }
    this.rastrear(this.midItems.eliminar(versionId, Number(id))).subscribe({
      next: () => {
        this.items.update((lista) => lista.filter((item) => item.id !== id));
        if (this.editandoId() === id) {
          this.cancelarEdicion();
        }
        this.sincronizarLista();
        this.pagina.update((actual) => Math.min(actual, this.totalPaginas()));
      },
      error: (error: unknown) => this.tratarErrorEscritura(error, "eliminar"),
    });
  }

  /** Copia un ítem existente al formulario para editarlo en el lugar. */
  editarItem(item: ItemSolicitud): void {
    this.controlOpcional("modo")?.setValue("individual");
    this.editandoId.set(item.id);
    this.tipoBusqueda.set(item.tipo === "bien" ? "CIIU" : "UNSPSC");
    this.itemForm.reset({
      tipo: item.tipo,
      nombre: item.nombre,
      descripcion: item.descripcion,
      unidad: this.valorUnidadParaEdicion(item),
      cantidad: item.cantidad,
    });
  }

  /** Abandona la edición en curso y limpia el formulario individual. */
  cancelarEdicion(): void {
    this.editandoId.set(null);
    this.itemForm.reset({
      tipo: this.itemForm.value.tipo,
      nombre: "",
      descripcion: "",
      unidad: this.valorUnidadPredeterminada(),
      cantidad: 1,
    });
  }

  private valorUnidadPredeterminada(): number | null {
    const predeterminada = this.unidades.find((unidad) => {
      const etiqueta = unidad.etiqueta.trim().toUpperCase();
      return etiqueta === "UNIDAD" || etiqueta === "UND" || etiqueta === "UN";
    });
    return predeterminada?.valor ?? this.unidades[0]?.valor ?? null;
  }

  private valorUnidadParaEdicion(item: ItemSolicitud): number | null {
    if (
      item.unidadId !== undefined &&
      this.unidades.some((unidad) => unidad.valor === item.unidadId)
    ) {
      return item.unidadId;
    }
    return (
      this.unidades.find(
        (unidad) =>
          unidad.etiqueta === item.unidad ||
          String(unidad.valor) === item.unidad,
      )?.valor ?? null
    );
  }

  // ── Cargue masivo ────────────────────────────────────────────────────────

  /** Abre el explorador de archivos del sistema. */
  seleccionarArchivo(): void {
    this.entradaArchivo?.nativeElement.click();
  }

  /** Valida y registra el archivo elegido en el explorador. */
  alElegirArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = "";
    if (!archivo) {
      return;
    }

    if (!archivo.name.toLowerCase().endsWith(".xlsx")) {
      this.alerta.showAlert(
        "Formato no admitido",
        "Solo se aceptan archivos de Excel con extensión .xlsx.",
      );
      return;
    }

    if (archivo.size > MAX_ARCHIVO_MB * 1024 * 1024) {
      this.alerta.showAlert(
        "Archivo demasiado grande",
        `El archivo supera el tamaño máximo admitido (${MAX_ARCHIVO_MB} MB).`,
      );
      return;
    }

    this.nombreArchivo.set(archivo.name);
    this.tamanoArchivo.set(formatoTamano(archivo.size));
    this.archivoSeleccionado = archivo;
    this.controlOpcional("archivo")?.setValue(archivo.name);
  }

  /** Quita el archivo elegido antes de procesarlo. */
  descartarArchivo(): void {
    this.archivoSeleccionado = null;
    this.nombreArchivo.set("");
    this.tamanoArchivo.set("");
    this.controlOpcional("archivo")?.setValue("");
  }

  /**
   * Procesa la plantilla elegida: valida el tope, la envía al MID y muestra el
   * resultado. Mientras espera al MID bloquea el portal.
   */
  cargarItems(): void {
    const archivo = this.archivoSeleccionado;
    if (!archivo || this.procesando()) {
      return;
    }
    const versionId = this.versionId;
    if (versionId === null) {
      this.avisarSinVersion();
      return;
    }
    this.procesando.set(true);
    this.alerta.mostrarEspera(
      "Procesando la plantilla",
      "No cierre ni recargue la página.",
    );
    void this.enviarPlantilla(versionId, archivo);
  }

  /**
   * Valida la plantilla y la envía al MID con el persona_id de la sesión y el
   * enlace de la plantilla configurado. No reintenta: el resultado es el que
   * informa el MID.
   */
  private async enviarPlantilla(versionId: number, archivo: File): Promise<void> {
    const enlace = environment.PLANTILLA_ITEMS_ENLACE.trim();
    if (!enlace) {
      this.terminarProcesamiento();
      this.alerta.showAlert(
        "Plantilla no disponible",
        "La plantilla oficial aún no está disponible para el cargue masivo.",
      );
      return;
    }

    let contenido: ArrayBuffer;
    try {
      contenido = await archivo.arrayBuffer();
      prepararCargue(contenido);
    } catch (error) {
      this.terminarProcesamiento();
      this.alerta.showAlert(
        "Plantilla no válida",
        error instanceof Error ? error.message : "No fue posible leer la plantilla.",
      );
      return;
    }

    const usuarioId = await this.usuarioDeSesion();
    if (usuarioId === null) {
      this.terminarProcesamiento();
      return;
    }

    this.midItems
      .cargarPlantilla(versionId, {
        base64data: archivoABase64(contenido),
        enlace_plantilla: enlace,
        UsuarioCreacionId: usuarioId,
      })
      .subscribe({
        next: (resultado) => {
          this.terminarProcesamiento();
          this.mostrarResultado(resultado, archivo);
          this.recargarDesdeMid();
        },
        error: (error: unknown) => {
          this.terminarProcesamiento();
          this.tratarErrorCargue(error);
        },
      });
  }

  /** Nombre del ítem incorporado, tomado de la lista que devolvió el MID tras el cargue. */
  nombreIncorporado(histDetId: number): string {
    const item = this.items().find((candidato) => candidato.id === String(histDetId));
    return item?.nombre ?? "No disponible en la lista";
  }

  /** Quita el estado de procesamiento y cierra el aviso de espera. */
  private terminarProcesamiento(): void {
    this.procesando.set(false);
    this.alerta.cerrarEspera();
  }

  /** Muestra el balance del lote con el estado que corresponde a sus filas. */
  private mostrarResultado(resultado: ResultadoCargueMasivo, archivo: File): void {
    const aceptados = resultado.lote.Correctos.length;
    const rechazados = filasRechazadas(resultado.lote.Erróneos);
    let estado: BalanceMasivo["estado"] = "observaciones";
    if (aceptados === 0) {
      estado = "fallido";
    } else if (rechazados === 0) {
      estado = "exito";
    }
    this.balance.set({
      estado,
      aceptados,
      rechazados,
      total: aceptados + rechazados,
      archivo: archivo.name,
      tamano: formatoTamano(archivo.size),
      rechazos: rechazosDesdeLote(resultado.lote.Erróneos),
      creados: resultado.lote.Correctos.map((fila) => ({
        fila: fila.Idx,
        detalleId: fila.DetSolicitudCotizacionId,
        histDetId: fila.HistDetSolicitudCotizacionId,
      })),
    });
    this.controlOpcional("procesado")?.setValue(true);
    this.pagina.set(1);
    this.filtro.set("");
  }

  /**
   * Muestra el error del cargue. Un resultado desconocido recarga la lista para
   * que el usuario vea lo que sí se creó; un 409 bloquea las escrituras.
   */
  private tratarErrorCargue(error: unknown): void {
    if (!(error instanceof CargueMasivoError)) {
      this.alerta.showAlert(
        "Cargue no procesado",
        "No fue posible enviar la plantilla. Intente nuevamente.",
      );
      return;
    }
    if (error.resultadoDesconocido) {
      this.recargarDesdeMid({
        alRecargar: () =>
          this.alerta.showAlert("Resultado del cargue desconocido", error.message),
        alFallar: () =>
          this.alerta.showAlert(
            "Resultado del cargue desconocido",
            `${error.message} Tampoco fue posible recargar la lista.`,
          ),
      });
      return;
    }
    if (error.status === 409) {
      this.estadoBloqueo.set(error.message);
      this.alerta.showAlert("Solicitud no editable", error.message);
      return;
    }
    if (error.lote) {
      this.recargarDesdeMid({
        alRecargar: () =>
          this.alerta.showAlert("Resultado no registrado", error.message),
        alFallar: () =>
          this.alerta.showAlert(
            "Resultado no registrado",
            `${error.message} Tampoco fue posible recargar la lista.`,
          ),
      });
      return;
    }
    this.alerta.showAlert("No fue posible procesar la plantilla", error.message);
  }


  /** Vuelve a la vista de parámetros del cargue masivo. */
  cargarArchivoCorregido(): void {
    this.balance.set(null);
    this.descartarArchivo();
    this.controlOpcional("procesado")?.setValue(false);
    this.alerta.showAlert(
      "Solo registros corregidos",
      "El nuevo archivo debe contener solo los registros corregidos. Los registros ya cargados se conservan en la solicitud; si se incluyen de nuevo, se duplicarán.",
    );
  }

  /** Descarga simulada de la plantilla institucional o del reporte de errores. */
  descargarPlantilla(motivo = "plantilla (.xlsx)"): void {
    this.alerta.showAlert(
      "Descarga no disponible",
      `La descarga del archivo de ${motivo} se habilitará cuando se tenga la plantilla ya definida.`,
    );
  }

  // ── Paginación y filtro ──────────────────────────────────────────────────

  irAPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }
    this.pagina.set(pagina);
  }

  alFiltrar(evento: Event): void {
    this.filtro.set((evento.target as HTMLInputElement).value);
    this.pagina.set(1);
  }

  /** true cuando ya hay un cargue procesado. */
  get hayResultado(): boolean {
    return !!this.balance();
  }

  /** Título del estado del balance, con el mismo criterio que plan_anual_auditoria_mf. */
  get etiquetaEstado(): string {
    const estado = this.balance()?.estado;
    if (estado === "exito") {
      return "Cargue exitoso";
    }
    return estado === "observaciones"
      ? "Cargue con observaciones"
      : "Cargue fallido";
  }

  /** Porcentaje de registros aceptados sobre el total ("85.7" → "85.7"). */
  porcentajeExito(): string {
    const balance = this.balance();
    if (!balance || !balance.total) {
      return "0";
    }
    return this.formatearPorcentaje(balance.aceptados / balance.total);
  }

  /** Porcentaje de registros rechazados sobre el total ("14.3"). */
  porcentajeRechazo(): string {
    const balance = this.balance();
    if (!balance || !balance.total) {
      return "0";
    }
    return this.formatearPorcentaje(balance.rechazados / balance.total);
  }

  /** Cambia el modo de registro desde las tarjetas del selector. */
  seleccionarModo(modo: ModoRegistro): void {
    this.controlOpcional("modo")?.setValue(modo);
  }

  // ── Apoyo ────────────────────────────────────────────────────────────────

  private alCambiarModo(): void {
    this.marcas.update((n) => n + 1);
    this.controlOpcional("procesado")?.setValue(false);
    this.balance.set(null);
    this.pagina.set(1);
  }

  /**
   * Escribe la lista de ítems en el control `registros` del formulario.
   *
   * El paso 3 guarda los ítems como un arreglo plano (no `FormArray`) para que
   * el borrador pueda restaurarlos con un simple `patchValue`.
   */
  private sincronizarLista(): void {
    this.controlOpcional("registros")?.setValue([...this.items()]);
    this.form.updateValueAndValidity();
    this.itemsCambiados.emit();
  }

  /** Convierte una fracción (0.857) en porcentaje legible ("85.7"). */
  private formatearPorcentaje(fraccion: number): string {
    const valor = (fraccion * 100).toFixed(1);
    return valor.endsWith(".0") ? valor.slice(0, -2) : valor;
  }


  /** Guarda la edición de un ítem ya registrado en el MID. */
  private guardarEdicion(
    versionId: number,
    id: string,
    entrada: ItemSolicitudEntrada,
    form: FormGroup,
    usuarioId: number,
  ): void {
    if (!esIdMid(id)) {
      this.avisarItemNoGuardado();
      return;
    }
    let cuerpo: ItemSolicitudMidEdicion;
    try {
      cuerpo = construirEdicionItemMid(entrada, usuarioId);
    } catch (error) {
      this.avisarDatosInvalidos(error);
      return;
    }
    this.rastrear(this.midItems.editar(versionId, Number(id), cuerpo)).subscribe({
      next: (remoto) => {
        this.items.update((lista) =>
          lista.map((item) =>
            item.id === id ? itemDesdeMid(remoto, this.unidades) : item,
          ),
        );
        this.finalizarEscritura(form);
      },
      error: (error: unknown) => this.tratarErrorEscritura(error, "editar"),
    });
  }

  /**
   * Registra un ítem nuevo. Si hay un alta pendiente de un intento anterior, la
   * lista del MID se recarga y, si ya contiene ese ítem, no se reenvía el POST.
   */
  private registrarNuevo(
    versionId: number,
    entrada: ItemSolicitudEntrada,
    form: FormGroup,
    usuarioId: number,
  ): void {
    const pendiente = this.detIdPendiente;
    if (pendiente === null) {
      this.rastrear(this.midItems.maximoDetalle(versionId)).subscribe({
        next: (maximo) => {
          const detId = maximo + 1;
          this.detIdPendiente = detId;
          this.enviarRegistro(versionId, detId, entrada, form, usuarioId);
        },
        error: (error: unknown) => this.tratarErrorEscritura(error, "agregar"),
      });
      return;
    }

    this.rastrear(this.midItems.listar(versionId)).subscribe({
      next: (remotos) => {
        this.items.set(remotos.map((remoto) => itemDesdeMid(remoto, this.unidades)));
        const confirmado = remotos.some(
          (remoto) => remoto.DetSolicitudCotizacionId === pendiente,
        );
        if (confirmado) {
          this.detIdPendiente = null;
          this.finalizarEscritura(form);
          return;
        }
        this.enviarRegistro(versionId, pendiente, entrada, form, usuarioId);
      },
      error: (error: unknown) => this.tratarErrorEscritura(error, "agregar"),
    });
  }

  /** Envía el POST del ítem con su identificador y actualiza la tabla con la respuesta. */
  private enviarRegistro(
    versionId: number,
    detId: number,
    entrada: ItemSolicitudEntrada,
    form: FormGroup,
    usuarioId: number,
  ): void {
    let cuerpo: ItemSolicitudMidCreacion;
    try {
      cuerpo = construirCreacionItemMid(entrada, detId, usuarioId);
    } catch (error) {
      this.detIdPendiente = null;
      this.avisarDatosInvalidos(error);
      return;
    }
    this.rastrear(this.midItems.registrar(versionId, cuerpo)).subscribe({
      next: (remoto) => {
        this.detIdPendiente = null;
        this.items.update((lista) => [
          ...lista,
          itemDesdeMid(remoto, this.unidades),
        ]);
        this.finalizarEscritura(form);
      },
      error: (error: unknown) => {
        if (!resultadoIncierto(error)) {
          this.detIdPendiente = null;
        }
        this.tratarErrorEscritura(error, "agregar");
      },
    });
  }

  /** Limpia el formulario, sincroniza la lista con el formulario y vuelve a la primera página. */
  private finalizarEscritura(form: FormGroup): void {
    this.editandoId.set(null);
    form.reset({
      tipo: form.get("tipo")?.value,
      nombre: "",
      descripcion: "",
      unidad: this.valorUnidadPredeterminada(),
      cantidad: 1,
    });
    this.sincronizarLista();
    this.pagina.set(1);
  }

  /**
   * Muestra el mensaje que corresponde al código del MID. Un 409 bloquea las
   * escrituras; los casos que dejan dudas sobre lo guardado recargan la lista.
   */
  private tratarErrorEscritura(error: unknown, accion: AccionItem): void {
    const resultado = mensajeErrorItem(error, accion);
    if (resultado.bloquear) {
      this.estadoBloqueo.set(resultado.mensaje);
    }
    if (!resultado.recargar) {
      this.alerta.showAlert(resultado.titulo, resultado.mensaje);
      return;
    }
    // Un solo aviso: el resultado de la operación, con la nota de recarga si también falla.
    this.recargarDesdeMid({
      alRecargar: () => this.alerta.showAlert(resultado.titulo, resultado.mensaje),
      alFallar: () =>
        this.alerta.showAlert(
          resultado.titulo,
          `${resultado.mensaje} Tampoco fue posible recargar la lista; revise la solicitud antes de reintentar.`,
        ),
    });
  }

  /**
   * Reemplaza la tabla por la lista que devuelve el MID.
   *
   * Si la recarga falla, llama a `alFallar` cuando se indica, o muestra un aviso
   * propio. Con `alRecargar`, ese callback se ejecuta solo cuando la lista llegó.
   */
  private recargarDesdeMid(opciones?: {
    alRecargar?: () => void;
    alFallar?: () => void;
  }): void {
    const versionId = this.versionId;
    if (versionId === null) {
      return;
    }
    this.rastrear(this.midItems.listar(versionId)).subscribe({
      next: (remotos) => {
        this.items.set(remotos.map((remoto) => itemDesdeMid(remoto, this.unidades)));
        this.sincronizarLista();
        this.pagina.update((actual) => Math.min(actual, this.totalPaginas()));
        opciones?.alRecargar?.();
      },
      error: () => {
        if (opciones?.alFallar) {
          opciones.alFallar();
          return;
        }
        this.alerta.showAlert(
          "Lista no disponible",
          "No fue posible cargar los ítems de la solicitud.",
        );
      },
    });
  }

  /** Carga la lista del MID cuando el borrador ya tiene versión. */
  private recargarSiHayVersion(): void {
    if (this.versionId !== null) {
      this.recargarDesdeMid();
    }
  }

  /** Pide guardar el borrador antes de escribir ítems en el MID. */
  private avisarSinVersion(): void {
    this.alerta.showAlert(
      "Guarde el borrador primero",
      "Los ítems se registran en la solicitud cuando el borrador está guardado. Guarde el borrador y vuelva a intentar.",
    );
  }

  /** Avisa que el ítem no tiene identificador del MID y no puede enviarse. */
  private avisarItemNoGuardado(): void {
    this.alerta.showAlert(
      "Ítem no guardado",
      "Este ítem no está registrado en la solicitud. Vuelva a agregarlo.",
    );
  }

  /** Muestra el motivo por el que el ítem no cumple las reglas del MID. */
  private avisarDatosInvalidos(error: unknown): void {
    this.alerta.showAlert(
      "Revise los datos del ítem",
      error instanceof Error ? error.message : "Los datos del ítem no son válidos.",
    );
  }

  /** Espera las operaciones de ítems en curso antes de abandonar el paso. */
  async asegurarSincronizado(): Promise<boolean> {
    const inicio = Date.now();
    while (
      Date.now() - inicio < 15_000 &&
      (this.procesando() || this.operacionesPendientes() > 0)
    ) {
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
    if (this.procesando() || this.operacionesPendientes() > 0) {
      this.alerta.showAlert(
        "Sincronización de ítems en curso",
        "Espere a que terminen las operaciones de ítems antes de continuar.",
      );
      return false;
    }
    return true;
  }

  private rastrear<T>(observable: Observable<T>): Observable<T> {
    this.operacionesPendientes.update((n) => n + 1);
    return observable.pipe(
      finalize(() => this.operacionesPendientes.update((n) => Math.max(0, n - 1))),
    );
  }

  private controlOpcional(nombre: string): AbstractControl | null {
    return this.form.get(nombre);
  }
}
