import { DestroyRef } from "@angular/core";
import { throwError, of } from "rxjs";
import {
  BandejaSolicitudesComponent,
} from "./bandeja-solicitudes.component";
import type { InvitacionProveedorConSolicitud } from "../../../models/invitacion-proveedor.model";
import type { SolicitudCotizacionProveedorData } from "../../../models/solicitud-cotizacion-mid.model";

describe("BandejaSolicitudesComponent · integración MID + mocks", () => {
  const destroyRef = {
    destroyed: false,
    onDestroy: () => () => undefined,
  } as DestroyRef;

  const mockInvitacion: InvitacionProveedorConSolicitud = {
    invitacion: {
      id: "INV-0142",
      solicitudId: "SOL-2026-0142",
      estado: "aplicando",
    },
    solicitud: {
      id: "SOL-2026-0142",
      vigencia: 2026,
      unidadEjecutora: "RECTORIA",
      titulo: "Mock de servidores",
      apertura: "01/12/2026",
      cierre: "31/12/2026",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
    },
    proveedorId: "prov-28",
    ordenadorGasto: "Dr. Ricardo Gómez Morales",
  };

  const realData: SolicitudCotizacionProveedorData = {
    Total: 1,
    Pagina: 0,
    TamanioPagina: 10,
    Conteos: { todas: 1, respondidas: 1 },
    Data: [
      {
        Id: 15,
        SolicitudId: 10,
        InvitacionId: 7,
        ProveedorId: 500,
        NumeroSolicitud: "SOL-10",
        Vigencia: 2026,
        Titulo: "Real de red",
        FechaApertura: "2026-03-02",
        FechaCierre: "2026-03-23",
        DependenciaSolicitanteId: 77,
        Tipo: "BIEN",
        EstadoId: 8195,
        Estado: "ENVIADA_PROV_COT",
        EstadoPostulacionId: 8542,
        EstadoPostulacion: "OFERTA_ENVIADA_POST",
      },
    ],
  };

  function crearComponente(opciones: {
    real?: SolicitudCotizacionProveedorData | Error;
    dependenciasFallan?: boolean;
  } = {}) {
    const mid = {
      listarProveedor: jest.fn(() =>
        opciones.real instanceof Error
          ? throwError(() => opciones.real)
          : of(opciones.real ?? realData),
      ),
    };
    const servicio = {
      listarInvitacionesProveedor: jest.fn(() =>
        of({
          invitaciones: [mockInvitacion],
          total: 1,
          conteos: {
            todas: 1,
            "por-responder": 1,
            respondidas: 0,
            "con-modificaciones": 0,
            cerradas: 0,
          },
          dependencias: ["Facultad de Ingeniería"],
        }),
      ),
    };
    const usuario = { getPersonaId: jest.fn(() => Promise.resolve(100)) };
    const dependencias = {
      obtenerDependencias: jest.fn(() =>
        opciones.dependenciasFallan
          ? throwError(() => new Error("OIKOS caído"))
          : of([{ valor: 77, etiqueta: "Facultad de Ingeniería" }]),
      ),
    };
    const catalogos = {
      obtenerCatalogoParametro: jest.fn(() =>
        of([
          {
            id: 8542,
            codigo: "OFERTA_ENVIADA_POST",
            nombre: "Oferta enviada (catálogo)",
          },
        ]),
      ),
    };
    const rol = { mostrarAcciones: () => true };
    const permisos = {};
    const router = { navigate: jest.fn() };
    const alerta = { showAlert: jest.fn(() => Promise.resolve()) };

    return new BandejaSolicitudesComponent(
      servicio as never,
      mid as never,
      usuario as never,
      dependencias as never,
      catalogos as never,
      permisos as never,
      rol as never,
      router as never,
      alerta as never,
      destroyRef,
    );
  }

  it("carga dependencias de OIKOS y mezcla reales primero con mocks", async () => {
    const componente = crearComponente();
    componente.ngOnInit();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(componente.vista()).toBe("listo");
    expect(componente.invitaciones.map((fila) => fila.solicitud.id)).toEqual([
      "15",
      "SOL-2026-0142",
    ]);
    expect(componente.invitaciones[0].invitacion.estadoCatalogo).toEqual({
      codigo: "OFERTA_ENVIADA_POST",
      etiqueta: "Oferta enviada (catálogo)",
    });
    expect(componente.invitaciones[0].solicitud.dependencia).toBe(
      "Facultad de Ingeniería",
    );
    expect(componente.dependencias).toEqual([
      { valor: "77", etiqueta: "Facultad de Ingeniería" },
    ]);
    expect(componente.total).toBe(2);
    expect(componente.conteos.respondidas).toBe(1);
    expect(componente.conteos["por-responder"]).toBe(1);
  });

  it("muestra error cuando falla la consulta real del MID", async () => {
    const componente = crearComponente({
      real: new Error("No fue posible consultar las solicitudes del proveedor."),
    });
    componente.ngOnInit();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(componente.vista()).toBe("error");
    expect(componente.mensajeError).toContain(
      "No fue posible consultar las solicitudes del proveedor",
    );
    expect(componente.invitaciones).toEqual([]);
  });

  it("conserva la bandeja mock si OIKOS no responde", async () => {
    const componente = crearComponente({ dependenciasFallan: true });
    componente.ngOnInit();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(componente.vista()).toBe("listo");
    expect(componente.dependencias).toEqual([]);
    expect(componente.invitaciones.length).toBe(2);
  });
});
