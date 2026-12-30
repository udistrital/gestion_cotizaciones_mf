import { TestBed, fakeAsync, tick } from "@angular/core/testing";
import { firstValueFrom, Observable, of, throwError } from "rxjs";
import type { CambioEstadoEntradaMid, CambioEstadoMid } from "../models/cambio-estado-mid.model";
import type { FiltroListadoMid, SolicitudResumenMid } from "../models/solicitud-listado-mid.model";
import type { ResultadoListado, SolicitudDetalle } from "../models/solicitud.model";
import { SolicitudesListadoMidService } from "./solicitudes-listado-mid.service";
import { SolicitudesServiceMid } from "./solicitudes-mid.service";
import { EstadoSolicitudMidService } from "./estado-solicitud-mid.service";
import { SolicitudCotizacionMidError, SolicitudCotizacionMidService } from "./solicitud-cotizacion-mid.service";
import { DependenciasService } from "./dependencias.service";
import { OfertasMidService } from "./ofertas-mid.service";

function fila(id: number, codigo: string): SolicitudResumenMid {
  return {
    SolicitudId: id,
    VersionId: id + 100,
    NumeroSolicitud: `SOL-${id}`,
    Vigencia: 2026,
    Titulo: `Solicitud ${id}`,
    FechaApertura: null,
    FechaCierre: null,
    EstadoId: 8000 + id,
    EstadoCodigo: codigo,
    UnidadEjecutoraId: null,
    DependenciaSolicitanteId: null,
    OrdenadorGastoId: null,
    FechaModificacion: "2026-12-14T10:00:00-05:00",
  };
}

describe("SolicitudesServiceMid.listar", () => {
  let service: SolicitudesServiceMid;
  let filtros: FiltroListadoMid[];

  beforeEach(() => {
    filtros = [];
    const listadoFalso = {
      listar: (filtro: FiltroListadoMid) => {
        filtros.push(filtro);
        return of({ Solicitudes: [fila(1, "BORRADOR_COT"), fila(2, "VALIDADA")], Total: 2 });
      },
    };
    TestBed.configureTestingModule({
      providers: [
        SolicitudesServiceMid,
        { provide: SolicitudesListadoMidService, useValue: listadoFalso },
      ],
    });
    service = TestBed.inject(SolicitudesServiceMid);
  });

  it("muestra solo las solicitudes del MID con estado traducido", () => {
    let resultado: ResultadoListado | undefined;
    service.listar({ vigencia: "2026" }, 2, 10).subscribe((r) => (resultado = r));
    expect(resultado?.solicitudes.map((s) => s.id)).toEqual(["SOL-1"]);
    expect(resultado?.total).toBe(2);
    expect(filtros[0]).toEqual({ vigencia: 2026, estado: undefined, busqueda: undefined, limit: 10, offset: 20 });
  });

  it("traduce el filtro de estado y no filtra la vigencia histórica", () => {
    service.listar({ vigencia: "historico", estado: "enviada-proveedores", busqueda: "papel" }, 0, 25).subscribe();
    expect(filtros[0]).toEqual({ vigencia: undefined, estado: "ENVIADA_PROV_COT", busqueda: "papel", limit: 25, offset: 0 });
  });

  it("lista los ejemplos de la capa mock sin consultar el MID", fakeAsync(() => {
    let resultado: ResultadoListado | undefined;
    service.listarEjemplos({}, 0, 1000).subscribe((r) => (resultado = r));
    tick(700);

    expect(filtros).toHaveLength(0);
    expect(resultado?.solicitudes.length).toBeGreaterThan(4);
    expect(resultado?.solicitudes.every((s) => !s.mid)).toBe(true);
    expect(
      resultado?.solicitudes.some((s) => s.estado === "en-evaluacion"),
    ).toBe(true);
    expect(
      resultado?.solicitudes.some((s) => s.estado === "adjudicada"),
    ).toBe(true);
  }));

  it("expone el historial de versiones de ejemplo sin consultar el MID", () => {
    const versiones = service.listarVersionesEjemplo("SOL-2026-0042");
    expect(versiones.map((v) => v.etiqueta)).toEqual([
      "v1.0",
      "v2.0",
      "v3.0",
      "v4.0",
    ]);
    expect(versiones.map((v) => v.id)).toEqual([
      "SOL-2026-0042-v1",
      "SOL-2026-0042-v2",
      "SOL-2026-0042-v3",
      "SOL-2026-0042",
    ]);
    expect(versiones.at(-1)?.vigente).toBe(true);
    expect(filtros).toHaveLength(0);
  });

  it("devuelve una lista vacía sin consultar el MID si el filtro no se puede aplicar", () => {
    const casos = [{ estado: "PUBLICADA" }, { estado: "ABIERTA" }, { unidadEjecutora: "RECTORIA" }, { tipoCotizacion: "bienes" }];
    for (const criterios of casos) {
      let resultado: ResultadoListado | undefined;
      service.listar(criterios, 0, 10).subscribe((r) => (resultado = r));
      expect(resultado).toEqual({ solicitudes: [], total: 0 });
    }
    expect(filtros).toHaveLength(0);
  });
});

