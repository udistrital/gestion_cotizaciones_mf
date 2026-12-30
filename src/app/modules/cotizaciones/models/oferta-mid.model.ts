/**
 * Contrato de las ofertas en el MID y su conversión a los modelos del tablero
 * (S-07) y del detalle del proveedor y su oferta (S-10).
 *
 * - `GET /v1/solicitud/oferta/{id}` → `ListadoOfertasMid`.
 * - `GET /v1/solicitud/oferta/{id}/{proveedorId}[?version=]` → `OfertaDetalleMid`.
 * - `GET /v1/solicitud/oferta/proveedor/{id}[?version=]` → `OfertaDetalleMid`
 *   del proveedor de la sesión, incluido su borrador.
 * - `POST`/`PUT /v1/solicitud/oferta/{id}` y
 *   `POST /v1/solicitud/oferta/estado/{id}`: registro, corrección o ajuste y
 *   envío de la oferta del proveedor de la sesión (ver
 *   `oferta-proveedor-mid.mapper.ts`).
 *
 * El MID solo devuelve el id del proveedor: su nombre, NIT y ubicación están
 * en `gestion_proveedores_crud`, que aún no se integra. Mientras tanto se
 * muestran como "Sin información" y no se inventan.
 */

import type { InvitacionProveedor } from "./invitacion-proveedor.model";
import type { ItemSolicitud } from "./items.model";
import { formatoTamano } from "./items.model";
import type {
  OfertaComparada,
  OfertaSimulada,
} from "./comparativo.model";
import type {
  DetalleProveedorOferta,
  EventoOferta,
} from "./detalle-proveedor-oferta.model";
import { crearNavegacionOferentes } from "./detalle-proveedor-oferta.model";
import type { DocumentoOfertaRadicado } from "./documentos.model";
import {
  etiquetaClasificacion,
  etiquetaFormato,
  iconoPorFormato,
} from "./documentos.model";
import type {
  OferenteTablero,
  ResumenRespuestaOferente,
} from "./oferente.model";
import { formatoFechaHoraOferente } from "./oferente.model";
import type { ProveedorObjetivo } from "./proveedores.model";
import { identidadProveedor } from "./proveedores.model";
import type {
  ItemRespuestaProveedor,
  TipoIvaOferta,
} from "./respuesta-proveedor.model";
import { esFormatoSoporteOferta } from "./respuesta-proveedor.model";

/* ── Contrato del MID ─────────────────────────────────────────────────────── */

export interface TotalesOfertaMid {
  readonly Subtotal: number;
  readonly Iva: number;
  readonly Total: number;
}

export interface ResumenOfertaMid {
  readonly Id: number;
  readonly VersionId: number;
  readonly NumeroVersion: number;
  readonly CantidadVersiones: number;
  readonly FechaEnvio: string;
  readonly FechaVencimiento: string;
  readonly ItemsCotizados: number;
  readonly ItemsSolicitud: number;
  readonly Documentos: number;
  readonly Totales: TotalesOfertaMid;
  /** Estado de la postulación (`EST_POST_COT`); ausente en MID anteriores. */
  readonly EstadoId?: number;
  readonly EstadoCodigo?: string;
}

export interface InvitacionOfertaMid {
  readonly InvitacionId: number;
  readonly ProveedorId: number;
  readonly FechaInvitacion: string;
  /** `null` antes del cierre de la solicitud (RN-29). */
  readonly TieneOferta: boolean | null;
  readonly Oferta: ResumenOfertaMid | null;
}

export interface ListadoOfertasMid {
  readonly SolicitudId: number;
  /** `false` antes del cierre de la solicitud (RN-29). */
  readonly OfertasVisibles: boolean;
  readonly Conteos: {
    readonly Invitados: number;
    readonly ConOferta: number | null;
    readonly SinOferta: number | null;
  };
  readonly Invitaciones: readonly InvitacionOfertaMid[];
}

export interface VersionOfertaMid {
  readonly Id: number;
  readonly Numero: number;
  readonly Vigente: boolean;
  readonly AnteriorId: number | null;
  readonly FechaEnvio: string;
  readonly FechaVencimiento: string;
  readonly Descripcion: string | null;
  readonly InformacionEntrega: string | null;
  readonly Descuentos: string | null;
  readonly Observaciones: string | null;
  readonly SoporteCotizacion: string;
  /** Estado de la postulación (`EST_POST_COT`): `APLICANDO_POST`, `OFERTA_ENVIADA_POST`… */
  readonly EstadoId?: number;
  readonly EstadoCodigo?: string;
}

