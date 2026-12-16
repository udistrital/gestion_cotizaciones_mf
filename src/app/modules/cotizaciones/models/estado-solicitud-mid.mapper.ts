import type { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";

/**
 * Traducción entre el código del estado en Parámetros (`EST_SOL_COT`), que es
 * el que usa el MID, y el estado del MF.
 *
 * Solo incluye los estados que existen a la vez en la documentación
 * (agora_documentacion#34, sección 1) y en Parámetros:
 *
 * | #34                      | Parámetros      | MF                    |
 * |--------------------------|-----------------|-----------------------|
 * | Borrador                 | `BORRADOR`      | `borrador`            |
 * | Enviada a Proveedores    | `PUBLICADA`     | `enviada-proveedores` |
 * | En Evaluación de Ofertas | `EN_EVALUACION` | `en-evaluacion`       |
 * | Desierta                 | `DESIERTA`      | `desierta`            |
 * | Cancelada                | `CANCELADA`     | `cancelada`           |
 *
 * PENDIENTES (están en #34 y en el MF, pero no en Parámetros): `en-aprobacion`,
 * `enviada-con-modificaciones` y `adjudicada`. Se agregan aquí cuando se creen
 * sus códigos.
 *
 * NO SE USAN: `ABIERTA`, `CERRADA`, `SELECCIONADA` y `VALIDADA` existen en
 * Parámetros pero no en #34. El MID no lista solicitudes en esos estados.
 */
export const ESTADO_POR_CODIGO_MID: Readonly<Record<string, EstadoSolicitud>> = {
  BORRADOR: "borrador",
  PUBLICADA: "enviada-proveedores",
  EN_EVALUACION: "en-evaluacion",
  DESIERTA: "desierta",
  CANCELADA: "cancelada",
};

/** Estado del MF para un código de Parámetros; `null` si no tiene traducción. */
export function estadoDesdeCodigoMid(codigo: string | null | undefined): EstadoSolicitud | null {
  return ESTADO_POR_CODIGO_MID[(codigo ?? "").trim().toUpperCase()] ?? null;
}

/** Código de Parámetros para un estado del MF; `null` si no tiene traducción. */
export function codigoMidDesdeEstado(estado: EstadoSolicitud): string | null {
  const encontrado = Object.entries(ESTADO_POR_CODIGO_MID).find(
    ([, valor]) => valor === estado,
  );
  return encontrado ? encontrado[0] : null;
}

/**
 * Código de Parámetros para el valor del filtro de estado del listado.
 *
 * El filtro puede traer el estado del MF (`borrador`) o, cuando el nombre del
 * catálogo no coincide con ninguno, el código de Parámetros (`PUBLICADA`).
 *
 * @returns `undefined` si no hay filtro, el código si tiene traducción, o
 * `null` si el valor no corresponde a un estado que el MID pueda listar.
 */
export function codigoMidParaFiltro(valor: string | null | undefined): string | null | undefined {
  const limpio = (valor ?? "").trim();
  if (!limpio) {
    return undefined;
  }
  const comoEstado = codigoMidDesdeEstado(limpio as EstadoSolicitud);
  if (comoEstado) {
    return comoEstado;
  }
  const comoCodigo = limpio.toUpperCase();
  return comoCodigo in ESTADO_POR_CODIGO_MID ? comoCodigo : null;
}
