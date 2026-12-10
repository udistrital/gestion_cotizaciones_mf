import { Injectable } from "@angular/core";
import {
  MAT_NATIVE_DATE_FORMATS,
  MatDateFormats,
  NativeDateAdapter,
} from "@angular/material/core";

/**
 * Formatos de fecha del módulo.
 *
 * El adaptador nativo de Material delega el parse en `Date.parse`, que en el
 * navegador interpreta `02/03/2026` como 3 de febrero (formato de EE. UU.) y
 * rechaza `23/03/2026`. La aplicación trabaja siempre en `dd/MM/yyyy`, así que
 * el parseo se resuelve en `FechaDdMmAaaaAdapter`.
 */
export const FORMATOS_FECHA_DD_MM_AAAA: MatDateFormats = {
  parse: {
    dateInput: "dd/MM/yyyy",
  },
  display: {
    ...MAT_NATIVE_DATE_FORMATS.display,
    dateInput: { year: "numeric", month: "2-digit", day: "2-digit" },
  },
};

/**
 * Adaptador de fechas que parsea y muestra `dd/MM/yyyy`.
 *
 * Acepta `dd/MM/yyyy`, `d/M/yyyy` e ISO `YYYY-MM-DD`; cualquier otro formato
 * se delega al adaptador nativo (por ejemplo, el selector de mes y año).
 */
@Injectable()
export class FechaDdMmAaaaAdapter extends NativeDateAdapter {
  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (value instanceof Date) {
      return this.isValid(value) ? value : null;
    }
    if (typeof value !== "string") {
      return super.parse(value, parseFormat);
    }

    const texto = value.trim();
    if (!texto) {
      return null;
    }

    const diaMesAnio = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
    if (diaMesAnio) {
      return this.crearFecha(
        Number(diaMesAnio[3]),
        Number(diaMesAnio[2]),
        Number(diaMesAnio[1]),
      );
    }

    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
    if (iso) {
      return this.crearFecha(
        Number(iso[1]),
        Number(iso[2]),
        Number(iso[3]),
      );
    }

    return super.parse(value, parseFormat);
  }

  private crearFecha(anio: number, mes: number, dia: number): Date | null {
    const fecha = new Date(anio, mes - 1, dia);
    return fecha.getFullYear() === anio &&
      fecha.getMonth() === mes - 1 &&
      fecha.getDate() === dia
      ? fecha
      : null;
  }
}
