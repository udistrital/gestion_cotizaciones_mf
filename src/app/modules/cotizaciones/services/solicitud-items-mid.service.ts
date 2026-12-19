import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, throwError } from "rxjs";
import {
  ItemSolicitudMidCreacion,
  ItemSolicitudMidEdicion,
  ItemSolicitudMidRespuesta,
} from "../models/items-mid.mapper";
import {
  CuerpoCargueMasivo,
  LoteCargueMasivo,
  ResultadoCargueMasivo,
} from "../models/cargue-masivo.model";
import { RespuestaMidCotizaciones } from "../models/solicitud-cotizacion-mid.model";
import {
  SolicitudCotizacionMidError,
  urlBaseMid,
} from "./solicitud-cotizacion-mid.service";

/** Forma de `Data` en `GET /v1/solicitud/{id}` cuando el MID la incluye. */
interface SolicitudMidConMaximo {
  MaxDetSolicitudCotizacionId?: unknown;
}

/** Mensaje para cuando no se sabe si el MID creó los ítems. */
const MENSAJE_RESULTADO_DESCONOCIDO =
  "No se recibió una respuesta válida del servidor. El resultado del cargue es desconocido: revise la solicitud antes de volver a cargar el archivo.";

/** Mensaje de respaldo para un fallo del cargue sin texto del MID. */
const MENSAJE_CARGUE_GENERICO =
  "No fue posible completar el cargue masivo de ítems.";

/**
 * Error del cargue masivo.
 *
 * `status` es el código HTTP, o `0` cuando no hubo respuesta válida. `lote` trae el
 * resumen del MID cuando llega en la respuesta (502 con el resultado sin registrar).
 * `resultadoDesconocido` indica que el MID pudo crear ítems sin que el MF lo sepa.
 */
export class CargueMasivoError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly lote: LoteCargueMasivo | null = null,
    readonly resultadoDesconocido = false,
  ) {
    super(message);
    this.name = "CargueMasivoError";
  }
}

/** Quita el prefijo `data:<tipo>;base64,` si el valor lo trae. */
function quitarPrefijoDataUrl(base64: string): string {
  return base64.replace(/^data:[^,]*,/, "");
}

/**
 * Cliente HTTP de los ítems de una versión de solicitud (`/v1/solicitud/detalle/{id}`).
 *
 * Todos los métodos reciben `histMstId`, el identificador de la versión
 * (`hist_mst_solicitud_cotizacion.id`). Los errores llegan como
 * `SolicitudCotizacionMidError`, con el código HTTP del MID o `0` cuando no hubo
 * respuesta válida.
 */
@Injectable({ providedIn: "root" })
export class SolicitudItemsMidService {
  private readonly http = inject(HttpClient);

