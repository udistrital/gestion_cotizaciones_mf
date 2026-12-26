import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  ESTADOS_SOLICITUD_LISTA,
  EstadoSolicitud,
} from "src/app/core/constants/estados-solicitud.const";
import { RolService } from "src/app/core/services/rol.service";
import { ReglasEdicionSolicitudService } from "./reglas-edicion-solicitud.service";

describe("ReglasEdicionSolicitudService · estados de modificación", () => {
  const rolValor = environment.ROL.JEFE_DEPENDENCIA;
  let servicio: ReglasEdicionSolicitudService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ReglasEdicionSolicitudService,
        {
          provide: RolService,
          useValue: {
            estaCargado: () => true,
            tieneRol: (rol: string) => rol === rolValor,
          },
        },
      ],
    });
    servicio = TestBed.inject(ReglasEdicionSolicitudService);
  });

  it("habilita edición completa solo en borrador y restringida en los estados de modificación", () => {
    const restringidos: readonly EstadoSolicitud[] = [
      "enviada-proveedores",
      "modificando-solicitud",
      "modificacion-rechazada",
      "enviada-con-modificaciones",
    ];
    for (const estado of ESTADOS_SOLICITUD_LISTA) {
      const esperado =
        estado === "borrador"
          ? "completa"
          : restringidos.includes(estado)
            ? "restringida"
            : null;
      expect(servicio.modoEdicion(estado)).toBe(esperado);
    }
  });

  it("distingue el motivo de revisión de modificación del de aprobación final", () => {
    const revision = servicio.motivoBloqueo("en-revision-ordenador");
    const aprobacion = servicio.motivoBloqueo("aprobacion-ordenador");
    expect(revision).toContain("revisión del Ordenador");
    expect(revision).not.toContain("oferta seleccionada");
    expect(aprobacion).toContain("oferta seleccionada");
    expect(servicio.motivoBloqueo("observaciones-adjudicacion")).toContain(
      "consulta",
    );
    expect(servicio.motivoBloqueo("adjudicacion-confirmada")).toContain(
      "confirmada",
    );
    expect(servicio.motivoBloqueo("desconocido")).toContain("solo consulta");
  });
});
