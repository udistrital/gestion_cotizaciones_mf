import { DestroyRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormBuilder } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ResultadoCruce } from "../../../models/necesidad.model";
import { BorradorSolicitudService } from "../../../services/borrador-solicitud.service";
import { CalendarioFestivosService } from "../../../services/calendario-festivos.service";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { DiferenciasSolicitudService } from "../../../services/diferencias-solicitud.service";
import { EdicionSolicitudService } from "../../../services/edicion-solicitud.service";
import { ReglasEdicionSolicitudService } from "../../../services/reglas-edicion-solicitud.service";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { AsistenteSolicitudComponent } from "./asistente-solicitud.component";

describe("AsistenteSolicitudComponent · acuerdo marco pendiente", () => {
  let componente: AsistenteSolicitudComponent;
  let reabrir: jest.Mock;

  const cruceConAcuerdo = {
    acuerdoMarco: { numero: "ACU-2026-CS-014" },
  } as unknown as ResultadoCruce;

  beforeEach(() => {
    const mid = { crear: jest.fn(), actualizar: jest.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReglasEdicionSolicitudService,
          useValue: {},
        },
        { provide: EdicionSolicitudService, useValue: {} },
        { provide: DiferenciasSolicitudService, useValue: {} },
        { provide: SolicitudesService, useValue: {} },
        { provide: MatDialog, useValue: {} },
        { provide: UserService, useValue: {} },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: {},
        },
        { provide: SolicitudCotizacionMidService, useValue: mid },
      ],
    });
    componente = TestBed.runInInjectionContext(
      () =>
        new AsistenteSolicitudComponent(
          new FormBuilder(),
          { cargar: jest.fn(() => null), guardar: jest.fn(() => true) } as unknown as BorradorSolicitudService,
          { navigate: jest.fn() } as unknown as Router,
          { showAlert: jest.fn() } as unknown as AlertService,
          { onDestroy: jest.fn() } as unknown as DestroyRef,
          {} as CalendarioFestivosService,
          {} as DependenciasService,
        ),
    );
    reabrir = jest.fn();
    (
      componente as unknown as {
        pasoNecesidad?: { reabrirAcuerdoPendiente: jest.Mock };
      }
    ).pasoNecesidad = { reabrirAcuerdoPendiente: reabrir };
  });

  it("mantiene habilitado el paso 1 aunque el acuerdo esté pendiente", () => {
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.estadoCruce.set("cargado");
    componente.resultadoCruce.set(cruceConAcuerdo);
    componente.acuerdoAceptado.set(false);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    expect(componente.pasoValido).toBe(true);
  });

  it("al pulsar Continuar con el acuerdo pendiente reabre el modal y no avanza", async () => {
    componente.pasoActual = 1;
    componente.resultadoCruce.set(cruceConAcuerdo);
    componente.acuerdoAceptado.set(false);

    await componente.continuar();

    expect(reabrir).toHaveBeenCalledTimes(1);
    expect(componente.pasoActual).toBe(1);
  });

  it("al intentar navegar por el stepper con el acuerdo pendiente reabre el modal y no avanza", () => {
    componente.pasoActual = 1;
    componente.resultadoCruce.set(cruceConAcuerdo);
    componente.acuerdoAceptado.set(false);

    componente.irAlPaso(2);

    expect(reabrir).toHaveBeenCalledTimes(1);
    expect(componente.pasoActual).toBe(1);
  });
});
