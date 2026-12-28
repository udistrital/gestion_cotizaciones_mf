import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { PanelVersionesComponent } from "./panel-versiones.component";

describe("PanelVersionesComponent", () => {
  let fixture: ComponentFixture<PanelVersionesComponent>;
  let cerrar: jest.Mock;

  const versiones = [
    {
      id: 19,
      numero: 1,
      etiqueta: "v1.0",
      estado: "enviada-proveedores" as const,
      estadoCatalogo: { codigo: "ENVIADA_PROV_COT", etiqueta: "Enviada" },
      vigente: false,
      borradorModificacion: false,
      anteriorId: null,
      fecha: "01/12/2026 09:00 COT",
      fechaIso: "2026-12-01T09:00:00-05:00",
      usuario: "Ana",
    },
    {
      id: 20,
      numero: 2,
      etiqueta: "v2.0",
      estado: "enviada-proveedores" as const,
      estadoCatalogo: { codigo: "ENVIADA_PROV_COT", etiqueta: "Enviada" },
      vigente: true,
      borradorModificacion: false,
      anteriorId: 19,
      fecha: "10/12/2026 10:00 COT",
      fechaIso: "2026-12-10T10:00:00-05:00",
      usuario: "Ana",
    },
  ];

  beforeEach(() => {
    cerrar = jest.fn();
    TestBed.configureTestingModule({
      declarations: [PanelVersionesComponent],
      providers: [
        {
          provide: MatDialogRef,
          useValue: { close: cerrar },
        },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            versiones,
            seleccionadaId: 19,
            versionActualId: 20,
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PanelVersionesComponent);
    fixture.detectChanges();
  });

  it("muestra la vigente y las versiones de la más reciente a la más antigua", () => {
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain("2 versiones registradas");
    expect(texto).toContain("v2.0");
    expect(texto).toContain("Volver a la versión vigente");
    const botones = Array.from(
      fixture.nativeElement.querySelectorAll(".version"),
    ) as HTMLButtonElement[];
    expect(botones).toHaveLength(2);
    expect(botones[0].textContent).toContain("v2.0");
    expect(botones[1].textContent).toContain("v1.0");
    expect(botones[1].getAttribute("aria-current")).toBe("true");
  });

  it("emite la versión seleccionada y el regreso a la vigente", () => {
    fixture.componentInstance.seleccionar(versiones[1]);
    expect(cerrar).toHaveBeenCalledWith({ tipo: "seleccionar", versionId: 20 });
    fixture.componentInstance.irAVigente();
    expect(cerrar).toHaveBeenCalledWith({ tipo: "vigente" });
  });
});