export interface ItemOfertaMid {
  readonly Id: number;
  readonly DetCotizacionId: number;
  readonly DetSolicitudCotizacionId: number;
  readonly Nombre: string;
  readonly Descripcion: string;
  readonly Cantidad: number;
  readonly UnidadMedidaId: number;
  readonly ValorUnitario: number | null;
  /** Tasa: 0.19, 0.05 o 0. */
  readonly Iva: number;
  readonly FichaTecnica: string;
  readonly Cotizado: boolean;
  readonly Subtotal: number;
  readonly ValorIva: number;
  readonly Total: number;
}

export interface DocumentoOfertaMid {
  readonly Id: number;
  readonly DocumentoRequeridoId: number;
  readonly Descripcion: string;
  readonly Obligatorio: boolean;
  readonly DocumentoId: number;
  readonly TipoDocumentoId: number;
  /** Nombre original del archivo; `null` en documentos anteriores a la 116. */
  readonly Nombre?: string | null;
  readonly Enlace: string;
  readonly FechaCreacion: string;
}

export interface OfertaDetalleMid {
  readonly Id: number;
  readonly SolicitudId: number;
  readonly ProveedorId: number;
  readonly InvitacionId: number;
  readonly Version: VersionOfertaMid;
  readonly Versiones: readonly {
    readonly Id: number;
    readonly Numero: number;
    readonly FechaEnvio: string;
    readonly Vigente: boolean;
  }[];
  readonly Items: readonly ItemOfertaMid[];
  readonly Totales: TotalesOfertaMid;
  readonly Documentos: readonly DocumentoOfertaMid[];
}

/** Ítem cotizado en el cuerpo del registro o la actualización. */
export interface ItemOfertaRegistroMid {
  readonly DetSolicitudCotizacionId: number;
  readonly ValorUnitario: number;
  /** Tasa entre 0 y 1 (0.19 = 19 %). */
  readonly Iva: number;
  readonly FichaTecnica: string;
}

/** Referencia a un archivo ya cargado en el gestor documental. */
export interface DocumentoOfertaRegistroMid {
  readonly DocumentoRequeridoId: number;
  readonly Enlace: string;
  readonly Nombre?: string;
}

/** Cuerpo de `POST /v1/solicitud/oferta/{id}`. El proveedor sale del token. */
export interface OfertaRegistroMid {
  /** Último día de validez (AAAA-MM-DD). */
  readonly FechaVencimiento: string;
  readonly Descripcion: string | null;
  readonly InformacionEntrega: string | null;
  readonly Descuentos: string | null;
  readonly Observaciones: string | null;
  /** UUID del soporte en el gestor documental. */
  readonly SoporteCotizacion: string;
  readonly Items: readonly ItemOfertaRegistroMid[];
  readonly Documentos: readonly DocumentoOfertaRegistroMid[];
}

/**
 * Cuerpo de `PUT /v1/solicitud/oferta/{id}`: la oferta completa, o solo
 * `{ Reconfirmar: true }` para mantener la vigente tras una modificación.
 */
export type OfertaActualizacionMid =
  | OfertaRegistroMid
  | { readonly Reconfirmar: true };

/** Estado de la postulación tal como lo devuelve el cambio de estado. */
export interface EstadoOfertaMid {
  readonly Id: number;
  readonly Codigo: string;
}

/** Respuesta de `POST /v1/solicitud/oferta/estado/{id}`. */
export interface CambioEstadoOfertaMid {
  readonly SolicitudId: number;
  readonly OfertaId: number;
  readonly VersionId: number;
  readonly Accion: string;
  readonly EstadoAnterior: EstadoOfertaMid;
  readonly EstadoNuevo: EstadoOfertaMid;
  readonly ResponsableTerceroId: number;
  readonly Justificacion: string;
  readonly FechaEnvio: string;
}

/* ── Conversión al tablero (S-07) ─────────────────────────────────────────── */

export const SIN_INFORMACION_PROVEEDOR = "Sin información";

/** Etiqueta visible de una versión de la oferta. */
export function etiquetaVersionOferta(numero: number): string {
  return `v${numero}`;
}

