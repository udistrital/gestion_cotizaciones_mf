import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import type {
  DetalleProveedorOferta,
  DocumentoOfertaResuelto,
} from "../models/detalle-proveedor-oferta.model";
import { filasItemsOferta } from "../models/detalle-proveedor-oferta.model";
import type {
  ListadoOfertasMid,
  OfertaDetalleMid,
} from "../models/oferta-mid.model";
import { tipoIvaDesdeTasa } from "../models/oferta-mid.model";
import type { ResultadoTableroOferentes } from "../models/oferente.model";
import type { SolicitudDetalle } from "../models/solicitud.model";
import { OferentesServiceMid } from "./oferentes-mid.service";
import { OfertasMidService } from "./ofertas-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";
import { SolicitudesService } from "./solicitudes.service";

const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
const urlListado = `${baseUrl}/solicitud/35/oferta`;

/**
 * Solicitud tal como llega del MID: sin ítems ni proveedores objetivo. En la
 * URL del MF se identifica por su número; el MID usa el id numérico.
 */
const solicitud = {
  id: "PRUEBA-115-A",
  mid: { versionId: 40, solicitudId: 35, estadoId: 8198 },
  cierre: "2026-12-10",
  items: [],
  proveedores: null,
} as unknown as SolicitudDetalle;

function ok<T>(Data: T) {
  return { Success: true, Status: "200", Message: "ok", Data };
}

/** Respuesta real del MID para la solicitud 35 (semilla de la #115). */
function listado(visibles = true): ListadoOfertasMid {
  return {
    SolicitudId: 35,
    OfertasVisibles: visibles,
    Conteos: visibles
      ? { Invitados: 3, ConOferta: 2, SinOferta: 1 }
      : { Invitados: 3, ConOferta: null, SinOferta: null },
    Invitaciones: [
      {
        InvitacionId: 1,
        ProveedorId: 1001,
        FechaInvitacion: "2026-12-01T08:00:00-05:00",
        TieneOferta: visibles ? true : null,
        Oferta: visibles
          ? {
              Id: 1,
              VersionId: 2,
              NumeroVersion: 2,
              CantidadVersiones: 2,
              FechaEnvio: "2026-12-08T05:30:00-05:00",
              FechaVencimiento: "2027-01-30T19:00:00-05:00",
              ItemsCotizados: 3,
              ItemsSolicitud: 3,
              Documentos: 2,
              Totales: { Subtotal: 36800000, Iva: 6992000, Total: 43792000 },
            }
          : null,
      },
      {
        InvitacionId: 2,
        ProveedorId: 1003,
        FechaInvitacion: "2026-12-01T08:00:00-05:00",
        TieneOferta: visibles ? true : null,
        Oferta: visibles
          ? {
              Id: 2,
              VersionId: 3,
              NumeroVersion: 1,
              CantidadVersiones: 1,
              FechaEnvio: "2026-12-09T11:45:00-05:00",
              FechaVencimiento: "2027-02-14T19:00:00-05:00",
              ItemsCotizados: 2,
              ItemsSolicitud: 3,
              Documentos: 1,
              Totales: { Subtotal: 37000000, Iva: 1550000, Total: 38550000 },
            }
          : null,
      },
      {
        InvitacionId: 3,
        ProveedorId: 1004,
        FechaInvitacion: "2026-12-01T08:00:00-05:00",
        TieneOferta: visibles ? false : null,
        Oferta: null,
      },
    ],
  };
}

function item(det: number, cantidad: number, valor: number | null, iva: number) {
  const subtotal = (valor ?? 0) * cantidad;
  return {
    Id: det * 10,
    DetCotizacionId: det * 100,
    DetSolicitudCotizacionId: det,
    Nombre: `Ítem ${det}`,
    Descripcion: `Descripción ${det}`,
    Cantidad: cantidad,
    UnidadMedidaId: 1,
    ValorUnitario: valor,
    Iva: iva,
    FichaTecnica: valor === null ? "" : `Ficha ${det}`,
    Cotizado: valor !== null,
    Subtotal: subtotal,
    ValorIva: subtotal * iva,
    Total: subtotal * (1 + iva),
  };
}

