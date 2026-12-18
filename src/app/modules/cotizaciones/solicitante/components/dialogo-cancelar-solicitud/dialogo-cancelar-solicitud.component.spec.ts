import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ReactiveFormsModule } from "@angular/forms";
import {
  MAT_DIALOG_DATA,
  MatDialogRef,
} from "@angular/material/dialog";
import { of } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import { PermisosSolicitudService } from "src/app/core/services/permisos-solicitud.service";
import type { SolicitudCotizacionDetalleData } from "../../../models/solicitud-cotizacion-detalle.model";
import { SolicitudCotizacionMidService } from "../../../services/solicitud-cotizacion-mid.service";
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
  let mid: { obtenerDetalle: jest.Mock; cancelar: jest.Mock };
  let dialogRef: {
    keydownEvents: jest.Mock;
    close: jest.Mock;
    disableClose: boolean;
  };

  beforeEach(async () => {
    mid = {
      obtenerDetalle: jest.fn(() => of(detalle)),
      cancelar: jest.fn(() =>
        of({
          Id: 20,
          SolicitudId: 10,
          VersionId: 20,
          EstadoId: 8196,
          Estado: "CANCELADA_COT",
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

  it("carga el borrador real y lo cancela en el MID con el usuario de la sesión", async () => {
    expect(componente.usaMid).toBe(true);
    expect(mid.obtenerDetalle).toHaveBeenCalledWith(20, 100);
    expect(componente.vista()).toBe("listo");
    expect(componente.solicitud()?.titulo).toBe("Adquisición de servidores");

    componente.formulario.controls.justificacion.setValue(
      "Ya no se requiere continuar con esta solicitud.",
    );
    componente.aceptado.set(true);
    componente.confirmar();
    await fixture.whenStable();

    expect(mid.cancelar).toHaveBeenCalledWith(20, {
      UsuarioModificacionId: 100,
      Justificacion: "Ya no se requiere continuar con esta solicitud.",
    });
    expect(componente.vista()).toBe("exito");
    expect(componente.solicitud()?.estado).toBe("cancelada");
    expect(componente.solicitud()?.estadoCatalogo).toEqual({
      codigo: "CANCELADA_COT",
      etiqueta: "Cancelada",
    });
  });

  it("usa el código devuelto por el MID aunque no sea el valor por defecto", async () => {
    mid.cancelar.mockReturnValue(
      of({
        Id: 20,
        SolicitudId: 10,
        VersionId: 20,
        EstadoId: 8202,
        Estado: "CANCELADA_COT",
      }),
    );
    componente.formulario.controls.justificacion.setValue(
      "Ya no se requiere continuar con esta solicitud.",
    );
    componente.aceptado.set(true);
    componente.confirmar();
    await fixture.whenStable();
    expect(componente.solicitud()?.estadoCatalogo?.codigo).toBe("CANCELADA_COT");
  });
});