  /** Lista los ítems activos de la versión. Una respuesta sin datos equivale a lista vacía. */
  listar(histMstId: number): Observable<ItemSolicitudMidRespuesta[]> {
    return this.ejecutar(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      return this.http
        .get<unknown>(`${urlBaseMid()}/solicitud/detalle/${id}`)
        .pipe(map((respuesta) => this.interpretarLista(respuesta)));
    });
  }

  /**
   * Registra un ítem nuevo en la versión. Solo lo acepta el MID cuando la
   * versión está en Borrador.
   */
  registrar(
    histMstId: number,
    cuerpo: ItemSolicitudMidCreacion,
  ): Observable<ItemSolicitudMidRespuesta> {
    return this.ejecutar(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      return this.http
        .post<unknown>(`${urlBaseMid()}/solicitud/detalle/${id}`, cuerpo)
        .pipe(map((respuesta) => this.interpretarItem(respuesta)));
    });
  }

  /**
   * Actualiza un ítem ya relacionado con la versión. El cuerpo no lleva
   * `DetSolicitudCotizacionId`: el ítem se identifica por la ruta.
   */
  editar(
    histMstId: number,
    histDetId: number,
    cuerpo: ItemSolicitudMidEdicion,
  ): Observable<ItemSolicitudMidRespuesta> {
    return this.ejecutar(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      const detalle = this.validarId(histDetId, "Identificador del ítem");
      return this.http
        .put<unknown>(
          `${urlBaseMid()}/solicitud/detalle/${id}/${detalle}`,
          cuerpo,
        )
        .pipe(map((respuesta) => this.interpretarItem(respuesta)));
    });
  }

  /** Quita el ítem de la versión. Completa sin valor cuando el MID responde con éxito. */
  eliminar(histMstId: number, histDetId: number): Observable<void> {
    return this.ejecutar(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      const detalle = this.validarId(histDetId, "Identificador del ítem");
      return this.http
        .delete<unknown>(`${urlBaseMid()}/solicitud/detalle/${id}/${detalle}`)
        .pipe(
          map((respuesta) => {
            this.desenvolver(respuesta);
          }),
        );
    });
  }

  /**
   * Envía la plantilla al MID para crear los ítems de la versión en un solo lote.
   *
   * Emite `estado` 201 cuando todas las filas se crean y 206 cuando alguna se rechaza.
   * El error es un `CargueMasivoError`. El 502 con lote trae el resumen sin registrar.
   * Una falta de respuesta o un 504 marca `resultadoDesconocido`, porque el MID pudo
   * procesar el archivo sin que el MF lo reciba.
   */
  cargarPlantilla(
    histMstId: number,
    cuerpo: CuerpoCargueMasivo,
  ): Observable<ResultadoCargueMasivo> {
    return defer(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      const envio: CuerpoCargueMasivo = {
        ...cuerpo,
        base64data: quitarPrefijoDataUrl(cuerpo.base64data),
      };
      return this.http
        .post<unknown>(
          `${urlBaseMid()}/solicitud/detalle/cargue-masivo/${id}`,
          envio,
          { observe: "response" },
        )
        .pipe(
          map((respuesta) =>
            this.interpretarCargue(respuesta.status, respuesta.body),
          ),
        );
    }).pipe(
      catchError((error: unknown) =>
        throwError(() => this.traducirCargue(error)),
      ),
    );
  }

  /**
   * Lee `MaxDetSolicitudCotizacionId` de la versión. Es el mayor
   * `DetSolicitudCotizacionId` de la solicitud, o `0` si no tiene ítems.
   *
   * Si el campo falta o no es un entero no negativo, falla sin emitir valor.
   */
  maximoDetalle(histMstId: number): Observable<number> {
    return this.ejecutar(() => {
      const id = this.validarId(histMstId, "Identificador de la versión");
      return this.http
        .get<unknown>(`${urlBaseMid()}/solicitud/${id}`)
        .pipe(map((respuesta) => this.interpretarMaximo(respuesta)));
    });
  }

  /** Interpreta la respuesta del cargue: 201 o 206 con un lote válido en `Data`. */
  private interpretarCargue(
    estado: number,
    cuerpo: unknown,
  ): ResultadoCargueMasivo {
    const lote = this.leerLote(cuerpo);
    if ((estado !== 201 && estado !== 206) || lote === null) {
      throw new CargueMasivoError(MENSAJE_RESULTADO_DESCONOCIDO, 0, null, true);
    }
    return { estado, lote };
  }

  /** Devuelve `Data` como lote si trae las listas `Correctos` y `Erróneos`. */
  private leerLote(cuerpo: unknown): LoteCargueMasivo | null {
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
      return null;
    }
    const datos = (cuerpo as { Data?: unknown }).Data;
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
      return null;
    }
    const { Correctos, Erróneos } = datos as Partial<
      Record<"Correctos" | "Erróneos", unknown>
    >;
    if (!Array.isArray(Correctos) || !Array.isArray(Erróneos)) {
      return null;
    }
    return datos as LoteCargueMasivo;
  }

  /** Convierte cualquier fallo del cargue en `CargueMasivoError`. */
  private traducirCargue(error: unknown): CargueMasivoError {
    if (error instanceof CargueMasivoError) {
      return error;
    }
    if (error instanceof SolicitudCotizacionMidError) {
      return new CargueMasivoError(error.message, error.status, null, true);
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status === 504) {
        return new CargueMasivoError(
          MENSAJE_RESULTADO_DESCONOCIDO,
          error.status,
          null,
          true,
        );
      }
      const mensaje =
        this.mensajeDelCuerpo(error.error) ?? MENSAJE_CARGUE_GENERICO;
      const lote = error.status === 502 ? this.leerLote(error.error) : null;
      return new CargueMasivoError(mensaje, error.status, lote, false);
    }
    return new CargueMasivoError(MENSAJE_RESULTADO_DESCONOCIDO, 0, null, true);
  }

  /** Devuelve el `Message` del envelope del MID, o `null` si no trae texto. */
  private mensajeDelCuerpo(cuerpo: unknown): string | null {
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
      return null;
    }
    const mensaje = (cuerpo as { Message?: unknown }).Message;
    return typeof mensaje === "string" && mensaje.trim() ? mensaje : null;
  }

  /** Envuelve la operación para que cualquier fallo llegue como `SolicitudCotizacionMidError`. */
  private ejecutar<T>(operacion: () => Observable<T>): Observable<T> {
    return defer(operacion).pipe(
      catchError((error: unknown) => throwError(() => this.traducir(error))),
    );
  }

  /** Convierte `Data` en lista de ítems. Sin datos equivale a lista vacía. */
  private interpretarLista(respuesta: unknown): ItemSolicitudMidRespuesta[] {
    const datos = this.desenvolver(respuesta);
    if (datos === null) {
      return [];
    }
    if (!Array.isArray(datos)) {
      throw this.respuestaNoValida(
        "La respuesta del MID no contiene una lista de ítems.",
      );
    }
    return datos as ItemSolicitudMidRespuesta[];
  }

  /** Valida que `Data` sea un ítem y lo devuelve. */
  private interpretarItem(respuesta: unknown): ItemSolicitudMidRespuesta {
    const datos = this.desenvolver(respuesta);
    if (datos === null || typeof datos !== "object" || Array.isArray(datos)) {
      throw this.respuestaNoValida("La respuesta del MID no contiene el ítem.");
    }
    return datos as ItemSolicitudMidRespuesta;
  }

  /** Extrae `MaxDetSolicitudCotizacionId` de `Data`, que debe ser un entero no negativo. */
  private interpretarMaximo(respuesta: unknown): number {
    const datos = this.desenvolver(respuesta);
    if (datos === null || typeof datos !== "object" || Array.isArray(datos)) {
      throw this.respuestaNoValida(
        "La respuesta del MID no contiene los datos de la solicitud.",
      );
    }
    const maximo = (datos as SolicitudMidConMaximo).MaxDetSolicitudCotizacionId;
    if (
      typeof maximo !== "number" ||
      !Number.isSafeInteger(maximo) ||
      maximo < 0
    ) {
      throw this.respuestaNoValida(
        "La respuesta del MID no contiene un MaxDetSolicitudCotizacionId válido.",
      );
    }
    return maximo;
  }

  /**
   * Valida el envelope y devuelve `Data`. Un envelope con `Success` falso o con
   * estado 206 se trata como error, igual que en `SolicitudCotizacionMidService`.
   */
  private desenvolver(respuesta: unknown): unknown {
    if (
      !respuesta ||
      typeof respuesta !== "object" ||
      Array.isArray(respuesta)
    ) {
      throw this.respuestaNoValida(
        "El MID devolvió una respuesta que no corresponde al envelope documentado.",
      );
    }
    const envelope = respuesta as RespuestaMidCotizaciones<unknown>;
    if (
      typeof envelope.Success !== "boolean" ||
      typeof envelope.Status !== "string" ||
      typeof envelope.Message !== "string"
    ) {
      throw this.respuestaNoValida(
        "La respuesta del MID no contiene Success, Status y Message válidos.",
      );
    }
    if (!envelope.Success || envelope.Status.startsWith("206")) {
      throw new SolicitudCotizacionMidError(
        envelope.Message ||
          "El MID no pudo completar la operación sobre los ítems.",
        Number(envelope.Status) || 0,
        this.detalleAvisos(envelope),
      );
    }
    return envelope.Data ?? null;
  }

  /** Une los avisos de `MetaData.Errors` en un solo texto. */
  private detalleAvisos(envelope: RespuestaMidCotizaciones<unknown>): string {
    const avisos = envelope.MetaData?.Errors ?? [];
    return avisos
      .map((aviso) => aviso.message ?? "")
      .filter((mensaje) => mensaje.length > 0)
      .join(" · ");
  }

  /** Error para una respuesta que no cumple el envelope documentado (estado 0). */
  private respuestaNoValida(mensaje: string): SolicitudCotizacionMidError {
    return new SolicitudCotizacionMidError(mensaje, 0);
  }

  /** Convierte cualquier fallo de la petición en `SolicitudCotizacionMidError`. */
  private traducir(error: unknown): SolicitudCotizacionMidError {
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
      return new SolicitudCotizacionMidError(
        "No fue posible completar la operación sobre los ítems de la solicitud.",
        error.status,
      );
    }
    return new SolicitudCotizacionMidError(
      "No fue posible completar la operación sobre los ítems de la solicitud.",
      0,
    );
  }

  /** Acepta solo enteros positivos seguros, que es el formato de los identificadores del MID. */
  private validarId(valor: unknown, campo: string): number {
    if (
      typeof valor !== "number" ||
      !Number.isSafeInteger(valor) ||
      valor <= 0
    ) {
      throw new SolicitudCotizacionMidError(`${campo} inválido.`, 0);
    }
    return valor;
  }
}
