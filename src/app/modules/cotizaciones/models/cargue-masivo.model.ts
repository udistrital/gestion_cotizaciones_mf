/** Fila creada por el cargue masivo. `Idx` es el número de fila en el archivo, contando título y encabezado. */
export interface FilaCreadaCargue {
  Idx: number;
  /** Identificador que ve el usuario en pantalla. */
  DetSolicitudCotizacionId: number;
  /** Identificador del sistema del registro del ítem. */
  HistDetSolicitudCotizacionId: number;
}

/** Fila que no se creó, con el motivo que muestra el MID. */
export interface FilaRechazadaCargue {
  Idx: number;
  /** Letra de la columna del archivo donde está el error. Vacía en un motivo de lote o en respuestas anteriores. */
  Columna?: string;
  /** Texto original de la celda. Null cuando no se muestra; ausente en respuestas anteriores. */
  Valor?: string | null;
  Error: string;
}

/** Resumen del lote que devuelve el MID en `Data`. */
export interface LoteCargueMasivo {
  Correctos: FilaCreadaCargue[];
  Erróneos: FilaRechazadaCargue[];
}

/** Cuerpo de `POST /v1/solicitud/detalle/cargue-masivo/{id}`. */
export interface CuerpoCargueMasivo {
  /** Contenido del xlsx en base64, sin prefijo `data:`. */
  base64data: string;
  /** Enlace de la plantilla descargada. El MID lo guarda sin validarlo. */
  enlace_plantilla: string;
  /** `persona_id` del usuario que carga. */
  UsuarioCreacionId: number;
}

/** Resultado de un lote procesado: 201 si todas las filas se crearon, 206 si hubo rechazos. */
export interface ResultadoCargueMasivo {
  estado: 201 | 206;
  lote: LoteCargueMasivo;
}
