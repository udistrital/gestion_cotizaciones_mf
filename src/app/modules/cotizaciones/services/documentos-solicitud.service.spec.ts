import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Observable, of, throwError } from "rxjs";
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
          {
            id: tipoDocumentoInformativoId,
            nombre: "DOCUMENTACIÓN INFORMATIVA",
            codigo: "DOC_INFOR",
          },
          { id: 5, nombre: "Documentación requerida", codigo: "DOC_REQ" },
          { id: 6, nombre: "Documentación complementaria", codigo: "DOC_COMP" },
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
      { codigoActivoRequerido: "DOC_INFOR" },
    );
  });

  it.each([
    ["DOC_REQ", 5],
    ["DOC_COMP", 6],
  ] as const)("resolves %s for the existing required-documents matrix", (codigo, id) => {
    let tipoDocumentoId: number | undefined;
    service.resolverTipoDocumentoId(codigo).subscribe((valor) => {
      tipoDocumentoId = valor;
    });

    expect(tipoDocumentoId).toBe(id);
    expect(catalogos.obtenerCatalogoParametro).toHaveBeenCalledWith(
      "TIP_DOC_COT",
      "COTIZACIONES",
      { codigoActivoRequerido: codigo },
    );
  });

  it("rejects an unsafe catalog ID before using it in a document request", () => {
    catalogos.obtenerCatalogoParametro.mockReturnValue(
      of([
        {
          id: Number.MAX_SAFE_INTEGER + 1,
          nombre: "DOCUMENTACIÓN INFORMATIVA",
          codigo: "DOC_INFOR",
        },
      ]),
    );
    let error: Error | undefined;

    service
      .resolverTipoDocumentoId("DOC_INFOR")
      .subscribe({ error: (value: Error) => (error = value) });

    http.expectNone(() => true);
    expect(error?.message).toBe(
      "El identificador del tipo DOC_INFOR no es válido.",
    );
  });

  it("sends the resolved catalog ID on upload without changing the body contract", async () => {
    const operacionId = "e72a6e9a-b951-4e51-95bd-68e47f30f308";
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
    service.cargar(12, archivo, operacionId).subscribe();

    try {
      await Promise.resolve();

      const request = http.expectOne(
        `${baseUrl}/solicitudes/documentos/12?tipoDocumentoId=${tipoDocumentoInformativoId}`,
      );
      expect(request.request.method).toBe("POST");
      expect(request.request.headers.get("X-Operacion-Id")).toBe(operacionId);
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
    } finally {
      lectorArchivo.mockRestore();
    }
  });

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
      "only provider document types",
      [
        { id: 5, codigo: "DOC_REQ", nombre: "Requerido" },
        { id: 6, codigo: "DOC_COMP", nombre: "Complementario" },
      ],
    ],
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

  it("does not enable upload with provider document types alone", () => {
    catalogos.obtenerCatalogoParametro.mockReturnValue(of([
      { id: 5, codigo: "DOC_REQ", nombre: "Requerido" },
      { id: 6, codigo: "DOC_COMP", nombre: "Complementario" },
    ]));
    let error: unknown;
    service.cargar(12, new File(["contenido"], "anexo.pdf"))
      .subscribe({ error: (value: unknown) => { error = value; } });

    expect(error).toBeInstanceOf(Error);
    http.expectNone((req) => req.method === "POST" &&
      req.url === `${baseUrl}/solicitudes/documentos/12`);
  });
});

describe("DocumentosSolicitudService con el catálogo de Parámetros", () => {
  let service: DocumentosSolicitudService;
  let catalogos: RegistroPersonaJuridicaCatalogosService;
  let http: HttpTestingController;
  const parametrosUrl = environment.PARAMETROS_SERVICE.replace(/\/+$/, "");
  const midUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        DocumentosSolicitudService,
        RegistroPersonaJuridicaCatalogosService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DocumentosSolicitudService);
    catalogos = TestBed.inject(RegistroPersonaJuridicaCatalogosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    jest.restoreAllMocks();
  });

  function responderCatalogo(activo: unknown, areaActivo: unknown = true): void {
    const pagina = (
      recurso: string,
      registro: Record<string, unknown>,
      respuestaValida = true,
    ) => {
      http.expectOne(
        (req) => req.url === `${parametrosUrl}/${recurso}` &&
          req.params.get("offset") === "0",
      ).flush({ Data: [registro] });
      if (respuestaValida) {
        http.expectOne(
          (req) => req.url === `${parametrosUrl}/${recurso}` &&
            req.params.get("offset") === "1",
        ).flush({ Data: [] });
      }
    };
    pagina("area_tipo", {
      Id: 1, CodigoAbreviacion: "COTIZACIONES", Activo: areaActivo,
    });
    pagina("tipo_parametro", {
      Id: 2, CodigoAbreviacion: "TIP_DOC_COT", Activo: true,
      AreaTipoId: { Id: 1 },
    });
    pagina("parametro", {
      Id: 73, Nombre: "Informativa", CodigoAbreviacion: "DOC_INFOR",
      TipoParametroId: { Id: 2 },
      ...(activo === undefined ? {} : { Activo: activo }),
    }, typeof activo !== "string");
  }

  const operaciones: Array<[string, (s: DocumentosSolicitudService) => Observable<unknown>]> = [
    ["listar", (s) => s.listar(12)],
    ["cargar", (s) => s.cargar(12, new File(["contenido"], "anexo.pdf"))],
    ["descargar", (s) => s.descargar(12, 7)],
    ["retirar", (s) => s.retirar(12, 7)],
  ];
  const estados: Array<[string, unknown]> = [
    ["ausente", undefined],
    ["nulo", null],
    ["falso", false],
    ["no booleano", "true"],
  ];

  it.each(operaciones.flatMap(([operacion, ejecutar]) =>
    estados.map(([estado, activo]) => [operacion, estado, ejecutar, activo] as const),
  ))("rechaza %s cuando Activo es %s", (_operacion, _estado, ejecutar, activo) => {
    let error: unknown;
    ejecutar(service).subscribe({ error: (value: unknown) => { error = value; } });
    responderCatalogo(activo);

    expect(error).toBeInstanceOf(Error);
    http.expectNone((req) => req.url.startsWith(`${midUrl}/solicitudes/documentos`));
  });

  it("permite el tipo explícitamente activo", () => {
    service.listar(12).subscribe();
    responderCatalogo(true);
    http.expectOne(
      `${midUrl}/solicitudes/documentos/12?tipoDocumentoId=73`,
    ).flush({ Success: true, Message: "", Data: [] });
  });

  it("rechaza el área sin estado activo explícito", () => {
    let error: unknown;
    service.listar(12).subscribe({ error: (value: unknown) => { error = value; } });
    responderCatalogo(true, null);
    expect(error).toBeInstanceOf(Error);
    http.expectNone((req) => req.url.startsWith(`${midUrl}/solicitudes/documentos`));
  });

  it("conserva la política previa para otros consumidores del catálogo", () => {
    let opciones: readonly { id: number }[] = [];
    catalogos.obtenerCatalogoParametro("TIP_DOC_COT", "COTIZACIONES")
      .subscribe((valor) => { opciones = valor; });
    responderCatalogo(undefined);
    expect(opciones).toEqual([expect.objectContaining({ id: 73 })]);
  });
});
