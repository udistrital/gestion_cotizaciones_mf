/**
 * Conversión entre la respuesta del proveedor (P-04/P-05/P-06) y la oferta
 * del MID (`/v1/solicitud/oferta/...`, rol proveedor).
 *
 * Correspondencia de campos:
 *
 * | MF (`RespuestaProveedor`)           | MID (`OfertaRegistro`)                  |
 * |-------------------------------------|-----------------------------------------|
 * | `fechaVencimiento` (AAAA-MM-DD)     | `FechaVencimiento`                      |
 * | `condicionesComerciales`            | `InformacionEntrega`                    |
 * | `descuentoPorcentaje` (número)      | `Descuentos` (texto: "5" = 5 %)         |
 * | `notaAdicional` (HTML del editor)   | `Observaciones` (texto plano)           |
 * | archivo `soporte-cotizacion`        | `SoporteCotizacion` (UUID del gestor)   |
 * | ítem `det-{n}`                      | `DetSolicitudCotizacionId` = n          |
 * | `valorUnitario`                     | `ValorUnitario`                         |
 * | `iva` ("19", "5", "0", exento…)     | `Iva` (tasa 0.19, 0.05 o 0)             |
 * | `nota` del ítem                     | `FichaTecnica` (obligatoria en el MID)  |
 * | archivo de un requisito             | `Documentos[]`: `DocumentoRequeridoId`, |
 * |                                     | `Enlace` y `Nombre`                     |
 *
 * El MID calcula los totales sin el descuento (lo guarda como texto libre),
 * así que el total del MID puede diferir del que el MF muestra con descuento.
 */
import { textoPlanoDesdeHtml } from "src/app/shared/utils/texto-plano";
import {
  estadoPostulacionDesdeCodigo,
  type EstadoPostulacionProveedor,
} from "src/app/core/constants/estados-solicitud.const";
import type {
  DocumentoOfertaRegistroMid,
  ItemOfertaRegistroMid,
  OfertaDetalleMid,
  OfertaRegistroMid,
} from "./oferta-mid.model";
import {
  etiquetaVersionOferta,
  idItemSolicitud,
  radicadoOferta,
  tipoIvaDesdeTasa,
} from "./oferta-mid.model";
import type {
  DocumentoRespuestaProveedor,
  ItemRespuestaProveedor,
  RespuestaProveedor,
  VersionRespuestaProveedor,
} from "./respuesta-proveedor.model";
import { tasaIvaOferta } from "./respuesta-proveedor.model";

/** `requisitoId` con el que la pantalla identifica el soporte de la cotización. */
export const REQUISITO_SOPORTE_COTIZACION = "soporte-cotizacion";

/** Estados de la postulación (catálogo `EST_POST_COT`). */
export const ESTADO_POSTULACION_MID = {
  aplicando: "APLICANDO_POST",
  ofertaEnviada: "OFERTA_ENVIADA_POST",
  pendienteAjuste: "PEND_AJUSTE_POST",
  ajusteConfirmado: "AJUSTE_CONF_POST",
  enEvaluacion: "EN_EVALUACION_POST",
  adjudicada: "ADJUDICADA_POST",
  noAdjudicada: "NO_ADJUDICADA_POST",
  adjudicadaConfirmada: "ADJUDICADA_CONF_POST",
  noAdjudicadaConfirmada: "NO_ADJUDIC_CONF_POST",
  vencida: "VENCIDA_POST",
} as const;

/**
 * Estado de la postulación del MF a partir del código del MID.
 *
 * Sin oferta registrada la invitación está "aplicando" (puede responder). Un
 * código vacío corresponde a ofertas guardadas antes del catálogo: el MID las
 * trata como enviadas, y aquí también. El resto usa el mapeo compartido de la
 * bandeja (`estadoPostulacionDesdeCodigo`).
 */
export function estadoPostulacionDesdeMid(
  oferta: Pick<OfertaDetalleMid, "Version"> | null,
): EstadoPostulacionProveedor {
  if (!oferta) {
    return "aplicando";
  }
  const codigo = (oferta.Version.EstadoCodigo ?? "").trim();
  return codigo ? estadoPostulacionDesdeCodigo(codigo) : "oferta-enviada";
}

/** true si la oferta todavía no se envió (borrador en el MID). */
export function esBorradorMid(oferta: Pick<OfertaDetalleMid, "Version">): boolean {
  return (
    (oferta.Version.EstadoCodigo ?? "").trim().toUpperCase() ===
    ESTADO_POSTULACION_MID.aplicando
  );
}

