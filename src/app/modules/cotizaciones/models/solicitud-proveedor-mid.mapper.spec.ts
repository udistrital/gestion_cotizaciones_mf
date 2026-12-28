import {
  ESTADOS_POSTULACION_PROVEEDOR,
  EstadoPostulacionProveedor,
  estadoPostulacionDesdeCodigo,
} from "src/app/core/constants/estados-solicitud.const";
import {
  CatalogosListadoProveedorMid,
  mapearInvitacionProveedorMid,
} from "./solicitud-proveedor-mid.mapper";
import { SolicitudCotizacionProveedorItem } from "./solicitud-cotizacion-mid.model";

const itemBase: SolicitudCotizacionProveedorItem = {
  Id: 15,
  SolicitudId: 10,
  InvitacionId: 7,
  ProveedorId: 500,
  NumeroSolicitud: "SOL-10",
  Vigencia: 2026,
  UnidadEjecutoraId: 8454,
  Titulo: "Equipos de red",
  FechaApertura: "2026-03-02",
  FechaCierre: "2026-03-23",
  DependenciaSolicitanteId: 77,
  TipoBienServicioId: 8213,
  Tipo: "BIENES_SERVICIOS",
  EstadoId: 8195,
  Estado: "ENVIADA_PROV_COT",
  EstadoPostulacionId: 8542,
  EstadoPostulacion: "OFERTA_ENVIADA_POST",
  FechaLimiteObservaciones: "2026-12-31T23:59:59-05:00",
};

describe("mapper del listado de solicitudes del proveedor", () => {
  it("mapea los 11 estados vigentes y sus alias históricos", () => {
    const casos: readonly [string, EstadoPostulacionProveedor][] = [
      ["APLICANDO_POST", "aplicando"],
      ["VENCIDA_POST", "vencida"],
      ["OFERTA_ENVIADA_POST", "oferta-enviada"],
      ["PEND_AJUSTE_POST", "pendiente-ajuste"],
      ["AJUSTE_CONF_POST", "ajuste-confirmado"],
      ["EN_EVALUACION_POST", "en-evaluacion"],
      ["NO_ADJUDICADA_POST", "no-adjudicada"],
      ["ADJUDICADA_POST", "adjudicada"],
      ["NO_ADJUDIC_CONF_POST", "no-adjudicada-confirmada"],
      ["ADJUDICADA_CONF_POST", "adjudicada-confirmada"],
      // Alias de lectura de códigos provisionales e históricos.
      ["BORRADOR", "aplicando"],
      ["SIN_AJUSTE_CONFIRMADO", "ajuste-confirmado"],
      ["ENVIADA", "oferta-enviada"],
      ["ACEPTADA", "adjudicada"],
    ];
    for (const [codigo, estado] of casos) {
      expect(estadoPostulacionDesdeCodigo(codigo)).toBe(estado);
      expect(
        ESTADOS_POSTULACION_PROVEEDOR[estado].etiqueta.length,
      ).toBeGreaterThan(0);
    }
    expect(estadoPostulacionDesdeCodigo("NUEVO")).toBe("desconocido");
  });

  it("proyecta la fila real a la bandeja con estados, catálogo y dependencia", () => {
    const catalogos: CatalogosListadoProveedorMid = {
      dependenciasPorId: new Map([[77, "Facultad de Ingeniería"]]),
      etiquetasPostulacionPorCodigo: new Map([
        ["OFERTA_ENVIADA_POST", "Oferta enviada al proceso"],
      ]),
    };
    const fila = mapearInvitacionProveedorMid(itemBase, catalogos);

    expect(fila.invitacion.id).toBe("INV-7");
    expect(fila.invitacion.solicitudId).toBe("15");
    expect(fila.invitacion.estado).toBe("oferta-enviada");
    expect(fila.invitacion.estadoCatalogo).toEqual({
      codigo: "OFERTA_ENVIADA_POST",
      etiqueta: "Oferta enviada al proceso",
    });
    expect(fila.proveedorId).toBe("500");
    expect(fila.solicitud).toMatchObject({
      id: "15",
      numeroSolicitud: "SOL-10",
      vigencia: 2026,
      titulo: "Equipos de red",
      apertura: "02/03/2026",
      cierre: "23/03/2026",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN_Y_SERVICIO",
      estado: "enviada-proveedores",
      fechaLimiteObservaciones: "2026-12-31T23:59:59-05:00",
      origenMid: true,
    });
  });

  it("usa un estado seguro cuando el código no se reconoce", () => {
    const fila = mapearInvitacionProveedorMid({
      ...itemBase,
      EstadoPostulacion: "DESCONOCIDO_NUEVO",
    });
    expect(fila.invitacion.estado).toBe("desconocido");
    expect(fila.invitacion.estadoCatalogo?.codigo).toBe("DESCONOCIDO_NUEVO");
  });
});
