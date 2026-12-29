import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, Router } from "@angular/router";
import { BehaviorSubject, of } from "rxjs";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import { RolService } from "src/app/core/services/rol.service";
import type { SolicitudDetalle } from "../../../models/solicitud.model";
import type { ResultadoResolverSolicitud } from "../../../resolvers/solicitud.resolver";
import { ObservacionesService } from "../../../services/observaciones.service";
import { ForoObservacionesPageComponent } from "./foro-observaciones-page.component";

describe("ForoObservacionesPageComponent", () => {
  const solicitud = { id: "20", estado: "enviada-proveedores" } as SolicitudDetalle;
  let datos: BehaviorSubject<{ solicitud: ResultadoResolverSolicitud }>;
  let observaciones: { listarObservaciones: jest.Mock };
  let router: { navigate: jest.Mock };
  let fixture: ComponentFixture<ForoObservacionesPageComponent>;

  const montar = (resultado: ResultadoResolverSolicitud) => {
    datos = new BehaviorSubject({ solicitud: resultado });
    observaciones = { listarObservaciones: jest.fn(() => of([])) };
    router = { navigate: jest.fn() };
    TestBed.overrideComponent(ForoObservacionesPageComponent, {
      set: { template: "" },
    });
    TestBed.configureTestingModule({
      declarations: [ForoObservacionesPageComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { data: datos, snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: Router, useValue: router },
        { provide: ObservacionesService, useValue: observaciones },
        { provide: PermisosSolicitudService, useValue: { puede: () => true } },
        { provide: RolService, useValue: { estaCargado: () => true, tieneRol: () => true } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ForoObservacionesPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it("usa la solicitud que entrega el resolver de la ruta", () => {
    const componente = montar({ estado: "ok", solicitud });
    expect(componente.estado()).toBe("listo");
    expect(componente.solicitud()).toBe(solicitud);
    expect(observaciones.listarObservaciones).toHaveBeenCalledWith("20");
  });

  it("muestra que la solicitud no existe", () => {
    expect(montar({ estado: "no-encontrada" }).estado()).toBe("no-encontrada");
    expect(observaciones.listarObservaciones).not.toHaveBeenCalled();
  });

  it("muestra el error y se recupera cuando el reintento vuelve a resolver", () => {
    const componente = montar({ estado: "error", mensaje: "Servicio no disponible" });
    expect(componente.estado()).toBe("error");
    expect(componente.errorCarga()).toBe("Servicio no disponible");

    componente.reintentarCargaSolicitud();
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { reintento: expect.any(Number) } }),
    );

    datos.next({ solicitud: { estado: "ok", solicitud } });
    expect(componente.estado()).toBe("listo");
    expect(componente.errorCarga()).toBe("");
  });
});
