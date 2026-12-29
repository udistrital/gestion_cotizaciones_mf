/**
 * Modelos del paso 6 del asistente de solicitud (S-02).
 *
 * El paso 6 ("Anexos y documentos requeridos") reúne dos bloques: los anexos
 * técnicos y presupuestales que adjunta el solicitante (sección 1) y la matriz
 * de documentos que debe presentar cada oferente al cotizar (sección 2).
 *
 * Este módulo concentra los contratos documentales y las reglas de validación
 * de archivos vigentes para los anexos de solicitud.
 */

import { formatoTamano } from './items.model';
import { normalizarMimeDocumental } from '../../../shared/utils/mime-documental';

/* ── Anexos de la solicitud (sección 1) ───────────────────────────────────── */

/** Tamaño máximo admitido por archivo, alineado con el patrón de Proveedores. */
export const TAMANO_MAX_MB = 5;
/** Equivale localmente a 5 MiB (5 * 1024 * 1024 bytes); */
export const TAMANO_MAX_BYTES = 5 * 1024 * 1024;
export const TAMANO_MIN_BASE64_GESTOR = 1_000;

/** Extensiones permitidas para los anexos de la solicitud. */
export const FORMATOS_PERMITIDOS: readonly string[] = [
  'xlsx',
  'html',
  'png',
  'jpg',
  'pdf',
];

/** Texto legible de los formatos admitidos. */
export const ETIQUETA_FORMATOS = 'XLSX, HTML, PNG, JPG, PDF';
export const NOMBRE_ORIGINAL_NO_DISPONIBLE = 'Nombre original no disponible';

/** Presenta nombres desconocidos sin sustituirlos por identificadores técnicos. */
export function nombreArchivoVisible(
  nombre: string | null | undefined,
): string {
  return typeof nombre === 'string' && nombre.trim() !== ''
    ? nombre
    : NOMBRE_ORIGINAL_NO_DISPONIBLE;
}

/** Estado de un anexo dentro de la lista del proceso. */
export type EstadoAnexo = 'cargado' | 'subiendo' | 'error';

/** Variante del error de validación, carga o disponibilidad de la solicitud. */
export type ErrorAnexo = 'formato' | 'tamano' | 'carga' | 'solicitud';

/** Anexo vinculado al proceso de cotización. */
export interface AnexoSolicitud {
  readonly id: string;
  /** Nombre del archivo con extensión. */
  readonly nombre: string;
  /** Peso en bytes (0 mientras no se conoce). */
  readonly pesoBytes: number;
  /** Icono Material según el formato. */
  readonly icono: string;
  readonly estado: EstadoAnexo;
  /** Motivo del error cuando `estado === "error"`. */
  readonly error?: ErrorAnexo;
  /** Detalle del error mostrado al usuario. */
  readonly detalle?: string;
  /** Porcentaje de subida (0-100) mientras `estado === "subiendo"`. */
  readonly progreso: number;
  /** Texto ya formateado de la subida ("Subido el 02 Mar 2026, 10:15 AM"). */
  readonly subidoEl: string;
  /** Autor de la carga ("cjgonzalezp"). */
  readonly autor: string;
  /**
   * Línea descriptiva del soporte ("Estudio de conveniencia técnica…").
   *
   * Opcional: el asistente no la necesita, pero el detalle de la solicitud
   * (S-03) la muestra bajo el nombre del archivo.
   */
  readonly descripcion?: string;
  /** PK documental devuelto por el MID; no es el UID del gestor documental. */
  readonly documentoId?: number;
  /** Identificador de trazabilidad de la carga; no garantiza idempotencia. */
  readonly operacionId?: string;
  /** true si el gestor recibió el archivo, pero no se confirmó su asociación. */
  readonly cargaParcial?: boolean;
}

/* ── Matriz de documentos del oferente (sección 2) ────────────────────────── */

/** Clasificación de un documento exigido al oferente. */
export type ClasificacionDocumento = 'obligatorio' | 'complementario';

