import { DestroyRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { of } from "rxjs";
import { AlertService } from "src/app/shared/services/alert.service";
import {
  DatosRevision,
  datosRevisionVacios,
} from "../../../../models/revision.model";
import type { ResumenSolicitudProveedores } from "../../../../models/proveedores.model";
import { CalendarioFestivosService } from "../../../../services/calendario-festivos.service";
import { PasoRevisionComponent } from "./paso-revision.component";

const datosRevision: DatosRevision = {
  ...datosRevisionVacios(),
  numeroNecesidad: "NEC-2026-00105",
  numeroCdp: "CDP-2026-00612",
  valorCdp: "$ 9.450.000 COP",
  unidadEjecutora: "Rectoría",
  fechaAperturaLarga: "01 de Diciembre de 2026",
  fechaCierreLarga: "31 de Diciembre de 2026",
  diasPlazo: 22,
  criterioSeleccion: "Menor precio",
  tipoContrato: "Contraentrega",
  medioPago: "Transferencia",
  nucleoSnies: "Agronomía",
};

const resumen: ResumenSolicitudProveedores = {
  objeto: "Renovación de licencias",
  numeroCotizacion: "NEC-2026-00105",
  vigencia: "2026",
  unidadEjecutora: "Rectoría",
  responsable: "Ana Solicitante",
  dependenciaSolicitante: "Dependencia solicitante",
  ordenadorGasto: "Ordenador del gasto",
  fechaApertura: "2026-12-01",
  fechaCierre: "2026-12-31",
  tipoNecesidad: "servicios",
};

function crearComponente(open = jest.fn()): PasoRevisionComponent {
  TestBed.configureTestingModule({
    providers: [
      { provide: MatDialog, useValue: { open } },
      {
        provide: AlertService,
        useValue: { showAlert: jest.fn(), showSuccessAlert: jest.fn() },
      },
      {
        provide: CalendarioFestivosService,
        useValue: { degradado: jest.fn(() => false) },
      },
    ],
  });
  return TestBed.runInInjectionContext(
    () => new PasoRevisionComponent(),
  );
}

describe("PasoRevisionComponent · resumen persistido", () => {
  afterEach(() => TestBed.resetTestingModule());

  it("presenta los datos persistidos reales sin radicado ni proveedores simulados", () => {
    const componente = crearComponente();
    componente.resumen = resumen;
    componente.datosRevision = datosRevision;
    componente.identificadorSolicitud = "Solicitud #10";
    componente.estadoSolicitud = "Borrador";
    componente.proveedoresObjetivo = 3;
    componente.items = [];
    componente.actividades = [];

    const radicacion = componente.radicacion();
    expect(radicacion.numeroCotizacion).toBe("Solicitud #10");
    expect(radicacion.vigencia).toBe("2026");
    expect(radicacion.proveedoresObjetivo).toBe(3);
    expect(radicacion.estado).toBe("Borrador");
    expect(radicacion.unidadEjecutora).toBe("Rectoría");
    expect(radicacion.objeto).toBe("Renovación de licencias");
    expect(JSON.stringify(radicacion)).not.toContain("COT-2026-00412");
    expect(JSON.stringify(radicacion)).not.toContain("12 proveedores");
  });

  it("solo muestra éxito cuando el MID confirma la transición ENVIAR", () => {
    const open = jest.fn(() => ({ afterClosed: () => of(true) }));
    const componente = crearComponente(open);
    componente.resumen = resumen;
    componente.datosRevision = datosRevision;
    componente.identificadorSolicitud = "Solicitud #10";
    componente.estadoSolicitud = "Borrador";
    componente.verificacionFinal = [
      { titulo: "Criterio", detalle: "ok", cumple: true, estado: "guardado" },
    ];
    componente.enviarSolicitud = () =>
      of({
        SolicitudId: 10,
        VersionId: 7,
        Accion: "ENVIAR",
        EstadoAnterior: { Id: 8194, Codigo: "BORRADOR_COT" },
        EstadoNuevo: { Id: 8195, Codigo: "ENVIADA_PROV_COT" },
        ResponsableTerceroId: 292829,
        Justificacion: "Envío de la solicitud a proveedores",
        Fecha: "2026-12-30T12:00:00-05:00",
      });

    componente.procesar();

    expect(open).toHaveBeenCalledTimes(1);
    expect(componente.completado()).toBe(true);
    expect(componente.radicacion().estado).toBe("Enviada a proveedores");
    expect(componente.fechaRadicacion()).not.toBeNull();
  });

  it("no procesa si el checklist persistido no está completo", () => {
    const open = jest.fn();
    const componente = crearComponente(open);
    componente.verificacionFinal = [
      {
        titulo: "Pendiente",
        detalle: "Hay cambios sin guardar",
        cumple: false,
        estado: "pendiente",
      },
    ];
    componente.enviarSolicitud = () => of({});

    componente.procesar();

    expect(open).not.toHaveBeenCalled();
    expect(componente.completado()).toBe(false);
  });
});
