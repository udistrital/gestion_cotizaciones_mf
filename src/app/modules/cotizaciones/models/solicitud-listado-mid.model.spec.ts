import { SolicitudResumenMid, solicitudDesdeMid } from "./solicitud-listado-mid.model";

const fila: SolicitudResumenMid = {
  SolicitudId: 7,
  VersionId: 12,
  NumeroSolicitud: "SOL-2026-0007",
  Vigencia: 2026,
  Titulo: "Compra de papelería",
  FechaApertura: "2026-12-01",
  FechaCierre: null,
  EstadoId: 8198,
  EstadoCodigo: "EN_EVALUACION_COT",
  UnidadEjecutoraId: null,
  DependenciaSolicitanteId: 45,
  OrdenadorGastoId: null,
  FechaModificacion: "2026-12-14T10:00:00-05:00",
};

describe("solicitudDesdeMid", () => {
  it("convierte la fila del MID en la fila del listado", () => {
    const solicitud = solicitudDesdeMid(fila);
    expect(solicitud).toEqual(
      expect.objectContaining({
        id: "SOL-2026-0007",
        vigencia: 2026,
        titulo: "Compra de papelería",
        apertura: "01/12/2026",
        cierre: null,
        dependencia: "45",
        unidadEjecutora: "",
        estado: "en-evaluacion",
        mid: { versionId: 12, solicitudId: 7, estadoId: 8198 },
      }),
    );
  });

  it("usa el Id de la solicitud cuando no tiene número", () => {
    expect(solicitudDesdeMid({ ...fila, NumeroSolicitud: null })?.id).toBe("7");
    expect(solicitudDesdeMid({ ...fila, Titulo: "  " })?.titulo).toBe("(Sin título)");
  });

  it("descarta filas con un estado sin traducción", () => {
    expect(solicitudDesdeMid({ ...fila, EstadoCodigo: "VALIDADA" })).toBeNull();
  });
});
