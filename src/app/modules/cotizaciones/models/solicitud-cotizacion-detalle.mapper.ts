import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import type { DocumentoOferente } from "./documentos.model";
import type { ParametroPago } from "./contratacion.model";
import type { ItemSolicitud, TipoItem } from "./items.model";
import type { EventoHistorial } from "./historial.model";
import type {
  ContratacionDetalle,
  DocumentosDetalle,
  GeneralDetalle,
  HistorialDetalle,
  ProveedoresObjetivoDetalle,
  RequisitoGarantia,
} from "./detalle-solicitud.model";
import type { SolicitudDetalle } from "./solicitud.model";
import {
  estadoSolicitudDesdeCodigoMid,
  fechaMidADdMmYyyy,
  tipoCotizacionDesdeCodigoMid,
} from "./solicitud-cotizacion-listado.mapper";
import type {
  SolicitudCotizacionDetalleData,
  SolicitudCotizacionDetalleItem,
  SolicitudCotizacionDocumentoReferencia,
  SolicitudCotizacionEventoEstado,
} from "./solicitud-cotizacion-detalle.model";

export const SIN_DATO_MID = "No disponible";

/** Catálogos mínimos que el MF aporta al detalle (OIKOS). */
export interface CatalogosDetalleMid {
  readonly dependenciasPorId?: ReadonlyMap<number, string>;
}

function texto(valor: string | null | undefined, reemplazo = SIN_DATO_MID): string {
  const limpio = (valor ?? "").trim();
  return limpio || reemplazo;
}

function numeroOIdentificador(valor: number | null | undefined): string {
  return valor != null && valor > 0 ? String(valor) : SIN_DATO_MID;
}

function fechaCortaDetalle(valor: string | null | undefined): string {
  const corta = fechaMidADdMmYyyy(valor);
  return corta ?? texto(valor);
}

function fechaHoraDetalle(valor: string | null | undefined): string {
  if (!valor || !valor.trim()) {
    return SIN_DATO_MID;
  }
  const normalizado = valor.trim().replace(" ", "T");
  const fecha = new Date(normalizado);
  if (isNaN(fecha.getTime())) {
    return valor.trim();
  }
  const dos = (n: number) => String(n).padStart(2, "0");
  return (
    `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()} ` +
    `${dos(fecha.getHours())}:${dos(fecha.getMinutes())} COT`
  );
}

function fechaIsoDetalle(valor: string | null | undefined): string {
  if (!valor || !valor.trim()) {
    return "";
  }
  const normalizado = valor.trim().replace(" ", "T");
  const fecha = new Date(normalizado);
  return isNaN(fecha.getTime()) ? valor.trim() : fecha.toISOString();
}

function tipoItemDetalle(item: SolicitudCotizacionDetalleItem): TipoItem {
  const codigo = (item.Tipo ?? "").trim().toUpperCase();
  if (codigo === "SERVICIO" || codigo === "SERVICIOS") {
    return "servicio";
  }
  return "bien";
}

function mapearItems(
  items: readonly SolicitudCotizacionDetalleItem[] | undefined,
): readonly ItemSolicitud[] {
  return (items ?? []).map((item) => ({
    id: String(item.Id),
    tipo: tipoItemDetalle(item),
    nombre: texto(item.Nombre),
    descripcion: texto(item.Descripcion),
    unidad: texto(item.UnidadMedidaNombre || item.UnidadMedida),
    unidadId: item.UnidadMedidaId,
    cantidad: Number(item.Cantidad) || 0,
  }));
}

