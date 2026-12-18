import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import type { CambioEstadoMid } from "../models/cambio-estado-mid.model";
import { EstadoSolicitudMidService } from "./estado-solicitud-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";

describe("EstadoSolicitudMidService", () => {
  let service: EstadoSolicitudMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
  const entrada = {
    Accion: "CANCELAR",
    EstadoActualId: 8194,
    Justificacion: "La necesidad ya fue cubierta por otra vía",
  } as const;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [EstadoSolicitudMidService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EstadoSolicitudMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("envía el POST con la acción, el estado actual y la justificación", () => {
    let cambio: CambioEstadoMid | undefined;
    service.cambiarEstado(3, entrada).subscribe((c) => (cambio = c));

    const req = http.expectOne(`${baseUrl}/solicitud/estado/3`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual(entrada);
    req.flush({
      Success: true,
      Status: "200",
      Message: "Estado de la solicitud actualizado",
      Data: {
        SolicitudId: 3,
        VersionId: 3,
        Accion: "CANCELAR",
        EstadoAnterior: { Id: 8194, Codigo: "BORRADOR_COT" },
        EstadoNuevo: { Id: 8202, Codigo: "CANCELADA_COT" },
        ResponsableTerceroId: 6635,
        Justificacion: entrada.Justificacion,
        Fecha: "2026-12-14T10:05:00-05:00",
      },
    });
    expect(cambio?.EstadoNuevo).toEqual({ Id: 8202, Codigo: "CANCELADA_COT" });
  });

  it("propaga el mensaje y el código del MID cuando rechaza el cambio", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.cambiarEstado(3, entrada).subscribe({ error: (e) => (error = e) });

    http.expectOne(`${baseUrl}/solicitud/estado/3`).flush(
      { Success: false, Status: "409", Message: "La solicitud cambió de estado. Actualice la información", Data: null },
      { status: 409, statusText: "Conflict" },
    );
    expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    expect(error?.status).toBe(409);
    expect(error?.message).toBe("La solicitud cambió de estado. Actualice la información");
  });

  it("envía a proveedores un borrador con el estado vigente del MID", () => {
    let cambio: CambioEstadoMid | undefined;
    service.enviarBorrador(3).subscribe((c) => (cambio = c));

    const consulta = http.expectOne((r) => r.url === `${baseUrl}/solicitud` && r.method === "GET");
    expect(consulta.request.params.get("solicitudId")).toBe("3");
    consulta.flush({
      Success: true,
      Status: "200",
      Message: "ok",
      Data: { Solicitudes: [{ SolicitudId: 3, EstadoId: 8194, EstadoCodigo: "BORRADOR_COT" }], Total: 1 },
    });

    const envio = http.expectOne(`${baseUrl}/solicitud/estado/3`);
    expect(envio.request.body).toEqual({ Accion: "ENVIAR", EstadoActualId: 8194, Justificacion: "" });
    envio.flush({
      Success: true,
      Status: "200",
      Message: "ok",
      Data: {
        SolicitudId: 3,
        VersionId: 3,
        Accion: "ENVIAR",
        EstadoAnterior: { Id: 8194, Codigo: "BORRADOR_COT" },
        EstadoNuevo: { Id: 8195, Codigo: "ENVIADA_PROV_COT" },
        ResponsableTerceroId: 6635,
        Justificacion: "Envío de la solicitud a proveedores",
        Fecha: "2026-12-14T10:05:00-05:00",
      },
    });
    expect(cambio?.EstadoNuevo.Codigo).toBe("ENVIADA_PROV_COT");
  });

  it("no envía si la solicitud ya no está en borrador o no existe", () => {
    const errores: SolicitudCotizacionMidError[] = [];
    service.enviarBorrador(4).subscribe({ error: (e) => errores.push(e) });
    http.expectOne((r) => r.url === `${baseUrl}/solicitud`).flush({
      Success: true,
      Status: "200",
      Message: "ok",
      Data: { Solicitudes: [{ SolicitudId: 4, EstadoId: 8195, EstadoCodigo: "ENVIADA_PROV_COT" }], Total: 1 },
    });
    service.enviarBorrador(5).subscribe({ error: (e) => errores.push(e) });
    http.expectOne((r) => r.url === `${baseUrl}/solicitud`).flush({
      Success: true,
      Status: "200",
      Message: "ok",
      Data: { Solicitudes: [], Total: 0 },
    });
    expect(errores.map((e) => e.status)).toEqual([409, 404]);
  });

  it("rechaza un id inválido sin llamar al MID", () => {
    let error: Error | undefined;
    service.cambiarEstado(0, entrada).subscribe({ error: (e) => (error = e) });
    expect(error?.message).toBe("El identificador de la solicitud no es válido.");
  });

  it("rechaza una respuesta sin el nuevo estado", () => {
    let error: Error | undefined;
    service.cambiarEstado(3, entrada).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${baseUrl}/solicitud/estado/3`).flush({ Success: true, Status: "200", Message: "ok", Data: {} });
    expect(error?.message).toBe("La respuesta del MID no contiene el nuevo estado de la solicitud.");
  });
});
