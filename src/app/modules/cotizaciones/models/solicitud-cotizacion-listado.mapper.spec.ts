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
  Estado: "BORRADOR_COT",
};

const catalogos: CatalogosListadoMid = {
  unidadesPorId: new Map([[8454, "Rectoría"]]),
  dependenciasPorId: new Map([[10, "Facultad de Ingeniería"]]),
  estadosPorId: new Map([
    [8194, { codigo: "BORRADOR_COT", nombre: "Borrador" }],
    [8195, { codigo: "ENVIADA_PROV_COT", nombre: "Enviada a proveedores" }],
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
      estadoCatalogo: { codigo: "BORRADOR_COT", etiqueta: "Borrador" },
      mid: { versionId: 15, solicitudId: 10 },
    });
  });

  it("muestra la versión vigente y la cantidad de versiones informadas por el MID", () => {
    const solicitud = mapearSolicitudListadoMid(
      { ...itemBase, NumeroVersion: 2, CantidadVersiones: 3 },
      catalogos,
    );
    expect(solicitud.version).toBe("v2.0");
    expect(solicitud.totalVersiones).toBe(3);
  });

  it("mapea los 13 códigos canónicos del catálogo EST_SOL_COT", () => {
    const casos: [string, string][] = [
      ["BORRADOR_COT", "borrador"],
      ["ENVIADA_PROV_COT", "enviada-proveedores"],
      ["MODIFICANDO_SOL_COT", "modificando-solicitud"],
      ["EN_REVISION_ORD_COT", "en-revision-ordenador"],
      ["MODIF_RECHAZADA_COT", "modificacion-rechazada"],
      ["ENVIADA_PROV_MOD_COT", "enviada-con-modificaciones"],
      ["EN_EVALUACION_COT", "en-evaluacion"],
      ["APROBACION_ORD_COT", "aprobacion-ordenador"],
      ["ADJUDICADA_COT", "adjudicada"],
      ["OBS_ADJUDICACION_COT", "observaciones-adjudicacion"],
      ["ADJUDICADA_CONF_COT", "adjudicacion-confirmada"],
      ["DESIERTA_COT", "desierta"],
      ["CANCELADA_COT", "cancelada"],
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

  it("admite alias históricos solo como compatibilidad de lectura", () => {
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
      expect(solicitud.estadoCatalogo?.codigo).toBe(codigo);
    }
  });

  it("conserva la etiqueta real del catálogo y deja los códigos nuevos fuera del fallback", () => {
    const solicitud = mapearSolicitudListadoMid(
      { ...itemBase, EstadoId: 8195, Estado: "ENVIADA_PROV_COT" },
      {
        ...catalogos,
        estadosPorId: new Map([
          [8195, { codigo: "ENVIADA_PROV_COT", nombre: "Enviada a proveedores" }],
        ]),
      },
    );
    expect(solicitud.estado).toBe("enviada-proveedores");
    expect(solicitud.estadoCatalogo).toEqual({
      codigo: "ENVIADA_PROV_COT",
      etiqueta: "Enviada a proveedores",
    });

    const desconocido = mapearSolicitudListadoMid(
      { ...itemBase, EstadoId: 999, Estado: "NUEVO_ESTADO" },
      {},
    );
    expect(desconocido.estado).toBe("desconocido");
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
