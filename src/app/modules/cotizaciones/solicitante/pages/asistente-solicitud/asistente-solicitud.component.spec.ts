import { DestroyRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormBuilder } from "@angular/forms";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import type { ContextoEdicionSolicitud } from "../../../models/edicion-solicitud.model";
import type { ResultadoCruce } from "../../../models/necesidad.model";
import { BorradorSolicitudService } from "../../../services/borrador-solicitud.service";
import { CalendarioFestivosService } from "../../../services/calendario-festivos.service";
import { RegistroPersonaJuridicaCatalogosService } from "../../../services/catalogos/registro-persona-juridica-catalogos.service";
import { DependenciasService } from "../../../services/dependencias.service";
import { DiferenciasSolicitudService } from "../../../services/diferencias-solicitud.service";
import { ReglasEdicionSolicitudService } from "../../../services/reglas-edicion-solicitud.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { AsistenteSolicitudComponent } from "./asistente-solicitud.component";

describe("AsistenteSolicitudComponent · acuerdo marco y borrador", () => {
  let componente: AsistenteSolicitudComponent;
  let reabrir: jest.Mock;
  let mid: {
    crear: jest.Mock;
    actualizar: jest.Mock;
    confirmarBorrador: jest.Mock;
  };
  let alerta: { showAlert: jest.Mock; showSuccessAlert: jest.Mock };
  let borradorMock: { cargar: jest.Mock; guardar: jest.Mock; eliminar: jest.Mock };
  let usuario: { getPersonaId: jest.Mock };

  const cruceConAcuerdo = {
    acuerdoMarco: { numero: "ACU-2026-CS-014" },
  } as unknown as ResultadoCruce;

  const cruceCompleto = {
    necesidad: {
      valor: "NEC-2026-00412",
      titulo: "Adquisición",
      etiqueta: "NEC-2026-00412 (Adquisición)",
      unidadEjecutora: "RECTORIA",
      vigencia: 2026,
    },
    presupuesto: { disponibilidades: [], valorCdp: 0 },
    solicitud: {
      titulo: "Adquisición de servidores",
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
  } as ResultadoCruce;

  beforeEach(() => {
    mid = {
      crear: jest.fn(),
      actualizar: jest.fn(() =>
        of({ Id: 20, SolicitudId: 10, EstadoId: 8194, Estado: "BORRADOR_COT" }),
      ),
      confirmarBorrador: jest.fn(() =>
        of({
          SolicitudId: 10,
          VersionId: 20,
          NumeroSolicitud: "SOL-2026-0015",
          EstadoCodigo: "BORRADOR_COT",
        }),
      ),
    };
    alerta = { showAlert: jest.fn(), showSuccessAlert: jest.fn() };
    borradorMock = {
      cargar: jest.fn(() => null),
      guardar: jest.fn(() => true),
      eliminar: jest.fn(),
    };
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(100)) };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReglasEdicionSolicitudService,
          useValue: {},
        },
        { provide: DiferenciasSolicitudService, useValue: {} },
        { provide: SolicitudesService, useValue: {} },
        { provide: MatDialog, useValue: {} },
        { provide: UserService, useValue: usuario },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: { obtenerCatalogoParametro: jest.fn(() => of([])) },
        },
        {
          provide: DependenciasService,
          useValue: { obtenerDependencias: jest.fn(() => of([])) },
        },
        {
          provide: CalendarioFestivosService,
          useValue: { cambios$: of(undefined), cargar: jest.fn() },
        },
        { provide: SolicitudCotizacionMidService, useValue: mid },
      ],
    });
    componente = TestBed.runInInjectionContext(
      () =>
        new AsistenteSolicitudComponent(
          new FormBuilder(),
          borradorMock as unknown as BorradorSolicitudService,
          { navigate: jest.fn() } as unknown as Router,
          alerta as unknown as AlertService,
          { onDestroy: jest.fn() } as unknown as DestroyRef,
          {
            cambios$: of(undefined),
            cargar: jest.fn(),
          } as unknown as CalendarioFestivosService,
          {
            obtenerDependencias: jest.fn(() => of([])),
          } as unknown as DependenciasService,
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

  it("permite entrar al paso documental sin SolicitudId confirmado", () => {
    componente.irAlPaso(6);

    expect(componente.pasoActual).toBe(6);
    expect(componente.solicitudId()).toBeNull();
    expect(componente.borradorVerificado()).toBe(false);
    expect(alerta.showAlert).not.toHaveBeenCalled();
  });

  it("continuar permite llegar al paso documental sin SolicitudId confirmado", async () => {
    componente.pasoActual = 5;

    await componente.continuar();

    expect(componente.pasoActual).toBe(6);
    expect(componente.solicitudId()).toBeNull();
    expect(alerta.showAlert).not.toHaveBeenCalled();
  });

  it("crea y solo asigna los IDs tras confirmar el borrador por lectura", async () => {
    mid.crear.mockReturnValue(
      of({
        Id: 20,
        SolicitudId: 10,
        VersionId: 20,
        EstadoId: 8194,
        Estado: "BORRADOR_COT",
        NumeroSolicitud: "SOL-2026-0015",
      }),
    );
    componente.resultadoCruce.set(cruceCompleto);
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    await componente.continuar();

    expect(mid.crear).toHaveBeenCalledTimes(1);
    expect(mid.confirmarBorrador).toHaveBeenCalledWith(10, "SOL-2026-0015");
    expect(componente.solicitudId()).toBe(10);
    expect(componente.versionId()).toBe(20);
    expect(componente.borradorVerificado()).toBe(true);
    expect(componente.pasoActual).toBe(2);
  });

  it("permite corregir un 400 sin asignar IDs ni marcar la creación como ambigua", async () => {
    mid.crear
      .mockReturnValueOnce(
        throwError(
          () => new SolicitudCotizacionMidError("Datos inválidos", 400),
        ),
      )
      .mockReturnValueOnce(
        of({
          Id: 20,
          SolicitudId: 10,
          VersionId: 20,
          EstadoId: 8194,
          Estado: "BORRADOR_COT",
        }),
      );
    componente.resultadoCruce.set(cruceCompleto);
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    await componente.continuar();

    expect(componente.solicitudId()).toBeNull();
    expect(componente.borradorVerificado()).toBe(false);
    expect(mid.crear).toHaveBeenCalledTimes(1);

    await componente.continuar();

    expect(mid.crear).toHaveBeenCalledTimes(2);
    expect(componente.solicitudId()).toBe(10);
    expect(componente.borradorVerificado()).toBe(true);
  });

  it("no repite un POST ambiguo si no existe una clave fiable para reconciliar", async () => {
    mid.crear.mockReturnValue(
      throwError(
        () => new SolicitudCotizacionMidError("Error de red", 0),
      ),
    );
    componente.resultadoCruce.set(cruceCompleto);
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    await componente.continuar();
    await componente.continuar();

    expect(mid.crear).toHaveBeenCalledTimes(1);
    expect(mid.confirmarBorrador).not.toHaveBeenCalled();
    expect(componente.solicitudId()).toBeNull();
    expect(componente.borradorVerificado()).toBe(false);
    expect(alerta.showAlert).toHaveBeenCalledWith(
      "No se pudo confirmar el borrador",
      expect.stringContaining("No se volverá a enviar el POST"),
    );
  });

  it("reconcilia un resultado ambiguo con lectura y no repite el POST", async () => {
    mid.crear.mockReturnValue(
      throwError(
        () =>
          new SolicitudCotizacionMidError(
            "Resultado ambiguo",
            502,
            "",
            10,
          ),
      ),
    );
    mid.confirmarBorrador
      .mockReturnValueOnce(throwError(() => new Error("Lectura temporalmente fallida")))
      .mockReturnValueOnce(
        of({
          SolicitudId: 10,
          VersionId: 20,
          NumeroSolicitud: "SOL-2026-0015",
          EstadoCodigo: "BORRADOR_COT",
        }),
      );
    componente.resultadoCruce.set(cruceCompleto);
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });

    await componente.continuar();

    expect(componente.solicitudId()).toBeNull();
    expect(componente.borradorVerificado()).toBe(false);
    expect(mid.crear).toHaveBeenCalledTimes(1);

    await componente.continuar();

    expect(mid.crear).toHaveBeenCalledTimes(1);
    expect(mid.confirmarBorrador).toHaveBeenCalledTimes(2);
    expect(componente.solicitudId()).toBe(10);
    expect(componente.versionId()).toBe(20);
    expect(componente.borradorVerificado()).toBe(true);
    expect(componente.pasoActual).toBe(2);
  });

  it("al iniciar una nueva solicitud limpia el borrador local y no restaura datos", () => {
    componente.ngOnInit();

    expect(borradorMock.eliminar).toHaveBeenCalledTimes(1);
    expect(borradorMock.cargar).not.toHaveBeenCalled();
    expect(componente.necesidadForm.get("numeroNecesidad")?.value).toBe("");
    expect(componente.estadoMensaje()).toBe("Borrador sin guardar");
  });

  it("en edición, regresar desde el paso 1 vuelve al detalle sin abrir modal", () => {
    componente.contextoEdicion = {
      solicitud: { id: "20" },
    } as unknown as ContextoEdicionSolicitud;
    componente.pasoActual = 1;
    const emitido = jest.fn();
    componente.descartado.subscribe(emitido);

    componente.regresar();

    expect(emitido).toHaveBeenCalledTimes(1);
  });

  it("guarda parcialmente en el MID sin escribir en localStorage", async () => {
    const setItem = jest.spyOn(Storage.prototype, "setItem");
    componente.unidadesEjecutoras.set([
      { id: 8454, codigo: "RECTORIA", nombre: "Rectoría" },
    ]);
    componente.resultadoCruce.set(cruceCompleto);
    componente.versionId.set(20);
    componente.solicitudId.set(10);
    componente.necesidadForm.patchValue({
      unidadEjecutora: "RECTORIA",
      vigencia: "2026",
      numeroNecesidad: "NEC-2026-00412",
    });
    componente.datosGeneralesForm.patchValue({
      dependenciaSolicitante: 10,
      fechaApertura: "2026-03-02",
    });

    await componente.guardarBorrador();

    expect(mid.actualizar).toHaveBeenCalledWith(
      20,
      expect.objectContaining({
        UsuarioModificacionId: 100,
        DependenciaSolicitanteId: 10,
        FechaApertura: "2026-03-02",
        Titulo: "Adquisición de servidores",
      }),
    );
    const payload = mid.actualizar.mock.calls[0][1] as Record<string, unknown>;
    expect(payload["FechaCierre"]).toBeUndefined();
    expect(payload["DependenciaDestinoId"]).toBeUndefined();
    expect(setItem).not.toHaveBeenCalled();
    expect(alerta.showAlert).toHaveBeenCalledWith(
      "Borrador guardado",
      expect.stringContaining("sistema"),
    );
    setItem.mockRestore();
  });
});
