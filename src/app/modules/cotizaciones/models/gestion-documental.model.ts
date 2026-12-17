export interface ReferenciaGestionDocumentalRemota {
  readonly Id: number;
  readonly Nombre: string;
  readonly TamanoBytes?: number;
  readonly FechaCreacion?: string;
}

export interface ArchivoGestionDocumentalRemoto {
  readonly Nombre: string;
  readonly MimeType: string;
  readonly File: string;
}

export interface RespuestaGestionDocumental<T> {
  readonly Success: boolean;
  readonly Message: string;
  readonly Data: T;
}
