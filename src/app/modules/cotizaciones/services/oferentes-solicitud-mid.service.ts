import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { catchError, defer, map, Observable, throwError } from "rxjs";
import type {
  CampoDireccionRegistradaProveedorMid,
  CampoIdentidadProveedorMid,
  DireccionRegistradaProveedorMid,
  DocumentoIdentidadProveedorMid,
  EstadoIdentidadProveedorMid,
  IdentidadProveedorMid,
  OferentesSolicitudMidData,
} from "../models/oferentes-mid.model";
import {
  SolicitudCotizacionMidError,
  urlBaseMid,
} from "./solicitud-cotizacion-mid.service";

const MENSAJE_CONSULTA =
  "No fue posible consultar los proveedores asociados a la solicitud.";
const MENSAJE_RESPUESTA_INVALIDA =
  "La respuesta del servicio no corresponde a la solicitud consultada.";
const MENSAJE_IDENTIDAD_INVALIDA =
  "La respuesta del servicio contiene datos de identidad inconsistentes.";

/** Consulta S-07 sin reemplazar el servicio simulado compartido por otras vistas. */
@Injectable({ providedIn: "root" })
export class OferentesSolicitudMidService {
  private readonly http = inject(HttpClient);

  listar(solicitudId: number): Observable<OferentesSolicitudMidData> {
    return defer(() => {
      const id = this.validarId(solicitudId);
      return this.http
        .get<unknown>(
          `${urlBaseMid()}/solicitudes-cotizacion/oferentes/${id}`,
        )
        .pipe(map((respuesta) => this.interpretar(respuesta, id)));
    }).pipe(
      catchError((error: unknown) =>
        throwError(() => this.traducir(error)),
      ),
    );
  }

  private validarId(id: number): number {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new SolicitudCotizacionMidError(
        "No se pudo identificar la solicitud raíz para consultar los proveedores.",
        400,
      );
    }
    return id;
  }

  private interpretar(
    respuesta: unknown,
    solicitudId: number,
  ): OferentesSolicitudMidData {
    if (!esObjeto(respuesta) || respuesta["Success"] !== true) {
      const mensaje =
        esObjeto(respuesta) && typeof respuesta["Message"] === "string"
          ? respuesta["Message"]
          : MENSAJE_CONSULTA;
      throw new SolicitudCotizacionMidError(mensaje, 502);
    }

    const data = respuesta["Data"];
    if (
      !esObjeto(data) ||
      data["SolicitudId"] !== solicitudId ||
      !Array.isArray(data["Proveedores"])
    ) {
      throw new SolicitudCotizacionMidError(
        MENSAJE_RESPUESTA_INVALIDA,
        502,
      );
    }

    const proveedores: number[] = [];
    const proveedorIds = new Set<number>();
    for (const id of data["Proveedores"]) {
      if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) {
        throw new SolicitudCotizacionMidError(
          MENSAJE_RESPUESTA_INVALIDA,
          502,
        );
      }
      if (proveedorIds.has(id)) {
        throw new SolicitudCotizacionMidError(
          "La respuesta del servicio contiene proveedores duplicados.",
          502,
        );
      }
      proveedorIds.add(id);
      proveedores.push(id);
    }

    if (!Array.isArray(data["IdentidadProveedores"])) {
      throw new SolicitudCotizacionMidError(MENSAJE_IDENTIDAD_INVALIDA, 502);
    }
    const identidadesPorProveedor = new Map<number, IdentidadProveedorMid>();
    for (const valor of data["IdentidadProveedores"]) {
      const identidad = leerIdentidadProveedor(valor);
      if (!identidad || !proveedorIds.has(identidad.ProveedorId)) {
        throw new SolicitudCotizacionMidError(MENSAJE_IDENTIDAD_INVALIDA, 502);
      }
      if (identidadesPorProveedor.has(identidad.ProveedorId)) {
        throw new SolicitudCotizacionMidError(MENSAJE_IDENTIDAD_INVALIDA, 502);
      }
      identidadesPorProveedor.set(identidad.ProveedorId, identidad);
    }

    const identidades: IdentidadProveedorMid[] = [];
    for (const proveedorId of proveedores) {
      const identidad = identidadesPorProveedor.get(proveedorId);
      if (!identidad) {
        throw new SolicitudCotizacionMidError(MENSAJE_IDENTIDAD_INVALIDA, 502);
      }
      identidades.push(identidad);
    }

    return {
      SolicitudId: solicitudId,
      Proveedores: proveedores,
      IdentidadProveedores: identidades,
    };
  }

  private traducir(error: unknown): Error {
    if (error instanceof SolicitudCotizacionMidError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      const mensaje =
        esObjeto(error.error) && typeof error.error["Message"] === "string"
          ? error.error["Message"]
          : MENSAJE_CONSULTA;
      return new SolicitudCotizacionMidError(
        mensaje,
        error.status,
        error.message,
      );
    }
    return new SolicitudCotizacionMidError(
      error instanceof Error && error.message ? error.message : MENSAJE_CONSULTA,
      0,
    );
  }
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esEstadoIdentidad(
  valor: unknown,
): valor is EstadoIdentidadProveedorMid {
  return (
    valor === "disponible" ||
    valor === "no_disponible" ||
    valor === "ambiguo"
  );
}

