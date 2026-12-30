/**
 * Contexto del proveedor invitado (P-02 a P-06) a partir del MID.
 *
 * Se arma con tres lecturas que el proveedor puede hacer:
 * - la fila del listado (`GET /v1/solicitud?solicitudId=`), que da la versión
 *   vigente de la solicitud;
 * - el detalle de esa versión (`GET /v1/solicitud/{versionId}`, sin
 *   `terceroId`), con los ítems y los documentos requeridos;
 * - su propia oferta (`GET /v1/solicitud/oferta/proveedor/{id}`).
 *
 * El MID no expone la invitación ni los datos públicos del proveedor sin
 * oferta, ni la fotografía de cambios de una modificación: esos campos quedan
 * como "Sin información" o vacíos, sin inventar datos.
 */
import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";
import type {
  DetalleInvitacionProveedor,
  InvitacionProveedor,
  ProveedorPublicoProveedor,
  SolicitudDetalleProveedor,
} from "./invitacion-proveedor.model";
import { tienePostulacionRadicada } from "./invitacion-proveedor.model";
import type { OfertaDetalleMid } from "./oferta-mid.model";
import {
  etiquetaVersionOferta,
  idItemSolicitud,
  radicadoOferta,
  SIN_INFORMACION_PROVEEDOR,
} from "./oferta-mid.model";
import { formatoFechaHoraOferente } from "./oferente.model";
import { esBorradorMid, estadoPostulacionDesdeMid } from "./oferta-proveedor-mid.mapper";

/** Código del estado al que pasa la solicitud cuando se aprueba una modificación. */
const CODIGO_ENVIADA_CON_MODIFICACIONES = "ENVIADA_PROV_MOD_COT";

/**
 * Reidentifica los ítems de la solicitud con su `DetSolicitudCotizacionId`
 * (`det-{n}`), el mismo id que usan las ofertas: el detalle los trae con el
 * id de la fila de la versión, que cambia en cada versión de la solicitud.
 */
export function itemsConIdDeOferta(
  solicitud: Pick<SolicitudDetalleProveedor, "items">,
  detalleMid: Pick<SolicitudCotizacionDetalleData, "Items">,
): SolicitudDetalleProveedor["items"] {
  const detPorFila = new Map(
    (detalleMid.Items ?? []).map((item) => [String(item.Id), item.DetSolicitudCotizacionId]),
  );
  return solicitud.items.map((item) => {
    const det = detPorFila.get(item.id);
    return det && det > 0 ? { ...item, id: idItemSolicitud(det) } : item;
  });
}

/** Fecha de la última aprobación de una modificación, según el historial. */
function fechaUltimaModificacion(detalleMid: SolicitudCotizacionDetalleData): string | null {
  const eventos = (detalleMid.Historial ?? []).filter(
    (evento) =>
      (evento.EstadoHist ?? "").trim().toUpperCase() === CODIGO_ENVIADA_CON_MODIFICACIONES &&
      !!evento.FechaCreacion,
  );
  const ultima = eventos
    .map((evento) => evento.FechaCreacion as string)
    .sort()
    .at(-1);
  return ultima ?? null;
}

/**
 * Estado de la invitación, con el ajuste pendiente que el MID no guarda.
 *
 * Ningún proceso pasa las ofertas a `PEND_AJUSTE_POST` cuando se aprueba una
 * modificación: el MID permite actualizar una oferta enviada mientras la
 * solicitud está en `ENVIADA_PROV_MOD_COT` y la versión vigente es anterior
 * a la última aprobación. Aquí se aplica la misma regla para habilitar P-05.
 * Si alguna fecha no se puede comparar, una oferta enviada se trata como
 * pendiente y un ajuste ya confirmado se respeta: el MID decide al guardar.
 */
