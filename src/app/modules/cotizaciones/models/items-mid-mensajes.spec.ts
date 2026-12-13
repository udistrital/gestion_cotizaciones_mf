import { SolicitudCotizacionMidError } from "src/app/modules/cotizaciones/services/solicitud-cotizacion-mid.service";
import { mensajeErrorItem } from "./items-mid-mensajes";

/** Error que produce el cliente de ítems para un código del MID. */
const errorMid = (status: number, mensaje = "") =>
  new SolicitudCotizacionMidError(mensaje, status);

describe("mensajeErrorItem", () => {
  it("trata un 400 como aviso junto al formulario, sin recargar ni bloquear", () => {
    expect(
      mensajeErrorItem(errorMid(400, "Nombre es obligatorio"), "agregar"),
    ).toEqual({
      tipo: "aviso",
      titulo: "Revise los datos del ítem",
      mensaje: "Nombre es obligatorio",
      recargar: false,
      bloquear: false,
    });
  });

  it("trata un 409 como bloqueo de las acciones con el estado de la versión", () => {
    expect(
      mensajeErrorItem(
        errorMid(409, "La versión no está en Borrador"),
        "eliminar",
      ),
    ).toEqual({
      tipo: "bloqueo",
      titulo: "Solicitud fuera de Borrador",
      mensaje: "La versión no está en Borrador",
      recargar: false,
      bloquear: true,
    });
  });

  it("trata un 502 como operación no confirmada con recarga antes de reintentar", () => {
    expect(mensajeErrorItem(errorMid(502, "Caído"), "agregar")).toEqual({
      tipo: "reintento",
      titulo: "Operación no confirmada",
      mensaje:
        "No fue posible confirmar la operación. Se recargará la lista antes de reintentar.",
      recargar: true,
      bloquear: false,
    });
  });

  it("trata un error de red como resultado desconocido", () => {
    expect(mensajeErrorItem(errorMid(0), "editar")).toEqual({
      tipo: "desconocido",
      titulo: "Resultado desconocido",
      mensaje:
        "No se recibió respuesta del servicio. La operación pudo completarse. Se recargará la lista antes de reintentar.",
      recargar: true,
      bloquear: false,
    });
  });

  it("trata un 404 como ítem inexistente con recarga de la lista", () => {
    expect(mensajeErrorItem(errorMid(404), "editar")).toEqual({
      tipo: "no-existe",
      titulo: "Ítem no encontrado",
      mensaje: "El ítem ya no existe en la solicitud. Se recargó la lista.",
      recargar: true,
      bloquear: false,
    });
  });

  it("muestra el mensaje del error para cualquier otro código", () => {
    expect(
      mensajeErrorItem(errorMid(422, "Dato rechazado"), "agregar"),
    ).toEqual({
      tipo: "general",
      titulo: "No se guardó el ítem",
      mensaje: "Dato rechazado",
      recargar: false,
      bloquear: false,
    });
  });

  it("usa un texto por defecto cuando el MID no envía mensaje", () => {
    expect(mensajeErrorItem(errorMid(400, ""), "agregar").mensaje).toBe(
      "Revise los datos del ítem.",
    );
  });

  it("trata un error que no es del cliente como error general", () => {
    expect(mensajeErrorItem(new Error("Fallo"), "agregar")).toEqual({
      tipo: "general",
      titulo: "No se guardó el ítem",
      mensaje: "Fallo",
      recargar: false,
      bloquear: false,
    });
  });
});