describe("SolicitudesServiceMid.obtenerPorId", () => {
  let service: SolicitudesServiceMid;
  let filtros: FiltroListadoMid[];
  let respuesta: SolicitudResumenMid[];

  beforeEach(() => {
    filtros = [];
    respuesta = [];
    const listadoFalso = {
      listar: (filtro: FiltroListadoMid) => {
        filtros.push(filtro);
        return of({ Solicitudes: respuesta, Total: respuesta.length });
      },
    };
    TestBed.configureTestingModule({
      providers: [
        SolicitudesServiceMid,
        { provide: SolicitudesListadoMidService, useValue: listadoFalso },
      ],
    });
    service = TestBed.inject(SolicitudesServiceMid);
  });

  it("usa la fila del último listado sin volver a consultar el MID", () => {
    respuesta = [fila(4, "ENVIADA_PROV_COT")];
    service.listar({}, 0, 10).subscribe();
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(filtros).toHaveLength(1);
    expect(detalle?.estado).toBe("enviada-proveedores");
    expect(detalle?.mid).toEqual({ versionId: 104, solicitudId: 4, estadoId: 8004 });
  });

  it("consulta el MID por número si la fila no está en memoria", () => {
    respuesta = [fila(4, "ENVIADA_PROV_COT")];
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(filtros[0]).toEqual({ numero: "SOL-4", limit: 1, offset: 0 });
    expect(detalle?.titulo).toBe("Solicitud 4");
  });

  it("resuelve el detalle de una versión histórica mock si el MID no la encuentra", fakeAsync(() => {
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-2026-0042-v1").subscribe((d) => (detalle = d));
    tick(700);

    expect(detalle?.id).toBe("SOL-2026-0042-v1");
    expect(detalle?.version).toBe("v1.0");
    expect(detalle?.registroActual).toBe(false);
  }));

  it("no interpreta un id entero (el de la versión) como Id de la solicitud", () => {
    respuesta = [{ ...fila(7, "BORRADOR_COT"), NumeroSolicitud: null }];
    let detalle: SolicitudDetalle | null | undefined;
    service.listar({}, 0, 10).subscribe();
    service.obtenerPorId("7").subscribe((d) => (detalle = d));
    expect(detalle).toBeNull();
    expect(filtros).toHaveLength(1);
  });

  it("devuelve null si la solicitud no existe o su estado no se muestra", fakeAsync(() => {
    const resultados: (SolicitudDetalle | null)[] = [];
    service.obtenerPorId("SOL-999").subscribe((d) => resultados.push(d));
    respuesta = [fila(9, "VALIDADA")];
    service.obtenerPorId("SOL-9").subscribe((d) => resultados.push(d));
    tick(700);
    expect(resultados).toEqual([null, null]);
  }));

  it("arma el detalle con las secciones vacías, sin datos de ejemplo", () => {
    respuesta = [fila(4, "ENVIADA_PROV_COT")];
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(detalle).toMatchObject({
      items: [],
      presupuesto: null,
      contratacion: null,
      proveedores: null,
      documentos: null,
      historial: null,
      cotizacionesRecibidas: 0,
      contadores: { items: 0, proveedores: 0, documentos: 0 },
    });
    expect(detalle?.edicion).toBeUndefined();
  });
});

