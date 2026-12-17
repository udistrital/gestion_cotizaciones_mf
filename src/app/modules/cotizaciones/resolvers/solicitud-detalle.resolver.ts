import { inject } from "@angular/core";
import { ResolveFn } from "@angular/router";
import { catchError, forkJoin, from, map, of, switchMap } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import { mapearSolicitudDetalleMid } from "../models/solicitud-cotizacion-detalle.mapper";
<<<<<<< HEAD
=======
import { SolicitudesService } from "../services/solicitudes.service";
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
import { DependenciasService } from "../services/dependencias.service";
import {
  SolicitudCotizacionMidError,
  SolicitudCotizacionMidService,
} from "../services/solicitud-cotizacion-mid.service";
import type { ResultadoResolverSolicitud } from "./solicitud.resolver";

/**
<<<<<<< HEAD
 * Resolver del detalle real de una solicitud (S-03).
 *
 * Carga la versión desde el getOne del MID con el tercero de la sesión para
 * que el MID aplique la visibilidad de creador/ordenador. No consulta la capa
 * mock ni borradores locales. Las dependencias de OIKOS se cargan para resolver
 * sus nombres; si fallan, se muestran los Ids persistidos.
=======
 * Resolver del detalle de una solicitud (S-03).
 *
 * Los Ids numéricos se cargan desde el getOne del MID con el tercero de la
 * sesión para que el MID aplique la visibilidad de creador/ordenador. Los
 * identificadores mockeados que se listan como ejemplos conservan su detalle
 * simulado. Las dependencias de OIKOS se cargan para resolver nombres; si
 * fallan, se muestran los Ids persistidos.
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
 */
export const solicitudDetalleResolver: ResolveFn<ResultadoResolverSolicitud> = (
  ruta,
) => {
  const idTexto = (ruta.paramMap.get("id") ?? "").trim();
<<<<<<< HEAD
  const versionId = /^[1-9]\d*$/.test(idTexto) ? Number(idTexto) : NaN;
  if (!Number.isSafeInteger(versionId) || versionId <= 0) {
    return of({ estado: "no-encontrada" } as const);
  }

=======
  const esIdVersion = /^[1-9]\d*$/.test(idTexto);

  // Las solicitudes mockeadas que se listan como ejemplos usan identificadores
  // no numéricos (por ejemplo SOL-2026-0151) y conservan su detalle simulado.
  // Los identificadores numéricos siempre consultan el MID; nunca hay fallback
  // de un Id real a los datos mock.
  if (!esIdVersion) {
    if (!idTexto) {
      return of({ estado: "no-encontrada" } as const);
    }
    const servicioMock = inject(SolicitudesService);
    return servicioMock.obtenerPorId(idTexto).pipe(
      map((solicitud) =>
        solicitud
          ? ({ estado: "ok", solicitud } as const)
          : ({ estado: "no-encontrada" } as const),
      ),
      catchError((error: unknown) =>
        of({
          estado: "error",
          mensaje:
            error instanceof Error && error.message
              ? error.message
              : "No fue posible consultar la solicitud. Intente nuevamente.",
        } as const),
      ),
    );
  }

  const versionId = Number(idTexto);
  if (!Number.isSafeInteger(versionId) || versionId <= 0) {
    return of({ estado: "no-encontrada" } as const);
  }
>>>>>>> origin/feature/issue-105/integracion-consulta-solicitud-cotizacion
  const mid = inject(SolicitudCotizacionMidService);
  const usuario = inject(UserService);
  const dependencias = inject(DependenciasService);

  return from(usuario.getPersonaId()).pipe(
    catchError(() => of(null)),
    switchMap((terceroId) => {
      if (
        typeof terceroId !== "number" ||
        !Number.isSafeInteger(terceroId) ||
        terceroId <= 0
      ) {
        return of({
          estado: "error",
          mensaje:
            "No fue posible identificar al usuario autenticado. Inicie sesión nuevamente e intente de nuevo.",
        } as const);
      }

      return forkJoin({
        detalle: mid.obtenerDetalle(versionId, terceroId),
        dependencias: dependencias
          .obtenerDependencias()
          .pipe(catchError(() => of([]))),
      }).pipe(
        map(({ detalle, dependencias: lista }) => ({
          estado: "ok" as const,
          solicitud: mapearSolicitudDetalleMid(detalle, {
            dependenciasPorId: new Map(
              lista.map((dependencia) => [
                Number(dependencia.valor),
                dependencia.etiqueta,
              ]),
            ),
          }),
        })),
        catchError((error: unknown) => {
          if (
            error instanceof SolicitudCotizacionMidError &&
            error.status === 404
          ) {
            return of({ estado: "no-encontrada" } as const);
          }
          const mensaje =
            error instanceof Error
              ? error.message
              : "No fue posible consultar el detalle de la solicitud. Intente nuevamente.";
          return of({ estado: "error", mensaje } as const);
        }),
      );
    }),
  );
};
