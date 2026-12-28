/**
 * ÚNICA matriz de acciones por rol y estado.
 *
 * Sigue el patrón de `plan_anual_auditoria_mf`: cada rol es una clave y dentro
 * de él se declara qué acciones ve en cada estado. Los roles salen de
 * `environment.ROL`, así que un cambio de literales en el token no obliga a
 * tocar pantallas.
 *
 * Hay dos ejes de estado distintos y por eso dos matrices:
 *
 * - `ACCIONES_SOLICITUD_POR_ROL_Y_ESTADO` — vistas de consulta del área
 *   solicitante (S-01, S-03). Eje: `EstadoSolicitud`.
 * - `ACCIONES_INVITACION_POR_ROL_Y_ESTADO` — bandeja y detalle del proveedor
 *   (P-01, P-02, P-03, P-04). Eje: `EstadoPostulacionProveedor`, porque la
 *   invitación tiene su propio ciclo de vida.
 *
 * Ningún componente importa estas matrices directamente para decidir qué
 * pintar: se consultan a través de `PermisosSolicitudService`, que además
 * aplica las reglas de fecha (cierre, límite de observaciones).
 */

import { environment } from "src/environments/environment";
import {
  AccionComparador,
  AccionDecision,
  AccionDetalleProveedor,
  AccionEstudioMercado,
  AccionInvitacionProveedor,
  AccionModificacion,
  AccionOferente,
  AccionSolicitud,
  AccionSubsanacion,
  AccionValidacion,
  EstadoEstudioMercado,
  EstadoModificacionOrdenador,
  EstadoOferente,
  EstadoPostulacionProveedor,
  EstadoSolicitud,
  EstadoValidacionOrdenador,
  ESTADOS_SOLICITUD_LISTA,
} from "./estados-solicitud.const";
import { Rol, ROLES_DISPONIBLES } from "./roles.const";

/** Matriz genérica: rol → estado → acciones. */
export type AccionesPorRolYEstado<
  E extends string,
  A extends string,
> = Readonly<Partial<Record<Rol, Partial<Record<E, readonly A[]>>>>>;

export type AccionesSolicitudPorRolYEstado = AccionesPorRolYEstado<
  EstadoSolicitud,
  AccionSolicitud
>;

export type AccionesInvitacionPorRolYEstado = AccionesPorRolYEstado<
  EstadoPostulacionProveedor,
  AccionInvitacionProveedor
>;

export type AccionesOferentePorRolYEstado = AccionesPorRolYEstado<
  EstadoOferente,
  AccionOferente
>;

export type AccionesComparadorPorRolYEstado = AccionesPorRolYEstado<
  EstadoSolicitud,
  AccionComparador
>;

export type AccionesDetalleProveedorPorRolYEstado = AccionesPorRolYEstado<
  EstadoSolicitud,
  AccionDetalleProveedor
>;

export type AccionesDecisionPorRolYEstado = AccionesPorRolYEstado<
  EstadoSolicitud,
  AccionDecision
>;

export type AccionesSubsanacionPorRolYEstado = AccionesPorRolYEstado<
  EstadoSolicitud,
  AccionSubsanacion
>;

export type AccionesEstudioMercadoPorRolYEstado = AccionesPorRolYEstado<
  EstadoEstudioMercado,
  AccionEstudioMercado
>;

export type AccionesValidacionPorRolYEstado = AccionesPorRolYEstado<
  EstadoValidacionOrdenador,
  AccionValidacion
>;

export type AccionesModificacionPorRolYEstado = AccionesPorRolYEstado<
  EstadoModificacionOrdenador,
  AccionModificacion
>;

/**
 * Forma laxa que consume `RolService.mostrarAcciones` para decidir si la
 * columna de acciones tiene algo que ofrecer a los roles del usuario.
 */
export type MatrizAccionesPorRol = Readonly<
  Partial<Record<string, Partial<Record<string, readonly string[]>>>>
>;

/* ─────────────────── Área solicitante (JD y OG) ─────────────────── */

/**
 * Acciones base del área solicitante.
 *
 * Hoy la comparten `JEFE_DEPENDENCIA` y `ORDENADOR_DEL_GASTO`: ambos crean,
 * editan y cancelan solicitudes. El OG añade encima sus acciones exclusivas
 * (O-01 a O-04) cuando esas pantallas existan.
 *
 * `formular-observacion` no aparece aquí: es acción del proveedor y vive en
 * `ACCIONES_INVITACION_POR_ROL_Y_ESTADO`.
 */
