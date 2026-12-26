import { NO_ERRORS_SCHEMA } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  ActivatedRoute,
  convertToParamMap,
  Router,
} from "@angular/router";
import { BehaviorSubject, NEVER, Subject, of, throwError } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ResultadoTableroOferentes } from "../../../models/oferente.model";
import type { SolicitudDetalle } from "../../../models/solicitud.model";
import type { ResultadoResolverSolicitud } from "../../../resolvers/solicitud.resolver";
import { OferentesSolicitudMidService } from "../../../services/oferentes-solicitud-mid.service";
import { OferentesService } from "../../../services/oferentes.service";
import { SolicitudCotizacionMidError } from "../../../services/solicitud-cotizacion-mid.service";
import { TableroOferentesComponent } from "./tablero-oferentes.component";

function solicitudDePrueba(
  id: string,
  origenMid = false,
  solicitudId = Number(id),
): SolicitudDetalle {
  return {
    id,
    vigencia: 2026,
    unidadEjecutora: "Rectoría",
    titulo: "Solicitud de prueba",
    apertura: null,
    cierre: null,
    dependencia: "DITIC",
    tipoCotizacion: "BIEN",
    estado: "enviada-proveedores",
    origenMid,
    solicitudId: origenMid ? solicitudId : 0,
    cotizacionesRecibidas: 0,
    general: {
      responsable: {
        nombres: "",
        apellidos: "",
        identificacion: "",
        unidadEjecutora: "",
        ordenadorGasto: "",
        ordenadorCargo: "",
        dependenciaSolicitante: "",
        dependenciaDestino: "",
      },
      caracteristicas: {
        apertura: { fecha: "", nota: "" },
        cierre: { fecha: "", nota: "" },
        plazoEjecucion: "",
        plazoNota: "",
        objetivo: "",
        requisitos: "",
        criterioSeleccion: "",
        observaciones: "",
      },
      planAccion: { codigo: "", descripcion: "", eje: "", aprobacion: "" },
    },
    presupuesto: null,
    itemsDetalle: { unidadEjecutora: "", codigoDependencia: "", sede: "" },
    items: [],
    contratacion: null,
    proveedores: null,
    documentos: null,
    historial: null,
    contadores: { items: 0, proveedores: 0, documentos: 0 },
  };
}

function montarTableroConRuta(
  id: string,
  solicitud: SolicitudDetalle,
  listar: jest.Mock<
    ReturnType<OferentesService["listar"]>,
    Parameters<OferentesService["listar"]>
  >,
  listarMid?: jest.Mock<
    ReturnType<OferentesSolicitudMidService["listar"]>,
    Parameters<OferentesSolicitudMidService["listar"]>
  >,
) {
  const listarSolicitudMid =
    listarMid ??
    jest.fn<
      ReturnType<OferentesSolicitudMidService["listar"]>,
      Parameters<OferentesSolicitudMidService["listar"]>
    >(() => NEVER);
  const parametrosRuta = new BehaviorSubject(convertToParamMap({ id }));
  const datosRuta = new BehaviorSubject<{
    solicitud: ResultadoResolverSolicitud;
  }>({
    solicitud: { estado: "ok", solicitud },
  });
  TestBed.configureTestingModule({
    declarations: [TableroOferentesComponent],
    providers: [
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: parametrosRuta.asObservable(),
          data: datosRuta.asObservable(),
        },
      },
      { provide: Router, useValue: {} },
      { provide: OferentesService, useValue: { listar } },
      {
        provide: OferentesSolicitudMidService,
        useValue: { listar: listarSolicitudMid },
      },
      {
        provide: PermisosSolicitudService,
        useValue: {
          puedeAccederTableroOferentes: jest.fn(() => true),
          puedeVerOfertas: jest.fn(() => true),
        },
      },
      { provide: AlertService, useValue: {} },
    ],
    schemas: [NO_ERRORS_SCHEMA],
  });

  const fixture = TestBed.createComponent(TableroOferentesComponent);
  fixture.detectChanges();
  return {
    fixture,
    componente: fixture.componentInstance,
    parametrosRuta,
    datosRuta,
  };
}

function resultadoTablero(total: number): ResultadoTableroOferentes {
  return {
    oferentes: [],
    total,
    conteos: {
      cumplen: total,
      notificados: total,
      postulados: 0,
      cotizaciones: 0,
      sinOferta: 0,
    },
    ubicaciones: [],
  };
}