function mapearGeneral(
  detalle: SolicitudCotizacionDetalleData,
  catalogos: CatalogosDetalleMid,
): GeneralDetalle {
  const dependenciaSolicitante = detalle.DependenciaSolicitanteId
    ? catalogos.dependenciasPorId?.get(detalle.DependenciaSolicitanteId) ??
      `Dependencia #${detalle.DependenciaSolicitanteId}`
    : SIN_DATO_MID;
  const dependenciaDestino = detalle.DependenciaDestinoId
    ? catalogos.dependenciasPorId?.get(detalle.DependenciaDestinoId) ??
      `Dependencia #${detalle.DependenciaDestinoId}`
    : SIN_DATO_MID;
  const responsable =
    texto(detalle.ResponsableTerceroNombre) !== SIN_DATO_MID
      ? texto(detalle.ResponsableTerceroNombre)
      : detalle.UsuarioCreacionId
        ? `Tercero #${detalle.UsuarioCreacionId}`
        : SIN_DATO_MID;
  const ordenador =
    texto(detalle.OrdenadorGastoNombre) !== SIN_DATO_MID
      ? texto(detalle.OrdenadorGastoNombre)
      : detalle.OrdenadorGastoId
        ? `Tercero #${detalle.OrdenadorGastoId}`
        : SIN_DATO_MID;

  return {
    responsable: {
      nombres: responsable,
      apellidos: "",
      identificacion: detalle.UsuarioCreacionId
        ? `Tercero #${detalle.UsuarioCreacionId}`
        : SIN_DATO_MID,
      unidadEjecutora: texto(detalle.UnidadEjecutoraNombre),
      ordenadorGasto: ordenador,
      ordenadorCargo: "",
      dependenciaSolicitante,
      dependenciaDestino,
    },
    caracteristicas: {
      apertura: { fecha: fechaCortaDetalle(detalle.FechaApertura), nota: "" },
      cierre: { fecha: fechaCortaDetalle(detalle.FechaCierre), nota: "" },
      plazoEjecucion: texto(detalle.PlazoEjecucion),
      plazoNota: "",
      objetivo: texto(detalle.Objetivo),
      requisitos: texto(detalle.Requisitos),
      criterioSeleccion: texto(detalle.CriterioSeleccion),
      observaciones: texto(detalle.Observaciones),
    },
    planAccion: {
      codigo: SIN_DATO_MID,
      descripcion: texto(detalle.PlanAccion),
      eje: "",
      aprobacion: "",
    },
    numeroNecesidad: detalle.NumeroNecesidad != null
      ? String(detalle.NumeroNecesidad)
      : SIN_DATO_MID,
    justificacionSeleccion: texto(detalle.JustificacionSeleccion),
  };
}

/**
 * La columna `forma_pago.porcentaje_pago` es `numeric(5,4)`: guarda la
 * fracción del pago (por ejemplo `1` para 100 %). El modelo del MF expresa el
 * porcentaje en base 100, así que se convierte solo cuando el valor viene en
 * fracción (0 a 1).
 */
function porcentajePagoDetalle(valor: number | null | undefined): number {
  const numero = Number(valor) || 0;
  return numero > 0 && numero <= 1 ? numero * 100 : numero;
}

function mapearContratacion(
  detalle: SolicitudCotizacionDetalleData,
): ContratacionDetalle | null {
  const formas = detalle.FormasPago ?? [];
  const tieneDatos =
    !!detalle.TipoContratoId ||
    !!detalle.MedioPagoId ||
    !!detalle.MetodoSeleccionId ||
    formas.length > 0;
  if (!tieneDatos) {
    return null;
  }
  const parametros: ParametroPago[] = formas.map((forma) => ({
    id: String(forma.Id),
    condicion: texto(forma.Condicion),
    porcentaje: porcentajePagoDetalle(forma.PorcentajePago),
  }));
  const primeraForma = formas[0];
  const supervisor = {
    cargo: SIN_DATO_MID,
    parrafoHtml: SIN_DATO_MID,
  };
  const garantias: readonly RequisitoGarantia[] = [];
  return {
    tipoContrato: texto(
      detalle.TipoContratoNombre || detalle.TipoContrato,
    ),
    tipoContratoNorma: SIN_DATO_MID,
    modalidadSeleccion: texto(detalle.MetodoSeleccionNombre || detalle.MetodoSeleccion),
    modalidadNota: "",
    plazoEjecucion: texto(detalle.PlazoEjecucion),
    plazoDias: SIN_DATO_MID,
    plazoNota: "",
    lugarEjecucion: SIN_DATO_MID,
    lugarDireccion: "",
    medioPago: texto(detalle.MedioPagoNombre || detalle.MedioPago),
    medioPagoNota: "",
    formaPago: primeraForma
      ? texto(primeraForma.TipoFormaPagoNombre || primeraForma.TipoFormaPago)
      : SIN_DATO_MID,
    formaPagoNota: "",
    reglamentacion: SIN_DATO_MID,
    reglamentacionNota: "",
    notaTributaria: SIN_DATO_MID,
    parametros,
    supervisor,
    garantias,
  };
}