const ACCIONES_SOLICITANTE: Partial<
  Record<EstadoSolicitud, readonly AccionSolicitud[]>
> = {
  // Máquina de estados del 16/12/2026: solo se cancela en borrador. Desierta
  // no es una acción de ningún rol: la hace un job.
  borrador: ["ver-detalle", "modificar", "cancelar"],
  "enviada-proveedores": ["ver-detalle", "modificar", "foro", "oferentes"],
  "modificando-solicitud": ["ver-detalle", "modificar", "foro", "oferentes"],
  "en-revision-ordenador": ["ver-detalle", "foro", "oferentes"],
  "modificacion-rechazada": ["ver-detalle", "modificar", "foro", "oferentes"],
  "enviada-con-modificaciones": [
    "ver-detalle",
    "modificar",
    "foro",
    "oferentes",
  ],
  "en-evaluacion": ["ver-detalle", "foro", "oferentes"],
  "aprobacion-ordenador": ["ver-detalle", "foro", "oferentes"],
  adjudicada: ["ver-detalle", "foro", "oferentes"],
  "observaciones-adjudicacion": ["ver-detalle", "foro", "oferentes"],
  // El foro se cierra con el cierre definitivo de la solicitud.
  "adjudicacion-confirmada": ["ver-detalle", "oferentes"],
  desierta: ["ver-detalle"],
  cancelada: ["ver-detalle"],
  desconocido: ["ver-detalle"],
};

export const ACCIONES_SOLICITUD_POR_ROL_Y_ESTADO: AccionesSolicitudPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_SOLICITANTE,

    [environment.ROL.ORDENADOR_DEL_GASTO]: {
      ...ACCIONES_SOLICITANTE,
      /*
       * Punto de extensión de las acciones exclusivas del OG (O-01 a O-04):
       * aceptar/rechazar modificaciones y aprobar/rechazar la cotización
       * enviada a validación con proveedor seleccionado. Se agregan aquí
       * cuando existan las pantallas y sus rutas; ejemplo:
       *
       *   "aprobacion-ordenador": [
       *     ...(ACCIONES_SOLICITANTE["aprobacion-ordenador"] ?? []),
       *     "validar",
       *   ],
       */
    },

    [environment.ROL.PROVEEDOR]: {
      // El proveedor entra por su propio módulo; aquí solo puede consultar.
      borrador: ["ver-detalle"],
      "enviada-proveedores": ["ver-detalle"],
      "modificando-solicitud": ["ver-detalle"],
      "en-revision-ordenador": ["ver-detalle"],
      "modificacion-rechazada": ["ver-detalle"],
      "enviada-con-modificaciones": ["ver-detalle"],
      "en-evaluacion": ["ver-detalle"],
      "aprobacion-ordenador": ["ver-detalle"],
      adjudicada: ["ver-detalle"],
      "observaciones-adjudicacion": ["ver-detalle"],
      "adjudicacion-confirmada": ["ver-detalle"],
      desierta: ["ver-detalle"],
      cancelada: ["ver-detalle"],
      desconocido: ["ver-detalle"],
    },
  };

/* ───────────────────── Área proveedor (P-01 a P-04) ───────────────────── */

export const ACCIONES_INVITACION_POR_ROL_Y_ESTADO: AccionesInvitacionPorRolYEstado =
  {
    [environment.ROL.PROVEEDOR]: {
      aplicando: [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "formular-observacion",
        "responder",
        "descargar-anexo",
      ],
      vencida: [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "descargar-anexo",
      ],
      "oferta-enviada": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "subsanar",
        "observar",
        "formular-observacion",
        "descargar-anexo",
      ],
      "pendiente-ajuste": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "subsanar",
        "observar",
        "formular-observacion",
        "actualizar",
        "descargar-anexo",
      ],
      "ajuste-confirmado": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "subsanar",
        "observar",
        "formular-observacion",
        "descargar-anexo",
      ],
      "en-evaluacion": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "subsanar",
        "observar",
        "descargar-anexo",
      ],
      "no-adjudicada": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "formular-observacion",
        "descargar-anexo",
      ],
      adjudicada: [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "formular-observacion",
        "descargar-anexo",
      ],
      "no-adjudicada-confirmada": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "descargar-anexo",
      ],
      "adjudicada-confirmada": [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "ver-resultado",
        "observar",
        "descargar-anexo",
      ],
      desconocido: [
        "ver-detalle-proveedor",
        "ver-mi-cotizacion",
        "observar",
        "descargar-anexo",
      ],
    },
  };

