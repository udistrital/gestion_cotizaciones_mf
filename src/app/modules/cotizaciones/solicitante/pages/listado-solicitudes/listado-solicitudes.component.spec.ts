import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { MatMenuModule } from "@angular/material/menu";
import { Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import {
  SolicitudCotizacionListadoData,
  SolicitudCotizacionListadoItem,
} from "../../../models/solicitud-cotizacion-mid.model";
import type { Solicitud } from "../../../models/solicitud.model";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { ListadoSolicitudesComponent } from "./listado-solicitudes.component";

describe("ListadoSolicitudesComponent · integración con MID", () => {
  const filaMid: SolicitudCotizacionListadoItem = {
    Id: 15,
    SolicitudId: 10,
    NumeroSolicitud: null,
    Vigencia: 2026,
    UnidadEjecutoraId: 8454,
    Titulo: "Equipos de red",
    FechaApertura: "2026-03-02",
    FechaCierre: "2026-03-23",
    DependenciaSolicitanteId: 10,
    TipoBienServicioId: 8213,
    Tipo: "BIEN",
    EstadoId: 8195,
    Estado: "ENVIADA_PROV_COT",
  };

  let fixture: ComponentFixture<ListadoSolicitudesComponent>;
  let componente: ListadoSolicitudesComponent;
  let mid: { listarSolicitante: jest.Mock };
  let servicioMock: { listar: jest.Mock };
  let usuario: { getPersonaId: jest.Mock };
  let catalogos: { obtenerCatalogoParametro: jest.Mock };
  let dependencias: { obtenerDependencias: jest.Mock };
  let permisos: {
    accionesPermitidas: jest.Mock;
    etiquetaAccion: jest.Mock;
    rutaAccion: jest.Mock;
  };
  let rol: {
    mostrarAcciones: jest.Mock;
    permisoCreacion: jest.Mock;
    tieneAlgunRol: jest.Mock;
  };
  let alerta: { showAlert: jest.Mock };
  let dialogo: { open: jest.Mock };
  let router: { navigate: jest.Mock };

  const respuestaListado = (
    filas: SolicitudCotizacionListadoItem[] = [filaMid],
    total = filas.length,
  ): SolicitudCotizacionListadoData => ({
    Total: total,
    Pagina: 0,
    TamanioPagina: 10,
    Data: filas,
  });

  const solicitudMock = (
    id: string,
    cambios: Partial<Solicitud> = {},
  ): Solicitud =>
    ({
      id,
      vigencia: 2026,
      unidadEjecutora: "RECTORIA",
      titulo: `Solicitud ${id}`,
      apertura: "02/03/2026",
      cierre: "23/03/2026",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN",
      estado: "borrador",
      version: "v1.0",
      revision: 1,
      ...cambios,
    }) as Solicitud;

  beforeEach(() => {
    mid = {
      listarSolicitante: jest.fn(() => of(respuestaListado())),
    };
    servicioMock = {
      listar: jest.fn(() => of({ solicitudes: [], total: 0 })),
    };
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(100)) };
    catalogos = {
      obtenerCatalogoParametro: jest.fn((tipo: string) => {
        if (tipo === "UND_EJEC_COT") {
          return of([{ id: 8454, codigo: "RECTORIA", nombre: "Rectoría" }]);
        }
        if (tipo === "EST_SOL_COT") {
          return of([
            { id: 8194, codigo: "BORRADOR_COT", nombre: "Borrador" },
            { id: 8195, codigo: "ENVIADA_PROV_COT", nombre: "Enviada a proveedores" },
          ]);
        }
        if (tipo === "TIP_NEC_COT") {
          return of([
            { id: 8213, codigo: "BIEN", nombre: "Bien" },
            { id: 8214, codigo: "SERVICIO", nombre: "Servicio" },
            { id: 8215, codigo: "BIENES_SERVICIOS", nombre: "Bien y servicio" },
          ]);
        }
        return of([]);
      }),
    };
    dependencias = {
      obtenerDependencias: jest.fn(() =>
        of([{ valor: 10, etiqueta: "Facultad de Ingeniería" }]),
      ),
    };
    permisos = {
      accionesPermitidas: jest.fn(() => ["ver-detalle"]),
      etiquetaAccion: jest.fn(() => "Ver detalle"),
      rutaAccion: jest.fn(() => null),
    };
    rol = {
      mostrarAcciones: jest.fn(() => true),
      permisoCreacion: jest.fn(() => true),
      tieneAlgunRol: jest.fn(() => true),
    };
    alerta = { showAlert: jest.fn() };
    dialogo = { open: jest.fn() };
    router = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      declarations: [ListadoSolicitudesComponent],
      imports: [MatMenuModule],
      providers: [
        { provide: SolicitudesService, useValue: servicioMock },
        { provide: SolicitudCotizacionMidService, useValue: mid },
        { provide: UserService, useValue: usuario },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: catalogos,
        },
        { provide: DependenciasService, useValue: dependencias },
        { provide: PermisosSolicitudService, useValue: permisos },
        { provide: RolService, useValue: rol },
        { provide: AlertService, useValue: alerta },
        { provide: MatDialog, useValue: dialogo },
        { provide: Router, useValue: router },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  async function montar(): Promise<void> {
    fixture = TestBed.createComponent(ListadoSolicitudesComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it("carga la primera página desde el MID con el tercero y la vigencia por defecto", async () => {
    await montar();

    expect(usuario.getPersonaId).toHaveBeenCalled();
    expect(mid.listarSolicitante).toHaveBeenCalledWith(100, {
      pagina: 0,
      tamanio: 10,
      vigencia: 2026,
    });
    expect(componente.vista()).toBe("listo");
    expect(componente.total).toBe(1);
    expect(componente.solicitudes).toHaveLength(1);
    expect(componente.solicitudes[0]).toMatchObject({
      id: "15",
      numeroSolicitud: null,
      unidadEjecutora: "Rectoría",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
      estadoCatalogo: { codigo: "ENVIADA_PROV_COT", etiqueta: "Enviada a proveedores" },
    });
    const numero = fixture.nativeElement.querySelector(".listado__numero");
    expect(numero?.textContent?.trim()).toBe("---");
  });

  it("puebla los filtros con los catálogos reales por Id y código", async () => {
    await montar();

    const campo = (clave: string) =>
      componente.camposFiltro.find((item) => item.clave === clave);
    expect(campo("unidadEjecutora")?.opciones).toEqual([
      { valor: "", etiqueta: "Todas las unidades" },
      { valor: "8454", etiqueta: "Rectoría" },
    ]);
    expect(campo("estado")?.opciones).toEqual([
      { valor: "", etiqueta: "Todos los estados" },
      { valor: "8194", etiqueta: "Borrador" },
      { valor: "8195", etiqueta: "Enviada a proveedores" },
    ]);
    expect(campo("tipoCotizacion")?.opciones).toEqual([
      { valor: "", etiqueta: "Todos los tipos" },
      { valor: "BIEN", etiqueta: "Bien" },
      { valor: "SERVICIO", etiqueta: "Servicio" },
      { valor: "BIENES_SERVICIOS", etiqueta: "Bien y servicio" },
    ]);
    expect(campo("vigencia")?.opciones?.at(-1)?.etiqueta).toBe(
      "Todas las vigencias",
    );
    expect(campo("busqueda")?.etiqueta).toBe("Buscar por título");
  });

  it("ofrece los 13 estados vigentes y conserva la distinción entre revisión y aprobación", async () => {
    const estados = [
      { id: 8194, codigo: "BORRADOR_COT", nombre: "Borrador" },
      { id: 8195, codigo: "ENVIADA_PROV_COT", nombre: "Enviada a proveedores" },
      { id: 8461, codigo: "MODIFICANDO_SOL_COT", nombre: "Modificando solicitud" },
      { id: 8462, codigo: "EN_REVISION_ORD_COT", nombre: "En revisión del ordenador" },
      { id: 8463, codigo: "MODIF_RECHAZADA_COT", nombre: "Modificación rechazada" },
      { id: 8464, codigo: "ENVIADA_PROV_MOD_COT", nombre: "Enviada con modificaciones" },
      { id: 8198, codigo: "EN_EVALUACION_COT", nombre: "En evaluación" },
      { id: 8199, codigo: "APROBACION_ORD_COT", nombre: "Aprobación del ordenador" },
      { id: 8200, codigo: "ADJUDICADA_COT", nombre: "Adjudicada" },
      { id: 8465, codigo: "OBS_ADJUDICACION_COT", nombre: "Observaciones a la adjudicación" },
      { id: 8466, codigo: "ADJUDICADA_CONF_COT", nombre: "Adjudicación confirmada" },
      { id: 8201, codigo: "DESIERTA_COT", nombre: "Desierta" },
      { id: 8202, codigo: "CANCELADA_COT", nombre: "Cancelada" },
    ];
    const base = catalogos.obtenerCatalogoParametro.getMockImplementation();
    catalogos.obtenerCatalogoParametro.mockImplementation((tipo: string) =>
      tipo === "EST_SOL_COT" ? of(estados) : base?.(tipo) ?? of([]),
    );
    await montar();

    const opciones =
      componente.camposFiltro.find((campo) => campo.clave === "estado")
        ?.opciones ?? [];
    expect(opciones).toHaveLength(14);
    expect(opciones[0]).toEqual({
      valor: "",
      etiqueta: "Todos los estados",
    });
    expect(opciones.slice(1).map((opcion) => opcion.valor)).toEqual(
      estados.map((estado) => String(estado.id)),
    );

    componente.filtrar({ vigencia: "2026", estado: "8462" });
    expect(mid.listarSolicitante).toHaveBeenLastCalledWith(
      100,
      expect.objectContaining({ estado: 8462 }),
    );
    expect(servicioMock.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ estado: "en-revision-ordenador" }),
      0,
      1000,
    );

    componente.filtrar({ vigencia: "2026", estado: "8199" });
    expect(servicioMock.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ estado: "aprobacion-ordenador" }),
      0,
      1000,
    );
  });

  it("envía filtros reales y omite la vigencia cuando se elige todas las vigencias", async () => {
    mid.listarSolicitante.mockReturnValue(
      of(respuestaListado([], 0)),
    );
    await montar();

    componente.filtrar({
      vigencia: "historico",
      unidadEjecutora: "8454",
      estado: "8195",
      tipoCotizacion: "BIEN",
      busqueda: "  red  ",
    });

    expect(mid.listarSolicitante).toHaveBeenLastCalledWith(100, {
      pagina: 0,
      tamanio: 10,
      unidadEjecutora: 8454,
      estado: 8195,
      tipo: "BIEN",
      busqueda: "red",
    });
    expect(componente.vista()).toBe("listo");
    expect(componente.total).toBe(0);
  });

  it("pagina desde el MID sin recortar las filas en el cliente", async () => {
    mid.listarSolicitante.mockReturnValue(
      of(respuestaListado([filaMid], 25)),
    );
    await montar();

    componente.irAPagina(1);
    expect(mid.listarSolicitante).toHaveBeenLastCalledWith(100, {
      pagina: 1,
      tamanio: 10,
      vigencia: 2026,
    });

    componente.cambiarPorPagina({ target: { value: "25" } } as unknown as Event);
    expect(mid.listarSolicitante).toHaveBeenLastCalledWith(100, {
      pagina: 0,
      tamanio: 25,
      vigencia: 2026,
    });
  });

  it("muestra el estado de error con el mensaje del MID y permite reintentar", async () => {
    mid.listarSolicitante.mockReturnValue(
      throwError(
        () =>
          new Error(
            "No fue posible consultar las solicitudes de cotización.",
          ),
      ),
    );
    await montar();

    expect(componente.vista()).toBe("error");
    expect(componente.mensajeError).toBe(
      "No fue posible consultar las solicitudes de cotización.",
    );

    mid.listarSolicitante.mockReturnValue(of(respuestaListado()));
    componente.reintentar();
    expect(componente.vista()).toBe("listo");
    expect(mid.listarSolicitante).toHaveBeenCalledTimes(2);
  });

  it("deja el estado vacío cuando el MID y los mocks devuelven Total 0", async () => {
    mid.listarSolicitante.mockReturnValue(of(respuestaListado([], 0)));
    await montar();

    expect(componente.vista()).toBe("listo");
    expect(componente.total).toBe(0);
    expect(componente.solicitudes).toEqual([]);
  });

  it("muestra las solicitudes mockeadas cuando el MID no tiene solicitudes propias", async () => {
    mid.listarSolicitante.mockReturnValue(of(respuestaListado([], 0)));
    servicioMock.listar.mockReturnValue(
      of({
        solicitudes: [
          solicitudMock("SOL-2026-0001", { estado: "borrador" }),
          solicitudMock("SOL-2026-0002", { estado: "en-evaluacion" }),
        ],
        total: 2,
      }),
    );
    await montar();

    expect(servicioMock.listar).toHaveBeenCalledWith(
      { vigencia: "2026" },
      0,
      1000,
    );
    expect(componente.vista()).toBe("listo");
    expect(componente.total).toBe(2);
    expect(componente.solicitudes.map((fila) => fila.id)).toEqual([
      "SOL-2026-0001",
      "SOL-2026-0002",
    ]);
    expect(fixture.nativeElement.textContent).toContain("SOL-2026-0001");
  });

  it("combina reales primero y mockeadas después respetando la paginación", async () => {
    const filaReal2: SolicitudCotizacionListadoItem = {
      ...filaMid,
      Id: 16,
      Titulo: "Segunda solicitud real",
    };
    mid.listarSolicitante.mockImplementation(
      (_tercero: number, filtros: { pagina: number; tamanio: number }) =>
        of({
          Total: 2,
          Pagina: filtros.pagina,
          TamanioPagina: filtros.tamanio,
          Data: filtros.pagina === 0 ? [filaMid, filaReal2] : [],
        }),
    );
    const mockeadas = Array.from({ length: 12 }, (_, indice) =>
      solicitudMock(`SOL-2026-${String(indice + 1).padStart(4, "0")}`),
    );
    servicioMock.listar.mockReturnValue(
      of({ solicitudes: mockeadas, total: mockeadas.length }),
    );
    await montar();

    expect(componente.total).toBe(14);
    expect(componente.solicitudes).toHaveLength(10);
    expect(componente.solicitudes.slice(0, 2).map((fila) => fila.id)).toEqual([
      "15",
      "16",
    ]);
    expect(
      componente.solicitudes.slice(2).map((fila) => fila.id),
    ).toEqual(mockeadas.slice(0, 8).map((fila) => fila.id));

    componente.irAPagina(1);
    expect(mid.listarSolicitante).toHaveBeenLastCalledWith(100, {
      pagina: 1,
      tamanio: 10,
      vigencia: 2026,
    });
    expect(componente.total).toBe(14);
    expect(componente.solicitudes.map((fila) => fila.id)).toEqual(
      mockeadas.slice(8).map((fila) => fila.id),
    );
  });

  it("traduce filtros de la tabla al formato del mock y busca solo por título", async () => {
    mid.listarSolicitante.mockReturnValue(of(respuestaListado([], 0)));
    servicioMock.listar.mockReturnValue(
      of({
        solicitudes: [
          solicitudMock("SOL-2026-0001", { titulo: "Equipos de red" }),
          solicitudMock("SOL-2026-0002", { titulo: "Otro servicio" }),
        ],
        total: 2,
      }),
    );
    await montar();

    componente.filtrar({
      vigencia: "historico",
      unidadEjecutora: "8454",
      estado: "8195",
      tipoCotizacion: "BIENES_SERVICIOS",
      busqueda: "  red  ",
    });

    expect(servicioMock.listar).toHaveBeenLastCalledWith(
      {
        vigencia: "historico",
        unidadEjecutora: "RECTORIA",
        estado: "enviada-proveedores",
        tipoCotizacion: "mixto",
      },
      0,
      1000,
    );
    expect(componente.total).toBe(1);
    expect(componente.solicitudes.map((fila) => fila.id)).toEqual([
      "SOL-2026-0001",
    ]);
  });

  it("muestra error si no se puede obtener el tercero de la sesión", async () => {
    usuario.getPersonaId.mockRejectedValue(new Error("No id found"));
    await montar();

    expect(mid.listarSolicitante).not.toHaveBeenCalled();
    expect(componente.vista()).toBe("error");
    expect(componente.mensajeError).toContain(
      "No fue posible identificar al usuario autenticado",
    );
  });
});
