import { firstValueFrom } from "rxjs";
import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import { DiferenciasSolicitudService } from "./diferencias-solicitud.service";
import {
  SolicitudesServiceMock,
} from "./solicitudes.service";

const JUSTIFICACION_MODIFICACION =
  "Se corrige la fecha de cierre para atender la observación técnica registrada por el Ordenador del Gasto.";
const JUSTIFICACION_DECISION =
  "Se revisó la solicitud y se mantiene el cumplimiento de los requisitos técnicos y presupuestales del proceso.";

describe("SolicitudesServiceMock · ciclo de estados actualizado", () => {
  const urlOriginal = window.location.href;

  function crearServicio(): SolicitudesServiceMock {
    return new SolicitudesServiceMock(new DiferenciasSolicitudService());
  }

  beforeEach(() => {
    window.history.replaceState({}, "", "/?mockRetardo=1");
  });

  afterEach(() => {
    window.history.replaceState({}, "", urlOriginal);
  });

  it("traduce cada estado relevante del catálogo en sus semillas", async () => {
    const servicio = crearServicio();
    const casos: readonly [string, EstadoSolicitud][] = [
      ["SOL-2026-0047", "borrador"],
      ["SOL-2026-0151", "enviada-proveedores"],
      ["SOL-2026-0044", "modificando-solicitud"],
      ["SOL-2026-0041", "en-revision-ordenador"],
      ["SOL-2026-0183", "modificacion-rechazada"],
      ["SOL-2026-0042", "enviada-con-modificaciones"],
      ["SOL-2026-0039", "en-evaluacion"],
      ["SOL-2026-0167", "aprobacion-ordenador"],
      ["SOL-2026-0161", "adjudicada"],
      ["SOL-2026-0015", "observaciones-adjudicacion"],
      ["SOL-2026-0163", "adjudicacion-confirmada"],
      ["SOL-2026-0021", "desierta"],
      ["SOL-2026-0005", "cancelada"],
    ];
    for (const [id, estado] of casos) {
      const detalle = await firstValueFrom(servicio.obtenerPorId(id));
      expect(detalle?.estado).toBe(estado);
    }
  });

  it("inicia y descarta una edición restringida restaurando el estado de origen", async () => {
    const servicio = crearServicio();
    const iniciada = await firstValueFrom(
      servicio.iniciarEdicionRestringida("SOL-2026-0044"),
    );
    expect(iniciada.estado).toBe("modificando-solicitud");
    expect(iniciada.estadoModificacionOrigen).toBe("enviada-proveedores");

    servicio.descartarEdicionRestringida("SOL-2026-0044");
    const restaurada = await firstValueFrom(
      servicio.obtenerPorId("SOL-2026-0044"),
    );
    expect(restaurada?.estado).toBe("enviada-proveedores");

    const rechazada = await firstValueFrom(
      servicio.iniciarEdicionRestringida("SOL-2026-0183"),
    );
    expect(rechazada.estado).toBe("modificando-solicitud");
    expect(rechazada.estadoModificacionOrigen).toBe("modificacion-rechazada");
    servicio.descartarEdicionRestringida("SOL-2026-0183");
    expect(
      (await firstValueFrom(servicio.obtenerPorId("SOL-2026-0183")))?.estado,
    ).toBe("modificacion-rechazada");
  });

  it("rechaza iniciar modificación desde un estado terminal", async () => {
    const servicio = crearServicio();
    await expect(
      firstValueFrom(servicio.iniciarEdicionRestringida("SOL-2026-0161")),
    ).rejects.toThrow("no permite iniciar una modificación");
  });

  it("permite corregir y reenviar tras un rechazo conservando la versión", async () => {
    const servicio = crearServicio();
    const id = "SOL-2026-0183";
    const original = await firstValueFrom(servicio.obtenerPorId(id));
    expect(original?.estado).toBe("modificacion-rechazada");

    const abierta = await firstValueFrom(
      servicio.iniciarEdicionRestringida(id),
    );
    expect(abierta.edicion).toBeDefined();
    const valores = {
      ...abierta.edicion!,
      datosGenerales: {
        ...abierta.edicion!.datosGenerales,
        fechaCierre: "2027-01-15",
      },
    };
    const guardado = await firstValueFrom(
      servicio.guardarEdicion(id, valores, "restringida", JUSTIFICACION_MODIFICACION),
    );
    expect(guardado.estado).toBe("en-revision-ordenador");

    const conPendiente = await firstValueFrom(servicio.obtenerPorId(id));
    const radicado = conPendiente?.modificacionPendiente?.radicado;
    expect(radicado).toBeTruthy();
    expect(conPendiente?.modificacionPendiente?.estadoAnterior).toBe(
      "modificacion-rechazada",
    );

    const rechazada = await firstValueFrom(
      servicio.registrarDecisionModificacion(radicado!, {
        resultado: "rechazada",
        justificacionHtml: JUSTIFICACION_DECISION,
        notificar: false,
      }),
    );
    expect(rechazada.estado).toBe("modificacion-rechazada");
    expect(rechazada.version).toBe(original?.version);
    expect(rechazada.items).toEqual(original?.items);

    const reabierta = await firstValueFrom(
      servicio.iniciarEdicionRestringida(id),
    );
    const valoresCorregidos = {
      ...reabierta.edicion!,
      datosGenerales: {
        ...reabierta.edicion!.datosGenerales,
        fechaCierre: "2027-01-20",
      },
    };
    const reenviada = await firstValueFrom(
      servicio.guardarEdicion(
        id,
        valoresCorregidos,
        "restringida",
        JUSTIFICACION_MODIFICACION,
      ),
    );
    expect(reenviada.estado).toBe("en-revision-ordenador");
    const conSegundaPendiente = await firstValueFrom(servicio.obtenerPorId(id));
    const segundoRadicado =
      conSegundaPendiente?.modificacionPendiente?.radicado;
    expect(segundoRadicado).not.toBe(radicado);

    const aprobada = await firstValueFrom(
      servicio.registrarDecisionModificacion(segundoRadicado!, {
        resultado: "aprobada",
        justificacionHtml: JUSTIFICACION_DECISION,
        notificar: false,
      }),
    );
    expect(aprobada.estado).toBe("enviada-con-modificaciones");
    expect(aprobada.version).not.toBe(original?.version);
    expect(aprobada.modificacionesResueltas?.length).toBe(3);
  });

  it("bloquea guardar una modificación sin estado origen permitido", async () => {
    const servicio = crearServicio();
    const detalle = await firstValueFrom(servicio.obtenerPorId("SOL-2026-0161"));
    await expect(
      firstValueFrom(
        servicio.guardarEdicion(
          "SOL-2026-0161",
          detalle!.edicion!,
          "restringida",
          JUSTIFICACION_MODIFICACION,
        ),
      ),
    ).rejects.toThrow("no permite solicitar una modificación");
  });

  it("envía la oferta desde evaluación y la valida como aprobada o rechazada", async () => {
    const datosEnvio = {
      invitacionId: "INV-0160",
      proveedorId: "prov-02",
      proveedorNombre: "Proveedor de prueba",
      valor: 1_000_000,
      justificacionHtml: JUSTIFICACION_DECISION,
      notificar: false,
    };

    const servicioAprobado = crearServicio();
    const enviada = await firstValueFrom(
      servicioAprobado.registrarEnvioDecision("SOL-2026-0160", datosEnvio),
    );
    expect(enviada.estado).toBe("aprobacion-ordenador");
    const aprobada = await firstValueFrom(
      servicioAprobado.registrarValidacionDecision("SOL-2026-0160", {
        resultado: "aprobada",
        justificacionHtml: JUSTIFICACION_DECISION,
        notificar: false,
      }),
    );
    expect(aprobada.estado).toBe("adjudicada");

    const servicioRechazado = crearServicio();
    await firstValueFrom(
      servicioRechazado.registrarEnvioDecision("SOL-2026-0160", datosEnvio),
    );
    const rechazada = await firstValueFrom(
      servicioRechazado.registrarValidacionDecision("SOL-2026-0160", {
        resultado: "rechazada",
        justificacionHtml: JUSTIFICACION_DECISION,
        notificar: false,
      }),
    );
    expect(rechazada.estado).toBe("desierta");
  });

  it("solo permite cancelar desde borrador", async () => {
    const servicio = crearServicio();
    const cancelada = await firstValueFrom(
      servicio.cancelarSolicitud(
        "SOL-2026-0047",
        "La necesidad fue replanteada antes de continuar con el proceso.",
      ),
    );
    expect(cancelada.estado).toBe("cancelada");

    await expect(
      firstValueFrom(
        servicio.cancelarSolicitud(
          "SOL-2026-0151",
          "La necesidad fue replanteada antes de continuar con el proceso.",
        ),
      ),
    ).rejects.toThrow("ya no se puede cancelar");
  });

  it("expone los 11 estados de postulación del proveedor y sus grupos en las invitaciones mock", async () => {
    const servicio = crearServicio();
    const resultado = await firstValueFrom(
      servicio.listarInvitacionesProveedor(
        { vigencia: "todas", grupo: "todas" },
        0,
        100,
      ),
    );
    const estados = new Set(
      resultado.invitaciones.map((fila) => fila.invitacion.estado),
    );
    expect([...estados].sort()).toEqual(
      [
        "adjudicada",
        "adjudicada-confirmada",
        "ajuste-confirmado",
        "borrador",
        "en-evaluacion",
        "no-adjudicada",
        "no-adjudicada-confirmada",
        "oferta-enviada",
        "pendiente-ajuste",
        "sin-ajuste-confirmado",
        "vencida",
      ].sort(),
    );

    const pendientes = await firstValueFrom(
      servicio.listarInvitacionesProveedor(
        { vigencia: "todas", grupo: "con-modificaciones" },
        0,
        100,
      ),
    );
    expect(pendientes.invitaciones.length).toBeGreaterThan(0);
    expect(
      pendientes.invitaciones.every(
        (fila) => fila.invitacion.estado === "pendiente-ajuste",
      ),
    ).toBe(true);
  });
});
