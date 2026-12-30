# agora_gestion_cotizaciones_mf

Microcliente de **Ágora** que aloja el módulo de **cotizaciones** (áreas solicitante, proveedor y ordenador del gasto). Empaquetado como microfrontend con Single-SPA.

Este proyecto se migró a partir del microcliente `gestion_proveedores_cotizaciones_mf`, conservando su arquitectura (core transversal, módulo `shared`, interceptores, entornos y bootstrap Single-SPA) y llevando únicamente el dominio de cotizaciones y las dependencias que este requiere.

## Especificaciones Técnicas

### Tecnologías Implementadas y Versiones

- **Angular** `21.2.23`
  - Incluye Animations, Common, Compiler, Core, Forms, Platform-Browser, Platform-Browser-Dynamic, Router
- **Angular Material** `21.2.14` (incluye `@angular/cdk`)
- **RxJS** `~7.8.0`
- **Single-spa** `>=4.0.0`
  - Incluye `single-spa-angular` `21.0.2`
- **Bootstrap** `^5.3.0`
- **crypto-js** `^4.2.0`
- **SweetAlert2** `^11.26.24`
- **ngx-quill** / **quill** `^2.0.3`
- **ngx-mat-select-search** `^9.0.0`
- **tslib** `^2.8.1`
- **Zone.js** `~0.15.1`
- **TypeScript** `~5.9.2`

## Arquitectura del Proyecto

```
src/
├── app/
│   ├── core/                 # Lógica transversal singleton (constantes, guards, servicios de rol/autenticación/permisos)
│   ├── interceptors/         # AuthTokenInterceptor
│   ├── modules/
│   │   ├── cotizaciones/     # Dominio migrado (solicitante, proveedor, ordenador)
│   │   └── proveedores/      # Solo los servicios de catálogos de persona jurídica que cotizaciones consume
│   └── shared/               # SharedModule: componentes, directivas, pipes, servicios, estilos, utilidades y validadores
├── environments/             # environment.ts | .development.ts | .production.ts
├── single-spa/               # single-spa-props.ts, asset-url.ts
├── main.single-spa.ts        # Bootstrap Single-SPA
├── index.html
└── styles.scss               # Estilos globales (Material + tokens + Bootstrap utilities + Quill)
```

El punto de entrada del enrutamiento (`app-routing.module.ts`) expone la ruta `cotizaciones` y redirige la raíz a ella.

### Dependencia conservada del módulo `proveedores`

El módulo de cotizaciones consume tres artefactos del registro de persona jurídica para cargar catálogos (dependencias, UNSPSC y parámetros de terceros). Se conservaron en su ruta original para no alterar los imports del dominio:

- `modules/proveedores/components/registro-persona-juridica/services/registro-persona-juridica-catalogos.service.ts`
- `modules/proveedores/components/registro-persona-juridica/services/registro-persona-juridica-unspsc.service.ts`
- `modules/proveedores/components/registro-persona-juridica/services/registro-persona-juridica-paginacion.ts`

El resto del módulo `proveedores` no se migró porque cotizaciones no lo necesita.

## Variables de Entorno

Las variables se definen en `src/environments/`:

- `environment.ts` — configuración por defecto (local)
- `environment.development.ts` — ambiente de pruebas
- `environment.production.ts` — ambiente de producción

`angular.json` sustituye `environment.ts` al compilar en desarrollo o
producción. En ambos archivos `COTIZACIONES_MID_SERVICE` permanece como
`PENDIENTE_CONFIGURAR`; la dirección local de `environment.ts` solo aplica al
ambiente local. La configuración de CI versionada ejecuta los builds y publica
`dist`, sin una sustitución de esa URL identificada en el repositorio.
Infraestructura y el equipo responsable del despliegue deben confirmar el valor
institucional efectivo, incluido `/v1`, y comprobar su incorporación en cada
ambiente. No se ha verificado la configuración desplegada.

## Ejecución del Proyecto

Este proyecto es parte de una infraestructura de microfrontend implementada con Single-SPA. Para ejecutarlo se requiere levantar el **Root**, que gestiona el enrutamiento de todos los microfrontends.

### Pasos para la ejecución del microfrontend

1. Instalar las dependencias:

   ```bash
   pnpm install
   ```

2. Iniciar el microfrontend:

   ```bash
   pnpm start
   ```

   El microfrontend queda disponible en el puerto **4204** (`http://localhost:4204/main.js`).

## Ejecución de Pruebas

```bash
pnpm test
```

## Licencia

This file is part of agora_gestion_cotizaciones_mf

agora_gestion_cotizaciones_mf is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

agora_gestion_cotizaciones_mf is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with agora_gestion_cotizaciones_mf. If not, see https://www.gnu.org/licenses/.
