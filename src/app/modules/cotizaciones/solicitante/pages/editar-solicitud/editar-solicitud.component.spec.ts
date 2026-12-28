import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { RolService } from "src/app/core/services/rol.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ResultadoGuardadoSolicitud } from "../../../models/edicion-solicitud.model";
import type { SolicitudCotizacionDetalleData } from "../../../models/solicitud-cotizacion-detalle.model";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import { DependenciasService } from "../../../services/dependencias.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { EditarSolicitudComponent } from "./editar-solicitud.component";

describe("EditarSolicitudComponent · apertura de la modificación", () => {
  const personaId = 292829;
  const idMst = 1589;

  /** Versión vigente enviada a proveedores: estado `ENVIADA_PROV_COT`. */
  const detalleEnviado: SolicitudCotizacionDetalleData = {
    Id: 393,
    SolicitudId: idMst,
    VersionId: 393,
    NumeroSolicitud: "SOL-2026-0015",
    Vigencia: 2026,
    Consecutivo: 15,
    FechaProcesamiento: "2026-12-02 11:00:00",
    EstadoId: 8195,
    Estado: "ENVIADA_PROV_COT",
    EstadoNombre: "Enviada a proveedores",
    UnidadEjecutoraId: 8454,
    UnidadEjecutoraNombre: "Rectoría",
    TipoBienServicioId: 8213,
    Tipo: "BIEN",
    TipoNombre: "Bien",
    Titulo: "Equipos de red",
    FechaApertura: "2026-03-02",
    FechaCierre: "2026-03-23",
    Objetivo: "Objetivo persistido",
    Requisitos: "Requisitos persistidos",
    Observaciones: "Observaciones persistidas",
    OrdenadorGastoId: 292829,
    OrdenadorGastoNombre: "Ordenador de Prueba",
    DependenciaSolicitanteId: 10,
    DependenciaDestinoId: 20,
    JustificacionSeleccion: "Justificación persistida",
    MedioPagoId: 8301,
    MedioPago: "TRANS",
    MedioPagoNombre: "Transferencia",
    PlanAccion: "Plan de acción persistido",
    ResponsableTerceroId: 100,
    ResponsableTerceroNombre: "Ana Creadora",
    MetodoSeleccionId: 8302,
    MetodoSeleccion: "CONV",
    MetodoSeleccionNombre: "Convocatoria",
    NumeroNecesidad: 412,
    TipoContratoId: 8303,
    TipoContrato: "SUM",
    TipoContratoNombre: "Suministro",
    CriterioSeleccion: "Criterio persistido",
    PlazoEjecucion: "45 días",
    RegistroActual: true,
    Activo: true,
    FechaCreacion: "2026-12-01 10:00:00",
    UsuarioCreacionId: 100,
    UsuarioCreacionNombre: "Ana Creadora",
    FechaModificacion: "2026-12-02 11:00:00",
    UsuarioModificacionId: 200,
    UsuarioModificacionNombre: "Luis Modificador",
    Items: [
      {
        Id: 501,
        DetSolicitudCotizacionId: 7,
        Nombre: "Monitor 27 IPS",
        Descripcion: "Panel UHD",
        TipoBienServicioId: 8213,
        Tipo: "BIEN",
        TipoNombre: "Bien",
        UnidadMedidaId: 8216,
        UnidadMedida: "UND",
        UnidadMedidaNombre: "Unidad",
        Cantidad: 12.5,
        Activo: true,
      },
    ],
    FormasPago: [
      {
        Id: 1,
        TipoFormaPagoId: 8304,
        TipoFormaPago: "PARCIAL",
        TipoFormaPagoNombre: "Parcial",
        Condicion: "Entrega parcial",
        PorcentajePago: 1,
        Activo: true,
      },
    ],
    ActividadesEconomicas: [
      {
        Id: 1,
        ActividadEconomicaId: 8401,
        Codigo: "6201",
        Nombre: "Desarrollo de software",
        Activo: true,
      },
    ],
    NucleosBasicos: [
      {
        Id: 1,
        NucleoBasicoId: 8402,
        Codigo: "SISTEMAS",
        Nombre: "Ingeniería de sistemas",
        Activo: true,
      },
    ],
    DocumentosRequeridos: [
      {
        Id: 1,
        TipoDocumentoId: 8501,
        TipoDocumento: "RUT",
        TipoDocumentoNombre: "RUT",
        Descripcion: "RUT actualizado",
        Obligatorio: true,
        Activo: true,
      },
    ],
    Documentos: [
      {
        Id: 1,
        DocumentoId: 21,
        Nombre: "Anexo técnico.pdf",
        Enlace: "uuid-21",
        TipoDocumentoId: 8501,
        TipoDocumento: "RUT",
        TipoDocumentoNombre: "RUT",
        FechaCreacion: "2026-12-03 09:00:00",
        UsuarioCreacionId: 100,
        Activo: true,
      },
    ],
    Historial: [
      {
        Id: 1,
        EstadoHistId: 8194,
        EstadoHist: "BORRADOR_COT",
        EstadoHistNombre: "Borrador",
        ResponsableTerceroId: 100,
        ResponsableTerceroNombre: "Ana Creadora",
        Justificacion: "Registro inicial",
        FechaCreacion: "2026-12-01 10:00:00",
        UsuarioCreacionId: 100,
        Activo: true,
      },
      {
        Id: 2,
        EstadoHistId: 8195,
        EstadoHist: "ENVIADA_PROV_COT",
        EstadoHistNombre: "Enviada a proveedores",
        ResponsableTerceroId: personaId,
        ResponsableTerceroNombre: "Ordenador de Prueba",
        Justificacion: "Publicación",
        FechaCreacion: "2026-12-02 11:00:00",
        UsuarioCreacionId: 100,
        Activo: true,
      },
    ],
  };

  /** Versión de modificación abierta: estado `MODIFICANDO_SOL_COT`. */
  const detalleModificacion: SolicitudCotizacionDetalleData = {
    ...detalleEnviado,
    Id: 394,
    VersionId: 394,
    EstadoId: 8461,
    Estado: "MODIFICANDO_SOL_COT",
    EstadoNombre: "Modificando solicitud",
    RegistroActual: false,
  };

  const respuestaApertura = {
    Id: 394,
    SolicitudId: idMst,
    VersionId: 394,
    EstadoId: 8461,
    Estado: "MODIFICANDO_SOL_COT",
  };

  let fixture: ComponentFixture<EditarSolicitudComponent>;
  let componente: EditarSolicitudComponent;
  let rutaId: string;
  let mid: { obtenerDetalle: jest.Mock; modificar: jest.Mock };
  let usuario: { getPersonaId: jest.Mock };
  let catalogos: { obtenerCatalogoParametro: jest.Mock };
  let dependencias: { obtenerDependencias: jest.Mock };
  let alerta: { showAlert: jest.Mock };
  let navegar: jest.Mock;

  beforeEach(() => {
    rutaId = "393";
    mid = {
      obtenerDetalle: jest.fn((versionId: number) =>
        of(versionId === 394 ? detalleModificacion : detalleEnviado),
      ),
      modificar: jest
        .fn()
        .mockImplementationOnce(() => of(respuestaApertura))
        .mockImplementation(() =>
          throwError(
            () =>
              new SolicitudCotizacionMidError(
                "Ya existe una modificación activa para esta solicitud.",
                409,
              ),
          ),
        ),
    };
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(personaId)) };
    catalogos = {
      obtenerCatalogoParametro: jest.fn(() =>
        of([{ id: 8454, codigo: "RECTORIA", nombre: "Rectoría" }]),
      ),
    };
    dependencias = {
      obtenerDependencias: jest.fn(() =>
        of([{ valor: 10, etiqueta: "Facultad de Ingeniería" }]),
      ),
    };
    alerta = { showAlert: jest.fn() };
    navegar = jest.fn(() => Promise.resolve(true));

    TestBed.configureTestingModule({
      declarations: [EditarSolicitudComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (clave: string) => (clave === "id" ? rutaId : null),
              },
              routeConfig: { path: ":id/solicitar-modificacion" },
            },
          },
        },
        { provide: Router, useValue: { navigate: navegar } },
        { provide: SolicitudCotizacionMidService, useValue: mid },
        { provide: SolicitudesService, useValue: {} },
        { provide: UserService, useValue: usuario },
        { provide: DependenciasService, useValue: dependencias },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: catalogos,
        },
        {
          provide: RolService,
          useValue: { estaCargado: jest.fn(() => true), tieneRol: jest.fn(() => true) },
        },
        { provide: PermisosSolicitudService, useValue: { etiquetaEstado: jest.fn() } },
        { provide: AlertService, useValue: alerta },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  async function montar(): Promise<void> {
    fixture = TestBed.createComponent(EditarSolicitudComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it("tras un POST exitoso, navega a la versión nueva con los comandos de ruta sin el prefijo del base href y carga esa versión", async () => {
    await montar();

    expect(navegar).toHaveBeenCalledWith(
      ["cotizaciones", "solicitudes", "394", "solicitar-modificacion"],
      { replaceUrl: true },
    );
    expect(mid.obtenerDetalle).toHaveBeenCalledWith(394, personaId);
  });

  it("después de abrir la modificación, volver al detalle y guardar usan el id de la versión nueva", async () => {
    await montar();

    componente.volverAlDetalle();
    expect(navegar).toHaveBeenLastCalledWith([
      "cotizaciones",
      "solicitudes",
      "394",
    ]);

    const resultado: ResultadoGuardadoSolicitud = {
      modo: "restringida",
      version: "v1.1",
      revision: 1,
      estado: "modificando-solicitud",
      fecha: "27/12/2026",
      hash: "abc123",
      cambios: 1,
      grupos: [],
    };
    componente.alGuardar(resultado);
    expect(navegar).toHaveBeenLastCalledWith(
      ["cotizaciones", "solicitudes", "394"],
      { state: { guardado: resultado } },
    );
  });

  it("si la navegación de apertura se rechaza, muestra un aviso y carga igualmente la versión nueva", async () => {
    navegar.mockImplementationOnce(() => {
      const rechazada = Promise.reject(new Error("Sin coincidencia de rutas"));
      rechazada.catch(() => undefined);
      return rechazada;
    });

    await montar();

    expect(alerta.showAlert).toHaveBeenCalled();
    expect(mid.obtenerDetalle).toHaveBeenCalledWith(394, personaId);
  });

  it("una versión ya abierta en modificando-solicitud no repite el POST y abre el editor con esa versión", async () => {
    rutaId = "394";

    await montar();

    expect(mid.modificar).not.toHaveBeenCalled();
    expect(componente.vista()).toBe("listo");
    expect(componente.contexto()?.modo).toBe("restringida");
    expect(componente.contexto()?.solicitud.versionId).toBe(394);
  });
});
