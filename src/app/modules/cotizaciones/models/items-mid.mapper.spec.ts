import {
  ErrorItemMid,
  ItemSolicitudEntrada,
  ItemSolicitudMidRespuesta,
  construirCreacionItemMid,
  construirEdicionItemMid,
  itemDesdeMid,
  validarItemParaEnvio,
} from "./items-mid.mapper";
import type { TipoItem } from "./items.model";

const entradaValida: ItemSolicitudEntrada = {
  tipo: "bien",
  nombre: "Monitor 27 IPS",
  descripcion: "Panel UHD 4K HDMI DP",
  unidadId: 77,
  cantidad: 12,
};

const catalogoUnidades = [{ valor: 77, etiqueta: "Unidad" }];

const respuestaMid: ItemSolicitudMidRespuesta = {
  Id: 501,
  DetSolicitudCotizacionId: 3,
  Nombre: "Monitor 27 IPS",
  Descripcion: "Panel UHD 4K HDMI DP",
  TipoBienServicioId: 8213,
  UnidadMedidaId: 77,
  Cantidad: 12.5,
  RegistroActual: true,
  TipoRegistro: "REGISTRO_MANUAL",
  Activo: true,
};

/** Campos de las reglas que fallan para una entrada, en orden de aparición. */
function camposInvalidos(entrada: ItemSolicitudEntrada): string[] {
  return validarItemParaEnvio(entrada).map((error) => error.campo);
}

