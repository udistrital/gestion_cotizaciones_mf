import { Injectable } from "@angular/core";
import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from "@angular/common/http";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";

@Injectable()
export class AuthTokenInterceptor implements HttpInterceptor {
  intercept(
    request: HttpRequest<unknown>,
    next: HttpHandler,
  ): Observable<HttpEvent<unknown>> {
    const token = localStorage.getItem("access_token");

    const esMidCotizaciones = request.url.startsWith(
      environment.COTIZACIONES_MID_SERVICE,
    );
    const midCotizaciones = environment.COTIZACIONES_MID_SERVICE.trim();
    const esApiInstitucional =
      request.url.startsWith(
        "https://autenticacion.portaloas.udistrital.edu.co/apioas/",
      ) ||
      (midCotizaciones !== "PENDIENTE_CONFIGURAR" &&
        request.url.startsWith(midCotizaciones));

    if (!token || (!esApiInstitucional && !esMidCotizaciones)) {
      return next.handle(request);
    }

    return next.handle(
      request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      }),
    );
  }
}
