import { Injectable, inject } from "@angular/core";
import { catchError, forkJoin, map, Observable, of, switchMap, throwError } from "rxjs";
import { textoPlanoDesdeHtml } from "src/app/shared/utils/texto-plano";
import { MIN_CARACTERES_JUSTIFICACION } from "src/app/shared/validators/justificacion.validator";
import type { AccionEstadoMid, CambioEstadoMid } from "../models/cambio-estado-mid.model";
import type {
  FiltroSolicitudes,
  ResultadoListado,
  Solicitud,
  SolicitudDetalle,
} from "../models/solicitud.model";
import { codigoMidParaFiltro, estadoDesdeCodigoMid } from "../models/estado-solicitud-mid.mapper";
import { detalleDesdeMid } from "../models/solicitud-detalle-mid.model";
import { solicitudDesdeMid } from "../models/solicitud-listado-mid.model";
import type { DetalleInvitacionProveedor } from "../models/invitacion-proveedor.model";
import { detalleProveedorDesdeMid } from "../models/detalle-proveedor-mid.mapper";
import { mapearSolicitudDetalleMid } from "../models/solicitud-cotizacion-detalle.mapper";
import { proyectarSolicitudProveedor, SolicitudesServiceMock } from "./solicitudes.service";
import { DependenciasService } from "./dependencias.service";
import { OfertasMidService } from "./ofertas-mid.service";
import { SolicitudCotizacionMidService } from "./solicitud-cotizacion-mid.service";
import { EstadoSolicitudMidService } from "./estado-solicitud-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";
import { SolicitudesListadoMidService } from "./solicitudes-listado-mid.service";

/** Máximo de filas por página que acepta el MID. */
const MAXIMO_POR_PAGINA_MID = 100;

/**
 * `SolicitudesService` conectado al MID.
 *
 * El listado del solicitante (`listar`), el detalle (`obtenerPorId`), la
 * cancelación (`cancelarSolicitud`) y el contexto del proveedor invitado
 * (`obtenerDetalleProveedor`) usan solo las solicitudes que existen en la
 * base de datos. Los demás métodos
 * siguen en la capa simulada (`SolicitudesServiceMock`) hasta que el MID
 * publique sus operaciones.
 */
@Injectable()
export class SolicitudesServiceMid extends SolicitudesServiceMock {
  private readonly listadoMid = inject(SolicitudesListadoMidService);
  private readonly estadoMid = inject(EstadoSolicitudMidService);
  private readonly solicitudMid = inject(SolicitudCotizacionMidService);
  private readonly ofertasMid = inject(OfertasMidService);
  private readonly dependencias = inject(DependenciasService);

  /**
   * Filas del último listado, por id de la URL. Evita consultar de nuevo el
   * MID al abrir el detalle desde el listado.
   */
  private readonly filasMid = new Map<string, Solicitud>();

  override listar(
    criterios: Partial<FiltroSolicitudes>,
    pagina: number,
    porPagina: number,
  ): Observable<ResultadoListado> {
    const estado = codigoMidParaFiltro(criterios.estado);
    // Filtros que la base todavía no permite aplicar: el estado no existe en
    // el MID, o la unidad ejecutora y el tipo de cotización no se pueden
    // comparar (la base guarda Ids). Ninguna solicitud real coincide.
    if (estado === null || criterios.unidadEjecutora || criterios.tipoCotizacion) {
      return of({ solicitudes: [], total: 0 });
    }

    const vigencia = Number(criterios.vigencia);
    const limite = Math.min(Math.max(1, porPagina), MAXIMO_POR_PAGINA_MID);
    return this.listadoMid
      .listar({
        // "historico" (u otro valor no numérico) = todas las vigencias.
        vigencia: Number.isInteger(vigencia) && vigencia > 0 ? vigencia : undefined,
        estado,
        busqueda: criterios.busqueda,
        limit: limite,
        offset: Math.max(0, pagina) * limite,
      })
      .pipe(
        map((listado) => ({
          solicitudes: this.recordar(listado.Solicitudes.map(solicitudDesdeMid)),
          total: listado.Total,
        })),
      );
  }

