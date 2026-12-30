/** Etiqueta visible en el MF para el número de versión del MID. */
export function etiquetaVersionSolicitud(numero: number): string {
  const seguro = Number.isSafeInteger(numero) && numero > 0 ? numero : 1;
  return `v${seguro}.0`;
}
