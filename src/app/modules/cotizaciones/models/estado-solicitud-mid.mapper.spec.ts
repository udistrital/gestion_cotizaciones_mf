import { ESTADOS_SOLICITUD_LISTA } from "src/app/core/constants/estados-solicitud.const";
import {
  codigoMidDesdeEstado,
  codigoMidParaFiltro,
  ESTADO_POR_CODIGO_MID,
  estadoDesdeCodigoMid,
} from "./estado-solicitud-mid.mapper";

describe("estado-solicitud-mid.mapper", () => {
  it("traduce los estados de la máquina de estados", () => {
    expect(estadoDesdeCodigoMid("BORRADOR_COT")).toBe("borrador");
    expect(estadoDesdeCodigoMid("ENVIADA_PROV_COT")).toBe("enviada-proveedores");
    expect(estadoDesdeCodigoMid("EN_REVISION_ORD_COT")).toBe("en-revision-ordenador");
    expect(estadoDesdeCodigoMid("ENVIADA_PROV_MOD_COT")).toBe("enviada-con-modificaciones");
    expect(estadoDesdeCodigoMid("APROBACION_ORD_COT")).toBe("aprobacion-ordenador");
    expect(estadoDesdeCodigoMid(" desierta_cot ")).toBe("desierta");
    expect(estadoDesdeCodigoMid("CANCELADA_COT")).toBe("cancelada");
  });

  it("cubre todos los estados del MF, uno a uno", () => {
    const estados = Object.values(ESTADO_POR_CODIGO_MID);
    expect(new Set(estados).size).toBe(estados.length);
    // `desconocido` es el estado seguro del MF: no existe en Parámetros.
    for (const estado of ESTADOS_SOLICITUD_LISTA.filter((e) => e !== "desconocido")) {
      expect(codigoMidDesdeEstado(estado)).not.toBeNull();
    }
    expect(codigoMidDesdeEstado("desconocido")).toBeNull();
  });

  it("no traduce códigos que no están en la máquina de estados", () => {
    for (const codigo of ["PUBLICADA", "BORRADOR", "ABIERTA", "CERRADA", "SELECCIONADA", "VALIDADA", "", null, undefined]) {
      expect(estadoDesdeCodigoMid(codigo)).toBeNull();
    }
  });

  it("interpreta el valor del filtro de estado", () => {
    expect(codigoMidParaFiltro("")).toBeUndefined();
    expect(codigoMidParaFiltro(undefined)).toBeUndefined();
    expect(codigoMidParaFiltro("borrador")).toBe("BORRADOR_COT");
    expect(codigoMidParaFiltro("adjudicada")).toBe("ADJUDICADA_COT");
    expect(codigoMidParaFiltro("ENVIADA_PROV_COT")).toBe("ENVIADA_PROV_COT");
    expect(codigoMidParaFiltro("ABIERTA")).toBeNull();
  });
});
