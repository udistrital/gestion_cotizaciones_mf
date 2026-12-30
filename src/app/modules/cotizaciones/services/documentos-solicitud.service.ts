import { Injectable, inject } from "@angular/core";
import { Observable, defer, map, shareReplay, switchMap } from "rxjs";
import { nombreArchivoVisible } from "../models/documentos.model";
import type {
  ArchivoGestionDocumentalRemoto,
  ReferenciaGestionDocumentalRemota,
} from "../models/gestion-documental.model";
import { RegistroPersonaJuridicaCatalogosService } from "./catalogos/registro-persona-juridica-catalogos.service";
import { GestionDocumentalService } from "./gestion-documental.service";

export type AnexoSolicitudRemoto = ReferenciaGestionDocumentalRemota;
export type ArchivoSolicitudRemoto = ArchivoGestionDocumentalRemoto;
export { ErrorCargaGestionDocumental as ErrorCargaDocumentoSolicitud } from "./gestion-documental.service";
export type CodigoTipoDocumento = "DOC_INFOR" | "DOC_REQ" | "DOC_COMP";

@Injectable({ providedIn: "root" })
export class DocumentosSolicitudService {
  private readonly catalogos = inject(RegistroPersonaJuridicaCatalogosService);
  private readonly gestionDocumental = inject(GestionDocumentalService);
  private readonly tipoDocumentoIds$ = new Map<
    CodigoTipoDocumento,
    Observable<number>
  >();

  resolverTipoDocumentoId(codigo: CodigoTipoDocumento): Observable<number> {
    let tipoDocumentoId$ = this.tipoDocumentoIds$.get(codigo);
    if (!tipoDocumentoId$) {
      tipoDocumentoId$ = defer(() =>
        this.catalogos.obtenerCatalogoParametro("TIP_DOC_COT", "COTIZACIONES", {
          codigoActivoRequerido: codigo,
        }),
      ).pipe(
        map((opciones) => {
          const coincidencias = opciones.filter(
            (opcion) => opcion.codigo === codigo,
          );
          if (coincidencias.length !== 1) {
            throw new Error(
              coincidencias.length === 0
                ? `El catálogo de tipos documentales no contiene ${codigo}.`
                : `El catálogo de tipos documentales contiene más de un registro ${codigo}.`,
            );
          }
          const id = coincidencias[0].id;
          if (!Number.isSafeInteger(id) || id <= 0) {
            throw new Error(`El identificador del tipo ${codigo} no es válido.`);
          }
          return id;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.tipoDocumentoIds$.set(codigo, tipoDocumentoId$);
    }
    return tipoDocumentoId$;
  }

  listar(idSolicitud: number): Observable<readonly AnexoSolicitudRemoto[]> {
    return this.resolverTipoDocumentoId("DOC_INFOR").pipe(
      switchMap((tipoDocumentoId) =>
        this.gestionDocumental.listar(idSolicitud, tipoDocumentoId),
      ),
    );
  }

  cargar(
    idSolicitud: number,
    archivo: File,
    operacionId: string = crypto.randomUUID(),
  ): Observable<AnexoSolicitudRemoto> {
    return this.resolverTipoDocumentoId("DOC_INFOR").pipe(
      switchMap((tipoDocumentoId) =>
        this.gestionDocumental.cargar(idSolicitud, tipoDocumentoId, archivo, operacionId),
      ),
    );
  }

  descargar(
    idSolicitud: number,
    documentoId: number,
  ): Observable<{ readonly nombre: string; readonly blob: Blob }> {
    return this.resolverTipoDocumentoId("DOC_INFOR").pipe(
      switchMap((tipoDocumentoId) =>
        this.gestionDocumental.descargar(
          idSolicitud,
          documentoId,
          tipoDocumentoId,
        ),
      ),
      map((archivo) => ({
        ...archivo,
        nombre: nombreArchivoVisible(archivo.nombre),
      })),
    );
  }

  retirar(idSolicitud: number, documentoId: number): Observable<void> {
    return this.resolverTipoDocumentoId("DOC_INFOR").pipe(
      switchMap((tipoDocumentoId) =>
        this.gestionDocumental.retirar(
          idSolicitud,
          documentoId,
          tipoDocumentoId,
        ),
      ),
    );
  }
}