/** Documento que debe presentar el oferente al cotizar. */
export interface DocumentoOferente {
  readonly id: string;
  /** Nombre del requisito ("RUT actualizado (Vigencia 2026)"). */
  readonly nombre: string;
  readonly clasificacion: ClasificacionDocumento;
  /** Instrucción para el oferente. */
  readonly instruccion: string;
  /** true ⇒ requisito bloqueado por norma (no se edita ni se elimina). */
  readonly fijo: boolean;
  /** Icono Material de la fila. */
  readonly icono: string;
  /**
   * Id del registro en el MID (`DocumentoRequerido.Id`). Solo existe cuando el
   * requisito ya se guardó en la solicitud; sin él, el requisito es local.
   */
  readonly documentoId?: number;
  /** Tipo documental del requisito guardado (`TipoDocumentoId` del MID). */
  readonly tipoDocumentoId?: number;
  /** Solicitud raíz de CRUD a la que pertenece el requisito persistido. */
  readonly solicitudCotizacionId?: number;
  /** Valor persistido que determina la clasificación funcional. */
  readonly obligatorio?: boolean;
  /** Estado persistido del requisito. */
  readonly activo?: boolean;
  /** Norma que respalda un requisito fijo ("RF-021: Requisito de Oferta"). */
  readonly norma?: string;
  /**
   * true si el documento puede corregirse o complementarse en S-12.
   *
   * Los requisitos bloqueados por el pliego se muestran en S-12, pero no se
   * pueden seleccionar. Si se omite, se asume que el documento es subsanable.
   */
  readonly subsanable?: boolean;
  /**
   * true si el documento afecta el puntaje de la ponderación.
   *
   * Es provisional: la regla institucional sobre qué documentos con puntaje se
   * pueden subsanar todavía no está definida.
   */
  readonly afectaPuntaje?: boolean;
}

/* ── Documentos radicados en una oferta ───────────────────────────────────── */

/** Estado de un documento dentro de la oferta radicada. */
export type EstadoDocumentoOferta =
  'cargado' | 'subsanado' | 'pendiente' | 'no-subsanado';

/** Etiqueta visible del estado de un documento de la oferta. */
export function etiquetaEstadoDocumentoOferta(
  estado: EstadoDocumentoOferta,
): string {
  switch (estado) {
    case 'cargado':
      return 'Cargado';
    case 'subsanado':
      return 'Subsanado';
    case 'pendiente':
      return 'Pendiente';
    case 'no-subsanado':
      return 'No subsanado';
  }
}

/**
 * Documento aportado por el proveedor.
 *
 * Es la proyección de lectura que comparten el detalle del proveedor (S-10) y
 * la consulta de la propia respuesta (P-06). `subsanado` y `pendiente` quedan
 * definidos para cuando exista S-12 (RF-19/RN-08); hoy la semilla solo produce
 * documentos cargados.
 */
export interface DocumentoOfertaRadicado {
  readonly id: string;
  /** Documento de la matriz de S-03; `null` para anexos libres. */
  readonly requisitoId: string | null;
  readonly nombre: string;
  readonly nombreArchivo: string;
  readonly clasificacion: ClasificacionDocumento;
  readonly etiquetaClasificacion: string;
  readonly formato: string;
  readonly icono: string;
  readonly estado: EstadoDocumentoOferta;
  readonly fechaRadicacion: string;
  readonly pesoBytes: number;
  readonly peso: string;
  readonly descripcion: string;
  /** true para el soporte principal de la cotización. */
  readonly principal: boolean;
  /** false cuando el archivo no cumple los formatos de RN-41. */
  readonly formatoValido: boolean;
}

/** Documento persistido devuelto por el MID para una cotización del proveedor. */
export interface DocumentoOfertaPersistido {
  readonly DocumentoCotizacionId: number;
  readonly DocumentoId: number;
  readonly DocumentoRequeridoId: number;
  readonly TipoDocumentoCodigo: 'DOC_REQ' | 'DOC_COMP';
  readonly Nombre: string;
  readonly MimeType: string;
  readonly FechaCreacion: string;
}

/** Contenido de un documento recuperado por su asociación con la cotización. */
export interface ArchivoOfertaPersistido {
  readonly Nombre: string;
  readonly MimeType: string;
  readonly File: string;
}