/* ───────────────────── Tablero de oferentes (S-07) ───────────────────── */

/**
 * Acciones base de una fila del tablero.
 *
 * La matriz solo expresa qué acciones corresponden al estado del oferente; las
 * reglas adicionales (existencia de observaciones, respuesta radicada y cierre
 * del periodo) las aplica `PermisosSolicitudService`, no las plantillas.
 *
 * El punto de extensión del OG son las acciones de selección/validación de
 * S-11, que se agregarán aquí cuando exista esa pantalla.
 */
const ACCIONES_OFERENTE_BASE: Partial<
  Record<EstadoOferente, readonly AccionOferente[]>
> = {
  cotizo: [
    "ver-oferente",
    "ver-observaciones",
    "ver-cotizacion",
    "ver-respuesta",
    "continuar-decision",
  ],
  modifico: [
    "ver-oferente",
    "ver-observaciones",
    "ver-cotizacion",
    "ver-respuesta",
    "continuar-decision",
  ],
  observo: ["ver-oferente", "ver-observaciones"],
  notificado: ["ver-oferente"],
  "sin-respuesta": ["ver-oferente"],
  "pendiente-ajuste": ["ver-oferente", "ver-observaciones"],
};

export const ACCIONES_OFERENTE_POR_ROL_Y_ESTADO: AccionesOferentePorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_OFERENTE_BASE,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_OFERENTE_BASE,
  };

/* ───────────────── Comparador de cotizaciones (S-09) ──────────────────── */

/**
 * Acciones del comparador.
 *
 * El comparador es de solo lectura: la selección del proveedor se hace al
 * enviarlo a validación desde S-07. Aquí solo se consulta y se exporta.
 */
const ACCIONES_COMPARADOR_BASE: Partial<
  Record<EstadoSolicitud, readonly AccionComparador[]>
> = {
  "enviada-proveedores": ["ver-oferta", "exportar"],
  "modificando-solicitud": ["ver-oferta", "exportar"],
  "en-revision-ordenador": ["ver-oferta", "exportar"],
  "modificacion-rechazada": ["ver-oferta", "exportar"],
  "enviada-con-modificaciones": ["ver-oferta", "exportar"],
  "en-evaluacion": ["ver-oferta", "exportar"],
  "aprobacion-ordenador": ["ver-oferta", "exportar"],
  adjudicada: ["ver-oferta", "exportar"],
  "observaciones-adjudicacion": ["ver-oferta", "exportar"],
  "adjudicacion-confirmada": ["ver-oferta", "exportar"],
  desierta: ["ver-oferta", "exportar"],
};

export const ACCIONES_COMPARADOR_POR_ROL_Y_ESTADO: AccionesComparadorPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_COMPARADOR_BASE,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_COMPARADOR_BASE,
  };

/* ────────────────── Detalle del proveedor y su oferta (S-10) ──────────── */

/**
 * Acciones con efecto del detalle del proveedor.
 *
 * La pantalla es de solo consulta; la única acción es enviar la oferta a
 * validación desde la cabecera. La selección ya no se hace con preselección.
 */
const ACCIONES_DETALLE_PROVEEDOR_BASE: Partial<
  Record<EstadoSolicitud, readonly AccionDetalleProveedor[]>
> = {
  "enviada-proveedores": ["continuar-decision"],
  "modificando-solicitud": ["continuar-decision"],
  "modificacion-rechazada": ["continuar-decision"],
  "enviada-con-modificaciones": ["continuar-decision"],
  "en-evaluacion": ["continuar-decision"],
  desierta: ["continuar-decision"],
};

export const ACCIONES_DETALLE_PROVEEDOR_POR_ROL_Y_ESTADO: AccionesDetalleProveedorPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_DETALLE_PROVEEDOR_BASE,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_DETALLE_PROVEEDOR_BASE,
  };

/* ─────────────────── Decisión y envío a validación (S-11) ─────────────────── */

/**
 * Acciones del trámite de decisión.
 *
 * S-11 solo registra el envío a validación: lo pueden hacer el Jefe de
 * Dependencia y el Ordenador del Gasto. La validación final (aprobar o
 * rechazar) no vive aquí: corresponde a las vistas exclusivas del OG
 * (O-01 a O-04), que se implementarán después.
 *
 * `desierta` aparece para permitir el reenvío después de un rechazo. La regla
 * fina (solo si hay una decisión rechazada y el proveedor es distinto del
 * rechazado) la aplica `PermisosSolicitudService` y el servicio.
 */