function leerCampoIdentidad(
  valor: unknown,
): CampoIdentidadProveedorMid | null {
  if (!esObjeto(valor) || !esEstadoIdentidad(valor["Estado"])) {
    return null;
  }
  const estado = valor["Estado"];
  const campo = valor["Valor"];
  if (
    estado === "disponible" &&
    typeof campo === "string" &&
    campo.trim() !== ""
  ) {
    return { Estado: estado, Valor: campo };
  }
  if (estado !== "disponible" && campo === null) {
    return { Estado: estado, Valor: null };
  }
  return null;
}

function leerDocumentoIdentidad(
  valor: unknown,
): DocumentoIdentidadProveedorMid | null {
  if (
    !esObjeto(valor) ||
    !esEstadoIdentidad(valor["Estado"]) ||
    !(valor["Numero"] === null || typeof valor["Numero"] === "string") ||
    !(
      valor["DigitoVerificacion"] === null ||
      (typeof valor["DigitoVerificacion"] === "number" &&
        Number.isFinite(valor["DigitoVerificacion"]))
    )
  ) {
    return null;
  }

  const estado = valor["Estado"];
  const numero = valor["Numero"];
  const digitoVerificacion = valor["DigitoVerificacion"];
  if (
    estado === "disponible" &&
    typeof numero === "string" &&
    numero.trim() !== "" &&
    (digitoVerificacion === null || typeof digitoVerificacion === "number")
  ) {
    return {
      Estado: estado,
      Numero: numero,
      DigitoVerificacion: digitoVerificacion,
    };
  }
  if (estado !== "disponible" && numero === null && digitoVerificacion === null) {
    return {
      Estado: estado,
      Numero: null,
      DigitoVerificacion: null,
    };
  }
  return null;
}

function leerIdentidadProveedor(
  valor: unknown,
): IdentidadProveedorMid | null {
  if (
    !esObjeto(valor) ||
    typeof valor["ProveedorId"] !== "number" ||
    !Number.isSafeInteger(valor["ProveedorId"]) ||
    valor["ProveedorId"] <= 0
  ) {
    return null;
  }

  const documento = leerDocumentoIdentidad(valor["Documento"]);
  const nombre = leerCampoIdentidad(valor["NombreCompleto"]);
  const tipoPersona = leerCampoIdentidad(valor["TipoPersona"]);
  const direccion = leerDireccionRegistrada(valor["DireccionRegistrada"]);
  const correo = leerCampoIdentidad(valor["CorreoNotificaciones"]);
  if (!documento || !nombre || !tipoPersona || !direccion || !correo) {
    return null;
  }
  if (
    tipoPersona.Estado === "disponible" &&
    tipoPersona.Valor !== "natural" &&
    tipoPersona.Valor !== "juridica"
  ) {
    return null;
  }

  return {
    ProveedorId: valor["ProveedorId"],
    Documento: documento,
    NombreCompleto: nombre,
    TipoPersona: tipoPersona,
    DireccionRegistrada: direccion,
    CorreoNotificaciones: correo,
  };
}

function leerDireccionRegistrada(
  valor: unknown,
): CampoDireccionRegistradaProveedorMid | null {
  if (!esObjeto(valor) || !esEstadoIdentidad(valor["Estado"])) {
    return null;
  }
  const estado = valor["Estado"];
  const dato = valor["Valor"];
  if (estado === "disponible" && esDireccionRegistrada(dato)) {
    return { Estado: estado, Valor: dato };
  }
  if (estado !== "disponible" && dato === null) {
    return { Estado: estado, Valor: null };
  }
  return null;
}

function esDireccionRegistrada(
  valor: unknown,
): valor is DireccionRegistradaProveedorMid {
  return (
    esObjeto(valor) &&
    typeof valor["Direccion"] === "string" &&
    valor["Direccion"].trim() !== ""
  );
}
