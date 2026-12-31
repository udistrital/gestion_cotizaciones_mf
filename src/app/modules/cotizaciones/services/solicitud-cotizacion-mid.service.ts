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
  SolicitudCotizacionData,
  SolicitudCotizacionListadoData,
  SolicitudCotizacionListadoFiltros,
  SolicitudCotizacionListadoItem,
  SolicitudCotizacionModificacion,
  SolicitudCotizacionProveedorData,
  SolicitudCotizacionProveedorFiltros,
  SolicitudCotizacionProveedorItem,
} from "../models/solicitud-cotizacion-mid.model";
import type { SolicitudCotizacionDetalleData } from "../models/solicitud-cotizacion-detalle.model";
import type {
  SolicitudVersionMid,
  SolicitudVersionesMid,
} from "../models/solicitud-version.model";

/** El MID no está configurado o la respuesta no cumple el contrato. */
export class SolicitudCotizacionMidError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detalle = "",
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
   * Abre una modificación real a partir del maestro de la solicitud.
   *
   * @param idMst Identificador `mst_solicitud_cotizacion.id`.
   * @param payload Auditoría con el tercero identificado en la sesión.
   * @returns Nueva versión de modificación devuelta por el MID.
   */
  modificar(
    idMst: number,
    payload: SolicitudCotizacionModificacion,
  ): Observable<SolicitudCotizacionData> {
    const id = this.validarId(idMst, "Id del maestro");
    return defer(() =>
      this.http
        .post<unknown>(
          `${this.urlBase()}/solicitud/modificar/${id}`,
          payload,
        )
        .pipe(map((respuesta) => this.interpretar(respuesta))),
    ).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible iniciar la modificación de la solicitud.",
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
   * Lista las solicitudes invitadas a los proveedores activos del tercero.
   * El MID resuelve el proveedor por `terceroId` y devuelve el estado de
   * postulación derivado para cada invitación.
   */
  listarProveedor(
    terceroId: number,
    filtros: SolicitudCotizacionProveedorFiltros,
  ): Observable<SolicitudCotizacionProveedorData> {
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
      if (filtros.dependencia != null) {
        params = params.set(
          "dependencia",
          String(this.validarEntero(filtros.dependencia, "dependencia", 1)),
        );
      }
      const estado = filtros.estado?.trim().toUpperCase();
      if (estado) {
        params = params.set("estado", estado);
      }
      const tipo = filtros.tipo?.trim().toUpperCase();
      if (tipo) {
        params = params.set("tipo", tipo);
      }
      const busqueda = filtros.busqueda?.trim();
      if (busqueda) {
        params = params.set("busqueda", busqueda);
      }
      const grupo = filtros.grupo?.trim().toLowerCase();
      if (grupo && grupo !== "todas") {
        params = params.set("grupo", grupo);
      }
      if (filtros.orden === "asc" || filtros.orden === "desc") {
        params = params.set("orden", filtros.orden);
      }
      return this.http
        .get<unknown>(
          `${this.urlBase()}/solicitudes-cotizacion/proveedor/${tercero}`,
          { params },
        )
        .pipe(map((respuesta) => this.interpretarListadoProveedor(respuesta)));
    }).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible consultar las solicitudes del proveedor.",
          ),
        ),
      ),
    );
  }

  /**
   * Consulta el getOne de una versión con su detalle ensamblado. El
   * `terceroId` de la sesión permite al MID validar la visibilidad de
   * creador/ordenador. `null` lo omite a propósito: el proveedor invitado no
   * es ni lo uno ni lo otro, y su acceso lo valida el MID en las ofertas.
   */
  obtenerDetalle(
    versionId: number,
    terceroId: number | null,
  ): Observable<SolicitudCotizacionDetalleData> {
    return defer(() => {
      const id = this.validarId(versionId, "Id de la versión");
      const params =
        terceroId === null
          ? undefined
          : new HttpParams().set(
              "terceroId",
              String(this.validarId(terceroId, "Id del tercero")),
            );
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

  /**
   * Lista todas las versiones activas de la solicitud a la que pertenece la
   * versión indicada. El `terceroId` aplica la misma visibilidad del detalle.
   */
  listarVersiones(
    versionId: number,
    terceroId: number,
  ): Observable<SolicitudVersionesMid> {
    return defer(() => {
      const id = this.validarId(versionId, "Id de la versión");
      const tercero = this.validarId(terceroId, "Id del tercero");
      const params = new HttpParams().set("terceroId", String(tercero));
      return this.http
        .get<unknown>(`${this.urlBase()}/solicitud/versiones/${id}`, { params })
        .pipe(map((respuesta) => this.interpretarVersiones(respuesta)));
    }).pipe(
      catchError((error: unknown) =>
        throwError(() =>
          this.traducir(
            error,
            "No fue posible consultar las versiones de la solicitud.",
          ),
        ),
      ),
    );
  }

  private urlBase(): string {
    return urlBaseMid();
  }

  private interpretar(respuesta: unknown): SolicitudCotizacionData {
    if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
        0,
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
      );
    }
    if (!envelope.Success || envelope.Status.startsWith("206")) {
      throw new SolicitudCotizacionMidError(
        envelope.Message || "El MID no pudo registrar la solicitud.",
        Number(envelope.Status) || 0,
        this.detalleAvisos(envelope),
      );
    }
    if (!envelope.Data || typeof envelope.Data !== "object") {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene los datos de la solicitud.",
        0,
      );
    }
    const data = envelope.Data;
    return {
      Id: this.validarId(data.Id, "Id de la versión"),
      SolicitudId: this.validarId(data.SolicitudId, "SolicitudId"),
      VersionId:
        typeof data.VersionId === "number" ? data.VersionId : data.Id,
      EstadoId:
        typeof data.EstadoId === "number" ? data.EstadoId : 0,
      Estado: typeof data.Estado === "string" ? data.Estado : "",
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

  private interpretarListadoProveedor(
    respuesta: unknown,
  ): SolicitudCotizacionProveedorData {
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
    const lista = data as Partial<SolicitudCotizacionProveedorData>;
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
    const filas = lista.Data.map((fila) =>
      this.validarFilaListadoProveedor(fila),
    );
    const conteosBrutos =
      lista.Conteos && typeof lista.Conteos === "object" && !Array.isArray(lista.Conteos)
        ? lista.Conteos
        : undefined;
    const conteos: Record<string, number> = {};
    if (conteosBrutos) {
      for (const [clave, valor] of Object.entries(conteosBrutos)) {
        if (typeof valor === "number" && Number.isFinite(valor) && valor >= 0) {
          conteos[clave] = valor;
        }
      }
    }
    return {
      Total: total,
      Pagina: pagina,
      TamanioPagina: tamanioPagina,
      Conteos: conteos,
      Data: filas,
    };
  }

  private validarFilaListadoProveedor(
    fila: unknown,
  ): SolicitudCotizacionProveedorItem {
    if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una fila inválida en el listado del proveedor.",
        0,
      );
    }
    const item = fila as Partial<SolicitudCotizacionProveedorItem>;
    this.validarId(item.Id, "Id de la solicitud");
    this.validarId(item.SolicitudId, "SolicitudId");
    if (
      typeof item.EstadoPostulacion !== "string" ||
      !item.EstadoPostulacion.trim()
    ) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una fila sin EstadoPostulacion.",
        0,
      );
    }
    return item as SolicitudCotizacionProveedorItem;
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

  private interpretarVersiones(respuesta: unknown): SolicitudVersionesMid {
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
        envelope.Message || "El MID no pudo consultar las versiones.",
        Number(envelope.Status) || 0,
        this.detalleAvisos(envelope),
      );
    }
    const data = envelope.Data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene las versiones de la solicitud.",
        0,
      );
    }
    const valor = data as Partial<SolicitudVersionesMid>;
    const solicitudId = this.validarId(valor.SolicitudId, "SolicitudId");
    const versionActualId = this.validarId(
      valor.VersionActualId,
      "VersionActualId",
    );
    const total = this.validarEnteroNoNegativo(valor.Total, "Total");
    if (!Array.isArray(valor.Versiones) || valor.Versiones.length === 0) {
      throw new SolicitudCotizacionMidError(
        "La respuesta del MID no contiene la lista de versiones.",
        0,
      );
    }
    const versiones = valor.Versiones.map((version) =>
      this.validarVersion(version),
    );
    if (total !== versiones.length) {
      throw new SolicitudCotizacionMidError(
        "El total de versiones no coincide con la lista recibida.",
        0,
      );
    }
    return {
      SolicitudId: solicitudId,
      VersionActualId: versionActualId,
      Total: total,
      Versiones: versiones,
    };
  }

  private validarVersion(version: unknown): SolicitudVersionMid {
    if (!version || typeof version !== "object" || Array.isArray(version)) {
      throw new SolicitudCotizacionMidError(
        "El MID devolvió una versión inválida.",
        0,
      );
    }
    const valor = version as Partial<SolicitudVersionMid>;
    return {
      VersionId: this.validarId(valor.VersionId, "VersionId"),
      Numero: this.validarId(valor.Numero, "Numero"),
      EstadoId: this.validarId(valor.EstadoId, "EstadoId"),
      Estado: typeof valor.Estado === "string" ? valor.Estado : "",
      EstadoNombre:
        typeof valor.EstadoNombre === "string" ? valor.EstadoNombre : "",
      Vigente: valor.Vigente === true,
      AnteriorId:
        typeof valor.AnteriorId === "number" &&
        Number.isSafeInteger(valor.AnteriorId) &&
        valor.AnteriorId > 0
          ? valor.AnteriorId
          : null,
      FechaCreacion:
        typeof valor.FechaCreacion === "string" ? valor.FechaCreacion : null,
      FechaModificacion:
        typeof valor.FechaModificacion === "string"
          ? valor.FechaModificacion
          : null,
      UsuarioCreacionId:
        typeof valor.UsuarioCreacionId === "number" &&
        Number.isSafeInteger(valor.UsuarioCreacionId) &&
        valor.UsuarioCreacionId > 0
          ? valor.UsuarioCreacionId
          : null,
      UsuarioNombre:
        typeof valor.UsuarioNombre === "string" ? valor.UsuarioNombre : "",
    };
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
          );
        }
      }
      if (error.status === 0) {
        return new SolicitudCotizacionMidError(
          "No fue posible conectar con el servicio de cotizaciones. Verifique la red e intente nuevamente.",
          0,
        );
      }
      return new SolicitudCotizacionMidError(mensajePorDefecto, error.status);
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
}
