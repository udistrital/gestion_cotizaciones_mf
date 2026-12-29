import { Injectable, inject } from "@angular/core";
import { Observable, catchError, defer, map, of, switchMap, throwError } from "rxjs";
import type { SolicitudDetalle } from "../models/solicitud.model";
import type {
  FiltroOferentes,
  OferenteTablero,
  ResultadoTableroOferentes,
} from "../models/oferente.model";
import { conteosOferentes } from "../models/oferente.model";
import type {
  DetalleProveedorOferta,
  DocumentoOfertaResuelto,
} from "../models/detalle-proveedor-oferta.model";
import type { ListadoOfertasMid } from "../models/oferta-mid.model";
import {
  detalleProveedorDesdeMid,
  documentosDesdeMid,
  oferenteDesdeMid,
} from "../models/oferta-mid.model";
import { OfertasMidService } from "./ofertas-mid.service";
import {
  OferentesServiceMock,
  coincideCriterios,
  ordenar,
  ubicacionesDe,
} from "./oferentes.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";
import { SolicitudesService } from "./solicitudes.service";

/**
 * Tablero de oferentes (S-07) y detalle del proveedor y su oferta (S-10)
 * leídos del MID. Solo consulta: no escribe nada.
 *
 * El comparador (S-09), la oferta seleccionada (S-11) y el reporte de
 * elegibles siguen en la implementación simulada hasta que el MID los publique.
 */
@Injectable()
export class OferentesServiceMid extends OferentesServiceMock {
  private readonly ofertas = inject(OfertasMidService);

  constructor(solicitudes: SolicitudesService) {
    super(solicitudes);
  }

  override listar(
    solicitud: SolicitudDetalle,
    criterios: Partial<FiltroOferentes>,
    pagina: number,
    porPagina: number,
  ): Observable<ResultadoTableroOferentes> {
    return this.tablero(solicitud).pipe(
      map((todos) => {
        const filtrados = todos.filter((oferente) =>
          coincideCriterios(oferente, criterios),
        );
        const desde = pagina * porPagina;
        return {
          oferentes: filtrados.slice(desde, desde + porPagina),
          total: filtrados.length,
          conteos: conteosOferentes(solicitud, todos),
          ubicaciones: ubicacionesDe(todos),
        };
      }),
    );
  }

  override obtenerDetalleProveedor(
    solicitud: SolicitudDetalle,
    proveedorId: string,
  ): Observable<DetalleProveedorOferta | null> {
    return this.listado(solicitud).pipe(
      switchMap((listado) => {
        const todos = this.oferentesDe(solicitud, listado);
        const indice = todos.findIndex(
          (oferente) => oferente.proveedor.id === proveedorId,
        );
        if (indice < 0) {
          // El proveedor no está invitado a esta solicitud.
          return of(null);
        }
        // Antes del cierre (RN-29) o sin oferta enviada no se pide el detalle.
        if (!todos[indice].respuesta) {
          return of(detalleProveedorDesdeMid(todos, indice, null));
        }
        return this.ofertas.obtener(idMid(solicitud), proveedorId).pipe(
          map((detalle) => detalleProveedorDesdeMid(todos, indice, detalle)),
          catchError((error: unknown) =>
            // La oferta pudo desaparecer entre el listado y el detalle.
            error instanceof SolicitudCotizacionMidError && error.status === 404
              ? of(detalleProveedorDesdeMid(todos, indice, null))
              : throwError(() => error),
          ),
        );
      }),
    );
  }

  override obtenerDocumentoOferta(
    solicitud: SolicitudDetalle,
    proveedorId: string,
    documentoId: string,
    accion: "ver" | "descargar",
  ): Observable<DocumentoOfertaResuelto> {
    return defer(() => this.ofertas.obtener(idMid(solicitud), proveedorId)).pipe(
      map((detalle) => {
        const original = detalle.Documentos.find(
          (item) => String(item.Id) === documentoId,
        );
        const documento = documentosDesdeMid(detalle).find(
          (item) => item.id === documentoId,
        );
        if (!original || !documento) {
          throw new SolicitudCotizacionMidError(
            "El documento solicitado no existe en la oferta radicada.",
            404,
          );
        }
        const disponible = documento.formatoValido && !!original.Enlace;
        const mensaje = !original.Enlace
          ? `El documento ${documento.nombreArchivo} no tiene un archivo asociado en el gestor documental.`
          : disponible
            ? `${accion === "ver" ? "Vista previa" : "Descarga"} de ${documento.nombreArchivo}: el archivo está registrado en el gestor documental (${original.Enlace}). El visor institucional se habilitará cuando se conecte el gestor de archivos.`
            : `El archivo ${documento.nombreArchivo} no cumple los formatos admitidos por la regla RN-41 (pdf, xls, xlsx, doc, docx).`;
        return { documento, disponible, mensaje };
      }),
    );
  }

  /** Todos los invitados de la solicitud, en el orden del tablero. */
  private tablero(solicitud: SolicitudDetalle): Observable<readonly OferenteTablero[]> {
    return this.listado(solicitud).pipe(
      map((listado) => this.oferentesDe(solicitud, listado)),
    );
  }

  private listado(solicitud: SolicitudDetalle): Observable<ListadoOfertasMid> {
    return defer(() => this.ofertas.listar(idMid(solicitud)));
  }

  private oferentesDe(
    solicitud: SolicitudDetalle,
    listado: ListadoOfertasMid,
  ): readonly OferenteTablero[] {
    return ordenar(
      listado.Invitaciones.map((fila) =>
        oferenteDesdeMid(solicitud.id, fila, listado.OfertasVisibles),
      ),
    );
  }
}

/**
 * Id de la solicitud en el MID (`mst_solicitud_cotizacion.id`).
 *
 * No es el `id` de la URL: en el MF una solicitud con número se identifica por
 * él (por ejemplo, `PRUEBA-115-A`), y el MID espera el id numérico.
 */
function idMid(solicitud: SolicitudDetalle): string {
  const id = solicitud.mid?.solicitudId;
  if (!id) {
    throw new SolicitudCotizacionMidError(
      "La solicitud no está registrada en el servicio de cotizaciones.",
      404,
    );
  }
  return String(id);
}
