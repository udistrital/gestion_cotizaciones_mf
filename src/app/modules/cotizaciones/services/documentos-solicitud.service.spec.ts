import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import {
  TestBed,
  fakeAsync,
  flushMicrotasks,
} from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import { RegistroPersonaJuridicaCatalogosService } from "./catalogos/registro-persona-juridica-catalogos.service";
import { DocumentosSolicitudService } from "./documentos-solicitud.service";

describe("DocumentosSolicitudService routes", () => {
  let service: DocumentosSolicitudService;
  let http: HttpTestingController;
  let catalogos: { obtenerCatalogoParametro: jest.Mock };
  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
  const tipoDocumentoInformativoId = 73;

  beforeEach(() => {
    catalogos = {
      obtenerCatalogoParametro: jest.fn(() =>
        of([
          { id: 5, nombre: "Documentación requerida", codigo: "DOC_REQ" },
          {
            id: tipoDocumentoInformativoId,
            nombre: "DOCUMENTACIÓN INFORMATIVA",
            codigo: "DOC_INFOR",
          },
        ]),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        DocumentosSolicitudService,
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: catalogos,
        },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DocumentosSolicitudService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("resolves DOC_INFOR by code and adds its catalog ID to the listing", () => {
    service.listar(12).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/12?tipoDocumentoId=${tipoDocumentoInformativoId}`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({ Success: true, Message: "", Data: [] });
    expect(catalogos.obtenerCatalogoParametro).toHaveBeenCalledWith(
      "TIP_DOC_COT",
      "COTIZACIONES",
    );
  });

  it("sends the resolved catalog ID on upload without changing the body contract", fakeAsync(() => {
    const archivo = new File(["contenido"], "anexo.pdf", {
      type: "application/pdf",
    });
    const lectorArchivo = jest
      .spyOn(FileReader.prototype, "readAsDataURL")
      .mockImplementation(function (this: FileReader) {
        Object.defineProperty(this, "result", {
          configurable: true,
          value: `data:application/pdf;base64,${btoa("contenido")}`,
        });
        this.dispatchEvent(new Event("load"));
      });
    service.cargar(12, archivo).subscribe();
    flushMicrotasks();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/12?tipoDocumentoId=${tipoDocumentoInformativoId}`,
    );
    expect(request.request.method).toBe("POST");
    expect(request.request.body).toEqual({
      Nombre: "anexo.pdf",
      MimeType: "application/pdf",
      File: btoa("contenido"),
    });
    request.flush({
      Success: true,
      Message: "",
      Data: { Id: 7, Nombre: "anexo.pdf" },
    });
    flushMicrotasks();
    lectorArchivo.mockRestore();
  }));

  it("uses the resolved catalog ID when retrieving file content", () => {
    service.descargar(12, 7).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/contenido/12/7?tipoDocumentoId=${tipoDocumentoInformativoId}`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Message: "",
      Data: { Nombre: "anexo.pdf", MimeType: "application/pdf", File: "AA==" },
    });
  });

  it("uses the resolved catalog ID when removing the association", () => {
    service.retirar(12, 7).subscribe();

    const request = http.expectOne(
      `${baseUrl}/solicitudes/documentos/12/7?tipoDocumentoId=${tipoDocumentoInformativoId}`,
    );
    expect(request.request.method).toBe("DELETE");
    request.flush({ Success: true, Message: "", Data: null });
  });

  it.each([
    ["missing DOC_INFOR", []],
    [
      "duplicate DOC_INFOR",
      [
        { id: 73, codigo: "DOC_INFOR", nombre: "Informativa" },
        { id: 74, codigo: "DOC_INFOR", nombre: "Informativa duplicada" },
      ],
    ],
    [
      "invalid DOC_INFOR ID",
      [{ id: 0, codigo: "DOC_INFOR", nombre: "Informativa" }],
    ],
  ])("rejects a catalog with %s before making a MID request", (_case, opciones) => {
    catalogos.obtenerCatalogoParametro.mockReturnValue(of(opciones));
    let error: Error | undefined;

    service.listar(12).subscribe({ error: (value: Error) => (error = value) });

    expect(error).toBeInstanceOf(Error);
    http.expectNone(
      `${baseUrl}/solicitudes/documentos/12?tipoDocumentoId=${tipoDocumentoInformativoId}`,
    );
  });

  it("does not issue a MID request when the catalog request fails", () => {
    catalogos.obtenerCatalogoParametro.mockReturnValue(
      throwError(() => new Error("parámetros no disponible")),
    );
    let error: Error | undefined;

    service.listar(12).subscribe({ error: (value: Error) => (error = value) });

    expect(error?.message).toBe("parámetros no disponible");
    http.expectNone(`${baseUrl}/solicitudes/documentos/12`);
  });
});
