import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "./solicitud-cotizacion-mid.service";

describe("SolicitudCotizacionMidService · versiones", () => {
  let service: SolicitudCotizacionMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SolicitudCotizacionMidService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(SolicitudCotizacionMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("consulta las versiones con el id de versión y terceroId", () => {
    let recibido: unknown;
    service.listarVersiones(20, 100).subscribe((data) => (recibido = data));

    const request = http.expectOne(
      (req) =>
        req.url === `${baseUrl}/solicitud/versiones/20` &&
        req.params.get("terceroId") === "100",
    );
    expect(request.request.method).toBe("GET");
    const versiones = [
      {
        VersionId: 20,
        Numero: 2,
        EstadoId: 8195,
        Estado: "ENVIADA_PROV_COT",
        EstadoNombre: "Enviada a proveedores",
        Vigente: true,
        AnteriorId: 19,
      },
      {
        VersionId: 19,
        Numero: 1,
        EstadoId: 8195,
        Estado: "ENVIADA_PROV_COT",
        EstadoNombre: "Enviada a proveedores",
        Vigente: false,
      },
    ];
    request.flush({
      Success: true,
      Status: "200",
      Message: "Versiones consultadas",
      Data: { SolicitudId: 10, VersionActualId: 20, Total: 2, Versiones: versiones },
    });

    expect(recibido).toMatchObject({
      SolicitudId: 10,
      VersionActualId: 20,
      Total: 2,
      Versiones: versiones,
    });
  });

  it("rechaza IDs inválidos sin llamar al MID", () => {
    for (const [version, tercero] of [
      [0, 100],
      [20, -1],
    ]) {
      let error: SolicitudCotizacionMidError | undefined;
      service.listarVersiones(version, tercero).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    }
  });

  it("propaga el mensaje del MID cuando rechaza la consulta", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listarVersiones(20, 999).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });
    http.expectOne(`${baseUrl}/solicitud/versiones/20?terceroId=999`).flush(
      {
        Success: false,
        Status: "403",
        Message: "No tiene permisos para consultar esta solicitud de cotización",
        Data: null,
      },
      { status: 403, statusText: "Forbidden" },
    );
    expect(error?.status).toBe(403);
    expect(error?.message).toContain("No tiene permisos");
  });

  it("rechaza una lista cuyo total no coincide", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listarVersiones(20, 100).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });
    http.expectOne((req) => req.url.endsWith("/solicitud/versiones/20")).flush({
      Success: true,
      Status: "200",
      Message: "ok",
      Data: {
        SolicitudId: 10,
        VersionActualId: 20,
        Total: 2,
        Versiones: [{ VersionId: 20, Numero: 1, EstadoId: 1, Vigente: true }],
      },
    });
    expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
  });
});
