/**
 * Mapeo puro entre el modelo de ítem del MF (`ItemSolicitud`) y el contrato
 * de ítems de `cotizaciones_mid` (`/v1/solicitud/detalle/{id}`).
 *
 * No depende de Angular. Valida la entrada antes de construir cada cuerpo,
 * para que el MF no envíe al MID datos que sabe que serán rechazados.
 */
import type {
  ItemSolicitud,
  OpcionUnidadMedida,
  TipoItem,
} from "./items.model";

/**
 * Valor de `TipoBienServicioId` que el MID acepta para cada tipo de ítem.
 * Un ítem no puede ser mixto: la mezcla surge de los ítems de la solicitud.
 */
export const TIPO_BIEN_SERVICIO_MID: Readonly<Record<TipoItem, number>> = {
  bien: 8213,
  servicio: 8214,
};

/** Campos del ítem que pueden fallar la validación previa al envío. */
export type CampoItemValidado =
  | "tipo"
  | "nombre"
  | "descripcion"
  | "unidadId"
  | "cantidad"
  | "detSolicitudCotizacionId"
  | "usuarioId";

/** Regla incumplida por un campo del ítem, con su mensaje en español. */
export interface ErrorValidacionItem {
  readonly campo: CampoItemValidado;
  readonly mensaje: string;
}

/**
 * Error de mapeo: la entrada no cumple las reglas del MID, o la respuesta del
 * MID trae un valor que el MF no puede representar.
 */
export class ErrorItemMid extends Error {
  constructor(readonly errores: readonly ErrorValidacionItem[]) {
    super(errores.map((error) => error.mensaje).join(" "));
    this.name = "ErrorItemMid";
  }
}

/** Datos del formulario que se convierten en un ítem del MID. */
export interface ItemSolicitudEntrada extends Pick<
  ItemSolicitud,
  "tipo" | "nombre" | "descripcion" | "cantidad"
> {
  /** Id del catálogo UND_MED_COT seleccionado en el formulario. */
  readonly unidadId?: number;
}

/** Campos del ítem que comparten el cuerpo de alta y el de edición. */
interface ItemSolicitudMidCamposComunes {
  Nombre: string;
  Descripcion: string;
  TipoBienServicioId: number;
  UnidadMedidaId: number;
  Cantidad: number;
}

/**
 * Cuerpo de `POST /v1/solicitud/detalle/{id}`. `UsuarioCreacionId` es el
 * usuario de la sesión que registra el ítem.
 */
export interface ItemSolicitudMidCreacion extends ItemSolicitudMidCamposComunes {
  DetSolicitudCotizacionId: number;
  UsuarioCreacionId: number;
}

/**
 * Cuerpo de `PUT /v1/solicitud/detalle/{id}/{detalleId}`. Sin
 * DetSolicitudCotizacionId: el ítem se identifica por la ruta.
 * `UsuarioModificacionId` es el usuario de la sesión que edita el ítem.
 */
export interface ItemSolicitudMidEdicion extends ItemSolicitudMidCamposComunes {
  UsuarioModificacionId: number;
}

/** Ítem tal como lo devuelve el MID en `Data`. */
export interface ItemSolicitudMidRespuesta {
  Id: number;
  DetSolicitudCotizacionId: number;
  Nombre: string;
  Descripcion: string;
  TipoBienServicioId: number;
  UnidadMedidaId: number;
  Cantidad: number;
  RegistroActual?: boolean;
  TipoRegistro?: string;
  Activo?: boolean;
}

/** Máximo de dígitos enteros y decimales que el MID acepta en `Cantidad`. */
const PATRON_CANTIDAD = /^\d{1,12}(\.\d{1,2})?$/;

/**
 * Devuelve las reglas que incumple la entrada, en el orden de los campos.
 * Una lista vacía indica que la entrada puede enviarse al MID.
 */
export function validarItemParaEnvio(
  entrada: ItemSolicitudEntrada,
): ErrorValidacionItem[] {
  const errores: ErrorValidacionItem[] = [];

  if (entrada.tipo !== "bien" && entrada.tipo !== "servicio") {
    errores.push({
      campo: "tipo",
      mensaje: "El tipo debe ser bien o servicio.",
    });
  }
  if (entrada.nombre.trim() === "") {
    errores.push({ campo: "nombre", mensaje: "El nombre es obligatorio." });
  }
  if (entrada.descripcion.trim() === "") {
    errores.push({
      campo: "descripcion",
      mensaje: "La descripción es obligatoria.",
    });
  }
  if (!esEnteroPositivo(entrada.unidadId)) {
    errores.push({
      campo: "unidadId",
      mensaje: "Seleccione una unidad de medida.",
    });
  }
  if (!esCantidadValida(entrada.cantidad)) {
    errores.push({
      campo: "cantidad",
      mensaje:
        "La cantidad debe ser mayor que cero, con hasta 12 enteros y 2 decimales.",
    });
  }

  return errores;
}