/** Oferta vigente (v2) del proveedor 1001. */
function detalle1001(): OfertaDetalleMid {
  return {
    Id: 1,
    SolicitudId: 35,
    ProveedorId: 1001,
    InvitacionId: 1,
    Version: {
      Id: 2,
      Numero: 2,
      Vigente: true,
      AnteriorId: 1,
      FechaEnvio: "2026-12-08T05:30:00-05:00",
      FechaVencimiento: "2027-01-07T05:30:00-05:00",
      Descripcion: "Oferta ajustada",
      InformacionEntrega: "Entrega en 15 días",
      Descuentos: "2% por pronto pago",
      Observaciones: "Incluye <instalación>",
      SoporteCotizacion: "soporte.pdf",
    },
    Versiones: [
      { Id: 1, Numero: 1, FechaEnvio: "2026-12-05T09:00:00-05:00", Vigente: false },
      { Id: 2, Numero: 2, FechaEnvio: "2026-12-08T05:30:00-05:00", Vigente: true },
    ],
    Items: [item(2, 10, 2000000, 0.19), item(3, 10, 1500000, 0.19), item(4, 1, 1800000, 0.19)],
    Totales: { Subtotal: 36800000, Iva: 6992000, Total: 43792000 },
    Documentos: [
      {
        Id: 7,
        DocumentoRequeridoId: 3,
        Descripcion: "RUT",
        Obligatorio: true,
        DocumentoId: 70,
        TipoDocumentoId: 1,
        Enlace: "ofertas/1001/rut.pdf",
        FechaCreacion: "2026-12-08T05:30:00-05:00",
      },
      {
        Id: 8,
        DocumentoRequeridoId: 4,
        Descripcion: "Catálogo",
        Obligatorio: false,
        DocumentoId: 80,
        TipoDocumentoId: 1,
        Enlace: "ofertas/1001/catalogo.exe",
        FechaCreacion: "2026-12-08T05:30:00-05:00",
      },
    ],
  };
}

