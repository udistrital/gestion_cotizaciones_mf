import {
  codigoMidDesdeEstado,
  codigoMidParaFiltro,
  estadoDesdeCodigoMid,
} from "./estado-solicitud-mid.mapper";

describe("estado-solicitud-mid.mapper", () => {
  it("traduce los cinco estados de #34 que existen en Parámetros", () => {
    expect(estadoDesdeCodigoMid("BORRADOR")).toBe("borrador");
    expect(estadoDesdeCodigoMid("PUBLICADA")).toBe("enviada-proveedores");
    expect(estadoDesdeCodigoMid("EN_EVALUACION")).toBe("en-evaluacion");
    expect(estadoDesdeCodigoMid(" desierta ")).toBe("desierta");
    expect(estadoDesdeCodigoMid("CANCELADA")).toBe("cancelada");
  });

  it("no traduce los códigos que no están en #34", () => {
    for (const codigo of ["ABIERTA", "CERRADA", "SELECCIONADA", "VALIDADA", "", null, undefined]) {
      expect(estadoDesdeCodigoMid(codigo)).toBeNull();
    }
  });

  it("no tiene código para los estados de #34 que faltan en Parámetros", () => {
    expect(codigoMidDesdeEstado("en-aprobacion")).toBeNull();
    expect(codigoMidDesdeEstado("enviada-con-modificaciones")).toBeNull();
    expect(codigoMidDesdeEstado("adjudicada")).toBeNull();
    expect(codigoMidDesdeEstado("enviada-proveedores")).toBe("PUBLICADA");
  });

  it("interpreta el valor del filtro de estado", () => {
    expect(codigoMidParaFiltro("")).toBeUndefined();
    expect(codigoMidParaFiltro(undefined)).toBeUndefined();
    expect(codigoMidParaFiltro("borrador")).toBe("BORRADOR");
    expect(codigoMidParaFiltro("PUBLICADA")).toBe("PUBLICADA");
    expect(codigoMidParaFiltro("ABIERTA")).toBeNull();
    expect(codigoMidParaFiltro("adjudicada")).toBeNull();
  });
});
