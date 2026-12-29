import { Injectable, inject } from "@angular/core";
import {
  catchError,
  defer,
  forkJoin,
  map,
  Observable,
  of,
  switchMap,
} from "rxjs";
import type { DetalleInvitacionProveedor } from "../models/invitacion-proveedor.model";
import type { OfertaDetalleMid } from "../models/oferta-mid.model";
import {
  esBorradorMid,
  ofertaRegistroDesdeRespuesta,
  prepararEnvioOferta,
  REQUISITO_SOPORTE_COTIZACION,
  respuestaDesdeOfertaMid,
  type ArchivoPorCargar,
  type ReferenciasArchivosOferta,
} from "../models/oferta-proveedor-mid.mapper";
import type {
  BaseActualizacionRespuesta,
  BaseRespuestaProveedor,
  DocumentoRespuestaResuelto,
  RespuestaProveedor,
  ResultadoActualizacionRespuesta,
} from "../models/respuesta-proveedor.model";
import { ArchivosOfertaService, type ArchivoOfertaCargado } from "./archivos-oferta.service";
import { OfertasMidService } from "./ofertas-mid.service";
import { RespuestaProveedorServiceMock } from "./respuesta-proveedor.service";
import { SolicitudCotizacionMidService } from "./solicitud-cotizacion-mid.service";
import { SolicitudesService } from "./solicitudes.service";

/**
 * Ids de solicitud que existen en el MID. En las URL y en el modelo del
 * proveedor el id entero es el de la versión (`hist_mst_solicitud_cotizacion`).
 */
function esSolicitudMid(solicitudId: string): boolean {
  return /^[1-9]\d*$/.test(solicitudId.trim());
}

/**
 * `RespuestaProveedorService` conectado al MID para las solicitudes reales
 * (id numérico); las de ejemplo siguen en la capa simulada.
 *
 * Flujo de la oferta en el MID (rol proveedor, el proveedor sale del token):
 * - Responder (P-04): se registra (`POST`) o, si quedó un borrador en el MID,
 *   se corrige (`PUT`), y enseguida se envía (`ENVIAR`). El MID solo acepta
 *   la oferta completa, así que el "guardar borrador" de la pantalla sigue
 *   siendo local (este equipo) y no escribe en el MID.
 * - Actualizar (P-05): `PUT` con la oferta completa crea una versión nueva
 *   tras una modificación aprobada de la solicitud.
 * - Consultar (P-06): `GET /solicitud/oferta/proveedor/{id}`.
 *
 * El MF identifica la solicitud por el id de la versión; los endpoints de
 * ofertas usan el id raíz, que se obtiene del detalle de la versión.
 *
 * Los archivos se cargan antes con `ArchivosOfertaService`; mientras esa carga
 * no exista, el envío falla con un mensaje explícito y no escribe nada.
 */
@Injectable()
export class RespuestaProveedorServiceMid extends RespuestaProveedorServiceMock {
  private readonly ofertasMid = inject(OfertasMidService);
  private readonly archivos = inject(ArchivosOfertaService);
  private readonly solicitudMid = inject(SolicitudCotizacionMidService);

  /** Id raíz de cada versión de solicitud ya consultada. */
  private readonly raices = new Map<string, number>();

  /** Nombres de los ítems de cada solicitud abierta, para los mensajes de validación. */
  private readonly nombresItems = new Map<string, ReadonlyMap<string, string>>();

  constructor() {
    super(inject(SolicitudesService));
  }

  override obtenerBase(
    detalle: DetalleInvitacionProveedor,
    proveedorId: string,
  ): Observable<BaseRespuestaProveedor> {
    if (!esSolicitudMid(detalle.solicitud.id)) {
      return super.obtenerBase(detalle, proveedorId);
    }
    this.recordarItems(detalle);
    return this.cargarRespuesta(detalle.solicitud.id, proveedorId, detalle.solicitud.version).pipe(
      map((respuesta) => ({
        items: detalle.solicitud.items,
        documentos: detalle.solicitud.documentos?.requeridos ?? [],
        respuesta,
      })),
    );
  }

