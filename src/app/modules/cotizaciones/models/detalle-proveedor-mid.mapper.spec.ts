import { detalleProveedorDesdeMid, itemsConIdDeOferta } from "./detalle-proveedor-mid.mapper";
import type { SolicitudDetalleProveedor } from "./invitacion-proveedor.model";
import type { OfertaDetalleMid } from "./oferta-mid.model";
import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";

/** Detalle de la versión 40 de la solicitud 35, con dos ítems. */
const detalleMid = {
  Id: 40,
  SolicitudId: 35,
  VersionId: 40,
  Items: [
    { Id: 401, DetSolicitudCotizacionId: 1, Nombre: "Portátil" },
    { Id: 402, DetSolicitudCotizacionId: 2, Nombre: "Mouse" },
  ],
  Historial: [
    { Id: 1, EstadoHistId: 10, EstadoHist: "ENVIADA_PROV_COT", FechaCreacion: "2026-12-01T08:00:00-05:00" },
    { Id: 2, EstadoHistId: 11, EstadoHist: "ENVIADA_PROV_MOD_COT", FechaCreacion: "2026-12-12T09:00:00-05:00" },
  ],
} as unknown as SolicitudCotizacionDetalleData;

function solicitud(estado: SolicitudDetalleProveedor["estado"]): SolicitudDetalleProveedor {
  return {
    // mapearSolicitudDetalleMid identifica la solicitud por su versión.
    id: "40",
    estado,
    version: "v1.0",
    cierre: "20/12/2026",
    items: [
      { id: "401", tipo: "bien", nombre: "Portátil", descripcion: "", unidad: "Unidad", cantidad: 10 },
      { id: "402", tipo: "bien", nombre: "Mouse", descripcion: "", unidad: "Unidad", cantidad: 10 },
    ],
    documentos: null,
  } as unknown as SolicitudDetalleProveedor;
}

function oferta(codigo: string): OfertaDetalleMid {
  return {
    Id: 500,
    SolicitudId: 35,
    ProveedorId: 1001,
    InvitacionId: 7,
    Version: {
      Id: 600, Numero: 1, Vigente: true, AnteriorId: null,
      FechaEnvio: "2026-12-10T10:00:00-05:00", FechaVencimiento: "2027-01-31T00:00:00-05:00",
      Descripcion: null, InformacionEntrega: null, Descuentos: null, Observaciones: null,
      SoporteCotizacion: "6f1c0000-0000-4000-8000-000000000600", EstadoId: 1, EstadoCodigo: codigo,
    },
    Versiones: [{ Id: 600, Numero: 1, FechaEnvio: "2026-12-10T10:00:00-05:00", Vigente: true }],
    Items: [],
    Totales: { Subtotal: 100, Iva: 19, Total: 119 },
    Documentos: [],
  };
}

