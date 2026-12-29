import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import type { DocumentoOfertaPersistido } from "../models/documentos.model";
import { urlBaseMid } from "./solicitud-cotizacion-mid.service";
import {
  DocumentosOfertaProveedorMidService,
  ErrorCargaDocumentoOferta,
  ErrorRechazoFuncionalDocumentoOferta,
} from "./documentos-oferta-proveedor-mid.service";

describe("DocumentosOfertaProveedorMidService", () => {
  let service: DocumentosOfertaProveedorMidService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DocumentosOfertaProveedorMidService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(DocumentosOfertaProveedorMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("lista documentos con GET y conserva los identificadores de asociación", () => {
    const documento = {
      DocumentoCotizacionId: 88,
      DocumentoId: 70,
      DocumentoRequeridoId: 5,
      TipoDocumentoCodigo: "DOC_REQ" as const,
      Nombre: "rut.pdf",
      MimeType: "application/pdf",
      FechaCreacion: "2026-12-08T10:30:00-05:00",
    };
    let resultado: readonly DocumentoOfertaPersistido[] | undefined;
    service.listar(35, 3, 77).subscribe((datos) => (resultado = datos));

    const request = http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Status: 200,
      Message: "",
      Data: [documento],
    });

    expect(resultado).toEqual([documento]);
  });

  it("obtiene CotizacionId desde OfertaDetalle.Id", () => {
    let resultado: number | undefined;
    service.obtenerCotizacionId(35, 3).subscribe((id) => (resultado = id));

    const request = http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/35/3`,
    );
    request.flush({
      Success: true,
      Status: "200",
      Message: "",
      Data: { Id: 77, SolicitudId: 35, ProveedorId: 3 },
    });

    expect(resultado).toBe(77);
  });

  it("carga con el nombre original reconocido y recibe la asociación", () => {
    let resultado: DocumentoOfertaPersistido | undefined;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe((documento) => (resultado = documento));

    const request = http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    );
    expect(request.request.method).toBe("POST");
    expect(request.request.body).toEqual({
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    });
    request.flush({
      Success: true,
      Status: "201",
      Message: "",
      Data: {
        DocumentoCotizacionId: 88,
        DocumentoId: 70,
        DocumentoRequeridoId: 5,
        TipoDocumentoCodigo: "DOC_REQ",
        Nombre: "Certificado_Experiencia_2026.pdf",
        MimeType: "application/pdf",
        FechaCreacion: "2026-12-08T10:30:00-05:00",
      },
    });

    expect(resultado?.Nombre).toBe("Certificado_Experiencia_2026.pdf");
  });

  it("interpreta un resultado parcial como incierto y no lo presenta como éxito", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "502",
        Message: "La asociación no pudo confirmarse.",
        Data: {
          ResultadoParcial: true,
          Etapa: "asociacion_cotizacion",
          EstadoGestor: "confirmada",
          EstadoReferencia: "confirmada",
          EstadoAsociacion: "desconocida",
          DocumentoId: 70,
        },
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    expect(error).toBeInstanceOf(ErrorCargaDocumentoOferta);
    expect(error).toMatchObject({
      resultadoIncierto: true,
      detalle: { Etapa: "asociacion_cotizacion", DocumentoId: 70 },
    });
  });

  it("permite reintentar solo ante un rechazo confirmado del Gestor", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "502",
        Message: "La operación documental fue rechazada.",
        Data: {
          ResultadoParcial: true,
          Etapa: "carga_gestor",
          EstadoGestor: "fallida",
          EstadoReferencia: "no_creada",
          EstadoAsociacion: "no_creada",
        },
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    expect(error).toBeInstanceOf(ErrorCargaDocumentoOferta);
    expect(error).toMatchObject({
      resultadoIncierto: false,
      permiteReintento: true,
      message: "Gestor rechazó el archivo; no se creó una referencia en Cotizaciones y el archivo no se cargó.",
    });
  });

  it("no recomienda reintentar si Gestor almacenó pero CRUD rechazó la referencia", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "502",
        Message: "Cotizaciones rechazó la referencia.",
        Data: {
          ResultadoParcial: true,
          Etapa: "referencia_cotizaciones",
          EstadoGestor: "confirmada",
          EstadoReferencia: "fallida",
          EstadoAsociacion: "no_creada",
        },
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    expect(error).toBeInstanceOf(ErrorCargaDocumentoOferta);
    expect(error).toMatchObject({
      resultadoIncierto: false,
      permiteReintento: false,
      message: "Gestor confirmó el archivo, pero Cotizaciones rechazó la creación de su referencia. El archivo puede quedar huérfano; no vuelva a enviarlo.",
    });
  });

  it("trata una pérdida de respuesta del MID como incierta", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "Certificado_Experiencia_2026.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).error(new ProgressEvent("error"));

    expect(error).toBeInstanceOf(ErrorCargaDocumentoOferta);
    expect(error).toMatchObject({
      resultadoIncierto: true,
      permiteReintento: false,
      status: 502,
    });
  });

  it("presenta 422 como rechazo funcional confirmado y conserva el mensaje", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "rut.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "422",
        Message: "La clasificación del requisito no coincide con su obligatoriedad",
        Data: null,
      },
      { status: 422, statusText: "Unprocessable Entity" },
    );

    expect(error).toBeInstanceOf(ErrorRechazoFuncionalDocumentoOferta);
    expect(error).toMatchObject({
      status: 422,
      message: "La clasificación del requisito no coincide con su obligatoriedad",
    });
  });

  it("presenta un requisito no disponible como rechazo confirmado", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "rut.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "404",
        Message: "El documento requerido no pertenece a la solicitud",
        Data: null,
      },
      { status: 404, statusText: "Not Found" },
    );

    expect(error).toBeInstanceOf(ErrorRechazoFuncionalDocumentoOferta);
    expect(error).toMatchObject({
      status: 404,
      message: "El documento requerido no pertenece a la solicitud",
    });
  });

  it("conserva los fallos 5xx externos como resultados inciertos", () => {
    let error: unknown;
    service.cargar(35, 3, 77, {
      DocumentoRequeridoId: 5,
      Nombre: "rut.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    }).subscribe({ error: (valor) => (error = valor) });

    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/35/3/77`,
    ).flush(
      {
        Success: false,
        Status: "502",
        Message: "No fue posible consultar los documentos de la oferta",
        Data: null,
      },
      { status: 502, statusText: "Bad Gateway" },
    );

    expect(error).toBeInstanceOf(ErrorCargaDocumentoOferta);
    expect(error).toMatchObject({
      resultadoIncierto: true,
      status: 502,
    });
  });

  it("descarga por DocumentoCotizacionId, no por DocumentoId", () => {
    let resultado: unknown;
    service.descargar(35, 3, 77, 88).subscribe((archivo) => (resultado = archivo));

    const request = http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/contenido/35/3/77/88`,
    );
    expect(request.request.method).toBe("GET");
    request.flush({
      Success: true,
      Status: 200,
      Message: "",
      Data: {
        Nombre: "rut.pdf",
        MimeType: "application/pdf",
        File: "dGVzdA==",
      },
    });

    expect(resultado).toEqual({
      Nombre: "rut.pdf",
      MimeType: "application/pdf",
      File: "dGVzdA==",
    });
  });

  it.each([
    [0, 3, 77],
    [35, -1, 77],
    [35, 3, 0],
  ])("rechaza identificadores inválidos sin llamar al MID (%p)", (...ids) => {
    let error: Error | undefined;
    service.listar(ids[0], ids[1], ids[2]).subscribe({
      error: (resultadoError: Error) => (error = resultadoError),
    });

    http.expectNone(() => true);
    expect(error?.message).toBe("Los identificadores de la oferta no son válidos.");
  });

  it("rechaza una respuesta de descarga sin archivo", () => {
    let error: Error | undefined;
    service.descargar(35, 3, 77, 88).subscribe({
      error: (resultadoError: Error) => (error = resultadoError),
    });
    http.expectOne(
      `${urlBaseMid()}/solicitud/oferta/documentos/contenido/35/3/77/88`,
    ).flush({
      Success: true,
      Status: 200,
      Message: "",
      Data: null,
    });

    expect(error?.message).toBe("No fue posible recuperar el documento de la oferta.");
  });
});
