import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  construirActualizacionParcialMid,
  SolicitudCotizacionCreacion,
  SolicitudCotizacionListadoData,
  SolicitudCotizacionListadoItem,
} from "../models/solicitud-cotizacion-mid.model";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "./solicitud-cotizacion-mid.service";

describe("SolicitudCotizacionMidService · listado", () => {
  let service: SolicitudCotizacionMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  const fila: SolicitudCotizacionListadoItem = {
    Id: 15,
    SolicitudId: 10,
    NumeroSolicitud: null,
    Vigencia: 2026,
    UnidadEjecutoraId: 8454,
    Titulo: "Equipos de red",
    FechaApertura: "2026-03-02",
    FechaCierre: "2026-03-23",
    DependenciaSolicitanteId: 10,
    TipoBienServicioId: 8213,
    Tipo: "BIEN",
    EstadoId: 8194,
    Estado: "BORRADOR_COT",
  };

  const respuesta: SolicitudCotizacionListadoData = {
    Total: 12,
    Pagina: 2,
    TamanioPagina: 25,
    Data: [fila],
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

  it("consulta GET /solicitudes-cotizacion/solicitante/:terceroId con filtros y paginación", () => {
    let resultado: SolicitudCotizacionListadoData | undefined;
    service
      .listarSolicitante(100, {
        vigencia: 2026,
        unidadEjecutora: 8454,
        estado: 8194,
        tipo: " BIEN ",
        busqueda: " equipos ",
        pagina: 2,
        tamanio: 25,
      })
      .subscribe((data) => (resultado = data));

    const request = http.expectOne(
      (req) =>
        req.url === `${baseUrl}/solicitudes-cotizacion/solicitante/100` &&
        req.params.get("pagina") === "2" &&
        req.params.get("tamanio") === "25" &&
        req.params.get("vigencia") === "2026" &&
        req.params.get("unidadEjecutora") === "8454" &&
        req.params.get("estado") === "8194" &&
        req.params.get("tipo") === "BIEN" &&
        req.params.get("busqueda") === "equipos",
    );
    expect(request.request.method).toBe("GET");
    request.flush({ Success: true, Status: "200", Message: "", Data: respuesta });

    expect(resultado).toEqual(respuesta);
  });

  it("omite los filtros vacíos y envía solo la paginación", () => {
    service
      .listarSolicitante(100, { pagina: 0, tamanio: 10 })
      .subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes-cotizacion/solicitante/100?pagina=0&tamanio=10`,
    );
    expect(request.request.params.keys().sort()).toEqual(["pagina", "tamanio"]);
    request.flush({
      Success: true,
      Status: "200",
      Message: "",
      Data: { Total: 0, Pagina: 0, TamanioPagina: 10, Data: [] },
    });
  });

  it("rechaza localmente un tercero o filtro inválido sin hacer la petición", () => {
    for (const caso of [
      { tercero: 0, filtros: { pagina: 0, tamanio: 10 } },
      { tercero: 100, filtros: { pagina: -1, tamanio: 10 } },
      { tercero: 100, filtros: { pagina: 0, tamanio: 101 } },
      { tercero: 100, filtros: { vigencia: 0, pagina: 0, tamanio: 10 } },
    ]) {
      let error: SolicitudCotizacionMidError | undefined;
      service.listarSolicitante(caso.tercero, caso.filtros).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.status).toBe(0);
    }
  });

  it("traduce un envelope con Success false al mensaje del MID", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listarSolicitante(100, { pagina: 0, tamanio: 10 }).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http.expectOne((req) => req.url.includes("/solicitudes-cotizacion/")).flush({
      Success: false,
      Status: "502",
      Message: "No fue posible conectar con el servicio de cotizaciones",
      Data: null,
    });

    expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    expect(error?.status).toBe(502);
    expect(error?.message).toBe(
      "No fue posible conectar con el servicio de cotizaciones",
    );
  });

  it("rechaza una respuesta sin Total/Pagina/TamanioPagina o con Data no lista", () => {
    for (const data of [
      {},
      { Total: 0, Pagina: 0, TamanioPagina: 10, Data: {} },
      { Total: -1, Pagina: 0, TamanioPagina: 10, Data: [] },
      { Total: 0, Pagina: 0, TamanioPagina: 10, Data: [{}] },
    ]) {
      let error: SolicitudCotizacionMidError | undefined;
      service.listarSolicitante(100, { pagina: 0, tamanio: 10 }).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      http.expectOne((req) => req.url.includes("/solicitudes-cotizacion/")).flush({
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
    service.listarSolicitante(100, { pagina: 0, tamanio: 10 }).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http
      .expectOne((req) => req.url.includes("/solicitudes-cotizacion/"))
      .error(new ProgressEvent("error"));

    expect(error?.status).toBe(0);
    expect(error?.message).toContain("No fue posible conectar");
  });

  it("confirma por NumeroSolicitud una única versión vigente en Borrador", () => {
    let resultado: unknown;
    service.confirmarBorrador(10, "SOL-2026-0015").subscribe((data) => {
      resultado = data;
    });

    const request = http.expectOne(
      (req) =>
        req.url === `${baseUrl}/solicitud` &&
        req.params.get("numero") === "SOL-2026-0015" &&
        req.params.get("limit") === "2" &&
        req.params.get("offset") === "0",
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Status: "200",
      Message: "",
      Data: {
        Solicitudes: [
          {
            SolicitudId: 10,
            VersionId: 15,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "BORRADOR_COT",
          },
        ],
        Total: 1,
      },
    });
    expect(resultado).toEqual({
      SolicitudId: 10,
      VersionId: 15,
      NumeroSolicitud: "SOL-2026-0015",
      EstadoCodigo: "BORRADOR_COT",
    });
  });

  it("usa SolicitudId como clave de reconciliación cuando no hay número fiable", () => {
    service.confirmarBorrador(10).subscribe();

    const request = http.expectOne(
      (req) =>
        req.url === `${baseUrl}/solicitud` &&
        req.params.get("solicitudId") === "10" &&
        req.params.get("limit") === "2" &&
        req.params.get("offset") === "0",
    );
    expect(request.request.params.has("numero")).toBe(false);
    request.flush({
      Success: true,
      Status: "200",
      Message: "",
      Data: {
        Solicitudes: [
          {
            SolicitudId: 10,
            VersionId: 15,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "BORRADOR_COT",
          },
        ],
        Total: 1,
      },
    });
  });

  it("rechaza resultados vacíos, duplicados, incompletos o que no sean borrador", () => {
    const casos = [
      { Total: 0, Solicitudes: [] },
      {
        Total: 2,
        Solicitudes: [
          {
            SolicitudId: 10,
            VersionId: 15,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "BORRADOR_COT",
          },
          {
            SolicitudId: 10,
            VersionId: 14,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "BORRADOR_COT",
          },
        ],
      },
      {
        Total: 1,
        Solicitudes: [
          {
            SolicitudId: 10,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "BORRADOR_COT",
          },
        ],
      },
      {
        Total: 1,
        Solicitudes: [
          {
            SolicitudId: 10,
            VersionId: 15,
            NumeroSolicitud: "SOL-2026-0015",
            EstadoCodigo: "ABIERTA_COT",
          },
        ],
      },
    ];

    for (const data of casos) {
      let error: SolicitudCotizacionMidError | undefined;
      service.confirmarBorrador(10, "SOL-2026-0015").subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });
      http
        .expectOne((req) => req.url === `${baseUrl}/solicitud`)
        .flush({
          Success: true,
          Status: "200",
          Message: "",
          Data: data,
        });
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    }
  });

  it("conserva SolicitudId parcial de 206 solo como clave para reconciliar", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.crear({} as SolicitudCotizacionCreacion).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http.expectOne(`${baseUrl}/solicitud`).flush({
      Success: false,
      Status: "206",
      Message: "Creación parcial",
      Data: { SolicitudId: 10 },
    });

    expect(error?.status).toBe(206);
    expect(error?.solicitudIdReconciliacion).toBe(10);
  });

  it("extrae una clave de reconciliación de un error HTTP 502", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.crear({} as SolicitudCotizacionCreacion).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http.expectOne(`${baseUrl}/solicitud`).flush(
      {
        Success: false,
        Status: "502",
        Message: "Error del servicio",
        Data: { SolicitudId: 10 },
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    expect(error?.status).toBe(502);
    expect(error?.solicitudIdReconciliacion).toBe(10);
  });

  it("traduce un error de red de creación sin inventar una clave", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.crear({} as SolicitudCotizacionCreacion).subscribe({
      error: (e: SolicitudCotizacionMidError) => (error = e),
    });

    http.expectOne(`${baseUrl}/solicitud`).error(new ProgressEvent("error"));

    expect(error?.status).toBe(0);
    expect(error?.solicitudIdReconciliacion).toBeNull();
  });

  it("cancela una versión en Borrador con POST /solicitud/cancelar/:id", () => {
    let resultado:
      | { Id: number; SolicitudId: number; Estado: string }
      | undefined;
    service
      .cancelar(20, {
        UsuarioModificacionId: 100,
        Justificacion: "Ya no se requiere",
      })
      .subscribe((data) => (resultado = data));

    const request = http.expectOne(`${baseUrl}/solicitud/cancelar/20`);
    expect(request.request.method).toBe("POST");
    expect(request.request.body).toEqual({
      UsuarioModificacionId: 100,
      Justificacion: "Ya no se requiere",
    });
    request.flush({
      Success: true,
      Status: "200",
      Message: "Solicitud de cotización cancelada",
      Data: {
        Id: 20,
        SolicitudId: 10,
        VersionId: 20,
        EstadoId: 8196,
        Estado: "CANCELADA_COT",
      },
    });

    expect(resultado).toMatchObject({
      Id: 20,
      SolicitudId: 10,
      Estado: "CANCELADA_COT",
    });
  });

  it("construye un PUT parcial solo con los campos diligenciados", () => {
    const payload = construirActualizacionParcialMid(100, {
      Vigencia: 2026,
      Titulo: "  Servidores  ",
      DependenciaSolicitanteId: 10,
      FechaApertura: "2026-03-02",
      FechaCierre: "",
      CriterioSeleccion: "   ",
    });

    expect(payload).toEqual({
      UsuarioModificacionId: 100,
      Vigencia: 2026,
      Titulo: "  Servidores  ",
      DependenciaSolicitanteId: 10,
      FechaApertura: "2026-03-02",
    });
  });
});
