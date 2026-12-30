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
});
