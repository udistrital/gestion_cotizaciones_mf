import { TestBed } from "@angular/core/testing";
import { firstValueFrom, Observable, of } from "rxjs";
import type { DetalleInvitacionProveedor } from "../models/invitacion-proveedor.model";
import type { OfertaDetalleMid } from "../models/oferta-mid.model";
import { REQUISITO_SOPORTE_COTIZACION } from "../models/oferta-proveedor-mid.mapper";
import type { RespuestaProveedor } from "../models/respuesta-proveedor.model";
import {
  ArchivosOfertaService,
  ArchivosOfertaServicePendiente,
  type ArchivoOfertaCargado,
  type UsoArchivoOferta,
} from "./archivos-oferta.service";
import { OfertasMidService } from "./ofertas-mid.service";
import { RespuestaProveedorServiceMid } from "./respuesta-proveedor-mid.service";
import { SolicitudCotizacionMidService } from "./solicitud-cotizacion-mid.service";
import { SolicitudesService } from "./solicitudes.service";

function archivo(nombre: string): File {
  return new File(["contenido"], nombre, { type: "application/pdf" });
}

function oferta(codigo: string, cambios: Partial<OfertaDetalleMid> = {}): OfertaDetalleMid {
  return {
    Id: 500,
    SolicitudId: 35,
    ProveedorId: 1001,
    InvitacionId: 1,
    Version: {
      Id: 600, Numero: 1, Vigente: true, AnteriorId: null,
      FechaEnvio: "2026-12-10T10:00:00-05:00", FechaVencimiento: "2027-01-31T00:00:00-05:00",
      Descripcion: null, InformacionEntrega: null, Descuentos: null, Observaciones: null,
      SoporteCotizacion: "6f1c0000-0000-4000-8000-000000000600", EstadoId: 1, EstadoCodigo: codigo,
    },
    Versiones: [{ Id: 600, Numero: 1, FechaEnvio: "2026-12-10T10:00:00-05:00", Vigente: true }],
    Items: [
      {
        Id: 701, DetCotizacionId: 701, DetSolicitudCotizacionId: 1, Nombre: "Portátil", Descripcion: "",
        Cantidad: 10, UnidadMedidaId: 1, ValorUnitario: 1000, Iva: 0.19, FichaTecnica: "Core i7",
        Cotizado: true, Subtotal: 10000, ValorIva: 1900, Total: 11900,
      },
    ],
    Totales: { Subtotal: 10000, Iva: 1900, Total: 11900 },
    Documentos: [
      {
        Id: 31, DocumentoRequeridoId: 51, Descripcion: "RUT", Obligatorio: true, DocumentoId: 71,
        TipoDocumentoId: 4, Nombre: "rut.pdf", Enlace: "gestor/rut", FechaCreacion: "2026-12-10T10:00:00-05:00",
      },
    ],
    ...cambios,
  };
}

function respuesta(cambios: Partial<RespuestaProveedor> = {}): RespuestaProveedor {
  return {
    // El MF identifica la solicitud por la versión (40); el MID, por la raíz (35).
    id: "RESP-inv-40",
    solicitudId: "40",
    invitacionId: "inv-40",
    proveedorId: "900123",
    estado: "enviada",
    items: [{ itemId: "det-1", valorUnitario: 1000, iva: "19", nota: "Core i7" }],
    fechaVencimiento: "2027-01-31",
    descuentoPorcentaje: null,
    condicionesComerciales: "",
    modalidad: "individual",
    archivos: [
      { requisitoId: REQUISITO_SOPORTE_COTIZACION, archivo: archivo("cotizacion.pdf") },
      { requisitoId: "51", archivo: archivo("rut.pdf") },
    ],
    notaAdicional: "",
    total: 11900,
    version: "v1.0",
    revision: 1,
    versionSolicitudRespondida: "v1.0",
    versionesAnteriores: [],
    ...cambios,
  };
}

const detalle = {
  invitacion: { id: "inv-40", solicitudId: "40", estado: "aplicando" },
  solicitud: {
    id: "40",
    version: "v1.0",
    items: [{ id: "det-1", nombre: "Portátil", cantidad: 10 }],
    documentos: { anexos: [], requeridos: [{ id: "51", nombre: "RUT" }] },
  },
  yaRespondio: false,
  proveedor: { id: "" },
  adenda: null,
} as unknown as DetalleInvitacionProveedor;

/** Carga simulada que registra cada archivo recibido. */
class ArchivosFalsos extends ArchivosOfertaService {
  readonly cargas: { nombre: string; uso: UsoArchivoOferta }[] = [];
  cargar(_solicitudId: number, archivo: File, uso: UsoArchivoOferta): Observable<ArchivoOfertaCargado> {
    this.cargas.push({ nombre: archivo.name, uso });
    const n = this.cargas.length;
    return of({ uuid: `6f1c0000-0000-4000-8000-00000000000${n}`, enlace: `gestor/${archivo.name}`, nombre: archivo.name });
  }
}