/** `DetSolicitudCotizacionId` a partir del id del ítem en el MF (`det-{n}`). */
export function detSolicitudDesdeItemId(itemId: string): number | null {
  const coincidencia = /^det-(\d+)$/.exec(itemId.trim());
  const id = coincidencia ? Number(coincidencia[1]) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Descuento comercial como lo guarda el MID (texto libre). */
export function descuentoAMid(porcentaje: number | null): string | null {
  return porcentaje && porcentaje > 0 ? String(porcentaje) : null;
}

/** Descuento del MID de vuelta a porcentaje; `null` si no es un número. */
export function descuentoDesdeMid(texto: string | null | undefined): number | null {
  const limpio = (texto ?? "").replace("%", "").replace(",", ".").trim();
  if (!limpio) {
    return null;
  }
  const valor = Number(limpio);
  return Number.isFinite(valor) && valor >= 0 ? valor : null;
}

/** Error de una respuesta que el MID rechazaría; se detecta antes de cargar archivos. */
export class OfertaProveedorInvalidaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "OfertaProveedorInvalidaError";
  }
}

/** Archivo que hay que cargar al gestor documental antes de registrar la oferta. */
export interface ArchivoPorCargar {
  readonly requisitoId: string;
  readonly archivo: File;
}

/** Referencias ya resueltas (cargadas ahora o radicadas antes), por requisito. */
export interface ReferenciasArchivosOferta {
  readonly soporteUuid: string;
  readonly documentos: ReadonlyMap<string, { readonly enlace: string; readonly nombre?: string }>;
}

/**
 * Valida la respuesta contra las reglas del MID y devuelve los archivos que
 * hay que cargar. No carga nada: así una respuesta incompleta no deja
 * archivos huérfanos en el gestor documental.
 *
 * @param nombresItems Nombre visible de cada ítem, para los mensajes.
 */
export function prepararEnvioOferta(
  respuesta: RespuestaProveedor,
  nombresItems: ReadonlyMap<string, string> = new Map(),
): readonly ArchivoPorCargar[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(respuesta.fechaVencimiento.trim())) {
    throw new OfertaProveedorInvalidaError(
      "Indique la fecha de vencimiento de la oferta (AAAA-MM-DD).",
    );
  }
  const cotizados = itemsCotizados(respuesta.items);
  if (cotizados.length === 0) {
    throw new OfertaProveedorInvalidaError("La oferta debe cotizar al menos un ítem.");
  }
  const sinIdentificador = cotizados.filter((item) => detSolicitudDesdeItemId(item.itemId) === null);
  if (sinIdentificador.length > 0) {
    throw new OfertaProveedorInvalidaError(
      "Uno o más ítems no corresponden a la solicitud registrada en el MID. Recargue la solicitud e intente de nuevo.",
    );
  }
  const sinFicha = cotizados.filter((item) => !item.nota.trim());
  if (sinFicha.length > 0) {
    const nombres = sinFicha.map((item) => nombresItems.get(item.itemId) ?? item.itemId);
    throw new OfertaProveedorInvalidaError(
      `Describa la ficha técnica (nota) de cada ítem cotizado. Falta en: ${nombres.join(", ")}.`,
    );
  }

  const soporte = respuesta.archivos.filter(
    (documento) => documento.requisitoId === REQUISITO_SOPORTE_COTIZACION,
  );
  if (soporte.length !== 1 || (!soporte[0].archivo && !soporte[0].radicadoId)) {
    throw new OfertaProveedorInvalidaError("Adjunte el soporte de la cotización (un archivo).");
  }

  const porRequisito = new Map<string, DocumentoRespuestaProveedor[]>();
  for (const documento of respuesta.archivos) {
    if (documento.requisitoId === REQUISITO_SOPORTE_COTIZACION) {
      continue;
    }
    porRequisito.set(documento.requisitoId, [...(porRequisito.get(documento.requisitoId) ?? []), documento]);
  }
  for (const [requisitoId, documentos] of porRequisito) {
    if (!/^\d+$/.test(requisitoId)) {
      throw new OfertaProveedorInvalidaError(
        "Uno o más documentos no corresponden a los requeridos por la solicitud en el MID. Recargue la solicitud e intente de nuevo.",
      );
    }
    if (documentos.length > 1) {
      throw new OfertaProveedorInvalidaError(
        "Cada documento requerido admite un solo archivo. Deje un archivo por documento.",
      );
    }
  }

  return respuesta.archivos
    .filter((documento): documento is DocumentoRespuestaProveedor & { archivo: File } => !!documento.archivo)
    .map((documento) => ({ requisitoId: documento.requisitoId, archivo: documento.archivo }));
}

/**
 * Cuerpo del registro (o de la corrección/ajuste) con las referencias de
 * los archivos ya resueltas. Llamar después de `prepararEnvioOferta`.
 */
