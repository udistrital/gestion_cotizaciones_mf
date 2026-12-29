import { HttpErrorResponse } from "@angular/common/http";
import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl, FormGroup } from "@angular/forms";
import { Subject, of, throwError } from "rxjs";
import {
  AnexoSolicitud,
  DocumentoOferente,
  NOMBRE_ORIGINAL_NO_DISPONIBLE,
} from "src/app/modules/cotizaciones/models/documentos.model";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import {
  DocumentoRequeridoRemoto,
  DocumentosRequeridosService,
} from "src/app/modules/cotizaciones/services/documentos-requeridos.service";
import { DocumentosSolicitudService } from "src/app/modules/cotizaciones/services/documentos-solicitud.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { PasoDocumentosComponent } from "./paso-documentos.component";

/**
 * Pruebas de la tarjeta 2 del paso 6 (documentos que debe presentar el
 * oferente). El MID se simula: se verifica qué se le envía y que la tabla
 * solo muestre lo que el MID confirmó.
 */
describe("PasoDocumentosComponent · documentos requeridos", () => {
  const ID_SOLICITUD = 1;

  const remoto: DocumentoRequeridoRemoto = {
    Id: 7,
    SolicitudCotizacionId: ID_SOLICITUD,
    TipoDocumentoId: 5,
    Descripcion: "RUT con fecha reciente",
    Obligatorio: true,
    Activo: true,
  };

  const errorMid = (status: number, mensaje: string) =>
    throwError(
      () =>
        new HttpErrorResponse({
          status,
          error: { Success: false, Message: mensaje, Data: null },
        }),
    );

  let fixture: ComponentFixture<PasoDocumentosComponent>;
  let componente: PasoDocumentosComponent;
  let requeridos: {
    listar: jest.Mock;
    crear: jest.Mock;
    actualizar: jest.Mock;
    eliminar: jest.Mock;
  };
  let alerta: { showAlert: jest.Mock };
  let documentosAnexos: {
    listar: jest.Mock;
    cargar: jest.Mock;
    retirar: jest.Mock;
    resolverTipoDocumentoId: jest.Mock;
  };

  function montar(opciones: {
    idSolicitud?: number | null;
    borrador?: readonly DocumentoOferente[];
    borradorAnexos?: readonly AnexoSolicitud[];
  } = {}): void {
    fixture = TestBed.createComponent(PasoDocumentosComponent);
    componente = fixture.componentInstance;
    componente.form = new FormGroup({
      anexos: new FormControl(opciones.borradorAnexos ?? []),
      requeridos: new FormControl(opciones.borrador ?? []),
    });
    componente.idSolicitud =
      opciones.idSolicitud === undefined ? ID_SOLICITUD : opciones.idSolicitud;
    fixture.detectChanges();
  }

  /** Fila guardada (viene del MID) por su documentoId. */
  function fila(documentoId: number): DocumentoOferente | undefined {
    return componente
      .documentos()
      .find((documento) => documento.documentoId === documentoId);
  }

  /** Evento con un control real, como el que entrega la plantilla. */
  function eventoCon<T extends HTMLElement & { value: string }>(
    control: T,
    valor: string,
  ): Event {
    control.value = valor;
    return { target: control } as unknown as Event;
  }

  function selectorClasificacion(valorGuardado: string): HTMLSelectElement {
    const selector = document.createElement("select");
    for (const valor of ["obligatorio", "complementario"]) {
      const opcion = document.createElement("option");
      opcion.value = valor;
      selector.appendChild(opcion);
    }
    selector.value = valorGuardado;
    return selector;
  }

  beforeEach(() => {
    requeridos = {
      listar: jest.fn(() => of([remoto])),
      crear: jest.fn(),
      actualizar: jest.fn(),
      eliminar: jest.fn(),
    };
    documentosAnexos = {
      listar: jest.fn(() => of([])),
      cargar: jest.fn(),
      retirar: jest.fn(),
      resolverTipoDocumentoId: jest.fn((codigo: string) =>
        of(codigo === "DOC_REQ" ? 5 : 6),
      ),
    };
    alerta = { showAlert: jest.fn() };

    TestBed.configureTestingModule({
      declarations: [PasoDocumentosComponent],
      providers: [
        { provide: DocumentosRequeridosService, useValue: requeridos },
        { provide: AlertService, useValue: alerta },
        { provide: DocumentosSolicitudService, useValue: documentosAnexos },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: {
            obtenerCatalogoParametro: () =>
              of([
                { id: 1, codigo: "OBLIGATORIO", nombre: "Obligatorio" },
                { id: 2, codigo: "COMPLEMENTARIO", nombre: "Complementario" },
              ]),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  describe("al abrir el paso", () => {
    it("consulta el MID y muestra los requisitos activos junto a los fijos", () => {
      montar();

      expect(requeridos.listar).toHaveBeenCalledWith(ID_SOLICITUD);
      expect(fila(7)).toMatchObject({
        id: "7",
        instruccion: "RUT con fecha reciente",
        clasificacion: "obligatorio",
        tipoDocumentoId: 5,
        fijo: false,
      });
      expect(componente.documentos().some((doc) => doc.fijo)).toBe(true);
    });

    describe("consultas concurrentes de anexos", () => {
        it("conserva una carga iniciada después de consultar y muestra su error parcial", () => {
          const consulta = new Subject<readonly { Id: number; Nombre: string }[]>();
          const carga = new Subject<never>();
          documentosAnexos.listar.mockReturnValue(consulta);
          documentosAnexos.cargar.mockReturnValue(carga);
          montar();

          const archivo = new File(["a".repeat(1000)], "nuevo.pdf", {
            type: "application/pdf",
          });
          componente.alElegirArchivos({
            target: { files: [archivo], value: "" },
          } as unknown as Event);
          expect(componente.anexos()[0].estado).toBe("subiendo");
          expect(documentosAnexos.cargar).toHaveBeenCalledWith(
            ID_SOLICITUD, archivo, componente.anexos()[0].operacionId,
          );
          expect(componente.anexos()[0].operacionId).toBe(componente.anexos()[0].id);

          consulta.next([]);
          consulta.complete();
          expect(componente.anexos()).toHaveLength(1);
          carga.error(new HttpErrorResponse({
            status: 502,
            error: {
              Message: "Asociación no confirmada",
              Data: { ResultadoParcial: true },
            },
          }));
          expect(componente.anexos()[0]).toMatchObject({
            nombre: "nuevo.pdf",
            estado: "error",
            cargaParcial: true,
            detalle: "Asociación no confirmada",
          });
          componente.descartarAnexo(componente.anexos()[0].id);
          expect(componente.anexos()).toHaveLength(1);
        });

        it("no restaura una asociación retirada mientras la consulta estaba pendiente", () => {
          const consulta = new Subject<readonly { Id: number; Nombre: string }[]>();
          documentosAnexos.listar.mockReturnValue(consulta);
          documentosAnexos.retirar.mockReturnValue(of(undefined));
          montar({
            borradorAnexos: [{
              id: "41",
              documentoId: 41,
              nombre: "retirado.pdf",
              pesoBytes: 1200,
              icono: "insert_drive_file",
              estado: "cargado",
              progreso: 100,
              subidoEl: "",
              autor: "",
            }],
          });

          componente.eliminarAnexo("41");
          consulta.next([{ Id: 41, Nombre: "retirado.pdf" }]);
          consulta.complete();

          expect(componente.anexos()).toHaveLength(0);
        });

        it("ignora la respuesta anterior al terminar una carga y conserva la fila confirmada", () => {
          const anterior = new Subject<readonly { Id: number; Nombre: string }[]>();
          const posterior = new Subject<readonly { Id: number; Nombre: string }[]>();
          const carga = new Subject<{ Id: number; Nombre: string }>();
          documentosAnexos.listar
            .mockReturnValueOnce(anterior)
            .mockReturnValueOnce(posterior);
          documentosAnexos.cargar.mockReturnValue(carga);
          montar();

          componente.alElegirArchivos({
            target: {
              files: [new File(["a".repeat(1000)], "nuevo.pdf", { type: "application/pdf" })],
              value: "",
            },
          } as unknown as Event);
          carga.next({ Id: 42, Nombre: "nuevo.pdf" });
          carga.complete();
          anterior.next([{ Id: 41, Nombre: "respuesta-antigua.pdf" }]);
          posterior.next([{ Id: 42, Nombre: "nuevo.pdf" }]);

          expect(componente.anexos()).toHaveLength(1);
          expect(componente.anexos()[0]).toMatchObject({
            documentoId: 42,
            nombre: "nuevo.pdf",
            estado: "cargado",
          });
        });

        it("mantiene el UUID y no reintenta si se pierde la respuesta del MID", () => {
          const carga = new Subject<never>();
          documentosAnexos.cargar.mockReturnValue(carga);
          montar();
          const archivo = new File(["a".repeat(1000)], "nuevo.pdf", {
            type: "application/pdf",
          });
          componente.alElegirArchivos({
            target: { files: [archivo], value: "" },
          } as unknown as Event);
          const operacionId = componente.anexos()[0].operacionId;

          carga.error(new HttpErrorResponse({ status: 0 }));
          expect(componente.anexos()[0]).toMatchObject({
            operacionId,
            estado: "error",
            cargaParcial: true,
          });
          expect(componente.anexos()[0].detalle).toContain("no lo vuelva a cargar");
          componente.reintentarAnexo(componente.anexos()[0].id);
          expect(documentosAnexos.cargar).toHaveBeenCalledTimes(1);
        });

        it("restaura una carga interrumpida como incierta sin volver a enviarla", () => {
          const operacionId = "e72a6e9a-b951-4e51-95bd-68e47f30f308";
          montar({
            borradorAnexos: [{
              id: operacionId,
              operacionId,
              nombre: "nuevo.pdf",
              pesoBytes: 1000,
              icono: "picture_as_pdf",
              estado: "subiendo",
              progreso: 0,
              subidoEl: "",
              autor: "",
            }],
          });
          expect(componente.anexos()[0]).toMatchObject({
            operacionId,
            estado: "error",
            cargaParcial: true,
          });
          expect(componente.anexos()[0].detalle).toContain("resultado es desconocido");
          componente.reintentarAnexo(operacionId);
          expect(documentosAnexos.cargar).not.toHaveBeenCalled();
        });
    });

    it("traduce Obligatorio=false a complementario", () => {
      requeridos.listar.mockReturnValue(of([{ ...remoto, Obligatorio: false }]));
      montar();

      expect(fila(7)?.clasificacion).toBe("complementario");
    });

    it("conserva el nombre del borrador, que el MID no guarda", () => {
      montar({
        borrador: [
          {
            id: "7",
            documentoId: 7,
            nombre: "RUT actualizado",
            clasificacion: "obligatorio",
            instruccion: "texto viejo",
            fijo: false,
            icono: "note_add",
          },
        ],
      });

      expect(fila(7)?.nombre).toBe("RUT actualizado");
      expect(fila(7)?.instruccion).toBe("RUT con fecha reciente");
    });

    it("muestra el mensaje del MID si la consulta falla", () => {
      requeridos.listar.mockReturnValue(
        errorMid(404, "La solicitud de cotización no existe"),
      );
      montar();

      expect(componente.errorRequeridos()).toBe(
        "La solicitud de cotización no existe",
      );
      expect(componente.cargandoRequeridos()).toBe(false);
    });

    it("sin idSolicitud no llama al MID y trabaja con el borrador local", () => {
      montar({ idSolicitud: null });

      expect(requeridos.listar).not.toHaveBeenCalled();
      expect(componente.documentos().length).toBeGreaterThan(0);

    const archivo = new File(["a".repeat(1000)], "soporte.pdf", {
      type: "application/pdf",
    });
    componente.alElegirArchivos({
      target: { files: [archivo], value: "" },
    } as unknown as Event);

    expect(documentosAnexos.cargar).not.toHaveBeenCalled();
    expect(componente.anexos()[0]).toMatchObject({
      nombre: "soporte.pdf",
      estado: "error",
      error: "solicitud",
    });
    expect(componente.anexos()[0].detalle).toContain(
      "SolicitudId maestro confirmado",
    );
    expect(alerta.showAlert).toHaveBeenCalledWith(
      "Archivos no vinculados",
      expect.stringContaining("SolicitudId maestro confirmado"),
    );
    });

    it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "no carga con un SolicitudId maestro inválido (%p)",
    (idSolicitud) => {
      montar({ idSolicitud });

      const archivo = new File(["a".repeat(1000)], "soporte.pdf", {
        type: "application/pdf",
      });
      componente.alElegirArchivos({
        target: { files: [archivo], value: "" },
      } as unknown as Event);

      expect(documentosAnexos.cargar).not.toHaveBeenCalled();
      expect(componente.anexos()[0]).toMatchObject({
        estado: "error",
        error: "solicitud",
      });
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Archivos no vinculados",
        expect.stringContaining("SolicitudId maestro confirmado"),
      );
    });

    it("prioriza el nombre remoto y conserva solo filas locales no consolidadas", () => {
      documentosAnexos.listar.mockReturnValue(
        of([{ Id: 41, Nombre: "persistido.pdf" }]),
      );
      const asociadoEnBorrador: AnexoSolicitud = {
        id: "41",
        documentoId: 41,
        nombre: "nombre-antiguo.pdf",
        pesoBytes: 1200,
        icono: "insert_drive_file",
        estado: "cargado",
        progreso: 100,
        subidoEl: "",
        autor: "",
      };
      const cargaPendiente: AnexoSolicitud = {
        id: "local",
        nombre: "pendiente.pdf",
        pesoBytes: 1200,
        icono: "insert_drive_file",
        estado: "error",
        progreso: 0,
        subidoEl: "",
        autor: "",
      };

      montar({ borradorAnexos: [asociadoEnBorrador, cargaPendiente] });

      expect(componente.anexos()).toHaveLength(2);
      expect(componente.anexos()[0].nombre).toBe("persistido.pdf");
      expect(componente.anexos()[1]).toMatchObject({
        id: "local",
        nombre: "pendiente.pdf",
      });
    });

    it("presenta un fallback explícito para el nombre remoto vacío", () => {
      documentosAnexos.listar.mockReturnValue(
        of([{ Id: 42, Nombre: "   " }]),
      );

      montar();

      expect(componente.anexos()[0].nombre).toBe(
        NOMBRE_ORIGINAL_NO_DISPONIBLE,
      );
    });
  });

  describe("agregar", () => {
    it("registra en el MID sin enviar el nombre y muestra la fila con su Id", () => {
      requeridos.crear.mockReturnValue(of({ ...remoto, Id: 8 }));
      montar();

      componente.agregarRequerido();

      expect(requeridos.crear).toHaveBeenCalledWith(ID_SOLICITUD, {
        TipoDocumentoId: 5,
        Descripcion: "Describa la instrucción para el oferente.",
        Obligatorio: true,
      });
      expect(documentosAnexos.resolverTipoDocumentoId).toHaveBeenCalledWith(
        "DOC_REQ",
      );
      expect(requeridos.crear.mock.calls[0][1]).not.toHaveProperty("nombre");
      expect(fila(8)).toBeDefined();
    });

    it("si el MID falla, no agrega la fila, avisa y vuelve a consultar", () => {
      requeridos.crear.mockReturnValue(
        errorMid(409, "La solicitud de cotización no está en estado Borrador"),
      );
      montar();
      const antes = componente.documentos().length;

      componente.agregarRequerido();

      expect(componente.documentos().length).toBe(antes);
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "No fue posible agregar el documento",
        "La solicitud de cotización no está en estado Borrador",
      );
      expect(requeridos.listar).toHaveBeenCalledTimes(2);
    });

    it("sin idSolicitud agrega la fila solo en local", () => {
      montar({ idSolicitud: null });
      const antes = componente.documentos().length;

      componente.agregarRequerido();

      expect(requeridos.crear).not.toHaveBeenCalled();
      expect(componente.documentos().length).toBe(antes + 1);
    });
  });

  describe("editar la instrucción", () => {
    it("mientras se escribe no cambia la tabla de un requisito guardado", () => {
      montar();
      const campo = document.createElement("textarea");

      componente.cambiarInstruccion("7", eventoCon(campo, "a medio escribir"));

      expect(fila(7)?.instruccion).toBe("RUT con fecha reciente");
      expect(requeridos.actualizar).not.toHaveBeenCalled();
    });

    it("al terminar envía el PUT y aplica lo que confirma el MID", () => {
      requeridos.actualizar.mockReturnValue(
        of({ ...remoto, TipoDocumentoId: 5, Descripcion: "RUT vigencia 2026" }),
      );
      montar();
      const campo = document.createElement("textarea");

      componente.guardarInstruccion("7", eventoCon(campo, "  RUT vigencia 2026 "));

      expect(requeridos.actualizar).toHaveBeenCalledWith(ID_SOLICITUD, 7, {
        TipoDocumentoId: 5,
        Descripcion: "RUT vigencia 2026",
        Obligatorio: true,
      });
      expect(fila(7)?.instruccion).toBe("RUT vigencia 2026");
      expect(componente.enProceso("7")).toBe(false);
    });

    it("si el MID falla, el campo y la tabla vuelven a lo guardado", () => {
      requeridos.actualizar.mockReturnValue(
        errorMid(502, "No fue posible actualizar el documento requerido"),
      );
      montar();
      const campo = document.createElement("textarea");

      componente.guardarInstruccion("7", eventoCon(campo, "cambio rechazado"));

      expect(campo.value).toBe("RUT con fecha reciente");
      expect(fila(7)?.instruccion).toBe("RUT con fecha reciente");
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "No fue posible guardar el documento",
        "No fue posible actualizar el documento requerido",
      );
      expect(requeridos.listar).toHaveBeenCalledTimes(2);
      expect(componente.enProceso("7")).toBe(false);
    });

    it("si queda vacía no llama al MID y restaura el texto guardado", () => {
      montar();
      const campo = document.createElement("textarea");

      componente.guardarInstruccion("7", eventoCon(campo, "   "));

      expect(requeridos.actualizar).not.toHaveBeenCalled();
      expect(campo.value).toBe("RUT con fecha reciente");
      expect(alerta.showAlert).toHaveBeenCalled();
    });

    it("si no cambió no llama al MID", () => {
      montar();
      const campo = document.createElement("textarea");

      componente.guardarInstruccion("7", eventoCon(campo, "RUT con fecha reciente"));

      expect(requeridos.actualizar).not.toHaveBeenCalled();
    });
  });

  describe("cambiar la clasificación", () => {
    it("envía el PUT y cambia la tabla solo cuando el MID confirma", () => {
      requeridos.actualizar.mockReturnValue(
        of({ ...remoto, TipoDocumentoId: 6, Obligatorio: false }),
      );
      montar();
      const selector = selectorClasificacion("obligatorio");

      componente.cambiarClasificacion("7", eventoCon(selector, "complementario"));

      expect(requeridos.actualizar).toHaveBeenCalledWith(ID_SOLICITUD, 7, {
        TipoDocumentoId: 6,
        Descripcion: "RUT con fecha reciente",
        Obligatorio: false,
      });
      expect(fila(7)?.clasificacion).toBe("complementario");
    });

    it("si el MID falla, el selector y la tabla vuelven a lo guardado", () => {
      requeridos.actualizar.mockReturnValue(
        errorMid(409, "La solicitud de cotización no está en estado Borrador"),
      );
      montar();
      const selector = selectorClasificacion("obligatorio");

      componente.cambiarClasificacion("7", eventoCon(selector, "complementario"));

      expect(selector.value).toBe("obligatorio");
      expect(fila(7)?.clasificacion).toBe("obligatorio");
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "No fue posible guardar el documento",
        "La solicitud de cotización no está en estado Borrador",
      );
    });
  });

  describe("cambiar el nombre", () => {
    it("lo cambia solo en local y no llama al MID", () => {
      montar();
      const campo = document.createElement("input");

      componente.cambiarNombre("7", eventoCon(campo, "RUT 2026"));

      expect(fila(7)?.nombre).toBe("RUT 2026");
      expect(requeridos.actualizar).not.toHaveBeenCalled();
    });
  });

  describe("eliminar", () => {
    it("inactiva en el MID y solo entonces quita la fila", () => {
      requeridos.eliminar.mockReturnValue(of({ ...remoto, Activo: false }));
      montar();

      componente.eliminarRequerido("7");

      expect(requeridos.eliminar).toHaveBeenCalledWith(ID_SOLICITUD, 7);
      expect(fila(7)).toBeUndefined();
    });

    it("si el MID falla, la fila se queda, avisa y vuelve a consultar", () => {
      requeridos.eliminar.mockReturnValue(
        errorMid(404, "El documento requerido no existe"),
      );
      montar();

      componente.eliminarRequerido("7");

      expect(fila(7)).toBeDefined();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "No fue posible eliminar el documento",
        "El documento requerido no existe",
      );
      expect(requeridos.listar).toHaveBeenCalledTimes(2);
    });

    it("no elimina los requisitos fijos por norma", () => {
      montar();
      const fijo = componente.documentos().find((doc) => doc.fijo);

      componente.eliminarRequerido(fijo!.id);

      expect(requeridos.eliminar).not.toHaveBeenCalled();
      expect(componente.documentos()).toContain(fijo);
    });
  });
});
