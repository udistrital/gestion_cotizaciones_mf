import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";
import type {
  ActividadVinculada,
  ResumenSolicitudProveedores,
} from "./proveedores.model";
import type { AnexoSolicitud, DocumentoOferente } from "./documentos.model";
import type { ItemSolicitud } from "./items.model";
import type { ParametroPago } from "./contratacion.model";
import { numeroNecesidadDesdeMid } from "./edicion-solicitud-mid.mapper";

/** Mapea los ítems persistidos del MID al modelo de la vista de resumen. */
export function itemsDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
): readonly ItemSolicitud[] {
  return (detalle.Items ?? []).map((item) => ({
    id: String(item.Id),
    tipo:
      (item.Tipo ?? "").trim().toUpperCase() === "SERVICIO"
        ? "servicio"
        : "bien",
    nombre: item.Nombre || "",
    descripcion: item.Descripcion || "",
    unidad: item.UnidadMedidaNombre || item.UnidadMedida || "",
    unidadId: item.UnidadMedidaId,
    cantidad: Number(item.Cantidad) || 0,
  }));
}

/** Mapea las formas de pago persistidas (escala 0-100). */
export function parametrosPagoDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
): readonly ParametroPago[] {
  return (detalle.FormasPago ?? []).map((forma) => {
    const bruto = Number(forma.PorcentajePago) || 0;
    const porcentaje = bruto > 0 && bruto <= 1 ? bruto * 100 : bruto;
    return {
      id: String(forma.Id),
      idRemoto: forma.Id,
      condicion: forma.Condicion || "",
      porcentaje,
    };
  });
}

/** Mapea las actividades CIIU persistidas. */
export function actividadesDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
): readonly ActividadVinculada[] {
  return (detalle.ActividadesEconomicas ?? []).map((actividad) => ({
    id: String(actividad.Id),
    idRemoto: actividad.Id,
    parametroId: actividad.ActividadEconomicaId,
    codigo: actividad.Codigo || String(actividad.ActividadEconomicaId),
    descripcion: actividad.Nombre || "",
    clase: "CIIU",
  }));
}

/** Mapea los anexos documentales informativos persistidos. */
export function anexosDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
): readonly AnexoSolicitud[] {
  const referencias = detalle.Documentos ?? [];
  return referencias
    .filter(
      (referencia) =>
        !referencia.TipoDocumento ||
        referencia.TipoDocumento.trim().toUpperCase() === "DOC_INFOR",
    )
    .map((referencia) => {
      const nombre =
        referencia.Nombre ||
        referencia.TipoDocumentoNombre ||
        `Documento #${referencia.DocumentoId}`;
      return {
        id: String(referencia.Id),
        documentoId: referencia.DocumentoId,
        nombre,
        pesoBytes: 0,
        icono: "insert_drive_file",
        estado: "cargado" as const,
        progreso: 100,
        subidoEl: referencia.FechaCreacion || "Fecha no informada",
        autor: referencia.UsuarioCreacionId
          ? `Tercero #${referencia.UsuarioCreacionId}`
          : "No informado por el servicio",
      };
    });
}

/** Mapea los documentos requeridos persistidos al modelo de la matriz. */
export function documentosRequeridosDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
): readonly DocumentoOferente[] {
  return (detalle.DocumentosRequeridos ?? []).map((documento) => ({
    id: String(documento.Id),
    documentoId: documento.Id,
    tipoDocumentoId: documento.TipoDocumentoId,
    nombre:
      documento.TipoDocumentoNombre ||
      documento.TipoDocumento ||
      `Tipo documental #${documento.TipoDocumentoId}`,
    clasificacion: documento.Obligatorio ? "obligatorio" : "complementario",
    instruccion: documento.Descripcion || "",
    fijo: false,
    icono: "description",
  }));
}

/** Construye el resumen de cabecera a partir del detalle persistido. */
export function resumenProveedoresDesdeDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
  dependenciaSolicitante: string,
  tipoNecesidad: ResumenSolicitudProveedores["tipoNecesidad"],
): ResumenSolicitudProveedores {
  return {
    objeto: detalle.Objetivo || detalle.Titulo || "",
    numeroCotizacion: numeroNecesidadDesdeMid(detalle),
    vigencia:
      detalle.Vigencia != null && detalle.Vigencia > 0
        ? String(detalle.Vigencia)
        : "",
    unidadEjecutora: detalle.UnidadEjecutoraNombre || "",
    responsable:
      detalle.ResponsableTerceroNombre || detalle.UsuarioCreacionNombre || "",
    dependenciaSolicitante,
    ordenadorGasto: detalle.OrdenadorGastoNombre || "",
    fechaApertura: detalle.FechaApertura || "",
    fechaCierre: detalle.FechaCierre || "",
    tipoNecesidad,
  };
}
