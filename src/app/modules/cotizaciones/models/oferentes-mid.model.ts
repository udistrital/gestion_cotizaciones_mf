export type EstadoIdentidadProveedorMid =
  | "disponible"
  | "no_disponible"
  | "ambiguo";

export interface CampoIdentidadProveedorMid {
  readonly Estado: EstadoIdentidadProveedorMid;
  readonly Valor: string | null;
}

export interface DocumentoIdentidadProveedorMid {
  readonly Estado: EstadoIdentidadProveedorMid;
  readonly Numero: string | null;
  readonly DigitoVerificacion: number | null;
}

export type DireccionRegistradaProveedorMid = Readonly<
  Record<string, unknown>
> & {
  readonly Direccion: string;
};

export interface CampoDireccionRegistradaProveedorMid {
  readonly Estado: EstadoIdentidadProveedorMid;
  readonly Valor: DireccionRegistradaProveedorMid | null;
}

/** Identidad que el MID pudo resolver para un proveedor asociado. */
export interface IdentidadProveedorMid {
  readonly ProveedorId: number;
  readonly Documento: DocumentoIdentidadProveedorMid;
  readonly NombreCompleto: CampoIdentidadProveedorMid;
  readonly TipoPersona: CampoIdentidadProveedorMid;
  readonly DireccionRegistrada: CampoDireccionRegistradaProveedorMid;
  readonly CorreoNotificaciones: CampoIdentidadProveedorMid;
}

/** Respuesta de asociaciones activas y sus datos de identidad disponibles. */
export interface OferentesSolicitudMidData {
  readonly SolicitudId: number;
  readonly Proveedores: readonly number[];
  readonly IdentidadProveedores: readonly IdentidadProveedorMid[];
}
