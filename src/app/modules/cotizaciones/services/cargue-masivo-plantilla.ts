import * as XLSX from "xlsx";

/**
 * Máximo de filas de datos que acepta un cargue masivo. Es un valor candidato
 * (1000). Se confirma con la medición de tiempo de extremo a extremo del
 * registro de verificación `verificacion_16-12-2026-02`.
 */
export const LIMITE_FILAS_CARGUE_MASIVO = 1000;

/** Filas que se revisan desde el inicio para encontrar el encabezado. */
const FILAS_BUSQUEDA_ENCABEZADO = 50;

/** Columnas del encabezado, sin tildes ni mayúsculas, como las compara la función de normalización. */
const COLUMNAS_REQUERIDAS = [
  "tipo",
  "nombre",
  "descripcion",
  "unidad",
  "cantidad",
] as const;

/** Firma de un archivo ZIP, que es el contenedor de un xlsx. */
const FIRMA_ZIP = [0x50, 0x4b, 0x03, 0x04];

/** Tamaño de bloque al convertir bytes a texto binario. Evita límites de argumentos del motor. */
const TAMANO_BLOQUE_BASE64 = 0x8000;

/** Error de una plantilla que no se puede procesar. Su mensaje es el que se muestra al usuario. */
export class PlantillaCargueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlantillaCargueError";
  }
}

/**
 * Valida una plantilla antes de enviarla al MID.
 *
 * Cuenta las filas de datos de la primera hoja y rechaza el archivo si no tiene
 * filas o si supera `LIMITE_FILAS_CARGUE_MASIVO`.
 *
 * @throws {PlantillaCargueError} Si el archivo no se puede leer, no tiene encabezado,
 *   no tiene filas de datos o supera el tope.
 */
export function prepararCargue(contenido: ArrayBuffer): { filas: number } {
  const filas = contarFilasDeDatos(contenido);
  if (filas === 0) {
    throw new PlantillaCargueError(
      "El archivo no tiene filas de datos debajo del encabezado.",
    );
  }
  if (filas > LIMITE_FILAS_CARGUE_MASIVO) {
    throw new PlantillaCargueError(
      `El archivo supera el máximo de ${LIMITE_FILAS_CARGUE_MASIVO} filas de datos.`,
    );
  }
  return { filas };
}

/**
 * Cuenta las filas con datos debajo del encabezado de la primera hoja.
 *
 * El encabezado se busca en las primeras 50 filas por nombre de columna. Las filas
 * anteriores, como un título, y las filas totalmente vacías no cuentan.
 *
 * @throws {PlantillaCargueError} Si el contenido no es un xlsx legible o si no se
 *   encuentra el encabezado con las cinco columnas.
 */
export function contarFilasDeDatos(contenido: ArrayBuffer): number {
  const filas = leerPrimeraHoja(contenido);
  const indiceEncabezado = buscarEncabezado(filas);
  return filas.slice(indiceEncabezado + 1).filter(filaConDatos).length;
}

/**
 * Convierte bytes en base64 sin prefijo `data:`, listo para el cuerpo del cargue.
 */
export function archivoABase64(contenido: ArrayBuffer): string {
  const bytes = new Uint8Array(contenido);
  let binario = "";
  for (let i = 0; i < bytes.length; i += TAMANO_BLOQUE_BASE64) {
    binario += String.fromCharCode(
      ...bytes.subarray(i, i + TAMANO_BLOQUE_BASE64),
    );
  }
  return btoa(binario);
}

/** Devuelve las filas de la primera hoja. Las filas en blanco se conservan para que los índices coincidan. */
function leerPrimeraHoja(contenido: ArrayBuffer): unknown[][] {
  const bytes = new Uint8Array(contenido);
  const esZip = FIRMA_ZIP.every((byte, i) => bytes[i] === byte);
  if (!esZip) {
    throw noEsExcel();
  }

  let libro: XLSX.WorkBook;
  try {
    libro = XLSX.read(bytes, { type: "array" });
  } catch {
    throw noEsExcel();
  }

  const nombre = libro.SheetNames[0];
  const hoja = nombre ? libro.Sheets[nombre] : undefined;
  if (!hoja) {
    throw noEsExcel();
  }

  return XLSX.utils.sheet_to_json<unknown[]>(hoja, {
    header: 1,
    blankrows: true,
    defval: null,
    raw: true,
  });
}

/** Devuelve el índice de la fila que contiene las cinco columnas requeridas. */
function buscarEncabezado(filas: unknown[][]): number {
  const limite = Math.min(filas.length, FILAS_BUSQUEDA_ENCABEZADO);
  for (let i = 0; i < limite; i++) {
    const celdas = (filas[i] ?? []).map(normalizarEncabezado);
    if (COLUMNAS_REQUERIDAS.every((columna) => celdas.includes(columna))) {
      return i;
    }
  }
  throw new PlantillaCargueError(
    "No se encontró la fila de encabezado con las columnas Tipo, Nombre, Descripción, Unidad y Cantidad.",
  );
}

/** Quita tildes, espacios de los extremos y mayúsculas de una celda de encabezado. */
function normalizarEncabezado(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/** Una fila tiene datos si alguna celda tiene contenido distinto de vacío. */
function filaConDatos(fila: unknown[]): boolean {
  return (fila ?? []).some(
    (celda) => celda !== null && celda !== undefined && String(celda).trim() !== "",
  );
}

function noEsExcel(): PlantillaCargueError {
  return new PlantillaCargueError(
    "El archivo no es un libro de Excel legible. Use la plantilla institucional en formato .xlsx.",
  );
}
