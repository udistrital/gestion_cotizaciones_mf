import { environment } from "src/environments/environment";
import { accionesSolicitudPorRoles } from "./acciones-por-rol-y-estado.const";

describe("acción declarar-desierta", () => {
  const solicitantes = [environment.ROL.JEFE_DEPENDENCIA, environment.ROL.ORDENADOR_DEL_GASTO];

  it("solo se ofrece al JD u OG en una solicitud en evaluación", () => {
    for (const rol of solicitantes) {
      expect(accionesSolicitudPorRoles([rol], "en-evaluacion")).toContain("declarar-desierta");
      for (const estado of ["borrador", "enviada-proveedores", "desierta", "cancelada"] as const) {
        expect(accionesSolicitudPorRoles([rol], estado)).not.toContain("declarar-desierta");
      }
    }
  });

  it("permite cancelar en evaluación (#34)", () => {
    for (const rol of solicitantes) {
      expect(accionesSolicitudPorRoles([rol], "en-evaluacion")).toContain("cancelar");
    }
  });
});