function mapearProveedores(
  detalle: SolicitudCotizacionDetalleData,
): ProveedoresObjetivoDetalle | null {
  const actividades = detalle.ActividadesEconomicas ?? [];
  const nucleos = detalle.NucleosBasicos ?? [];
  if (actividades.length === 0 && nucleos.length === 0) {
    return null;
  }
  const primerNucleo = nucleos[0];
  return {
    segmentacion: {
      actividades: actividades.map((actividad) => ({
        id: String(actividad.Id),
        parametroId: actividad.ActividadEconomicaId,
        codigo: texto(actividad.Codigo, String(actividad.ActividadEconomicaId)),
        descripcion: texto(actividad.Nombre),
        clase: SIN_DATO_MID,
      })),
      areaSnies: "",
      nucleoSnies: primerNucleo
        ? texto(primerNucleo.Codigo || primerNucleo.Nombre, String(primerNucleo.NucleoBasicoId))
        : "",
    },
    requiereIdoneidad: nucleos.length > 0,
    notaIdoneidad: SIN_DATO_MID,
    acuerdo: SIN_DATO_MID,
    notificacion: {
      enviada: SIN_DATO_MID,
      vistos: 0,
      descargaron: 0,
      cotizaron: 0,
      hash: "",
    },
  };
}

function mapearReferencias(
  referencias: readonly SolicitudCotizacionDocumentoReferencia[] | undefined,
) {
  return (referencias ?? []).map((referencia) => ({
    id: String(referencia.Id),
    documentoId: referencia.DocumentoId,
    nombre: texto(
      referencia.Nombre || referencia.TipoDocumentoNombre || referencia.TipoDocumento,
      `Documento #${referencia.DocumentoId}`,
    ),
    tipo: texto(
      referencia.TipoDocumentoNombre || referencia.TipoDocumento,
      `Tipo documental #${referencia.TipoDocumentoId}`,
    ),
    fecha: fechaHoraDetalle(referencia.FechaCreacion),
    autor: referencia.UsuarioCreacionId
      ? `Tercero #${referencia.UsuarioCreacionId}`
      : SIN_DATO_MID,
  }));
}

function mapearRequeridos(
  detalle: SolicitudCotizacionDetalleData,
): readonly DocumentoOferente[] {
  return (detalle.DocumentosRequeridos ?? []).map((documento) => ({
    id: String(documento.Id),
    nombre: texto(
      documento.TipoDocumentoNombre || documento.TipoDocumento,
      `Documento requerido #${documento.TipoDocumentoId}`,
    ),
    clasificacion: documento.Obligatorio ? "obligatorio" : "complementario",
    instruccion: texto(documento.Descripcion),
    fijo: false,
    icono: "description",
    documentoId: documento.Id,
    tipoDocumentoId: documento.TipoDocumentoId,
  }));
}

function mapearDocumentos(
  detalle: SolicitudCotizacionDetalleData,
): DocumentosDetalle | null {
  const requeridos = mapearRequeridos(detalle);
  const referencias = mapearReferencias(detalle.Documentos);
  if (requeridos.length === 0 && referencias.length === 0) {
    return null;
  }
  return {
    anexos: [],
    referencias,
    requeridos,
    notaNormativa: SIN_DATO_MID,
    estadoMatriz: SIN_DATO_MID,
    ultimaModificacion: SIN_DATO_MID,
    versionSistema: SIN_DATO_MID,
  };
}

function iconoTipoEvento(tipo: string): string {
  switch (tipo) {
    case "creacion":
      return "add_circle";
    case "modificacion":
      return "edit";
    default:
      return "swap_horiz";
  }
}

function tonoTipoEvento(tipo: string): "primario" | "destacado" | "neutro" {
  if (tipo === "creacion") {
    return "destacado";
  }
  return tipo === "modificacion" ? "primario" : "neutro";
}