const ACCIONES_DECISION_ENVIO: Partial<
  Record<EstadoSolicitud, readonly AccionDecision[]>
> = {
  "enviada-proveedores": ["enviar-a-validacion"],
  "modificando-solicitud": ["enviar-a-validacion"],
  "modificacion-rechazada": ["enviar-a-validacion"],
  "enviada-con-modificaciones": ["enviar-a-validacion"],
  "en-evaluacion": ["enviar-a-validacion"],
  desierta: ["enviar-a-validacion"],
};

export const ACCIONES_DECISION_POR_ROL_Y_ESTADO: AccionesDecisionPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_DECISION_ENVIO,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_DECISION_ENVIO,
  };

/* ───────────────────── Subsanación documental (S-12) ───────────────────── */

/**
 * Acciones del periodo de subsanación.
 *
 * Solo se configura cuando la solicitud está en `en-evaluacion`: antes de esa
 * etapa todavía hay proveedores que no han cargado documentos y la subsanación
 * no tendría sentido. En las etapas posteriores solo se conserva el historial.
 */
const ACCIONES_SUBSANACION_BASE: Partial<
  Record<EstadoSolicitud, readonly AccionSubsanacion[]>
> = {
  "en-evaluacion": ["configurar", "ver-historial"],
  "en-revision-ordenador": ["ver-historial"],
  "aprobacion-ordenador": ["ver-historial"],
  adjudicada: ["ver-historial"],
  "observaciones-adjudicacion": ["ver-historial"],
  "adjudicacion-confirmada": ["ver-historial"],
  desierta: ["ver-historial"],
};

export const ACCIONES_SUBSANACION_POR_ROL_Y_ESTADO: AccionesSubsanacionPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_SUBSANACION_BASE,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_SUBSANACION_BASE,
  };

/* ────────────────────── Estudios de mercado (S-13) ────────────────────── */

/**
 * Acciones del estudio de mercado.
 *
 * El ciclo es propio y no depende de `EstadoSolicitud`. El borrador se puede
 * continuar y descartar; con invitaciones cursadas solo se consulta, se
 * invitan más proveedores y se exporta. La aprobación final no vive en esta
 * entrega: `aprobado` solo aparece en los datos semilla.
 */
const ACCIONES_ESTUDIO_MERCADO_BASE: Partial<
  Record<EstadoEstudioMercado, readonly AccionEstudioMercado[]>
> = {
  borrador: ["ver-detalle", "editar", "invitar-proveedores", "descartar"],
  "en-recepcion": ["ver-detalle", "invitar-proveedores", "exportar"],
  cerrado: ["ver-detalle", "exportar"],
  aprobado: ["ver-detalle", "exportar"],
  descartado: ["ver-detalle"],
};

export const ACCIONES_ESTUDIO_MERCADO_POR_ROL_Y_ESTADO: AccionesEstudioMercadoPorRolYEstado =
  {
    [environment.ROL.JEFE_DEPENDENCIA]: ACCIONES_ESTUDIO_MERCADO_BASE,
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_ESTUDIO_MERCADO_BASE,
  };


/* ─────────────── Validación del Ordenador del Gasto (O-01) ─────────────── */

/**
 * Acciones de una fila de la bandeja de validación (O-01).
 *
 * El eje es el acto de validación, no el estado del expediente ni el de la
 * postulación. RN-35 se expresa no ofreciendo `validar` en los estados ya
 * decididos: la vista no decide nada por estado ni por rol.
 */
const ACCIONES_VALIDACION_OG: Partial<
  Record<EstadoValidacionOrdenador, readonly AccionValidacion[]>
> = {
  "por-validar": ["ver-proceso", "ver-resultado", "validar"],
  "validada-aprobada": ["ver-proceso", "ver-resultado"],
  "validada-rechazada": ["ver-proceso", "ver-resultado"],
};

export const ACCIONES_VALIDACION_POR_ROL_Y_ESTADO: AccionesValidacionPorRolYEstado =
  {
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_VALIDACION_OG,
  };

/* ─────────── Modificaciones por aprobar (O-04) ─────────── */

/**
 * Acciones de una fila de modificaciones por aprobar.
 *
 * RN-32: solo el Ordenador del Gasto. RN-35 (una sola respuesta) se expresa no
 * ofreciendo `decidir` en los estados ya resueltos: la vista no decide por
 * estado ni por rol, solo consulta la matriz.
 */
const ACCIONES_MODIFICACION_OG: Partial<
  Record<EstadoModificacionOrdenador, readonly AccionModificacion[]>
