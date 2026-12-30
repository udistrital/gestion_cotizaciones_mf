import type { OfertaDetalleMid } from "./oferta-mid.model";
import {
  descuentoDesdeMid,
  detSolicitudDesdeItemId,
  estadoPostulacionDesdeMid,
  OfertaProveedorInvalidaError,
  ofertaRegistroDesdeRespuesta,
  prepararEnvioOferta,
  REQUISITO_SOPORTE_COTIZACION,
  respuestaDesdeOfertaMid,
} from "./oferta-proveedor-mid.mapper";
import type { RespuestaProveedor } from "./respuesta-proveedor.model";

function archivo(nombre: string): File {
  return new File(["contenido"], nombre, { type: "application/pdf" });
}

function respuesta(cambios: Partial<RespuestaProveedor> = {}): RespuestaProveedor {
  return {
    id: "RESP-1",
    solicitudId: "35",
    invitacionId: "inv-35",
    proveedorId: "900123",
    estado: "enviada",
    items: [
      { itemId: "det-1", valorUnitario: 2900000, iva: "19", nota: "Core i7, 16 GB" },
      { itemId: "det-2", valorUnitario: 650000, iva: "exento", nota: "Garantía 1 año" },
      { itemId: "det-3", valorUnitario: 80000, iva: "19", nota: "", eliminado: true },
    ],
    fechaVencimiento: "2027-01-31",
    descuentoPorcentaje: 5,
    condicionesComerciales: "Entrega en 10 días",
    modalidad: "individual",
    archivos: [
      { requisitoId: REQUISITO_SOPORTE_COTIZACION, archivo: archivo("cotizacion.pdf") },
      { requisitoId: "51", archivo: archivo("rut.pdf") },
      { requisitoId: "52", radicadoId: "gestor/camara", nombre: "camara.pdf" },
    ],
    notaAdicional: "<p>Precios <b>incluyen</b> transporte</p>",
    total: 0,
    version: "v1.0",
    revision: 1,
    versionSolicitudRespondida: "v1.0",
    versionesAnteriores: [],
    ...cambios,
  };
}

function oferta(cambios: Partial<OfertaDetalleMid> = {}): OfertaDetalleMid {
  return {
    Id: 500,
    SolicitudId: 35,
    ProveedorId: 1001,
    InvitacionId: 1,
    Version: {
      Id: 610,
      Numero: 2,
      Vigente: true,
      AnteriorId: 600,
      FechaEnvio: "2026-12-12T10:00:00-05:00",
      FechaVencimiento: "2027-01-31T00:00:00-05:00",
      Descripcion: null,
      InformacionEntrega: "Entrega en 10 días",
      Descuentos: "5",
      Observaciones: "Precios incluyen transporte",
      SoporteCotizacion: "6f1c0000-0000-4000-8000-000000000610",
      EstadoId: 9002,
      EstadoCodigo: "AJUSTE_CONF_POST",
    },
    Versiones: [
      { Id: 600, Numero: 1, FechaEnvio: "2026-12-10T10:00:00-05:00", Vigente: false },
      { Id: 610, Numero: 2, FechaEnvio: "2026-12-12T10:00:00-05:00", Vigente: true },
    ],
    Items: [
      {
        Id: 711, DetCotizacionId: 711, DetSolicitudCotizacionId: 1, Nombre: "Portátil", Descripcion: "",
        Cantidad: 10, UnidadMedidaId: 1, ValorUnitario: 2900000, Iva: 0.19, FichaTecnica: "Core i7, 16 GB",
        Cotizado: true, Subtotal: 29000000, ValorIva: 5510000, Total: 34510000,
      },
      {
        Id: 0, DetCotizacionId: 0, DetSolicitudCotizacionId: 3, Nombre: "Instalación", Descripcion: "",
        Cantidad: 1, UnidadMedidaId: 1, ValorUnitario: null, Iva: 0, FichaTecnica: "",
        Cotizado: false, Subtotal: 0, ValorIva: 0, Total: 0,
      },
    ],
    Totales: { Subtotal: 29000000, Iva: 5510000, Total: 34510000 },
    Documentos: [
      {
        Id: 31, DocumentoRequeridoId: 51, Descripcion: "RUT", Obligatorio: true, DocumentoId: 71,
        TipoDocumentoId: 4, Nombre: "rut.pdf", Enlace: "gestor/rut", FechaCreacion: "2026-12-10T10:00:00-05:00",
      },
    ],
    ...cambios,
  };
}

