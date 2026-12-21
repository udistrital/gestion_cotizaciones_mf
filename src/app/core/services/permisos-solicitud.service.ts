import { Injectable, inject } from "@angular/core";
import { RolService } from "./rol.service";
import {
  ACCIONES_COMPARADOR,
  ACCIONES_DECISION,
  ACCIONES_DETALLE_PROVEEDOR,
  ACCIONES_ESTUDIO_MERCADO,
  ACCIONES_INVITACION_PROVEEDOR,
  ACCIONES_MODIFICACION,
  ACCIONES_OFERENTE,
  ACCIONES_SOLICITUD,
  ACCIONES_SUBSANACION,
  ACCIONES_VALIDACION,
  AccionComparador,
  AccionComparadorMeta,
  AccionDecision,
  AccionDecisionMeta,
  AccionDetalleProveedor,
  AccionDetalleProveedorMeta,
  AccionEstudioMercado,
  AccionEstudioMercadoMeta,
  AccionInvitacionProveedor,
  AccionModificacion,
  AccionModificacionMeta,
  AccionOferente,
  AccionSolicitud,
  AccionSolicitudMeta,
  AccionSubsanacion,
  AccionSubsanacionMeta,
  AccionValidacion,
  AccionValidacionMeta,
  ESTADOS_ACTUALIZACION_RESPUESTA,
  ESTADOS_SOLICITUD,
  EstadoActualizacionRespuesta,
  EstadoEstudioMercado,
  EstadoSolicitud,
  MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION,
  MATRIZ_SOLICITUD_PERMITE_RESPUESTA,
} from "../constants/estados-solicitud.const";
import {
  ACCIONES_INVITACION_POR_ROL_Y_ESTADO,
  accionesComparadorPorRoles,
  accionesDecisionPorRoles,
  accionesDetalleProveedorPorRoles,
  accionesEstudioPorRoles,
  accionesModificacionPorRoles,
  accionesOferentePorRoles,
  accionesSolicitudPorRoles,
  accionesSubsanacionPorRoles,
  accionesValidacionPorRoles,
} from "../constants/acciones-por-rol-y-estado.const";
import type {
  DecisionSolicitud,
} from "src/app/modules/cotizaciones/models/decision.model";
import { decisionDeProveedor } from "src/app/modules/cotizaciones/models/decision.model";
import type {
  InvitacionProveedor,
} from "src/app/modules/cotizaciones/models/invitacion-proveedor.model";
import type { OferenteTablero } from "src/app/modules/cotizaciones/models/oferente.model";
import type { Subsanacion } from "src/app/modules/cotizaciones/models/subsanacion.model";
import { estadoSubsanacion } from "src/app/modules/cotizaciones/models/subsanacion.model";
import { radicacionSubsanacion } from "src/app/modules/cotizaciones/models/subsanacion-proveedor.model";
import {
  cierreSolicitudVencido,
  solicitudCerrada,
} from "src/app/modules/cotizaciones/models/solicitud.model";
import type { Solicitud } from "src/app/modules/cotizaciones/models/solicitud.model";
import {
  estadoValidacion,
} from "src/app/modules/cotizaciones/models/validacion-ordenador.model";
import type {
  SolicitudValidacionOrdenador,
} from "src/app/modules/cotizaciones/models/validacion-ordenador.model";
import type {
  ModificacionOrdenador,
} from "src/app/modules/cotizaciones/models/modificacion-ordenador.model";
import {
  ROLES_SOLICITANTE,
  ROL_ORDENADOR_DEL_GASTO,
  ROL_PROVEEDOR,
} from "../constants/roles.const";

/** Contrato mínimo que la capa de datos debe garantizar para evaluar permisos. */
export interface SolicitudPermisable {
  readonly estado: EstadoSolicitud;
  /** Envío a validación y, si existe, decisión final del OG. */
  readonly decision?: DecisionSolicitud;
  /** Decisiones anteriores de reenvíos tras un rechazo. */
  readonly historialDecisiones?: readonly DecisionSolicitud[];
}

export type InvitacionPermisable = Pick<
  InvitacionProveedor,
  "estado" | "adendaPublicada" | "respuestaVigente"
>;
type SolicitudForoPermisable = Pick<
  Solicitud,
  "estado" | "cierre" | "fechaLimiteObservaciones"
>;
/** Solicitud con los datos que necesitan los permisos de S-11. */
export type SolicitudDecisionPermisable = Pick<
  Solicitud,
  "estado" | "cierre" | "decision" | "historialDecisiones"
>;

/** Solicitud con los datos que necesitan los permisos de S-12. */
export interface SolicitudSubsanacionPermisable {
  readonly estado: EstadoSolicitud;
  readonly cierre: string | null;
  readonly decision?: DecisionSolicitud;
  readonly subsanacion?: Subsanacion | null;
}

/** Estudio de mercado con los datos que necesitan los permisos de S-13. */
export interface EstudioPermisable {
  readonly estado: EstadoEstudioMercado;
}

