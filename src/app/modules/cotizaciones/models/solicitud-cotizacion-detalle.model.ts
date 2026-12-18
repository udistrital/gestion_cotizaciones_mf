/**
 * Contrato de `Detalle` en `GET /v1/solicitud/{id}` del MID de cotizaciones.
 *
 * El MID ensambla la cabecera de la versión, sus relaciones persistidas y los
 * nombres/códigos resueltos desde Parámetros y Terceros. Es solo lectura.
 */
export interface SolicitudCotizacionDetalleData {
  Id: number;
  SolicitudId: number;
  VersionId: number;
  NumeroSolicitud?: string | null;
  Vigencia?: number | null;
  Consecutivo?: number | null;
  FechaProcesamiento?: string | null;
  EstadoId: number;
  Estado?: string | null;
  EstadoNombre?: string | null;
  UnidadEjecutoraId?: number | null;
  UnidadEjecutoraNombre?: string | null;
  TipoBienServicioId?: number | null;
  Tipo?: string | null;
  TipoNombre?: string | null;
  Titulo?: string | null;
  FechaApertura?: string | null;
  FechaCierre?: string | null;
  Objetivo?: string | null;
  Requisitos?: string | null;
  Observaciones?: string | null;
  OrdenadorGastoId?: number | null;
  OrdenadorGastoNombre?: string | null;
  DependenciaSolicitanteId?: number | null;
  DependenciaDestinoId?: number | null;
  JustificacionSeleccion?: string | null;
  MedioPagoId?: number | null;
  MedioPago?: string | null;
  MedioPagoNombre?: string | null;
  PlanAccion?: string | null;
  ResponsableTerceroId?: number | null;
  ResponsableTerceroNombre?: string | null;
  MetodoSeleccionId?: number | null;
  MetodoSeleccion?: string | null;
  MetodoSeleccionNombre?: string | null;
  NumeroNecesidad?: number | null;
  TipoContratoId?: number | null;
  TipoContrato?: string | null;
  TipoContratoNombre?: string | null;
  CriterioSeleccion?: string | null;
  PlazoEjecucion?: string | null;
  RegistroActual?: boolean;
  AnteriorId?: number | null;
  Activo?: boolean;
  FechaCreacion?: string | null;
  UsuarioCreacionId?: number | null;
  UsuarioCreacionNombre?: string | null;
  FechaModificacion?: string | null;
  UsuarioModificacionId?: number | null;
  UsuarioModificacionNombre?: string | null;
  Items?: SolicitudCotizacionDetalleItem[];
  FormasPago?: SolicitudCotizacionFormaPago[];
  ActividadesEconomicas?: SolicitudCotizacionActividad[];
  NucleosBasicos?: SolicitudCotizacionNucleo[];
  DocumentosRequeridos?: SolicitudCotizacionDocumentoRequerido[];
  Documentos?: SolicitudCotizacionDocumentoReferencia[];
  Historial?: SolicitudCotizacionEventoEstado[];
}

export interface SolicitudCotizacionDetalleItem {
  Id: number;
  DetSolicitudCotizacionId: number;
  Nombre: string;
  Descripcion: string;
  TipoBienServicioId: number;
  Tipo?: string | null;
  TipoNombre?: string | null;
  UnidadMedidaId: number;
  UnidadMedida?: string | null;
  UnidadMedidaNombre?: string | null;
  Cantidad: number;
  RegistroActual?: boolean;
  TipoRegistro?: string;
  Activo?: boolean;
}

export interface SolicitudCotizacionFormaPago {
  Id: number;
  TipoFormaPagoId: number;
  TipoFormaPago?: string | null;
  TipoFormaPagoNombre?: string | null;
  Condicion: string;
  PorcentajePago: number;
  Activo?: boolean;
}

export interface SolicitudCotizacionActividad {
  Id: number;
  ActividadEconomicaId: number;
  Codigo?: string | null;
  Nombre?: string | null;
  Activo?: boolean;
}

export interface SolicitudCotizacionNucleo {
  Id: number;
  NucleoBasicoId: number;
  Codigo?: string | null;
  Nombre?: string | null;
  Activo?: boolean;
}

export interface SolicitudCotizacionDocumentoRequerido {
  Id: number;
  TipoDocumentoId: number;
  TipoDocumento?: string | null;
  TipoDocumentoNombre?: string | null;
  Descripcion: string;
  Obligatorio: boolean;
  Activo?: boolean;
}

export interface SolicitudCotizacionDocumentoReferencia {
  Id: number;
  DocumentoId: number;
  Nombre?: string | null;
  Enlace?: string | null;
  TipoDocumentoId: number;
  TipoDocumento?: string | null;
  TipoDocumentoNombre?: string | null;
  FechaCreacion?: string | null;
  UsuarioCreacionId?: number | null;
  Activo?: boolean;
}

export interface SolicitudCotizacionEventoEstado {
  Id: number;
  EstadoHistId: number;
  EstadoHist?: string | null;
  EstadoHistNombre?: string | null;
  ResponsableTerceroId: number;
  ResponsableTerceroNombre?: string | null;
  Justificacion: string;
  FechaCreacion?: string | null;
  UsuarioCreacionId?: number | null;
  Activo?: boolean;
}