function estadoInternoEvento(codigo: string | null | undefined): EstadoSolicitud {
  return estadoSolicitudDesdeCodigoMid(codigo);
}

function mapearHistorial(
  detalle: SolicitudCotizacionDetalleData,
): HistorialDetalle | null {
  const eventosFuente: readonly SolicitudCotizacionEventoEstado[] =
    detalle.Historial ?? [];
  const eventos: EventoHistorial[] = [];

  if (eventosFuente.length > 0) {
    let estadoAnterior: EstadoSolicitud = "borrador";
    let codigoAnterior = "";
    eventosFuente.forEach((evento, indice) => {
      const tipo = indice === 0 ? "creacion" : "estado";
      const codigoEstadoNuevo = (
        evento.EstadoHist ||
        evento.EstadoHistNombre ||
        ""
      ).trim().toUpperCase();
      const estadoNuevo = estadoInternoEvento(codigoEstadoNuevo);
      const fechaIso = fechaIsoDetalle(evento.FechaCreacion);
      eventos.push({
        id: `hist-${evento.Id}`,
        tipo,
        titulo:
          tipo === "creacion"
            ? "Registro de la solicitud"
            : `Cambio de estado a ${texto(evento.EstadoHistNombre || evento.EstadoHist)}`,
        fecha: fechaHoraDetalle(evento.FechaCreacion),
        fechaIso: fechaIso || new Date().toISOString(),
        detalle: texto(evento.Justificacion),
        usuario: texto(evento.ResponsableTerceroNombre, `Tercero #${evento.ResponsableTerceroId}`),
        rol: "Responsable del trámite",
        estadoAnterior: indice === 0 ? estadoNuevo : estadoAnterior,
        estadoNuevo,
        ...(codigoEstadoNuevo
          ? {
              estadoNuevoCatalogo: codigoEstadoNuevo,
              estadoAnteriorCatalogo:
                indice === 0 ? codigoEstadoNuevo : codigoAnterior,
            }
          : {}),
        icono: iconoTipoEvento(tipo),
        tono: tonoTipoEvento(tipo),
      });
      estadoAnterior = estadoNuevo;
      codigoAnterior = codigoEstadoNuevo;
    });
  } else if (detalle.FechaCreacion) {
    const codigoActual = (
      detalle.Estado ||
      detalle.EstadoNombre ||
      ""
    ).trim().toUpperCase();
    const estadoActual = estadoInternoEvento(codigoActual);
    const fechaIso = fechaIsoDetalle(detalle.FechaCreacion);
    eventos.push({
      id: `creacion-${detalle.VersionId}`,
      tipo: "creacion",
      titulo: "Registro de la solicitud",
      fecha: fechaHoraDetalle(detalle.FechaCreacion),
      fechaIso: fechaIso || new Date().toISOString(),
      detalle: "Solicitud registrada en el sistema.",
      usuario: texto(
        detalle.UsuarioCreacionNombre,
        numeroOIdentificador(detalle.UsuarioCreacionId),
      ),
      rol: "Solicitante",
      estadoAnterior: estadoActual,
      estadoNuevo: estadoActual,
      ...(codigoActual
        ? {
            estadoAnteriorCatalogo: codigoActual,
            estadoNuevoCatalogo: codigoActual,
          }
        : {}),
      icono: iconoTipoEvento("creacion"),
      tono: tonoTipoEvento("creacion"),
    });
  }

  if (
    detalle.FechaModificacion &&
    detalle.FechaModificacion !== detalle.FechaCreacion
  ) {
    const codigoActual = (
      detalle.Estado ||
      detalle.EstadoNombre ||
      ""
    ).trim().toUpperCase();
    const estadoActual = estadoInternoEvento(codigoActual);
    eventos.push({
      id: `modificacion-${detalle.VersionId}`,
      tipo: "modificacion",
      titulo: "Actualización de la solicitud",
      fecha: fechaHoraDetalle(detalle.FechaModificacion),
      fechaIso: fechaIsoDetalle(detalle.FechaModificacion) || new Date().toISOString(),
      detalle: "Se actualizaron datos de la versión de la solicitud.",
      usuario: texto(
        detalle.UsuarioModificacionNombre,
        numeroOIdentificador(detalle.UsuarioModificacionId),
      ),
      rol: "Usuario del sistema",
      estadoAnterior: estadoActual,
      estadoNuevo: estadoActual,
      ...(codigoActual
        ? {
            estadoAnteriorCatalogo: codigoActual,
            estadoNuevoCatalogo: codigoActual,
          }
        : {}),
      icono: iconoTipoEvento("modificacion"),
      tono: tonoTipoEvento("modificacion"),
    });
  }

  if (eventos.length === 0) {
    return null;
  }
  eventos.sort(
    (a, b) => Date.parse(b.fechaIso) - Date.parse(a.fechaIso),
  );
  return {
    eventos,
    notaConfidencialidad:
      "La bitácora consultada corresponde a los registros persistidos de la solicitud.",
    matrizNormativa: SIN_DATO_MID,
    selloTiempo: "Consulta de solo lectura",
    notaIntegridad: "Información consultada desde el MID sin modificar registros.",
  };
}

