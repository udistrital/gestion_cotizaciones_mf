import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, RouterStateSnapshot } from "@angular/router";
import { firstValueFrom, of, throwError } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import type { SolicitudCotizacionDetalleData } from "../models/solicitud-cotizacion-detalle.model";
<<<<<<< HEAD
import { DependenciasService } from "../services/dependencias.service";
=======
import type { SolicitudDetalle } from "../models/solicitud.model";
import { DependenciasService } from "../services/dependencias.service";
import { SolicitudesService } from "../services/solicitudes.service";
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../services/solicitud-cotizacion-mid.service";
import { solicitudDetalleResolver } from "./solicitud-detalle.resolver";

describe("solicitudDetalleResolver", () => {
  const detalle: SolicitudCotizacionDetalleData = {
    Id: 20,
    SolicitudId: 10,
    VersionId: 20,
    EstadoId: 8195,
    Estado: "ENVIADA_PROV_COT",
    EstadoNombre: "Enviada a proveedores",
    UnidadEjecutoraId: 8454,
    UnidadEjecutoraNombre: "Rectoría",
    Tipo: "BIEN",
    Titulo: "Equipos de red",
    DependenciaSolicitanteId: 10,
    RegistroActual: true,
    Items: [],
    FormasPago: [],
    ActividadesEconomicas: [],
    NucleosBasicos: [],
    DocumentosRequeridos: [],
    Documentos: [],
    Historial: [],
  };

  let mid: { obtenerDetalle: jest.Mock };
<<<<<<< HEAD
=======
  let servicioMock: { obtenerPorId: jest.Mock };
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
  let usuario: { getPersonaId: jest.Mock };
  let dependencias: { obtenerDependencias: jest.Mock };

  const ejecutar = (id: string) => {
    const ruta = {
      paramMap: { get: () => id },
    } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(
      () =>
        solicitudDetalleResolver(
          ruta,
          {} as RouterStateSnapshot,
        ) as ReturnType<typeof of>,
    );
  };

  beforeEach(() => {
    mid = { obtenerDetalle: jest.fn(() => of(detalle)) };
<<<<<<< HEAD
=======
    servicioMock = { obtenerPorId: jest.fn(() => of(null)) };
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(100)) };
    dependencias = {
      obtenerDependencias: jest.fn(() =>
        of([{ valor: 10, etiqueta: "Facultad de Ingeniería" }]),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SolicitudCotizacionMidService, useValue: mid },
<<<<<<< HEAD
=======
        { provide: SolicitudesService, useValue: servicioMock },
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
        { provide: UserService, useValue: usuario },
        { provide: DependenciasService, useValue: dependencias },
      ],
    });
  });

  it("carga el detalle real con el tercero de la sesión y OIKOS", async () => {
    const resultado = (await firstValueFrom(ejecutar("20"))) as {
      estado: string;
      solicitud?: { solicitudId?: number; versionId?: number; dependencia?: string };
    };

    expect(mid.obtenerDetalle).toHaveBeenCalledWith(20, 100);
<<<<<<< HEAD
=======
    expect(servicioMock.obtenerPorId).not.toHaveBeenCalled();
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
    expect(resultado.estado).toBe("ok");
    expect(resultado.solicitud).toMatchObject({
      solicitudId: 10,
      versionId: 20,
      dependencia: "Facultad de Ingeniería",
      origenMid: true,
    });
  });

<<<<<<< HEAD
  it("trata un Id no numérico como solicitud no encontrada sin llamar al MID", async () => {
    const resultado = await firstValueFrom(ejecutar("abc"));
    expect(resultado).toEqual({ estado: "no-encontrada" });
=======
  it("trata un Id no numérico inexistente en el mock como no encontrada sin llamar al MID", async () => {
    const resultado = await firstValueFrom(ejecutar("SOL-2026-9999"));
    expect(resultado).toEqual({ estado: "no-encontrada" });
    expect(servicioMock.obtenerPorId).toHaveBeenCalledWith("SOL-2026-9999");
    expect(mid.obtenerDetalle).not.toHaveBeenCalled();
  });

  it("resuelve con el mock el detalle de una solicitud mockeada", async () => {
    const mockSolicitud = {
      id: "SOL-2026-0151",
      titulo: "Solicitud de ejemplo",
      estado: "enviada-proveedores",
    } as unknown as SolicitudDetalle;
    servicioMock.obtenerPorId.mockReturnValue(of(mockSolicitud));

    const resultado = await firstValueFrom(ejecutar("SOL-2026-0151"));

    expect(resultado).toEqual({ estado: "ok", solicitud: mockSolicitud });
    expect(servicioMock.obtenerPorId).toHaveBeenCalledWith("SOL-2026-0151");
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
    expect(mid.obtenerDetalle).not.toHaveBeenCalled();
  });

  it("traduce el 404 del MID a no encontrada", async () => {
    mid.obtenerDetalle.mockReturnValue(
      throwError(
        () => new SolicitudCotizacionMidError("No existe", 404),
      ),
    );
    const resultado = await firstValueFrom(ejecutar("20"));
    expect(resultado).toEqual({ estado: "no-encontrada" });
  });

  it("muestra error explícito si falla el MID", async () => {
    mid.obtenerDetalle.mockReturnValue(
      throwError(
        () => new SolicitudCotizacionMidError("Servicio no disponible", 502),
      ),
    );
    const resultado = (await firstValueFrom(ejecutar("20"))) as {
      estado: string;
      mensaje?: string;
    };
    expect(resultado).toEqual({ estado: "error", mensaje: "Servicio no disponible" });
  });

  it("muestra error explícito si no se identifica la sesión", async () => {
    usuario.getPersonaId.mockReturnValue(Promise.reject(new Error("sin sesión")));
    const resultado = (await firstValueFrom(ejecutar("20"))) as {
      estado: string;
      mensaje?: string;
    };
    expect(resultado.estado).toBe("error");
    expect(resultado.mensaje).toContain("usuario autenticado");
    expect(mid.obtenerDetalle).not.toHaveBeenCalled();
  });

  it("tolera que fallen las dependencias de OIKOS y conserva el detalle", async () => {
    dependencias.obtenerDependencias.mockReturnValue(
      throwError(() => new Error("OIKOS caído")),
    );
    const resultado = (await firstValueFrom(ejecutar("20"))) as {
      estado: string;
      solicitud?: { dependencia?: string };
    };
    expect(resultado.estado).toBe("ok");
    expect(resultado.solicitud?.dependencia).toBe("Dependencia #10");
  });
});