  /**
   * Detalle mínimo de una solicitud real (ver `detalleDesdeMid`).
   *
   * `id` es el número de la solicitud. Si la fila no está en el último listado
   * (por ejemplo, al recargar la página) se pide al MID con el filtro `numero`.
   * Devuelve `null` si la solicitud no existe en la base de datos o si `id` es
   * un entero: ese es el Id de la versión y lo carga `solicitudDetalleResolver`.
   */
  override obtenerPorId(id: string): Observable<SolicitudDetalle | null> {
    if (/^\d+$/.test(id.trim())) {
      return of(null);
    }
    return this.filaPorId(id).pipe(
      catchError(() => of(null)),
      switchMap((fila) =>
        fila ? of(detalleDesdeMid(fila)) : super.obtenerPorId(id),
      ),
    );
  }

  /**
   * Contexto del proveedor invitado (P-02 a P-06) desde el MID.
   *
   * El id de la URL es el id de la versión de la solicitud, el mismo que usa
   * la bandeja del proveedor; la oferta se consulta con el id raíz que trae
   * el detalle. Los ids no numéricos son las solicitudes de ejemplo y
   * conservan el contexto simulado. Devuelve `null` si la solicitud no
   * existe; si el usuario no es un proveedor invitado, el error del MID llega
   * con su mensaje.
   */
  override obtenerDetalleProveedor(id: string): Observable<DetalleInvitacionProveedor | null> {
    const clave = id.trim();
    if (!/^[1-9]\d*$/.test(clave)) {
      return super.obtenerDetalleProveedor(clave);
    }
    return forkJoin({
      detalleMid: this.solicitudMid.obtenerDetalle(Number(clave), null),
      dependencias: this.dependencias.obtenerDependencias().pipe(catchError(() => of([]))),
    }).pipe(
      switchMap(({ detalleMid, dependencias }) =>
        this.ofertasMid.obtenerPropia(detalleMid.SolicitudId).pipe(
          map((oferta) =>
            detalleProveedorDesdeMid({
              detalleMid,
              oferta,
              solicitud: proyectarSolicitudProveedor(
                mapearSolicitudDetalleMid(detalleMid, {
                  dependenciasPorId: new Map(
                    dependencias.map((dependencia) => [Number(dependencia.valor), dependencia.etiqueta]),
                  ),
                }),
              ),
            }),
          ),
        ),
      ),
      catchError((error: unknown) =>
        error instanceof SolicitudCotizacionMidError && error.status === 404
          ? of(null)
          : throwError(() => error),
      ),
    );
  }

  /** Cancela la solicitud en el MID o, si es un ejemplo, en la capa mock. */
  override cancelarSolicitud(
    id: string,
    justificacion: string,
  ): Observable<SolicitudDetalle> {
    return this.filaPorId(id).pipe(
      catchError(() => of(null)),
      switchMap((fila) => {
        if (fila) {
          return this.cambiarEstado(id, "CANCELAR", justificacion);
        }
        if (this.listarVersionesEjemplo(id).length === 0) {
          return throwError(
            () =>
              new Error(
                "La solicitud ya no existe o no está disponible.",
              ),
          );
        }
        return super.cancelarSolicitud(id, justificacion);
      }),
    );
  }

