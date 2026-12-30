import {
  etiquetaVersionSolicitud,
  versionesSolicitudDesdeMid,
} from "./solicitud-version.model";

describe("solicitud-version.model", () => {
  it("convierte el número del MID al formato visible del MF", () => {
    expect(etiquetaVersionSolicitud(1)).toBe("v1.0");
    expect(etiquetaVersionSolicitud(2)).toBe("v2.0");
    expect(etiquetaVersionSolicitud(12)).toBe("v12.0");
  });

  it("ordena de la más reciente a la más antigua y marca el borrador de modificación", () => {
    const versiones = versionesSolicitudDesdeMid({
      SolicitudId: 10,
      VersionActualId: 20,
      Total: 3,
      Versiones: [
        {
          VersionId: 10,
          Numero: 1,
          EstadoId: 8195,
          Estado: "ENVIADA_PROV_COT",
          EstadoNombre: "Enviada a proveedores",
          Vigente: false,
        },
        {
          VersionId: 30,
          Numero: 3,
          EstadoId: 8194,
          Estado: "BORRADOR_COT",
          EstadoNombre: "Borrador",
          Vigente: false,
        },
        {
          VersionId: 20,
          Numero: 2,
          EstadoId: 8196,
          Estado: "MODIFICANDO_SOL_COT",
          EstadoNombre: "Modificando solicitud",
          Vigente: true,
        },
      ],
    });
    expect(versiones.map((v) => [v.id, v.etiqueta, v.vigente])).toEqual([
      [30, "v3.0", false],
      [20, "v2.0", true],
      [10, "v1.0", false],
    ]);
    expect(versiones[0].borradorModificacion).toBe(true);
    expect(versiones[1].borradorModificacion).toBe(false);
  });
});
