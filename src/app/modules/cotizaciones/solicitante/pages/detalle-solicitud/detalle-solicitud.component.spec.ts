import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { MatMenuModule } from "@angular/material/menu";
import { ActivatedRoute, Router } from "@angular/router";
import { RouterTestingModule } from "@angular/router/testing";
import { BehaviorSubject, of } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ResultadoResolverSolicitud } from "../../../resolvers/solicitud.resolver";
import type { SolicitudDetalle } from "../../../models/solicitud.model";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { DetalleSolicitudComponent } from "./detalle-solicitud.component";

describe("DetalleSolicitudComponent · datos reales del MID", () => {
  const solicitud = {
    id: "20",
    solicitudId: 10,
    versionId: 20,
    origenMid: true,
    registroActual: true,
    numeroSolicitud: "SOL-2026-0015",
    vigencia: 2026,
    unidadEjecutora: "Rectoría",
    titulo: "Equipos de red",
    apertura: "02/03/2026",
    cierre: "23/03/2026",
    dependencia: "Facultad de Ingeniería",
    tipoCotizacion: "BIEN",
    estado: "enviada-proveedores",
    estadoCatalogo: { codigo: "ENVIADA_PROV_COT", etiqueta: "Enviada a proveedores" },
    cotizacionesRecibidas: 0,
    items: [],
    contadores: { items: 0, proveedores: 0, documentos: 0 },
  } as unknown as SolicitudDetalle;

  let fixture: ComponentFixture<DetalleSolicitudComponent>;
  let componente: DetalleSolicitudComponent;
  let datosRuta: BehaviorSubject<Record<string, unknown>>;
  let navegar: jest.SpyInstance;
  let dialog: { open: jest.Mock };
  let mid: { listarVersiones: jest.Mock };
  let solicitudes: { listarVersionesEjemplo: jest.Mock };
  let permisos: {
    accionesPermitidas: jest.Mock;
    puede: jest.Mock;
    puedeAccederComparador: jest.Mock;
    etiquetaAccion: jest.Mock;
    rutaAccion: jest.Mock;
  };

  beforeEach(() => {
    datosRuta = new BehaviorSubject<Record<string, unknown>>({
      solicitud: { estado: "ok", solicitud } as ResultadoResolverSolicitud,
    });

    permisos = {
      accionesPermitidas: jest.fn(() => ["ver-detalle", "modificar"]),
      puede: jest.fn(() => false),
      puedeAccederComparador: jest.fn(() => false),
      etiquetaAccion: jest.fn(() => "Modificar"),
      rutaAccion: jest.fn(() => null),
    };
    dialog = { open: jest.fn() };
    solicitudes = { listarVersionesEjemplo: jest.fn(() => []) };
    mid = {
      listarVersiones: jest.fn(() =>
        of({
          SolicitudId: 10,
          VersionActualId: 20,
          Total: 2,
          Versiones: [
            {
              VersionId: 20,
              Numero: 2,
              EstadoId: 8195,
              Estado: "ENVIADA_PROV_COT",
              EstadoNombre: "Enviada a proveedores",
              Vigente: true,
              FechaCreacion: "2026-12-10T10:00:00-05:00",
              UsuarioNombre: "Ana Solicitante",
            },
            {
              VersionId: 19,
              Numero: 1,
              EstadoId: 8195,
              Estado: "ENVIADA_PROV_COT",
              EstadoNombre: "Enviada a proveedores",
              Vigente: false,
              FechaCreacion: "2026-12-01T10:00:00-05:00",
              UsuarioNombre: "Ana Solicitante",
            },
          ],
        }),
      ),
    };
    TestBed.configureTestingModule({
      declarations: [DetalleSolicitudComponent],
      imports: [MatMenuModule, RouterTestingModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            data: datosRuta.asObservable(),
            snapshot: { data: datosRuta.value },
            paramMap: { get: () => "20" },
            firstChild: {
              snapshot: { routeConfig: { path: "items" } },
            },
          },
        },
        { provide: PermisosSolicitudService, useValue: permisos },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(100) } },
        { provide: SolicitudCotizacionMidService, useValue: mid },
        { provide: SolicitudesService, useValue: solicitudes },
        { provide: AlertService, useValue: { showAlert: jest.fn() } },
        { provide: MatDialog, useValue: dialog },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  function montar(): void {
    navegar = jest.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    fixture = TestBed.createComponent(DetalleSolicitudComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
  }

  it("muestra los identificadores reales, la etiqueta del catálogo y conserva las acciones", () => {
    montar();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("SOL-2026-0015");
    expect(texto).toContain("ID solicitud:");
    expect(texto).toContain("ID versión:");
    expect(componente.solicitud()?.estadoCatalogo?.etiqueta).toBe("Enviada a proveedores");
    expect(texto).toContain("Más acciones");
    expect(texto).not.toContain("v1.0 · Rev. 1");
    expect(componente.vista()).toBe("listo");
  });

  it("actualiza la vista al recibir un nuevo resultado del resolver tras reintentar", () => {
    montar();
    datosRuta.next({
      solicitud: {
        estado: "error",
        mensaje: "No fue posible conectar con el servicio de cotizaciones",
      } as ResultadoResolverSolicitud,
    });
    fixture.detectChanges();
    expect(componente.vista()).toBe("error");
    expect(componente.mensajeError()).toContain("No fue posible conectar");
    expect(fixture.nativeElement.textContent).toContain("No pudimos cargar el detalle");

    datosRuta.next({
      solicitud: { estado: "ok", solicitud } as ResultadoResolverSolicitud,
    });
    fixture.detectChanges();
    expect(componente.vista()).toBe("listo");
    expect(fixture.nativeElement.textContent).toContain("SOL-2026-0015");
  });

  it("muestra la versión en curso con su etiqueta v2.0 y el total", async () => {
    montar();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("Versión v2.0 de 2");
    expect(mid.listarVersiones).toHaveBeenCalledWith(20, 100);
  });

  it("abre el panel de versiones y navega conservando la pestaña activa", async () => {
    montar();
    await Promise.resolve();
    await Promise.resolve();
    dialog.open.mockReturnValue({
      afterClosed: () => of({ tipo: "seleccionar", versionId: 19 }),
    });
    componente.abrirPanelVersiones();
    expect(dialog.open).toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith([
      "/cotizaciones",
      "solicitudes",
      "19",
      "items",
    ]);
  });

  it("muestra el selector de versiones también en una solicitud mock", () => {
    montar();
    solicitudes.listarVersionesEjemplo.mockReturnValue([
      {
        id: "SOL-2026-0042-v1",
        numero: 1,
        etiqueta: "v1.0",
        estado: "borrador",
        estadoCatalogo: { codigo: "BORRADOR_COT", etiqueta: "Borrador" },
        vigente: false,
        borradorModificacion: true,
        anteriorId: null,
        fecha: "01/12/2026 09:00 COT",
        fechaIso: "2026-12-01T09:00:00-05:00",
        usuario: "Usuario de ejemplo",
      },
      {
        id: "SOL-2026-0042",
        numero: 2,
        etiqueta: "v2.0",
        estado: "enviada-con-modificaciones",
        estadoCatalogo: { codigo: "ENVIADA_PROV_MOD_COT", etiqueta: "Enviada con modificaciones" },
        vigente: true,
        borradorModificacion: false,
        anteriorId: "SOL-2026-0042-v1",
        fecha: "10/12/2026 10:00 COT",
        fechaIso: "2026-12-10T10:00:00-05:00",
        usuario: "Usuario de ejemplo",
      },
    ]);
    datosRuta.next({
      solicitud: {
        estado: "ok",
        solicitud: {
          ...solicitud,
          id: "SOL-2026-0042",
          solicitudId: undefined,
          versionId: undefined,
          mid: undefined,
          origenMid: false,
          registroActual: true,
          numeroSolicitud: "SOL-2026-0042",
        } as unknown as SolicitudDetalle,
      },
    });
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("Versión v2.0 de 2");
  });

  it("en una versión histórica muestra aviso de solo lectura y oculta acciones", async () => {
    montar();
    await Promise.resolve();
    await Promise.resolve();
    datosRuta.next({
      solicitud: {
        estado: "ok",
        solicitud: {
          ...solicitud,
          id: "19",
          versionId: 19,
          registroActual: false,
        } as SolicitudDetalle,
      },
    });
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("Está consultando una versión histórica");
    expect(texto).toContain("solo lectura");
    expect(texto).not.toContain("Más acciones");
    expect(componente.acciones()).toEqual([]);
    expect(componente.esVersionHistorica()).toBe(true);
  });

  it("el botón de reintentar navega con un query param distinto", () => {
    montar();
    componente.reintentar();
    expect(navegar).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { reintento: expect.any(Number) },
      queryParamsHandling: "merge",
    });
  });
});