export function ofertaRegistroDesdeRespuesta(
  respuesta: RespuestaProveedor,
  referencias: ReferenciasArchivosOferta,
): OfertaRegistroMid {
  const items: ItemOfertaRegistroMid[] = itemsCotizados(respuesta.items).map((item) => ({
    DetSolicitudCotizacionId: detSolicitudDesdeItemId(item.itemId) as number,
    ValorUnitario: item.valorUnitario as number,
    Iva: tasaIvaOferta(item.iva) / 100,
    FichaTecnica: item.nota.trim(),
  }));
  const documentos: DocumentoOfertaRegistroMid[] = [];
  for (const [requisitoId, referencia] of referencias.documentos) {
    documentos.push({
      DocumentoRequeridoId: Number(requisitoId),
      Enlace: referencia.enlace,
      ...(referencia.nombre ? { Nombre: referencia.nombre } : {}),
    });
  }
  const observaciones = textoPlanoDesdeHtml(respuesta.notaAdicional ?? "");
  const condiciones = respuesta.condicionesComerciales.trim();
  return {
    FechaVencimiento: respuesta.fechaVencimiento.trim(),
    Descripcion: null,
    InformacionEntrega: condiciones || null,
    Descuentos: descuentoAMid(respuesta.descuentoPorcentaje),
    Observaciones: observaciones || null,
    SoporteCotizacion: referencias.soporteUuid,
    Items: items,
    Documentos: documentos,
  };
}

/** Ítems con valor que no fueron suprimidos por una modificación. */
function itemsCotizados(items: readonly ItemRespuestaProveedor[]): readonly ItemRespuestaProveedor[] {
  return items.filter((item) => !item.eliminado && item.valorUnitario !== null);
}

/** Datos del contexto que el MID no devuelve en la oferta. */
export interface ContextoRespuestaMid {
  /** Id de la solicitud en la URL del MF (id raíz). */
  readonly solicitudId: string;
  readonly proveedorId: string;
  /** Versión visible de la solicitud que se está respondiendo. */
  readonly versionSolicitud: string;
  /**
   * Total de cada versión anterior, por id de versión. El detalle del MID
   * solo trae los totales de la versión pedida: quien llama consulta las
   * demás (`?version=`).
   */
  readonly totalesVersiones: ReadonlyMap<number, number>;
}

/**
 * Respuesta del proveedor a partir de su oferta en el MID.
 *
 * Los archivos se representan como radicados: `radicadoId` guarda el UUID
 * del soporte o el `Enlace` del documento, de modo que una actualización
 * los conserva sin volver a cargarlos.
 */
export function respuestaDesdeOfertaMid(
  oferta: OfertaDetalleMid,
  contexto: ContextoRespuestaMid,
): RespuestaProveedor {
  const version = oferta.Version;
  const borrador = esBorradorMid(oferta);
  const items: ItemRespuestaProveedor[] = oferta.Items.filter((item) => item.Cotizado).map((item) => ({
    itemId: idItemSolicitud(item.DetSolicitudCotizacionId),
    valorUnitario: item.ValorUnitario,
    iva: tipoIvaDesdeTasa(item.Iva),
    nota: item.FichaTecnica ?? "",
  }));
  const archivos: DocumentoRespuestaProveedor[] = [];
  if (version.SoporteCotizacion) {
    archivos.push({
      requisitoId: REQUISITO_SOPORTE_COTIZACION,
      radicadoId: version.SoporteCotizacion,
      nombre: "Soporte de la cotización",
    });
  }
  for (const documento of oferta.Documentos) {
    archivos.push({
      requisitoId: String(documento.DocumentoRequeridoId),
      radicadoId: documento.Enlace,
      nombre: documento.Nombre?.trim() || documento.Descripcion || `Documento ${documento.Id}`,
    });
  }
  const anteriores: VersionRespuestaProveedor[] = oferta.Versiones.filter(
    (resumen) => !resumen.Vigente,
  )
    .sort((a, b) => a.Numero - b.Numero)
    .map((resumen) => ({
      version: etiquetaVersionOferta(resumen.Numero),
      revision: resumen.Numero,
      fecha: resumen.FechaEnvio,
      radicado: radicadoOferta(oferta.Id),
      // El MID no guarda la versión de la solicitud que respondía cada versión.
      versionSolicitud: "",
      total: contexto.totalesVersiones.get(resumen.Id) ?? 0,
    }));

  return {
    id: String(oferta.Id),
    solicitudId: contexto.solicitudId,
    invitacionId: String(oferta.InvitacionId),
    proveedorId: contexto.proveedorId,
    estado: borrador ? "borrador" : "enviada",
    items,
    fechaVencimiento: (version.FechaVencimiento ?? "").slice(0, 10),
    descuentoPorcentaje: descuentoDesdeMid(version.Descuentos),
    condicionesComerciales: version.InformacionEntrega ?? "",
    modalidad: "individual",
    archivos,
    notaAdicional: version.Observaciones ?? "",
    total: oferta.Totales.Total,
    version: etiquetaVersionOferta(version.Numero),
    revision: version.Numero,
    versionSolicitudRespondida: contexto.versionSolicitud,
    ...(borrador ? {} : { fechaRadicacion: version.FechaEnvio, radicado: radicadoOferta(oferta.Id) }),
    versionesAnteriores: anteriores,
  };
}