describe("RespuestaProveedorServiceMid", () => {
  let service: RespuestaProveedorServiceMid;
  let mid: {
    obtenerPropia: jest.Mock;
    registrar: jest.Mock;
    actualizar: jest.Mock;
    enviar: jest.Mock;
  };
  let solicitudMid: { obtenerDetalle: jest.Mock };
  let archivos: ArchivosOfertaService;
  let llamadas: string[];

  function configurar(cargaArchivos: ArchivosOfertaService = new ArchivosFalsos()): void {
    llamadas = [];
    archivos = cargaArchivos;
    const registrar = (nombre: string, valor: unknown) =>
      jest.fn((...args: unknown[]) => {
        llamadas.push(`${nombre}(${args.filter((a) => typeof a === "number").join(",")})`);
        return of(valor);
      });
    mid = {
      obtenerPropia: registrar("obtenerPropia", null),
      registrar: registrar("registrar", oferta("APLICANDO_POST")),
      actualizar: registrar("actualizar", oferta("APLICANDO_POST")),
      enviar: registrar("enviar", { EstadoNuevo: { Codigo: "OFERTA_ENVIADA_POST" } }),
    };
    // Detalle de la versión 40: su solicitud raíz es la 35.
    solicitudMid = { obtenerDetalle: registrar("obtenerDetalle", { Id: 40, VersionId: 40, SolicitudId: 35 }) };
    TestBed.configureTestingModule({
      providers: [
        RespuestaProveedorServiceMid,
        { provide: OfertasMidService, useValue: mid },
        { provide: ArchivosOfertaService, useValue: archivos },
        { provide: SolicitudCotizacionMidService, useValue: solicitudMid },
        { provide: SolicitudesService, useValue: {} },
      ],
    });
    service = TestBed.inject(RespuestaProveedorServiceMid);
  }

  /** obtenerPropia devuelve, en orden, cada valor indicado. */
  function propiaDevuelve(...valores: (OfertaDetalleMid | null)[]): void {
    for (const valor of valores) {
      mid.obtenerPropia.mockImplementationOnce((...args: unknown[]) => {
        llamadas.push(`obtenerPropia(${args.filter((a) => typeof a === "number").join(",")})`);
        return of(valor);
      });
    }
  }

  describe("enviar", () => {
    beforeEach(() => configurar());

    it("sin oferta: valida, carga los archivos, registra y envía", async () => {
      propiaDevuelve(null, oferta("OFERTA_ENVIADA_POST"));

      const enviada = await firstValueFrom(service.enviar(respuesta()));

      expect(llamadas).toEqual(["obtenerDetalle(40)", "obtenerPropia(35)", "registrar(35)", "enviar(35)", "obtenerPropia(35)"]);
      expect((archivos as ArchivosFalsos).cargas).toEqual([
        { nombre: "cotizacion.pdf", uso: { tipo: "soporte" } },
        { nombre: "rut.pdf", uso: { tipo: "documento", documentoRequeridoId: 51 } },
      ]);
      const [, cuerpo] = mid.registrar.mock.calls[0];
      expect(cuerpo.SoporteCotizacion).toBe("6f1c0000-0000-4000-8000-000000000001");
      expect(cuerpo.Documentos).toEqual([{ DocumentoRequeridoId: 51, Enlace: "gestor/rut.pdf", Nombre: "rut.pdf" }]);
      expect(cuerpo.Items).toEqual([{ DetSolicitudCotizacionId: 1, ValorUnitario: 1000, Iva: 0.19, FichaTecnica: "Core i7" }]);
      expect(enviada).toMatchObject({ estado: "enviada", radicado: "OF-500", total: 11900, solicitudId: "40" });
    });

    it("con un borrador en el MID lo corrige (PUT) en vez de registrar", async () => {
      propiaDevuelve(oferta("APLICANDO_POST"), oferta("OFERTA_ENVIADA_POST"));

      await firstValueFrom(service.enviar(respuesta()));

      expect(llamadas).toEqual(["obtenerDetalle(40)", "obtenerPropia(35)", "actualizar(35)", "enviar(35)", "obtenerPropia(35)"]);
      expect(mid.registrar).not.toHaveBeenCalled();
    });

    it("con la oferta ya enviada no carga archivos ni escribe", async () => {
      propiaDevuelve(oferta("OFERTA_ENVIADA_POST"));

      await expect(firstValueFrom(service.enviar(respuesta()))).rejects.toThrow(/ya fue enviada/);
      expect((archivos as ArchivosFalsos).cargas).toHaveLength(0);
      expect(mid.registrar).not.toHaveBeenCalled();
      expect(mid.enviar).not.toHaveBeenCalled();
    });

    it("una respuesta incompleta falla antes de consultar el MID", async () => {
      service.obtenerBase(detalle, "900123").subscribe();
      llamadas.length = 0;
      const sinFicha = respuesta({ items: [{ itemId: "det-1", valorUnitario: 1000, iva: "19", nota: "" }] });

      await expect(firstValueFrom(service.enviar(sinFicha))).rejects.toThrow("Falta en: Portátil.");
      expect(llamadas).toEqual([]);
    });
  });

  it("sin la carga de archivos habilitada no registra nada", async () => {
    configurar(new ArchivosOfertaServicePendiente());
    propiaDevuelve(null);

    await expect(firstValueFrom(service.enviar(respuesta()))).rejects.toThrow(/aún no está disponible/);
    expect(mid.registrar).not.toHaveBeenCalled();
    expect(mid.enviar).not.toHaveBeenCalled();
  });

  describe("actualizar", () => {
    beforeEach(() => configurar());

    it("ajusta con la oferta completa y solo los documentos cambiados", async () => {
      const ajustada = oferta("AJUSTE_CONF_POST", {
        Version: { ...oferta("AJUSTE_CONF_POST").Version, Id: 610, Numero: 2 },
        Versiones: [
          { Id: 600, Numero: 1, FechaEnvio: "2026-12-10T10:00:00-05:00", Vigente: false },
          { Id: 610, Numero: 2, FechaEnvio: "2026-12-13T10:00:00-05:00", Vigente: true },
        ],
        Totales: { Subtotal: 9000, Iva: 1710, Total: 10710 },
      });
      // Anterior, ajustada (vigente) y la versión 1 para su total.
      propiaDevuelve(oferta("OFERTA_ENVIADA_POST"), ajustada, oferta("OFERTA_ENVIADA_POST"));
      const conRadicados = respuesta({
        archivos: [
          { requisitoId: REQUISITO_SOPORTE_COTIZACION, radicadoId: "6f1c0000-0000-4000-8000-000000000600" },
          { requisitoId: "51", radicadoId: "gestor/rut", nombre: "rut.pdf" },
        ],
      });

      const resultado = await firstValueFrom(service.actualizar(conRadicados));

      expect(llamadas).toEqual([
        "obtenerDetalle(40)",
        "obtenerPropia(35)",
        "actualizar(35)",
        "obtenerPropia(35)",
        "obtenerPropia(35,600)",
      ]);
      const [, cuerpo] = mid.actualizar.mock.calls[0];
      expect(cuerpo.SoporteCotizacion).toBe("6f1c0000-0000-4000-8000-000000000600");
      // El documento ya radicado no viaja: el MID lo conserva.
      expect(cuerpo.Documentos).toEqual([]);
      expect((archivos as ArchivosFalsos).cargas).toHaveLength(0);
      expect(resultado.totalAnterior).toBe(11900);
      expect(resultado.respuesta).toMatchObject({ version: "v2", total: 10710 });
      expect(resultado.respuesta.versionesAnteriores).toEqual([
        expect.objectContaining({ version: "v1", total: 11900 }),
      ]);
    });

    it("sin oferta enviada no escribe", async () => {
      propiaDevuelve(oferta("APLICANDO_POST"));
      await expect(firstValueFrom(service.actualizar(respuesta()))).rejects.toThrow(/No existe una respuesta enviada/);
      expect(mid.actualizar).not.toHaveBeenCalled();
    });
  });

  describe("lecturas", () => {
    beforeEach(() => configurar());

    it("obtenerBase devuelve el borrador del MID para precargar el formulario", async () => {
      propiaDevuelve(oferta("APLICANDO_POST"));
      const base = await firstValueFrom(service.obtenerBase(detalle, "900123"));
      expect(base.respuesta?.estado).toBe("borrador");
      expect(base.items).toBe(detalle.solicitud.items);
      expect(base.documentos).toEqual([{ id: "51", nombre: "RUT" }]);
    });

    it("obtenerMiCotizacion solo muestra la oferta enviada", async () => {
      propiaDevuelve(oferta("APLICANDO_POST"), oferta("OFERTA_ENVIADA_POST"));
      expect(await firstValueFrom(service.obtenerMiCotizacion(detalle, "900123"))).toBeNull();
      expect((await firstValueFrom(service.obtenerMiCotizacion(detalle, "900123")))?.estado).toBe("enviada");
      // El id raíz de la versión se consulta una sola vez.
      expect(solicitudMid.obtenerDetalle).toHaveBeenCalledTimes(1);
      expect(llamadas).toEqual(["obtenerDetalle(40)", "obtenerPropia(35)", "obtenerPropia(35)"]);
    });

    it("el borrador de una solicitud del MID queda en este equipo", async () => {
      await firstValueFrom(service.guardarBorrador(respuesta()));
      await firstValueFrom(service.eliminarBorrador("40", "900123"));
      expect(llamadas).toEqual([]);
    });
  });
});
