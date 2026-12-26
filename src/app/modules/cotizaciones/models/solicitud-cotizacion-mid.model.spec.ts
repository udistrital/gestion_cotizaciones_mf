import {
  ContextoPaso1Mid,
  construirActualizacionPaso1,
  construirCreacionPaso1,
} from "./solicitud-cotizacion-mid.model";

describe("cuerpos de solicitud en el MID", () => {
  const contexto = {
    usuarioId: 292829,
    unidadEjecutoraId: 8454,
    cruce: {
      necesidad: { vigencia: 2026, valor: "NEC-2026-00105" },
      solicitud: { titulo: "Renovación de licenciamiento" },
      caracteristicas: {
        objetivo: "Objetivo",
        requisitos: "Requisitos",
        observaciones: "Observaciones",
        plazoEjecucion: "15 días",
      },
      responsable: { ordenadorGastoId: 292829 },
    },
  } as unknown as ContextoPaso1Mid;

  it("el POST de creación envía el número de la necesidad recibido de SICAPITAL", () => {
    expect(construirCreacionPaso1(contexto).NumeroNecesidad).toBe(
      "NEC-2026-00105",
    );
  });

  it("el PUT de actualización conserva el número de la necesidad recibido de SICAPITAL", () => {
    expect(construirActualizacionPaso1(contexto).NumeroNecesidad).toBe(
      "NEC-2026-00105",
    );
  });
});
