import { signal } from "@angular/core";
import { of, throwError } from "rxjs";
import type { DetalleInvitacionProveedor, SolicitudDetalleProveedor } from "../../../models/invitacion-proveedor.model";
import type { RespuestaProveedor } from "../../../models/respuesta-proveedor.model";
import {
  ErrorCargaDocumentoOferta,
  ErrorRechazoFuncionalDocumentoOferta,
} from "../../../services/documentos-oferta-proveedor-mid.service";
import { ResponderSolicitudComponent } from "./responder-solicitud.component";

describe("ResponderSolicitudComponent · requisito persistido", () => {
  function crearEscenarioCarga(
    cargar: jest.Mock,
    nombres: readonly string[] = ["rut.pdf"],
  ) {
    const mostrarNotificacion = jest.fn(
      (_titulo: string, _texto: string) => Promise.resolve(),
    );
    const requeridos = nombres.map((nombre, indice) => ({
      id: String(indice + 1),
      nombre: `Requisito ${nombre}`,
      clasificacion: "obligatorio" as const,
      instruccion: "",
      fijo: false,
      icono: "description",
      documentoId: indice + 1,
      tipoDocumentoId: 81 + indice,
      solicitudCotizacionId: 321,
      obligatorio: true,
      activo: true,
    }));
    const solicitud: SolicitudDetalleProveedor = {
      id: "SOL-2026-0160",
      solicitudCotizacionId: 321,
      vigencia: 2026,
      unidadEjecutora: "RECTORIA",
      titulo: "Solicitud de prueba",
      apertura: null,
      cierre: null,
      dependencia: "Rectoría",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
      version: "v1.0",
      general: {} as SolicitudDetalleProveedor["general"],
      presupuesto: null,
      itemsDetalle: {} as SolicitudDetalleProveedor["itemsDetalle"],
      items: [],
      contratacion: null,
      documentos: { anexos: [], requeridos },
    };
    const archivos = nombres.map((nombre, indice) => ({
      requisitoId: String(indice + 1),
      archivo: new File([new Uint8Array(900)], nombre, {
        type: "application/pdf",
      }),
    }));
    const respuesta: RespuestaProveedor = {
      id: "respuesta-prueba",
      solicitudId: solicitud.id,
      invitacionId: "invitacion-prueba",
      proveedorId: "3",
      estado: "enviada",
      items: [],
      fechaVencimiento: "",
      descuentoPorcentaje: null,
      condicionesComerciales: "",
      modalidad: "individual",
      archivos,
      notaAdicional: "",
      total: 0,
      version: "v1.0",
      revision: 1,
      versionSolicitudRespondida: "v1.0",
      versionesAnteriores: [],
    };
    const componente = Object.create(
      ResponderSolicitudComponent.prototype,
    ) as ResponderSolicitudComponent;
    Object.assign(componente, {
      detalle: signal({
        solicitud,
        proveedor: { id: "3" },
      } as DetalleInvitacionProveedor),
      archivosConCargaParcial: new Set<string>(),
      reintentoDocumentalBloqueado: signal(false),
      documentosOferta: {
        obtenerCotizacionId: jest.fn(() => of(77)),
        cargar,
      },
      aBase64: jest.fn().mockResolvedValue("dGVzdA=="),
      alerta: { showNotification: mostrarNotificacion },
    });
    return { componente, respuesta, mostrarNotificacion };
  }

  it("no inicia una carga cuando el requisito no tiene id persistido", async () => {
    const cargar = jest.fn();
    const obtenerCotizacionId = jest.fn(() => of(77));
    const mostrarNotificacion = jest.fn(
      (_titulo: string, _texto: string) => Promise.resolve(),
    );
    const solicitud: SolicitudDetalleProveedor = {
      id: "SOL-2026-0160",
      solicitudCotizacionId: 321,
      vigencia: 2026,
      unidadEjecutora: "RECTORIA",
      titulo: "Solicitud de prueba",
      apertura: null,
      cierre: null,
      dependencia: "Rectoría",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
      version: "v1.0",
      general: {} as SolicitudDetalleProveedor["general"],
      presupuesto: null,
      itemsDetalle: {} as SolicitudDetalleProveedor["itemsDetalle"],
      items: [],
      contratacion: null,
      documentos: {
        anexos: [],
        requeridos: [
          {
            id: "requisito-semilla",
            nombre: "Requisito simulado",
            clasificacion: "obligatorio",
            instruccion: "",
            fijo: false,
            icono: "description",
          },
        ],
      },
    };
    const detalle = {
      solicitud,
      proveedor: { id: "3" },
    } as DetalleInvitacionProveedor;
    const componente = Object.create(
      ResponderSolicitudComponent.prototype,
    ) as ResponderSolicitudComponent;
    Object.assign(componente, {
      detalle: signal(detalle),
      archivosConCargaParcial: new Set<string>(),
      reintentoDocumentalBloqueado: signal(false),
      documentosOferta: { cargar, obtenerCotizacionId },
      alerta: { showNotification: mostrarNotificacion },
    });
    const respuesta: RespuestaProveedor = {
      id: "respuesta-prueba",
      solicitudId: solicitud.id,
      invitacionId: "invitacion-prueba",
      proveedorId: "3",
      estado: "enviada",
      items: [],
      fechaVencimiento: "",
      descuentoPorcentaje: null,
      condicionesComerciales: "",
      modalidad: "individual",
      archivos: [
        {
          requisitoId: "requisito-semilla",
          archivo: new File(["contenido"], "requisito.pdf", {
            type: "application/pdf",
          }),
        },
      ],
      notaAdicional: "",
      total: 0,
      version: "v1.0",
      revision: 1,
      versionSolicitudRespondida: "v1.0",
      versionesAnteriores: [],
    };

    await componente["cargarDocumentosSiPersistida"](respuesta);

    expect(obtenerCotizacionId).toHaveBeenCalledWith(321, 3);
    expect(cargar).not.toHaveBeenCalled();
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Documentos pendientes",
      expect.stringContaining("no tienen una asociación documental válida"),
    );
    expect(mostrarNotificacion.mock.calls[0][1]).not.toContain(
      "hasta verificar su estado",
    );
  });

  it("muestra un rechazo funcional sin advertir que el resultado es incierto", async () => {
    const mensaje = "La clasificación del requisito no coincide con su obligatoriedad";
    const mostrarNotificacion = jest.fn(
      (_titulo: string, _texto: string) => Promise.resolve(),
    );
    const documentosOferta = {
      obtenerCotizacionId: jest.fn(() => of(77)),
      cargar: jest.fn(() =>
        throwError(
          () => new ErrorRechazoFuncionalDocumentoOferta(mensaje, 422),
        ),
      ),
    };
    const requisito = {
      id: "9",
      nombre: "Tipo documental 81",
      clasificacion: "obligatorio" as const,
      instruccion: "Certificación vigente",
      fijo: false,
      icono: "description",
      documentoId: 9,
      tipoDocumentoId: 81,
      solicitudCotizacionId: 321,
      obligatorio: true,
      activo: true,
    };
    const solicitud: SolicitudDetalleProveedor = {
      id: "SOL-2026-0160",
      solicitudCotizacionId: 321,
      vigencia: 2026,
      unidadEjecutora: "RECTORIA",
      titulo: "Solicitud de prueba",
      apertura: null,
      cierre: null,
      dependencia: "Rectoría",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
      version: "v1.0",
      general: {} as SolicitudDetalleProveedor["general"],
      presupuesto: null,
      itemsDetalle: {} as SolicitudDetalleProveedor["itemsDetalle"],
      items: [],
      contratacion: null,
      documentos: { anexos: [], requeridos: [requisito] },
    };
    const componente = Object.create(
      ResponderSolicitudComponent.prototype,
    ) as ResponderSolicitudComponent;
    Object.assign(componente, {
      detalle: signal({
        solicitud,
        proveedor: { id: "3" },
      } as DetalleInvitacionProveedor),
      archivosConCargaParcial: new Set<string>(),
      reintentoDocumentalBloqueado: signal(false),
      documentosOferta,
      aBase64: jest.fn().mockResolvedValue("dGVzdA=="),
      alerta: { showNotification: mostrarNotificacion },
    });
    const archivo = new File(
      [new Uint8Array(900)],
      "rut.pdf",
      { type: "application/pdf" },
    );
    const respuesta: RespuestaProveedor = {
      id: "respuesta-prueba",
      solicitudId: solicitud.id,
      invitacionId: "invitacion-prueba",
      proveedorId: "3",
      estado: "enviada",
      items: [],
      fechaVencimiento: "",
      descuentoPorcentaje: null,
      condicionesComerciales: "",
      modalidad: "individual",
      archivos: [{ requisitoId: requisito.id, archivo }],
      notaAdicional: "",
      total: 0,
      version: "v1.0",
      revision: 1,
      versionSolicitudRespondida: "v1.0",
      versionesAnteriores: [],
    };

    await componente["cargarDocumentosSiPersistida"](respuesta);

    expect(documentosOferta.cargar).toHaveBeenCalledTimes(1);
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Carga documental rechazada",
      expect.stringContaining(mensaje),
    );
    expect(mostrarNotificacion.mock.calls[0][1]).not.toContain(
      "hasta verificar su estado",
    );
    expect(componente["reintentoDocumentalBloqueado"]()).toBe(false);
  });

  it("presenta fallos de validación local sin atribuirlos a la carga externa", async () => {
    const cargar = jest.fn(() => of({}));
    const { componente, respuesta, mostrarNotificacion } =
      crearEscenarioCarga(cargar);
    componente["aBase64"] = jest
      .fn()
      .mockRejectedValue(new Error("Error de lectura local"));

    await componente["cargarDocumentosSiPersistida"](respuesta);

    expect(cargar).not.toHaveBeenCalled();
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Validación local fallida",
      expect.stringContaining("No se inició la carga externa"),
    );
    expect(mostrarNotificacion.mock.calls[0][1]).not.toContain(
      "resultado de la carga",
    );
    expect(componente["reintentoDocumentalBloqueado"]()).toBe(false);
    expect(componente["archivosConCargaParcial"].size).toBe(0);

    componente["aBase64"] = jest.fn().mockResolvedValue("dGVzdA==");
    await componente["cargarDocumentosSiPersistida"](respuesta);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it("permite reintento manual tras rechazo confirmado de Gestor, sin reintento automático", async () => {
    const errorGestor = new ErrorCargaDocumentoOferta(
      "Gestor rechazó el archivo; el archivo no se cargó.",
      false,
      {
        ResultadoParcial: true,
        Etapa: "carga_gestor",
        EstadoGestor: "fallida",
        EstadoReferencia: "no_creada",
        EstadoAsociacion: "no_creada",
      },
      502,
    );
    const cargar = jest
      .fn()
      .mockReturnValueOnce(throwError(() => errorGestor))
      .mockReturnValueOnce(of({}));
    const { componente, respuesta, mostrarNotificacion } =
      crearEscenarioCarga(cargar);

    await componente["cargarDocumentosSiPersistida"](respuesta);

    expect(cargar).toHaveBeenCalledTimes(1);
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Archivo rechazado por Gestor",
      expect.stringContaining("el archivo no se cargó"),
    );
    expect(mostrarNotificacion.mock.calls[0][1]).not.toContain("verifique");
    expect(componente["reintentoDocumentalBloqueado"]()).toBe(false);
    expect(componente["archivosConCargaParcial"].size).toBe(0);

    await componente["cargarDocumentosSiPersistida"](respuesta);
    expect(cargar).toHaveBeenCalledTimes(2);
  });

  it("bloquea el archivo cuando el resultado externo sigue siendo desconocido", async () => {
    const errorDesconocido = new ErrorCargaDocumentoOferta(
      "No fue posible confirmar el resultado de Gestor.",
      true,
      {
        ResultadoParcial: true,
        Etapa: "carga_gestor",
        EstadoGestor: "desconocida",
        EstadoReferencia: "no_creada",
        EstadoAsociacion: "no_creada",
      },
      502,
    );
    const cargar = jest.fn(() => throwError(() => errorDesconocido));
    const { componente, respuesta, mostrarNotificacion } =
      crearEscenarioCarga(cargar);
    const archivo = respuesta.archivos[0];

    await componente["cargarDocumentosSiPersistida"](respuesta);

    expect(cargar).toHaveBeenCalledTimes(1);
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Carga documental no confirmada",
      expect.stringContaining("Verifique el estado antes de volver a intentar"),
    );
    expect(componente["reintentoDocumentalBloqueado"]()).toBe(true);
    expect(componente["archivosConCargaParcial"].has(
      componente["claveArchivo"](archivo),
    )).toBe(true);
  });

  it("preserva los archivos confirmados y no bloquea el rechazado funcional", async () => {
    const mensaje = "El MID rechazó el segundo documento.";
    const cargar = jest
      .fn()
      .mockReturnValueOnce(of({}))
      .mockReturnValueOnce(
        throwError(
          () => new ErrorRechazoFuncionalDocumentoOferta(mensaje, 422),
        ),
      );
    const { componente, respuesta, mostrarNotificacion } =
      crearEscenarioCarga(cargar, ["primero.pdf", "segundo.pdf"]);

    await componente["cargarDocumentosSiPersistida"](respuesta);

    const [confirmado, rechazado] = respuesta.archivos;
    expect(mostrarNotificacion).toHaveBeenCalledWith(
      "Carga documental rechazada",
      expect.stringContaining("Confirmados: primero.pdf."),
    );
    expect(componente["archivosConCargaParcial"].has(
      componente["claveArchivo"](confirmado),
    )).toBe(true);
    expect(componente["archivosConCargaParcial"].has(
      componente["claveArchivo"](rechazado),
    )).toBe(false);
    expect(componente["reintentoDocumentalBloqueado"]()).toBe(true);
  });
});
