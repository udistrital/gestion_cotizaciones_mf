import { NO_ERRORS_SCHEMA } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FilaAnexoComponent } from "./fila-anexo.component";

describe("FilaAnexoComponent", () => {
  it.each(["subiendo", "error"] as const)(
    "muestra el identificador de operación durante el estado %s",
    (estado) => {
      TestBed.configureTestingModule({
        declarations: [FilaAnexoComponent],
        schemas: [NO_ERRORS_SCHEMA],
      });
      const fixture = TestBed.createComponent(FilaAnexoComponent);
      fixture.componentInstance.anexo = {
        id: "local",
        operacionId: "e72a6e9a-b951-4e51-95bd-68e47f30f308",
        nombre: "anexo.pdf",
        pesoBytes: 1000,
        icono: "picture_as_pdf",
        estado,
        progreso: 0,
        subidoEl: "",
        autor: "",
        cargaParcial: estado === "error",
      };
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain(
        "Operación: e72a6e9a-b951-4e51-95bd-68e47f30f308",
      );
    },
  );
});