/**
 * Contrato preparado para POST de documentos de oferta.
 *
 * SolicitudId, ProveedorId y CotizacionId pertenecen a la ruta; X-Operacion-Id
 * es una correlación y no una clave de idempotencia.
 */
export interface DocumentoOfertaCargaMidRequest {
  readonly DocumentoRequeridoId: number;
  readonly Nombre: string;
  readonly MimeType: string;
  readonly File: string;
}

/** Data de error para una escritura distribuida que requiere reconciliación. */
export type DocumentoOfertaResultadoParcial =
  | {
      readonly ResultadoParcial: true;
      readonly Etapa: 'carga_gestor';
      readonly EstadoGestor: 'desconocida' | 'fallida';
      readonly EstadoReferencia: 'no_creada';
      readonly EstadoAsociacion: 'no_creada';
      readonly DocumentoId?: never;
      readonly DocumentoCotizacionId?: never;
    }
  | {
      readonly ResultadoParcial: true;
      readonly Etapa: 'referencia_cotizaciones';
      readonly EstadoGestor: 'confirmada';
      readonly EstadoReferencia: 'desconocida' | 'fallida';
      readonly EstadoAsociacion: 'no_creada';
      readonly DocumentoId?: never;
      readonly DocumentoCotizacionId?: never;
    }
  | {
      readonly ResultadoParcial: true;
      readonly Etapa: 'asociacion_cotizacion';
      readonly EstadoGestor: 'confirmada';
      readonly EstadoReferencia: 'confirmada';
      readonly EstadoAsociacion: 'desconocida' | 'fallida';
      readonly DocumentoId: number;
      readonly DocumentoCotizacionId?: never;
    };

/** Resumen de la matriz del oferente (cabecera de la tarjeta 2). */
export interface ResumenDocumentosOferente {
  readonly total: number;
  readonly obligatorios: number;
  readonly complementarios: number;
}

/** Cuenta los documentos por clasificación. */
export function resumirDocumentosOferente(
  documentos: readonly DocumentoOferente[],
): ResumenDocumentosOferente {
  let obligatorios = 0;
  let complementarios = 0;

  for (const documento of documentos) {
    if (documento.clasificacion === 'obligatorio') {
      obligatorios += 1;
    } else {
      complementarios += 1;
    }
  }

  return {
    total: documentos.length,
    obligatorios,
    complementarios,
  };
}

/* ── Validación e iconografía de archivos ─────────────────────────────────── */

/** Extensión en minúsculas de un nombre de archivo ("pdf"). */
export function extensionDe(nombre: string): string {
  return nombre.split('.').pop()?.toLowerCase() ?? '';
}

/** Icono Material según el formato del archivo. */
export function iconoPorFormato(nombre: string): string {
  switch (extensionDe(nombre)) {
    case 'pdf':
      return 'picture_as_pdf';
    case 'doc':
    case 'docx':
      return 'description';
    case 'xls':
    case 'xlsx':
      return 'table_view';
    default:
      return 'insert_drive_file';
  }
}

/** Etiqueta legible del formato de un archivo ("PDF", "DOCX"). */
export function etiquetaFormato(nombre: string): string {
  return extensionDe(nombre).toUpperCase();
}

/** Resultado de validar un archivo antes de vincularlo. */
export interface ResultadoValidacionArchivo {
  readonly error: ErrorAnexo | null;
  readonly detalle: string;
}

/**
 * Valida formato y tamaño de un archivo seleccionado.
 *
 * Solo se admiten XLSX, HTML, PNG, JPG y PDF; cada documento no puede superar
 * 5 MiB ni quedar por debajo del mínimo Base64 aceptado por el Gestor.
 */
