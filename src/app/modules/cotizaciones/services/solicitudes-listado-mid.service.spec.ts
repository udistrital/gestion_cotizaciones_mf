import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import { SolicitudesListadoMidService } from "./solicitudes-listado-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";

describe("SolicitudesListadoMidService", () => {
  let service: SolicitudesListadoMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SolicitudesListadoMidService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SolicitudesListadoMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("envía los filtros y devuelve el listado", () => {
    let total = -1;
    service
      .listar({ vigencia: 2026, estado: "BORRADOR_COT", busqueda: " papel ", limit: 10, offset: 20 })
      .subscribe((listado) => (total = listado.Total));

    const req = http.expectOne((r) => r.url === `${baseUrl}/solicitud`);
    expect(req.request.method).toBe("GET");
    expect(req.request.params.get("vigencia")).toBe("2026");
    expect(req.request.params.get("estado")).toBe("BORRADOR_COT");
    expect(req.request.params.get("busqueda")).toBe("papel");
    expect(req.request.params.get("limit")).toBe("10");
    expect(req.request.params.get("offset")).toBe("20");
    req.flush({ Success: true, Status: "200", Message: "ok", Data: { Solicitudes: [], Total: 3 } });
    expect(total).toBe(3);
  });

  it("envía los filtros de una sola solicitud", () => {
    service.listar({ solicitudId: 7, numero: " SOL-7 ", limit: 1, offset: 0 }).subscribe();
    const req = http.expectOne((r) => r.url === `${baseUrl}/solicitud`);
    expect(req.request.params.get("solicitudId")).toBe("7");
    expect(req.request.params.get("numero")).toBe("SOL-7");
    req.flush({ Success: true, Status: "200", Message: "ok", Data: { Solicitudes: [], Total: 0 } });
  });

  it("no envía los filtros vacíos", () => {
    service.listar({ limit: 10, offset: 0 }).subscribe();
    const req = http.expectOne((r) => r.url === `${baseUrl}/solicitud`);
    expect(req.request.params.has("vigencia")).toBe(false);
    expect(req.request.params.has("estado")).toBe(false);
    expect(req.request.params.has("busqueda")).toBe(false);
    expect(req.request.params.has("solicitudId")).toBe(false);
    expect(req.request.params.has("numero")).toBe(false);
    req.flush({ Success: true, Status: "200", Message: "ok", Data: { Solicitudes: [], Total: 0 } });
  });

  it("propaga el mensaje del MID cuando responde con error", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listar({ limit: 10, offset: 0 }).subscribe({ error: (e) => (error = e) });
    http
      .expectOne((r) => r.url === `${baseUrl}/solicitud`)
      .flush(
        { Success: false, Status: "401", Message: "Se requiere un token de autenticación válido", Data: null },
        { status: 401, statusText: "Unauthorized" },
      );
    expect(error?.status).toBe(401);
    expect(error?.message).toBe("Se requiere un token de autenticación válido");
  });

  it("rechaza una respuesta sin listado", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listar({ limit: 10, offset: 0 }).subscribe({ error: (e) => (error = e) });
    http
      .expectOne((r) => r.url === `${baseUrl}/solicitud`)
      .flush({ Success: true, Status: "200", Message: "ok", Data: {} });
    expect(error?.message).toContain("no contiene el listado");
  });
});
