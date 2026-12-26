import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  EstadoSolicitud,
  MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION,
  MATRIZ_SOLICITUD_PERMITE_RESPUESTA,
} from "src/app/core/constants/estados-solicitud.const";
import { RolService } from "./rol.service";
import { PermisosSolicitudService } from "./permisos-solicitud.service";

describe("PermisosSolicitudService · catálogo EST_SOL_COT actualizado", () => {
  const rolValor = environment.ROL.JEFE_DEPENDENCIA;
  let servicio: PermisosSolicitudService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PermisosSolicitudService,
        {
          provide: RolService,
          useValue: {
            estaCargado: () => true,
            roles: () => [rolValor],
            tieneRol: (rol: string) => rol === rolValor,
            tieneAlgunRol: (roles: readonly string[]) => roles.includes(rolValor),
          },
        },
      ],
    });
    servicio = TestBed.inject(PermisosSolicitudService);
  });

  it("deriva las acciones de los 13 estados y del estado seguro desconocido", () => {
    const esperadas: [EstadoSolicitud, readonly string[]][] = [
      ["borrador", ["ver-detalle", "modificar", "cancelar"]],
      ["enviada-proveedores", ["ver-detalle", "modificar", "foro", "oferentes"]],
      [
        "modificando-solicitud",
        ["ver-detalle", "modificar", "foro", "oferentes"],
      ],
      ["en-revision-ordenador", ["ver-detalle", "foro", "oferentes"]],
      [
        "modificacion-rechazada",
        ["ver-detalle", "modificar", "foro", "oferentes"],
      ],
      [
        "enviada-con-modificaciones",
        ["ver-detalle", "modificar", "foro", "oferentes"],
      ],
      ["en-evaluacion", ["ver-detalle", "foro", "oferentes"]],
      ["aprobacion-ordenador", ["ver-detalle", "foro", "oferentes"]],
      ["adjudicada", ["ver-detalle", "foro", "oferentes"]],
      ["observaciones-adjudicacion", ["ver-detalle", "foro", "oferentes"]],
      // El foro se cierra con el cierre definitivo de la solicitud.
      ["adjudicacion-confirmada", ["ver-detalle", "oferentes"]],
      ["desierta", ["ver-detalle"]],
      ["cancelada", ["ver-detalle"]],
      ["desconocido", ["ver-detalle"]],
    ];

    for (const [estado, acciones] of esperadas) {
      expect(servicio.accionesPermitidas({ estado })).toEqual(acciones);
      expect(servicio.puede("cancelar", { estado })).toBe(estado === "borrador");
    }
  });

  it("etiqueta y enruta la edición restringida sin confundir rechazo y corrección", () => {
    expect(
      servicio.etiquetaAccion("modificar", { estado: "modificando-solicitud" }),
    ).toBe("Continuar modificación");
    expect(
      servicio.etiquetaAccion("modificar", { estado: "modificacion-rechazada" }),
    ).toBe("Corregir modificación");
    expect(
      servicio.rutaAccion("modificar", { estado: "modificacion-rechazada" }),
    ).toBe("cotizaciones/solicitudes/:id/solicitar-modificacion");
  });

  it("mantiene ejes independientes y reglas de consulta para adjudicación", () => {
    expect(servicio.puedeVerDecision({ estado: "observaciones-adjudicacion" })).toBe(
      true,
    );
    expect(servicio.puedeVerDecision({ estado: "adjudicacion-confirmada" })).toBe(
      true,
    );
    expect(servicio.puedeAccederComparador({ estado: "desierta" })).toBe(true);
    expect(servicio.puedeAccederComparador({ estado: "borrador" })).toBe(false);
    expect(servicio.puedeAccederComparador({ estado: "desconocido" })).toBe(
      false,
    );
  });

  it("permite respuestas y actualizaciones solo en los estados definidos", () => {
    expect(MATRIZ_SOLICITUD_PERMITE_RESPUESTA["modificando-solicitud"]).toBe(true);
    expect(MATRIZ_SOLICITUD_PERMITE_RESPUESTA["modificacion-rechazada"]).toBe(
      true,
    );
    expect(MATRIZ_SOLICITUD_PERMITE_RESPUESTA["en-revision-ordenador"]).toBe(
      false,
    );
    expect(MATRIZ_SOLICITUD_PERMITE_RESPUESTA["aprobacion-ordenador"]).toBe(
      false,
    );
    expect(MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION["en-evaluacion"]).toBe(true);
    expect(MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION["observaciones-adjudicacion"]).toBe(
      false,
    );
    expect(MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION.desconocido).toBe(false);
  });
});
