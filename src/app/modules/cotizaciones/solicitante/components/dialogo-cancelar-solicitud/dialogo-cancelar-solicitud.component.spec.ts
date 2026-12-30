import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ReactiveFormsModule } from "@angular/forms";
import {
  MAT_DIALOG_DATA,
  MatDialogRef,
} from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import type { SolicitudCotizacionDetalleData } from "../../../models/solicitud-cotizacion-detalle.model";
import { EstadoSolicitudMidService } from "../../../services/estado-solicitud-mid.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../../../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../../../services/solicitudes.service";
import { DialogoCancelarSolicitudComponent } from "./dialogo-cancelar-solicitud.component";

describe("DialogoCancelarSolicitudComponent · filas reales del MID", () => {
  const detalle: SolicitudCotizacionDetalleData = {
    Id: 20,
    SolicitudId: 10,
    VersionId: 20,
    NumeroSolicitud: null,
    Vigencia: 2026,
    EstadoId: 8194,
    Estado: "BORRADOR_COT",
    EstadoNombre: "Borrador",
    UnidadEjecutoraId: 8454,
    UnidadEjecutoraNombre: "Rectoría",
    Titulo: "Adquisición de servidores",
    FechaApertura: "2026-03-02",
    FechaCierre: "2026-03-23",
    DependenciaSolicitanteId: 10,
    RegistroActual: true,
    Activo: true,
    Items: [],
    FormasPago: [],
    ActividadesEconomicas: [],
    NucleosBasicos: [],
    DocumentosRequeridos: [],
    Documentos: [],
    Historial: [],
  };

  let fixture: ComponentFixture<DialogoCancelarSolicitudComponent>;
  let componente: DialogoCancelarSolicitudComponent;
  let mid: { obtenerDetalle: jest.Mock };
  let estadoMid: { cambiarEstado: jest.Mock };
  const motivo = "Ya no se requiere continuar con esta solicitud.";
  let dialogRef: {
    keydownEvents: jest.Mock;
    close: jest.Mock;
    disableClose: boolean;
  };

  beforeEach(async () => {
    mid = { obtenerDetalle: jest.fn(() => of(detalle)) };
    estadoMid = {
      cambiarEstado: jest.fn(() =>
        of({
          SolicitudId: 10,
          VersionId: 20,
          Accion: "CANCELAR",
          EstadoAnterior: { Id: 8194, Codigo: "BORRADOR_COT" },
          EstadoNuevo: { Id: 8202, Codigo: "CANCELADA_COT" },
          ResponsableTerceroId: 100,
          Justificacion: motivo,
          Fecha: "2026-12-14T10:05:00",
        }),
      ),
    };
    dialogRef = {
      keydownEvents: jest.fn(() => of()),
      close: jest.fn(),
      disableClose: false,
    };
    TestBed.overrideComponent(DialogoCancelarSolicitudComponent, {
      set: { template: "" },
    });
    await TestBed.configureTestingModule({
      declarations: [DialogoCancelarSolicitudComponent],
      imports: [ReactiveFormsModule],
      providers: [
        {
          provide: MatDialogRef,
          useValue: dialogRef,
        },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { solicitudId: "20", origen: "listado" },
        },
        {
          provide: SolicitudCotizacionMidService,
          useValue: mid,
        },
        { provide: EstadoSolicitudMidService, useValue: estadoMid },
        {
          provide: SolicitudesService,
          useValue: { obtenerPorId: jest.fn(), cancelarSolicitud: jest.fn() },
        },
        {
          provide: UserService,
          useValue: { getPersonaId: jest.fn(() => Promise.resolve(100)) },
        },
        {
          provide: PermisosSolicitudService,
          useValue: { puede: jest.fn(() => true) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogoCancelarSolicitudComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  async function confirmar(): Promise<void> {
    componente.formulario.controls.justificacion.setValue(`<p>${motivo}</p>`);
    componente.aceptado.set(true);
    componente.confirmar();
    await fixture.whenStable();
  }

  it("carga el borrador real y lo cancela con la acción CANCELAR", async () => {
    expect(componente.usaMid).toBe(true);
    expect(mid.obtenerDetalle).toHaveBeenCalledWith(20, 100);
    expect(componente.vista()).toBe("listo");
    expect(componente.solicitud()?.titulo).toBe("Adquisición de servidores");

    await confirmar();

    // El cambio de estado recibe el Id de la solicitud (10), no el de la versión (20).
    expect(estadoMid.cambiarEstado).toHaveBeenCalledWith(10, {
      Accion: "CANCELAR",
      EstadoActualId: 8194,
      Justificacion: motivo,
    });
    expect(componente.vista()).toBe("exito");
    expect(componente.solicitud()).toMatchObject({
      estado: "cancelada",
      estadoCatalogo: { codigo: "CANCELADA_COT", etiqueta: "Cancelada" },
      mid: { versionId: 20, solicitudId: 10, estadoId: 8202 },
      cancelacion: {
        estadoAnterior: "borrador",
        justificacion: motivo,
        fecha: "14/12/2026 10:05 COT",
        usuario: "100",
      },
    });
  });

  it("muestra el mensaje del MID y permite cerrar si la cancelación falla", async () => {
    estadoMid.cambiarEstado.mockReturnValue(
      throwError(() => new SolicitudCotizacionMidError("El estado cambió", 409)),
    );
    await confirmar();

    expect(componente.vista()).toBe("listo");
    expect(componente.error()).toBe("El estado cambió");
    expect(componente.enviando()).toBe(false);
    expect(dialogRef.disableClose).toBe(false);
  });

  it("bloquea la cancelación desde una versión histórica", async () => {
    mid.obtenerDetalle.mockReturnValue(of({ ...detalle, RegistroActual: false }));
    componente.cargarSolicitud();
    await fixture.whenStable();

    expect(componente.vista()).toBe("bloqueada");
  });
});
