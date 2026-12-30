import { environment } from "src/environments/environment";
import { ESTADOS_SOLICITUD_LISTA } from "./estados-solicitud.const";
import { accionesSolicitudPorRoles } from "./acciones-por-rol-y-estado.const";

describe("acciones de cambio de estado (máquina de estados del 16/12/2026)", () => {
  const JD = environment.ROL.JEFE_DEPENDENCIA;
  const OG = environment.ROL.ORDENADOR_DEL_GASTO;

  it("solo se cancela en borrador", () => {
    for (const rol of [JD, OG]) {
      expect(accionesSolicitudPorRoles([rol], "borrador")).toContain("cancelar");
    }
    for (const estado of ESTADOS_SOLICITUD_LISTA.filter((e) => e !== "borrador")) {
      expect(accionesSolicitudPorRoles([JD, OG], estado)).not.toContain("cancelar");
    }
  });

  it("ningún rol declara desierta: la hace un job", () => {
    for (const estado of ESTADOS_SOLICITUD_LISTA) {
      expect(accionesSolicitudPorRoles([JD, OG], estado) as readonly string[]).not.toContain(
        "declarar-desierta",
      );
    }
  });

  it("todos los estados permiten ver el detalle", () => {
    for (const estado of ESTADOS_SOLICITUD_LISTA) {
      expect(accionesSolicitudPorRoles([JD], estado)).toContain("ver-detalle");
    }
  });
});
