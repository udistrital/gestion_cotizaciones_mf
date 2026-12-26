import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom } from "rxjs";
import { environment } from "src/environments/environment";
import { SolicitudCotizacionMidError } from "./solicitud-cotizacion-mid.service";
import { OferentesSolicitudMidService } from "./oferentes-solicitud-mid.service";

describe("OferentesSolicitudMidService", () => {
  let servicio: OferentesSolicitudMidService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        OferentesSolicitudMidService,
      ],
    });
    servicio = TestBed.inject(OferentesSolicitudMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("consulta con el id raíz y correlaciona identidad por ProveedorId", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    const req = http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`);
    req.flush({
      Success: true,
      Status: "200",
      Data: {
        SolicitudId: 42,
        Proveedores: [7, 12],
        IdentidadProveedores: [
          {
            ProveedorId: 12,
            Documento: {
              Estado: "ambiguo",
              Numero: null,
              DigitoVerificacion: null,
            },
            NombreCompleto: { Estado: "no_disponible", Valor: null },
            TipoPersona: { Estado: "disponible", Valor: "juridica" },
            DireccionRegistrada: { Estado: "ambiguo", Valor: null },
            CorreoNotificaciones: { Estado: "no_disponible", Valor: null },
          },
          {
            ProveedorId: 7,
            Documento: {
              Estado: "disponible",
              Numero: "900700",
              DigitoVerificacion: 7,
            },
            NombreCompleto: { Estado: "disponible", Valor: "Persona Siete" },
            TipoPersona: { Estado: "disponible", Valor: "natural" },
            DireccionRegistrada: {
              Estado: "disponible",
              Valor: {
                Direccion: "Calle 1 # 2-3",
                CiudadId: 8,
              },
            },
            CorreoNotificaciones: {
              Estado: "disponible",
              Valor: "persona@example.org",
            },
          },
        ],
      },
    });

    await expect(resultado).resolves.toEqual({
      SolicitudId: 42,
      Proveedores: [7, 12],
      IdentidadProveedores: [
        {
          ProveedorId: 7,
          Documento: {
            Estado: "disponible",
            Numero: "900700",
            DigitoVerificacion: 7,
          },
          NombreCompleto: { Estado: "disponible", Valor: "Persona Siete" },
          TipoPersona: { Estado: "disponible", Valor: "natural" },
          DireccionRegistrada: {
            Estado: "disponible",
            Valor: {
              Direccion: "Calle 1 # 2-3",
              CiudadId: 8,
            },
          },
          CorreoNotificaciones: {
            Estado: "disponible",
            Valor: "persona@example.org",
          },
        },
        {
          ProveedorId: 12,
          Documento: {
            Estado: "ambiguo",
            Numero: null,
            DigitoVerificacion: null,
          },
          NombreCompleto: { Estado: "no_disponible", Valor: null },
          TipoPersona: { Estado: "disponible", Valor: "juridica" },
          DireccionRegistrada: { Estado: "ambiguo", Valor: null },
          CorreoNotificaciones: { Estado: "no_disponible", Valor: null },
        },
      ],
    });
  });

  it("rechaza datos asociados a otra solicitud", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`).flush({
      Success: true,
      Status: "200",
      Data: {
        SolicitudId: 9,
        Proveedores: [7],
        IdentidadProveedores: [],
      },
    });

    await expect(resultado).rejects.toThrow(
      "La respuesta del servicio no corresponde a la solicitud consultada.",
    );
  });

  it("conserva una respuesta vacía como resultado válido", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`).flush({
      Success: true,
      Status: "200",
      Data: {
        SolicitudId: 42,
        Proveedores: [],
        IdentidadProveedores: [],
      },
    });

    await expect(resultado).resolves.toEqual({
      SolicitudId: 42,
      Proveedores: [],
      IdentidadProveedores: [],
    });
  });

  it("conserva el tipo y status 404 cuando la solicitud no existe", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`).flush(
      {
        Success: false,
        Status: "404",
        Message: "La solicitud de cotización no existe",
        Data: null,
      },
      { status: 404, statusText: "Not Found" },
    );

    const error = await resultado.catch((valor: unknown) => valor);

    expect(error).toBeInstanceOf(SolicitudCotizacionMidError);
    expect(error).toMatchObject({
      status: 404,
      message: "La solicitud de cotización no existe",
    });
  });

  it("rechaza identidades ausentes o que no corresponden a un proveedor", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`).flush({
      Success: true,
      Status: "200",
      Data: {
        SolicitudId: 42,
        Proveedores: [7],
        IdentidadProveedores: [],
      },
    });

    await expect(resultado).rejects.toThrow(
      "La respuesta del servicio contiene datos de identidad inconsistentes.",
    );
  });

  it("rechaza direcciones no estructuradas y campos nuevos ausentes", async () => {
    const resultado = firstValueFrom(servicio.listar(42));
    const base = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");
    http.expectOne(`${base}/solicitudes-cotizacion/oferentes/42`).flush({
      Success: true,
      Status: "200",
      Data: {
        SolicitudId: 42,
        Proveedores: [7],
        IdentidadProveedores: [
          {
            ProveedorId: 7,
            Documento: {
              Estado: "no_disponible",
              Numero: null,
              DigitoVerificacion: null,
            },
            NombreCompleto: { Estado: "no_disponible", Valor: null },
            TipoPersona: { Estado: "no_disponible", Valor: null },
            DireccionRegistrada: { Estado: "disponible", Valor: {} },
            CorreoNotificaciones: { Estado: "no_disponible", Valor: null },
          },
        ],
      },
    });

    await expect(resultado).rejects.toThrow(
      "La respuesta del servicio contiene datos de identidad inconsistentes.",
    );
  });
});
