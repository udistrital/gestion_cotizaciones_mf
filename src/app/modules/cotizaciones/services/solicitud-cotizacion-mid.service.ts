import {
  HttpClient,
  HttpErrorResponse,
  HttpParams,
} from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import {
  RespuestaMidCotizaciones,
  SolicitudCotizacionActualizacion,
  SolicitudCotizacionCancelacion,
  SolicitudCotizacionCreacion,
  SolicitudCotizacionConsultaData,
  SolicitudCotizacionConsultaItem,
  SolicitudCotizacionData,
  SolicitudCotizacionListadoData,
  SolicitudCotizacionListadoFiltros,
  SolicitudCotizacionListadoItem,
} from "../models/solicitud-cotizacion-mid.model";
import type { SolicitudCotizacionDetalleData } from "../models/solicitud-cotizacion-detalle.model";

/** El MID no está configurado o la respuesta no cumple el contrato. */
export class SolicitudCotizacionMidError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalle = "",
    readonly solicitudIdReconciliacion: number | null = null,
  ) {
    super(message);
    this.name = "SolicitudCotizacionMidError";
  }
}

/**
 * Devuelve la URL base del MID de cotizaciones, sin barra final.
 *
 * Exige `https`, o `http` hacia localhost fuera de producción. Lanza
 * `SolicitudCotizacionMidError` si la variable sigue con el marcador
 * `PENDIENTE_CONFIGURAR` o no cumple esas reglas.
 *
 * @throws {SolicitudCotizacionMidError} Con estado 0 cuando la URL no es válida.
 */