  override obtenerActualizacion(
    detalle: DetalleInvitacionProveedor,
    proveedorId: string,
  ): Observable<BaseActualizacionRespuesta> {
    if (!esSolicitudMid(detalle.solicitud.id)) {
      return super.obtenerActualizacion(detalle, proveedorId);
    }
    this.recordarItems(detalle);
    return this.cargarRespuesta(detalle.solicitud.id, proveedorId, detalle.solicitud.version).pipe(
      map((respuestaVigente) => {
        if (!respuestaVigente || respuestaVigente.estado !== "enviada") {
          throw new Error("No existe una respuesta enviada que se pueda actualizar.");
        }
        if (!detalle.adenda) {
          throw new Error(
            "La solicitud no tiene una modificación aprobada que exija actualizar la respuesta.",
          );
        }
        return {
          items: detalle.solicitud.items,
          itemsAnteriores: detalle.adenda.itemsAnteriores,
          documentos: detalle.solicitud.documentos?.requeridos ?? [],
          respuestaVigente,
          adenda: detalle.adenda,
          proveedor: detalle.proveedor,
          // El borrador de la actualización vive en este equipo, no en el MID.
          borrador: null,
        };
      }),
    );
  }

  override obtenerMiCotizacion(
    detalle: DetalleInvitacionProveedor,
    proveedorId: string,
  ): Observable<RespuestaProveedor | null> {
    if (!esSolicitudMid(detalle.solicitud.id)) {
      return super.obtenerMiCotizacion(detalle, proveedorId);
    }
    return this.cargarRespuesta(detalle.solicitud.id, proveedorId, detalle.solicitud.version).pipe(
      map((respuesta) => (respuesta?.estado === "enviada" ? respuesta : null)),
    );
  }

  /** El MID solo recibe la oferta completa: el borrador queda en este equipo. */
  override guardarBorrador(respuesta: RespuestaProveedor): Observable<void> {
    return esSolicitudMid(respuesta.solicitudId) ? of(undefined) : super.guardarBorrador(respuesta);
  }

  override guardarBorradorActualizacion(respuesta: RespuestaProveedor): Observable<void> {
    return esSolicitudMid(respuesta.solicitudId)
      ? of(undefined)
      : super.guardarBorradorActualizacion(respuesta);
  }

  override eliminarBorrador(solicitudId: string, proveedorId: string): Observable<void> {
    return esSolicitudMid(solicitudId) ? of(undefined) : super.eliminarBorrador(solicitudId, proveedorId);
  }

  override eliminarBorradorActualizacion(
    solicitudId: string,
    proveedorId: string,
    versionSolicitud: string,
  ): Observable<void> {
    return esSolicitudMid(solicitudId)
      ? of(undefined)
      : super.eliminarBorradorActualizacion(solicitudId, proveedorId, versionSolicitud);
  }

  /**
   * Registra (o corrige el borrador) y envía la oferta. Antes de cargar
   * archivos valida la respuesta y verifica que la oferta no se haya enviado.
   */
  override enviar(respuesta: RespuestaProveedor): Observable<RespuestaProveedor> {
    if (!esSolicitudMid(respuesta.solicitudId)) {
      return super.enviar(respuesta);
    }
    return defer(() => {
      const porCargar = prepararEnvioOferta(respuesta, this.nombresItems.get(respuesta.solicitudId));
      return this.idRaiz(respuesta.solicitudId).pipe(
        switchMap((id) => this.enviarEnMid(id, respuesta, porCargar)),
      );
    });
  }