/** Radicado visible de la oferta: su id en el MID. */
export function radicadoOferta(ofertaId: number): string {
  return `OF-${ofertaId}`;
}

/**
 * Proveedor del tablero a partir de su id. Los datos del banco de proveedores
 * quedan como "Sin información" hasta integrar `gestion_proveedores_crud`, para
 * no mostrar datos inventados.
 */
export function proveedorDesdeMid(proveedorId: number): ProveedorObjetivo {
  const sinDato = SIN_INFORMACION_PROVEEDOR;
  return {
    id: String(proveedorId),
    nombre: `Proveedor ${proveedorId}`,
    nit: sinDato,
    ciudad: sinDato,
    icono: "storefront",
    actividades: [],
    nucleos: [],
    direccionFiscal: sinDato,
    correo: sinDato,
    representante: sinDato,
    departamento: sinDato,
  };
}

/** Resumen de la respuesta que pinta la fila del tablero. */
function respuestaDesdeMid(oferta: ResumenOfertaMid): ResumenRespuestaOferente {
  const modificada = oferta.NumeroVersion > 1;
  return {
    radicado: radicadoOferta(oferta.Id),
    fechaEnvio: formatoFechaHoraOferente(oferta.FechaEnvio),
    fechaEnvioIso: oferta.FechaEnvio,
    total: oferta.Totales.Total,
    itemsCotizados: oferta.ItemsCotizados,
    documentos: oferta.Documentos,
    version: etiquetaVersionOferta(oferta.NumeroVersion),
    modificadaEl: modificada ? formatoFechaHoraOferente(oferta.FechaEnvio) : undefined,
    modificadaElIso: modificada ? oferta.FechaEnvio : undefined,
  };
}

/**
 * Fila del tablero a partir de una invitación del MID.
 *
 * Antes del cierre (`OfertasVisibles=false`) la fila no tiene respuesta y su
 * estado es "notificado": el MID no revela quién respondió.
 */
export function oferenteDesdeMid(
  solicitudId: string,
  fila: InvitacionOfertaMid,
  visibles: boolean,
): OferenteTablero {
  const proveedor = proveedorDesdeMid(fila.ProveedorId);
  const respuesta = visibles && fila.Oferta ? respuestaDesdeMid(fila.Oferta) : null;
  const estado: OferenteTablero["estado"] = respuesta
    ? fila.Oferta && fila.Oferta.NumeroVersion > 1
      ? "modifico"
      : "cotizo"
    : visibles
      ? "sin-respuesta"
      : "notificado";
  const invitacion: InvitacionProveedor = {
    id: String(fila.InvitacionId),
    solicitudId,
    estado: respuesta ? "oferta-enviada" : visibles ? "vencida" : "aplicando",
    fechaRadicacion: respuesta?.fechaEnvioIso,
  };
  const ultimaAccionIso = respuesta?.fechaEnvioIso || fila.FechaInvitacion;
  return {
    id: invitacion.id,
    invitacion,
    proveedor,
    respuesta,
    // Las observaciones por proveedor aún no llegan del MID.
    observaciones: 0,
    estado,
    grupo: respuesta ? "con-oferta" : "sin-oferta",
    ultimaAccion: formatoFechaHoraOferente(ultimaAccionIso),
    ultimaAccionIso,
    seleccionado: false,
  };
}

/* ── Conversión al detalle (S-10) ─────────────────────────────────────────── */

/** Tasa del MID (0.19) → tipo de IVA del MF ("19"). */
export function tipoIvaDesdeTasa(tasa: number): TipoIvaOferta {
  const porcentaje = Math.round(tasa * 100);
  if (porcentaje === 19 || porcentaje === 5) {
    return String(porcentaje) as TipoIvaOferta;
  }
  // La base guarda solo la tasa: no distingue exento de excluido.
  return "0";
}

/** Id del ítem de la solicitud en el MF. */
export function idItemSolicitud(detSolicitudCotizacionId: number): string {
  return `det-${detSolicitudCotizacionId}`;
}

