import type { EstadoSolicitud } from "src/app/core/constants/estados-solicitud.const";

/**
 * Traducción entre el código del estado en Parámetros (`EST_SOL_COT`), que es
 * el que usa el MID, y el estado del MF. Sigue la máquina de estados aprobada
 * (versión del 16/12/2026). La traducción es uno a uno.
 *
 * | Parámetros             | MF                           |
 * |------------------------|------------------------------|
 * | `BORRADOR_COT`         | `borrador`                   |
 * | `ENVIADA_PROV_COT`     | `enviada-proveedores`        |
 * | `MODIFICANDO_SOL_COT`  | `modificando-solicitud`      |
 * | `EN_REVISION_ORD_COT`  | `en-revision-ordenador`      |
 * | `MODIF_RECHAZADA_COT`  | `modificacion-rechazada`     |
 * | `ENVIADA_PROV_MOD_COT` | `enviada-con-modificaciones` |
 * | `EN_EVALUACION_COT`    | `en-evaluacion`              |
 * | `APROBACION_ORD_COT`   | `aprobacion-ordenador`       |
 * | `ADJUDICADA_COT`       | `adjudicada`                 |
 * | `OBS_ADJUDICACION_COT` | `observaciones-adjudicacion` |
 * | `ADJUDICADA_CONF_COT`  | `adjudicacion-confirmada`    |
 * | `DESIERTA_COT`         | `desierta`                   |
 * | `CANCELADA_COT`        | `cancelada`                  |
 *
 * Los códigos que no están en la tabla (p. ej. `ABIERTA`, `VALIDADA`) no se
 * traducen: el MID no lista solicitudes en esos estados.
 */
export const ESTADO_POR_CODIGO_MID: Readonly<Record<string, EstadoSolicitud>> = {
  BORRADOR_COT: "borrador",
  ENVIADA_PROV_COT: "enviada-proveedores",
  MODIFICANDO_SOL_COT: "modificando-solicitud",
  EN_REVISION_ORD_COT: "en-revision-ordenador",
  MODIF_RECHAZADA_COT: "modificacion-rechazada",
  ENVIADA_PROV_MOD_COT: "enviada-con-modificaciones",
  EN_EVALUACION_COT: "en-evaluacion",
  APROBACION_ORD_COT: "aprobacion-ordenador",
  ADJUDICADA_COT: "adjudicada",
  OBS_ADJUDICACION_COT: "observaciones-adjudicacion",
  ADJUDICADA_CONF_COT: "adjudicacion-confirmada",
  DESIERTA_COT: "desierta",
  CANCELADA_COT: "cancelada",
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
 * catálogo no coincide con ninguno, el código de Parámetros (`ENVIADA_PROV_COT`).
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