describe("detalle-proveedor-mid.mapper", () => {
  it("reidentifica los ítems con el DetSolicitudCotizacionId que usan las ofertas", () => {
    expect(itemsConIdDeOferta(solicitud("enviada-proveedores"), detalleMid).map((item) => item.id)).toEqual([
      "det-1",
      "det-2",
    ]);
  });

  it("sin oferta: la invitación queda por responder y la solicitud conserva el id de la versión", () => {
    const detalle = detalleProveedorDesdeMid({
      detalleMid,
      solicitud: solicitud("enviada-proveedores"),
      oferta: null,
    });
    expect(detalle.solicitud.id).toBe("40");
    expect(detalle.invitacion).toEqual({ id: "inv-40", solicitudId: "40", estado: "aplicando" });
    expect(detalle.yaRespondio).toBe(false);
    expect(detalle.adenda).toBeNull();
    expect(detalle.proveedor.nombre).toBe("Sin información");
  });

  it("con el borrador en el MID la invitación sigue por responder", () => {
    const detalle = detalleProveedorDesdeMid({
      detalleMid,
      solicitud: solicitud("enviada-proveedores"),
      oferta: oferta("APLICANDO_POST"),
    });
    expect(detalle.invitacion.estado).toBe("aplicando");
    expect(detalle.invitacion.respuestaVigente).toBeUndefined();
    expect(detalle.yaRespondio).toBe(false);
  });

  it("con la oferta enviada expone la respuesta vigente", () => {
    const detalle = detalleProveedorDesdeMid({
      detalleMid,
      solicitud: solicitud("enviada-proveedores"),
      oferta: oferta("OFERTA_ENVIADA_POST"),
    });
    expect(detalle.invitacion).toMatchObject({
      id: "7",
      solicitudId: "40",
      estado: "oferta-enviada",
      fechaRadicacion: "2026-12-10T10:00:00-05:00",
      respuestaVigente: { version: "v1", revision: 1, radicado: "OF-500", total: 119 },
    });
    expect(detalle.yaRespondio).toBe(true);
    expect(detalle.proveedor.id).toBe("1001");
  });

  it("con una modificación aprobada publica la adenda con la fecha del historial", () => {
    const detalle = detalleProveedorDesdeMid({
      detalleMid,
      solicitud: solicitud("enviada-con-modificaciones"),
      oferta: oferta("OFERTA_ENVIADA_POST"),
    });
    expect(detalle.adenda).toMatchObject({
      publicadaEl: expect.stringContaining("2026"),
      diferencias: { grupos: [], total: 0 },
    });
    expect(detalle.adenda?.itemsAnteriores.map((item) => item.id)).toEqual(["det-1", "det-2"]);
    expect(detalle.invitacion.adendaPublicada).toBe(detalle.adenda);
    // La respuesta no corresponde a la versión vigente: se puede actualizar.
    expect(detalle.invitacion.respuestaVigente?.versionSolicitud).not.toBe(detalle.solicitud.version);
  });

  describe("ajuste pendiente tras una modificación aprobada (12/12)", () => {
    function estadoCon(codigo: string, fechaEnvio: string, detalle = detalleMid): string {
      const base = oferta(codigo);
      return detalleProveedorDesdeMid({
        detalleMid: detalle,
        solicitud: solicitud("enviada-con-modificaciones"),
        oferta: { ...base, Version: { ...base.Version, FechaEnvio: fechaEnvio } },
      }).invitacion.estado;
    }

    it("una oferta enviada antes de la aprobación queda pendiente de ajuste", () => {
      expect(estadoCon("OFERTA_ENVIADA_POST", "2026-12-10T10:00:00-05:00")).toBe("pendiente-ajuste");
    });

    it("un ajuste confirmado antes de una nueva aprobación vuelve a quedar pendiente", () => {
      expect(estadoCon("AJUSTE_CONF_POST", "2026-12-11T10:00:00-05:00")).toBe("pendiente-ajuste");
    });

    it("un ajuste confirmado después de la aprobación se respeta", () => {
      expect(estadoCon("AJUSTE_CONF_POST", "2026-12-13T10:00:00-05:00")).toBe("ajuste-confirmado");
    });

    it("sin fecha de aprobación, la oferta enviada se trata como pendiente y el ajuste se respeta", () => {
      const sinHistorial = { ...detalleMid, Historial: [] } as SolicitudCotizacionDetalleData;
      expect(estadoCon("OFERTA_ENVIADA_POST", "2026-12-10T10:00:00-05:00", sinHistorial)).toBe("pendiente-ajuste");
      expect(estadoCon("AJUSTE_CONF_POST", "2026-12-13T10:00:00-05:00", sinHistorial)).toBe("ajuste-confirmado");
    });

    it("sin modificación aprobada la oferta enviada sigue como enviada", () => {
      const detalle = detalleProveedorDesdeMid({
        detalleMid,
        solicitud: solicitud("enviada-proveedores"),
        oferta: oferta("OFERTA_ENVIADA_POST"),
      });
      expect(detalle.invitacion.estado).toBe("oferta-enviada");
    });

    it("un borrador no se marca como pendiente de ajuste", () => {
      expect(estadoCon("APLICANDO_POST", "2026-12-10T10:00:00-05:00")).toBe("aplicando");
    });
  });
});
