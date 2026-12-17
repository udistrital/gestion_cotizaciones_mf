import { FilaRechazadaCargue } from "src/app/modules/cotizaciones/models/cargue-masivo.model";
import { RechazoMasivo } from "src/app/modules/cotizaciones/models/items.model";

/**
 * Convierte las entradas de Erróneos en filas de la tabla de rechazos. Una
 * respuesta anterior, sin Columna ni Valor, se muestra con columna vacía y valor nulo.
 */
export function rechazosDesdeLote(erroneos: readonly FilaRechazadaCargue[]): RechazoMasivo[] {
  return erroneos.map((e) => ({
    fila: e.Idx,
    columna: e.Columna ?? "",
    valor: e.Valor ?? null,
    motivo: e.Error,
  }));
}

/**
 * Cuenta las filas distintas que tienen al menos un error. El MID devuelve una
 * entrada por cada error, así que una fila con varios errores cuenta una vez.
 */
export function filasRechazadas(erroneos: readonly FilaRechazadaCargue[]): number {
  return new Set(erroneos.map((e) => e.Idx)).size;
}