export function validarArchivo(archivo: File): ResultadoValidacionArchivo {
  const extension = extensionDe(archivo.name);
  if (!FORMATOS_PERMITIDOS.includes(extension)) {
    return {
      error: 'formato',
      detalle: `Formato no permitido; se admiten ${ETIQUETA_FORMATOS}.`,
    };
  }

  if (!normalizarMimeDocumental(archivo.name, archivo.type)) {
    return {
      error: 'formato',
      detalle: 'El tipo MIME del archivo no corresponde a su extensión.',
    };
  }

  if (archivo.size > TAMANO_MAX_BYTES) {
    return {
      error: 'tamano',
      detalle: `El archivo supera el tamaño máximo permitido de ${TAMANO_MAX_MB} MiB por documento (archivo actual: ${formatoTamano(archivo.size)}).`,
    };
  }

  if (Math.ceil(archivo.size / 3) * 4 < TAMANO_MIN_BASE64_GESTOR) {
    return {
      error: 'tamano',
      detalle:
        'El Gestor Documental no acepta archivos cuyo contenido Base64 tenga menos de 1.000 caracteres.',
    };
  }

  return { error: null, detalle: '' };
}

/** Peso total de los anexos vinculados en formato legible ("5.0 MB cargados"). */
export function formatoPesoTotal(anexos: readonly AnexoSolicitud[]): string {
  // Solo cuentan los archivos efectivamente vinculados: un anexo rechazado
  // (formato inválido o exceso de tamaño) no forma parte del proceso.
  const total = anexos.reduce(
    (acumulado, anexo) =>
      anexo.estado === 'error' ? acumulado : acumulado + anexo.pesoBytes,
    0,
  );
  return total > 0 ? `${formatoTamano(total)} cargados` : '0 B cargados';
}

/* ── Consulta de un documento al gestor documental ─────────────────────────── */

/**
 * Resultado de pedir un documento al gestor documental.
 *
 * Hoy no hay almacenamiento real: el servicio simulado devuelve los metadatos
 * del archivo y el aviso de que la operación es simulada. Cuando se conecte el
 * repositorio institucional (Alfresco UD), este mismo punto devolverá la URL
 * real del binario sin cambiar las pantallas.
 */
export interface DocumentoResuelto {
  /** Metadatos del archivo solicitado. */
  readonly documento: AnexoSolicitud;
  /** true cuando el archivo está disponible para verse o descargarse. */
  readonly disponible: boolean;
  /** Mensaje que explica el resultado de la operación. */
  readonly mensaje: string;
}

/** Matriz inicial de documentos del oferente (semilla del mockup). */
export const DOCUMENTOS_OFERENTE_SEMILLA: readonly DocumentoOferente[] = [
  {
    id: 'doc-cotizacion-propia',
    nombre: 'Cotización propia del oferente',
    clasificacion: 'obligatorio',
    instruccion:
      'Desglose económico formal firmado por el representante legal o persona natural con vigencia no menor a 30 días calendario.',
    fijo: true,
    icono: 'receipt_long',
    norma: 'RF-021: Requisito de Oferta',
    // La cotización formal es el soporte principal: no se subsana en S-12.
    subsanable: false,
    afectaPuntaje: false,
  },
  {
    id: 'doc-rut',
    nombre: 'RUT actualizado (Vigencia 2026)',
    clasificacion: 'obligatorio',
    instruccion:
      'Registro Único Tributario con actividad económica coincidente con el código CIIU del requerimiento.',
    fijo: false,
    icono: 'badge',
    subsanable: true,
    afectaPuntaje: false,
  },
  {
    id: 'doc-certificacion-bancaria',
    nombre: 'Certificación bancaria (no mayor a 30 días)',
    clasificacion: 'obligatorio',
    instruccion:
      'Certificación de cuenta activa para abono y dispersión de recursos institucionales.',
    fijo: false,
    icono: 'account_balance',
    subsanable: true,
    afectaPuntaje: false,
  },
  {
    id: 'doc-catalogo-tecnico',
    nombre: 'Catálogo técnico o brochures de los bienes ofrecidos',
    clasificacion: 'complementario',
    instruccion:
      'Ficha técnica extendida de fábrica para validación de especificaciones por el comité evaluador de la UD.',
    fijo: false,
    icono: 'menu_book',
    subsanable: true,
    afectaPuntaje: true,
  },
];

/** Etiqueta legible de una clasificación. */
export function etiquetaClasificacion(
  clasificacion: ClasificacionDocumento,
): string {
  return clasificacion === 'obligatorio' ? 'Obligatorio' : 'Complementario';
}