/**
 * Convierte la sección `Detalle` del MID en el modelo `SolicitudDetalle` que
 * consumen las pestañas. Solo usa datos persistidos: las secciones que el MID
 * no entrega quedan en `null` o con valores explícitos de no disponible, nunca
 * con datos de ejemplo.
 */
export function mapearSolicitudDetalleMid(
  detalle: SolicitudCotizacionDetalleData,
  catalogos: CatalogosDetalleMid = {},
): SolicitudDetalle {
  const versionId = detalle.VersionId ?? detalle.Id;
  const solicitudId = detalle.SolicitudId;
  const codigoEstado = (detalle.Estado ?? "").trim().toUpperCase();
  const etiquetaEstado = texto(
    detalle.EstadoNombre || detalle.Estado,
    codigoEstado || String(detalle.EstadoId),
  );
  const codigoTipo = (detalle.Tipo ?? "").trim().toUpperCase();
  const unidad = texto(detalle.UnidadEjecutoraNombre);
  const dependencia = detalle.DependenciaSolicitanteId
    ? catalogos.dependenciasPorId?.get(detalle.DependenciaSolicitanteId) ??
      `Dependencia #${detalle.DependenciaSolicitanteId}`
    : SIN_DATO_MID;
  const items = mapearItems(detalle.Items);
  const documentos = mapearDocumentos(detalle);
  const contratacion = mapearContratacion(detalle);
  const proveedores = mapearProveedores(detalle);
  const historial = mapearHistorial(detalle);

  return {
    id: String(versionId),
    solicitudId,
    versionId,
    registroActual: detalle.RegistroActual,
    origenMid: true,
    numeroSolicitud: detalle.NumeroSolicitud?.trim() || null,
    vigencia: typeof detalle.Vigencia === "number" ? detalle.Vigencia : 0,
    unidadEjecutora: unidad,
    titulo: texto(detalle.Titulo),
    apertura: fechaMidADdMmYyyy(detalle.FechaApertura),
    cierre: fechaMidADdMmYyyy(detalle.FechaCierre),
    dependencia,
    tipoCotizacion: tipoCotizacionDesdeCodigoMid(codigoTipo),
    estado: estadoSolicitudDesdeCodigoMid(codigoEstado),
    estadoCatalogo: {
      codigo: codigoEstado || String(detalle.EstadoId),
      etiqueta: etiquetaEstado,
    },
    ...(versionId > 0 && solicitudId > 0
      ? { mid: { versionId, solicitudId, estadoId: detalle.EstadoId } }
      : {}),
    cotizacionesRecibidas: 0,
    general: mapearGeneral(detalle, catalogos),
    presupuesto: null,
    itemsDetalle: {
      unidadEjecutora: unidad,
      codigoDependencia: detalle.UnidadEjecutoraId
        ? String(detalle.UnidadEjecutoraId)
        : SIN_DATO_MID,
      sede: SIN_DATO_MID,
    },
    items,
    contratacion,
    proveedores,
    documentos,
    historial,
    contadores: {
      items: items.length,
      proveedores: proveedores
        ? detalle.ActividadesEconomicas?.length ?? 0
        : 0,
      documentos: documentos?.referencias?.length ?? 0,
    },
  };
}
