import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import { GestionDocumentalService } from "./gestion-documental.service";

describe("GestionDocumentalService", () => {
  let service: GestionDocumentalService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        GestionDocumentalService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(GestionDocumentalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("uses the supplied catalog ID without resolving or restricting its code", () => {
    service.listar(12, 8501).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/12?tipoDocumentoId=8501`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({ Success: true, Message: "", Data: [] });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an invalid solicitud ID %p without an HTTP request",
    (id) => {
      let error: Error | undefined;
      service.listar(id, 8501).subscribe({ error: (value: Error) => (error = value) });

      http.expectNone(() => true);
      expect(error?.message).toBe(
        "El identificador de solicitud no es válido.",
      );
    },
  );

  it("rejects an unsafe document ID for content and removal without HTTP requests", () => {
    const unsafeId = Number.MAX_SAFE_INTEGER + 1;
    let errorContenido: Error | undefined;
    let errorRetiro: Error | undefined;

    service.descargar(12, unsafeId, 8501).subscribe({
      error: (value: Error) => (errorContenido = value),
    });
    service.retirar(12, unsafeId, 8501).subscribe({
      error: (value: Error) => (errorRetiro = value),
    });

    http.expectNone(() => true);
    expect(errorContenido?.message).toBe(
      "El identificador de documento no es válido.",
    );
    expect(errorRetiro?.message).toBe(
      "El identificador de documento no es válido.",
    );
  });

  it("rejects an unsafe catalog ID without an HTTP request", () => {
    let error: Error | undefined;
    service.listar(12, Number.MAX_SAFE_INTEGER + 1).subscribe({
      error: (value: Error) => (error = value),
    });

    http.expectNone(() => true);
    expect(error?.message).toBe(
      "El identificador de tipo documental no es válido.",
    );
  });

  it("rejects an unsafe solicitud ID on upload without an HTTP request", async () => {
    const reader = jest
      .spyOn(FileReader.prototype, "readAsDataURL")
      .mockImplementation(function (this: FileReader) {
        Object.defineProperty(this, "result", {
          configurable: true,
          value: "data:application/pdf;base64,YQ==",
        });
        this.dispatchEvent(new Event("load"));
      });
    let error: Error | undefined;

    service
      .cargar(
        Number.MAX_SAFE_INTEGER + 1,
        8501,
        new File(["a"], "anexo.pdf", { type: "application/pdf" }),
        "e72a6e9a-b951-4e51-95bd-68e47f30f308",
      )
      .subscribe({ error: (value: Error) => (error = value) });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    http.expectNone(() => true);
    expect(error?.message).toBe(
      "El identificador de solicitud no es válido.",
    );
    reader.mockRestore();
  });
});
