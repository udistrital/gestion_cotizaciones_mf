import { textoPlanoDesdeHtml } from "src/app/shared/utils/texto-plano";
import type { ResultadoCruce } from "./necesidad.model";

/**
 * Contrato del MID de cotizaciones para los pasos 1 y 2.
 *
 * El MID persiste la necesidad, los textos técnicos y el paso 2. No se envían
 * `TipoNecesidadId` ni `TipoBienServicioId`: la clasificación de la solicitud
 * pertenece a la gestión de ítems (#90/#93).
 */
export interface SolicitudCotizacionCreacion {
  UsuarioCreacionId: number;
  ResponsableTerceroId?: number;
  Vigencia: number;
  UnidadEjecutoraId: number;
  NumeroNecesidad: string;
  Titulo: string;
  FechaApertura?: string;
  FechaCierre?: string;
  Objetivo?: string;
  Requisitos?: string;
  Observaciones?: string;
  OrdenadorGastoId?: number;
  DependenciaSolicitanteId?: number;
  MedioPagoId?: number;
  PlanAccion?: string;
  MetodoSeleccionId?: number;
  DependenciaDestinoId?: number;
  TipoContratoId?: number;
  CriterioSeleccion?: string;
  PlazoEjecucion?: string;
}

export interface SolicitudCotizacionActualizacion extends Partial<
  Omit<SolicitudCotizacionCreacion, "UsuarioCreacionId">
> {
  UsuarioModificacionId: number;
}

/** Campos que se pueden enviar en un guardado parcial de borrador. */
export interface CamposParcialesBorrador {
  Vigencia?: number;
  UnidadEjecutoraId?: number;
  NumeroNecesidad?: string;
  Titulo?: string;
  Objetivo?: string;
  Requisitos?: string;
  Observaciones?: string;
  PlazoEjecucion?: string;
  OrdenadorGastoId?: number;
  DependenciaSolicitanteId?: number;
  DependenciaDestinoId?: number;
  FechaApertura?: string;
  FechaCierre?: string;
  CriterioSeleccion?: string;
  PlanAccion?: string;
}

/** Cuerpo de `POST /v1/solicitud/cancelar/:id`. */
export interface SolicitudCotizacionCancelacion {
  UsuarioModificacionId: number;
  Justificacion: string;
}

/** Cuerpo de `POST /v1/solicitud/modificar/:idMst`. */
export interface SolicitudCotizacionModificacion {
  UsuarioCreacionId: number;
}

/** Datos editables del paso 2 que viajan al MID. */
export interface DatosPaso2Mid {
  dependenciaSolicitanteId: number;
  dependenciaDestinoId: number;
  fechaApertura: string;
  fechaCierre: string;
  criterioSeleccion: string;
  planAccion: string;
}

/** Respuesta de `POST` y `PUT` del MID. */
export interface SolicitudCotizacionData {
  Id: number;
  SolicitudId: number;
  VersionId?: number | null;
  EstadoId: number;
  Estado: string;
}

/** Filtros y paginación de `GET /v1/solicitudes-cotizacion/solicitante/:terceroId`. */
export interface SolicitudCotizacionListadoFiltros {
  vigencia?: number;
  unidadEjecutora?: number;
  estado?: number;
  tipo?: string;
  busqueda?: string;
  pagina: number;
  tamanio: number;
}

/** Fila del listado del MID. */
export interface SolicitudCotizacionListadoItem {
  Id: number;
  SolicitudId?: number | null;
  /** Número cronológico de la versión vigente (1 = original). */
  NumeroVersion?: number | null;
  /** Total de versiones activas de la solicitud. */
  CantidadVersiones?: number | null;
  NumeroSolicitud?: string | null;
  Vigencia?: number | null;
  UnidadEjecutoraId?: number | null;
  Titulo?: string | null;
  FechaApertura?: string | null;
  FechaCierre?: string | null;
  DependenciaSolicitanteId?: number | null;
  TipoBienServicioId?: number | null;
  Tipo?: string | null;
  EstadoId: number;
  Estado?: string | null;
  FechaModificacion?: string | null;
}

/** Contenido de `Data` en la respuesta del listado del MID. */
export interface SolicitudCotizacionListadoData {
  Total: number;
  Pagina: number;
  TamanioPagina: number;
  Data: SolicitudCotizacionListadoItem[];
}

/** Filtros de `GET /v1/solicitudes-cotizacion/proveedor/:terceroId`. */
export interface SolicitudCotizacionProveedorFiltros {
  vigencia?: number;
  unidadEjecutora?: number;
  dependencia?: number;
  estado?: string;
  tipo?: string;
  busqueda?: string;
  grupo?: string;
  orden?: "asc" | "desc";
  pagina: number;
  tamanio: number;
}

/** Fila del listado de solicitudes desde la vista del proveedor. */
export interface SolicitudCotizacionProveedorItem {
  Id: number;
  SolicitudId: number;
  InvitacionId: number;
  ProveedorId: number;
  NumeroSolicitud?: string | null;
  Vigencia?: number | null;
  UnidadEjecutoraId?: number | null;
  Titulo?: string | null;
  FechaApertura?: string | null;
  FechaCierre?: string | null;
  DependenciaSolicitanteId?: number | null;
  OrdenadorGastoId?: number | null;
  TipoBienServicioId?: number | null;
  Tipo?: string | null;
  EstadoId: number;
  Estado?: string | null;
  EstadoPostulacionId?: number | null;
  EstadoPostulacion: string;
  FechaAdjudicacion?: string | null;
  FechaLimiteObservaciones?: string | null;
  FechaModificacion?: string | null;
}

