import * as XLSX from "xlsx";
import {
  LIMITE_FILAS_CARGUE_MASIVO,
  PlantillaCargueError,
  archivoABase64,
  contarFilasDeDatos,
  prepararCargue,
} from "./cargue-masivo-plantilla";

const ENCABEZADO = ["Tipo", "Nombre", "Descripción", "Unidad", "Cantidad"];
const FILA = ["Bien", "Monitor 27 IPS", "Panel UHD 4K HDMI DP", "METRO", 2];
const TITULO = ["Plantilla de ítems de la solicitud"];

/** Construye un libro xlsx en memoria con una sola hoja. */
function libro(filas: unknown[][]): ArrayBuffer {
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja, "Items");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("contarFilasDeDatos", () => {
  it("cuenta las filas con datos debajo del encabezado y omite las vacías", () => {
    const contenido = libro([
      TITULO,
      ENCABEZADO,
      FILA,
      FILA,
      [],
      ["", null, "", "", ""],
      FILA,
    ]);

    expect(contarFilasDeDatos(contenido)).toBe(3);
  });

  it("encuentra el encabezado aunque esté debajo de filas en blanco y un título", () => {
    const contenido = libro([[], TITULO, ENCABEZADO, FILA]);

    expect(contarFilasDeDatos(contenido)).toBe(1);
  });

  it("reconoce el encabezado sin distinguir mayúsculas ni tildes", () => {
    const contenido = libro([
      ["tipo", "NOMBRE", "DESCRIPCION", "unidad", "cantidad"],
      FILA,
    ]);

    expect(contarFilasDeDatos(contenido)).toBe(1);
  });

  it("rechaza un archivo al que le falta una de las cinco columnas", () => {
    const contenido = libro([ENCABEZADO.slice(0, 4), FILA.slice(0, 4)]);

    expect(() => contarFilasDeDatos(contenido)).toThrow(PlantillaCargueError);
  });

  it("no busca el encabezado a partir de la fila 51", () => {
    const filasEnBlanco = Array.from({ length: 50 }, () => []);
    const contenido = libro([...filasEnBlanco, ENCABEZADO, FILA]);

    expect(() => contarFilasDeDatos(contenido)).toThrow(PlantillaCargueError);
  });

  it("rechaza contenido que no es un libro de Excel", () => {
    const contenido = new TextEncoder().encode("Tipo;Nombre;Unidad").buffer;

    expect(() => contarFilasDeDatos(contenido)).toThrow(
      "no es un libro de Excel legible",
    );
  });
});

describe("prepararCargue", () => {
  it("acepta un archivo con exactamente el tope de filas", () => {
    const filas = Array.from({ length: LIMITE_FILAS_CARGUE_MASIVO }, () => FILA);
    const contenido = libro([ENCABEZADO, ...filas]);

    expect(prepararCargue(contenido)).toEqual({
      filas: LIMITE_FILAS_CARGUE_MASIVO,
    });
  });

  it("rechaza un archivo con una fila más que el tope, con el tope en el mensaje", () => {
    const filas = Array.from(
      { length: LIMITE_FILAS_CARGUE_MASIVO + 1 },
      () => FILA,
    );
    const contenido = libro([ENCABEZADO, ...filas]);

    expect(() => prepararCargue(contenido)).toThrow(
      `El archivo supera el máximo de ${LIMITE_FILAS_CARGUE_MASIVO} filas`,
    );
  });

  it("rechaza un archivo sin filas de datos", () => {
    const contenido = libro([TITULO, ENCABEZADO]);

    expect(() => prepararCargue(contenido)).toThrow(PlantillaCargueError);
  });
});

describe("archivoABase64", () => {
  it("codifica los bytes en base64 sin prefijo data:", () => {
    const bytes = new Uint8Array([72, 105]).buffer;

    expect(archivoABase64(bytes)).toBe("SGk=");
  });
});