describe("SolicitudesServiceMid.cancelarSolicitud", () => {
  let service: SolicitudesServiceMid;
  let filtros: FiltroListadoMid[];
  let respuesta: SolicitudResumenMid[];
  let envios: { solicitudId: number; entrada: CambioEstadoEntradaMid }[];
  let resultadoMid: Observable<CambioEstadoMid>;
  const motivo = "La necesidad ya fue cubierta por otra vía";

  beforeEach(() => {
    filtros = [];
    respuesta = [fila(4, "ENVIADA_PROV_COT")];
    envios = [];
    resultadoMid = of({
      SolicitudId: 4,
      VersionId: 104,
      Accion: "CANCELAR",
      EstadoAnterior: { Id: 8004, Codigo: "ENVIADA_PROV_COT" },
      EstadoNuevo: { Id: 8202, Codigo: "CANCELADA_COT" },
      ResponsableTerceroId: 6635,
      Justificacion: motivo,
      Fecha: "2026-12-14T10:05:00",
    });
    TestBed.configureTestingModule({
      providers: [
        SolicitudesServiceMid,
        {
          provide: SolicitudesListadoMidService,
          useValue: {
            listar: (filtro: FiltroListadoMid) => {
              filtros.push(filtro);
              return of({ Solicitudes: respuesta, Total: respuesta.length });
            },
          },
        },
        {
          provide: EstadoSolicitudMidService,
          useValue: {
            cambiarEstado: (solicitudId: number, entrada: CambioEstadoEntradaMid) => {
              envios.push({ solicitudId, entrada });
              return resultadoMid;
            },
          },
        },
      ],
    });
    service = TestBed.inject(SolicitudesServiceMid);
  });

  it("envía CANCELAR con el estado que ve el usuario y el motivo en texto plano", () => {
    service.listar({}, 0, 10).subscribe();
    let detalle: SolicitudDetalle | undefined;
    service.cancelarSolicitud("SOL-4", `<p>${motivo}</p>`).subscribe((d) => (detalle = d));

    expect(envios).toEqual([
      { solicitudId: 4, entrada: { Accion: "CANCELAR", EstadoActualId: 8004, Justificacion: motivo } },
    ]);
    expect(detalle?.estado).toBe("cancelada");
    expect(detalle?.mid?.estadoId).toBe(8202);
    expect(detalle?.cancelacion).toMatchObject({
      estadoAnterior: "enviada-proveedores",
      justificacion: motivo,
      fecha: "14/12/2026 10:05 COT",
      usuario: "6635",
    });
  });

  it("actualiza la copia en memoria para que el detalle muestre el nuevo estado", () => {
    service.listar({}, 0, 10).subscribe();
    service.cancelarSolicitud("SOL-4", motivo).subscribe();
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(detalle?.estado).toBe("cancelada");
    expect(filtros).toHaveLength(1);
  });

  it("no llama al MID si la justificación tiene menos de 20 caracteres", () => {
    let error: Error | undefined;
    service.cancelarSolicitud("SOL-4", "<p>Muy corto</p>").subscribe({ error: (e) => (error = e) });
    expect(error?.message).toBe("La justificación debe tener al menos 20 caracteres.");
    expect(envios).toHaveLength(0);
  });

  it("descarta la copia en memoria si el MID responde 409", () => {
    service.listar({}, 0, 10).subscribe();
    resultadoMid = throwError(() => new SolicitudCotizacionMidError("La solicitud cambió de estado", 409));
    let error: Error | undefined;
    service.cancelarSolicitud("SOL-4", motivo).subscribe({ error: (e) => (error = e) });
    expect(error?.message).toBe("La solicitud cambió de estado");

    service.obtenerPorId("SOL-4").subscribe();
    expect(filtros).toHaveLength(2);
  });

  it("falla si la solicitud no existe en la base de datos", () => {
    respuesta = [];
    let error: Error | undefined;
    service.cancelarSolicitud("SOL-404", motivo).subscribe({ error: (e) => (error = e) });
    expect(error?.message).toBe("La solicitud ya no existe o no está disponible.");
    expect(envios).toHaveLength(0);
  });
});

