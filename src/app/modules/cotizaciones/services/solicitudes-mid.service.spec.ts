import { TestBed } from "@angular/core/testing";
import { Observable, of, throwError } from "rxjs";
import type { CambioEstadoEntradaMid, CambioEstadoMid } from "../models/cambio-estado-mid.model";
import type { FiltroListadoMid, SolicitudResumenMid } from "../models/solicitud-listado-mid.model";
import type { ResultadoListado, SolicitudDetalle } from "../models/solicitud.model";
import { SolicitudesListadoMidService } from "./solicitudes-listado-mid.service";
import { SolicitudesServiceMid } from "./solicitudes-mid.service";
import { EstadoSolicitudMidService } from "./estado-solicitud-mid.service";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";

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
        return of({ Solicitudes: [fila(1, "BORRADOR"), fila(2, "VALIDADA")], Total: 2 });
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
    expect(filtros[0]).toEqual({ vigencia: undefined, estado: "PUBLICADA", busqueda: "papel", limit: 25, offset: 0 });
  });

  it("devuelve una lista vacía sin consultar el MID si el filtro no se puede aplicar", () => {
    const casos = [{ estado: "adjudicada" }, { estado: "ABIERTA" }, { unidadEjecutora: "RECTORIA" }, { tipoCotizacion: "bienes" }];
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
    respuesta = [fila(4, "PUBLICADA")];
    service.listar({}, 0, 10).subscribe();
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(filtros).toHaveLength(1);
    expect(detalle?.estado).toBe("enviada-proveedores");
    expect(detalle?.mid).toEqual({ versionId: 104, solicitudId: 4, estadoId: 8004 });
  });

  it("consulta el MID por número si la fila no está en memoria", () => {
    respuesta = [fila(4, "PUBLICADA")];
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("SOL-4").subscribe((d) => (detalle = d));
    expect(filtros[0]).toEqual({ numero: "SOL-4", limit: 1, offset: 0 });
    expect(detalle?.titulo).toBe("Solicitud 4");
  });

  it("consulta el MID por Id cuando la URL trae un número entero", () => {
    respuesta = [{ ...fila(7, "BORRADOR"), NumeroSolicitud: null }];
    let detalle: SolicitudDetalle | null | undefined;
    service.obtenerPorId("7").subscribe((d) => (detalle = d));
    expect(filtros[0]).toEqual({ solicitudId: 7, limit: 1, offset: 0 });
    expect(detalle?.id).toBe("7");
  });

  it("devuelve null si la solicitud no existe o su estado no se muestra", () => {
    const resultados: (SolicitudDetalle | null)[] = [];
    service.obtenerPorId("SOL-999").subscribe((d) => resultados.push(d));
    respuesta = [fila(9, "VALIDADA")];
    service.obtenerPorId("SOL-9").subscribe((d) => resultados.push(d));
    expect(resultados).toEqual([null, null]);
  });

  it("arma el detalle con las secciones vacías, sin datos de ejemplo", () => {
    respuesta = [fila(4, "PUBLICADA")];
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
    respuesta = [fila(4, "PUBLICADA")];
    envios = [];
    resultadoMid = of({
      SolicitudId: 4,
      VersionId: 104,
      Accion: "CANCELAR",
      EstadoAnterior: { Id: 8004, Codigo: "PUBLICADA" },
      EstadoNuevo: { Id: 8202, Codigo: "CANCELADA" },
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

  it("declara desierta con la acción DECLARAR_DESIERTA", () => {
    respuesta = [fila(6, "EN_EVALUACION")];
    resultadoMid = of({
      SolicitudId: 6,
      VersionId: 106,
      Accion: "DECLARAR_DESIERTA",
      EstadoAnterior: { Id: 8006, Codigo: "EN_EVALUACION" },
      EstadoNuevo: { Id: 8201, Codigo: "DESIERTA" },
      ResponsableTerceroId: 6635,
      Justificacion: motivo,
      Fecha: "2026-12-14T10:05:00",
    });
    let detalle: SolicitudDetalle | undefined;
    service.declararDesierta("SOL-6", motivo).subscribe((d) => (detalle = d));
    expect(envios[0]).toEqual({
      solicitudId: 6,
      entrada: { Accion: "DECLARAR_DESIERTA", EstadoActualId: 8006, Justificacion: motivo },
    });
    expect(detalle?.estado).toBe("desierta");
    expect(detalle?.cancelacion).toBeUndefined();
  });

  it("falla si la solicitud no existe en la base de datos", () => {
    respuesta = [];
    let error: Error | undefined;
    service.cancelarSolicitud("SOL-404", motivo).subscribe({ error: (e) => (error = e) });
    expect(error?.message).toBe("La solicitud ya no existe o no está disponible.");
    expect(envios).toHaveLength(0);
  });
});
