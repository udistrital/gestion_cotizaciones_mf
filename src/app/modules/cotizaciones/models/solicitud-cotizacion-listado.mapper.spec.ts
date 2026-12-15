import {
  CatalogosListadoMid,
  fechaMidADdMmYyyy,
  mapearSolicitudListadoMid,
} from "./solicitud-cotizacion-listado.mapper";
import { SolicitudCotizacionListadoItem } from "./solicitud-cotizacion-mid.model";

const itemBase: SolicitudCotizacionListadoItem = {
  Id: 15,
  SolicitudId: 10,
  NumeroSolicitud: null,
  Vigencia: 2026,
  UnidadEjecutoraId: 8454,
  Titulo: "Equipos de red",
  FechaApertura: "2026-03-02",
  FechaCierre: "2026-03-23",
  DependenciaSolicitanteId: 10,
  TipoBienServicioId: 8213,
  Tipo: "BIEN",
  EstadoId: 8194,
  Estado: "BORRADOR",
};

const catalogos: CatalogosListadoMid = {
  unidadesPorId: new Map([[8454, "Rectoría"]]),
  dependenciasPorId: new Map([[10, "Facultad de Ingeniería"]]),
  estadosPorId: new Map([
    [8194, { codigo: "BORRADOR", nombre: "Borrador" }],
    [8195, { codigo: "PUBLICADA", nombre: "Publicada" }],
  ]),
  tiposPorId: new Map([
    [8213, "BIEN"],
    [8214, "SERVICIO"],
    [8215, "BIENES_SERVICIOS"],
  ]),
};

describe("solicitud-cotizacion-listado.mapper", () => {
  describe("fechaMidADdMmYyyy", () => {
    it("convierte YYYY-MM-DD y una fecha ISO a dd/MM/yyyy", () => {
      expect(fechaMidADdMmYyyy("2026-03-02")).toBe("02/03/2026");
      expect(fechaMidADdMmYyyy("2026-03-02T00:00:00-05:00")).toBe(
        "02/03/2026",
      );
    });

    it("devuelve null si la fecha falta o tiene otro formato", () => {
      expect(fechaMidADdMmYyyy(null)).toBeNull();
      expect(fechaMidADdMmYyyy(undefined)).toBeNull();
      expect(fechaMidADdMmYyyy("")).toBeNull();
      expect(fechaMidADdMmYyyy("02/03/2026")).toBeNull();
    });
  });

  it("mapea una fila completa con catálogos reales", () => {
    const solicitud = mapearSolicitudListadoMid(itemBase, catalogos);

    expect(solicitud).toMatchObject({
      id: "15",
      numeroSolicitud: null,
      vigencia: 2026,
      unidadEjecutora: "Rectoría",
      titulo: "Equipos de red",
      apertura: "02/03/2026",
      cierre: "23/03/2026",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN",
      estado: "borrador",
      estadoCatalogo: { codigo: "BORRADOR", etiqueta: "Borrador" },
      mid: { versionId: 15, solicitudId: 10 },
    });
  });

  it("mapea los códigos del catálogo EST_SOL_COT al estado interno", () => {
    const casos: [string, string][] = [
      ["BORRADOR", "borrador"],
      ["PUBLICADA", "enviada-proveedores"],
      ["ABIERTA", "enviada-proveedores"],
      ["CERRADA", "en-evaluacion"],
      ["EN_EVALUACION", "en-evaluacion"],
      ["SELECCIONADA", "adjudicada"],
      ["VALIDADA", "adjudicada"],
      ["DESIERTA", "desierta"],
      ["CANCELADA", "cancelada"],
    ];
    for (const [codigo, esperado] of casos) {
      const solicitud = mapearSolicitudListadoMid(
        { ...itemBase, Estado: codigo, EstadoId: 1 },
        {},
      );
      expect(solicitud.estado).toBe(esperado);
      expect(solicitud.estadoCatalogo).toEqual({
        codigo,
        etiqueta: codigo,
      });
    }
  });

  it("conserva la etiqueta real del catálogo y usa fallback en estado desconocido", () => {
    const solicitud = mapearSolicitudListadoMid(
      { ...itemBase, EstadoId: 8195, Estado: "PUBLICADA" },
      {
        ...catalogos,
        estadosPorId: new Map([
          [8195, { codigo: "PUBLICADA", nombre: "Publicada" }],
        ]),
      },
    );
    expect(solicitud.estado).toBe("enviada-proveedores");
    expect(solicitud.estadoCatalogo).toEqual({
      codigo: "PUBLICADA",
      etiqueta: "Publicada",
    });

    const desconocido = mapearSolicitudListadoMid(
      { ...itemBase, EstadoId: 999, Estado: "NUEVO_ESTADO" },
      {},
    );
    expect(desconocido.estado).toBe("cancelada");
    expect(desconocido.estadoCatalogo?.etiqueta).toBe("NUEVO_ESTADO");
  });

  it("mapea tipo desde Tipo o desde TipoBienServicioId y usa SIN_CLASIFICAR si falta", () => {
    expect(
      mapearSolicitudListadoMid(
        { ...itemBase, Tipo: "BIENES_SERVICIOS", TipoBienServicioId: 8215 },
        {},
      ).tipoCotizacion,
    ).toBe("BIEN_Y_SERVICIO");

    expect(
      mapearSolicitudListadoMid(
        { ...itemBase, Tipo: null, TipoBienServicioId: 8214 },
        catalogos,
      ).tipoCotizacion,
    ).toBe("SERVICIO");

    expect(
      mapearSolicitudListadoMid(
        { ...itemBase, Tipo: null, TipoBienServicioId: null },
        catalogos,
      ).tipoCotizacion,
    ).toBe("SIN_CLASIFICAR");
  });

  it("muestra el número de solicitud cuando existe y usa fallbacks de catálogo", () => {
    const solicitud = mapearSolicitudListadoMid(
      {
        ...itemBase,
        NumeroSolicitud: "SOL-2026-0042",
        UnidadEjecutoraId: 999,
        DependenciaSolicitanteId: null,
        FechaApertura: null,
        FechaCierre: null,
        SolicitudId: 0,
      },
      catalogos,
    );

    expect(solicitud.numeroSolicitud).toBe("SOL-2026-0042");
    expect(solicitud.unidadEjecutora).toBe("999");
    expect(solicitud.dependencia).toBe("");
    expect(solicitud.apertura).toBeNull();
    expect(solicitud.cierre).toBeNull();
    expect(solicitud.mid).toBeUndefined();
  });
});
