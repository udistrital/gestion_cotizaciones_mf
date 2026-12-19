import {
  mapearValoresEdicionMid,
  numeroNecesidadDesdeMid,
} from "./edicion-solicitud-mid.mapper";
import { mapearSolicitudDetalleMid } from "./solicitud-cotizacion-detalle.mapper";
import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";

describe("edicion-solicitud-mid.mapper", () => {
  const detalle: SolicitudCotizacionDetalleData = {
    Id: 20,
    SolicitudId: 10,
    VersionId: 20,
    NumeroSolicitud: null,
    Vigencia: 2026,
    EstadoId: 8194,
    Estado: "BORRADOR_COT",
    EstadoNombre: "Borrador",
    UnidadEjecutoraId: 8454,
    UnidadEjecutoraNombre: "Rectoría",
    Titulo: "Adquisición de servidores",
    FechaApertura: "2026-03-02",
    FechaCierre: "2026-03-23",
    Objetivo: "Objetivo guardado",
    Requisitos: "Requisitos guardados",
    Observaciones: "Observaciones guardadas",
    OrdenadorGastoId: 292829,
    OrdenadorGastoNombre: "Ordenador",
    DependenciaSolicitanteId: 10,
    DependenciaDestinoId: 11,
    CriterioSeleccion: "<p>Criterio suficiente</p>",
    PlanAccion: "<p>Plan de acción</p>",
    NumeroNecesidad: 412,
    PlazoEjecucion: "45 días",
    RegistroActual: true,
    Activo: true,
    UsuarioCreacionId: 100,
    Items: [],
    FormasPago: [],
    ActividadesEconomicas: [],
    NucleosBasicos: [],
    DocumentosRequeridos: [],
    Documentos: [],
    Historial: [],
  };

  it("reconstruye el código NEC-AAAA-NNNNN desde el número y la vigencia", () => {
    expect(
      numeroNecesidadDesdeMid({ NumeroNecesidad: 412, Vigencia: 2026 }),
    ).toBe("NEC-2026-00412");
    expect(
      numeroNecesidadDesdeMid({ NumeroNecesidad: 977, Vigencia: 2025 }),
    ).toBe("NEC-2025-00977");
    expect(numeroNecesidadDesdeMid({ NumeroNecesidad: null, Vigencia: 2026 })).toBe(
      "",
    );
  });

  it("hidrata pasos 1 y 2 y arma el cruce de solo lectura desde el detalle real", () => {
    const solicitud = mapearSolicitudDetalleMid(detalle);
    const valores = mapearValoresEdicionMid(detalle, solicitud, [
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);

    expect(valores.necesidad).toEqual({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });
    expect(valores.datosGenerales).toEqual({
      dependenciaSolicitante: "10",
      dependenciaDestino: "11",
      fechaApertura: "2026-03-02",
      fechaCierre: "2026-03-23",
      criterioSeleccion: "<p>Criterio suficiente</p>",
      planAccion: "<p>Plan de acción</p>",
    });
    expect(valores.resultadoCruce.necesidad.valor).toBe("NEC-2026-00412");
    expect(valores.resultadoCruce.responsable.ordenadorGastoId).toBe(292829);
    expect(valores.resultadoCruce.caracteristicas.objetivo).toBe(
      "Objetivo guardado",
    );
    expect(valores.items.registros).toEqual([]);
  });
});