  /**
   * Ejecuta una acción con `POST /solicitud/estado/{id}`.
   *
   * Envía el estado que el usuario ve en pantalla (`mid.estadoId`): si en la
   * base ya es otro, el MID responde 409 y se descarta la copia en memoria
   * para que la siguiente consulta traiga el estado real. La justificación
   * llega como HTML del editor y se envía en texto plano.
   */
  private cambiarEstado(
    id: string,
    accion: AccionEstadoMid,
    justificacion: string,
  ): Observable<SolicitudDetalle> {
    const motivo = textoPlanoDesdeHtml(justificacion).trim();
    if (motivo.length < MIN_CARACTERES_JUSTIFICACION) {
      return throwError(
        () =>
          new Error(
            `La justificación debe tener al menos ${MIN_CARACTERES_JUSTIFICACION} caracteres.`,
          ),
      );
    }
    return this.filaPorId(id).pipe(
      switchMap((fila) => {
        if (!fila?.mid?.estadoId) {
          throw new Error("La solicitud ya no existe o no está disponible.");
        }
        const anterior = fila;
        return this.estadoMid
          .cambiarEstado(fila.mid.solicitudId, {
            Accion: accion,
            EstadoActualId: fila.mid.estadoId,
            Justificacion: motivo,
          })
          .pipe(map((cambio) => detalleDesdeMid(this.aplicarCambio(anterior, cambio))));
      }),
      catchError((error: unknown) => {
        if (error instanceof SolicitudCotizacionMidError && error.status === 409) {
          this.filasMid.delete(id.trim());
        }
        return throwError(() => error);
      }),
    );
  }

  /**
   * Fila del último listado o, si no está, la que devuelve el MID.
   *
   * Un id entero no se busca: en las URL es el Id de la versión, y tratarlo
   * como Id de la solicitud abriría la de otro expediente.
   */
  private filaPorId(id: string): Observable<Solicitud | null> {
    const clave = id.trim();
    if (!clave || /^\d+$/.test(clave)) {
      return of(null);
    }
    const enMemoria = this.filasMid.get(clave);
    if (enMemoria) {
      return of(enMemoria);
    }
    return this.listadoMid
      .listar({
        numero: clave,
        limit: 1,
        offset: 0,
      })
      .pipe(
        map((listado) => {
          const [fila] = this.recordar(listado.Solicitudes.map(solicitudDesdeMid));
          return fila && fila.id === clave ? fila : null;
        }),
      );
  }

  /**
   * Refleja en la fila (y en la copia en memoria) el cambio que registró el
   * MID. La constancia de cancelación usa los datos que devuelve el MID.
   */
  private aplicarCambio(fila: Solicitud, cambio: CambioEstadoMid): Solicitud {
    const estado = estadoDesdeCodigoMid(cambio.EstadoNuevo.Codigo) ?? fila.estado;
    const fecha = fechaHoraConstancia(cambio.Fecha);
    const actualizada: Solicitud = {
      ...fila,
      estado,
      ultimaModificacion: fecha,
      mid: fila.mid ? { ...fila.mid, estadoId: cambio.EstadoNuevo.Id } : fila.mid,
      ...(cambio.Accion === "CANCELAR"
        ? {
            cancelacion: {
              estadoAnterior: fila.estado,
              justificacion: cambio.Justificacion,
              fecha,
              usuario: String(cambio.ResponsableTerceroId),
              autor: "Usuario autenticado",
              rol: "Solicitante (JD u OG)",
              // PENDIENTE: el MID todavía no notifica a los oferentes.
              destinatariosNotificados: 0,
            },
          }
        : {}),
    };
    this.filasMid.set(actualizada.id, actualizada);
    return actualizada;
  }

  /** Guarda las filas traducidas en memoria y descarta las que no tienen estado. */
  private recordar(filas: readonly (Solicitud | null)[]): Solicitud[] {
    const validas = filas.filter((fila): fila is Solicitud => fila !== null);
    for (const fila of validas) {
      this.filasMid.set(fila.id, fila);
    }
    return validas;
  }
}

/**
 * Fecha del historial del MID en el formato del expediente
 * ("14/12/2026 10:05 COT"). Si el CRUD envía un formato que el navegador no
 * interpreta, se usa la hora actual (el registro acaba de ocurrir).
 */
export function fechaHoraConstancia(fechaMid: string): string {
  const leida = new Date(fechaMid);
  const fecha = isNaN(leida.getTime()) ? new Date() : leida;
  const dosDigitos = (n: number): string => String(n).padStart(2, "0");
  return (
    `${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}/${fecha.getFullYear()} ` +
    `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())} COT`
  );
}