describe("SolicitudesServiceMid.obtenerDetalleProveedor", () => {
  let service: SolicitudesServiceMid;
  let filtros: FiltroListadoMid[];
  let detalleMid: { obtenerDetalle: jest.Mock };
  let ofertasMid: { obtenerPropia: jest.Mock };

  /** Detalle de la versión 135 (vigente) de la solicitud 35. */
  const detalle = {
    Id: 135,
    SolicitudId: 35,
    VersionId: 135,
    EstadoId: 8195,
    Estado: "ENVIADA_PROV_COT",
    Titulo: "Equipos de cómputo",
    FechaCierre: "2026-12-20",
    Items: [{ Id: 401, DetSolicitudCotizacionId: 1, Nombre: "Portátil", Cantidad: 10 }],
    DocumentosRequeridos: [{ Id: 51, TipoDocumentoId: 4, Descripcion: "RUT", Obligatorio: true }],
  };

  beforeEach(() => {
    filtros = [];
    detalleMid = { obtenerDetalle: jest.fn(() => of(detalle)) };
    ofertasMid = { obtenerPropia: jest.fn(() => of(null)) };
    TestBed.configureTestingModule({
      providers: [
        SolicitudesServiceMid,
        {
          provide: SolicitudesListadoMidService,
          useValue: {
            listar: (filtro: FiltroListadoMid) => {
              filtros.push(filtro);
              return of({ Solicitudes: [fila(35, "ENVIADA_PROV_COT")], Total: 1 });
            },
          },
        },
        { provide: SolicitudCotizacionMidService, useValue: detalleMid },
        { provide: OfertasMidService, useValue: ofertasMid },
        { provide: DependenciasService, useValue: { obtenerDependencias: () => of([]) } },
      ],
    });
    service = TestBed.inject(SolicitudesServiceMid);
  });

  it("con el id de la versión (el de la URL) arma el contexto y pide la oferta con el id raíz", async () => {
    const resultado = await firstValueFrom(service.obtenerDetalleProveedor("135"));

    // No pasa por el listado del solicitante.
    expect(filtros).toEqual([]);
    expect(detalleMid.obtenerDetalle).toHaveBeenCalledWith(135, null);
    expect(ofertasMid.obtenerPropia).toHaveBeenCalledWith(35);
    expect(resultado?.solicitud.id).toBe("135");
    expect(resultado?.solicitud.estado).toBe("enviada-proveedores");
    expect(resultado?.solicitud.items.map((item) => item.id)).toEqual(["det-1"]);
    expect(resultado?.solicitud.documentos?.requeridos.map((documento) => documento.id)).toEqual(["51"]);
    expect(resultado?.invitacion).toMatchObject({ solicitudId: "135", estado: "aplicando" });
  });

  it("devuelve null si la solicitud no existe en el MID", async () => {
    detalleMid.obtenerDetalle.mockReturnValue(
      throwError(() => new SolicitudCotizacionMidError("Solicitud no encontrada", 404)),
    );
    expect(await firstValueFrom(service.obtenerDetalleProveedor("135"))).toBeNull();
  });

  it("propaga el rechazo del MID si el usuario no es un proveedor invitado", async () => {
    ofertasMid.obtenerPropia.mockReturnValue(
      throwError(() => new SolicitudCotizacionMidError("El proveedor no está invitado a la solicitud", 403)),
    );
    await expect(firstValueFrom(service.obtenerDetalleProveedor("135"))).rejects.toThrow(
      "El proveedor no está invitado a la solicitud",
    );
  });

  it("las solicitudes de ejemplo (id no numérico) no consultan el MID", async () => {
    await firstValueFrom(service.obtenerDetalleProveedor("SOL-2026-0041"));
    expect(filtros).toEqual([]);
    expect(detalleMid.obtenerDetalle).not.toHaveBeenCalled();
  });
});