/**
 * Cuerpo de `POST` para un ítem nuevo.
 *
 * @param usuarioId Usuario de la sesión, entero positivo.
 * @throws {ErrorItemMid} Si la entrada no cumple las reglas, el identificador
 *   del ítem no es un entero positivo o el usuario no es un entero positivo.
 */
export function construirCreacionItemMid(
  entrada: ItemSolicitudEntrada,
  detSolicitudCotizacionId: number,
  usuarioId: number,
): ItemSolicitudMidCreacion {
  const errores = validarItemParaEnvio(entrada);
  if (!esEnteroPositivo(detSolicitudCotizacionId)) {
    errores.push({
      campo: "detSolicitudCotizacionId",
      mensaje: "El identificador del ítem debe ser un entero positivo.",
    });
  }
  errores.push(...validarUsuario(usuarioId));
  if (errores.length > 0) {
    throw new ErrorItemMid(errores);
  }

  return {
    DetSolicitudCotizacionId: detSolicitudCotizacionId,
    UsuarioCreacionId: usuarioId,
    ...construirCamposComunes(entrada),
  };
}

/**
 * Cuerpo de `PUT` para editar un ítem ya guardado.
 *
 * @param usuarioId Usuario de la sesión, entero positivo.
 * @throws {ErrorItemMid} Si la entrada no cumple las reglas de envío o el
 *   usuario no es un entero positivo.
 */
export function construirEdicionItemMid(
  entrada: ItemSolicitudEntrada,
  usuarioId: number,
): ItemSolicitudMidEdicion {
  const errores = [
    ...validarItemParaEnvio(entrada),
    ...validarUsuario(usuarioId),
  ];
  if (errores.length > 0) {
    throw new ErrorItemMid(errores);
  }

  return {
    UsuarioModificacionId: usuarioId,
    ...construirCamposComunes(entrada),
  };
}

/**
 * Convierte un ítem de la respuesta del MID en `ItemSolicitud`.
 *
 * La unidad se muestra con el texto del catálogo `UND_MED_COT`. Si el catálogo
 * no contiene `UnidadMedidaId`, `unidad` queda vacío y `unidadId` conserva el id.
 *
 * @param remoto Ítem tal como lo devuelve el MID.
 * @param unidades Opciones del catálogo `UND_MED_COT` para resolver el nombre.
 * @throws {ErrorItemMid} Si `TipoBienServicioId` no corresponde a bien ni a servicio.
 */
export function itemDesdeMid(
  remoto: ItemSolicitudMidRespuesta,
  unidades: readonly Pick<OpcionUnidadMedida, "valor" | "etiqueta">[],
): ItemSolicitud {
  const unidad = unidades.find(
    (opcion) => opcion.valor === remoto.UnidadMedidaId,
  );

  return {
    id: String(remoto.Id),
    tipo: tipoDesdeMid(remoto.TipoBienServicioId),
    nombre: remoto.Nombre,
    descripcion: remoto.Descripcion,
    unidad: unidad?.etiqueta ?? "",
    unidadId: remoto.UnidadMedidaId,
    cantidad: remoto.Cantidad,
    detalleId: remoto.DetSolicitudCotizacionId,
  };
}

/** Campos que comparten el cuerpo de alta y de edición, con los valores ya normalizados. */
function construirCamposComunes(
  entrada: ItemSolicitudEntrada,
): ItemSolicitudMidCamposComunes {
  return {
    Nombre: entrada.nombre.trim(),
    Descripcion: entrada.descripcion.trim(),
    TipoBienServicioId: TIPO_BIEN_SERVICIO_MID[entrada.tipo],
    UnidadMedidaId: entrada.unidadId as number,
    Cantidad: entrada.cantidad,
  };
}

/**
 * Convierte `TipoBienServicioId` de la respuesta del MID en `bien` o `servicio`.
 *
 * @throws {ErrorItemMid} Si el id no corresponde a ninguno de los dos tipos.
 */
function tipoDesdeMid(tipoBienServicioId: number): TipoItem {
  if (tipoBienServicioId === TIPO_BIEN_SERVICIO_MID.bien) {
    return "bien";
  }
  if (tipoBienServicioId === TIPO_BIEN_SERVICIO_MID.servicio) {
    return "servicio";
  }
  throw new ErrorItemMid([
    {
      campo: "tipo",
      mensaje: `El MID devolvió un TipoBienServicioId no reconocido: ${tipoBienServicioId}.`,
    },
  ]);
}

/** Regla del usuario de la sesión: debe ser un entero positivo. */
function validarUsuario(usuarioId: unknown): ErrorValidacionItem[] {
  if (esEnteroPositivo(usuarioId)) {
    return [];
  }
  return [
    {
      campo: "usuarioId",
      mensaje: "No fue posible identificar al usuario de la sesión.",
    },
  ];
}

/** true si el valor es un entero positivo dentro del rango seguro de JavaScript. */
export function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0;
}

/** true si la cantidad es mayor que cero y cumple hasta 12 enteros y 2 decimales. */
function esCantidadValida(valor: number): boolean {
  return valor > 0 && PATRON_CANTIDAD.test(String(valor));
}
