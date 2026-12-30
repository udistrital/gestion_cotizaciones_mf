import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { catchError, from, map, of, switchMap } from "rxjs";
import { UserService } from "src/app/core/services/user.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { SolicitudCotizacionMidService } from "../services/solicitud-cotizacion-mid.service";
import { SolicitudesService } from "../services/solicitudes.service";

/**
 * Impide abrir acciones contextuales sobre una versión histórica del MID.
 *
 * El detalle y sus pestañas sí admiten versiones históricas en modo lectura.
 * Las rutas de edición, observaciones, oferentes o evaluación solo tienen
 * sentido sobre la versión vigente; si se intenta abrir una histórica se
 * redirige al detalle de la vigente.
 */
export const versionVigenteGuard: CanActivateFn = (route) => {
  const idTexto = (route.paramMap.get("id") ?? "").trim();
  const router = inject(Router);
  const alerta = inject(AlertService);
  if (!/^[1-9]\d*$/.test(idTexto)) {
    if (!idTexto) {
      return false;
    }
    const versiones = inject(SolicitudesService).listarVersionesEjemplo(idTexto);
    if (versiones.length === 0) {
      return true;
    }
    const vigente = versiones.find((version) => version.vigente);
    if (!vigente) {
      return false;
    }
    if (String(vigente.id) === idTexto) {
      return true;
    }
    void alerta.showAlert(
      "Versión histórica",
      "Esta acción solo está disponible para la versión vigente. Se abrió la versión vigente de la solicitud.",
    );
    return router.parseUrl(
      `/cotizaciones/solicitudes/${vigente.id}/general`,
    );
  }
  const versionId = Number(idTexto);
  const mid = inject(SolicitudCotizacionMidService);
  const usuario = inject(UserService);

  return from(usuario.getPersonaId()).pipe(
    switchMap((terceroId) => {
      if (
        typeof terceroId !== "number" ||
        !Number.isSafeInteger(terceroId) ||
        terceroId <= 0
      ) {
        throw new Error(
          "No fue posible identificar al usuario autenticado para verificar la versión.",
        );
      }
      return mid.listarVersiones(versionId, terceroId);
    }),
    map((respuesta) => {
      const vigente =
        respuesta.Versiones.find((version) => version.Vigente) ??
        respuesta.Versiones.find(
          (version) => version.VersionId === respuesta.VersionActualId,
        );
      const seleccionada = respuesta.Versiones.find(
        (version) => version.VersionId === versionId,
      );
      if (vigente?.VersionId === versionId || seleccionada?.Vigente) {
        return true;
      }
      if (!vigente) {
        return false;
      }
      void alerta.showAlert(
        "Versión histórica",
        "Esta acción solo está disponible para la versión vigente. Se abrió la versión vigente de la solicitud.",
      );
      return router.parseUrl(
        `/cotizaciones/solicitudes/${vigente.VersionId}/general`,
      );
    }),
    catchError((error: unknown) => {
      void alerta.showAlert(
        "No fue posible verificar la versión",
        error instanceof Error && error.message
          ? error.message
          : "No se pudo comprobar si la versión es la vigente. Intente nuevamente.",
      );
      return of(false);
    }),
  );
};