@Injectable({ providedIn: "root" })
export class PermisosSolicitudService {
  private readonly rol = inject(RolService);

  /**
   * Acciones que el menú de la fila debe mostrar para esa solicitud.
   *
   * Se resuelven con la matriz rol+estado: si el usuario tiene varios roles se
   * acumulan (sin duplicados) y sin roles conocidos no se ofrece ninguna.
   */
  accionesPermitidas(
    solicitud: SolicitudPermisable,
  ): readonly AccionSolicitud[] {
    if (!this.rol.estaCargado()) {
      return [];
    }
    return accionesSolicitudPorRoles(this.rol.roles(), solicitud.estado);
  }

  /** true si la acción está permitida en el estado de la solicitud. */
  puede(accion: AccionSolicitud, solicitud: SolicitudPermisable): boolean {
    return this.accionesPermitidas(solicitud).includes(accion);
  }

  /** Texto visible de un estado (para `aria-label` y textos de apoyo). */
  etiquetaEstado(estado: EstadoSolicitud): string {
    return ESTADOS_SOLICITUD[estado]?.etiqueta ?? estado;
  }

  /**
   * Etiqueta contextual de una acción.
   *
   * S-04 necesita distinguir "Modificar" (borrador) de "Solicitar
   * modificación" (solicitud ya enviada) sin duplicar esa regla en las
   * pantallas.
   */
  etiquetaAccion(
    accion: AccionSolicitud,
    solicitud: SolicitudPermisable,
  ): string {
    const meta = ACCIONES_SOLICITUD[accion];
    return meta.etiquetaPorEstado?.[solicitud.estado] ?? meta.etiqueta;
  }

  /**
   * Ruta contextual de una acción.
   *
   * Devuelve la plantilla con `:id` para que la pantalla sustituya el
   * identificador; `null` cuando la acción todavía no tiene destino.
   */
  rutaAccion(
    accion: AccionSolicitud,
    solicitud: SolicitudPermisable,
  ): string | null {
    const meta: AccionSolicitudMeta = ACCIONES_SOLICITUD[accion];
    return meta.rutaPorEstado?.[solicitud.estado] ?? meta.ruta;
  }

  /* ───────────────────── Estudios de mercado (S-13) ───────────────────── */

  /**
   * Acciones que el menú de la fila ofrece para un estudio de mercado.
   *
   * Usa la matriz rol+estado propia del estudio; no reutiliza la matriz de
   * solicitudes porque el ciclo de vida es distinto.
   */
  accionesEstudioPermitidas(
    estudio: EstudioPermisable,
  ): readonly AccionEstudioMercado[] {
    if (!this.rol.estaCargado()) {
      return [];
    }
    return accionesEstudioPorRoles(this.rol.roles(), estudio.estado);
  }

  /** true si el usuario puede crear estudios de mercado. */
  puedeCrearEstudio(): boolean {
    return this.rol.permisoCreacion(ROLES_SOLICITANTE);
  }

  /** Etiqueta visible de una acción del estudio. */
  etiquetaAccionEstudio(accion: AccionEstudioMercado): string {
    return ACCIONES_ESTUDIO_MERCADO[accion].etiqueta;
  }

  /** Ruta plantilla de una acción del estudio; `null` si la maneja la página. */
  rutaAccionEstudio(accion: AccionEstudioMercado): string | null {
    const meta: AccionEstudioMercadoMeta = ACCIONES_ESTUDIO_MERCADO[accion];
    return meta.ruta;
  }

  /** true si la acción del estudio es destructiva. */
  esPeligroEstudio(accion: AccionEstudioMercado): boolean {
    return ACCIONES_ESTUDIO_MERCADO[accion].peligro === true;
  }

  /* ───────────────────── Tablero de oferentes (S-07) ───────────────────── */

