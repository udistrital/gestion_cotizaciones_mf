import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed, fakeAsync, flushMicrotasks } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import { DocumentosSolicitudService } from "./documentos-solicitud.service";

describe("DocumentosSolicitudService routes", () => {
  let service: DocumentosSolicitudService;
  let http: HttpTestingController;
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DocumentosSolicitudService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DocumentosSolicitudService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("uses the solicitud ID as the final segment for listing", () => {
    service.listar("SOL-123").subscribe();

    const request = http.expectOne(`${baseUrl}/solicitudes/documentos/SOL-123`);
    expect(request.request.method).toBe("GET");
    request.flush({ Success: true, Message: "", Data: [] });
  });

  it("uses the solicitud ID as the final segment for upload", fakeAsync(() => {
    service.cargar("SOL-123", null, "operation-id", true).subscribe();
    flushMicrotasks();

    const request = http.expectOne(`${baseUrl}/solicitudes/documentos/SOL-123`);
    expect(request.request.method).toBe("POST");
    request.flush({
      Success: true,
      Message: "",
      Data: { Id: 7, Nombre: "anexo.pdf" },
    });
    flushMicrotasks();
  }));

  it("places the content action before both terminal identifiers", () => {
    service.descargar("SOL-123", 7).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/contenido/SOL-123/7`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Message: "",
      Data: { Nombre: "anexo.pdf", MimeType: "application/pdf", File: "AA==" },
    });
  });

  it("places solicitud and document IDs at the end for removal", () => {
    service.retirar("SOL-123", 7).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/SOL-123/7`,
    );
    expect(request.request.method).toBe("DELETE");
    request.flush({ Success: true, Message: "", Data: null });
  });
});
