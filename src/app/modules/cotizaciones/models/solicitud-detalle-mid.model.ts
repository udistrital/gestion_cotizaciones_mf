import type { SolicitudDetalle, Solicitud } from "./solicitud.model";

/** Texto de los campos que el MID todavía no entrega. */
export const SIN_INFORMACION_MID = "Sin información";

/**
 * Detalle mínimo de una solicitud real a partir de su fila del listado del MID.
 *
 * El MID aún no tiene un endpoint de detalle completo, así que solo se muestra
 * lo que trae el listado (número, título, vigencia, fechas, estado e ids). Las
 * secciones sin datos quedan vacías (`null` o lista vacía) para que cada
 * pestaña pinte su estado vacío: nunca se rellenan con datos de ejemplo.
 *
 * PROVISIONAL: se reemplaza cuando el MID publique el detalle de la solicitud
 * (responsable, características, contratación, proveedores, historial).
 */
export function detalleDesdeMid(solicitud: Solicitud): SolicitudDetalle {
  const sinDato = SIN_INFORMACION_MID;
  return {
    ...solicitud,
    cotizacionesRecibidas: 0,
    general: {
      responsable: {
        nombres: sinDato,
        apellidos: "",
        identificacion: sinDato,
        unidadEjecutora: solicitud.unidadEjecutora || sinDato,
        ordenadorGasto: sinDato,
        ordenadorCargo: "",
        dependenciaSolicitante:
          solicitud.dependencia && solicitud.dependencia !== "-"
            ? solicitud.dependencia
            : sinDato,
        dependenciaDestino: sinDato,
      },
      caracteristicas: {
        apertura: {
          fecha: solicitud.apertura ?? "Sin programar",
          nota: "",
        },
        cierre: {
          fecha: solicitud.cierre ?? "Sin programar",
          nota: "",
        },
        plazoEjecucion: sinDato,
        plazoNota: "",
        objetivo: "",
        requisitos: "",
        criterioSeleccion: "",
        observaciones: "",
      },
      planAccion: {
        codigo: sinDato,
        descripcion: "",
        eje: "",
        aprobacion: "",
      },
    },
    presupuesto: null,
    itemsDetalle: {
      unidadEjecutora: solicitud.unidadEjecutora || sinDato,
      codigoDependencia: "",
      sede: sinDato,
    },
    // La pestaña de ítems consulta el MID con `mid.versionId`.
    items: [],
    contratacion: null,
    proveedores: null,
    documentos: null,
    historial: null,
    contadores: { items: 0, proveedores: 0, documentos: 0 },
  };
}
