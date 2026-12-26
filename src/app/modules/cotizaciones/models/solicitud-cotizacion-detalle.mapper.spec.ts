import {
  SIN_DATO_MID,
  mapearSolicitudDetalleMid,
} from "./solicitud-cotizacion-detalle.mapper";
import type { SolicitudCotizacionDetalleData } from "./solicitud-cotizacion-detalle.model";

const detalleCompleto: SolicitudCotizacionDetalleData = {
  Id: 20,
  SolicitudId: 10,
  VersionId: 20,
  NumeroSolicitud: "SOL-2026-0015",
  Vigencia: 2026,
  Consecutivo: 15,
  FechaProcesamiento: "2026-12-02 11:00:00",
  EstadoId: 8195,
  Estado: "ENVIADA_PROV_COT",
  EstadoNombre: "Enviada a proveedores",
  UnidadEjecutoraId: 8454,
  UnidadEjecutoraNombre: "Rectoría",
  TipoBienServicioId: 8213,
  Tipo: "BIEN",
  TipoNombre: "Bien",
  Titulo: "Equipos de red",
  FechaApertura: "2026-03-02",
  FechaCierre: "2026-03-23",
  Objetivo: "Objetivo persistido",
  Requisitos: "Requisitos persistidos",
  Observaciones: "Observaciones persistidas",
  OrdenadorGastoId: 292829,
  OrdenadorGastoNombre: "Ordenador de Prueba",
  DependenciaSolicitanteId: 10,
  DependenciaDestinoId: 20,
  JustificacionSeleccion: "Justificación persistida",
  MedioPagoId: 8301,
  MedioPago: "TRANS",
  MedioPagoNombre: "Transferencia",
  PlanAccion: "Plan de acción persistido",
  ResponsableTerceroId: 100,
  ResponsableTerceroNombre: "Ana Creadora",
  MetodoSeleccionId: 8302,
  MetodoSeleccion: "CONV",
  MetodoSeleccionNombre: "Convocatoria",
  NumeroNecesidad: 412,
  TipoContratoId: 8303,
  TipoContrato: "SUM",
  TipoContratoNombre: "Suministro",
  CriterioSeleccion: "Criterio persistido",
  PlazoEjecucion: "45 días",
  RegistroActual: true,
  Activo: true,
  FechaCreacion: "2026-12-01 10:00:00",
  UsuarioCreacionId: 100,
  UsuarioCreacionNombre: "Ana Creadora",
  FechaModificacion: "2026-12-02 11:00:00",
  UsuarioModificacionId: 200,
  UsuarioModificacionNombre: "Luis Modificador",
  Items: [
    {
      Id: 501,
      DetSolicitudCotizacionId: 7,
      Nombre: "Monitor 27 IPS",
      Descripcion: "Panel UHD",
      TipoBienServicioId: 8213,
      Tipo: "BIEN",
      TipoNombre: "Bien",
      UnidadMedidaId: 8216,
      UnidadMedida: "UND",
      UnidadMedidaNombre: "Unidad",
      Cantidad: 12.5,
      Activo: true,
    },
  ],
  FormasPago: [
    {
      Id: 1,
      TipoFormaPagoId: 8304,
      TipoFormaPago: "PARCIAL",
      TipoFormaPagoNombre: "Parcial",
      Condicion: "Entrega parcial",
      PorcentajePago: 1,
      Activo: true,
    },
  ],
  ActividadesEconomicas: [
    {
      Id: 1,
      ActividadEconomicaId: 8401,
      Codigo: "6201",
      Nombre: "Desarrollo de software",
      Activo: true,
    },
  ],
  NucleosBasicos: [
    {
      Id: 1,
      NucleoBasicoId: 8402,
      Codigo: "SISTEMAS",
      Nombre: "Ingeniería de sistemas",
      Activo: true,
    },
  ],
  DocumentosRequeridos: [
    {
      Id: 1,
      TipoDocumentoId: 8501,
      TipoDocumento: "RUT",
      TipoDocumentoNombre: "RUT",
      Descripcion: "RUT actualizado",
      Obligatorio: true,
      Activo: true,
    },
  ],
  Documentos: [
    {
      Id: 1,
      DocumentoId: 21,
      Nombre: "Anexo técnico.pdf",
      Enlace: "uuid-21",
      TipoDocumentoId: 8501,
      TipoDocumento: "RUT",
      TipoDocumentoNombre: "RUT",
      FechaCreacion: "2026-12-03 09:00:00",
      UsuarioCreacionId: 100,
      Activo: true,
    },
  ],
  Historial: [
    {
      Id: 1,
      EstadoHistId: 8194,
      EstadoHist: "BORRADOR_COT",
      EstadoHistNombre: "Borrador",
      ResponsableTerceroId: 100,
      ResponsableTerceroNombre: "Ana Creadora",
      Justificacion: "Registro inicial",
      FechaCreacion: "2026-12-01 10:00:00",
      UsuarioCreacionId: 100,
      Activo: true,
    },
    {
      Id: 2,
      EstadoHistId: 8195,
      EstadoHist: "ENVIADA_PROV_COT",
      EstadoHistNombre: "Enviada a proveedores",
      ResponsableTerceroId: 292829,
      ResponsableTerceroNombre: "Ordenador de Prueba",
      Justificacion: "Publicación",
      FechaCreacion: "2026-12-02 11:00:00",
      UsuarioCreacionId: 100,
      Activo: true,
    },
  ],
};

