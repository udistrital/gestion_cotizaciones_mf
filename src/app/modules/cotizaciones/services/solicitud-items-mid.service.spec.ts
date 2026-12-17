import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  ItemSolicitudMidCreacion,
  ItemSolicitudMidRespuesta,
  construirEdicionItemMid,
} from "../models/items-mid.mapper";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";
import {
  CargueMasivoError,
  SolicitudItemsMidService,
} from "./solicitud-items-mid.service";

describe("SolicitudItemsMidService", () => {
  let service: SolicitudItemsMidService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  const remoto: ItemSolicitudMidRespuesta = {
    Id: 501,
    DetSolicitudCotizacionId: 3,
    Nombre: "Monitor 27 IPS",
    Descripcion: "Panel UHD 4K HDMI DP",
    TipoBienServicioId: 8213,
    UnidadMedidaId: 77,
    Cantidad: 12.5,
    RegistroActual: true,
    TipoRegistro: "REGISTRO_MANUAL",
    Activo: true,
  };

  const creacion: ItemSolicitudMidCreacion = {
    DetSolicitudCotizacionId: 4,
    UsuarioCreacionId: 6635,
    Nombre: "Monitor 27 IPS",
    Descripcion: "Panel UHD 4K HDMI DP",
    TipoBienServicioId: 8213,
    UnidadMedidaId: 77,
    Cantidad: 12.5,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SolicitudItemsMidService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(SolicitudItemsMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe("listar", () => {
    it("consulta GET /solicitud/{id}/detalle y devuelve Data", () => {
      let resultado: ItemSolicitudMidRespuesta[] | undefined;
      service.listar(7).subscribe((items) => (resultado = items));

      const request = http.expectOne(`${baseUrl}/solicitud/7/detalle`);
      expect(request.request.method).toBe("GET");
      request.flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: [remoto],
      });

      expect(resultado).toEqual([remoto]);
    });

    it("devuelve una lista vacía cuando Data llega en null", () => {
      let resultado: ItemSolicitudMidRespuesta[] | undefined;
      service.listar(7).subscribe((items) => (resultado = items));

      http
        .expectOne(`${baseUrl}/solicitud/7/detalle`)
        .flush({ Success: true, Status: "200", Message: "", Data: null });

      expect(resultado).toEqual([]);
    });

    it("convierte un envelope con Success false en error con el mensaje del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.listar(7).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7/detalle`).flush({
        Success: false,
        Status: "500",
        Message: "Fallo interno",
        Data: null,
      });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.message).toBe("Fallo interno");
    });

    it("rechaza un Data que no es una lista", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.listar(7).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7/detalle`).flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: { Id: 501 },
      });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.status).toBe(0);
    });
  });

  describe("registrar", () => {
    it("envía POST /solicitud/{id}/detalle con el cuerpo del contrato y devuelve el ítem creado", () => {
      let resultado: ItemSolicitudMidRespuesta | undefined;
      service.registrar(7, creacion).subscribe((item) => (resultado = item));

      const request = http.expectOne(`${baseUrl}/solicitud/7/detalle`);
      expect(request.request.method).toBe("POST");
      expect(request.request.body).toEqual(creacion);
      request.flush(
        { Success: true, Status: "201", Message: "", Data: remoto },
        { status: 201, statusText: "Created" },
      );

      expect(resultado).toEqual(remoto);
    });

    it("convierte un 400 en error con el mensaje y el código del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.registrar(7, creacion).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7/detalle`).flush(
        {
          Success: false,
          Status: "400",
          Message: "Nombre es obligatorio",
          Data: null,
        },
        { status: 400, statusText: "Bad Request" },
      );

      expect(error?.status).toBe(400);
      expect(error?.message).toBe("Nombre es obligatorio");
    });

    it("convierte un 409 en error con el código del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.registrar(7, creacion).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7/detalle`).flush(
        {
          Success: false,
          Status: "409",
          Message: "La versión no está en Borrador",
          Data: null,
        },
        { status: 409, statusText: "Conflict" },
      );

      expect(error?.status).toBe(409);
      expect(error?.message).toBe("La versión no está en Borrador");
    });

    it("convierte un 502 en error con el código del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.registrar(7, creacion).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7/detalle`).flush(
        {
          Success: false,
          Status: "502",
          Message: "No fue posible crear la relación",
          Data: null,
        },
        { status: 502, statusText: "Bad Gateway" },
      );

      expect(error?.status).toBe(502);
    });

    it("trata un error de red como error con estado 0", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.registrar(7, creacion).subscribe({
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http
        .expectOne(`${baseUrl}/solicitud/7/detalle`)
        .error(new ProgressEvent("error"));

      expect(error?.status).toBe(0);
      expect(error?.message).toContain("No fue posible conectar");
    });
  });

  describe("editar", () => {
    it("envía PUT sin DetSolicitudCotizacionId y devuelve el ítem actualizado", () => {
      const cuerpo = construirEdicionItemMid(
        {
          tipo: "bien",
          nombre: "Monitor 27 IPS",
          descripcion: "Panel UHD 4K HDMI DP",
          unidadId: 77,
          cantidad: 12.5,
        },
        6635,
      );
      let resultado: ItemSolicitudMidRespuesta | undefined;
      service.editar(7, 501, cuerpo).subscribe((item) => (resultado = item));

      const request = http.expectOne(`${baseUrl}/solicitud/7/detalle/501`);
      expect(request.request.method).toBe("PUT");
      expect(request.request.body).not.toHaveProperty(
        "DetSolicitudCotizacionId",
      );
      expect(request.request.body).toMatchObject({
        UsuarioModificacionId: 6635,
      });
      request.flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: remoto,
      });

      expect(resultado).toEqual(remoto);
    });

    it("convierte un 404 en error para que el llamador recargue la lista", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .editar(7, 501, {
          Nombre: "Monitor",
          Descripcion: "Panel",
          TipoBienServicioId: 8213,
          UnidadMedidaId: 77,
          Cantidad: 1,
          UsuarioModificacionId: 6635,
        })
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      http.expectOne(`${baseUrl}/solicitud/7/detalle/501`).flush(
        {
          Success: false,
          Status: "404",
          Message: "Ítem sin relación con la versión",
          Data: null,
        },
        { status: 404, statusText: "Not Found" },
      );

      expect(error?.status).toBe(404);
    });

    it("convierte un 409 en error con el código del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .editar(7, 501, {
          Nombre: "Monitor",
          Descripcion: "Panel",
          TipoBienServicioId: 8213,
          UnidadMedidaId: 77,
          Cantidad: 1,
          UsuarioModificacionId: 6635,
        })
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      http
        .expectOne(`${baseUrl}/solicitud/7/detalle/501`)
        .flush(
          { Success: false, Status: "409", Message: "No Borrador", Data: null },
          { status: 409, statusText: "Conflict" },
        );

      expect(error?.status).toBe(409);
    });
  });

  describe("eliminar", () => {
    it("envía DELETE /solicitud/{id}/detalle/{detalleId} y completa sin datos", () => {
      let completado = false;
      service
        .eliminar(7, 501)
        .subscribe({ complete: () => (completado = true) });

      const request = http.expectOne(`${baseUrl}/solicitud/7/detalle/501`);
      expect(request.request.method).toBe("DELETE");
      request.flush({ Success: true, Status: "200", Message: "", Data: null });

      expect(completado).toBe(true);
    });

    it("convierte un 404 en error", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .eliminar(7, 501)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      http
        .expectOne(`${baseUrl}/solicitud/7/detalle/501`)
        .flush(
          { Success: false, Status: "404", Message: "No existe", Data: null },
          { status: 404, statusText: "Not Found" },
        );

      expect(error?.status).toBe(404);
    });
  });

  describe("maximoDetalle", () => {
    it("lee MaxDetSolicitudCotizacionId de GET /solicitud/{id}", () => {
      let maximo: number | undefined;
      service.maximoDetalle(7).subscribe((valor) => (maximo = valor));

      const request = http.expectOne(`${baseUrl}/solicitud/7`);
      expect(request.request.method).toBe("GET");
      request.flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: { Id: 7, SolicitudId: 10, MaxDetSolicitudCotizacionId: 12 },
      });

      expect(maximo).toBe(12);
    });

    it("devuelve 0 cuando la versión no tiene ítems", () => {
      let maximo: number | undefined;
      service.maximoDetalle(7).subscribe((valor) => (maximo = valor));

      http.expectOne(`${baseUrl}/solicitud/7`).flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: { Id: 7, SolicitudId: 10, MaxDetSolicitudCotizacionId: 0 },
      });

      expect(maximo).toBe(0);
    });

    it("falla sin asignar valor cuando la respuesta no trae MaxDetSolicitudCotizacionId", () => {
      let valor: number | undefined;
      let error: SolicitudCotizacionMidError | undefined;
      service.maximoDetalle(7).subscribe({
        next: (v) => (valor = v),
        error: (e: SolicitudCotizacionMidError) => (error = e),
      });

      http.expectOne(`${baseUrl}/solicitud/7`).flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: { Id: 7, SolicitudId: 10 },
      });

      expect(valor).toBeUndefined();
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    });

    it("rechaza un MaxDetSolicitudCotizacionId que no es entero no negativo", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .maximoDetalle(7)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      http.expectOne(`${baseUrl}/solicitud/7`).flush({
        Success: true,
        Status: "200",
        Message: "",
        Data: { Id: 7, MaxDetSolicitudCotizacionId: "12" },
      });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    });

    it("convierte un 502 en error", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .maximoDetalle(7)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      http
        .expectOne(`${baseUrl}/solicitud/7`)
        .flush(
          { Success: false, Status: "502", Message: "Caído", Data: null },
          { status: 502, statusText: "Bad Gateway" },
        );

      expect(error?.status).toBe(502);
    });
  });

  describe("validación de identificadores", () => {
    it("rechaza un histMstId no positivo sin llamar al MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .listar(0)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    });

    it("rechaza un histMstId fraccionario sin llamar al MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .maximoDetalle(1.5)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    });

    it("rechaza un detalleId no positivo sin llamar al MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service
        .eliminar(7, -1)
        .subscribe({ error: (e: SolicitudCotizacionMidError) => (error = e) });

      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    });
  });
  describe("cargarPlantilla", () => {
  const cuerpo = {
    base64data: "UEsDBA==",
    enlace_plantilla: "https://ejemplo.test/plantilla-prueba.xlsx",
    UsuarioCreacionId: 6635,
  };
  const lote = {
    Correctos: [
      { Idx: 3, DetSolicitudCotizacionId: 4, HistDetSolicitudCotizacionId: 901 },
    ],
    Erróneos: [{ Idx: 4, Error: "valor no encontrado en el catálogo" }],
  };
  const url = `${baseUrl}/solicitud/7/detalle/cargue-masivo`;

  it("envía base64data, enlace_plantilla y UsuarioCreacionId sin el prefijo data:", () => {
    service
      .cargarPlantilla(7, {
        ...cuerpo,
        base64data:
          "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,UEsDBA==",
      })
      .subscribe();

    const request = http.expectOne(url);
    expect(request.request.method).toBe("POST");
    expect(request.request.body).toEqual(cuerpo);
    request.flush(
      { Success: true, Status: "201", Message: "", Data: lote },
      { status: 201, statusText: "Created" },
    );
  });

  it("emite estado 201 con el lote cuando todas las filas se crean", () => {
    let resultado: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe((r) => (resultado = r));

    http.expectOne(url).flush(
      { Success: true, Status: "201", Message: "", Data: lote },
      { status: 201, statusText: "Created" },
    );

    expect(resultado).toEqual({ estado: 201, lote });
  });

  it("emite estado 206 con el lote cuando hay filas rechazadas", () => {
    let resultado: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe((r) => (resultado = r));

    http.expectOne(url).flush(
      {
        Success: false,
        Status: "206",
        Message: "Cargue procesado con filas rechazadas",
        Data: lote,
        MetaData: { Errors: [] },
      },
      { status: 206, statusText: "Partial Content" },
    );

    expect(resultado).toEqual({ estado: 206, lote });
  });

  it("trata un 201 sin lote válido como respuesta no válida", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http.expectOne(url).flush(
      { Success: true, Status: "201", Message: "", Data: null },
      { status: 201, statusText: "Created" },
    );

    expect(error).toBeInstanceOf(CargueMasivoError);
    expect((error as CargueMasivoError).status).toBe(0);
  });

  it("responde error 400 con el mensaje del MID y sin lote", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http.expectOne(url).flush(
      {
        Success: false,
        Status: "400",
        Message: "enlace_plantilla es obligatorio",
        Data: null,
      },
      { status: 400, statusText: "Bad Request" },
    );

    expect(error).toBeInstanceOf(CargueMasivoError);
    const fallo = error as CargueMasivoError;
    expect(fallo.status).toBe(400);
    expect(fallo.message).toBe("enlace_plantilla es obligatorio");
    expect(fallo.lote).toBeNull();
    expect(fallo.resultadoDesconocido).toBe(false);
  });

  it("responde 502 con el lote cuando el resultado no quedó registrado", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http.expectOne(url).flush(
      {
        Success: false,
        Status: "502",
        Message:
          "El cargue se procesó, pero su resultado no quedó registrado. Revise el resumen en Data",
        Data: lote,
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    const fallo = error as CargueMasivoError;
    expect(fallo.status).toBe(502);
    expect(fallo.lote).toEqual(lote);
    expect(fallo.resultadoDesconocido).toBe(false);
  });

  it("responde 502 sin lote cuando Parámetros o el CRUD fallan antes de crear ítems", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http.expectOne(url).flush(
      {
        Success: false,
        Status: "502",
        Message: "Parámetros no disponible",
        Data: null,
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    const fallo = error as CargueMasivoError;
    expect(fallo.status).toBe(502);
    expect(fallo.lote).toBeNull();
    expect(fallo.resultadoDesconocido).toBe(false);
  });

  it("marca el resultado como desconocido cuando no hay respuesta", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http.expectOne(url).error(new ProgressEvent("error"));

    const fallo = error as CargueMasivoError;
    expect(fallo.status).toBe(0);
    expect(fallo.resultadoDesconocido).toBe(true);
    expect(fallo.lote).toBeNull();
  });

  it("marca el resultado como desconocido cuando la pasarela responde 504", () => {
    let error: unknown;
    service.cargarPlantilla(7, cuerpo).subscribe({ error: (e) => (error = e) });

    http
      .expectOne(url)
      .flush(null, { status: 504, statusText: "Gateway Timeout" });

    const fallo = error as CargueMasivoError;
    expect(fallo.status).toBe(504);
    expect(fallo.resultadoDesconocido).toBe(true);
  });
});
});
