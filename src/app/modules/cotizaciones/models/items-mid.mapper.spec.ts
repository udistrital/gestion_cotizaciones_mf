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
      );

      expect(cuerpo.TipoBienServicioId).toBe(8213);
    });

    it("envía servicio como TipoBienServicioId 8214", () => {
      const cuerpo = construirCreacionItemMid(
        { ...entradaValida, tipo: "servicio" },
        1,
      );

      expect(cuerpo.TipoBienServicioId).toBe(8214);
    });

    it("rechaza el tipo mixta, que el MID no acepta para un ítem", () => {
      const entrada = {
        ...entradaValida,
        tipo: "mixta" as unknown as TipoItem,
      };

      expect(() => construirCreacionItemMid(entrada, 1)).toThrow(ErrorItemMid);
      expect(camposInvalidos(entrada)).toEqual(["tipo"]);
    });
  });

  describe("mapeo de unidadId a UnidadMedidaId", () => {
    it("envía el id del catálogo U_COMERCIO como UnidadMedidaId", () => {
      const cuerpo = construirCreacionItemMid(
        { ...entradaValida, unidadId: 77 },
        1,
      );

      expect(cuerpo.UnidadMedidaId).toBe(77);
    });
  });

  describe("construcción del cuerpo de registro", () => {
    it("incluye DetSolicitudCotizacionId y los campos del contrato", () => {
      const cuerpo = construirCreacionItemMid(entradaValida, 4);

      expect(cuerpo).toEqual({
        DetSolicitudCotizacionId: 4,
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
      );

      expect(cuerpo.Nombre).toBe("Monitor 27 IPS");
      expect(cuerpo.Descripcion).toBe("Panel UHD");
    });

    it("rechaza un DetSolicitudCotizacionId que no es entero positivo", () => {
      expect(() => construirCreacionItemMid(entradaValida, 0)).toThrow(
        ErrorItemMid,
      );
      expect(() => construirCreacionItemMid(entradaValida, 1.5)).toThrow(
        ErrorItemMid,
      );
    });
  });

  describe("construcción del cuerpo de edición", () => {
    it("no incluye DetSolicitudCotizacionId", () => {
      const cuerpo = construirEdicionItemMid(entradaValida);

      expect(cuerpo).toEqual({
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
        construirCreacionItemMid({ ...entradaValida, nombre: "" }, 1),
      ).toThrow(ErrorItemMid);
      expect(() =>
        construirEdicionItemMid({ ...entradaValida, cantidad: 0 }),
      ).toThrow(ErrorItemMid);
    });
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
