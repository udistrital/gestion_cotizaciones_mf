import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import type { OfertaDetalleMid, OfertaRegistroMid } from "../models/oferta-mid.model";
import { OfertasMidService } from "./ofertas-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";

const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

function ok<T>(Data: T, Status = "200") {
  return { Success: true, Status, Message: "ok", Data };
}

const ofertaMid = {
  Id: 500,
  SolicitudId: 35,
  ProveedorId: 1001,
  InvitacionId: 1,
  Version: { Id: 600, Numero: 1, EstadoCodigo: "APLICANDO_POST" },
  Versiones: [],
  Items: [],
  Totales: { Subtotal: 0, Iva: 0, Total: 0 },
  Documentos: [],
} as unknown as OfertaDetalleMid;

const cuerpo: OfertaRegistroMid = {
  FechaVencimiento: "2027-01-31",
  Descripcion: null,
  InformacionEntrega: null,
  Descuentos: null,
  Observaciones: null,
  SoporteCotizacion: "6f1c0000-0000-4000-8000-000000000001",
  Items: [{ DetSolicitudCotizacionId: 1, ValorUnitario: 1000, Iva: 0.19, FichaTecnica: "Ficha" }],
  Documentos: [{ DocumentoRequeridoId: 51, Enlace: "gestor/rut", Nombre: "rut.pdf" }],
};

describe("OfertasMidService (proveedor)", () => {
  let service: OfertasMidService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OfertasMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("consulta la oferta propia con el id raíz y la versión opcional", () => {
    let resultado: OfertaDetalleMid | null | undefined;
    service.obtenerPropia(35).subscribe((r) => (resultado = r));
    http.expectOne(`${baseUrl}/solicitud/oferta/proveedor/35`).flush(ok(ofertaMid));
    expect(resultado?.Id).toBe(500);

    service.obtenerPropia(35, 600).subscribe();
    const req = http.expectOne((r) => r.url === `${baseUrl}/solicitud/oferta/proveedor/35`);
    expect(req.request.params.get("version")).toBe("600");
    req.flush(ok(ofertaMid));
  });

  it("devuelve null si el proveedor aún no registró oferta (404)", () => {
    let resultado: OfertaDetalleMid | null | undefined;
    service.obtenerPropia(35).subscribe((r) => (resultado = r));
    http
      .expectOne(`${baseUrl}/solicitud/oferta/proveedor/35`)
      .flush(
        { Success: false, Status: "404", Message: "El proveedor no ha registrado oferta en esta solicitud" },
        { status: 404, statusText: "Not Found" },
      );
    expect(resultado).toBeNull();
  });

  it("propaga el 403 del MID con su mensaje", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.obtenerPropia(35).subscribe({ error: (e) => (error = e) });
    http
      .expectOne(`${baseUrl}/solicitud/oferta/proveedor/35`)
      .flush(
        { Success: false, Status: "403", Message: "El proveedor no está invitado a la solicitud" },
        { status: 403, statusText: "Forbidden" },
      );
    expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    expect(error?.status).toBe(403);
    expect(error?.message).toBe("El proveedor no está invitado a la solicitud");
  });

  it("registra con POST y actualiza con PUT sobre el id raíz", () => {
    service.registrar(35, cuerpo).subscribe();
    const post = http.expectOne(`${baseUrl}/solicitud/oferta/35`);
    expect(post.request.method).toBe("POST");
    expect(post.request.body).toEqual(cuerpo);
    post.flush(ok(ofertaMid, "201"));

    service.actualizar(35, cuerpo).subscribe();
    const put = http.expectOne(`${baseUrl}/solicitud/oferta/35`);
    expect(put.request.method).toBe("PUT");
    expect(put.request.body).toEqual(cuerpo);
    put.flush(ok(ofertaMid));
  });

  it("reconfirma con PUT y solo Reconfirmar", () => {
    service.reconfirmar(35).subscribe();
    const put = http.expectOne(`${baseUrl}/solicitud/oferta/35`);
    expect(put.request.method).toBe("PUT");
    expect(put.request.body).toEqual({ Reconfirmar: true });
    put.flush(ok(ofertaMid));
  });

  it("envía la oferta con la acción ENVIAR", () => {
    let codigo: string | undefined;
    service.enviar(35).subscribe((cambio) => (codigo = cambio.EstadoNuevo.Codigo));
    const req = http.expectOne(`${baseUrl}/solicitud/oferta/estado/35`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ Accion: "ENVIAR", Justificacion: "" });
    req.flush(
      ok({
        SolicitudId: 35, OfertaId: 500, VersionId: 600, Accion: "ENVIAR",
        EstadoAnterior: { Id: 1, Codigo: "APLICANDO_POST" },
        EstadoNuevo: { Id: 2, Codigo: "OFERTA_ENVIADA_POST" },
        ResponsableTerceroId: 9001, Justificacion: "", FechaEnvio: "2026-12-15T10:00:00-05:00",
      }),
    );
    expect(codigo).toBe("OFERTA_ENVIADA_POST");
  });

  it("conserva el mensaje del 409 del MID al registrar", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.registrar(35, cuerpo).subscribe({ error: (e) => (error = e) });
    http
      .expectOne(`${baseUrl}/solicitud/oferta/35`)
      .flush(
        { Success: false, Status: "409", Message: "La fecha de cierre de la solicitud ya pasó; no se reciben ofertas" },
        { status: 409, statusText: "Conflict" },
      );
    expect(error?.status).toBe(409);
    expect(error?.message).toBe("La fecha de cierre de la solicitud ya pasó; no se reciben ofertas");
  });

  it("rechaza localmente un id de solicitud inválido sin llamar al MID", () => {
    let error: SolicitudCotizacionMidError | undefined;
    service.registrar(0, cuerpo).subscribe({ error: (e) => (error = e) });
    expect(error?.status).toBe(0);
    http.expectNone(() => true);
  });
});