function estadoInvitacionDesdeMid(
  oferta: OfertaDetalleMid | null,
  conModificacion: boolean,
  fechaModificacion: string | null,
): InvitacionProveedor["estado"] {
  const estado = estadoPostulacionDesdeMid(oferta);
  if (!oferta || !conModificacion) {
    return estado;
  }
  if (estado !== "oferta-enviada" && estado !== "ajuste-confirmado") {
    return estado;
  }
  const envio = Date.parse(oferta.Version.FechaEnvio);
  const aprobacion = fechaModificacion ? Date.parse(fechaModificacion) : NaN;
  if (Number.isNaN(envio) || Number.isNaN(aprobacion)) {
    return estado === "oferta-enviada" ? "pendiente-ajuste" : estado;
  }
  return envio < aprobacion ? "pendiente-ajuste" : estado;
}

export interface EntradaDetalleProveedorMid {
  /** Detalle de la versión tal como llegó del MID. */
  readonly detalleMid: SolicitudCotizacionDetalleData;
  /**
   * El mismo detalle ya traducido (`mapearSolicitudDetalleMid`) y proyectado.
   * Su `id` es el de la versión, el mismo de la URL y de la bandeja.
   */
  readonly solicitud: SolicitudDetalleProveedor;
  /** Oferta del proveedor de la sesión; `null` si aún no la registró. */
  readonly oferta: OfertaDetalleMid | null;
}

/** `DetalleInvitacionProveedor` a partir de lo que devuelve el MID. */
export function detalleProveedorDesdeMid(
  entrada: EntradaDetalleProveedorMid,
): DetalleInvitacionProveedor {
  const { detalleMid, oferta } = entrada;
  const items = itemsConIdDeOferta(entrada.solicitud, detalleMid);
  const solicitud: SolicitudDetalleProveedor = { ...entrada.solicitud, items };

  const conModificacion = solicitud.estado === "enviada-con-modificaciones";
  const fechaModificacion = conModificacion ? fechaUltimaModificacion(detalleMid) : null;
  const adenda = conModificacion
    ? {
        // El MID no numera las versiones de la solicitud para el proveedor.
        versionAnterior: "anterior",
        versionVigente: "vigente",
        publicadaEl: fechaModificacion
          ? formatoFechaHoraOferente(fechaModificacion)
          : SIN_INFORMACION_PROVEEDOR,
        anexoId: "",
        // La fotografía de cambios aprobados aún no llega del MID.
        diferencias: { grupos: [], total: 0 },
        itemsAnteriores: items,
      }
    : null;

  const enviada = !!oferta && !esBorradorMid(oferta);
  const invitacion: InvitacionProveedor = {
    // Sin oferta el MID no expone la invitación: se usa un id local estable.
    id: oferta ? String(oferta.InvitacionId) : `inv-${solicitud.id}`,
    solicitudId: solicitud.id,
    estado: estadoInvitacionDesdeMid(oferta, conModificacion, fechaModificacion),
    ...(enviada && oferta
      ? {
          fechaRadicacion: oferta.Version.FechaEnvio,
          respuestaVigente: {
            version: etiquetaVersionOferta(oferta.Version.Numero),
            revision: oferta.Version.Numero,
            radicado: radicadoOferta(oferta.Id),
            fecha: oferta.Version.FechaEnvio,
            // El MID no guarda qué versión de la solicitud respondía la
            // oferta; si ya ajustó tras la última modificación, el MID lo
            // rechaza (409) con un mensaje propio.
            versionSolicitud: "",
            total: oferta.Totales.Total,
          },
        }
      : {}),
    ...(adenda ? { adendaPublicada: adenda } : {}),
  };

  const proveedor: ProveedorPublicoProveedor = {
    id: oferta ? String(oferta.ProveedorId) : "",
    nombre: oferta ? `Proveedor ${oferta.ProveedorId}` : SIN_INFORMACION_PROVEEDOR,
    nit: SIN_INFORMACION_PROVEEDOR,
    tipoPersona: SIN_INFORMACION_PROVEEDOR,
    correo: SIN_INFORMACION_PROVEEDOR,
    direccion: SIN_INFORMACION_PROVEEDOR,
    representante: SIN_INFORMACION_PROVEEDOR,
    ciudad: SIN_INFORMACION_PROVEEDOR,
  };

  return {
    invitacion,
    solicitud,
    yaRespondio: tienePostulacionRadicada(invitacion),
    proveedor,
    adenda,
  };
}
