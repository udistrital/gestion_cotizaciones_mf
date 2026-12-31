import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl, FormGroup } from "@angular/forms";
import * as XLSX from "xlsx";
import { Subject, of, throwError } from "rxjs";
import { environment } from "src/environments/environment";
import { ItemSolicitudMidRespuesta } from "src/app/modules/cotizaciones/models/items-mid.mapper";
import { ItemSolicitud } from "src/app/modules/cotizaciones/models/items.model";
import { ResultadoCargueMasivo } from "src/app/modules/cotizaciones/models/cargue-masivo.model";
import { LIMITE_FILAS_CARGUE_MASIVO } from "src/app/modules/cotizaciones/services/cargue-masivo-plantilla";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import { RegistroPersonaJuridicaUnspscService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-unspsc.service";
import { UserService } from "src/app/core/services/user.service";
import { SolicitudCotizacionMidError } from "src/app/modules/cotizaciones/services/solicitud-cotizacion-mid.service";
import {
  CargueMasivoError,
  SolicitudItemsMidService,
} from "src/app/modules/cotizaciones/services/solicitud-items-mid.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { PasoItemsComponent } from "./paso-items.component";

/**
 * Pruebas de las acciones de escritura del paso 3 contra el MID. El MID se
 * simula: se verifica qué se le envía y que la tabla solo cambie con lo que
 * confirmó.
 */
describe("PasoItemsComponent · escritura en el MID", () => {
  const VERSION_ID = 7;

  const unidades = [
    { id: 77, codigo: "UND", nombre: "Unidad" },
    { id: 78, codigo: "KIT", nombre: "Kit" },
  ];

  const remoto = (
    Id: number,
    DetSolicitudCotizacionId: number,
    Nombre = "Monitor 27 IPS",
  ): ItemSolicitudMidRespuesta => ({
    Id,
    DetSolicitudCotizacionId,
    Nombre,
    Descripcion: "Panel UHD 4K HDMI DP",
    TipoBienServicioId: 8213,
    UnidadMedidaId: 77,
    Cantidad: 12,
  });

  const errorMid = (status: number, mensaje = "Mensaje del MID") =>
    throwError(() => new SolicitudCotizacionMidError(mensaje, status));

  let fixture: ComponentFixture<PasoItemsComponent>;
  let componente: PasoItemsComponent;
  let form: FormGroup;
  let mid: {
    listar: jest.Mock;
    maximoDetalle: jest.Mock;
    registrar: jest.Mock;
    editar: jest.Mock;
    eliminar: jest.Mock;
    cargarPlantilla: jest.Mock;
  };
  let alerta: { showAlert: jest.Mock; mostrarEspera: jest.Mock; cerrarEspera: jest.Mock };
  let usuario: { getPersonaId: jest.Mock };
  let catalogos: { obtenerCatalogoParametro: jest.Mock };

  function montar(
    opciones: {
      versionId?: number | null;
      registros?: ItemSolicitud[];
      modo?: string;
      modoEdicion?: "restringida" | "completa" | null;
    } = {},
  ): void {
    form = new FormGroup({
      modo: new FormControl(opciones.modo ?? "individual"),
      registros: new FormControl(opciones.registros ?? []),
      archivo: new FormControl(""),
      procesado: new FormControl(false),
    });
    fixture = TestBed.createComponent(PasoItemsComponent);
    componente = fixture.componentInstance;
    componente.modoEdicion = opciones.modoEdicion ?? null;
    componente.form = form;
    componente.versionId =
      opciones.versionId === undefined ? VERSION_ID : opciones.versionId;
    fixture.detectChanges();
  }

  function llenarFormulario(nombre = "Monitor 27 IPS", unidad = 77): void {
    componente.itemForm.patchValue({
      tipo: "bien",
      nombre,
      descripcion: "Panel UHD 4K HDMI DP",
      unidad,
      cantidad: 12,
    });
  }

  function botonPorTexto(texto: string): HTMLButtonElement | undefined {
    return Array.from(
      fixture.nativeElement.querySelectorAll("button") as HTMLButtonElement[],
    ).find((boton) => boton.textContent?.includes(texto));
  }

  beforeEach(() => {
    mid = {
      listar: jest.fn(() => of([])),
      maximoDetalle: jest.fn(() => of(4)),
      registrar: jest.fn(),
      editar: jest.fn(),
      eliminar: jest.fn(() => of(undefined)),
      cargarPlantilla: jest.fn(() => of({ estado: 201, lote: { Correctos: [], Erróneos: [] } })),
    };
    alerta = { showAlert: jest.fn(), mostrarEspera: jest.fn(), cerrarEspera: jest.fn() };
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(4417)) };
    catalogos = {
      obtenerCatalogoParametro: jest.fn((tipo: string) =>
        of(
          tipo === "UND_MED_COT"
            ? unidades
            : [{ id: 9, codigo: "6201", nombre: "Desarrollo de software" }],
        ),
      ),
    };

    TestBed.configureTestingModule({
      declarations: [PasoItemsComponent],
      providers: [
        { provide: SolicitudItemsMidService, useValue: mid },
        { provide: AlertService, useValue: alerta },
        { provide: UserService, useValue: usuario },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: catalogos,
        },
        {
          provide: RegistroPersonaJuridicaUnspscService,
          useValue: { obtenerCatalogo: () => of([]) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it("oculta el cargue masivo en modo restringido y lo vuelve individual", () => {
    montar({ modo: "masivo", modoEdicion: "restringida" });

    expect(form.get("modo")?.value).toBe("individual");
    expect(fixture.nativeElement.querySelector(".modos")).toBeNull();
    expect(fixture.nativeElement.querySelector(".panel-masivo")).toBeNull();

    montar({ modo: "individual", modoEdicion: "completa" });
    expect(fixture.nativeElement.querySelector(".modos")).not.toBeNull();
  });

  describe("al entrar al paso con versión", () => {
    it("reemplaza la lista del borrador por la que devuelve el MID", async () => {
      mid.listar.mockReturnValue(of([remoto(601, 1, "Del MID")]));

      montar({
        registros: [
          {
            id: "01",
            tipo: "bien",
            nombre: "Local",
            descripcion: "Solo en el borrador",
            unidad: "Unidad",
            cantidad: 1,
          },
        ],
      });

      expect(mid.listar).toHaveBeenCalledWith(VERSION_ID);
      expect(componente.items().map((item) => item.id)).toEqual(["601"]);
      expect(componente.items()[0].nombre).toBe("Del MID");
    });
  });

  describe("agregar un ítem", () => {
    it("lee el máximo antes del primer POST y envía máximo + 1", async () => {
      mid.registrar.mockReturnValue(of(remoto(601, 5)));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(mid.maximoDetalle).toHaveBeenCalledWith(VERSION_ID);
      expect(mid.maximoDetalle.mock.invocationCallOrder[0]).toBeLessThan(
        mid.registrar.mock.invocationCallOrder[0],
      );
      expect(mid.registrar).toHaveBeenCalledWith(
        VERSION_ID,
        expect.objectContaining({
          DetSolicitudCotizacionId: 5,
          Nombre: "Monitor 27 IPS",
        }),
      );
    });

    it("agrega a la tabla el ítem que confirma el MID con 201", async () => {
      mid.registrar.mockReturnValue(of(remoto(601, 5)));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(componente.items().map((item) => item.id)).toEqual(["601"]);
      expect(form.get("registros")?.value).toHaveLength(1);
    });

    it("no cambia la tabla cuando el MID responde 400", async () => {
      mid.registrar.mockReturnValue(errorMid(400));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(componente.items()).toEqual([]);
      expect(alerta.showAlert).toHaveBeenCalled();
    });

    it("no cambia la tabla cuando el MID responde 409 y bloquea las acciones", async () => {
      mid.registrar.mockReturnValue(errorMid(409));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(componente.items()).toEqual([]);
      expect(componente.accionesBloqueadas()).toBe(true);
    });

    it("no cambia la tabla cuando el MID responde 502", async () => {
      mid.registrar.mockReturnValue(errorMid(502));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(componente.items()).toEqual([]);
    });

    it("reutiliza el mismo DetSolicitudCotizacionId al reintentar tras un 502", async () => {
      mid.registrar
        .mockReturnValueOnce(errorMid(502))
        .mockReturnValueOnce(of(remoto(601, 5)));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);
      await componente.agregarItem(componente.itemForm);

      expect(mid.maximoDetalle).toHaveBeenCalledTimes(1);
      expect(mid.registrar).toHaveBeenCalledTimes(2);
      expect(mid.registrar.mock.calls[1][1]).toEqual(
        expect.objectContaining({ DetSolicitudCotizacionId: 5 }),
      );
    });

    it("no reenvía el POST si la lista recargada ya contiene el ítem del 502", async () => {
      mid.registrar.mockReturnValueOnce(errorMid(502));
      montar();
      llenarFormulario();
      await componente.agregarItem(componente.itemForm);

      mid.listar.mockReturnValue(of([remoto(601, 5)]));
      await componente.agregarItem(componente.itemForm);

      expect(mid.registrar).toHaveBeenCalledTimes(1);
      expect(componente.items().map((item) => item.id)).toEqual(["601"]);
    });
  });

  describe("editar y eliminar un ítem", () => {
    beforeEach(() => {
      mid.listar.mockReturnValue(of([remoto(601, 1)]));
    });

    it("envía PUT sin DetSolicitudCotizacionId y actualiza la fila con la respuesta", async () => {
      mid.editar.mockReturnValue(of(remoto(601, 1, "Monitor editado")));
      montar();
      componente.editarItem(componente.items()[0]);
      componente.itemForm.patchValue({ nombre: "Monitor editado" });

      await componente.agregarItem(componente.itemForm);

      expect(mid.editar).toHaveBeenCalledWith(
        VERSION_ID,
        601,
        expect.not.objectContaining({
          DetSolicitudCotizacionId: expect.anything(),
        }),
      );
      expect(componente.items()[0].nombre).toBe("Monitor editado");
    });

    it("quita el ítem de la tabla cuando el DELETE responde con éxito", async () => {
      montar();

      componente.eliminarItem("601");

      expect(mid.eliminar).toHaveBeenCalledWith(VERSION_ID, 601);
      expect(componente.items()).toEqual([]);
    });

    it("recarga la lista cuando la edición responde 404", async () => {
      mid.editar.mockReturnValue(errorMid(404));
      montar();
      componente.editarItem(componente.items()[0]);
      mid.listar.mockClear();

      await componente.agregarItem(componente.itemForm);

      expect(mid.listar).toHaveBeenCalledWith(VERSION_ID);
      expect(alerta.showAlert).toHaveBeenCalled();
    });

    it("recarga la lista cuando la eliminación responde 404", async () => {
      mid.eliminar.mockReturnValue(errorMid(404));
      montar();
      mid.listar.mockClear();

      componente.eliminarItem("601");

      expect(mid.listar).toHaveBeenCalledWith(VERSION_ID);
      expect(alerta.showAlert).toHaveBeenCalled();
    });

    it("bloquea las acciones de escritura cuando la eliminación responde 409", async () => {
      mid.eliminar.mockReturnValue(
        errorMid(409, "La versión no está en Borrador"),
      );
      montar();

      componente.eliminarItem("601");
      fixture.detectChanges();

      expect(componente.accionesBloqueadas()).toBe(true);
      expect(botonPorTexto("Agregar ítem")?.disabled).toBe(true);
      expect(fixture.nativeElement.textContent).toContain(
        "La versión no está en Borrador",
      );
    });
  });

  describe("ventana sin hist_mst_id", () => {
    it("no pide el persona_id al agregar sin versión", async () => {
      montar({ versionId: null });
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(usuario.getPersonaId).not.toHaveBeenCalled();
    });

    it("no llama al MID al agregar y pide guardar el borrador primero", async () => {
      montar({ versionId: null });
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(mid.maximoDetalle).not.toHaveBeenCalled();
      expect(mid.registrar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("borrador"),
      );
    });

    it("no llama al MID al eliminar y pide guardar el borrador primero", async () => {
      montar({
        versionId: null,
        registros: [
          {
            id: "01",
            tipo: "bien",
            nombre: "Local",
            descripcion: "Solo en el borrador",
            unidad: "Unidad",
            cantidad: 1,
          },
        ],
      });

      componente.eliminarItem("01");

      expect(mid.eliminar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("borrador"),
      );
    });

    it("no llama al MID al guardar una edición", async () => {
      montar({
        versionId: null,
        registros: [
          {
            id: "01",
            tipo: "bien",
            nombre: "Local",
            descripcion: "Solo en el borrador",
            unidad: "Unidad",
            cantidad: 1,
          },
        ],
      });
      componente.editarItem(componente.items()[0]);

      await componente.agregarItem(componente.itemForm);

      expect(mid.editar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("borrador"),
      );
    });
  });

  describe("mensajes por código", () => {
    it("muestra el mensaje del MID con el título de datos rechazados cuando responde 400", async () => {
      mid.registrar.mockReturnValue(errorMid(400, "Nombre es obligatorio"));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Revise los datos del ítem",
        "Nombre es obligatorio",
      );
    });

    it("ante un 502 al leer el máximo, avisa, recarga la lista y no da de alta el ítem", async () => {
      mid.maximoDetalle.mockReturnValue(
        errorMid(502, "No fue posible consultar el estado de la solicitud en Parámetros"),
      );
      montar();
      llenarFormulario();
      mid.listar.mockClear();

      await componente.agregarItem(componente.itemForm);

      expect(mid.registrar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Operación no confirmada",
        expect.any(String),
      );
      expect(mid.listar).toHaveBeenCalledWith(VERSION_ID);
    });

    it("si la recarga también falla, muestra un solo aviso con el resultado desconocido", async () => {
      mid.registrar.mockReturnValue(errorMid(0, "Sin conexión"));
      montar();
      llenarFormulario();
      mid.listar.mockReturnValue(errorMid(0, "Sin conexión"));

      await componente.agregarItem(componente.itemForm);

      expect(alerta.showAlert).toHaveBeenCalledTimes(1);
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Resultado desconocido",
        expect.stringContaining("Tampoco fue posible recargar la lista"),
      );
    });

    it("trata la falla de red como resultado desconocido y recarga la lista", async () => {
      mid.registrar.mockReturnValue(errorMid(0, "Sin conexión"));
      montar();
      llenarFormulario();
      mid.listar.mockClear();

      await componente.agregarItem(componente.itemForm);

      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Resultado desconocido",
        expect.stringContaining("pudo completarse"),
      );
      expect(mid.listar).toHaveBeenCalledWith(VERSION_ID);
    });
  });

  describe("modo de registro", () => {
    it("cambia al cargue masivo al elegirlo, sin aviso de entrega posterior", async () => {
      montar();

      componente.seleccionarModo("masivo");

      expect(componente.modo()).toBe("masivo");
      expect(alerta.showAlert).not.toHaveBeenCalled();
    });

    it("muestra la tarjeta masiva habilitada", async () => {
      montar();

      const tarjeta = botonPorTexto("Cargue masivo de elementos");

      expect(tarjeta?.disabled).toBe(false);
    });

    it("restaura en modo individual un borrador que quedó en modo masivo", async () => {
      montar({ modo: "masivo" });

      expect(componente.modo()).toBe("individual");
    });
  });

  describe("cargue masivo contra el MID", () => {
    const ENLACE = "https://ejemplo.test/plantilla-prueba.xlsx";
    const CABECERA = ["Tipo", "Nombre", "Descripción", "Unidad", "Cantidad"];
    const FILA_VALIDA = [
      "Bien",
      "Monitor 27 IPS",
      "Panel UHD 4K HDMI DP",
      "UND",
      2,
    ];
    const LOTE_EXITO = {
      Correctos: [
        { Idx: 3, DetSolicitudCotizacionId: 1, HistDetSolicitudCotizacionId: 901 },
      ],
      Erróneos: [],
    };
    let enlaceOriginal: string;

    beforeEach(() => {
      const entorno = environment as { PLANTILLA_ITEMS_ENLACE: string };
      enlaceOriginal = entorno.PLANTILLA_ITEMS_ENLACE;
      entorno.PLANTILLA_ITEMS_ENLACE = ENLACE;
    });

    afterEach(() => {
      (environment as { PLANTILLA_ITEMS_ENLACE: string }).PLANTILLA_ITEMS_ENLACE =
        enlaceOriginal;
    });

    /** Elige el archivo, dispara el cargue y espera a que termine la cadena de promesas. */
    async function elegirYCargar(archivo: File): Promise<void> {
      componente.seleccionarModo("masivo");
      componente.alElegirArchivo(evento(archivo));
      fixture.detectChanges();
      componente.cargarItems();
      await esperar();
      fixture.detectChanges();
    }

    it("envía la plantilla al MID con el persona_id y el enlace, y no crea ítems simulados", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(mid.cargarPlantilla).toHaveBeenCalledWith(7, {
        base64data: expect.any(String),
        enlace_plantilla: ENLACE,
        UsuarioCreacionId: 4417,
      });
      const cuerpo = mid.cargarPlantilla.mock.calls[0][1];
      expect(cuerpo.base64data.startsWith("data:")).toBe(false);
      expect(componente.items()).toEqual([]);
    });

    it("bloquea el portal con el aviso de espera mientras espera al MID y lo cierra al responder", async () => {
      montar({ versionId: 7 });
      const respuesta = new Subject<ResultadoCargueMasivo>();
      mid.cargarPlantilla.mockReturnValue(respuesta.asObservable());
      componente.seleccionarModo("masivo");
      componente.alElegirArchivo(evento(archivoPlantilla([CABECERA, FILA_VALIDA])));
      fixture.detectChanges();

      componente.cargarItems();
      await esperar();
      expect(alerta.mostrarEspera).toHaveBeenCalledWith(
        "Procesando la plantilla",
        expect.stringContaining("No cierre"),
      );
      expect(alerta.cerrarEspera).not.toHaveBeenCalled();

      respuesta.next({ estado: 201, lote: LOTE_EXITO });
      respuesta.complete();
      await esperar();
      expect(alerta.cerrarEspera).toHaveBeenCalled();
    });

    it("muestra el nombre de cada ítem incorporado tomado de la lista que devuelve el MID", async () => {
      montar({ versionId: 7 });
      mid.listar.mockReturnValue(of([remoto(901, 1, "Monitor 27 IPS")]));
      mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      const bloque = fixture.nativeElement.querySelector(".incorporados");
      expect(bloque?.textContent).toContain("Monitor 27 IPS");
    });

    it("muestra el identificador de detalle en la tabla principal de ítems", async () => {
      montar({ versionId: 7 });
      mid.listar.mockReturnValue(of([remoto(184, 80, "Monitor 27 IPS")]));
      mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      const tabla = Array.from(
        fixture.nativeElement.querySelectorAll("table") as HTMLTableElement[],
      ).find((t) => t.textContent?.includes("Descripción técnica"));
      const encabezados = Array.from(tabla?.querySelectorAll("th") ?? []).map((th) =>
        th.textContent?.trim(),
      );
      expect(encabezados).toContain("Identificador");
      const celdas = Array.from(tabla?.querySelectorAll("tbody td") ?? []).map((td) =>
        td.textContent?.trim(),
      );
      expect(celdas).toContain("80");
    });

    it("al cargar otro archivo avisa que el nuevo debe tener solo los registros corregidos", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 206,
          lote: {
            Correctos: LOTE_EXITO.Correctos,
            Erróneos: [{ Idx: 4, Error: "valor no encontrado en el catálogo" }],
          },
        }),
      );
      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA, FILA_VALIDA]));

      componente.cargarArchivoCorregido();

      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("solo los registros corregidos"),
      );
    });

    it("usa la etiqueta Cargar otro archivo para elegir un archivo nuevo", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));
      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(botonPorTexto("Cargar otro archivo")).toBeDefined();
      expect(botonPorTexto("Otro archivo")).toBeUndefined();
    });

    it("muestra los ítems incorporados con su DetSolicitudCotizacionId", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 201,
          lote: {
            Correctos: [
              { Idx: 3, DetSolicitudCotizacionId: 84, HistDetSolicitudCotizacionId: 188 },
              { Idx: 4, DetSolicitudCotizacionId: 85, HistDetSolicitudCotizacionId: 189 },
            ],
            Erróneos: [],
          },
        }),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA, FILA_VALIDA]));

      expect(componente.balance()?.creados).toEqual([
        { fila: 3, detalleId: 84, histDetId: 188 },
        { fila: 4, detalleId: 85, histDetId: 189 },
      ]);
      expect(fixture.nativeElement.textContent).toContain("84");
      expect(fixture.nativeElement.textContent).toContain("85");
    });

    it("con resultado desconocido no reintenta y avisa con un solo mensaje", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        throwError(
          () =>
            new CargueMasivoError(
              "El resultado del cargue es desconocido: revise la solicitud antes de volver a cargar el archivo.",
              0,
              null,
              true,
            ),
        ),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(mid.cargarPlantilla).toHaveBeenCalledTimes(1);
      expect(alerta.showAlert).toHaveBeenCalledTimes(1);
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.stringMatching(/desconocido/i),
        expect.stringContaining("revise la solicitud"),
      );
    });

    it("muestra cargue con observaciones con las filas aceptadas y los rechazos con su motivo", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 206,
          lote: {
            Correctos: LOTE_EXITO.Correctos,
            Erróneos: [{ Idx: 4, Error: "valor no encontrado en el catálogo" }],
          },
        }),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA, FILA_VALIDA]));

      expect(componente.balance()).toMatchObject({
        estado: "observaciones",
        aceptados: 1,
        rechazados: 1,
        total: 2,
      });
      expect(componente.balance()?.rechazos).toEqual([
        { fila: 4, columna: "", valor: null, motivo: "valor no encontrado en el catálogo" },
      ]);
      expect(fixture.nativeElement.textContent).toContain(
        "valor no encontrado en el catálogo",
      );
    });

    it("cuenta el balance por filas: una fila con dos errores es un solo rechazado", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 206,
          lote: {
            Correctos: LOTE_EXITO.Correctos,
            Erróneos: [
              { Idx: 4, Columna: "C", Valor: "Bienes y servicios", Error: "tipo no permitido para un ítem" },
              { Idx: 4, Columna: "F", Valor: "QUILO", Error: "valor no encontrado en el catálogo" },
            ],
          },
        }),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA, FILA_VALIDA]));

      expect(componente.balance()).toMatchObject({
        estado: "observaciones",
        aceptados: 1,
        rechazados: 1,
        total: 2,
      });
      expect(componente.balance()?.rechazos).toEqual([
        { fila: 4, columna: "C", valor: "Bienes y servicios", motivo: "tipo no permitido para un ítem" },
        { fila: 4, columna: "F", valor: "QUILO", motivo: "valor no encontrado en el catálogo" },
      ]);
      const texto = fixture.nativeElement.textContent;
      expect(texto).toContain("Columna F");
      expect(texto).toContain('"QUILO"');
      expect(texto).toContain("1 filas inválidas");
    });

    it("muestra (vacío) para un valor vacío y un guion cuando el valor no se muestra", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 206,
          lote: {
            Correctos: LOTE_EXITO.Correctos,
            Erróneos: [
              { Idx: 4, Columna: "G", Valor: "", Error: "cantidad no válida" },
              { Idx: 5, Columna: "B", Valor: null, Error: "nombre de más de 300 caracteres" },
            ],
          },
        }),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA, FILA_VALIDA]));

      const texto = fixture.nativeElement.textContent;
      expect(texto).toContain("(vacío)");
      expect(texto).toContain("Columna B");
      expect(componente.balance()?.rechazos).toEqual([
        { fila: 4, columna: "G", valor: "", motivo: "cantidad no válida" },
        { fila: 5, columna: "B", valor: null, motivo: "nombre de más de 300 caracteres" },
      ]);
    });

    it("muestra cargue exitoso cuando todas las filas se crean", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(componente.balance()).toMatchObject({ estado: "exito", aceptados: 1, rechazados: 0 });
    });

    it("muestra cargue fallido cuando ninguna fila se crea", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        of({
          estado: 206,
          lote: { Correctos: [], Erróneos: [{ Idx: 3, Error: "tipo no permitido para un ítem" }] },
        }),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(componente.balance()).toMatchObject({ estado: "fallido", aceptados: 0 });
    });

    it("con 502 sin lote avisa con el mensaje del MID y no muestra resultado", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        throwError(() => new CargueMasivoError("Parámetros no disponible", 502)),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(alerta.showAlert).toHaveBeenCalledWith(expect.any(String), "Parámetros no disponible");
      expect(componente.balance()).toBeNull();
    });

    it("con 502 que trae el lote avisa de que el resultado no quedó registrado y recarga la lista", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        throwError(
          () =>
            new CargueMasivoError(
              "El cargue se procesó, pero su resultado no quedó registrado.",
              502,
              LOTE_EXITO,
            ),
        ),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("no quedó registrado"),
      );
      expect(mid.listar).toHaveBeenCalled();
    });

    it("con 409 bloquea las escrituras de la versión", async () => {
      montar({ versionId: 7 });
      mid.cargarPlantilla.mockReturnValue(
        throwError(
          () => new CargueMasivoError("La solicitud de cotización no está en estado Borrador", 409),
        ),
      );

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(componente.accionesBloqueadas()).toBe(true);
    });

    it("rechaza un archivo que supera el tope sin llamar al MID", async () => {
      montar({ versionId: 7 });
      const filas = Array.from({ length: LIMITE_FILAS_CARGUE_MASIVO + 1 }, () => FILA_VALIDA);

      await elegirYCargar(archivoPlantilla([CABECERA, ...filas]));

      expect(mid.cargarPlantilla).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("supera"),
      );
    });

    it("no llama al MID cuando la sesión no tiene persona_id", async () => {
      montar({ versionId: 7 });
      usuario.getPersonaId.mockResolvedValueOnce(null);

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(mid.cargarPlantilla).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith("Usuario no disponible", expect.any(String));
    });

    it("sin versión pide guardar el borrador y no llama al MID", async () => {
      montar({ versionId: null });

      await elegirYCargar(archivoPlantilla([CABECERA, FILA_VALIDA]));

      expect(mid.cargarPlantilla).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith("Guarde el borrador primero", expect.any(String));
    });

    describe("cargue disponible en edición del paso 3", () => {
      it("muestra el selector de modo en la solicitud en edición", () => {
        montar({ versionId: 7 });

        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector(".modos")).not.toBeNull();
      });

      it("muestra la vista de cargue masivo en la solicitud en edición", () => {
        montar({ versionId: 7 });
        componente.seleccionarModo("masivo");

        fixture.detectChanges();

        expect(fixture.nativeElement.textContent).toContain("Parámetros y archivo de cargue masivo");
      });

      it("llama al MID al cargar la plantilla en la solicitud en edición", async () => {
        montar({ versionId: 7 });
        mid.cargarPlantilla.mockReturnValue(of({ estado: 201, lote: LOTE_EXITO }));
        componente.seleccionarModo("masivo");
        componente.alElegirArchivo(evento(archivoPlantilla([CABECERA, FILA_VALIDA])));

        componente.cargarItems();
        await esperar();

        expect(mid.cargarPlantilla).toHaveBeenCalledWith(7, expect.objectContaining({ base64data: expect.any(String) }));
      });
    });
  });

  describe("usuario de la sesión en las escrituras", () => {
    it("envía el persona_id de la sesión como UsuarioCreacionId en el alta", async () => {
      mid.registrar.mockReturnValue(of(remoto(601, 5)));
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(mid.registrar).toHaveBeenCalledWith(
        VERSION_ID,
        expect.objectContaining({ UsuarioCreacionId: 4417 }),
      );
    });

    it("envía el persona_id de la sesión como UsuarioModificacionId en la edición", async () => {
      mid.listar.mockReturnValue(of([remoto(601, 1)]));
      mid.editar.mockReturnValue(of(remoto(601, 1, "Monitor editado")));
      montar();
      componente.editarItem(componente.items()[0]);
      componente.itemForm.patchValue({ nombre: "Monitor editado" });

      await componente.agregarItem(componente.itemForm);

      expect(mid.editar).toHaveBeenCalledWith(
        VERSION_ID,
        601,
        expect.objectContaining({ UsuarioModificacionId: 4417 }),
      );
    });

    it("no llama al MID al agregar y avisa cuando la sesión no tiene persona_id", async () => {
      usuario.getPersonaId.mockImplementation(() =>
        Promise.reject(new Error("No id found")),
      );
      montar();
      llenarFormulario();

      await componente.agregarItem(componente.itemForm);

      expect(mid.maximoDetalle).not.toHaveBeenCalled();
      expect(mid.registrar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Usuario no disponible",
        expect.any(String),
      );
    });

    it("no llama al MID al editar cuando la sesión no tiene persona_id", async () => {
      mid.listar.mockReturnValue(of([remoto(601, 1)]));
      usuario.getPersonaId.mockImplementation(() =>
        Promise.reject(new Error("No id found")),
      );
      montar();
      componente.editarItem(componente.items()[0]);
      componente.itemForm.patchValue({ nombre: "Monitor editado" });

      await componente.agregarItem(componente.itemForm);

      expect(mid.editar).not.toHaveBeenCalled();
      expect(alerta.showAlert).toHaveBeenCalledWith(
        "Usuario no disponible",
        expect.any(String),
      );
    });
  });

  describe("catálogo UND_MED_COT", () => {
    it("consume el catálogo directo de Parámetros", async () => {
      montar();

      expect(catalogos.obtenerCatalogoParametro).toHaveBeenCalledWith(
        "UND_MED_COT",
      );
    });

    it("envía como UnidadMedidaId el id de la unidad elegida", async () => {
      mid.registrar.mockReturnValue(of(remoto(601, 5)));
      montar();
      llenarFormulario("Monitor 27 IPS", 78);

      await componente.agregarItem(componente.itemForm);

      expect(mid.registrar).toHaveBeenCalledWith(
        VERSION_ID,
        expect.objectContaining({ UnidadMedidaId: 78 }),
      );
    });
  });
});

/** Construye un archivo xlsx en memoria con la plantilla de ítems. */
function archivoPlantilla(filas: unknown[][]): File {
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Items");
  const bytes = XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const archivo = new File([bytes], "plantilla.xlsx");
  // jsdom no implementa Blob.arrayBuffer en todas sus versiones; se provee la lectura.
  Object.defineProperty(archivo, "arrayBuffer", { value: async () => bytes });
  return archivo;
}

/** Evento de cambio del input de archivo con el archivo elegido. */
function evento(archivo: File): Event {
  return { target: { files: [archivo], value: "" } } as unknown as Event;
}

/** Deja que termine la cadena de promesas y de observables síncronos del cargue. */
async function esperar(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolver) => setTimeout(resolver, 0));
  }
}