  private enviarEnMid(
    id: number,
    respuesta: RespuestaProveedor,
    porCargar: readonly ArchivoPorCargar[],
  ): Observable<RespuestaProveedor> {
    return this.ofertasMid.obtenerPropia(id).pipe(
      switchMap((existente) => {
        if (existente && !esBorradorMid(existente)) {
          throw new Error(
            "Su oferta ya fue enviada. Si la solicitud tiene una modificación aprobada, use «Modificar respuesta».",
          );
        }
        return this.resolverReferencias(id, respuesta, porCargar, true).pipe(
          switchMap((referencias) => {
            const cuerpo = ofertaRegistroDesdeRespuesta(respuesta, referencias);
            return existente
              ? this.ofertasMid.actualizar(id, cuerpo)
              : this.ofertasMid.registrar(id, cuerpo);
          }),
        );
      }),
      switchMap(() => this.ofertasMid.enviar(id)),
      switchMap(() =>
        this.cargarRespuesta(respuesta.solicitudId, respuesta.proveedorId, respuesta.versionSolicitudRespondida),
      ),
      map((enviada) => {
        if (!enviada) {
          throw new Error("La oferta se envió, pero no fue posible consultarla. Recargue la página.");
        }
        return enviada;
      }),
    );
  }

  /**
   * Ajusta la oferta enviada tras una modificación aprobada: el MID crea una
   * versión nueva y conserva la anterior en el historial. Solo viajan los
   * documentos que se cambiaron; el MID conserva los demás.
   */
  override actualizar(respuesta: RespuestaProveedor): Observable<ResultadoActualizacionRespuesta> {
    if (!esSolicitudMid(respuesta.solicitudId)) {
      return super.actualizar(respuesta);
    }
    return defer(() => {
      const porCargar = prepararEnvioOferta(respuesta, this.nombresItems.get(respuesta.solicitudId));
      return this.idRaiz(respuesta.solicitudId).pipe(
        switchMap((id) => this.actualizarEnMid(id, respuesta, porCargar)),
      );
    });
  }

  private actualizarEnMid(
    id: number,
    respuesta: RespuestaProveedor,
    porCargar: readonly ArchivoPorCargar[],
  ): Observable<ResultadoActualizacionRespuesta> {
    return this.cargarRespuesta(respuesta.solicitudId, respuesta.proveedorId, respuesta.versionSolicitudRespondida).pipe(
      switchMap((anterior) => {
        if (!anterior || anterior.estado !== "enviada") {
          throw new Error("No existe una respuesta enviada que se pueda actualizar.");
        }
        return this.resolverReferencias(id, respuesta, porCargar, false).pipe(
          switchMap((referencias) =>
            this.ofertasMid.actualizar(id, ofertaRegistroDesdeRespuesta(respuesta, referencias)),
          ),
          switchMap(() =>
            this.cargarRespuesta(respuesta.solicitudId, respuesta.proveedorId, respuesta.versionSolicitudRespondida),
          ),
          map((actualizada): ResultadoActualizacionRespuesta => {
            if (!actualizada) {
              throw new Error("La oferta se actualizó, pero no fue posible consultarla. Recargue la página.");
            }
            const vigentes = new Set(actualizada.items.map((item) => item.itemId));
            return {
              respuesta: { ...actualizada, actualizadaParaVersion: respuesta.versionSolicitudRespondida },
              totalAnterior: anterior.total,
              itemsActivos: actualizada.items.length,
              itemsSuprimidos: anterior.items.filter((item) => !vigentes.has(item.itemId)).length,
              // Referencia visible de la versión radicada en el MID.
              hash: `${actualizada.radicado ?? actualizada.id}-${actualizada.version}`,
            };
          }),
        );
      }),
    );
  }

  /**
   * Los archivos de las ofertas del MID están en el gestor documental, que
   * todavía no se consulta desde aquí.
   */
  override obtenerDocumentoRespuesta(
    radicadoId: string,
    accion: "ver" | "descargar",
  ): Observable<DocumentoRespuestaResuelto> {
    return super.obtenerDocumentoRespuesta(radicadoId, accion).pipe(
      catchError(() =>
        of({
          disponible: false,
          mensaje:
            "La consulta de los archivos de la oferta en el gestor documental aún no está disponible.",
        }),
      ),
    );
  }

