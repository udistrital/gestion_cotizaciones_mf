import { CargaArchivosComponent } from "./carga-archivos.component";

function seleccionarArchivo(
  componente: CargaArchivosComponent,
  archivo: File,
): void {
  const evento = new Event("change");
  Object.defineProperty(evento, "target", {
    value: { files: [archivo], value: "seleccionado" },
  });
  componente.seleccionar(evento);
}

describe("CargaArchivosComponent", () => {
  it("acepta alias MIME compatibles y rechaza tipos incompatibles", () => {
    const componente = new CargaArchivosComponent();
    componente.formatos = ["pdf"];

    seleccionarArchivo(
      componente,
      new File(["pdf"], "anexo.pdf", { type: "application/x-pdf" }),
    );
    expect(componente.archivos).toHaveLength(1);

    seleccionarArchivo(
      componente,
      new File(["png"], "anexo.pdf", { type: "image/png" }),
    );
    expect(componente.archivos).toHaveLength(0);
    expect(componente.error).toContain("MIME");
  });

  it("mantiene el tamaño mínimo desactivado por defecto para otros formularios", () => {
    const componente = new CargaArchivosComponent();
    componente.formatos = ["html"];

    seleccionarArchivo(
      componente,
      new File(["x"], "anexo.html", { type: "text/html" }),
    );

    expect(componente.archivos).toHaveLength(1);
    expect(componente.error).toBe("");
  });

  it("aplica el mínimo Base64 cuando lo configura la carga de ofertas", () => {
    const componente = new CargaArchivosComponent();
    componente.formatos = ["html"];
    componente.longitudBase64Minima = 1_000;

    seleccionarArchivo(
      componente,
      new File(["x"], "anexo.html", { type: "text/html" }),
    );

    expect(componente.archivos).toHaveLength(0);
    expect(componente.error).toContain("demasiado pequeño");
  });
});