  /**
   * true si el usuario puede abrir el tablero de oferentes.
   *
   * Combina el rol (JD/OG) con la matriz de estados de la solicitud; el estado
   * de presentación de cada oferente se evalúa después.
   */
  puedeAccederTableroOferentes(solicitud: SolicitudPermisable): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      this.puede("oferentes", solicitud)
    );
  }

  /**
   * RN-29: las respuestas y cotizaciones solo se consultan cuando terminó el
   * periodo de cotización.
   */
  puedeVerOfertas(solicitud: Pick<Solicitud, "cierre">): boolean {
    return cierreSolicitudVencido(solicitud.cierre);
  }

  /**
   * Acciones disponibles para una fila del tablero.
   *
   * La matriz rol+estado decide la base; aquí se aplican las reglas que
   * dependen de los datos (observaciones, respuesta radicada), del cierre y de
   * la decisión. `continuar-decision` aparece en todas las ofertas mientras no
   * haya una decisión vigente (o la vigente esté rechazada y el proveedor no
   * sea el rechazado). `ver-respuesta` solo se muestra para proveedores que
   * tengan una respuesta del Ordenador del Gasto, actual o histórica.
   */
  accionesOferentePermitidas(
    oferente: OferenteTablero,
    solicitud: Pick<
      Solicitud,
      "estado" | "cierre" | "decision" | "historialDecisiones"
    >,
  ): readonly AccionOferente[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    ) {
      return [];
    }

    const verOfertas = this.puedeVerOfertas(solicitud);
    return accionesOferentePorRoles(this.rol.roles(), oferente.estado).filter(
      (accion) => {
        if (accion === "ver-oferente") {
          return true;
        }
        if (accion === "continuar-decision") {
          return this.puedeEnviarAValidacion(
            solicitud,
            oferente.proveedor.id,
          );
        }
        if (accion === "ver-respuesta") {
          return (
            !!decisionDeProveedor(solicitud, oferente.proveedor.id) &&
            verOfertas
          );
        }
        if (accion === "ver-observaciones") {
          return oferente.observaciones > 0 && this.puede("foro", solicitud);
        }
        // ver-cotizacion
        return !!oferente.respuesta && verOfertas;
      },
    );
  }

  /** Texto visible de una acción de oferente. */
  etiquetaAccionOferente(accion: AccionOferente): string {
    return ACCIONES_OFERENTE[accion].etiqueta;
  }

  /**
   * Comandos de navegación de una acción de oferente.
   *
   * No resuelve los `queryParams` (por ejemplo el proveedor del foro): eso lo
   * decide la pantalla que conoce el contexto de la fila.
   */
  rutaAccionOferente(
    accion: AccionOferente,
    oferente: OferenteTablero,
  ): readonly string[] {
    return ACCIONES_OFERENTE[accion].ruta
      .split("/")
      .map((segmento) => {
        if (segmento === ":id") {
          return oferente.invitacion.solicitudId;
        }
        if (segmento === ":proveedorId") {
          return oferente.proveedor.id;
        }
        return segmento;
      });
  }

  /* ───────────────── Decisión y envío a validación (S-11) ───────────────── */

  /**
   * true si el usuario pertenece a los roles que pueden abrir S-11.
   *
   * S-11 es la vista de envío a validación: la comparten JD y OG. La validación
   * final (aprobar/rechazar) vive en las vistas exclusivas del OG (O-01 a O-04)
   * y no se ofrece aquí. Los estados y la decisión se evalúan por separado.
   */
  puedeAccederDecision(): boolean {
    return (
      this.rol.estaCargado() && this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    );
  }

  /** Acciones del trámite de decisión según los roles y el estado. */
  accionesDecisionPermitidas(
    solicitud: SolicitudPermisable,
  ): readonly AccionDecision[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    ) {
      return [];
    }
    return accionesDecisionPorRoles(this.rol.roles(), solicitud.estado);
  }

  /**
   * true si la oferta puede enviarse a validación.
   *
   * Exige que el cierre haya vencido (RN-29) y que la matriz permita la acción.
   * Si ya existe una decisión, solo se permite reenviar cuando la vigente fue
   * rechazada y el proveedor es distinto del rechazado. Una solicitud `desierta`
   * sin decisión registrada (fila antigua) no habilita el envío.
   */
  puedeEnviarAValidacion(
    solicitud: SolicitudDecisionPermisable,
    proveedorId?: string,
  ): boolean {
    const decision = solicitud.decision;
    const decisionProveedor = proveedorId
      ? decisionDeProveedor(solicitud, proveedorId)
      : decision;
    const reenvio = decision?.fase === "rechazada";

    // Ningún proveedor rechazado (ni el vigente ni uno histórico) puede
    // volver a enviarse.
    if (decisionProveedor?.fase === "rechazada") {
      return false;
    }
    if (decision && !reenvio) {
      return false;
    }
    if (solicitud.estado === "desierta" && !reenvio) {
      return false;
    }

    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      this.puedeVerOfertas(solicitud) &&
      this.accionesDecisionPermitidas(solicitud).includes(
        "enviar-a-validacion",
      )
    );
  }

  /** true si ya existe un envío o un resultado consultable. */
  puedeVerDecision(
    solicitud: Pick<Solicitud, "estado" | "decision">,
  ): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      (!!solicitud.decision ||
        solicitud.estado === "adjudicada" ||
        solicitud.estado === "observaciones-adjudicacion" ||
        solicitud.estado === "adjudicacion-confirmada" ||
        solicitud.estado === "desierta")
    );
  }

  /** Texto visible de una acción del trámite de decisión. */
  etiquetaAccionDecision(accion: AccionDecision): string {
    const meta: AccionDecisionMeta = ACCIONES_DECISION[accion];
    return meta.etiqueta;
  }

  /* ───────────── Validación del Ordenador del Gasto (O-01) ───────────── */

  /**
   * RN-32: solo el Ordenador del Gasto entra al submódulo de validaciones.
   *
   * Es la única regla de rol de O-02. La asignación concreta de cada solicitud
   * (RN-02) la resuelve la capa de datos, no la plantilla.
   */
  puedeAccederValidaciones(): boolean {
    return (
      this.rol.estaCargado() && this.rol.tieneRol(ROL_ORDENADOR_DEL_GASTO)
    );
  }

  /**
   * Acciones que ofrece una fila de la bandeja de validación.
   *
   * RN-32: solo el Ordenador del Gasto las ve. El estado y las acciones salen
   * de la matriz de validación; la plantilla no decide por rol ni por estado.
   */
  accionesValidacionPermitidas(
    fila: SolicitudValidacionOrdenador,
  ): readonly AccionValidacion[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneRol(ROL_ORDENADOR_DEL_GASTO)
    ) {
      return [];
    }
    return accionesValidacionPorRoles(this.rol.roles(), estadoValidacion(fila));
  }

  /**
   * true si la fila puede validarse ahora.
   *
   * La matriz ya excluye los estados decididos (RN-35); aquí solo se añade la
   * regla temporal de RN-29 para no habilitar el acto antes del cierre.
   */
  puedeValidarCotizacion(fila: SolicitudValidacionOrdenador): boolean {
    return (
      this.accionesValidacionPermitidas(fila).includes("validar") &&
      this.puedeVerOfertas(fila.solicitud)
    );
  }

  /** Texto visible de una acción de validación. */
  etiquetaAccionValidacion(accion: AccionValidacion): string {
    return ACCIONES_VALIDACION[accion].etiqueta;
  }

  /** Comandos de navegación de una acción de validación. */
  rutaAccionValidacion(
    accion: AccionValidacion,
    fila: SolicitudValidacionOrdenador,
  ): readonly string[] | null {
    const meta: AccionValidacionMeta = ACCIONES_VALIDACION[accion];
    if (!meta.ruta) {
      return null;
    }
    return meta.ruta
      .split("/")
      .map((segmento) =>
        segmento === ":id" ? fila.solicitud.id : segmento,
      );
  }

  /* ─────────── Modificaciones por aprobar (O-04) ─────────── */

  /**
   * RN-32: solo el Ordenador del Gasto entra a modificaciones por aprobar.
   *
   * La asignación concreta de cada modificación (RN-02) la resuelve la capa de
   * datos, no la plantilla.
   */
  puedeAccederModificaciones(): boolean {
    return (
      this.rol.estaCargado() && this.rol.tieneRol(ROL_ORDENADOR_DEL_GASTO)
    );
  }

  /**
   * Acciones que ofrece una fila de modificaciones.
   *
   * El estado y las acciones salen de la matriz de modificaciones; la plantilla
   * no decide por rol ni por estado.
   */
  accionesModificacionPermitidas(
    fila: ModificacionOrdenador,
  ): readonly AccionModificacion[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneRol(ROL_ORDENADOR_DEL_GASTO)
    ) {
      return [];
    }
    return accionesModificacionPorRoles(this.rol.roles(), fila.estado);
  }

  /** true si la modificación puede decidirse ahora (RN-35). */
  puedeDecidirModificacion(fila: ModificacionOrdenador): boolean {
    return this.accionesModificacionPermitidas(fila).includes("decidir");
  }

  /** Texto visible de una acción de modificación. */
  etiquetaAccionModificacion(accion: AccionModificacion): string {
    return ACCIONES_MODIFICACION[accion].etiqueta;
  }

  /** Comandos de navegación de una acción de modificación. */
  rutaAccionModificacion(
    accion: AccionModificacion,
    fila: ModificacionOrdenador,
  ): readonly string[] | null {
    const meta: AccionModificacionMeta = ACCIONES_MODIFICACION[accion];
    if (!meta.ruta) {
      return null;
    }
    return meta.ruta
      .split("/")
      .map((segmento) => {
        if (segmento === ":id") {
          return fila.radicado;
        }
        if (segmento === ":solicitudId") {
          return fila.solicitud.id;
        }
        return segmento;
      });
  }

  /* ───────────────── Comparador de cotizaciones (S-09) ───────────────── */

  /**
   * true si el usuario puede abrir el comparador.
   *
   * Reutiliza la misma compuerta que S-07 (rol + estado) y deja que la pantalla
   * aplique RN-29: antes del cierre se muestra el estado bloqueado, no la data.
   */
  puedeAccederComparador(solicitud: SolicitudPermisable): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      accionesComparadorPorRoles(this.rol.roles(), solicitud.estado).length > 0
    );
  }

  /** Acciones del comparador según los roles del usuario y el estado. */
  accionesComparadorPermitidas(
    solicitud: SolicitudPermisable,
  ): readonly AccionComparador[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    ) {
      return [];
    }
    return accionesComparadorPorRoles(this.rol.roles(), solicitud.estado);
  }

  /** Texto visible de una acción del comparador. */
  etiquetaAccionComparador(accion: AccionComparador): string {
    return ACCIONES_COMPARADOR[accion].etiqueta;
  }

  /** Comandos de navegación de una acción del comparador. */
  rutaAccionComparador(
    accion: AccionComparador,
    solicitudId: string,
    proveedorId?: string,
  ): readonly string[] | null {
    const meta: AccionComparadorMeta = ACCIONES_COMPARADOR[accion];
    if (!meta.ruta) {
      return null;
    }
    return meta.ruta
      .split("/")
      .map((segmento) => {
        if (segmento === ":id") {
          return solicitudId;
        }
        if (segmento === ":proveedorId") {
          return proveedorId ?? segmento;
        }
        return segmento;
      });
  }

  /* ───────────── Detalle del proveedor y su oferta (S-10) ───────────── */

  /**
   * true si el usuario puede abrir el detalle del proveedor.
   *
   * Comparte la compuerta de S-07/S-09 (rol + estado). RN-29 se aplica en la
   * pantalla: antes del cierre se muestra el estado bloqueado, no la oferta.
   */
  puedeAccederDetalleProveedor(solicitud: SolicitudPermisable): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      this.puede("oferentes", solicitud)
    );
  }

  /** Acciones con efecto del detalle del proveedor según rol y estado. */
  accionesDetalleProveedorPermitidas(
    solicitud: SolicitudPermisable,
  ): readonly AccionDetalleProveedor[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    ) {
      return [];
    }

    // Con una decisión pendiente o aprobada no se ofrece un nuevo envío. Si fue
    // rechazada, la pantalla decide si el proveedor actual puede reenviarse.
    if (solicitud.decision && solicitud.decision.fase !== "rechazada") {
      return [];
    }
    if (solicitud.estado === "desierta" && !solicitud.decision) {
      return [];
    }

    return accionesDetalleProveedorPorRoles(
      this.rol.roles(),
      solicitud.estado,
    );
  }

  /** Texto visible de una acción del detalle del proveedor. */
  etiquetaAccionDetalleProveedor(accion: AccionDetalleProveedor): string {
    return ACCIONES_DETALLE_PROVEEDOR[accion].etiqueta;
  }

  /** Comandos de navegación de una acción del detalle del proveedor. */
  rutaAccionDetalleProveedor(
    accion: AccionDetalleProveedor,
    solicitudId: string,
  ): readonly string[] | null {
    const meta: AccionDetalleProveedorMeta =
      ACCIONES_DETALLE_PROVEEDOR[accion];
    if (!meta.ruta) {
      return null;
    }
    return meta.ruta
      .split("/")
      .map((segmento) => (segmento === ":id" ? solicitudId : segmento));
  }

  /* ─────────────────── Subsanación documental (S-12) ─────────────────── */

  /** true si el usuario pertenece a los roles del área solicitante. */
  puedeVerSubsanacionPorRol(): boolean {
    return (
      this.rol.estaCargado() && this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    );
  }

  /**
   * true si el usuario puede abrir la subsanación.
   *
   * Comparte la compuerta de S-07/S-10 (rol + estado) y exige que el periodo de
   * cotización haya terminado. Configurar solo se permite en `en-evaluacion`;
   * en las etapas posteriores la vista queda como historial de solo lectura.
   */
  puedeAccederSubsanacion(solicitud: SolicitudSubsanacionPermisable): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneAlgunRol(ROLES_SOLICITANTE) &&
      this.puedeVerOfertas(solicitud) &&
      this.accionesSubsanacionPermitidas(solicitud).length > 0
    );
  }

  /** Acciones de subsanación según los roles del usuario y el estado. */
  accionesSubsanacionPermitidas(
    solicitud: SolicitudSubsanacionPermisable,
  ): readonly AccionSubsanacion[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneAlgunRol(ROLES_SOLICITANTE)
    ) {
      return [];
    }
    return accionesSubsanacionPorRoles(this.rol.roles(), solicitud.estado);
  }

  /**
   * true si se puede configurar un periodo nuevo.
   *
   * Exige `en-evaluacion`, cierre vencido, ausencia de decisión y que no exista
   * un periodo vigente. Un periodo cancelado no bloquea uno nuevo.
   */
  puedeConfigurarSubsanacion(
    solicitud: SolicitudSubsanacionPermisable,
  ): boolean {
    if (
      !this.puedeAccederSubsanacion(solicitud) ||
      solicitud.decision ||
      !this.accionesSubsanacionPermitidas(solicitud).includes("configurar")
    ) {
      return false;
    }
    const subsanacion = solicitud.subsanacion;
    return !subsanacion || !!subsanacion.cancelacion;
  }

  /** true si el usuario puede consultar el historial de subsanación. */
  puedeVerHistorialSubsanacion(
    solicitud: SolicitudSubsanacionPermisable,
  ): boolean {
    return (
      this.puedeAccederSubsanacion(solicitud) &&
      this.accionesSubsanacionPermitidas(solicitud).includes("ver-historial")
    );
  }

  /** true si el periodo se puede cancelar (programado o activo). */
  puedeCancelarSubsanacion(
    solicitud: SolicitudSubsanacionPermisable,
  ): boolean {
    const subsanacion = solicitud.subsanacion;
    if (!subsanacion || subsanacion.cancelacion) {
      return false;
    }
    // Una vez enviada la decisión, el periodo deja de admitir cambios.
    if (solicitud.estado !== "en-evaluacion" || solicitud.decision) {
      return false;
    }
    return (
      this.puedeAccederSubsanacion(solicitud) &&
      Date.now() < Date.parse(subsanacion.fin)
    );
  }

  /** true si el periodo se puede ampliar (programado o activo). */
  puedeAmpliarSubsanacion(
    solicitud: SolicitudSubsanacionPermisable,
  ): boolean {
    return this.puedeCancelarSubsanacion(solicitud);
  }

  /** Texto visible de una acción de subsanación. */
  etiquetaAccionSubsanacion(accion: AccionSubsanacion): string {
    return ACCIONES_SUBSANACION[accion].etiqueta;
  }

  /** Comandos de navegación de una acción de subsanación. */
  rutaAccionSubsanacion(
    accion: AccionSubsanacion,
    solicitudId: string,
  ): readonly string[] | null {
    const meta: AccionSubsanacionMeta = ACCIONES_SUBSANACION[accion];
    if (!meta.ruta) {
      return null;
    }
    return meta.ruta
      .split("/")
      .map((segmento) => (segmento === ":id" ? solicitudId : segmento));
  }

  /**
   * Acciones de la invitación para el rol proveedor en un estado dado.
   *
   * Único punto que lee la matriz de invitaciones; el resto de la clase aplica
   * encima las reglas de fecha.
   */
  private accionesInvitacionDe(
    estado: InvitacionPermisable["estado"],
  ): readonly AccionInvitacionProveedor[] {
    return ACCIONES_INVITACION_POR_ROL_Y_ESTADO[ROL_PROVEEDOR]?.[estado] ?? [];
  }

  /** Acciones de la bandeja del proveedor según estado, solicitud y cierre. */
  accionesInvitacionPermitidas(
    invitacion: InvitacionPermisable,
    solicitud: Solicitud,
    proveedorId?: string,
  ): readonly AccionInvitacionProveedor[] {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneRol(ROL_PROVEEDOR)
    ) {
      return [];
    }

    return this.accionesInvitacionDe(invitacion.estado).filter(
      (accion) => {
        if (accion === "descargar-anexo") {
          return false;
        }
        if (accion === "ver-mi-cotizacion") {
          return true;
        }
        if (accion === "ver-resultado") {
          return this.puedeVerResultado(solicitud);
        }
        if (accion === "subsanar") {
          return this.puedeVerSubsanacionProveedor(solicitud, proveedorId);
        }
        if (accion === "ver-detalle-proveedor") {
          return true;
        }
        if (accion === "observar") {
          return true;
        }
        if (accion === "formular-observacion") {
          return this.puedeFormularObservacion(invitacion, solicitud);
        }
        if (accion === "actualizar") {
          return this.puedeActualizarInvitacion(invitacion, solicitud);
        }
        return this.puedeResponderInvitacion(invitacion, solicitud);
      },
    ).filter((accion) => accion !== "formular-observacion");
  }

  /** Permiso centralizado para registrar, independiente del acceso de lectura al foro. */
  puedeFormularObservacion(
    invitacion: InvitacionPermisable,
    solicitud: SolicitudForoPermisable,
  ): boolean {
    if (
      !this.rol.estaCargado() ||
      !this.rol.tieneRol(ROL_PROVEEDOR) ||
      !this.accionesInvitacionDe(invitacion.estado).includes(
        "formular-observacion",
      )
    ) {
      return false;
    }

    // Durante la recepción de cotizaciones el proveedor puede observar sin
    // depender de la ventana posterior a la adjudicación. Solo se exige que
    // la solicitud siga recibiendo respuestas y que su cierre no haya vencido.
    if (
      invitacion.estado === "borrador" ||
      invitacion.estado === "oferta-enviada" ||
      invitacion.estado === "pendiente-ajuste" ||
      invitacion.estado === "ajuste-confirmado" ||
      invitacion.estado === "sin-ajuste-confirmado"
    ) {
      return this.solicitudEnRecepcion(solicitud);
    }

    // Después de la adjudicación, los estados no adjudicada/adjudicada
    // habilitan observaciones solo mientras no venza el plazo configurado.
    if (
      invitacion.estado === "no-adjudicada" ||
      invitacion.estado === "adjudicada"
    ) {
      const limite = solicitud.fechaLimiteObservaciones;
      return !!limite && Date.parse(limite) > Date.now();
    }

    return false;
  }

  puedeDescargarAnexo(
    invitacion: InvitacionPermisable,
  ): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneRol(ROL_PROVEEDOR) &&
      this.accionesInvitacionDe(invitacion.estado).includes("descargar-anexo")
    );
  }

  /** Permiso centralizado para abrir P-04 según invitación, estado y cierre. */
  puedeResponderInvitacion(
    invitacion: InvitacionPermisable,
    solicitud: Solicitud,
  ): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneRol(ROL_PROVEEDOR) &&
      this.accionesInvitacionDe(invitacion.estado).includes("responder") &&
      MATRIZ_SOLICITUD_PERMITE_RESPUESTA[solicitud.estado] &&
      !this.solicitudCerradaPorFecha(solicitud)
    );
  }

  /**
   * Explica por qué el proveedor no puede responder la invitación.
   *
   * Devuelve una cadena vacía cuando sí puede. P-06 lo usa en el estado vacío;
   * así el motivo sale de la misma matriz que habilita el botón y no de un
   * texto duplicado en la plantilla.
   */
  motivoRespuestaNoDisponible(
    invitacion: InvitacionPermisable,
    solicitud: Solicitud,
  ): string {
    if (this.puedeResponderInvitacion(invitacion, solicitud)) {
      return "";
    }
    if (!this.rol.estaCargado() || !this.rol.tieneRol(ROL_PROVEEDOR)) {
      return "Su rol no permite responder solicitudes de cotización.";
    }
    if (invitacion.respuestaVigente) {
      return "Ya existe una respuesta radicada. Use «Modificar» si la solicitud cambió mediante adenda.";
    }
    if (!this.accionesInvitacionDe(invitacion.estado).includes("responder")) {
      return "El estado actual de la invitación no permite registrar una respuesta.";
    }
    if (!MATRIZ_SOLICITUD_PERMITE_RESPUESTA[solicitud.estado]) {
      return "El estado actual de la solicitud ya no admite respuestas.";
    }
    if (this.solicitudCerradaPorFecha(solicitud)) {
      return "El plazo de participación terminó: no se registró una cotización a tiempo.";
    }
    return "";
  }

  /** true si el usuario puede consultar su propia cotización (P-06). */
  puedeVerMiCotizacion(): boolean {
    return this.rol.estaCargado() && this.rol.tieneRol(ROL_PROVEEDOR);
  }

  /**
   * true si el proveedor puede consultar la respuesta del solicitante (P-07).
   *
   * Exige el rol PROVEEDOR y un proceso cerrado: el resultado solo se publica
   * después del periodo de cotización (RN-29). Aunque la decisión esté
   * pendiente, la pantalla explica el estado; por eso el permiso no depende de
   * que exista una decisión final.
   */
  puedeVerResultado(solicitud: Pick<Solicitud, "estado" | "cierre">): boolean {
    return (
      this.rol.estaCargado() &&
      this.rol.tieneRol(ROL_PROVEEDOR) &&
      solicitudCerrada(solicitud)
    );
  }

  /* ─────────────── Subsanación documental del proveedor (P-08) ─────────────── */

  /**
   * true si el proveedor de la sesión tiene un periodo de subsanación.
   *
   * No exige que el periodo esté activo: la vista también se abre en modo
   * lectura cuando está programado, vencido, cancelado o ya radicado. Sí exige
   * que el proveedor esté incluido en el periodo; no se revela la existencia
   * de oferentes ajenos (RN-29).
   */
  puedeVerSubsanacionProveedor(
    solicitud: Pick<Solicitud, "subsanacion">,
    proveedorId?: string,
  ): boolean {
    if (!proveedorId || !this.rol.estaCargado() || !this.rol.tieneRol(ROL_PROVEEDOR)) {
      return false;
    }
    return (
      solicitud.subsanacion?.oferentes.some(
        (oferente) => oferente.proveedorId === proveedorId,
      ) ?? false
    );
  }

  /** true si el proveedor puede cargar o reemplazar documentos ahora. */
  puedeEditarSubsanacion(
    solicitud: Pick<Solicitud, "subsanacion">,
    proveedorId?: string,
  ): boolean {
    const periodo = solicitud.subsanacion;
    if (!periodo || !this.puedeVerSubsanacionProveedor(solicitud, proveedorId)) {
      return false;
    }
    return (
      estadoSubsanacion(periodo) === "activa" &&
      !radicacionSubsanacion(periodo, proveedorId!)
    );
  }

  /**
   * Explica por qué la subsanación no está disponible o no es editable.
   *
   * Devuelve una cadena vacía cuando el proveedor puede editar. P-08 y los
   * avisos de P-02/P-06 usan el mismo texto para no duplicar reglas.
   */
  motivoSubsanacionNoDisponible(
    solicitud: Pick<Solicitud, "subsanacion">,
    proveedorId?: string,
  ): string {
    if (!this.rol.estaCargado() || !this.rol.tieneRol(ROL_PROVEEDOR)) {
      return "Su rol no permite diligenciar la subsanación documental.";
    }
    const periodo = solicitud.subsanacion;
    if (!periodo) {
      return "No hay un periodo de subsanación habilitado para esta solicitud.";
    }
    if (!this.puedeVerSubsanacionProveedor(solicitud, proveedorId)) {
      return "Su empresa no fue convocada al periodo de subsanación de esta solicitud.";
    }
    if (radicacionSubsanacion(periodo, proveedorId!)) {
      return "Su subsanación ya fue radicada; la consulta queda en solo lectura.";
    }
    switch (estadoSubsanacion(periodo)) {
      case "configurada":
        return "El periodo de subsanación aún no inicia.";
      case "vencida":
        return "El periodo de subsanación finalizó; la consulta queda en solo lectura.";
      case "cancelada":
        return "El periodo de subsanación fue cancelado.";
      case "activa":
        return "";
    }
  }

  /** true si el proveedor puede radicar formalmente la subsanación. */
  puedeRadicarSubsanacion(
    solicitud: Pick<Solicitud, "subsanacion">,
    proveedorId?: string,
  ): boolean {
    return this.puedeEditarSubsanacion(solicitud, proveedorId);
  }

  /**
   * Estado derivado de la respuesta frente a la versión vigente (P-05).
   *
   * - `sin-modificacion`: no hay adenda pendiente o la respuesta ya corresponde
   *   a la versión vigente sin haber sido actualizada.
   * - `desactualizada`: hay adenda y la respuesta quedó en una versión anterior.
   * - `actualizada`: la respuesta se actualizó para la versión vigente.
   * - `vencida`: hay actualización pendiente y el plazo terminó.
   */
  estadoActualizacion(
    invitacion: InvitacionPermisable,
    solicitud: Pick<Solicitud, "cierre" | "version">,
  ): EstadoActualizacionRespuesta {
    const respuesta = invitacion.respuestaVigente;
    if (!respuesta) {
      return "sin-modificacion";
    }

    const versionVigente = solicitud.version ?? "v1.0";
    if (respuesta.actualizadaParaVersion === versionVigente) {
      return "actualizada";
    }

    const pendiente =
      !!invitacion.adendaPublicada &&
      respuesta.versionSolicitud !== versionVigente;
    if (!pendiente) {
      return "sin-modificacion";
    }

    return this.solicitudCerradaPorFecha(solicitud)
      ? "vencida"
      : "desactualizada";
  }

  /** Etiqueta visible del estado de actualización. */
  etiquetaEstadoActualizacion(
    estado: EstadoActualizacionRespuesta,
  ): string {
    return ESTADOS_ACTUALIZACION_RESPUESTA[estado].etiqueta;
  }

  /**
   * Permiso centralizado para abrir P-05.
   *
   * Además de la matriz rol+estado, exige una respuesta radicada, una adenda
   * publicada, una versión de solicitud distinta a la respondida y plazo
   * vigente. La regla «una actualización por versión de solicitud» es
   * provisional (RN-42): se implementa como una actualización por adenda.
   */
  puedeActualizarInvitacion(
    invitacion: InvitacionPermisable,
    solicitud: Solicitud,
  ): boolean {
    return !this.motivoActualizacionNoDisponible(invitacion, solicitud);
  }

  /** Explica por qué no se puede abrir P-05; vacío cuando sí se puede. */
  motivoActualizacionNoDisponible(
    invitacion: InvitacionPermisable,
    solicitud: Solicitud,
  ): string {
    if (!this.rol.estaCargado() || !this.rol.tieneRol(ROL_PROVEEDOR)) {
      return "Su rol no permite actualizar respuestas de cotización.";
    }
    if (!this.accionesInvitacionDe(invitacion.estado).includes("actualizar")) {
      return "El estado actual de la invitación no permite modificar la respuesta.";
    }
    if (!invitacion.respuestaVigente) {
      return "Todavía no existe una respuesta radicada que se pueda actualizar.";
    }
    if (!invitacion.adendaPublicada) {
      return "La solicitud no tiene una modificación publicada que exija actualizar la respuesta.";
    }
    if (!MATRIZ_SOLICITUD_PERMITE_ACTUALIZACION[solicitud.estado]) {
      return "El estado actual de la solicitud no permite actualizar la respuesta.";
    }
    if (this.solicitudCerradaPorFecha(solicitud)) {
      return "El plazo de participación terminó: ya no es posible actualizar la respuesta.";
    }

    const versionVigente = solicitud.version ?? "v1.0";
    if (
      invitacion.respuestaVigente.actualizadaParaVersion === versionVigente ||
      invitacion.respuestaVigente.versionSolicitud === versionVigente
    ) {
      return "Su respuesta ya corresponde a la versión vigente de la solicitud.";
    }
    return "";
  }

  solicitudCerradaPorFecha(solicitud: Pick<Solicitud, "cierre">): boolean {
    return cierreSolicitudVencido(solicitud.cierre);
  }

  /** true mientras la solicitud siga recibiendo cotizaciones y no haya vencido su cierre. */
  private solicitudEnRecepcion(
    solicitud: Pick<Solicitud, "estado" | "cierre">,
  ): boolean {
    if (this.solicitudCerradaPorFecha(solicitud)) {
      return false;
    }
    switch (solicitud.estado) {
      case "enviada-proveedores":
      case "modificando-solicitud":
      case "en-revision-ordenador":
      case "modificacion-rechazada":
      case "enviada-con-modificaciones":
        return true;
      default:
        return false;
    }
  }

  etiquetaAccionInvitacion(accion: AccionInvitacionProveedor): string {
    return ACCIONES_INVITACION_PROVEEDOR[accion].etiqueta;
  }

  rutaAccionInvitacion(
    accion: AccionInvitacionProveedor,
  ): string | null {
    return ACCIONES_INVITACION_PROVEEDOR[accion].ruta;
  }

}