describe("TableroOferentesComponent — identidad MID", () => {
  it("consulta con el ID raíz, presenta las identidades y no usa el servicio mock", () => {
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => NEVER);
    const listarMid = jest.fn<
      ReturnType<OferentesSolicitudMidService["listar"]>,
      Parameters<OferentesSolicitudMidService["listar"]>
    >(() =>
      of({
        SolicitudId: 42,
        Proveedores: [7],
        IdentidadProveedores: [
          {
            ProveedorId: 7,
            Documento: {
              Estado: "disponible",
              Numero: "900700",
              DigitoVerificacion: 7,
            },
            NombreCompleto: {
              Estado: "disponible",
              Valor: "Persona Siete",
            },
            TipoPersona: { Estado: "disponible", Valor: "natural" },
            DireccionRegistrada: {
              Estado: "disponible",
              Valor: { Direccion: "Calle 1 # 2-3" },
            },
            CorreoNotificaciones: {
              Estado: "disponible",
              Valor: "persona@example.org",
            },
          },
        ],
      }),
    );
    const contexto = montarTableroConRuta(
      "99",
      solicitudDePrueba("99", true, 42),
      listar,
      listarMid,
    );

    expect(listarMid).toHaveBeenCalledWith(42);
    expect(listar).not.toHaveBeenCalled();
    expect(contexto.componente.vista()).toBe("listo");
    expect(contexto.componente.identidadesProveedores()).toHaveLength(1);

    const texto = contexto.fixture.nativeElement.textContent as string;
    expect(texto).toContain("Persona Siete");
    expect(texto).toContain("Calle 1 # 2-3");
    expect(texto).toContain("persona@example.org");
  });

  it("presenta el estado vacío del MID sin consultar el servicio mock", () => {
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => NEVER);
    const listarMid = jest.fn<
      ReturnType<OferentesSolicitudMidService["listar"]>,
      Parameters<OferentesSolicitudMidService["listar"]>
    >(() =>
      of({
        SolicitudId: 42,
        Proveedores: [],
        IdentidadProveedores: [],
      }),
    );
    const contexto = montarTableroConRuta(
      "99",
      solicitudDePrueba("99", true, 42),
      listar,
      listarMid,
    );

    expect(listarMid).toHaveBeenCalledWith(42);
    expect(listar).not.toHaveBeenCalled();
    expect(contexto.componente.vista()).toBe("sin-oferentes");
    expect(contexto.fixture.nativeElement.textContent).toContain(
      "No hay proveedores asociados",
    );
  });

  it("presenta el error 404 del MID y no lo convierte en estado vacío", () => {
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => NEVER);
    const listarMid = jest.fn<
      ReturnType<OferentesSolicitudMidService["listar"]>,
      Parameters<OferentesSolicitudMidService["listar"]>
    >(() =>
      throwError(
        () =>
          new SolicitudCotizacionMidError(
            "La solicitud de cotización no existe",
            404,
          ),
      ),
    );
    const contexto = montarTableroConRuta(
      "99",
      solicitudDePrueba("99", true, 42),
      listar,
      listarMid,
    );

    expect(listarMid).toHaveBeenCalledWith(42);
    expect(listar).not.toHaveBeenCalled();
    expect(contexto.componente.vista()).toBe("error");
    expect(contexto.componente.mensajeError()).toBe(
      "La solicitud de cotización no existe",
    );
    expect(contexto.fixture.nativeElement.textContent).toContain(
      "No pudimos consultar los proveedores asociados",
    );
  });

  it("muestra dirección, correo y estados de disponibilidad en la tabla real", () => {
    TestBed.configureTestingModule({
      declarations: [TableroOferentesComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: NEVER, data: NEVER } },
        { provide: Router, useValue: {} },
        { provide: OferentesService, useValue: {} },
        { provide: OferentesSolicitudMidService, useValue: {} },
        { provide: PermisosSolicitudService, useValue: {} },
        { provide: AlertService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    const fixture = TestBed.createComponent(TableroOferentesComponent);
    const componente = fixture.componentInstance;
    componente.solicitud.set(solicitudDePrueba("42", true));
    componente.vista.set("listo");
    componente.identidadesProveedores.set([
      {
        ProveedorId: 7,
        Documento: {
          Estado: "no_disponible",
          Numero: null,
          DigitoVerificacion: null,
        },
        NombreCompleto: { Estado: "disponible", Valor: "Persona Siete" },
        TipoPersona: { Estado: "disponible", Valor: "natural" },
        DireccionRegistrada: {
          Estado: "disponible",
          Valor: { Direccion: "Calle 1 # 2-3" },
        },
        CorreoNotificaciones: {
          Estado: "disponible",
          Valor: "persona@example.org",
        },
      },
      {
        ProveedorId: 8,
        Documento: {
          Estado: "no_disponible",
          Numero: null,
          DigitoVerificacion: null,
        },
        NombreCompleto: { Estado: "no_disponible", Valor: null },
        TipoPersona: { Estado: "no_disponible", Valor: null },
        DireccionRegistrada: { Estado: "no_disponible", Valor: null },
        CorreoNotificaciones: { Estado: "no_disponible", Valor: null },
      },
      {
        ProveedorId: 9,
        Documento: {
          Estado: "no_disponible",
          Numero: null,
          DigitoVerificacion: null,
        },
        NombreCompleto: { Estado: "no_disponible", Valor: null },
        TipoPersona: { Estado: "no_disponible", Valor: null },
        DireccionRegistrada: { Estado: "ambiguo", Valor: null },
        CorreoNotificaciones: { Estado: "ambiguo", Valor: null },
      },
    ]);

    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("Dirección registrada");
    expect(texto).toContain("Correo electrónico");
    expect(texto).toContain("Calle 1 # 2-3");
    expect(texto).toContain("persona@example.org");
    expect(texto).toContain("No disponible");
    expect(texto).toContain("Ambiguo");
    const enlace = fixture.nativeElement.querySelector(
      'a[href="mailto:persona@example.org"]',
    ) as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it("reinicia el estado local al cambiar solicitud e ignora respuestas tardías", () => {
    const respuestas: Subject<ResultadoTableroOferentes>[] = [];
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => {
      const respuesta = new Subject<ResultadoTableroOferentes>();
      respuestas.push(respuesta);
      return respuesta.asObservable();
    });
    const contexto = montarTableroConRuta(
      "mock-1",
      solicitudDePrueba("mock-1"),
      listar,
    );
    const { componente } = contexto;

    componente.filtrar({
      busqueda: "criterio anterior",
      participacion: "postulados",
      estado: "observo",
      tipoPersona: "natural",
      ubicacion: "Bogotá",
    });
    componente.porPagina = 50;
    componente.pagina = 2;
    componente.total.set(75);
    componente.resultadoAnunciable.set("Resultados anteriores");
    componente.reporteEstado.set("Reporte anterior");
    componente.seleccionados.set(new Set(["proveedor-anterior"]));

    contexto.parametrosRuta.next(convertToParamMap({ id: "mock-2" }));

    expect(componente.criterios).toEqual({
      busqueda: "",
      participacion: "todas",
      estado: "",
      tipoPersona: "",
      ubicacion: "",
    });
    expect(componente.pagina).toBe(0);
    expect(componente.porPagina).toBe(10);
    expect(componente.total()).toBe(0);
    expect(componente.resultadoAnunciable()).toBe("");
    expect(componente.reporteEstado()).toBe("");
    expect(componente.seleccionados().size).toBe(0);

    contexto.datosRuta.next({
      solicitud: {
        estado: "ok",
        solicitud: solicitudDePrueba("mock-2"),
      },
    });
    expect(listar).toHaveBeenCalledTimes(3);
    expect(listar.mock.calls[2][1]).toEqual(componente.criterios);
    expect(listar.mock.calls[2][2]).toBe(0);
    expect(listar.mock.calls[2][3]).toBe(10);

    respuestas[1].next(resultadoTablero(99));
    expect(componente.solicitud()?.id).toBe("mock-2");
    expect(componente.total()).toBe(0);
    expect(componente.vista()).toBe("cargando");

    respuestas[2].next(resultadoTablero(2));
    expect(componente.total()).toBe(2);
    expect(componente.vista()).toBe("listo");
  });

  it("limpia el breadcrumb anterior si la nueva solicitud falla o no existe", () => {
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => NEVER);
    const contexto = montarTableroConRuta(
      "mock-1",
      solicitudDePrueba("mock-1"),
      listar,
    );
    const { componente } = contexto;

    expect(componente.breadcrumb).toContain("Solicitud mock-1");

    contexto.parametrosRuta.next(convertToParamMap({ id: "mock-2" }));
    expect(componente.breadcrumb).not.toContain("mock-1");
    contexto.datosRuta.next({ solicitud: { estado: "no-encontrada" } });
    expect(componente.estadoResolucion()).toBe("no-encontrada");
    expect(componente.breadcrumb).not.toContain("mock-1");

    contexto.parametrosRuta.next(convertToParamMap({ id: "mock-3" }));
    contexto.datosRuta.next({
      solicitud: { estado: "error", mensaje: "No disponible" },
    });
    expect(componente.estadoResolucion()).toBe("error");
    expect(componente.breadcrumb).not.toContain("mock-2");
  });

  it("conserva filtros y paginación al consultar dentro de la misma solicitud", () => {
    const listar = jest.fn<
      ReturnType<OferentesService["listar"]>,
      Parameters<OferentesService["listar"]>
    >(() => NEVER);
    const contexto = montarTableroConRuta(
      "mock-1",
      solicitudDePrueba("mock-1"),
      listar,
    );
    const { componente } = contexto;
    const filtros = {
      busqueda: "correo",
      participacion: "postulados" as const,
      estado: "observo",
      tipoPersona: "natural",
      ubicacion: "Bogotá",
    };

    componente.filtrar(filtros);
    componente.total.set(50);
    componente.irAPagina(2);

    expect(componente.criterios).toEqual(filtros);
    expect(componente.pagina).toBe(2);
    expect(listar.mock.calls[2][1]).toEqual(filtros);
    expect(listar.mock.calls[2][2]).toBe(2);
    expect(listar.mock.calls[2][3]).toBe(10);
  });
});
