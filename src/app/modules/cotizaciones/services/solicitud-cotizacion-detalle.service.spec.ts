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

describe("SolicitudCotizacionMidService · detalle", () => {
  let service: SolicitudCotizacionMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  const detalle = {
    Id: 20,
    SolicitudId: 10,
    VersionId: 20,
    NumeroSolicitud: "SOL-2026-0015",
    EstadoId: 8195,
    Estado: "ENVIADA_PROV_COT",
    EstadoNombre: "Enviada a proveedores",
    Titulo: "Equipos de red",
    Items: [],
    FormasPago: [],
    ActividadesEconomicas: [],
    NucleosBasicos: [],
    DocumentosRequeridos: [],
    Documentos: [],
    Historial: [],
  };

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

  it("consulta GET /solicitud/:id con terceroId y devuelve el Detalle", () => {
    let resultado: unknown;
    service.obtenerDetalle(20, 100).subscribe((data) => (resultado = data));

    const request = http.expectOne(
      (req) =>
        req.url === `${baseUrl}/solicitud/20` &&
        req.params.get("terceroId") === "100",
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Status: "200",
      Message: "Solicitud de cotización consultada",
      Data: {
        Id: 20,
        SolicitudId: 10,
        VersionId: 20,
        EstadoId: 8195,
        Estado: "ENVIADA_PROV_COT",
        Detalle: detalle,
      },
    });

    expect(resultado).toEqual(detalle);
  });

  it("sin terceroId (proveedor) consulta sin el parámetro de visibilidad", () => {
    service.obtenerDetalle(20, null).subscribe();
    const request = http.expectOne(`${baseUrl}/solicitud/20`);
    expect(request.request.params.has("terceroId")).toBe(false);
    request.flush({
      Success: true,
      Status: "200",
      Message: "Solicitud de cotización consultada",
      Data: { Id: 20, SolicitudId: 10, VersionId: 20, EstadoId: 8195, Detalle: detalle },
    });
  });

  it("rechaza localmente IDs inválidos sin hacer la petición", () => {
    for (const [version, tercero] of [
      [0, 100],
      [20, 0],
      [-1, 100],
    ]) {
      let error: SolicitudCotizacionMidError | undefined;
      service.obtenerDetalle(version, tercero).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.status).toBe(0);
    }
  });

  it("conserva el 404 del MID para que el resolver muestre no encontrada", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.obtenerDetalle(999, 100).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http.expectOne(`${baseUrl}/solicitud/999?terceroId=100`).flush(
      {
        Success: false,
        Status: "404",
        Message: "La versión de la solicitud de cotización no existe",
        Data: null,
      },
      { status: 404, statusText: "Not Found" },
    );

    expect(error?.status).toBe(404);
    expect(error?.message).toBe(
      "La versión de la solicitud de cotización no existe",
    );
  });

  it("rechaza una respuesta sin Detalle o con listas inválidas", () => {
    for (const data of [
      { Id: 20, SolicitudId: 10, VersionId: 20 },
      { Detalle: { Id: 20, SolicitudId: 10, VersionId: 20, Items: {} } },
    ]) {
      let error: SolicitudCotizacionMidError | undefined;
      service.obtenerDetalle(20, 100).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      http.expectOne((req) => req.url.endsWith("/solicitud/20")).flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: data,
      });
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.status).toBe(0);
    }
  });

  it("traduce un error de red a estado 0", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.obtenerDetalle(20, 100).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http
      .expectOne((req) => req.url.endsWith("/solicitud/20"))
      .error(new ProgressEvent("error"));

    expect(error?.status).toBe(0);
    expect(error?.message).toContain("No fue posible conectar");
  });
});
