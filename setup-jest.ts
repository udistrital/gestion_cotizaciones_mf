import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';

/**
 * Inicializa el entorno de pruebas de Angular.
 *
 * `npm test` (`ng test` con @angular-builders/jest) ya ejecuta su propio
 * `setup-zone.js` antes que este archivo, así que volver a inicializar hace
 * fallar cada suite con "Cannot set base providers because it has already
 * been called". Por eso solo se inicializa cuando Jest corre de forma directa
 * (`npx jest`), donde no existe ese setup automático.
 */
try {
  setupZoneTestEnv();
} catch (error) {
  const yaInicializado =
    error instanceof Error && error.message.includes('already been called');
  if (!yaInicializado) {
    throw error;
  }
}