> = {
  "por-aprobar": ["ver-proceso", "decidir"],
  aprobada: ["ver-proceso", "ver-resolucion"],
  rechazada: ["ver-proceso", "ver-resolucion"],
};

export const ACCIONES_MODIFICACION_POR_ROL_Y_ESTADO: AccionesModificacionPorRolYEstado =
  {
    [environment.ROL.ORDENADOR_DEL_GASTO]: ACCIONES_MODIFICACION_OG,
  };


/* ─────────────────────────────── Helpers ─────────────────────────────── */

/**
 * Acciones que el usuario ve en un estado, uniendo todos sus roles.
 *
 * Un usuario puede tener varios roles a la vez: se acumulan sin duplicados.
 */
export function accionesSolicitudPorRoles(
  roles: readonly Rol[],
  estado: EstadoSolicitud,
): readonly AccionSolicitud[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_SOLICITUD_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones de un oferente en un estado, uniendo todos los roles del usuario. */
export function accionesOferentePorRoles(
  roles: readonly Rol[],
  estado: EstadoOferente,
): readonly AccionOferente[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_OFERENTE_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones del comparador en un estado, uniendo todos los roles. */
export function accionesComparadorPorRoles(
  roles: readonly Rol[],
  estado: EstadoSolicitud,
): readonly AccionComparador[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_COMPARADOR_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones del detalle del proveedor en un estado, uniendo todos los roles. */
export function accionesDetalleProveedorPorRoles(
  roles: readonly Rol[],
  estado: EstadoSolicitud,
): readonly AccionDetalleProveedor[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_DETALLE_PROVEEDOR_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones del trámite de decisión en un estado, uniendo todos los roles. */
export function accionesDecisionPorRoles(
  roles: readonly Rol[],
  estado: EstadoSolicitud,
): readonly AccionDecision[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_DECISION_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones de subsanación en un estado, uniendo todos los roles. */
export function accionesSubsanacionPorRoles(
  roles: readonly Rol[],
  estado: EstadoSolicitud,
): readonly AccionSubsanacion[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_SUBSANACION_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones de un estudio de mercado en un estado, uniendo todos los roles. */
export function accionesEstudioPorRoles(
  roles: readonly Rol[],
  estado: EstadoEstudioMercado,
): readonly AccionEstudioMercado[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_ESTUDIO_MERCADO_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones de validación en un estado, uniendo todos los roles del usuario. */
export function accionesValidacionPorRoles(
  roles: readonly Rol[],
  estado: EstadoValidacionOrdenador,
): readonly AccionValidacion[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_VALIDACION_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/** Acciones de una modificación en un estado, uniendo todos los roles. */
export function accionesModificacionPorRoles(
  roles: readonly Rol[],
  estado: EstadoModificacionOrdenador,
): readonly AccionModificacion[] {
  const acciones = roles.flatMap(
    (rol) => ACCIONES_MODIFICACION_POR_ROL_Y_ESTADO[rol]?.[estado] ?? [],
  );
  return Array.from(new Set(acciones));
}

/**
 * Acciones por estado del área solicitante, sin mirar el rol.
 *
 * Se deriva de la matriz de roles para no mantener dos fuentes: la usan los
 * guards de la capa de datos (`cancelar`, `foro`), que razonan sobre el estado
 * y no sobre quién está mirando.
 */
export const ACCIONES_SOLICITUD_POR_ESTADO: Readonly<
  Record<EstadoSolicitud, readonly AccionSolicitud[]>
> = ESTADOS_SOLICITUD_LISTA.reduce(
  (acumulado, estado) => {
    acumulado[estado] = accionesSolicitudPorRoles(
      ROLES_DISPONIBLES,
      estado,
    );
    return acumulado;
  },
  {} as Record<EstadoSolicitud, readonly AccionSolicitud[]>,
);

/**
 * Acciones del trámite de decisión por estado, sin mirar el rol.
 *
 * La usa la capa de datos (`registrarEnvioDecision`) para validar que el estado
 * permite el envío. La pantalla sigue consultando la matriz por rol a través de
 * `PermisosSolicitudService`.
 */
export const ACCIONES_DECISION_POR_ESTADO: Readonly<
  Record<EstadoSolicitud, readonly AccionDecision[]>
> = ESTADOS_SOLICITUD_LISTA.reduce(
  (acumulado, estado) => {
    acumulado[estado] = accionesDecisionPorRoles(ROLES_DISPONIBLES, estado);
    return acumulado;
  },
  {} as Record<EstadoSolicitud, readonly AccionDecision[]>,
);