describe("mapearSolicitudDetalleMid", () => {
  it("distingue los identificadores de solicitud y versión y conserva el estado real", () => {
    const salida = mapearSolicitudDetalleMid(detalleCompleto, {
      dependenciasPorId: new Map([
        [10, "Facultad de Ingeniería"],
        [20, "Vicerrectoría Administrativa"],
      ]),
    });

    expect(salida).toMatchObject({
      id: "20",
      solicitudId: 10,
      versionId: 20,
      registroActual: true,
      origenMid: true,
      numeroSolicitud: "SOL-2026-0015",
      vigencia: 2026,
      unidadEjecutora: "Rectoría",
      dependencia: "Facultad de Ingeniería",
      tipoCotizacion: "BIEN",
      estado: "enviada-proveedores",
      estadoCatalogo: { codigo: "ENVIADA_PROV_COT", etiqueta: "Enviada a proveedores" },
      mid: { versionId: 20, solicitudId: 10 },
    });
    expect(salida.general.numeroNecesidad).toBe("412");
    expect(salida.general.justificacionSeleccion).toBe("Justificación persistida");
    expect(salida.general.responsable).toMatchObject({
      nombres: "Ana Creadora",
      unidadEjecutora: "Rectoría",
      ordenadorGasto: "Ordenador de Prueba",
      dependenciaSolicitante: "Facultad de Ingeniería",
      dependenciaDestino: "Vicerrectoría Administrativa",
    });
    expect(salida.general.caracteristicas).toMatchObject({
      apertura: { fecha: "02/03/2026" },
      cierre: { fecha: "23/03/2026" },
      objetivo: "Objetivo persistido",
      requisitos: "Requisitos persistidos",
      criterioSeleccion: "Criterio persistido",
      observaciones: "Observaciones persistidas",
      plazoEjecucion: "45 días",
    });
    expect(salida.general.planAccion.descripcion).toBe("Plan de acción persistido");
  });

  it("mapea ítems, contratación, pagos, segmentación, documentos e historial reales", () => {
    const salida = mapearSolicitudDetalleMid(detalleCompleto);

    expect(salida.items).toEqual([
      {
        id: "501",
        tipo: "bien",
        nombre: "Monitor 27 IPS",
        descripcion: "Panel UHD",
        unidad: "Unidad",
        unidadId: 8216,
        cantidad: 12.5,
      },
    ]);
    expect(salida.contratacion).toMatchObject({
      tipoContrato: "Suministro",
      medioPago: "Transferencia",
      formaPago: "Parcial",
      modalidadSeleccion: "Convocatoria",
    });
    expect(salida.contratacion?.parametros).toEqual([
      { id: "1", condicion: "Entrega parcial", porcentaje: 100 },
    ]);
    expect(salida.proveedores?.segmentacion.actividades[0]).toMatchObject({
      id: "1",
      codigo: "6201",
      descripcion: "Desarrollo de software",
    });
    expect(salida.proveedores?.segmentacion.nucleoSnies).toBe("SISTEMAS");
    expect(salida.proveedores?.requiereIdoneidad).toBe(true);
    expect(salida.documentos?.referencias).toEqual([
      {
        id: "1",
        documentoId: 21,
        nombre: "Anexo técnico.pdf",
        tipo: "RUT",
        fecha: "03/12/2026 09:00 COT",
        autor: "Tercero #100",
      },
    ]);
    expect(salida.documentos?.requeridos[0]).toMatchObject({
      id: "1",
      nombre: "RUT",
      clasificacion: "obligatorio",
      instruccion: "RUT actualizado",
      documentoId: 1,
      tipoDocumentoId: 8501,
    });
    expect(salida.historial?.eventos).toHaveLength(3);
    expect(salida.historial?.eventos[0]).toMatchObject({
      titulo: "Cambio de estado a Enviada a proveedores",
      estadoNuevo: "enviada-proveedores",
      estadoNuevoCatalogo: "ENVIADA_PROV_COT",
      usuario: "Ordenador de Prueba",
    });
    expect(
      salida.historial?.eventos.some((evento) => evento.tipo === "modificacion"),
    ).toBe(true);
    expect(salida.contadores).toEqual({
      items: 1,
      proveedores: 1,
      documentos: 1,
    });
  });

  it("marca como no disponible lo que el MID no entrega sin usar datos mock", () => {
    const salida = mapearSolicitudDetalleMid({
      Id: 20,
      SolicitudId: 10,
      VersionId: 20,
      EstadoId: 8194,
      Estado: "BORRADOR_COT",
      EstadoNombre: "Borrador",
      TipoBienServicioId: null,
      Tipo: null,
      Titulo: "Borrador sin ítems",
      RegistroActual: true,
    });

    expect(salida.estado).toBe("borrador");
    expect(salida.tipoCotizacion).toBe("SIN_CLASIFICAR");
    expect(salida.presupuesto).toBeNull();
    expect(salida.contratacion).toBeNull();
    expect(salida.proveedores).toBeNull();
    expect(salida.documentos).toBeNull();
    expect(salida.items).toEqual([]);
    expect(salida.general.responsable.ordenadorGasto).toBe(SIN_DATO_MID);
    expect(salida.general.caracteristicas.objetivo).toBe(SIN_DATO_MID);
    expect(salida.numeroSolicitud).toBeNull();
  });

  it("traduce estados nuevos y mantiene desconocido en modo seguro", () => {
    const revision = mapearSolicitudDetalleMid({
      ...detalleCompleto,
      EstadoId: 8462,
      Estado: "EN_REVISION_ORD_COT",
      EstadoNombre: "En revisión del ordenador",
    });
    expect(revision.estado).toBe("en-revision-ordenador");
    expect(revision.estadoCatalogo).toEqual({
      codigo: "EN_REVISION_ORD_COT",
      etiqueta: "En revisión del ordenador",
    });

    const observaciones = mapearSolicitudDetalleMid({
      ...detalleCompleto,
      EstadoId: 8465,
      Estado: "OBS_ADJUDICACION_COT",
      EstadoNombre: "Observaciones a la adjudicación",
    });
    expect(observaciones.estado).toBe("observaciones-adjudicacion");

    const desconocido = mapearSolicitudDetalleMid({
      ...detalleCompleto,
      EstadoId: 9999,
      Estado: "ESTADO_FUTURO",
      EstadoNombre: "Estado futuro",
    });
    expect(desconocido.estado).toBe("desconocido");
    expect(desconocido.estadoCatalogo).toEqual({
      codigo: "ESTADO_FUTURO",
      etiqueta: "Estado futuro",
    });
  });
});
