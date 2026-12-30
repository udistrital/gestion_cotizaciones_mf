import {
  Component,
  DestroyRef,
  Input,
  OnInit,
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
import { finalize, map, switchMap } from "rxjs";
import {
  CONDICION_CONTRAENTREGA_SUGERIDA,
  FORMA_PAGO_CONTRAENTREGA,
  MIN_CARACTERES_CONDICION,
  NORMA_MEDIO_PAGO,
  PORCENTAJE_MINIMO,
  PORCENTAJE_PAGO_UNICO,
  PORCENTAJE_TOTAL,
  OpcionContratacion,
  ParametroPago,
  calcularResumenPagos,
  esPagoUnico,
  formatoPorcentajePago,
  reglaDesembolso,
} from "../../../../models/contratacion.model";
import {
  FormaPagoRemota,
  FormaPagoSolicitudPayload,
  FormaPagoSolicitudService,
} from "src/app/modules/cotizaciones/services/forma-pago-solicitud.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";

/** Convierte el porcentaje persistido (0-1) a la escala visible 0-100. */
function porcentajePagoADisplay(valor: number): number {
  const numero = Number(valor) || 0;
  return numero > 0 && numero <= 1 ? numero * 100 : numero;
}

/** Convierte el porcentaje visible 0-100 a la fracción 0-1 del CRUD. */
function porcentajePagoAPersistir(valor: number): number {
  return Number(valor) / 100;
}

function normalizarCatalogo(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Validador del paso 4: exige al menos un parámetro de pago y que la suma de
 * los porcentajes sea exactamente el 100 %.
 *
 * Es un validador de grupo porque depende de la lista completa de parámetros.
 *
 * La contraentrega tiene su propia regla: admite **un solo** parámetro y su
 * porcentaje es fijo al 100 %, así que no basta con que la suma dé 100 %.
 */
export function sumaPorcentajes(): ValidatorFn {
  return (grupo: AbstractControl): ValidationErrors | null => {
    const lista = grupo.get("parametros")?.value;
    const formaPago = String(grupo.get("formaPago")?.value ?? "");

    if (!Array.isArray(lista) || lista.length === 0) {
      return { sinParametros: true };
    }

    if (esPagoUnico(formaPago)) {
      const porcentaje = Number(lista[0]?.porcentaje ?? 0);
      return lista.length === 1 && porcentaje === PORCENTAJE_PAGO_UNICO
        ? null
        : { pagoUnicoIncompleto: { cantidad: lista.length, porcentaje } };
    }

    const total = lista.reduce(
      (acumulado: number, parametro: ParametroPago) =>
        acumulado + Number(parametro?.porcentaje ?? 0),
      0,
    );
    return total === PORCENTAJE_TOTAL ? null : { sumaPorcentajes: { total } };
  };
}

/**
 * Validador de longitud mínima sobre el texto plano de la condición.
 *
 * La condición de pago es texto plano, así que basta un trim (mismo criterio
 * que el validador equivalente del paso 3).
 */
function minCaracteresTexto(minimo: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const texto = String(control.value ?? "").trim();
    if (!texto) {
      return { required: true };
    }
    return texto.length >= minimo ? null : { minCaracteres: { minimo } };
  };
}

/**
 * Paso 4 del asistente: "Tipo de contratación e información de pago".
 *
 * Replica las dos vistas del mockup aprobado sobre un mismo componente: el
 * estado incompleto (la suma de los porcentajes no alcanza el 100 %) y el
 * estado completo (la distribución porcentual quedó cerrada). Los selects, la
 * lista de parámetros y los cálculos viven en el subgrupo `contratacion` del
 * formulario raíz para que el borrador los conserve.
 */
@Component({
  selector: "paso-contratacion",
  templateUrl: "./paso-contratacion.component.html",
  styleUrls: ["./paso-contratacion.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class PasoContratacionComponent implements OnInit {
  readonly tiposContrato = signal<readonly OpcionContratacion[]>([]);
  readonly mediosPago = signal<readonly OpcionContratacion[]>([]);
  readonly formasPago = signal<readonly OpcionContratacion[]>([]);
  readonly normaMedioPago = NORMA_MEDIO_PAGO;
  readonly minCondicion = MIN_CARACTERES_CONDICION;
  readonly formatoPorcentaje = formatoPorcentajePago;

  /** Condición de pago sugerida para la contraentrega (placeholder). */
  readonly condicionSugerida = CONDICION_CONTRAENTREGA_SUGERIDA;

  /** Subgrupo `contratacion` del `FormGroup` raíz del asistente. */
  @Input({ required: true }) form!: FormGroup;

  /**
   * Id raíz (`mst_solicitud_cotizacion.id`) de la solicitud. Cuando existe, los
   * pagos se consultan y persisten en el MID; `null` solo ocurre en
   * solicitudes simuladas o antes de crear el borrador.
   */
  @Input() idSolicitud: number | null = null;

  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerta = inject(AlertService);
  private readonly servicioFormasPago = inject(FormaPagoSolicitudService);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);

  /** Parámetros de pago agregados (alimenta la tabla y el medidor). */
  readonly parametros = signal<readonly ParametroPago[]>([]);

  /** Registros del MID; se mantienen separados del borrador local. */
  readonly formasPagoRemotas = signal<readonly FormaPagoRemota[]>([]);
  readonly solicitudIdRemota = signal<number | null>(null);

  /** Identificador del parámetro que se encuentra en edición. */
  readonly parametroEnEdicion = signal<string | null>(null);

  /** Bloquea operaciones mientras existe una petición pendiente al MID. */
  readonly operacionRemotaEnCurso = signal(false);

  /** Última modalidad válida seleccionada en el formulario. */
  private ultimaFormaPago = "";

  /** Subformulario del parámetro (creado una sola vez). */
  readonly parametroForm: FormGroup;

  /** Dispara el recálculo cuando cambian los selects del contrato. */
  private readonly marcas = signal(0);

  constructor() {
    this.parametroForm = this.fb.group({
      condicion: [
        "",
        [Validators.required, minCaracteresTexto(MIN_CARACTERES_CONDICION)],
      ],
      porcentaje: [
        null,
        [Validators.required, Validators.min(PORCENTAJE_MINIMO)],
      ],
    });
  }

  ngOnInit(): void {
    this.catalogos
      .obtenerCatalogoParametro("TIP_FOR_PAG_COT")
      .pipe(
        map((opciones) => ({
          tiposContrato: opciones.map((opcion) => ({
            valor: opcion.codigo ?? String(opcion.id),
            etiqueta: opcion.nombre,
            idCatalogo: opcion.id,
          })),
          formasPago: opciones.map((opcion) => ({
            valor: this.esOpcionPagoUnico(opcion)
              ? FORMA_PAGO_CONTRAENTREGA
              : "pagos_parciales",
            etiqueta: opcion.nombre,
            idCatalogo: opcion.id,
          })),
        })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ tiposContrato, formasPago }) => {
          this.tiposContrato.set(tiposContrato);
          this.formasPago.set(formasPago);
          this.actualizarIdsCatalogo();
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar el catálogo de formas de pago y contratos.",
          );
        },
      });

    this.catalogos
      .obtenerCatalogoParametro("MED_PAG_COT", "COTIZACIONES")
      .pipe(
        map((opciones) =>
          opciones.map((opcion) => ({
            valor: opcion.codigo ?? String(opcion.id),
            etiqueta: opcion.nombre,
            idCatalogo: opcion.id,
          })),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (opciones) => {
          this.mediosPago.set(opciones);
          this.actualizarIdsCatalogo();
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar el catálogo de medios de pago.",
          );
        },
      });

    // Restaura los parámetros que el borrador dejó en el formulario.
    const guardados = this.controlOpcional("parametros")?.value;
    if (Array.isArray(guardados) && guardados.length > 0) {
      this.parametros.set(guardados as readonly ParametroPago[]);
    }

    for (const nombre of ["tipoContrato", "medioPago"]) {
      this.controlOpcional(nombre)
        ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          this.marcas.update((cantidad) => cantidad + 1);
          this.actualizarIdsCatalogo();
        });
    }

    // La forma de pago manda sobre la captura, pero no puede provocar la
    // pérdida automática de parámetros ya registrados.
    this.ultimaFormaPago = this.formaPagoActual();

    this.controlOpcional("formaPago")
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((valor: string) => {
        const nuevaFormaPago = String(valor ?? "");
        const lista = this.parametros();
        const cumplePagoUnico =
          lista.length === 0 ||
          (lista.length === 1 &&
            Number(lista[0]?.porcentaje ?? 0) === PORCENTAJE_PAGO_UNICO);

        if (esPagoUnico(nuevaFormaPago) && !cumplePagoUnico) {
          this.controlOpcional("formaPago")?.setValue(
            this.ultimaFormaPago,
            { emitEvent: false },
          );
          this.marcas.update((cantidad) => cantidad + 1);
          this.alerta.showAlert(
            "No es posible cambiar la modalidad",
            "Existen parámetros de pago que no cumplen la regla de contraentrega. Ajuste o elimine explícitamente esos parámetros antes de cambiar la modalidad.",
          );
          return;
        }

        this.ultimaFormaPago = nuevaFormaPago;
        this.marcas.update((cantidad) => cantidad + 1);
        this.reconciliarParametros(nuevaFormaPago);
      });

    // Revisa el borrador restaurado sin eliminar información automáticamente.
    this.reconciliarParametros(this.formaPagoActual());

    // Consulta las formas de pago persistidas y las incorpora al formulario.
    if (this.idSolicitud != null && this.idSolicitud > 0) {
      const solicitudId = this.idSolicitud;
      this.solicitudIdRemota.set(solicitudId);
      this.servicioFormasPago
        .listar(solicitudId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (registros) => {
            this.formasPagoRemotas.set(registros);

            const parametrosRemotos: readonly ParametroPago[] =
              registros.map((registro) => ({
                id: String(registro.Id),
                idRemoto: registro.Id,
                condicion: registro.Condicion,
                porcentaje: porcentajePagoADisplay(registro.PorcentajePago),
              }));

            // Para una solicitud existente, el MID es la fuente de verdad,
            // incluso cuando no existen registros activos.
            this.parametros.set(parametrosRemotos);
            this.sincronizarLista();

            // Valida también los registros recibidos de forma asíncrona.
            // Si no cumplen la contraentrega, se conservan y se informa.
            this.reconciliarParametros(this.formaPagoActual());
          },
          error: (error: unknown) => {
            const mensaje =
              error instanceof Error
                ? error.message
                : "No fue posible consultar las formas de pago.";
            this.alerta.showAlert("Consulta de pagos", mensaje);
          },
        });
    }
  }

  /**
   * Publica en el formulario los Id de catálogo de los selects para que el
   * asistente pueda persistir `TipoContratoId` y `MedioPagoId` en el MID.
   */
  private actualizarIdsCatalogo(): void {
    const tipoContrato = String(this.controlOpcional("tipoContrato")?.value ?? "");
    const tipo = this.tiposContrato().find((opcion) => opcion.valor === tipoContrato);
    this.controlOpcional("tipoContratoId")?.setValue(tipo?.idCatalogo ?? null, {
      emitEvent: false,
    });

    const medioPago = String(this.controlOpcional("medioPago")?.value ?? "");
    const medio = this.mediosPago().find((opcion) => opcion.valor === medioPago);
    this.controlOpcional("medioPagoId")?.setValue(medio?.idCatalogo ?? null, {
      emitEvent: false,
    });
  }

  // ── Estado derivado ──────────────────────────────────────────────────────

  /**
   * true cuando la forma de pago exige un único desembolso al 100 %.
   *
   * En contraentrega el solicitante solo registra la condición del pago: el
   * porcentaje viene fijo y no se admiten parámetros adicionales.
   */
  readonly esContraentrega = computed(() => {
    this.marcas();
    return esPagoUnico(this.formaPagoActual());
  });

  /** Texto de ayuda del campo de condición de pago, según la forma de pago. */
  readonly placeholderCondicion = computed(() => {
    if (this.completo()) {
      return "Cupo de porcentaje completo (100% alcanzado)";
    }
    return this.esContraentrega()
      ? this.condicionSugerida
      : "Describa el hito o entregable que condiciona el desembolso…";
  });

  /** Resumen porcentual de los parámetros agregados. */
  readonly resumen = computed(() => calcularResumenPagos(this.parametros()));

  /** true cuando la distribución porcentual alcanzó el 100 %. */
  readonly completo = computed(() => this.resumen().completo);

  /** Etiquetas legibles de los selects (cabeceras de tarjeta y avisos). */
  readonly seleccion = computed(() => {
    this.marcas();
    const medioPago = String(this.controlOpcional("medioPago")?.value ?? "");
    const formaPago = String(this.controlOpcional("formaPago")?.value ?? "");
    return {
      medioPago:
        this.mediosPago().find((opcion) => opcion.valor === medioPago)?.etiqueta ??
        medioPago,
      formaPago:
        this.formasPago().find((opcion) => opcion.valor === formaPago)?.etiqueta ??
        formaPago,
    };
  });

  /** Texto de la regla de desembolso según la forma de pago elegida. */
  readonly regla = computed(() => {
    this.marcas();
    return reglaDesembolso(
      String(this.controlOpcional("formaPago")?.value ?? ""),
    );
  });

  /** Porcentaje máximo disponible, excluyendo el registro que se edita. */
  readonly maximoPorcentaje = computed(() => {
    const idEdicion = this.parametroEnEdicion();
    const parametroEditado = idEdicion
      ? this.parametros().find((item) => item.id === idEdicion)
      : undefined;
    const totalRestante =
      this.resumen().total - Number(parametroEditado?.porcentaje ?? 0);

    return Math.max(0, PORCENTAJE_TOTAL - totalRestante);
  });

  // ── Parámetros de pago ───────────────────────────────────────────────────

  /** Agrega el parámetro y lo persiste cuando la solicitud ya existe en el MID. */
  agregarParametro(form: FormGroup): void {
    if (this.operacionRemotaEnCurso()) {
      return;
    }

    if (this.completo()) {
      return;
    }

    if (this.esContraentrega() && this.parametros().length > 0) {
      return;
    }

    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const valores = form.getRawValue() as {
      condicion: string;
      porcentaje: number;
    };

    const pagoUnico = this.esContraentrega();
    const porcentaje = pagoUnico
      ? PORCENTAJE_PAGO_UNICO
      : Number(valores.porcentaje);

    const controlPorcentaje = form.get("porcentaje");

    if (!pagoUnico && porcentaje > this.maximoPorcentaje()) {
      controlPorcentaje?.setErrors({
        maximo: { maximo: this.maximoPorcentaje() },
      });
      controlPorcentaje?.markAsTouched();
      return;
    }

    const condicion = valores.condicion.trim();

    const agregarLocal = (registro?: FormaPagoRemota): void => {
      this.parametros.update((lista) => [
        ...lista,
        {
          id: registro ? String(registro.Id) : this.nuevoId(),
          ...(registro ? { idRemoto: registro.Id } : {}),
          condicion,
          porcentaje,
        },
      ]);

      if (registro) {
        this.formasPagoRemotas.update((lista) => [...lista, registro]);
      }

      this.sincronizarLista();

      form.reset({
        condicion: "",
        porcentaje: pagoUnico ? PORCENTAJE_PAGO_UNICO : null,
      });
    };

    const solicitudId = this.idSolicitud ?? this.solicitudIdRemota();
    if (solicitudId != null && solicitudId > 0) {
      const formaSeleccionada = this.formasPago().find(
        (opcion) => opcion.valor === this.formaPagoActual(),
      );

      if (!formaSeleccionada?.idCatalogo) {
        this.alerta.showAlert(
          "Catálogo no disponible",
          "No fue posible identificar el tipo de forma de pago seleccionado.",
        );
        return;
      }

      const payload: FormaPagoSolicitudPayload = {
        MstSolicitudCotizacionId: { Id: solicitudId },
        TipoFormaPagoId: formaSeleccionada.idCatalogo,
        Condicion: condicion,
        PorcentajePago: porcentajePagoAPersistir(porcentaje),
      };

      this.operacionRemotaEnCurso.set(true);

      this.servicioFormasPago.registrar(payload)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.operacionRemotaEnCurso.set(false)),
        )
        .subscribe({
          next: (registro) => agregarLocal(registro),
          error: (error: unknown) => {
            const mensaje =
              error instanceof Error
                ? error.message
                : "No fue posible registrar la forma de pago en el MID.";

            this.alerta.showAlert("Registro de pago", mensaje);
          },
        });

      return;
    }

    agregarLocal();
  }

  /** Carga un parámetro existente en el formulario para editarlo. */
  editarParametro(id: string): void {
    if (this.operacionRemotaEnCurso()) {
      return;
    }

    const parametro = this.parametros().find((item) => item.id === id);

    if (!parametro) {
      return;
    }

    this.parametroEnEdicion.set(id);
    this.parametroForm.reset({
      condicion: parametro.condicion,
      porcentaje: parametro.porcentaje,
    });
    this.marcas.update((valor) => valor + 1);
  }

  /** Cancela la edición sin modificar el parámetro. */
  cancelarEdicionParametro(): void {
    if (this.operacionRemotaEnCurso()) {
      return;
    }

    this.parametroEnEdicion.set(null);
    this.parametroForm.reset({
      condicion: "",
      porcentaje: this.esContraentrega() ? PORCENTAJE_PAGO_UNICO : null,
    });
    this.marcas.update((valor) => valor + 1);
  }

  /** Guarda los cambios localmente o mediante PUT cuando el registro existe en el MID. */
  guardarEdicionParametro(form: FormGroup): void {
    if (this.operacionRemotaEnCurso()) {
      return;
    }

    const id = this.parametroEnEdicion();
    if (!id) {
      return;
    }

    const parametro = this.parametros().find((item) => item.id === id);
    if (!parametro) {
      this.cancelarEdicionParametro();
      return;
    }

    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    const valores = form.getRawValue() as {
      condicion: string;
      porcentaje: number;
    };
    const pagoUnico = this.esContraentrega();
    const condicion = valores.condicion.trim();
    const porcentaje = pagoUnico
      ? PORCENTAJE_PAGO_UNICO
      : Number(valores.porcentaje);
    const maximo = this.maximoPorcentaje();

    if (
      !pagoUnico &&
      (!Number.isFinite(porcentaje) || porcentaje < PORCENTAJE_MINIMO || porcentaje > maximo)
    ) {
      const controlPorcentaje = form.get("porcentaje");
      controlPorcentaje?.setErrors({
        ...(controlPorcentaje.errors ?? {}),
        maximo: { maximo },
      });
      controlPorcentaje?.markAsTouched();
      return;
    }

    const actualizarLocal = (registro?: FormaPagoRemota): void => {
      this.parametros.update((lista) =>
        lista.map((item) =>
          item.id === id
            ? {
                ...item,
                condicion: registro?.Condicion ?? condicion,
                porcentaje: registro ? porcentajePagoADisplay(registro.PorcentajePago) : porcentaje,
              }
            : item,
        ),
      );

      if (registro) {
        this.formasPagoRemotas.update((lista) =>
          lista.map((item) => (item.Id === registro.Id ? registro : item)),
        );
      }

      this.sincronizarLista();

      // Cierra la edición directamente: finalize libera el bloqueo
      // después de ejecutar el callback next del PUT.
      this.parametroEnEdicion.set(null);
      this.parametroForm.reset({
        condicion: "",
        porcentaje: this.esContraentrega() ? PORCENTAJE_PAGO_UNICO : null,
      });
      this.marcas.update((valor) => valor + 1);
    };

    if (parametro.idRemoto) {
      const solicitudId = this.idSolicitud ?? this.solicitudIdRemota();
      const formaSeleccionada = this.formasPago().find(
        (opcion) => opcion.valor === this.formaPagoActual(),
      );

      if (!solicitudId || !formaSeleccionada?.idCatalogo) {
        this.alerta.showAlert(
          "Actualización de pago",
          "No fue posible identificar la solicitud o el tipo de forma de pago. No se modificó el registro.",
        );
        return;
      }

      const payload: FormaPagoSolicitudPayload = {
        MstSolicitudCotizacionId: { Id: solicitudId },
        TipoFormaPagoId: formaSeleccionada.idCatalogo,
        Condicion: condicion,
        PorcentajePago: porcentajePagoAPersistir(porcentaje),
      };

      this.operacionRemotaEnCurso.set(true);

      this.servicioFormasPago
        .actualizar(parametro.idRemoto, payload)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.operacionRemotaEnCurso.set(false)),
        )
        .subscribe({
          next: (registro) => actualizarLocal(registro),
          error: (error: unknown) => {
            const mensaje =
              error instanceof Error
                ? error.message
                : "No fue posible actualizar la forma de pago en el MID.";
            this.alerta.showAlert("Actualización de pago", mensaje);
          },
        });
      return;
    }

    actualizarLocal();
  }

  /** Elimina un parámetro localmente o mediante eliminación lógica en el MID. */
  eliminarParametro(id: string): void {
    if (this.operacionRemotaEnCurso()) {
      return;
    }

    const parametro = this.parametros().find((item) => item.id === id);

    if (!parametro) {
      return;
    }

    const eliminarLocal = (): void => {
      this.parametros.update((lista) =>
        lista.filter((item) => item.id !== id),
      );

      if (parametro.idRemoto) {
        this.formasPagoRemotas.update((lista) =>
          lista.filter((registro) => registro.Id !== parametro.idRemoto),
        );
      }

      this.sincronizarLista();

      if (this.esContraentrega()) {
        this.fijarPorcentajeUnico();
      }
    };

    if (parametro.idRemoto) {
      this.operacionRemotaEnCurso.set(true);

      this.servicioFormasPago.eliminar(parametro.idRemoto)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.operacionRemotaEnCurso.set(false)),
        )
        .subscribe({
          next: () => eliminarLocal(),
          error: (error: unknown) => {
            const mensaje =
              error instanceof Error
                ? error.message
                : "No fue posible retirar la forma de pago en el MID.";

            this.alerta.showAlert("Eliminación de pago", mensaje);
          },
        });

      return;
    }

    eliminarLocal();
  }

  /** true si el campo ya recibió interacción y es inválido. */
  mostrarError(nombre: string, form: FormGroup): boolean {
    const control = form.get(nombre);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  // ── Apoyo ────────────────────────────────────────────────────────────────

  /**
   * Ajusta los campos auxiliares según la modalidad seleccionada.
   * Nunca elimina parámetros automáticamente: la contraentrega requiere
   * un único parámetro al 100 %, y la selección se valida antes del cambio.
   */
  private reconciliarParametros(formaPago: string): void {
    if (!esPagoUnico(formaPago)) {
      // Al salir de la contraentrega el porcentaje vuelve a ser capturable.
      if (!this.completo()) {
        this.parametroForm.patchValue({ porcentaje: null });
      }
      return;
    }

    const lista = this.parametros();
    const cumple =
      lista.length === 0 ||
      (lista.length === 1 &&
        Number(lista[0]?.porcentaje ?? 0) === PORCENTAJE_PAGO_UNICO);

    if (!cumple) {
      this.alerta.showAlert(
        "Parámetros de pago pendientes",
        "La contraentrega requiere un único desembolso del 100 %. Los parámetros existentes se conservaron; ajuste o elimine los que no cumplen esta regla.",
      );
      return;
    }

    this.fijarPorcentajeUnico();
  }

  /** Deja el campo de porcentaje fijo en 100 % (contraentrega). */
  private fijarPorcentajeUnico(): void {
    this.parametroForm.patchValue({ porcentaje: PORCENTAJE_PAGO_UNICO });
  }

  /** Forma de pago seleccionada en el formulario. */
  private formaPagoActual(): string {
    return String(this.controlOpcional("formaPago")?.value ?? "");
  }

  private esOpcionPagoUnico(opcion: { codigo?: string; nombre: string }): boolean {
    const clave = normalizarCatalogo(`${opcion.codigo ?? ""} ${opcion.nombre}`);
    return clave.includes("contraentrega") || clave.includes("pagounico");
  }

  /**
   * Escribe la lista de parámetros en el control `parametros` del formulario.
   *
   * Se guarda como un arreglo plano (no `FormArray`) para que el borrador
   * pueda restaurarlo con un simple `patchValue`.
   */
  private sincronizarLista(): void {
    this.controlOpcional("parametros")?.setValue([...this.parametros()]);
  }

  private nuevoId(): string {
    const siguiente = this.parametros().length + 1;
    return `${siguiente}-${Date.now()}`;
  }

  private controlOpcional(nombre: string): AbstractControl | null {
    return this.form.get(nombre);
  }
}