describe("OferentesServiceMid", () => {
  let service: OferentesServiceMid;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        OferentesServiceMid,
        OfertasMidService,
        { provide: SolicitudesService, useValue: {} },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(OferentesServiceMid);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function tablero(criterios = {}, pagina = 0, porPagina = 10, visibles = true) {
    let resultado: ResultadoTableroOferentes | undefined;
    service.listar(solicitud, criterios, pagina, porPagina).subscribe((r) => (resultado = r));
    const req = http.expectOne(urlListado);
    expect(req.request.method).toBe("GET");
    req.flush(ok(listado(visibles)));
    return resultado!;
  }

  function detalle(proveedorId: string): {
    resultado: DetalleProveedorOferta | null | undefined;
    error: SolicitudCotizacionMidError | undefined;
  } {
    const salida: {
      resultado: DetalleProveedorOferta | null | undefined;
      error: SolicitudCotizacionMidError | undefined;
    } = { resultado: undefined, error: undefined };
    service.obtenerDetalleProveedor(solicitud, proveedorId).subscribe({
      next: (r) => (salida.resultado = r),
      error: (e: SolicitudCotizacionMidError) => (salida.error = e),
    });
    return salida;
  }

  describe("tablero (S-07)", () => {
    it("muestra los invitados con su oferta vigente", () => {
      const r = tablero();
      expect(r.total).toBe(3);
      expect(r.conteos).toEqual(
        expect.objectContaining({ notificados: 3, cotizaciones: 2, sinOferta: 1 }),
      );
      const [primero, segundo, tercero] = r.oferentes;
      expect(primero.proveedor.id).toBe("1003");
      expect(primero.estado).toBe("cotizo");
      expect(primero.respuesta?.total).toBe(38550000);
      expect(segundo.proveedor.id).toBe("1001");
      expect(segundo.estado).toBe("modifico");
      expect(segundo.respuesta?.version).toBe("v2");
      expect(segundo.respuesta?.radicado).toBe("OF-1");
      expect(tercero.proveedor.id).toBe("1004");
      expect(tercero.estado).toBe("sin-respuesta");
      expect(tercero.respuesta).toBeNull();
    });

    it("no inventa los datos del proveedor que el MID no entrega", () => {
      const [primero] = tablero().oferentes;
      expect(primero.proveedor.nombre).toBe("Proveedor 1003");
      expect(primero.proveedor.nit).toBe("Sin información");
    });

    it("antes del cierre no muestra respuestas (RN-29)", () => {
      const r = tablero({}, 0, 10, false);
      expect(r.total).toBe(3);
      expect(r.conteos.cotizaciones).toBe(0);
      expect(r.oferentes.every((o) => o.respuesta === null && o.estado === "notificado")).toBe(true);
    });

    it("no revela una oferta que llegue antes del cierre", () => {
      let resultado: ResultadoTableroOferentes | undefined;
      service.listar(solicitud, {}, 0, 10).subscribe((r) => (resultado = r));
      http.expectOne(urlListado).flush(ok({ ...listado(), OfertasVisibles: false }));
      expect(resultado?.oferentes.every((o) => o.respuesta === null)).toBe(true);
    });

    it("filtra y pagina sobre todos los invitados", () => {
      const conOferta = tablero({ participacion: "con-cotizacion" });
      expect(conOferta.oferentes.map((o) => o.proveedor.id)).toEqual(["1003", "1001"]);

      const busqueda = tablero({ busqueda: "proveedor 1004" });
      expect(busqueda.oferentes.map((o) => o.proveedor.id)).toEqual(["1004"]);

      const pagina = tablero({}, 1, 2);
      expect(pagina.total).toBe(3);
      expect(pagina.oferentes.map((o) => o.proveedor.id)).toEqual(["1004"]);
    });

    it("no consulta el MID si la solicitud no tiene su id", () => {
      let error: SolicitudCotizacionMidError | undefined;
      const sinMid = { ...solicitud, mid: undefined } as SolicitudDetalle;
      service.listar(sinMid, {}, 0, 10).subscribe({ error: (e) => (error = e) });
      http.expectNone(() => true);
      expect(error?.status).toBe(404);
    });

    it("propaga el error del MID", () => {
      let error: SolicitudCotizacionMidError | undefined;
      service.listar(solicitud, {}, 0, 10).subscribe({ error: (e) => (error = e) });
      http
        .expectOne(urlListado)
        .flush(
          { Success: false, Status: "403", Message: "No tiene permisos para consultar las ofertas" },
          { status: 403, statusText: "Forbidden" },
        );
      expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
      expect(error?.status).toBe(403);
      expect(error?.message).toBe("No tiene permisos para consultar las ofertas");
    });
  });

  describe("detalle (S-10)", () => {
    it("carga la oferta vigente con ítems, totales, documentos e historial", () => {
      const salida = detalle("1001");
      http.expectOne(urlListado).flush(ok(listado()));
      const req = http.expectOne(`${baseUrl}/solicitud/35/oferta/1001`);
      expect(req.request.method).toBe("GET");
      expect(req.request.params.has("version")).toBe(false);
      req.flush(ok(detalle1001()));

      const d = salida.resultado!;
      expect(d.oferente.proveedor.id).toBe("1001");
      expect(d.versionVigente).toBe("v2");
      expect(d.versionAnterior).toBe("v1");
      expect(d.oferta?.total).toBe(43792000);
      expect(d.oferta?.subtotal).toBe(36800000);
      expect(d.oferta?.iva).toBe(6992000);
      expect(d.oferta?.oferta.validezDias).toBe(30);
      expect(d.oferta?.oferta.condicionesComerciales).toBe("Entrega en 15 días. 2% por pronto pago");
      expect(d.oferta?.oferta.observacionesProponenteHtml).toBe("<p>Incluye &lt;instalación&gt;</p>");
      expect(d.historial.map((e) => e.resultado)).toEqual(["Versión vigente", "Versión anterior"]);
      // Mismo orden que el tablero: 1003, 1001, 1004.
      expect(d.navegacion).toEqual({
        indice: 2,
        total: 3,
        anterior: { id: "1003", nombre: "Proveedor 1003" },
        siguiente: { id: "1004", nombre: "Proveedor 1004" },
      });

      expect(d.documentos.map((doc) => [doc.id, doc.nombreArchivo, doc.clasificacion, doc.formatoValido]))
        .toEqual([
          ["7", "rut.pdf", "obligatorio", true],
          ["8", "catalogo.exe", "complementario", false],
        ]);

      // La tabla de ítems sale de la oferta: la solicitud del MID no los trae.
      const filas = filasItemsOferta({ items: d.itemsSolicitud! }, d.oferta!);
      expect(filas.map((f) => f.item.nombre)).toEqual(["Ítem 2", "Ítem 3", "Ítem 4"]);
      expect(filas.reduce((suma, f) => suma + f.total, 0)).toBeCloseTo(43792000, 0);
    });

    it("un invitado sin oferta no consulta el detalle", () => {
      const salida = detalle("1004");
      http.expectOne(urlListado).flush(ok(listado()));
      expect(salida.resultado?.oferta).toBeNull();
      expect(salida.resultado?.documentos).toEqual([]);
      expect(salida.resultado?.historial).toEqual([]);
    });

    it("antes del cierre no consulta el detalle (RN-29)", () => {
      const salida = detalle("1001");
      http.expectOne(urlListado).flush(ok(listado(false)));
      expect(salida.resultado?.oferta).toBeNull();
    });

    it("un proveedor no invitado devuelve null", () => {
      const salida = detalle("1002");
      http.expectOne(urlListado).flush(ok(listado()));
      expect(salida.resultado).toBeNull();
    });

    it("una oferta que ya no existe se muestra como sin oferta", () => {
      const salida = detalle("1003");
      http.expectOne(urlListado).flush(ok(listado()));
      http
        .expectOne(`${baseUrl}/solicitud/35/oferta/1003`)
        .flush(
          { Success: false, Status: "404", Message: "El proveedor no ha enviado oferta" },
          { status: 404, statusText: "Not Found" },
        );
      expect(salida.error).toBeUndefined();
      expect(salida.resultado?.oferta).toBeNull();
    });

    it("propaga los demás errores del detalle", () => {
      const salida = detalle("1003");
      http.expectOne(urlListado).flush(ok(listado()));
      http
        .expectOne(`${baseUrl}/solicitud/35/oferta/1003`)
        .flush(
          { Success: false, Status: "502", Message: "No fue posible consultar las ofertas" },
          { status: 502, statusText: "Bad Gateway" },
        );
      expect(salida.resultado).toBeUndefined();
      expect(salida.error?.status).toBe(502);
    });

    it("no mezcla datos entre dos ofertas consultadas seguidas", () => {
      const primera = detalle("1001");
      http.expectOne(urlListado).flush(ok(listado()));
      http.expectOne(`${baseUrl}/solicitud/35/oferta/1001`).flush(ok(detalle1001()));

      const segunda = detalle("1004");
      http.expectOne(urlListado).flush(ok(listado()));

      expect(primera.resultado?.documentos).toHaveLength(2);
      expect(segunda.resultado?.oferente.proveedor.id).toBe("1004");
      expect(segunda.resultado?.documentos).toEqual([]);
      expect(segunda.resultado?.itemsSolicitud).toBeUndefined();
    });
  });

  describe("documentos de la oferta", () => {
    function documento(id: string): DocumentoOfertaResuelto | Error | undefined {
      let salida: DocumentoOfertaResuelto | Error | undefined;
      service.obtenerDocumentoOferta(solicitud, "1001", id, "ver").subscribe({
        next: (r) => (salida = r),
        error: (e: Error) => (salida = e),
      });
      http.expectOne(`${baseUrl}/solicitud/35/oferta/1001`).flush(ok(detalle1001()));
      return salida;
    }

    it("resuelve un documento válido con su enlace", () => {
      const r = documento("7") as DocumentoOfertaResuelto;
      expect(r.disponible).toBe(true);
      expect(r.mensaje).toContain("ofertas/1001/rut.pdf");
    });

    it("rechaza un formato no admitido (RN-41)", () => {
      const r = documento("8") as DocumentoOfertaResuelto;
      expect(r.disponible).toBe(false);
      expect(r.mensaje).toContain("RN-41");
    });

    it("falla si el documento no es de la oferta", () => {
      const r = documento("99");
      expect(r).toBeInstanceOf(Error);
      expect((r as Error).message).toBe("El documento solicitado no existe en la oferta radicada.");
    });
  });
});