  /**
   * Oferta del proveedor de la sesión como `RespuestaProveedor`, con el
   * total de cada versión anterior (el detalle solo trae el de la pedida).
   */
  private cargarRespuesta(
    solicitudId: string,
    proveedorId: string,
    versionSolicitud: string,
  ): Observable<RespuestaProveedor | null> {
    return this.idRaiz(solicitudId).pipe(
      switchMap((id) =>
        this.ofertasMid.obtenerPropia(id).pipe(
          switchMap((oferta) => {
            if (!oferta) {
              return of(null);
            }
            return this.totalesAnteriores(id, oferta).pipe(
              map((totalesVersiones) =>
                respuestaDesdeOfertaMid(oferta, { solicitudId, proveedorId, versionSolicitud, totalesVersiones }),
              ),
            );
          }),
        ),
      ),
    );
  }

  /**
   * Id raíz (`mst_solicitud_cotizacion.id`) de la versión `versionId`, que es
   * el id con el que el MF identifica la solicitud. Se consulta una vez.
   */
  private idRaiz(versionId: string): Observable<number> {
    const conocida = this.raices.get(versionId);
    if (conocida) {
      return of(conocida);
    }
    return this.solicitudMid.obtenerDetalle(Number(versionId), null).pipe(
      map((detalle) => {
        const raiz = detalle.SolicitudId;
        if (!Number.isInteger(raiz) || raiz <= 0) {
          throw new Error("El MID no devolvió el id de la solicitud.");
        }
        this.raices.set(versionId, raiz);
        return raiz;
      }),
    );
  }

  private totalesAnteriores(id: number, oferta: OfertaDetalleMid): Observable<ReadonlyMap<number, number>> {
    const anteriores = oferta.Versiones.filter((version) => !version.Vigente);
    if (anteriores.length === 0) {
      return of(new Map());
    }
    return forkJoin(
      anteriores.map((version) =>
        this.ofertasMid
          .obtenerPropia(id, version.Id)
          .pipe(map((detalle) => [version.Id, detalle?.Totales.Total ?? 0] as const)),
      ),
    ).pipe(map((pares) => new Map(pares)));
  }

  /**
   * Carga los archivos nuevos y arma las referencias del cuerpo. Con
   * `incluirRadicados` (registro o corrección del borrador) también viajan
   * los documentos ya radicados; en el ajuste se omiten para que el MID los
   * conserve.
   */
  private resolverReferencias(
    id: number,
    respuesta: RespuestaProveedor,
    porCargar: readonly ArchivoPorCargar[],
    incluirRadicados: boolean,
  ): Observable<ReferenciasArchivosOferta> {
    const cargas: Observable<readonly [string, ArchivoOfertaCargado]>[] = porCargar.map((pendiente) =>
      this.archivos
        .cargar(
          id,
          pendiente.archivo,
          pendiente.requisitoId === REQUISITO_SOPORTE_COTIZACION
            ? { tipo: "soporte" }
            : { tipo: "documento", documentoRequeridoId: Number(pendiente.requisitoId) },
        )
        .pipe(map((cargado) => [pendiente.requisitoId, cargado] as const)),
    );
    return (cargas.length ? forkJoin(cargas) : of([])).pipe(
      map((resultados) => {
        const cargados = new Map(resultados);
        const soporte = respuesta.archivos.find((archivo) => archivo.requisitoId === REQUISITO_SOPORTE_COTIZACION);
        const soporteUuid = cargados.get(REQUISITO_SOPORTE_COTIZACION)?.uuid ?? soporte?.radicadoId ?? "";
        const documentos = new Map<string, { enlace: string; nombre?: string }>();
        for (const archivo of respuesta.archivos) {
          if (archivo.requisitoId === REQUISITO_SOPORTE_COTIZACION) {
            continue;
          }
          const cargado = cargados.get(archivo.requisitoId);
          if (cargado) {
            documentos.set(archivo.requisitoId, { enlace: cargado.enlace, nombre: cargado.nombre });
          } else if (incluirRadicados && archivo.radicadoId) {
            documentos.set(archivo.requisitoId, { enlace: archivo.radicadoId, nombre: archivo.nombre });
          }
        }
        return { soporteUuid, documentos };
      }),
    );
  }

  private recordarItems(detalle: DetalleInvitacionProveedor): void {
    this.nombresItems.set(
      detalle.solicitud.id,
      new Map(detalle.solicitud.items.map((item) => [item.id, item.nombre])),
    );
  }
}
