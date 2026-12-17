export const environment = {
  production: false,

  AUTENTICACION_MID_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/autenticacion_mid/v1/",
  GESTION_PERSONAS_MID_SERVICE: "PENDIENTE_CONFIGURAR",
  COTIZACIONES_MID_SERVICE: "http://localhost:8084/v1",
  PLANTILLA_ITEMS_ENLACE: "Prueba", //TODO: cambiar a enlace real de la plantilla oficial de cargue masivo de ítems
  OIKOS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/oikos_crud_api/v2/",
  PARAMETROS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/parametros/v1/",
  TERCEROS_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/terceros_crud/v1/",
  UBICACIONES_SERVICE:
    "https://autenticacion.portaloas.udistrital.edu.co/apioas/ubicaciones_crud/v2/",
  UNGM_UNSPSC_SERVICE: "https://www.ungm.org/API/UNSPSCs",

  /* API pública de días festivos (Nager.Date v3). */
  CALENDARIO_FESTIVOS_URL: "https://date.nager.at/api/v3/PublicHolidays",

  /*
   * Roles del módulo tal como los entrega el proveedor de identidad (token
   * del Root). `core/constants/roles.const.ts` los usa como única fuente:
   * si el token empieza a entregar otro literal, se cambia aquí y no en el
   * código.
   */
  ROL: {
    PROVEEDOR: "PROVEEDOR",
    JEFE_DEPENDENCIA: "JEFE_DEPENDENCIA",
    ORDENADOR_DEL_GASTO: "ORDENADOR_DEL_GASTO",
  } as const,
  /* Roles que pueden crear y editar solicitudes de cotización. */
  ROLES_CREACION: {
    SOLICITUD: ["JEFE_DEPENDENCIA", "ORDENADOR_DEL_GASTO"],
  },

  /*
   * Tipo documental (`TipoDocumentoId`) con el que se guardan los documentos
   * que debe presentar el oferente (paso 6, tarjeta 2).
   *
   * PROVISIONAL: la matriz todavía captura el nombre como texto libre y no
   * tiene un catálogo de tipos. Cuando exista, el tipo saldrá de la opción
   * elegida y esta variable se retira.
   */
  TIPO_DOCUMENTO_REQUERIDO_ID: 1,
  
  COTIZACIONES_TIPO_PARAMETRO_ESTADO_SOLICITUD: "EST_SOL_COT"
};
