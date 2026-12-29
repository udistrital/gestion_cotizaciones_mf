import { firstValueFrom, of, throwError } from "rxjs";
import { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";
import type { DetalleInvitacionProveedor } from "../models/invitacion-proveedor.model";
import { SUBSANACIONES_MOCK } from "../models/subsanacion.model";
import { DocumentosRequeridosService } from "./documentos-requeridos.service";
import type { DocumentoRequeridoRemoto } from "./documentos-requeridos.service";
import { DiferenciasSolicitudService } from "./diferencias-solicitud.service";
import { RespuestaProveedorServiceMock } from "./respuesta-proveedor.service";
import { SubsanacionServiceMock } from "./subsanacion.service";
import {
  SolicitudesServiceMock,
} from "./solicitudes.service";

const JUSTIFICACION_MODIFICACION =
  "Se corrige la fecha de cierre para atender la observación técnica registrada por el Ordenador del Gasto.";
const JUSTIFICACION_DECISION =
  "Se revisó la solicitud y se mantiene el cumplimiento de los requisitos técnicos y presupuestales del proceso.";

describe("SolicitudesServiceMock · ciclo de estados actualizado", () => {
  const urlOriginal = window.location.href;

  function crearServicio(
    documentosRequeridos: Pick<DocumentosRequeridosService, "listar"> = {
      listar: () => of([]),
    },
  ): SolicitudesServiceMock {
    return new SolicitudesServiceMock(
      new DiferenciasSolicitudService(),
      documentosRequeridos,
    );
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

  it("consulta los requisitos con el id real y sustituye solo la colección documental", async () => {
    const id = "SOL-2026-0160";
    const solicitudCotizacionId = 321;
    const requisitos: readonly DocumentoRequeridoRemoto[] = [
      {
        Id: 11,
        SolicitudCotizacionId: solicitudCotizacionId,
        TipoDocumentoId: 81,
        Descripcion: "Certificación vigente",
        Obligatorio: true,
        Activo: true,
      },
      {
        Id: 12,
        SolicitudCotizacionId: solicitudCotizacionId,
        TipoDocumentoId: 82,
        Descripcion: "Requisito inactivo",
        Obligatorio: false,
        Activo: false,
      },
      {
        Id: 13,
        SolicitudCotizacionId: solicitudCotizacionId + 1,
        TipoDocumentoId: 83,
        Descripcion: "Otra solicitud",
        Obligatorio: false,
        Activo: true,
      },
      {
        Id: 0,
        SolicitudCotizacionId: solicitudCotizacionId,
        TipoDocumentoId: 84,
        Descripcion: "Sin id persistido",
        Obligatorio: true,
        Activo: true,
      },
    ];
    const documentosRequeridos = {
      listar: jest.fn(() => of(requisitos)),
    };
    const servicio = crearServicio(documentosRequeridos);
    const base = await firstValueFrom(servicio.obtenerPorId(id));
    expect(base).not.toBeNull();
    servicio.registrarBorradorCreado({
      ...base!,
      solicitudId: solicitudCotizacionId,
    });

    const original = await firstValueFrom(
      crearServicio().obtenerDetalleProveedor(id),
    );
    const detalle = await firstValueFrom(
      servicio.obtenerDetalleProveedor(id),
    );

    expect(documentosRequeridos.listar).toHaveBeenCalledWith(
      solicitudCotizacionId,
    );
    expect(detalle?.solicitud.solicitudCotizacionId).toBe(
      solicitudCotizacionId,
    );
    expect(detalle?.solicitud.documentos?.requeridos).toEqual([
      {
        id: "11",
        nombre: "Tipo documental 81",
        clasificacion: "obligatorio",
        instruccion: "Certificación vigente",
        fijo: false,
        icono: "description",
        documentoId: 11,
        tipoDocumentoId: 81,
        solicitudCotizacionId,
        obligatorio: true,
        activo: true,
      },
    ]);
    expect(detalle?.solicitud.documentos?.anexos).toEqual(
      original?.solicitud.documentos?.anexos,
    );
    expect(detalle?.solicitud.titulo).toBe(original?.solicitud.titulo);
    expect(detalle?.solicitud.items).toEqual(original?.solicitud.items);
    expect(detalle?.invitacion).toEqual(original?.invitacion);
    expect(detalle?.proveedor).toEqual(original?.proveedor);
    expect(detalle?.solicitud.errorDocumentosRequeridos).toBeUndefined();
  });

  it("no expone requisitos simulados cuando falta el id persistido", async () => {
    const documentosRequeridos = {
      listar: jest.fn(() => of([])),
    };
    const detalle = await firstValueFrom(
      crearServicio(documentosRequeridos).obtenerDetalleProveedor(
        "SOL-2026-0160",
      ),
    );

    expect(documentosRequeridos.listar).not.toHaveBeenCalled();
    expect(detalle?.solicitud.documentos?.requeridos).toEqual([]);
    expect(detalle?.solicitud.errorDocumentosRequeridos).toContain(
      "identificador persistido válido",
    );
    expect(detalle?.solicitud.titulo).toBeTruthy();
    expect(detalle?.invitacion).toBeTruthy();
  });

  it("conserva el resto del detalle pero vacía requisitos si falla el MID", async () => {
    const documentosRequeridos = {
      listar: jest.fn(() =>
        throwError(() => new Error("MID no disponible")),
      ),
    };
    const servicio = crearServicio(documentosRequeridos);
    const base = await firstValueFrom(
      servicio.obtenerPorId("SOL-2026-0160"),
    );
    servicio.registrarBorradorCreado({
      ...base!,
      solicitudId: 321,
    });

    const detalle = await firstValueFrom(
      servicio.obtenerDetalleProveedor("SOL-2026-0160"),
    );

    expect(documentosRequeridos.listar).toHaveBeenCalledWith(321);
    expect(detalle?.solicitud.documentos?.requeridos).toEqual([]);
    expect(detalle?.solicitud.errorDocumentosRequeridos).toBe(
      "MID no disponible",
    );
    expect(detalle?.solicitud.titulo).toBe(base?.titulo);
    expect(detalle?.invitacion).toBeTruthy();
    expect(detalle?.proveedor).toBeTruthy();
  });

  it("mantiene independiente la matriz P-08 de los requisitos persistidos", async () => {
    const id = "SOL-2026-0160";
    const solicitudCotizacionId = 321;
    const documentosRequeridos = {
      listar: jest.fn(() =>
        of([
          {
            Id: 11,
            SolicitudCotizacionId: solicitudCotizacionId,
            TipoDocumentoId: 81,
            Descripcion: "Certificación vigente",
            Obligatorio: true,
            Activo: true,
          },
        ]),
      ),
    };
    const solicitudes = crearServicio(documentosRequeridos);
    const base = await firstValueFrom(solicitudes.obtenerPorId(id));
    solicitudes.registrarBorradorCreado({
      ...base!,
      solicitudId: solicitudCotizacionId,
    });

    const detalle = await firstValueFrom(
      solicitudes.obtenerDetalleProveedor(id),
    );
    const detalleP08: DetalleInvitacionProveedor = {
      ...detalle!,
      yaRespondio: false,
      proveedor: { ...detalle!.proveedor, id: "prov-01" },
      solicitud: {
        ...detalle!.solicitud,
        subsanacion: SUBSANACIONES_MOCK[id][0],
      },
    };
    const p08 = await firstValueFrom(
      new SubsanacionServiceMock(
        solicitudes,
        new RespuestaProveedorServiceMock(solicitudes),
      ).obtenerProveedor(detalleP08, "prov-01"),
    );

    expect(detalle?.solicitud.documentos?.requeridos.map(({ id: reqId }) => reqId))
      .toEqual(["11"]);
    expect(p08?.documentos.map(({ id: documentoId }) => documentoId)).toEqual([
      "doc-cotizacion-propia",
      "doc-rut",
      "doc-certificacion-bancaria",
      "doc-catalogo-tecnico",
    ]);
    expect(p08?.documentos.filter(({ habilitado }) => habilitado).map(({ id: documentoId }) => documentoId))
      .toEqual(["doc-rut"]);
    expect(p08?.total).toBe(1);
    expect(p08?.puedeEditar).toBe(true);
  });
});