/** Contenido de `Data` en la respuesta del listado del proveedor. */
export interface SolicitudCotizacionProveedorData {
  Total: number;
  Pagina: number;
  TamanioPagina: number;
  Conteos?: Partial<Record<string, number>>;
  Data: SolicitudCotizacionProveedorItem[];
}

/** Envelope estándar de la OAS. */
export interface RespuestaMidCotizaciones<T> {
  Success: boolean;
  Status: string;
  Message: string;
  Data: T | null;
  MetaData?: {
    Errors?: readonly {
      path?: string;
      service?: string;
      message?: string;
      kind?: string;
    }[];
  };
}

/** Contexto mínimo para construir el paso 1. */
export interface ContextoPaso1Mid {
  usuarioId: number;
  unidadEjecutoraId: number;
  cruce: ResultadoCruce;
}

/** Campos comunes del paso 1 derivados del cruce con SICAPITAL. */
function camposPaso1(
  contexto: ContextoPaso1Mid,
): Omit<SolicitudCotizacionCreacion, "UsuarioCreacionId"> {
  const { cruce, unidadEjecutoraId } = contexto;
  return {
    Vigencia: cruce.necesidad.vigencia,
    UnidadEjecutoraId: unidadEjecutoraId,
    NumeroNecesidad: cruce.necesidad.valor,
    Titulo: cruce.solicitud.titulo,
    Objetivo: cruce.caracteristicas.objetivo,
    Requisitos: cruce.caracteristicas.requisitos,
    Observaciones: cruce.caracteristicas.observaciones,
    PlazoEjecucion: cruce.caracteristicas.plazoEjecucion,
    OrdenadorGastoId: cruce.responsable.ordenadorGastoId,
  };
}

/** Cuerpo del `POST` al salir del paso 1. */
export function construirCreacionPaso1(
  contexto: ContextoPaso1Mid,
): SolicitudCotizacionCreacion {
  return {
    UsuarioCreacionId: contexto.usuarioId,
    ...camposPaso1(contexto),
  };
}

/** Cuerpo del `PUT` cuando solo se corrige el paso 1. */
export function construirActualizacionPaso1(
  contexto: ContextoPaso1Mid,
): SolicitudCotizacionActualizacion {
  return {
    UsuarioModificacionId: contexto.usuarioId,
    ...camposPaso1(contexto),
  };
}

/** Cuerpo del `PUT` cuando se completa o corrige el paso 2. */
export function construirActualizacionPaso2(
  contexto: ContextoPaso1Mid,
  datos: DatosPaso2Mid,
): SolicitudCotizacionActualizacion {
  const planAccion = textoPlanoDesdeHtml(datos.planAccion).trim()
    ? datos.planAccion
    : "";
  return {
    UsuarioModificacionId: contexto.usuarioId,
    ...camposPaso1(contexto),
    DependenciaSolicitanteId: datos.dependenciaSolicitanteId,
    DependenciaDestinoId: datos.dependenciaDestinoId,
    FechaApertura: datos.fechaApertura,
    FechaCierre: datos.fechaCierre,
    CriterioSeleccion: datos.criterioSeleccion,
    PlanAccion: planAccion,
  };
}

/**
 * Cuerpo del `PUT` parcial del borrador. Solo incluye los campos diligenciados:
 * el MID conserva los omitidos, de modo que se puede guardar campo a campo.
 */
export function construirActualizacionParcialMid(
  usuarioId: number,
  campos: CamposParcialesBorrador,
): SolicitudCotizacionActualizacion {
  const payload: SolicitudCotizacionActualizacion = {
    UsuarioModificacionId: usuarioId,
  };
  const asignar = (clave: keyof CamposParcialesBorrador, valor: string | number) => {
    (payload as unknown as Record<string, string | number>)[clave] = valor;
  };
  for (const [clave, valor] of Object.entries(campos) as [
    keyof CamposParcialesBorrador,
    string | number | undefined,
  ][]) {
    if (typeof valor === "number" && Number.isFinite(valor) && valor > 0) {
      asignar(clave, valor);
    } else if (typeof valor === "string" && valor.trim() !== "") {
      asignar(clave, valor);
    }
  }
  return payload;
}

/** Cuerpo del `POST` cuando el paso 2 ya está diligenciado. */
export function construirCreacionConPaso2(
  contexto: ContextoPaso1Mid,
  datos: DatosPaso2Mid,
): SolicitudCotizacionCreacion {
  const planAccion = textoPlanoDesdeHtml(datos.planAccion).trim()
    ? datos.planAccion
    : "";
  return {
    UsuarioCreacionId: contexto.usuarioId,
    ...camposPaso1(contexto),
    DependenciaSolicitanteId: datos.dependenciaSolicitanteId,
    DependenciaDestinoId: datos.dependenciaDestinoId,
    FechaApertura: datos.fechaApertura,
    FechaCierre: datos.fechaCierre,
    CriterioSeleccion: datos.criterioSeleccion,
    PlanAccion: planAccion,
  };
}