describe("OfertasMidService", () => {
  let service: OfertasMidService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OfertasMidService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OfertasMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("pide una versión concreta cuando se indica", () => {
    service.obtener("35", "1001", 1).subscribe();
    const req = http.expectOne((r) => r.url === `${baseUrl}/solicitud/35/oferta/1001`);
    expect(req.request.params.get("version")).toBe("1");
    req.flush(ok(detalle1001()));
  });

  it("rechaza una respuesta que no cumple el contrato", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listar("35").subscribe({ error: (e) => (error = e) });
    http.expectOne(urlListado).flush(ok({ SolicitudId: 35 }));
    expect(error?.message).toBe("La respuesta del MID no contiene el listado de ofertas.");
  });

  it("traduce la falta de conexión", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.listar("35").subscribe({ error: (e) => (error = e) });
    http.expectOne(urlListado).error(new ProgressEvent("error"), { status: 0 });
    expect(error?.status).toBe(0);
    expect(error?.message).toContain("No fue posible conectar");
  });
});

describe("tipoIvaDesdeTasa", () => {
  it("convierte la tasa del MID al tipo de IVA del MF", () => {
    expect(tipoIvaDesdeTasa(0.19)).toBe("19");
    expect(tipoIvaDesdeTasa(0.05)).toBe("5");
    expect(tipoIvaDesdeTasa(0)).toBe("0");
  });
});