export function urlBaseMid(): string {
  const base = environment.COTIZACIONES_MID_SERVICE.trim();
  const esLocal =
    !environment.production &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(base);
  if (
    base === "PENDIENTE_CONFIGURAR" ||
    (!/^https:\/\//i.test(base) && !esLocal)
  ) {
    throw new SolicitudCotizacionMidError(
      "El servicio de cotizaciones no está configurado. Contacte al administrador.",
      0,
      "COTIZACIONES_MID_SERVICE debe contener la URL confirmada del MID, incluyendo /v1.",
    );
  }
  return base.replace(/\/+$/, "");
}

/**
 * Cliente HTTP de los endpoints de la solicitud de cotización.
 *
 * Expone creación, actualización y el listado del solicitante. El detalle y
 * los pasos posteriores siguen en la capa simulada hasta que el MID publique
 * esas operaciones.
 */
@Injectable({ providedIn: "root" })
export class SolicitudCotizacionMidService {
  private readonly http = inject(HttpClient);

  crear(
    payload: SolicitudCotizacionCreacion,
  ): Observable<SolicitudCotizacionData> {
    return defer(() =>
      this.http
        .post<unknown>(`${this.urlBase()}/solicitud`, payload)
        .pipe(map((respuesta) => this.interpretar(respuesta))),
    ).pipe(catchError((error: unknown) => throwError(() => this.traducir(error))));
  }

  actualizar(
    versionId: number,
    payload: SolicitudCotizacionActualizacion,
  ): Observable<SolicitudCotizacionData> {
    const id = this.validarId(versionId, "Id de la versión");
    return defer(() =>
      this.http
        .put<unknown>(`${this.urlBase()}/solicitud/${id}`, payload)
        .pipe(map((respuesta) => this.interpretar(respuesta))),
    ).pipe(catchError((error: unknown) => throwError(() => this.traducir(error))));
  }

  /**
   * Confirma por lectura que existe una única versión vigente y activa en
   * estado Borrador. Si el número aún no se conoce, usa el ID maestro devuelto
   * por el POST exclusivamente como filtro de reconciliación.
   */
  confirmarBorrador(
    solicitudId: number,
    numeroSolicitud?: string | null,
  ): Observable<SolicitudCotizacionConsultaItem> {
    return defer(() => {
      const id = this.validarId(solicitudId, "SolicitudId");
      const numero = numeroSolicitud?.trim();
      let params = new HttpParams()
        .set("limit", "2")
        .set("offset", "0");
      if (numero) {
        if (!/^[A-Za-z0-9_-]{1,50}$/.test(numero)) {
          throw new SolicitudCotizacionMidError(
            "El MID devolvió un NumeroSolicitud inválido.",
            0,
          );
        }
        params = params.set("numero", numero);
      } else {
        params = params.set("solicitudId", String(id));
      }
      return this.http
        .get<unknown>(`${this.urlBase()}/solicitud`, { params })
        .pipe(
          map((respuesta) =>
            this.interpretarBorradorConfirmado(respuesta, id, numero),
          ),
        );
    }).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible confirmar el borrador persistido.",
          ),
        ),
      ),
    );
  }

  /**
   * Cancela una versión en estado Borrador. El MID valida que el usuario sea
   * el creador o el ordenador del gasto.
   */
  cancelar(
    versionId: number,
    payload: SolicitudCotizacionCancelacion,
  ): Observable<SolicitudCotizacionData> {
    const id = this.validarId(versionId, "Id de la versión");
    return defer(() =>
      this.http
        .post<unknown>(`${this.urlBase()}/solicitud/cancelar/${id}`, payload)
        .pipe(map((respuesta) => this.interpretar(respuesta))),
    ).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible cancelar la solicitud de cotización.",
          ),
        ),
      ),
    );
  }

  /**
   * Lista las solicitudes creadas por el tercero, con filtros y paginación
   * base 0. No envía filtros vacíos ni la vigencia "todas" (`undefined`).
   */
  listarSolicitante(
    terceroId: number,
    filtros: SolicitudCotizacionListadoFiltros,
  ): Observable<SolicitudCotizacionListadoData> {
    return defer(() => {
      const tercero = this.validarId(terceroId, "Id del tercero");
      let params = new HttpParams()
        .set(
          "pagina",
          String(this.validarEntero(filtros.pagina, "pagina", 0)),
        )
        .set(
          "tamanio",
          String(this.validarEntero(filtros.tamanio, "tamanio", 1, 100)),
        );
      if (filtros.vigencia != null) {
        params = params.set(
          "vigencia",
          String(this.validarEntero(filtros.vigencia, "vigencia", 1)),
        );
      }
      if (filtros.unidadEjecutora != null) {
        params = params.set(
          "unidadEjecutora",
          String(
            this.validarEntero(
              filtros.unidadEjecutora,
              "unidadEjecutora",
              1,
            ),
          ),
        );
      }
      if (filtros.estado != null) {
        params = params.set(
          "estado",
          String(this.validarEntero(filtros.estado, "estado", 1)),
        );
      }
      const tipo = filtros.tipo?.trim();
      if (tipo) {
        params = params.set("tipo", tipo);
      }
      const busqueda = filtros.busqueda?.trim();
      if (busqueda) {
        params = params.set("busqueda", busqueda);
      }
      return this.http
        .get<unknown>(
          `${this.urlBase()}/solicitudes-cotizacion/solicitante/${tercero}`,
          { params },
        )
        .pipe(map((respuesta) => this.interpretarListado(respuesta)));
    }).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible consultar las solicitudes de cotización.",
          ),
        ),
      ),
    );
  }

  /**
   * Consulta el getOne de una versión con su detalle ensamblado. El
   * `terceroId` de la sesión permite al MID validar la visibilidad.
   */
  obtenerDetalle(
    versionId: number,
    terceroId: number,
  ): Observable<SolicitudCotizacionDetalleData> {
    return defer(() => {
      const id = this.validarId(versionId, "Id de la versión");
      const tercero = this.validarId(terceroId, "Id del tercero");
      const params = new HttpParams().set("terceroId", String(tercero));
      return this.http
        .get<unknown>(`${this.urlBase()}/solicitud/${id}`, { params })
        .pipe(map((respuesta) => this.interpretarDetalle(respuesta)));
    }).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible consultar el detalle de la solicitud.",
          ),
        ),
      ),
    );
  }

  private urlBase(): string {
    return urlBaseMid();
  }

  private interpretar(respuesta: unknown): SolicitudCotizacionData {
    const solicitudIdReconciliacion =
      this.extraerSolicitudIdReconciliacion(respuesta);
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
        0,
        "",
        solicitudIdReconciliacion,
      );
    }
    const envelope = respuesta as RespuestaMidCotizaciones<SolicitudCotizacionData>;
    if (
      typeof envelope.Success !== "boolean" ||
      typeof envelope.Status !== "string" ||
      typeof envelope.Message !== "string"
    ) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene Success, Status y Message válidos.",
        0,
        "",
        solicitudIdReconciliacion,
      );
    }
    const status = Number.parseInt(envelope.Status, 10);
    if (
      !envelope.Success ||
      !Number.isInteger(status) ||
      status < 200 ||
      status >= 300 ||
      status === 206
    ) {
      throw new SolicitudCotizacionMidError(
        envelope.Message || "El MID no pudo registrar la solicitud.",
        Number.isInteger(status) ? status : 0,
        this.detalleAvisos(envelope),
        solicitudIdReconciliacion,
      );
    }
    if (!envelope.Data || typeof envelope.Data !== "object") {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los datos de la solicitud.",
        0,
        "",
        solicitudIdReconciliacion,
      );
    }
    const data = envelope.Data;
    const id = this.idPositivo(data.Id);
    const solicitudId = this.idPositivo(data.SolicitudId);
    const versionId =
      data.VersionId == null ? id : this.idPositivo(data.VersionId);
    if (
      id === null ||
      solicitudId === null ||
      versionId === null ||
      versionId !== id
    ) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los identificadores completos de la solicitud.",
        0,
        "",
        solicitudIdReconciliacion,
      );
    }
    const solicitudAnidada =
      data.Solicitud && typeof data.Solicitud === "object"
        ? (data.Solicitud as Record<string, unknown>)
        : null;
    const numeroSolicitudDirecto =
      typeof data.NumeroSolicitud === "string" && data.NumeroSolicitud.trim()
        ? data.NumeroSolicitud
        : undefined;
    const numeroSolicitud =
      numeroSolicitudDirecto ?? solicitudAnidada?.["NumeroSolicitud"];
    return {
      Id: id,
      SolicitudId: solicitudId,
      VersionId: versionId,
      EstadoId:
        typeof data.EstadoId === "number" ? data.EstadoId : 0,
      Estado: typeof data.Estado === "string" ? data.Estado : "",
      NumeroSolicitud:
        typeof numeroSolicitud === "string" && numeroSolicitud.trim()
          ? numeroSolicitud.trim()
          : null,
    };
  }

  private interpretarBorradorConfirmado(
    respuesta: unknown,
    solicitudIdEsperada: number,
    numeroEsperado: string | undefined,
  ): SolicitudCotizacionConsultaItem {
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
        0,
      );
    }
    const envelope = respuesta as RespuestaMidCotizaciones<unknown>;
    if (
      typeof envelope.Success !== "boolean" ||
      typeof envelope.Status !== "string" ||
      typeof envelope.Message !== "string"
    ) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene Success, Status y Message válidos.",
        0,
      );
    }
    const status = Number.parseInt(envelope.Status, 10);
    if (
      !envelope.Success ||
      !Number.isInteger(status) ||
      status < 200 ||
      status >= 300 ||
      status === 206
    ) {
      throw new SolicitudCotizacionMidError(
        envelope.Message || "El MID no pudo confirmar el borrador.",
        Number.isInteger(status) ? status : 0,
        this.detalleAvisos(envelope),
      );
    }
    const data = envelope.Data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los datos de la consulta.",
        0,
      );
    }
    const listado = data as Partial<SolicitudCotizacionConsultaData>;
    const total = this.validarEnteroNoNegativo(listado.Total, "Total");
    if (
      total !== 1 ||
      !Array.isArray(listado.Solicitudes) ||
      listado.Solicitudes.length !== 1
    ) {
      throw new SolicitudCotizacionMidError(
        "No se pudo confirmar un único borrador vigente para la solicitud.",
        0,
      );
    }
    const fila = listado.Solicitudes[0];
    if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una fila inválida al confirmar el borrador.",
        0,
      );
    }
    const item = fila as Partial<SolicitudCotizacionConsultaItem>;
    const idSolicitud = this.idPositivo(item.SolicitudId);
    const versionId = this.idPositivo(item.VersionId);
    const numero =
      typeof item.NumeroSolicitud === "string"
        ? item.NumeroSolicitud.trim()
        : "";
    if (
      idSolicitud !== solicitudIdEsperada ||
      versionId === null ||
      !numero ||
      (numeroEsperado !== undefined && numero !== numeroEsperado) ||
      item.EstadoCodigo !== "BORRADOR_COT"
    ) {
      throw new SolicitudCotizacionMidError(
        "El registro leído no coincide con el borrador esperado o no está en estado BORRADOR_COT.",
        0,
      );
    }
    return {
      SolicitudId: idSolicitud,
      VersionId: versionId,
      NumeroSolicitud: numero,
      EstadoCodigo: "BORRADOR_COT",
    };
  }

  private interpretarListado(
    respuesta: unknown,
  ): SolicitudCotizacionListadoData {
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
        0,
      );
    }
    const envelope = respuesta as RespuestaMidCotizaciones<unknown>;
    if (
      typeof envelope.Success !== "boolean" ||
      typeof envelope.Status !== "string" ||
      typeof envelope.Message !== "string"
    ) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene Success, Status y Message válidos.",
        0,
      );
    }
    if (!envelope.Success || envelope.Status.startsWith("206")) {
      throw new SolicitudCotizacionMidError(
        envelope.Message || "El MID no pudo consultar las solicitudes.",
        Number(envelope.Status) || 0,
        this.detalleAvisos(envelope),
      );
    }
    const data = envelope.Data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los datos del listado.",
        0,
      );
    }
    const lista = data as Partial<SolicitudCotizacionListadoData>;
    const total = this.validarEnteroNoNegativo(lista.Total, "Total");
    const pagina = this.validarEnteroNoNegativo(lista.Pagina, "Pagina");
    const tamanioPagina = this.validarEnteroNoNegativo(
      lista.TamanioPagina,
      "TamanioPagina",
    );
    if (!Array.isArray(lista.Data)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene la lista de solicitudes.",
        0,
      );
    }
    const filas = lista.Data.map((fila) => this.validarFilaListado(fila));
    return {
      Total: total,
      Pagina: pagina,
      TamanioPagina: tamanioPagina,
      Data: filas,
    };
  }

  private validarFilaListado(fila: unknown): SolicitudCotizacionListadoItem {
    if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una fila inválida en el listado.",
        0,
      );
    }
    const item = fila as Partial<SolicitudCotizacionListadoItem>;
    this.validarId(item.Id, "Id de la solicitud");
    return item as SolicitudCotizacionListadoItem;
  }

  private interpretarDetalle(
    respuesta: unknown,
  ): SolicitudCotizacionDetalleData {
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
        0,
      );
    }
    const envelope = respuesta as RespuestaMidCotizaciones<unknown>;
    if (
      typeof envelope.Success !== "boolean" ||
      typeof envelope.Status !== "string" ||
      typeof envelope.Message !== "string"
    ) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene Success, Status y Message válidos.",
        0,
      );
    }
    if (!envelope.Success || envelope.Status.startsWith("206")) {
      throw new SolicitudCotizacionMidError(
        envelope.Message || "El MID no pudo consultar la solicitud.",
        Number(envelope.Status) || 0,
        this.detalleAvisos(envelope),
      );
    }
    const data = envelope.Data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los datos de la solicitud.",
        0,
      );
    }
    const detalle = (data as { Detalle?: unknown }).Detalle;
    if (!detalle || typeof detalle !== "object" || Array.isArray(detalle)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene el detalle de la solicitud.",
        0,
      );
    }
    const valor = detalle as Partial<SolicitudCotizacionDetalleData>;
    this.validarId(valor.Id, "Id de la versión");
    this.validarId(valor.SolicitudId, "SolicitudId");
    this.validarId(valor.VersionId, "VersionId");
    for (const campo of [
      "Items",
      "FormasPago",
      "ActividadesEconomicas",
      "NucleosBasicos",
      "DocumentosRequeridos",
      "Documentos",
      "Historial",
    ] as const) {
      if (valor[campo] !== undefined && !Array.isArray(valor[campo])) {
        throw new SolicitudCotizacionMidError(
          `La respuesta del MID no contiene una lista válida en Detalle.${campo}.`,
          0,
        );
      }
    }
    return valor as SolicitudCotizacionDetalleData;
  }

  private detalleAvisos(envelope: RespuestaMidCotizaciones<unknown>): string {
    const avisos = envelope.MetaData?.Errors ?? [];
    return avisos
      .map((aviso) => aviso.message ?? "")
      .filter((mensaje) => mensaje.length > 0)
      .join(" · ");
  }

  private traducir(
    error: unknown,
    mensajePorDefecto = "No fue posible registrar la solicitud de cotización.",
  ): SolicitudCotizacionMidError {
    if (error instanceof SolicitudCotizacionMidError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      const cuerpo = error.error;
      if (cuerpo && typeof cuerpo === "object" && !Array.isArray(cuerpo)) {
        const envelope = cuerpo as Partial<RespuestaMidCotizaciones<unknown>>;
        if (typeof envelope.Message === "string" && envelope.Message.trim()) {
          return new SolicitudCotizacionMidError(
            envelope.Message,
            error.status,
            typeof envelope.Status === "string" ? envelope.Status : "",
            this.extraerSolicitudIdReconciliacion(cuerpo),
          );
        }
      }
      if (error.status === 0) {
        return new SolicitudCotizacionMidError(
          "No fue posible conectar con el servicio de cotizaciones. Verifique la red e intente nuevamente.",
          0,
          "",
          this.extraerSolicitudIdReconciliacion(error.error),
        );
      }
      return new SolicitudCotizacionMidError(
        mensajePorDefecto,
        error.status,
        "",
        this.extraerSolicitudIdReconciliacion(error.error),
      );
    }
    return new SolicitudCotizacionMidError(mensajePorDefecto, 0);
  }

  private validarEnteroNoNegativo(valor: unknown, campo: string): number {
    if (
      typeof valor !== "number" ||
      !Number.isSafeInteger(valor) ||
      valor < 0
    ) {
      throw new SolicitudCotizacionMidError(
        `El MID devolvió un ${campo} inválido.`,
        0,
      );
    }
    return valor;
  }

  private validarEntero(
    valor: number,
    campo: string,
    minimo: number,
    maximo?: number,
  ): number {
    if (
      typeof valor !== "number" ||
      !Number.isSafeInteger(valor) ||
      valor < minimo ||
      (maximo !== undefined && valor > maximo)
    ) {
      throw new SolicitudCotizacionMidError(
        `El parámetro ${campo} del listado no es válido.`,
        0,
      );
    }
    return valor;
  }

  private validarId(valor: unknown, campo: string): number {
    if (
      typeof valor !== "number" ||
      !Number.isSafeInteger(valor) ||
      valor <= 0
    ) {
      throw new SolicitudCotizacionMidError(
        `El MID devolvió un ${campo} inválido.`,
        0,
      );
    }
    return valor;
  }

  private idPositivo(valor: unknown): number | null {
    return typeof valor === "number" &&
      Number.isSafeInteger(valor) &&
      valor > 0
      ? valor
      : null;
  }

  private extraerSolicitudIdReconciliacion(
    respuesta: unknown,
  ): number | null {
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      return null;
    }
    const envelope = respuesta as { Data?: unknown };
    const data = envelope.Data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }
    return this.idPositivo(
      (data as Record<string, unknown>)["SolicitudId"],
    );
  }
}
