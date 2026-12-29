import {
  Component,
  DestroyRef,
  ElementRef,
  Input,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { AbstractControl, FormGroup } from "@angular/forms";
import { map, switchMap } from "rxjs";
import { AlertService } from "src/app/shared/services/alert.service";
import {
  AnexoSolicitud,
  DOCUMENTOS_OFERENTE_SEMILLA,
  DocumentoOferente,
  ClasificacionDocumento,
  ETIQUETA_FORMATOS,
  TAMANO_MAX_MB,
  etiquetaClasificacion,
  formatoPesoTotal,
  iconoPorFormato,
  nombreArchivoVisible,
  resumirDocumentosOferente,
  validarArchivo,
} from "../../../../models/documentos.model";
import { formatoTamano } from "../../../../models/items.model";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import {
  DocumentosSolicitudService,
  ErrorCargaDocumentoSolicitud,
} from "src/app/modules/cotizaciones/services/documentos-solicitud.service";
import {
  DocumentoRequeridoEntrada,
  DocumentoRequeridoRemoto,
  DocumentosRequeridosService,
} from "src/app/modules/cotizaciones/services/documentos-requeridos.service";
import { HttpErrorResponse } from "@angular/common/http";

/** Icono por defecto de un requisito nuevo de la matriz. */
const ICONO_REQUISITO = "note_add";

/** Instrucción inicial de un requisito nuevo (el MID exige una descripción). */
const INSTRUCCION_INICIAL = "Describa la instrucción para el oferente.";

interface OpcionClasificacion {
  valor: ClasificacionDocumento;
  etiqueta: string;
}

function clasificacionDeCatalogo(
  codigo: string | undefined,
  nombre: string,
): ClasificacionDocumento | null {
  const clave = `${codigo ?? ""} ${nombre}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (
    clave.includes("complement") ||
    clave.includes("opcional") ||
    clave.includes("nooblig") ||
    clave.includes("norequerid")
  ) {
    return "complementario";
  }
  if (clave.includes("oblig") || clave.includes("requerid")) {
    return "obligatorio";
  }
  return null;
}

/**
 * Paso 6 del asistente: "Anexos y documentos requeridos".
 *
 * Reúne la vista del mockup aprobado en dos bloques: los anexos técnicos y
 * presupuestales que adjunta el solicitante (con los estados cargado,
 * subiendo y error) y la matriz de documentos que debe presentar cada
 * oferente al cotizar. Los anexos y la matriz viven en el subgrupo
 * `documentos` del formulario raíz para que el borrador los conserve.
 */
@Component({
  selector: "paso-documentos",
  templateUrl: "./paso-documentos.component.html",
  styleUrls: ["./paso-documentos.component.scss"],
  standalone: false,
  host: { class: "formulario-material" },
})
export class PasoDocumentosComponent implements OnInit {
  readonly etiquetaFormatos = ETIQUETA_FORMATOS;
  readonly tamanoMaxMb = TAMANO_MAX_MB;
  readonly etiquetaClasificacion = etiquetaClasificacion;
  formatosClasificacion: readonly OpcionClasificacion[] = [];

  /** Subgrupo `documentos` del `FormGroup` raíz del asistente. */
  @Input({ required: true }) form!: FormGroup;

  /**
   * Id de `mst_solicitud_cotizacion` (no el de la versión). Cuando llega, la
   * matriz del oferente y la documentación informativa se consultan y guardan
   * en el MID; sin él, la matriz solo vive en el borrador local.
   */
  @Input() idSolicitud: number | null = null;

  @ViewChild("entradaArchivos")
  private entradaArchivos?: ElementRef<HTMLInputElement>;

  private readonly destroyRef = inject(DestroyRef);
  private readonly alerta = inject(AlertService);
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly servicioDocumentos = inject(DocumentosSolicitudService);
  private readonly servicioRequeridos = inject(DocumentosRequeridosService);
  private readonly archivosLocales = new Map<string, File>();
  private secuenciaConsultaAnexos = 0;

  /** Anexos vinculados al proceso (tarjeta 1). */
  readonly anexos = signal<readonly AnexoSolicitud[]>([]);
  readonly cargandoAnexos = signal(false);
  readonly errorAnexos = signal("");

  /** Matriz de documentos exigidos al oferente (tarjeta 2). */
  readonly documentos = signal<readonly DocumentoOferente[]>([]);
  readonly cargandoRequeridos = signal(false);
  readonly errorRequeridos = signal("");
  /** Ids de las filas con una operación en curso en el MID. */
  readonly requeridosEnProceso = signal<ReadonlySet<string>>(new Set());

  ngOnInit(): void {
    this.restaurarOSembrar();
    if (this.idSolicitud) {
      this.cargarAnexosExistentes();
    }
    if (this.idSolicitud) {
      this.cargarRequeridosExistentes();
    }
    this.catalogos
      .obtenerCatalogoParametro("CLAS_REQ_DOC_COT", "COTIZACIONES")
      .pipe(
        map((opciones) =>
          opciones.map((opcion) => {
            const valor = clasificacionDeCatalogo(opcion.codigo, opcion.nombre);
            if (!valor) {
              throw new Error(
                `No se reconoce la clasificación del parámetro ${opcion.id}.`,
              );
            }
            return { valor, etiqueta: opcion.nombre };
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (opciones) => {
          this.formatosClasificacion = opciones;
        },
        error: () => {
          this.alerta.showAlert(
            "Catálogo no disponible",
            "No fue posible cargar las clasificaciones de documentos.",
          );
        },
      });
  }

  // ── Estado derivado ──────────────────────────────────────────────────────

  /** Cantidad de anexos vinculados (cabecera de la lista). */
  readonly cantidadAnexos = computed(() => this.anexos().length);

  /** Peso total legible de los anexos ("5.0 MB cargados"). */
  readonly pesoTotal = computed(() => formatoPesoTotal(this.anexos()));

  /** Resumen de la matriz del oferente (obligatorios y complementarios). */
  readonly resumenMatriz = computed(() =>
    resumirDocumentosOferente(this.documentos()),
  );

  /** true cuando la lista de anexos todavía está vacía. */
  readonly sinAnexos = computed(() => this.anexos().length === 0);

  // ── Acciones de la tarjeta 1 (anexos) ────────────────────────────────────

  /** Abre el selector de archivos del equipo. */
  seleccionarArchivos(): void {
    this.entradaArchivos?.nativeElement.click();
  }

  /** Procesa los archivos elegidos: los valida y los vincula al proceso. */
  alElegirArchivos(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivos = Array.from(entrada.files ?? []);
    if (archivos.length === 0) {
      return;
    }

    const errores: string[] = [];
    const vinculados: AnexoSolicitud[] = [];
    let faltaSolicitudIdConfirmado = false;
    const solicitudId = this.solicitudIdMaestroValido();

    for (const archivo of archivos) {
      const resultado = validarArchivo(archivo);
      if (resultado.error) {
        errores.push(archivo.name);
        vinculados.push(this.anexoConError(archivo, resultado));
      } else if (solicitudId === null) {
        errores.push(archivo.name);
        faltaSolicitudIdConfirmado = true;
        vinculados.push(this.anexoConError(archivo, {
          error: "solicitud",
          detalle: this.mensajeSolicitudSinIdConfirmado(),
        }));
      } else {
        const anexo = this.anexoEnSubida(archivo);
        this.archivosLocales.set(anexo.id, archivo);
        vinculados.push(anexo);
      }
    }

    this.anexos.update((lista) => [...lista, ...vinculados]);
    this.sincronizar();
    entrada.value = "";

    for (const anexo of vinculados) {
      if (anexo.estado === "subiendo") {
        const archivo = this.archivosLocales.get(anexo.id);
        if (archivo) {
          this.enviarArchivo(anexo.id, archivo);
        }
      }
    }

    if (errores.length > 0) {
      this.alerta.showAlert(
        "Archivos no vinculados",
        faltaSolicitudIdConfirmado
          ? `${errores.length} archivo(s) no se cargaron. No fue posible vincularlos porque la solicitud todavía no tiene un SolicitudId maestro confirmado.`
          : `${errores.length} archivo(s) no se cargaron. Revise el motivo en la lista.`,
      );
    }
  }

  /** Quita un anexo cargado de la lista. */
  eliminarAnexo(id: string): void {
    const anexo = this.anexos().find((item) => item.id === id);
    if (!anexo) {
      return;
    }
    if (anexo.cargaParcial) {
      this.alertarCargaParcial();
      return;
    }
    if (!anexo.documentoId || !this.idSolicitud) {
      this.quitarAnexoLocal(id);
      return;
    }
    this.servicioDocumentos
      .retirar(this.idSolicitud, anexo.documentoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.quitarAnexoLocal(id),
        error: (error: Error) =>
          this.alerta.showAlert(
            "No fue posible retirar el anexo",
            error.message || "La asociación documental no se modificó.",
          ),
      });
  }

  /** Descarta un error local que no corresponda a una carga parcial. */
  descartarAnexo(id: string): void {
    const anexo = this.anexos().find((item) => item.id === id);
    if (anexo?.cargaParcial) {
      this.alertarCargaParcial();
      return;
    }
    this.quitarAnexoLocal(id);
  }

  /** Permite al usuario seleccionar el archivo de nuevo tras un fallo confirmado. */
  reintentarAnexo(id: string): void {
    const anexo = this.anexos().find((item) => item.id === id);
    if (anexo?.cargaParcial) {
      this.alertarCargaParcial();
      return;
    }
    if (anexo?.estado === "error") {
      this.quitarAnexoLocal(id);
      this.seleccionarArchivos();
      return;
    }
  }

  /** Recupera el binario real asociado al documento y lo muestra o descarga. */
  previsualizarAnexo(anexo: AnexoSolicitud): void {
    this.abrirODDescargar(anexo);
  }

  /** Reemplaza un anexo cargado abriendo de nuevo el selector. */
  reemplazarAnexo(id: string): void {
    const anexo = this.anexos().find((item) => item.id === id);
    if (anexo?.cargaParcial) {
      this.alertarCargaParcial();
      return;
    }
    if (!anexo?.documentoId || !this.idSolicitud) {
      this.quitarAnexoLocal(id);
      this.seleccionarArchivos();
      return;
    }
    this.servicioDocumentos
      .retirar(this.idSolicitud, anexo.documentoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.quitarAnexoLocal(id);
          this.seleccionarArchivos();
        },
        error: (error: Error) =>
          this.alerta.showAlert(
            "No fue posible reemplazar el anexo",
            error.message || "La asociación documental no se modificó.",
          ),
      });
  }

  // ── Acciones de la tarjeta 2 (matriz del oferente) ───────────────────────

  /**
   * Agrega un requisito nuevo y editable a la matriz. Con solicitud guardada,
   * primero lo registra en el MID para obtener su Id.
   */
  agregarRequerido(): void {
    const consecutivo = this.documentos().length + 1;
    const nuevo: DocumentoOferente = {
      id: `doc-nuevo-${consecutivo}-${Date.now()}`,
      nombre: "Nuevo documento requerido",
      clasificacion: "obligatorio",
      instruccion: INSTRUCCION_INICIAL,
      fijo: false,
      icono: ICONO_REQUISITO,
    };

    if (!this.idSolicitud) {
      this.documentos.update((lista) => [...lista, nuevo]);
      this.sincronizar();
      return;
    }

    const idSolicitud = this.idSolicitud;
    this.servicioDocumentos
      .resolverTipoDocumentoId(this.codigoTipoDocumento(nuevo))
      .pipe(
        switchMap((tipoDocumentoId) =>
          this.servicioRequeridos.crear(
            idSolicitud,
            this.aEntrada(nuevo, tipoDocumentoId),
          ),
        ),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (remoto) => {
          this.documentos.update((lista) => [
            ...lista,
            {
              ...nuevo,
              id: String(remoto.Id),
              documentoId: remoto.Id,
              tipoDocumentoId: remoto.TipoDocumentoId,
            },
          ]);
          this.sincronizar();
        },
        error: (error: unknown) => {
          this.alerta.showAlert(
            "No fue posible agregar el documento",
            this.mensajeError(error, "El documento requerido no se registró."),
          );
          this.cargarRequeridosExistentes();
        },
      });
  }

  /**
   * Quita un requisito de la matriz (no aplica a los bloqueados por norma).
   * Si ya está guardado, lo inactiva en el MID antes de quitarlo de la vista.
   */
  eliminarRequerido(id: string): void {
    const objetivo = this.documentos().find((documento) => documento.id === id);
    if (!objetivo || objetivo.fijo || this.enProceso(id)) {
      return;
    }
    if (!objetivo.documentoId || !this.idSolicitud) {
      this.quitarRequeridoLocal(id);
      return;
    }

    this.marcarEnProceso(id, true);
    this.servicioRequeridos
      .eliminar(this.idSolicitud, objetivo.documentoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.marcarEnProceso(id, false);
          this.quitarRequeridoLocal(id);
        },
        error: (error: unknown) => {
          this.marcarEnProceso(id, false);
          this.alerta.showAlert(
            "No fue posible eliminar el documento",
            this.mensajeError(error, "El documento requerido no se modificó."),
          );
          this.cargarRequeridosExistentes();
        },
      });
  }

  /**
   * Cambia la clasificación (obligatorio/complementario) de un requisito.
   * Si el requisito está guardado, la tabla solo cambia cuando el MID confirma;
   * si el MID lo rechaza, el selector vuelve al valor guardado.
   */
  cambiarClasificacion(id: string, evento: Event): void {
    const selector = evento.target as HTMLSelectElement;
    const clasificacion = this.formatosClasificacion.find(
      (opcion) => opcion.valor === selector.value,
    )?.valor;
    const documento = this.documentos().find((item) => item.id === id);
    if (!documento) {
      return;
    }
    if (!clasificacion) {
      selector.value = documento.clasificacion;
      return;
    }
    if (!this.estaGuardado(documento)) {
      this.actualizarDocumento(id, { clasificacion });
      return;
    }
    this.guardarEnMid(documento, { clasificacion }, () => {
      selector.value = documento.clasificacion;
    });
  }

  /** true mientras la fila espera la respuesta del MID. */
  enProceso(id: string): boolean {
    return this.requeridosEnProceso().has(id);
  }

  etiquetaClasificacionCatalogo(clasificacion: ClasificacionDocumento): string {
    return (
      this.formatosClasificacion.find(
        (opcion) => opcion.valor === clasificacion,
      )?.etiqueta ?? this.etiquetaClasificacion(clasificacion)
    );
  }

  /**
   * Cambia el nombre de un requisito. Es solo visual y local (borrador): el
   * MID no guarda nombres, solo `TipoDocumentoId`, así que el nombre no viaja
   * en el cuerpo de la petición. Provisional hasta el catálogo de tipos.
   */
  cambiarNombre(id: string, evento: Event): void {
    const nombre = (evento.target as HTMLInputElement).value;
    this.actualizarDocumento(id, { nombre });
  }

  /**
   * Refleja lo que se escribe en la instrucción. Solo aplica a requisitos
   * locales; en uno guardado el texto queda en el campo hasta que el MID
   * confirme el cambio (ver `guardarInstruccion`).
   */
  cambiarInstruccion(id: string, evento: Event): void {
    const documento = this.documentos().find((item) => item.id === id);
    if (!documento || this.estaGuardado(documento)) {
      return;
    }
    const instruccion = (evento.target as HTMLTextAreaElement).value;
    this.actualizarDocumento(id, { instruccion });
  }

  /**
   * Guarda la instrucción de un requisito guardado al terminar de editarla
   * (`change`), no en cada tecla. Si está vacía o el MID la rechaza, el campo
   * vuelve al texto guardado.
   */
  guardarInstruccion(id: string, evento: Event): void {
    const campo = evento.target as HTMLTextAreaElement;
    const documento = this.documentos().find((item) => item.id === id);
    if (!documento || !this.estaGuardado(documento)) {
      return;
    }
    const instruccion = campo.value.trim();
    if (instruccion === documento.instruccion) {
      return;
    }
    if (!instruccion) {
      campo.value = documento.instruccion;
      this.alerta.showAlert(
        "Instrucción requerida",
        "Escriba la instrucción para el oferente; el cambio no se guardó.",
      );
      return;
    }
    this.guardarEnMid(documento, { instruccion }, () => {
      campo.value = documento.instruccion;
    });
  }

  /**
   * Envía el PUT con los cambios y solo entonces los aplica a la tabla, con
   * los valores que devuelve el MID. Si falla, ejecuta `restaurar` (para que
   * el control muestre de nuevo lo guardado), avisa y vuelve a consultar la
   * matriz para quedar alineada con el MID.
   */
  private guardarEnMid(
    documento: DocumentoOferente,
    cambios: Pick<Partial<DocumentoOferente>, "clasificacion" | "instruccion">,
    restaurar: () => void,
  ): void {
    if (!documento.documentoId || !this.idSolicitud) {
      return;
    }
    const idSolicitud = this.idSolicitud;
    const documentoId = documento.documentoId;
    const id = documento.id;
    this.marcarEnProceso(id, true);
    const actualizado = { ...documento, ...cambios };
    this.servicioDocumentos
      .resolverTipoDocumentoId(this.codigoTipoDocumento(actualizado))
      .pipe(
        switchMap((tipoDocumentoId) =>
          this.servicioRequeridos.actualizar(
            idSolicitud,
            documentoId,
            this.aEntrada(actualizado, tipoDocumentoId),
          ),
        ),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (remoto) => {
          this.marcarEnProceso(id, false);
          this.actualizarDocumento(id, {
            tipoDocumentoId: remoto.TipoDocumentoId,
            instruccion: remoto.Descripcion,
            clasificacion: remoto.Obligatorio ? "obligatorio" : "complementario",
          });
        },
        error: (error: unknown) => {
          this.marcarEnProceso(id, false);
          restaurar();
          this.alerta.showAlert(
            "No fue posible guardar el documento",
            this.mensajeError(error, "El documento requerido no se modificó."),
          );
          this.cargarRequeridosExistentes();
        },
      });
  }

  /** true si el requisito existe en el MID (sus cambios pasan por el MID). */
  private estaGuardado(documento: DocumentoOferente): boolean {
    return Boolean(documento.documentoId && this.idSolicitud);
  }

  // ── Apoyo ────────────────────────────────────────────────────────────────

  /**
   * Consulta la matriz guardada en el MID. Los requisitos fijos por norma no
   * se guardan en el MID: se conservan de la semilla y se suman los remotos.
   */
  private cargarRequeridosExistentes(): void {
    if (!this.idSolicitud) {
      return;
    }
    const guardados = this.documentos();
    this.cargandoRequeridos.set(true);
    this.errorRequeridos.set("");
    this.servicioRequeridos
      .listar(this.idSolicitud)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (remotos) => {
          const fijos = DOCUMENTOS_OFERENTE_SEMILLA.filter((doc) => doc.fijo);
          this.documentos.set([
            ...fijos,
            ...remotos.map((remoto) => this.deRemoto(remoto, guardados)),
          ]);
          this.sincronizar();
          this.cargandoRequeridos.set(false);
        },
        error: (error: unknown) => {
          this.cargandoRequeridos.set(false);
          this.errorRequeridos.set(
            this.mensajeError(
              error,
              "No fue posible consultar los documentos requeridos.",
            ),
          );
        },
      });
  }

  /**
   * Convierte un registro del MID en una fila de la matriz. El MID no guarda
   * el nombre ni el icono: se toman del borrador si la fila ya existía.
   */
  private deRemoto(
    remoto: DocumentoRequeridoRemoto,
    guardados: readonly DocumentoOferente[],
  ): DocumentoOferente {
    const previo = guardados.find((doc) => doc.documentoId === remoto.Id);
    return {
      id: String(remoto.Id),
      documentoId: remoto.Id,
      tipoDocumentoId: remoto.TipoDocumentoId,
      nombre: previo?.nombre ?? `Tipo documental ${remoto.TipoDocumentoId}`,
      clasificacion: remoto.Obligatorio ? "obligatorio" : "complementario",
      instruccion: remoto.Descripcion,
      fijo: false,
      icono: previo?.icono ?? ICONO_REQUISITO,
    };
  }

  /**
   * Convierte una fila de la matriz en el cuerpo que espera el MID. El nombre
   * no se envía: el MID identifica el documento por `TipoDocumentoId`.
   */
  private codigoTipoDocumento(
    documento: DocumentoOferente,
  ): "DOC_REQ" | "DOC_COMP" {
    return documento.clasificacion === "obligatorio" ? "DOC_REQ" : "DOC_COMP";
  }

  private aEntrada(
    documento: DocumentoOferente,
    tipoDocumentoId: number,
  ): DocumentoRequeridoEntrada {
    return {
      TipoDocumentoId: tipoDocumentoId,
      Descripcion: documento.instruccion.trim(),
      Obligatorio: documento.clasificacion === "obligatorio",
    };
  }

  /** Mensaje del MID (`Message`) o del error, con un texto por defecto. */
  private mensajeError(error: unknown, porDefecto: string): string {
    const respuesta = error instanceof HttpErrorResponse ? error.error : null;
    return (
      respuesta?.Message ||
      (error instanceof Error && error.message ? error.message : porDefecto)
    );
  }

  private marcarEnProceso(id: string, enProceso: boolean): void {
    this.requeridosEnProceso.update((actual) => {
      const siguiente = new Set(actual);
      if (enProceso) {
        siguiente.add(id);
      } else {
        siguiente.delete(id);
      }
      return siguiente;
    });
  }

  private quitarRequeridoLocal(id: string): void {
    this.documentos.update((lista) =>
      lista.filter((documento) => documento.id !== id),
    );
    this.sincronizar();
  }

  private actualizarDocumento(
    id: string,
    cambios: Partial<DocumentoOferente>,
  ): void {
    this.documentos.update((lista) =>
      lista.map((documento) =>
        documento.id === id ? { ...documento, ...cambios } : documento,
      ),
    );
    this.sincronizar();
  }

  /** Construye un anexo válido que arranca la carga documental real. */
  private anexoEnSubida(archivo: File): AnexoSolicitud {
    const operacionId = crypto.randomUUID();
    return {
      id: operacionId,
      operacionId,
      nombre: archivo.name,
      pesoBytes: archivo.size,
      icono: iconoPorFormato(archivo.name),
      estado: "subiendo",
      progreso: 0,
      subidoEl: "Enviando y asociando el documento informativo...",
      autor: "No informado por el servicio",
    };
  }

  /** Construye un anexo rechazado con su motivo. */
  private anexoConError(
    archivo: File,
    resultado: {
      error: "formato" | "tamano" | "carga" | "solicitud" | null;
      detalle: string;
    },
  ): AnexoSolicitud {
    return {
      id: crypto.randomUUID(),
      nombre: archivo.name,
      pesoBytes: archivo.size,
      icono: iconoPorFormato(archivo.name),
      estado: "error",
      error: resultado.error ?? "carga",
      detalle: resultado.detalle,
      progreso: 0,
      subidoEl: "",
      autor: "No informado por el servicio",
    };
  }

  private enviarArchivo(id: string, archivo: File): void {
    const solicitudId = this.solicitudIdMaestroValido();
    const anexo = this.anexos().find((item) => item.id === id);
    if (!anexo) {
      return;
    }
    if (solicitudId === null) {
      this.archivosLocales.delete(id);
      this.actualizarAnexo(id, {
        estado: "error",
        progreso: 0,
        error: "solicitud",
        detalle: this.mensajeSolicitudSinIdConfirmado(),
      });
      this.alerta.showAlert(
        "Archivo no vinculado",
        this.mensajeSolicitudSinIdConfirmado(),
      );
      return;
    }
    this.servicioDocumentos
      .cargar(solicitudId, archivo, anexo.operacionId ?? id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (documento) => {
          this.archivosLocales.delete(id);
          this.actualizarAnexo(id, {
            id: String(documento.Id),
            documentoId: documento.Id,
            nombre: nombreArchivoVisible(documento.Nombre),
            estado: "cargado",
            progreso: 100,
            subidoEl: new Date().toLocaleString("es-CO"),
            autor: "No informado por el servicio",
            cargaParcial: false,
          });
          this.cargarAnexosExistentes();
        },
        error: (error: unknown) => {
          const respuesta =
            error instanceof HttpErrorResponse ? error.error : null;
          const data = respuesta?.Data as
            | { ResultadoParcial?: boolean }
            | undefined;
          const resultadoIncierto =
            data?.ResultadoParcial === true ||
            error instanceof ErrorCargaDocumentoSolicitud ||
            (error instanceof HttpErrorResponse &&
              (error.status === 0 || error.status >= 500));
          const cargaParcial = resultadoIncierto;
          if (cargaParcial) {
            this.archivosLocales.delete(id);
          }
          let mensaje =
            respuesta?.Message ??
            (error instanceof Error
              ? error.message
              : "No fue posible confirmar la carga del anexo.");
          if (resultadoIncierto && data?.ResultadoParcial !== true) {
            mensaje +=
              " No se pudo confirmar si el gestor recibió el archivo; no lo vuelva a cargar hasta verificarlo.";
          }
          this.actualizarAnexo(id, {
            estado: "error",
            progreso: 0,
            error: "carga",
            detalle: mensaje,
            cargaParcial,
          });
        },
      });
  }

  private solicitudIdMaestroValido(): number | null {
    const solicitudId = this.idSolicitud;
    return typeof solicitudId === "number" &&
      Number.isSafeInteger(solicitudId) &&
      solicitudId > 0
      ? solicitudId
      : null;
  }

  private mensajeSolicitudSinIdConfirmado(): string {
    return "No fue posible vincular el archivo porque la solicitud todavía no tiene un SolicitudId maestro confirmado. El archivo no se cargó; vuelva a seleccionarlo cuando el borrador esté confirmado.";
  }

  private cargarAnexosExistentes(): void {
    if (!this.idSolicitud) {
      return;
    }
    const idSolicitud = this.idSolicitud;
    const secuenciaConsulta = ++this.secuenciaConsultaAnexos;
    const anexosGuardados = this.anexos();
    this.cargandoAnexos.set(true);
    this.errorAnexos.set("");
    this.servicioDocumentos
      .listar(idSolicitud)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (documentos) => {
          if (secuenciaConsulta !== this.secuenciaConsultaAnexos) {
            return;
          }
          const anexosActuales = this.anexos();
          const idsAlConsultar = new Set(
            anexosGuardados.map((anexo) => anexo.documentoId).filter(
              (id): id is number => id !== undefined,
            ),
          );
          const idsActuales = new Set(
            anexosActuales.map((anexo) => anexo.documentoId),
          );
          const persistidos: AnexoSolicitud[] = documentos.filter(
            (documento) =>
              !idsAlConsultar.has(documento.Id) || idsActuales.has(documento.Id),
          ).map((documento) => {
            const anexoGuardado = anexosActuales.find(
              (anexo) => anexo.documentoId === documento.Id,
            );
            const nombre = nombreArchivoVisible(documento.Nombre);
            return {
              ...anexoGuardado,
              id: String(documento.Id),
              documentoId: documento.Id,
              nombre,
              pesoBytes: documento.TamanoBytes ?? anexoGuardado?.pesoBytes ?? 0,
              icono: iconoPorFormato(nombre),
              estado: "cargado",
              progreso: 100,
              subidoEl:
                documento.FechaCreacion ??
                anexoGuardado?.subidoEl ??
                "Fecha no informada",
              autor: "No informado por el servicio",
              cargaParcial: false,
            };
          });
          const idsPersistidos = new Set(
            persistidos.map((anexo) => anexo.documentoId),
          );
          const noConfirmados = anexosActuales.filter(
            (anexo) =>
              !anexo.documentoId ||
              (!idsAlConsultar.has(anexo.documentoId) &&
                !idsPersistidos.has(anexo.documentoId)),
          );
          this.anexos.set([...persistidos, ...noConfirmados]);
          this.sincronizar();
          this.cargandoAnexos.set(false);
        },
        error: (error: unknown) => {
          if (secuenciaConsulta !== this.secuenciaConsultaAnexos) {
            return;
          }
          this.cargandoAnexos.set(false);
          const respuesta =
            error instanceof HttpErrorResponse ? error.error : null;
          this.errorAnexos.set(
            respuesta?.Message ??
              (error instanceof Error
                ? error.message
                : "No fue posible consultar los anexos existentes."),
          );
        },
      });
  }

  private abrirODDescargar(anexo: AnexoSolicitud): void {
    if (!this.idSolicitud || !anexo.documentoId) {
      this.alerta.showAlert(
        "Archivo no disponible",
        "Este anexo no tiene un registro documental persistido para recuperar.",
      );
      return;
    }
    this.servicioDocumentos
      .descargar(this.idSolicitud, anexo.documentoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ nombre, blob }) => {
          const url = URL.createObjectURL(blob);
          const extension = nombre.split(".").pop()?.toLowerCase();
          const previsualizable =
            extension === "pdf" || extension === "png" || extension === "jpg";
          if (previsualizable) {
            const ventana = window.open(url, "_blank");
            if (!ventana) {
              this.descargarBlob(url, nombre);
            } else {
              ventana.opener = null;
            }
          } else {
            this.descargarBlob(url, nombre);
          }
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (error: Error) =>
          this.alerta.showAlert(
            "No fue posible recuperar el anexo",
            error.message || "El gestor documental no devolvió el archivo.",
          ),
      });
  }

  private descargarBlob(url: string, nombre: string): void {
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    enlace.remove();
  }

  private quitarAnexoLocal(id: string): void {
    this.archivosLocales.delete(id);
    this.anexos.update((lista) => lista.filter((anexo) => anexo.id !== id));
    this.sincronizar();
  }

  private actualizarAnexo(id: string, cambios: Partial<AnexoSolicitud>): void {
    this.anexos.update((lista) =>
      lista.map((anexo) =>
        anexo.id === id ? { ...anexo, ...cambios } : anexo,
      ),
    );
    this.sincronizar();
  }

  private alertarCargaParcial(): void {
    this.alerta.showAlert(
      "Asociación documental no confirmada",
      "El gestor pudo recibir el archivo, pero su asociación con la solicitud no quedó confirmada. No lo vuelva a cargar ni descarte este aviso; la recuperación no está automatizada.",
    );
  }

  // ── Persistencia en el borrador ──────────────────────────────────────────

  /**
   * Restaura lo guardado en el borrador, sin sembrar anexos ficticios.
   *
   * Se guardan los arreglos completos (no `FormArray`) para que el borrador
   * pueda restaurarlos con un `patchValue` simple.
   */
  private restaurarOSembrar(): void {
    const anexosGuardados = this.controlOpcional("anexos")?.value;
    if (Array.isArray(anexosGuardados)) {
      this.anexos.set(
        (anexosGuardados as readonly AnexoSolicitud[]).map((anexo) =>
          anexo.estado === "subiendo"
            ? {
                ...anexo,
                estado: "error",
                error: "carga",
                progreso: 0,
                cargaParcial: true,
                detalle:
                  "La carga se interrumpió y su resultado es desconocido. No vuelva a cargar el archivo hasta verificarlo.",
              }
            : anexo,
        ),
      );
    }

    const requeridosGuardados = this.controlOpcional("requeridos")?.value;
    if (Array.isArray(requeridosGuardados) && requeridosGuardados.length > 0) {
      this.documentos.set(requeridosGuardados as readonly DocumentoOferente[]);
    } else {
      this.documentos.set([...DOCUMENTOS_OFERENTE_SEMILLA]);
    }

    this.sincronizar();
  }

  /** Escribe anexos y matriz en el formulario raíz (borrador). */
  private sincronizar(): void {
    this.controlOpcional("anexos")?.setValue([...this.anexos()]);
    this.controlOpcional("requeridos")?.setValue([...this.documentos()]);
  }

  private controlOpcional(nombre: string): AbstractControl | null {
    return this.form.get(nombre);
  }
}
