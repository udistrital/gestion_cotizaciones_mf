import {
  extensionConMimeDocumental,
  normalizarMimeDocumental,
} from "./mime-documental";

describe("normalizarMimeDocumental", () => {
  it.each([
    ["informe.pdf", "application/x-pdf", "application/pdf"],
    ["foto.jpg", "image/pjpeg", "image/jpeg"],
    [
      "hoja.xlsx",
      "application/zip",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
  ])("normaliza alias documentales: %s", (nombre, mime, esperado) => {
    expect(normalizarMimeDocumental(nombre, mime)).toBe(esperado);
  });

  it("infiere el MIME canónico si el navegador no informa File.type", () => {
    expect(normalizarMimeDocumental("informe.pdf", "")).toBe(
      "application/pdf",
    );
  });

  it("rechaza el MIME incompatible sin clasificar formatos ajenos", () => {
    expect(normalizarMimeDocumental("informe.pdf", "image/png")).toBeNull();
    expect(extensionConMimeDocumental("archivo.docx")).toBe(false);
  });
});
