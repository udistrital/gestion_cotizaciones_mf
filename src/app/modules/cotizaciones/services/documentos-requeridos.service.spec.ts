import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  DocumentoRequeridoEntrada,
  DocumentoRequeridoRemoto,
  DocumentosRequeridosService,
} from "./documentos-requeridos.service";

describe("DocumentosRequeridosService", () => {
  let service: DocumentosRequeridosService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  const entrada: DocumentoRequeridoEntrada = {
    TipoDocumentoId: 3,
    Descripcion: "RUT con vigencia 2026",
    Obligatorio: true,
  };

  const remoto: DocumentoRequeridoRemoto = {
    Id: 7,
    SolicitudCotizacionId: 12,
    TipoDocumentoId: 3,
    Descripcion: "RUT con vigencia 2026",
    Obligatorio: true,
    Activo: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DocumentosRequeridosService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DocumentosRequeridosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe("listar", () => {
    it("consulta GET /documento/solicitud/{idSolicitud} y devuelve Data", () => {
      let resultado: readonly DocumentoRequeridoRemoto[] | undefined;
      service.listar(12).subscribe((datos) => (resultado = datos));

      const request = http.expectOne(`${baseUrl}/documento/solicitud/12`);
      expect(request.request.method).toBe("GET");
      request.flush({ Success: true, Status: 200, Message: "", Data: [remoto] });

      expect(resultado).toEqual([remoto]);
    });

    it("devuelve una lista vacía cuando Data llega en null", () => {
      let resultado: readonly DocumentoRequeridoRemoto[] | undefined;
      service.listar(12).subscribe((datos) => (resultado = datos));

      http
        .expectOne(`${baseUrl}/documento/solicitud/12`)
        .flush({ Success: true, Status: 200, Message: "", Data: null });

      expect(resultado).toEqual([]);
    });

    it("convierte Success false en error con el mensaje del MID", () => {
      let error: Error | undefined;
      service.listar(12).subscribe({ error: (e: Error) => (error = e) });

      http.expectOne(`${baseUrl}/documento/solicitud/12`).flush({
        Success: false,
        Status: 200,
        Message: "Respuesta inválida",
        Data: null,
      });

      expect(error?.message).toBe("Respuesta inválida");
    });

    it("propaga el error HTTP con el cuerpo del MID", () => {
      let status: number | undefined;
      let mensaje: string | undefined;
      service.listar(12).subscribe({
        error: (e) => {
          status = e.status;
          mensaje = e.error?.Message;
        },
      });

      http
        .expectOne(`${baseUrl}/documento/solicitud/12`)
        .flush(
          { Success: false, Status: 404, Message: "La solicitud no existe", Data: null },
          { status: 404, statusText: "Not Found" },
        );

      expect(status).toBe(404);
      expect(mensaje).toBe("La solicitud no existe");
    });
  });

  describe("crear", () => {
    it("envía POST /documento/solicitud/{idSolicitud} con el cuerpo", () => {
      let resultado: DocumentoRequeridoRemoto | undefined;
      service.crear(12, entrada).subscribe((dato) => (resultado = dato));

      const request = http.expectOne(`${baseUrl}/documento/solicitud/12`);
      expect(request.request.method).toBe("POST");
      expect(request.request.body).toEqual(entrada);
      request.flush({ Success: true, Status: 201, Message: "", Data: remoto });

      expect(resultado).toEqual(remoto);
    });

    it("falla si la respuesta no trae el Id del documento", () => {
      let error: Error | undefined;
      service.crear(12, entrada).subscribe({ error: (e: Error) => (error = e) });

      http
        .expectOne(`${baseUrl}/documento/solicitud/12`)
        .flush({ Success: true, Status: 201, Message: "", Data: null });

      expect(error?.message).toBe(
        "No fue posible registrar el documento requerido.",
      );
    });
  });

  describe("actualizar", () => {
    it("envía PUT /documento/solicitud/{idSolicitud}/{idDocumento}", () => {
      let resultado: DocumentoRequeridoRemoto | undefined;
      service.actualizar(12, 7, entrada).subscribe((dato) => (resultado = dato));

      const request = http.expectOne(`${baseUrl}/documento/solicitud/12/7`);
      expect(request.request.method).toBe("PUT");
      expect(request.request.body).toEqual(entrada);
      request.flush({ Success: true, Status: 200, Message: "", Data: remoto });

      expect(resultado).toEqual(remoto);
    });
  });

  describe("eliminar", () => {
    it("envía DELETE /documento/solicitud/{idSolicitud}/{idDocumento}", () => {
      let resultado: DocumentoRequeridoRemoto | undefined;
      service.eliminar(12, 7).subscribe((dato) => (resultado = dato));

      const request = http.expectOne(`${baseUrl}/documento/solicitud/12/7`);
      expect(request.request.method).toBe("DELETE");
      request.flush({
        Success: true,
        Status: 200,
        Message: "",
        Data: { ...remoto, Activo: false },
      });

      expect(resultado?.Activo).toBe(false);
    });
  });

  describe("validación de identificadores", () => {
    it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
      "rechaza el idSolicitud %p sin llamar al MID",
      (id) => {
        let error: Error | undefined;
        service.listar(id).subscribe({ error: (e: Error) => (error = e) });

        http.expectNone(() => true);
        expect(error?.message).toBe(
          "El identificador de la solicitud no es válido.",
        );
      },
    );

    it("rechaza un idDocumento inválido sin llamar al MID", () => {
      let error: Error | undefined;
      service.eliminar(12, 0).subscribe({ error: (e: Error) => (error = e) });

      http.expectNone(() => true);
      expect(error?.message).toBe(
        "El identificador del documento no es válido.",
      );
    });

    it("rechaza un idDocumento inseguro sin llamar al MID", () => {
      let error: Error | undefined;
      service
        .eliminar(12, Number.MAX_SAFE_INTEGER + 1)
        .subscribe({ error: (e: Error) => (error = e) });

      http.expectNone(() => true);
      expect(error?.message).toBe(
        "El identificador del documento no es válido.",
      );
    });

    it.each(["crear", "actualizar"] as const)(
      "rechaza TipoDocumentoId inseguro al %s sin llamar al MID",
      (operacion) => {
        let error: Error | undefined;
        const documento = {
          ...entrada,
          TipoDocumentoId: Number.MAX_SAFE_INTEGER + 1,
        };
        const peticion =
          operacion === "crear"
            ? service.crear(12, documento)
            : service.actualizar(12, 7, documento);

        peticion.subscribe({ error: (e: Error) => (error = e) });

        http.expectNone(() => true);
        expect(error?.message).toBe(
          "El identificador del tipo documental no es válido.",
        );
      },
    );
  });
});
