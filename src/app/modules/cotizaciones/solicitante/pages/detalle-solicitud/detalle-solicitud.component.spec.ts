import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { MatMenuModule } from "@angular/material/menu";
import { ActivatedRoute, Router } from "@angular/router";
import { RouterTestingModule } from "@angular/router/testing";
import { BehaviorSubject } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ResultadoResolverSolicitud } from "../../../resolvers/solicitud.resolver";
import type { SolicitudDetalle } from "../../../models/solicitud.model";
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
          },
        },
        { provide: PermisosSolicitudService, useValue: permisos },
        { provide: AlertService, useValue: { showAlert: jest.fn() } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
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
