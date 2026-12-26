import type { OpcionCatalogo } from "../services/catalogos/registro-persona-juridica-catalogos.service";
import type { DatosEdicionSolicitud } from "./edicion-solicitud.model";
import type { ResultadoCruce } from "./necesidad.model";
import type { SolicitudDetalle } from "./solicitud.model";
import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";

/** Código `NEC-AAAA-NNNNN` a partir del número y la vigencia persistidos. */
export function numeroNecesidadDesdeMid(
  detalle: Pick<SolicitudCotizacionDetalleData, "NumeroNecesidad" | "Vigencia">,
): string {
  const numero = Number(detalle.NumeroNecesidad);
  const vigencia = Number(detalle.Vigencia);
  if (
    detalle.NumeroNecesidad == null ||
    !Number.isFinite(numero) ||
    !Number.isFinite(vigencia) ||
    vigencia <= 0
  ) {
    return detalle.NumeroNecesidad == null
      ? ""
      : String(detalle.NumeroNecesidad);
  }
  return `NEC-${vigencia}-${String(Math.trunc(numero)).padStart(5, "0")}`;
}

/**
 * Construye la fotografía editable de S-04 a partir del detalle real del MID.
 *
 * No consulta SICAPITAL: reconstruye el cruce de solo lectura con los datos
 * persistidos en la versión para hidratar el paso 1 y las tarjetas del paso 2.
 */
export function mapearValoresEdicionMid(
  detalle: SolicitudCotizacionDetalleData,
  solicitud: SolicitudDetalle,
  unidades: readonly OpcionCatalogo[] = [],
): DatosEdicionSolicitud {
  const vigencia = Number(detalle.Vigencia ?? solicitud.vigencia) || 0;
  const unidad = unidades.find(
    (opcion) => opcion.id === detalle.UnidadEjecutoraId,
  );
  const unidadCodigo =
    unidad?.codigo ??
    (detalle.UnidadEjecutoraId != null
      ? String(detalle.UnidadEjecutoraId)
      : "");
  const unidadNombre =
    detalle.UnidadEjecutoraNombre?.trim() ||
    unidad?.nombre ||
    solicitud.unidadEjecutora ||
    "";
  const numeroNecesidad = numeroNecesidadDesdeMid(detalle);
  const titulo = (detalle.Titulo ?? "").trim();
  const caracteristicas = {
    objetivo: detalle.Objetivo ?? "",
    requisitos: detalle.Requisitos ?? "",
    observaciones: detalle.Observaciones ?? "",
    plazoEjecucion: detalle.PlazoEjecucion ?? "",
  };
  const resultadoCruce: ResultadoCruce = {
    necesidad: {
      valor: numeroNecesidad,
      titulo,
      etiqueta: `${numeroNecesidad} (${titulo})`,
      unidadEjecutora: unidadCodigo,
      vigencia,
    },
    presupuesto: {
      disponibilidades: [],
      valorCdp: 0,
    },
    solicitud: {
      titulo,
      vigencia,
      objeto: caracteristicas.objetivo,
      justificacion: detalle.JustificacionSeleccion ?? "",
      sede: "Sede Aduanilla de Paiba",
      plazo: caracteristicas.plazoEjecucion,
      controlPresupuestal: "100% Amparado",
    },
    responsable: {
      nombres:
        detalle.ResponsableTerceroNombre?.trim() ||
        detalle.UsuarioCreacionNombre?.trim() ||
        "",
      apellidos: "",
      identificacion:
        detalle.UsuarioCreacionId != null
          ? `Tercero #${detalle.UsuarioCreacionId}`
          : "",
      unidadEjecutora: unidadNombre,
      ordenadorGasto: detalle.OrdenadorGastoNombre?.trim() || "",
      ordenadorGastoId: detalle.OrdenadorGastoId ?? 0,
    },
    caracteristicas,
  };

  return {
    necesidad: {
      unidadEjecutora: unidadCodigo,
      vigencia: vigencia > 0 ? String(vigencia) : "",
      numeroNecesidad,
    },
    datosGenerales: {
      dependenciaSolicitante:
        detalle.DependenciaSolicitanteId != null
          ? String(detalle.DependenciaSolicitanteId)
          : "",
      dependenciaDestino:
        detalle.DependenciaDestinoId != null
          ? String(detalle.DependenciaDestinoId)
          : "",
      fechaApertura: detalle.FechaApertura ?? "",
      fechaCierre: detalle.FechaCierre ?? "",
      criterioSeleccion: detalle.CriterioSeleccion ?? "",
      planAccion: detalle.PlanAccion ?? "",
    },
    items: {
      modo: "individual",
      archivo: "",
      procesado: (solicitud.items?.length ?? 0) > 0,
      registros: [...(solicitud.items ?? [])],
    },
    contratacion: {
      tipoContrato: solicitud.contratacion?.tipoContrato ?? "",
      medioPago: solicitud.contratacion?.medioPago ?? "",
      formaPago: solicitud.contratacion?.formaPago ?? "",
      parametros: [...(solicitud.contratacion?.parametros ?? [])],
    },
    proveedores: {
      actividades: [
        ...(solicitud.proveedores?.segmentacion.actividades ?? []),
      ],
      areaSnies: solicitud.proveedores?.segmentacion.areaSnies ?? "",
      nucleoSnies: solicitud.proveedores?.segmentacion.nucleoSnies ?? "",
    },
    documentos: {
      anexos: [...(solicitud.documentos?.anexos ?? [])],
      requeridos: [...(solicitud.documentos?.requeridos ?? [])],
    },
    resultadoCruce,
  };
}
