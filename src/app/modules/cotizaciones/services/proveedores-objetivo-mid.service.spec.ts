import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "src/environments/environment";
import {
  ArchivoProveedoresMid,
  ProveedorCoincidenteMid,
  ProveedoresObjetivoMidService,
} from "./proveedores-objetivo-mid.service";

describe("ProveedoresObjetivoMidService", () => {
  let service: ProveedoresObjetivoMidService;
  let http: HttpTestingController;

  const baseUrl = environment.COTIZACIONES_MID_SERVICE.replace(/\/+$/, "");

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProveedoresObjetivoMidService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(ProveedoresObjetivoMidService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("consulta las actividades económicas de una solicitud", () => {
    const actividad = {
      Id: 1,
      SolicitudCotizacionId: 9428,
      ActividadEconomicaId: 123,
      Activo: true,
    };

    let resultado: readonly typeof actividad[] | undefined;

    service.listarActividades(9428).subscribe((data) => {
      resultado = data;
    });

    const request = http.expectOne(
      `${baseUrl}/actividad_economica/solicitud/9428`,
    );

    expect(request.request.method).toBe("GET");

    request.flush({
      Success: true,
      Status: "200",
      Message: "Actividades económicas consultadas",
      Data: [actividad],
    });

    expect(resultado).toEqual([actividad]);
  });

  it("registra una actividad enviando ActividadEconomicaId", () => {
    const actividad = {
      Id: 1,
      SolicitudCotizacionId: 9428,
      ActividadEconomicaId: 123,
      Activo: true,
    };

    let resultado: typeof actividad | undefined;

    service.registrarActividad(9428, 123).subscribe((data) => {
      resultado = data;
    });

    const request = http.expectOne(
      `${baseUrl}/actividad_economica/solicitud/9428`,
    );

    expect(request.request.method).toBe("POST");
    expect(request.request.body).toEqual({
      ActividadEconomicaId: 123,
    });

    request.flush({
      Success: true,
      Status: "201",
      Message: "Actividad económica registrada",
      Data: actividad,
    });

    expect(resultado).toEqual(actividad);
  });

  it("consulta los proveedores coincidentes de una solicitud", () => {
    const proveedor = {
      ProveedorId: 10,
      TerceroId: 20,
      NombreCompleto: "Proveedor de prueba",
      NumeroDocumento: "900123456",
      TipoDocumento: "NIT",
      ActividadesEconomicas: [123, 456],
    };

    let resultado: readonly ProveedorCoincidenteMid[] | undefined;

    service.buscarProveedores(9428).subscribe((data) => {
      resultado = data;
    });

    const request = http.expectOne(
      `${baseUrl}/proveedores/actividad_economica/solicitud/9428`,
    );

    expect(request.request.method).toBe("GET");

    request.flush({
      Success: true,
      Status: "200",
      Message: "Proveedores consultados",
      Data: [proveedor],
    });

    expect(resultado).toEqual([proveedor]);
  });


  it("descarga el archivo de proveedores usando la ruta con archivo antes del ID", () => {
    const archivoEsperado: ArchivoProveedoresMid = {
      nombreArchivo: "proveedores_coincidentes_9428.xlsx",
      tipoArchivo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      contenidoBase64: "UEsDBA==",
    };

    let resultado: ArchivoProveedoresMid | undefined;

    service.descargarArchivoProveedores(9428).subscribe((data) => {
      resultado = data;
    });

    const request = http.expectOne(
      `${baseUrl}/proveedores/actividad_economica/solicitud/archivo/9428`,
    );

    expect(request.request.method).toBe("GET");

    request.flush({
      Success: true,
      Status: "200",
      Message: "Archivo generado",
      Data: archivoEsperado,
    });

    expect(resultado).toEqual(archivoEsperado);
  });

  it("rechaza identificadores inválidos sin realizar peticiones", () => {
    for (const id of [0, -1, 1.5, Number.NaN]) {
      expect(() => service.listarActividades(id)).toThrow(
        "El identificador debe ser un entero positivo.",
      );
    }
  });

  it("rechaza una respuesta fallida del MID", () => {
    let error: unknown;

    service.listarActividades(9428).subscribe({
      error: (e: unknown) => (error = e),
    });

    http
      .expectOne(`${baseUrl}/actividad_economica/solicitud/9428`)
      .flush({
        Success: false,
        Status: "502",
        Message: "Error consultando el CRUD",
        Data: null,
      });

    expect(error).toEqual(
      expect.objectContaining({
        message: "Error consultando el CRUD",
      }),
    );
  });
});
