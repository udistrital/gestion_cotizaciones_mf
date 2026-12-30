import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";
import {
  actividadesDesdeDetalleMid,
  anexosDesdeDetalleMid,
  documentosRequeridosDesdeDetalleMid,
  itemsDesdeDetalleMid,
  parametrosPagoDesdeDetalleMid,
  resumenProveedoresDesdeDetalleMid,
} from "./revision-persistida.util";

function detalleBase(
  parcial: Partial<SolicitudCotizacionDetalleData> = {},
): SolicitudCotizacionDetalleData {
  return {
    Id: 7,
    SolicitudId: 10,
    VersionId: 7,
    EstadoId: 8194,
    Estado: "BORRADOR_COT",
    ...parcial,
  };
}

describe("revision-persistida.util", () => {
  it("mapea ítems persistidos conservando tipo, unidad y cantidad", () => {
    const items = itemsDesdeDetalleMid(
      detalleBase({
        Items: [
          {
            Id: 1,
            DetSolicitudCotizacionId: 1,
            Nombre: "Licencia anual",
            Descripcion: "Licenciamiento académico",
            TipoBienServicioId: 8214,
            Tipo: "SERVICIO",
            UnidadMedidaId: 8511,
            UnidadMedidaNombre: "UNIDAD",
            Cantidad: 3,
            Activo: true,
          },
          {
            Id: 2,
            DetSolicitudCotizacionId: 2,
            Nombre: "Servidor",
            Descripcion: "Rack 2U",
            TipoBienServicioId: 8213,
            Tipo: "BIEN",
            UnidadMedidaId: 8511,
            UnidadMedidaNombre: "UNIDAD",
            Cantidad: 1.5,
            Activo: true,
          },
        ],
      }),
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual(
      expect.objectContaining({
        id: "1",
        tipo: "servicio",
        nombre: "Licencia anual",
        unidad: "UNIDAD",
        unidadId: 8511,
        cantidad: 3,
      }),
    );
    expect(items[1].tipo).toBe("bien");
  });

  it("normaliza los porcentajes de pago de fracción a base 100", () => {
    const pagos = parametrosPagoDesdeDetalleMid(
      detalleBase({
        FormasPago: [
          {
            Id: 20,
            TipoFormaPagoId: 8211,
            TipoFormaPago: "CONTRAENTREGA",
            Condicion: "Acta de recibo final",
            PorcentajePago: 1,
            Activo: true,
          },
          {
            Id: 21,
            TipoFormaPagoId: 8212,
            TipoFormaPago: "PAGOS_PARCIALES",
            Condicion: "Anticipo",
            PorcentajePago: 0.4,
            Activo: true,
          },
        ],
      }),
    );
    expect(pagos[0]).toEqual(
      expect.objectContaining({ idRemoto: 20, porcentaje: 100 }),
    );
    expect(pagos[1].porcentaje).toBeCloseTo(40);
  });

  it("mapea actividades CIIU y filtra anexos informativos", () => {
    const actividades = actividadesDesdeDetalleMid(
      detalleBase({
        ActividadesEconomicas: [
          {
            Id: 30,
            ActividadEconomicaId: 6201,
            Codigo: "6201",
            Nombre: "Desarrollo de sistemas",
            Activo: true,
          },
        ],
      }),
    );
    expect(actividades[0]).toEqual(
      expect.objectContaining({
        parametroId: 6201,
        codigo: "6201",
        descripcion: "Desarrollo de sistemas",
        idRemoto: 30,
      }),
    );

    const anexos = anexosDesdeDetalleMid(
      detalleBase({
        Documentos: [
          {
            Id: 1,
            DocumentoId: 501,
            Nombre: "Estudio.pdf",
            TipoDocumentoId: 8467,
            TipoDocumento: "DOC_INFOR",
            FechaCreacion: "2026-12-20T10:00:00-05:00",
          },
          {
            Id: 2,
            DocumentoId: 502,
            Nombre: "Requerido.pdf",
            TipoDocumentoId: 8468,
            TipoDocumento: "DOC_REQ",
          },
        ],
      }),
    );
    expect(anexos).toHaveLength(1);
    expect(anexos[0].nombre).toBe("Estudio.pdf");
    expect(anexos[0].documentoId).toBe(501);
  });

  it("mapea la matriz documental persistida y el resumen de cabecera", () => {
    const documentos = documentosRequeridosDesdeDetalleMid(
      detalleBase({
        DocumentosRequeridos: [
          {
            Id: 15,
            TipoDocumentoId: 8468,
            TipoDocumento: "DOC_REQ",
            TipoDocumentoNombre: "Documentación requerida",
            Descripcion: "Certificado bancario",
            Obligatorio: true,
            Activo: true,
          },
        ],
      }),
    );
    expect(documentos[0]).toEqual(
      expect.objectContaining({
        documentoId: 15,
        nombre: "Documentación requerida",
        clasificacion: "obligatorio",
        instruccion: "Certificado bancario",
        fijo: false,
      }),
    );

    const resumen = resumenProveedoresDesdeDetalleMid(
      detalleBase({
        Vigencia: 2026,
        NumeroNecesidad: 105,
        Titulo: "Renovación de licencias",
        Objetivo: "Objeto persistido",
        UnidadEjecutoraNombre: "Rectoría",
        ResponsableTerceroNombre: "Ana Solicitante",
        OrdenadorGastoNombre: "Ordenador del gasto",
        FechaApertura: "2026-12-01",
        FechaCierre: "2026-12-31",
      }),
      "Dependencia solicitante",
      "servicios",
    );
    expect(resumen).toEqual(
      expect.objectContaining({
        objeto: "Objeto persistido",
        numeroCotizacion: "NEC-2026-00105",
        vigencia: "2026",
        unidadEjecutora: "Rectoría",
        responsable: "Ana Solicitante",
        dependenciaSolicitante: "Dependencia solicitante",
        ordenadorGasto: "Ordenador del gasto",
        tipoNecesidad: "servicios",
      }),
    );
  });
});
