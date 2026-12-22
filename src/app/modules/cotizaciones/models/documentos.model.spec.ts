import { TAMANO_MAX_BYTES, validarArchivo } from "./documentos.model";

function archivoHtmlDeTamano(tamano: number): File {
  const contenido = "<html><body>ok</body></html>";
  return new File(
    [`${contenido}${" ".repeat(tamano - contenido.length)}`],
    "anexo.html",
    { type: "text/html" },
  );
}

describe("validarArchivo", () => {
  it.each([
    {
      nombre: "debajo del mínimo Base64",
      tamano: 747,
      longitudBase64: 996,
      errorEsperado: "tamano",
    },
    {
      nombre: "exactamente 1.000 caracteres Base64",
      tamano: 748,
      longitudBase64: 1000,
      errorEsperado: null,
    },
    {
      nombre: "sobre el mínimo Base64",
      tamano: 751,
      longitudBase64: 1004,
      errorEsperado: null,
    },
  ])("$nombre", ({ tamano, longitudBase64, errorEsperado }) => {
    const archivo = archivoHtmlDeTamano(tamano);

    expect(Math.ceil(archivo.size / 3) * 4).toBe(longitudBase64);
    expect(validarArchivo(archivo).error).toBe(errorEsperado);
  });

  it("rechaza archivos vacíos y mayores al máximo, pero admite exactamente 5 MiB", () => {
    expect(validarArchivo(new File([], "vacio.html")).error).toBe("tamano");
    expect(
      validarArchivo(
        new File([new Uint8Array(TAMANO_MAX_BYTES)], "maximo.html"),
      ).error,
    ).toBeNull();
    expect(
      validarArchivo(
        new File([new Uint8Array(TAMANO_MAX_BYTES + 1)], "excedido.html"),
      ).error,
    ).toBe("tamano");
  });
});
