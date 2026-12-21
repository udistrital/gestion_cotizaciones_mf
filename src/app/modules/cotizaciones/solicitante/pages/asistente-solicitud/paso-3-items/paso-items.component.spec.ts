import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FormControl, FormGroup } from "@angular/forms";
import { of, throwError } from "rxjs";
import { ItemSolicitudMidRespuesta } from "src/app/modules/cotizaciones/models/items-mid.mapper";
import { ItemSolicitud } from "src/app/modules/cotizaciones/models/items.model";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import { RegistroPersonaJuridicaUnspscService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-unspsc.service";
import { UserService } from "src/app/core/services/user.service";
import { SolicitudCotizacionMidError } from "src/app/modules/cotizaciones/services/solicitud-cotizacion-mid.service";
import { SolicitudItemsMidService } from "src/app/modules/cotizaciones/services/solicitud-items-mid.service";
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
  };
  let alerta: { showAlert: jest.Mock };
  let usuario: { getPersonaId: jest.Mock };
  let catalogos: { obtenerCatalogoParametro: jest.Mock };

  function montar(
    opciones: {
      versionId?: number | null;
      registros?: ItemSolicitud[];
      modo?: string;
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
    };
    alerta = { showAlert: jest.fn() };
    usuario = { getPersonaId: jest.fn(() => Promise.resolve(4417)) };
    catalogos = {
      obtenerCatalogoParametro: jest.fn((tipo: string) =>
        of(
          tipo === "U_COMERCIO"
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

  describe("cargue masivo deshabilitado", () => {
    it("no cambia el modo al elegir el cargue masivo y avisa de la entrega posterior", async () => {
      montar();

      componente.seleccionarModo("masivo");

      expect(componente.modo()).toBe("individual");
      expect(alerta.showAlert).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("entrega posterior"),
      );
    });

    it("muestra la tarjeta masiva deshabilitada con el aviso de la entrega posterior", async () => {
      montar();

      const tarjeta = botonPorTexto("Cargue masivo de elementos");

      expect(tarjeta?.disabled).toBe(true);
      expect(tarjeta?.textContent).toContain("entrega posterior");
    });

    it("restaura en modo individual un borrador que quedó en modo masivo", async () => {
      montar({ modo: "masivo" });

      expect(componente.modo()).toBe("individual");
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

  describe("catálogo U_COMERCIO", () => {
    it("consume el catálogo directo de Parámetros", async () => {
      montar();

      expect(catalogos.obtenerCatalogoParametro).toHaveBeenCalledWith(
        "U_COMERCIO",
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