describe("items-mid.mapper", () => {
  describe("mapeo de tipo a TipoBienServicioId", () => {
    it("envía bien como TipoBienServicioId 8213", () => {
      const cuerpo = construirCreacionItemMid(
        { ...entradaValida, tipo: "bien" },
        1,
        6635,
      );

      expect(cuerpo.TipoBienServicioId).toBe(8213);
    });

    it("envía servicio como TipoBienServicioId 8214", () => {
      const cuerpo = construirCreacionItemMid(
        { ...entradaValida, tipo: "servicio" },
        1,
        6635,
      );

      expect(cuerpo.TipoBienServicioId).toBe(8214);
    });

    it("rechaza el tipo mixta, que el MID no acepta para un ítem", () => {
      const entrada = {
        ...entradaValida,
        tipo: "mixta" as unknown as TipoItem,
      };

      expect(() => construirCreacionItemMid(entrada, 1, 6635)).toThrow(
        ErrorItemMid,
      );
      expect(camposInvalidos(entrada)).toEqual(["tipo"]);
    });
  });

  describe("mapeo de unidadId a UnidadMedidaId", () => {
    it("envía el id del catálogo UND_MED_COT como UnidadMedidaId", () => {
      const cuerpo = construirCreacionItemMid(
        { ...entradaValida, unidadId: 77 },
        1,
        6635,
      );

      expect(cuerpo.UnidadMedidaId).toBe(77);
    });
  });

  describe("construcción del cuerpo de registro", () => {
    it("incluye DetSolicitudCotizacionId y los campos del contrato", () => {
      const cuerpo = construirCreacionItemMid(entradaValida, 4, 6635);

      expect(cuerpo).toEqual({
        DetSolicitudCotizacionId: 4,
        UsuarioCreacionId: 6635,
        Nombre: "Monitor 27 IPS",
        Descripcion: "Panel UHD 4K HDMI DP",
        TipoBienServicioId: 8213,
        UnidadMedidaId: 77,
        Cantidad: 12,
      });
    });

    it("recorta los espacios de los extremos de Nombre y Descripcion", () => {
      const cuerpo = construirCreacionItemMid(
        {
          ...entradaValida,
          nombre: "  Monitor 27 IPS  ",
          descripcion: "\tPanel UHD\n",
        },
        1,
        6635,
      );

      expect(cuerpo.Nombre).toBe("Monitor 27 IPS");
      expect(cuerpo.Descripcion).toBe("Panel UHD");
    });

    it("rechaza un DetSolicitudCotizacionId que no es entero positivo", () => {
      expect(() => construirCreacionItemMid(entradaValida, 0, 6635)).toThrow(
        ErrorItemMid,
      );
      expect(() => construirCreacionItemMid(entradaValida, 1.5, 6635)).toThrow(
        ErrorItemMid,
      );
    });
  });

  describe("construcción del cuerpo de edición", () => {
    it("no incluye DetSolicitudCotizacionId", () => {
      const cuerpo = construirEdicionItemMid(entradaValida, 6635);

      expect(cuerpo).toEqual({
        UsuarioModificacionId: 6635,
        Nombre: "Monitor 27 IPS",
        Descripcion: "Panel UHD 4K HDMI DP",
        TipoBienServicioId: 8213,
        UnidadMedidaId: 77,
        Cantidad: 12,
      });
      expect(cuerpo).not.toHaveProperty("DetSolicitudCotizacionId");
    });
  });

  describe("validación previa al envío", () => {
    it("acepta una entrada válida sin errores", () => {
      expect(validarItemParaEnvio(entradaValida)).toEqual([]);
    });

    it("exige Nombre con texto no vacío", () => {
      expect(camposInvalidos({ ...entradaValida, nombre: "" })).toEqual([
        "nombre",
      ]);
      expect(camposInvalidos({ ...entradaValida, nombre: "   " })).toEqual([
        "nombre",
      ]);
    });

    it("exige Descripcion con texto no vacío", () => {
      expect(camposInvalidos({ ...entradaValida, descripcion: "" })).toEqual([
        "descripcion",
      ]);
      expect(
        camposInvalidos({ ...entradaValida, descripcion: " \t " }),
      ).toEqual(["descripcion"]);
    });

    it("rechaza una cantidad igual o menor que cero", () => {
      expect(camposInvalidos({ ...entradaValida, cantidad: 0 })).toEqual([
        "cantidad",
      ]);
      expect(camposInvalidos({ ...entradaValida, cantidad: -1 })).toEqual([
        "cantidad",
      ]);
    });

    it("rechaza una cantidad que no es un número finito", () => {
      expect(camposInvalidos({ ...entradaValida, cantidad: NaN })).toEqual([
        "cantidad",
      ]);
      expect(camposInvalidos({ ...entradaValida, cantidad: Infinity })).toEqual(
        ["cantidad"],
      );
    });

    it("acepta una cantidad con dos decimales y rechaza tres", () => {
      expect(camposInvalidos({ ...entradaValida, cantidad: 0.01 })).toEqual([]);
      expect(camposInvalidos({ ...entradaValida, cantidad: 12.345 })).toEqual([
        "cantidad",
      ]);
    });

    it("acepta hasta 12 enteros y rechaza 13", () => {
      expect(
        camposInvalidos({ ...entradaValida, cantidad: 999999999999.99 }),
      ).toEqual([]);
      expect(
        camposInvalidos({ ...entradaValida, cantidad: 1000000000000 }),
      ).toEqual(["cantidad"]);
    });

    it("exige una unidad con id de catálogo positivo", () => {
      expect(
        camposInvalidos({ ...entradaValida, unidadId: undefined }),
      ).toEqual(["unidadId"]);
      expect(camposInvalidos({ ...entradaValida, unidadId: 0 })).toEqual([
        "unidadId",
      ]);
    });

    it("informa cada campo inválido sin cortar en el primero", () => {
      expect(
        camposInvalidos({
          tipo: "bien",
          nombre: "",
          descripcion: "",
          unidadId: undefined,
          cantidad: 0,
        }),
      ).toEqual(["nombre", "descripcion", "unidadId", "cantidad"]);
    });

    it("no envía nada cuando la entrada es inválida", () => {
      expect(() =>
        construirCreacionItemMid({ ...entradaValida, nombre: "" }, 1, 6635),
      ).toThrow(ErrorItemMid);
      expect(() =>
        construirEdicionItemMid({ ...entradaValida, cantidad: 0 }, 6635),
      ).toThrow(ErrorItemMid);
    });
  });

  describe("usuario de auditoría", () => {
    /** Devuelve el ErrorItemMid que lanza la función, o falla si no lanza. */
    function errorDe(funcion: () => unknown): ErrorItemMid {
      try {
        funcion();
      } catch (error) {
        if (error instanceof ErrorItemMid) {
          return error;
        }
        throw error;
      }
      throw new Error("la función no lanzó ErrorItemMid");
    }

    it("envía el usuario recibido como UsuarioCreacionId en el alta", () => {
      const cuerpo = construirCreacionItemMid(entradaValida, 4, 4417);

      expect(cuerpo).toHaveProperty(["UsuarioCreacionId"], 4417);
    });

    it("envía el usuario recibido como UsuarioModificacionId en la edición", () => {
      const cuerpo = construirEdicionItemMid(entradaValida, 4417);

      expect(cuerpo).toHaveProperty(["UsuarioModificacionId"], 4417);
      expect(cuerpo).not.toHaveProperty("UsuarioCreacionId");
    });

    it.each([0, -3, 1.5, Number.NaN])(
      "rechaza un usuario no válido en el alta (%p) antes de construir el cuerpo",
      (usuario) => {
        const error = errorDe(() =>
          construirCreacionItemMid(entradaValida, 4, usuario),
        );

        expect(error.errores.map((e) => e.campo)).toEqual(["usuarioId"]);
      },
    );

    it.each([0, -3, 1.5, Number.NaN])(
      "rechaza un usuario no válido en la edición (%p) antes de construir el cuerpo",
      (usuario) => {
        const error = errorDe(() =>
          construirEdicionItemMid(entradaValida, usuario),
        );

        expect(error.errores.map((e) => e.campo)).toEqual(["usuarioId"]);
      },
    );
  });

  describe("conversión de la respuesta del MID a ItemSolicitud", () => {
    it("convierte Id en id y resuelve la unidad con el catálogo", () => {
      expect(itemDesdeMid(respuestaMid, catalogoUnidades)).toEqual({
        id: "501",
        tipo: "bien",
        nombre: "Monitor 27 IPS",
        descripcion: "Panel UHD 4K HDMI DP",
        unidad: "Unidad",
        unidadId: 77,
        cantidad: 12.5,
        detalleId: 3,
      });
    });

    it("deja unidad vacía cuando el catálogo no resuelve UnidadMedidaId", () => {
      const item = itemDesdeMid(respuestaMid, []);

      expect(item.unidad).toBe("");
      expect(item.unidadId).toBe(77);
    });

    it("convierte TipoBienServicioId 8214 en servicio", () => {
      const item = itemDesdeMid(
        { ...respuestaMid, TipoBienServicioId: 8214 },
        catalogoUnidades,
      );

      expect(item.tipo).toBe("servicio");
    });

    it("rechaza un TipoBienServicioId que no corresponde a bien ni a servicio", () => {
      expect(() =>
        itemDesdeMid(
          { ...respuestaMid, TipoBienServicioId: 8215 },
          catalogoUnidades,
        ),
      ).toThrow(ErrorItemMid);
    });
  });
});