/** Ítems de la solicitud tal como los cotizó el proveedor. */
export function itemsSolicitudDesdeMid(
  detalle: OfertaDetalleMid,
): readonly ItemSolicitud[] {
  return detalle.Items.map((item) => ({
    id: idItemSolicitud(item.DetSolicitudCotizacionId),
    tipo: "bien",
    nombre: item.Nombre || `Ítem ${item.DetSolicitudCotizacionId}`,
    descripcion: item.Descripcion,
    unidad: SIN_INFORMACION_PROVEEDOR,
    unidadId: item.UnidadMedidaId || undefined,
    cantidad: item.Cantidad,
  }));
}

/** Días entre el envío y el vencimiento de la oferta (validez). */
function diasEntre(desdeIso: string, hastaIso: string): number {
  const desde = new Date(desdeIso).getTime();
  const hasta = new Date(hastaIso).getTime();
  if (Number.isNaN(desde) || Number.isNaN(hasta) || hasta < desde) {
    return 0;
  }
  return Math.round((hasta - desde) / 86_400_000);
}

/** Escapa texto plano para insertarlo como HTML. */
function textoAHtml(texto: string | null): string {
  if (!texto?.trim()) {
    return "";
  }
  const escapado = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `<p>${escapado}</p>`;
}

/** Nombre del archivo a partir del enlace persistido. */
function nombreArchivoDesdeEnlace(enlace: string, id: number): string {
  const nombre = enlace.split(/[\\/]/).filter(Boolean).at(-1);
  return nombre || `documento-${id}`;
}

/** Documentos radicados con la oferta. */
export function documentosDesdeMid(
  detalle: Pick<OfertaDetalleMid, "Documentos">,
): readonly DocumentoOfertaRadicado[] {
  return detalle.Documentos.map((documento) => {
    const nombreArchivo =
      documento.Nombre?.trim() || nombreArchivoDesdeEnlace(documento.Enlace, documento.Id);
    const clasificacion = documento.Obligatorio ? "obligatorio" : "complementario";
    return {
      id: String(documento.Id),
      requisitoId: String(documento.DocumentoRequeridoId),
      nombre: documento.Descripcion || nombreArchivo,
      nombreArchivo,
      clasificacion,
      etiquetaClasificacion: etiquetaClasificacion(clasificacion),
      formato: etiquetaFormato(nombreArchivo),
      icono: iconoPorFormato(nombreArchivo),
      estado: "cargado",
      fechaRadicacion: formatoFechaHoraOferente(documento.FechaCreacion),
      // El peso real lo conoce el gestor documental, que aún no se integra.
      pesoBytes: 0,
      peso: formatoTamano(0),
      descripcion: documento.Descripcion,
      principal: false,
      formatoValido: esFormatoSoporteOferta(nombreArchivo),
    };
  });
}

/** Una entrada del historial por cada versión enviada, la más reciente primero. */
function historialDesdeMid(
  detalle: OfertaDetalleMid,
  oferente: OferenteTablero,
): readonly EventoOferta[] {
  return [...detalle.Versiones]
    .sort((a, b) => b.Numero - a.Numero)
    .map((version) => {
      const etiqueta = etiquetaVersionOferta(version.Numero);
      const primera = version.Numero === 1;
      return {
        id: `${oferente.id}-v${version.Numero}`,
        titulo: primera ? "Oferta radicada en la plataforma" : `Nueva versión radicada (${etiqueta})`,
        detalleHtml: `<p>Versión <strong>${etiqueta}</strong> de la oferta <strong>${radicadoOferta(detalle.Id)}</strong>.</p>`,
        fecha: formatoFechaHoraOferente(version.FechaEnvio),
        fechaIso: version.FechaEnvio,
        icono: primera ? "upload_file" : "history_edu",
        tono: version.Vigente ? "primario" : "neutro",
        etiqueta: primera ? "Radicación" : "Actualización",
        resultado: version.Vigente ? "Versión vigente" : "Versión anterior",
        autor: oferente.proveedor.nombre,
        rol: "Proveedor",
      };
    });
}