describe("oferta-proveedor-mid.mapper", () => {
  describe("prepararEnvioOferta", () => {
    it("devuelve solo los archivos nuevos por cargar", () => {
      const porCargar = prepararEnvioOferta(respuesta());
      expect(porCargar.map((p) => [p.requisitoId, p.archivo.name])).toEqual([
        [REQUISITO_SOPORTE_COTIZACION, "cotizacion.pdf"],
        ["51", "rut.pdf"],
      ]);
    });

    it("rechaza lo que el MID rechazaría, antes de cargar archivos", () => {
      const casos: [Partial<RespuestaProveedor>, RegExp][] = [
        [{ fechaVencimiento: "" }, /fecha de vencimiento/],
        [{ items: [{ itemId: "det-1", valorUnitario: null, iva: "19", nota: "x" }] }, /al menos un ítem/],
        [{ items: [{ itemId: "item-mock-1", valorUnitario: 10, iva: "19", nota: "x" }] }, /no corresponden a la solicitud/],
        [{ archivos: [{ requisitoId: "51", archivo: archivo("rut.pdf") }] }, /soporte de la cotización/],
        [
          {
            archivos: [
              { requisitoId: REQUISITO_SOPORTE_COTIZACION, archivo: archivo("c.pdf") },
              { requisitoId: "doc-rut", archivo: archivo("rut.pdf") },
            ],
          },
          /no corresponden a los requeridos/,
        ],
        [
          {
            archivos: [
              { requisitoId: REQUISITO_SOPORTE_COTIZACION, archivo: archivo("c.pdf") },
              { requisitoId: "51", archivo: archivo("a.pdf") },
              { requisitoId: "51", archivo: archivo("b.pdf") },
            ],
          },
          /un solo archivo/,
        ],
      ];
      for (const [cambios, mensaje] of casos) {
        expect(() => prepararEnvioOferta(respuesta(cambios))).toThrow(OfertaProveedorInvalidaError);
        expect(() => prepararEnvioOferta(respuesta(cambios))).toThrow(mensaje);
      }
    });

    it("exige la ficha técnica de cada ítem cotizado y nombra los que faltan", () => {
      const sinFicha = respuesta({
        items: [
          { itemId: "det-1", valorUnitario: 10, iva: "19", nota: "  " },
          { itemId: "det-2", valorUnitario: 10, iva: "19", nota: "ok" },
        ],
      });
      expect(() => prepararEnvioOferta(sinFicha, new Map([["det-1", "Portátil"]]))).toThrow(
        "Describa la ficha técnica (nota) de cada ítem cotizado. Falta en: Portátil.",
      );
    });
  });

  it("arma el cuerpo del registro con las referencias resueltas", () => {
    const cuerpo = ofertaRegistroDesdeRespuesta(respuesta(), {
      soporteUuid: "6f1c0000-0000-4000-8000-000000000001",
      documentos: new Map([
        ["51", { enlace: "gestor/rut", nombre: "rut.pdf" }],
        ["52", { enlace: "gestor/camara" }],
      ]),
    });
    expect(cuerpo).toEqual({
      FechaVencimiento: "2027-01-31",
      Descripcion: null,
      InformacionEntrega: "Entrega en 10 días",
      Descuentos: "5",
      Observaciones: "Precios incluyen transporte",
      SoporteCotizacion: "6f1c0000-0000-4000-8000-000000000001",
      // El ítem suprimido por la modificación no se cotiza.
      Items: [
        { DetSolicitudCotizacionId: 1, ValorUnitario: 2900000, Iva: 0.19, FichaTecnica: "Core i7, 16 GB" },
        { DetSolicitudCotizacionId: 2, ValorUnitario: 650000, Iva: 0, FichaTecnica: "Garantía 1 año" },
      ],
      Documentos: [
        { DocumentoRequeridoId: 51, Enlace: "gestor/rut", Nombre: "rut.pdf" },
        { DocumentoRequeridoId: 52, Enlace: "gestor/camara" },
      ],
    });
  });

  it("convierte la oferta del MID en la respuesta del proveedor", () => {
    const resultado = respuestaDesdeOfertaMid(oferta(), {
      solicitudId: "35",
      proveedorId: "900123",
      versionSolicitud: "v1.0",
      totalesVersiones: new Map([[600, 46767000]]),
    });
    expect(resultado).toMatchObject({
      id: "500",
      solicitudId: "35",
      invitacionId: "1",
      estado: "enviada",
      fechaVencimiento: "2027-01-31",
      descuentoPorcentaje: 5,
      condicionesComerciales: "Entrega en 10 días",
      notaAdicional: "Precios incluyen transporte",
      total: 34510000,
      version: "v2",
      revision: 2,
      radicado: "OF-500",
      fechaRadicacion: "2026-12-12T10:00:00-05:00",
    });
    // Solo los ítems cotizados, con el id de la oferta (det-{n}).
    expect(resultado.items).toEqual([{ itemId: "det-1", valorUnitario: 2900000, iva: "19", nota: "Core i7, 16 GB" }]);
    // Los archivos quedan como radicados reutilizables: UUID del soporte y enlace del documento.
    expect(resultado.archivos).toEqual([
      { requisitoId: REQUISITO_SOPORTE_COTIZACION, radicadoId: "6f1c0000-0000-4000-8000-000000000610", nombre: "Soporte de la cotización" },
      { requisitoId: "51", radicadoId: "gestor/rut", nombre: "rut.pdf" },
    ]);
    expect(resultado.versionesAnteriores).toEqual([
      expect.objectContaining({ version: "v1", revision: 1, total: 46767000, fecha: "2026-12-10T10:00:00-05:00" }),
    ]);
  });

  it("marca como borrador la oferta que no se ha enviado", () => {
    const borrador = oferta({ Version: { ...oferta().Version, EstadoCodigo: "APLICANDO_POST" } });
    const resultado = respuestaDesdeOfertaMid(borrador, {
      solicitudId: "35",
      proveedorId: "900123",
      versionSolicitud: "v1.0",
      totalesVersiones: new Map(),
    });
    expect(resultado.estado).toBe("borrador");
    expect(resultado.radicado).toBeUndefined();
    expect(resultado.fechaRadicacion).toBeUndefined();
  });

  it("traduce el estado de la postulación", () => {
    const conCodigo = (codigo?: string) =>
      estadoPostulacionDesdeMid({ Version: { ...oferta().Version, EstadoCodigo: codigo } });
    expect(estadoPostulacionDesdeMid(null)).toBe("aplicando");
    expect(conCodigo("APLICANDO_POST")).toBe("aplicando");
    expect(conCodigo("OFERTA_ENVIADA_POST")).toBe("oferta-enviada");
    expect(conCodigo("AJUSTE_CONF_POST")).toBe("ajuste-confirmado");
    expect(conCodigo("PEND_AJUSTE_POST")).toBe("pendiente-ajuste");
    expect(conCodigo("ADJUDICADA_CONF_POST")).toBe("adjudicada-confirmada");
    expect(conCodigo("NO_ADJUDICADA_POST")).toBe("no-adjudicada");
    expect(conCodigo("VENCIDA_POST")).toBe("vencida");
    expect(conCodigo("OTRO_POST")).toBe("desconocido");
    // Ofertas anteriores al catálogo: el MID las trata como enviadas.
    expect(conCodigo(undefined)).toBe("oferta-enviada");
  });

  it("interpreta ids de ítem y descuentos", () => {
    expect(detSolicitudDesdeItemId("det-12")).toBe(12);
    expect(detSolicitudDesdeItemId("12")).toBeNull();
    expect(detSolicitudDesdeItemId("det-0")).toBeNull();
    expect(descuentoDesdeMid("5")).toBe(5);
    expect(descuentoDesdeMid("2,5 %")).toBe(2.5);
    expect(descuentoDesdeMid("10% por pronto pago")).toBeNull();
    expect(descuentoDesdeMid(null)).toBeNull();
  });
});
