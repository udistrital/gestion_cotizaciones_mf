import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl, FormGroup } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { of, Subject } from "rxjs";
import {
  NecesidadOpcion,
  ResultadoCruce,
} from "../../../../models/necesidad.model";
import { SicapitalService } from "../../../../services/sicapital.service";
import { PasoNecesidadComponent } from "./paso-necesidad.component";

describe("PasoNecesidadComponent · acuerdo marco y borrador restaurado", () => {
  const opcion: NecesidadOpcion = {
    valor: "NEC-2026-00412",
    titulo: "Adquisición Servidores y TIC",
    etiqueta: "NEC-2026-00412 (Adquisición Servidores y TIC)",
    unidadEjecutora: "RECTORIA",
    vigencia: 2026,
  };

  const resultadoConAcuerdo: ResultadoCruce = {
    necesidad: opcion,
    presupuesto: { disponibilidades: [], valorCdp: 45_000_000 },
    solicitud: {
      titulo: "Adquisición",
      vigencia: 2026,
      objeto: "Objeto",
      justificacion: "Justificación",
      sede: "Sede",
      plazo: "45 días",
      controlPresupuestal: "100%",
    },
    responsable: {
      nombres: "Andrés",
      apellidos: "Rincón",
      identificacion: "C.C. 1",
      unidadEjecutora: "Rectoría",
      ordenadorGasto: "ORD-0042",
      ordenadorGastoId: 292829,
    },
    caracteristicas: {
      objetivo: "Objetivo",
      requisitos: "Requisitos",
      observaciones: "Observaciones",
      plazoEjecucion: "45 días",
    },
    acuerdoMarco: {
      numero: "ACU-2026-CS-014",
      vigencia: 2026,
      valorCdp: 45_000_000,
      tipoProceso: "Adquisición centralizada",
      explicacion: "Explicación del acuerdo",
    },
  };

  let fixture: ComponentFixture<PasoNecesidadComponent>;
  let componente: PasoNecesidadComponent;
  let form: FormGroup;
  let sicapital: { listarNecesidades: jest.Mock; cruzar: jest.Mock };
  let dialog: { open: jest.Mock };
  let cierres: Subject<boolean>[];

  function montar(valores: {
    unidadEjecutora: string;
    vigencia: string;
    numeroNecesidad: string;
  }): void {
    form = new FormGroup({
      unidadEjecutora: new FormControl(valores.unidadEjecutora),
      vigencia: new FormControl(valores.vigencia),
      numeroNecesidad: new FormControl(valores.numeroNecesidad),
    });
    TestBed.configureTestingModule({
      declarations: [PasoNecesidadComponent],
      providers: [
        { provide: SicapitalService, useValue: sicapital },
        { provide: MatDialog, useValue: dialog },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoNecesidadComponent);
    componente = fixture.componentInstance;
    componente.form = form;
    componente.ngOnInit();
  }

  beforeEach(() => {
    sicapital = {
      listarNecesidades: jest.fn(() => of([opcion])),
      cruzar: jest.fn(() => of(resultadoConAcuerdo)),
    };
    cierres = [];
    dialog = {
      open: jest.fn(() => {
        const cierre = new Subject<boolean>();
        cierres.push(cierre);
        return { afterClosed: () => cierre.asObservable() };
      }),
    };
  });

  it("vuelve a abrir el acuerdo pendiente al intentar continuar después de cerrarlo", () => {
    montar({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });
    const acuerdoEmitido: boolean[] = [];
    componente.cambioAcuerdo.subscribe((valor) => acuerdoEmitido.push(valor));

    expect(sicapital.cruzar).toHaveBeenCalledTimes(1);
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(componente.acuerdoPendiente()).toBe(false);

    // Simula "Cancelar / Cerrar" del modal.
    cierres[0].next(false);
    cierres[0].complete();
    expect(componente.acuerdoPendiente()).toBe(true);
    expect(acuerdoEmitido.at(-1)).toBe(false);

    // El intento de continuar reabre el modal.
    componente.reabrirAcuerdoPendiente();
    expect(dialog.open).toHaveBeenCalledTimes(2);
    expect(componente.acuerdoPendiente()).toBe(false);

    // Mientras el modal está abierto no se abre otro.
    componente.reabrirAcuerdoPendiente();
    expect(dialog.open).toHaveBeenCalledTimes(2);

    // Aceptar libera el bloqueo.
    cierres[1].next(true);
    cierres[1].complete();
    expect(componente.acuerdoPendiente()).toBe(false);
    expect(acuerdoEmitido.at(-1)).toBe(true);

    componente.reabrirAcuerdoPendiente();
    expect(dialog.open).toHaveBeenCalledTimes(2);
  });

  it("limpia una necesidad restaurada que no pertenece a la unidad y vigencia", () => {
    montar({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00388",
    });

    expect(sicapital.cruzar).not.toHaveBeenCalled();
    expect(form.get("numeroNecesidad")?.value).toBe("");
    expect(componente.vista()).toBe("inicial");
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it("consulta una necesidad restaurada cuando pertenece a las opciones cargadas", () => {
    montar({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    expect(sicapital.cruzar).toHaveBeenCalledWith({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });
    expect(componente.vista()).toBe("cargado");
    expect(dialog.open).toHaveBeenCalledTimes(1);
  });
});