/** Oferta en la forma que consumen la matriz y el panel de S-10. */
function ofertaComparadaDesdeMid(
  detalle: OfertaDetalleMid,
  oferente: OferenteTablero,
): OfertaComparada {
  const version = detalle.Version;
  const items: ItemRespuestaProveedor[] = detalle.Items.map((item) => ({
    itemId: idItemSolicitud(item.DetSolicitudCotizacionId),
    valorUnitario: item.ValorUnitario,
    iva: tipoIvaDesdeTasa(item.Iva),
    nota: item.FichaTecnica,
  }));
  const totales = detalle.Totales;
  const condiciones = [version.InformacionEntrega, version.Descuentos]
    .filter((texto): texto is string => !!texto?.trim())
    .join(". ");
  const oferta: OfertaSimulada = {
    items,
    totales: {
      subtotal: totales.Subtotal,
      // El descuento se guarda como texto libre: no se aplica a los totales.
      descuento: 0,
      baseGravable: totales.Subtotal,
      iva: totales.Iva,
      total: totales.Total,
    },
    descuentoPorcentaje: 0,
    validezDias: diasEntre(version.FechaEnvio, version.FechaVencimiento),
    plazoEntregaDias: 0,
    condicionesComerciales: condiciones,
    observacionesProponenteHtml: textoAHtml(version.Observaciones),
    anexoTecnico: "",
  };
  return {
    id: oferente.proveedor.id,
    oferente,
    proveedor: oferente.proveedor,
    identidad: identidadProveedor(oferente.proveedor),
    radicado: radicadoOferta(detalle.Id),
    fechaEnvio: formatoFechaHoraOferente(version.FechaEnvio),
    version: etiquetaVersionOferta(version.Numero),
    modificadaEl: version.Numero > 1 ? formatoFechaHoraOferente(version.FechaEnvio) : undefined,
    oferta,
    total: totales.Total,
    subtotal: totales.Subtotal,
    descuento: 0,
    iva: totales.Iva,
    // El presupuesto (CDP) de la solicitud aún no llega del MID.
    valorPresupuesto: 0,
    diferencia: 0,
    porcentajePresupuesto: 0,
    ahorro: 0,
    excedePresupuesto: false,
    ranking: null,
    esMenorTotal: false,
    margenMenor: null,
    porcentajeMargen: null,
    mejorPlazo: false,
    seleccionado: false,
    documentos: detalle.Documentos.map((documento) => ({
      id: String(documento.Id),
      nombre: documento.Descripcion,
      obligatorio: documento.Obligatorio,
      icono: "description",
      recibido: true,
    })),
    anexoTecnico: "",
    perfil: {
      concordantes: 0,
      totalActividades: 0,
      codigos: "",
      ubicacion: SIN_INFORMACION_PROVEEDOR,
      soporte: "",
    },
  };
}

/**
 * Proyección de S-10 a partir de la oferta del MID.
 *
 * `oferentes` es el tablero ya ordenado: da la navegación anterior/siguiente.
 * `detalle` es `null` cuando el proveedor está invitado pero no envió oferta.
 */
export function detalleProveedorDesdeMid(
  oferentes: readonly OferenteTablero[],
  indice: number,
  detalle: OfertaDetalleMid | null,
): DetalleProveedorOferta {
  const oferente = oferentes[indice];
  const oferta = detalle ? ofertaComparadaDesdeMid(detalle, oferente) : null;
  const anterior = detalle?.Versiones.find(
    (version) => version.Numero === detalle.Version.Numero - 1,
  );
  const vencimiento = detalle?.Version.FechaVencimiento ?? "";
  const fechaVencimiento = new Date(vencimiento);
  const conVencimiento = !!vencimiento && !Number.isNaN(fechaVencimiento.getTime());
  return {
    oferente,
    oferta,
    documentos: detalle ? documentosDesdeMid(detalle) : [],
    historial: detalle ? historialDesdeMid(detalle, oferente) : [],
    navegacion: crearNavegacionOferentes(oferentes, indice),
    actividades: [],
    nucleoSnies: "No aplica",
    requiereIdoneidad: false,
    seleccionado: false,
    preseleccionadoNombre: null,
    versionAnterior: anterior ? etiquetaVersionOferta(anterior.Numero) : null,
    versionVigente: detalle ? etiquetaVersionOferta(detalle.Version.Numero) : "",
    fechaLimiteOferta: conVencimiento
      ? new Intl.DateTimeFormat("es-CO", {
          day: "2-digit",
          month: "long",
          year: "numeric",
          timeZone: "America/Bogota",
        }).format(fechaVencimiento)
      : null,
    fechaLimiteOfertaIso: conVencimiento ? vencimiento.slice(0, 10) : null,
    itemsSolicitud: detalle ? itemsSolicitudDesdeMid(detalle) : undefined,
  };
}
