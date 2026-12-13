import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { ItemSolicitudMidRespuesta } from "src/app/modules/cotizaciones/models/items-mid.mapper";
import { SolicitudDetalle } from "src/app/modules/cotizaciones/models/solicitud.model";
import { RegistroPersonaJuridicaCatalogosService } from "src/app/modules/cotizaciones/services/catalogos/registro-persona-juridica-catalogos.service";
import { HtmlSeguroPipe } from "src/app/shared/pipes/html-seguro.pipe";
import { SolicitudItemsMidService } from "src/app/modules/cotizaciones/services/solicitud-items-mid.service";
import { SolicitudCotizacionMidError } from "src/app/modules/cotizaciones/services/solicitud-cotizacion-mid.service";
import { AlertService } from "src/app/shared/services/alert.service";
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";
import { PestanaItemsComponent } from "./pestana-items.component";

/**
 * Pruebas de la pestaña "Ítems" del detalle. Los ítems llegan del MID con el
 * `hist_mst_id` de la versión que guarda la solicitud. La solicitud se arma solo
 * con los campos que lee la pestaña.
 */
describe("PestanaItemsComponent · carga desde el MID", () => {
  const HIST_MST_ID = 7;

  const remotos: ItemSolicitudMidRespuesta[] = [
    {
      Id: 501,
      DetSolicitudCotizacionId: 1,
      Nombre: "Monitor 27 IPS",
      Descripcion: "Panel UHD 4K HDMI DP",
      TipoBienServicioId: 8213,
      UnidadMedidaId: 77,
      Cantidad: 12.5,
    },
    {
      Id: 502,
      DetSolicitudCotizacionId: 2,
      Nombre: "Mantenimiento preventivo",
      Descripcion: "Calibración anual de redes",
      TipoBienServicioId: 8214,
      UnidadMedidaId: 77,
      Cantidad: 1,
    },
  ];

  const catalogoUnidades = [{ id: 77, codigo: "UND", nombre: "Unidad" }];

  let fixture: ComponentFixture<PestanaItemsComponent>;
  let componente: PestanaItemsComponent;
  let store: SolicitudDetalleStore;
  let midItems: { listar: jest.Mock };
  let catalogos: { obtenerCatalogoParametro: jest.Mock };
  let alerta: { showAlert: jest.Mock };

  function solicitud(mid?: { versionId: number; solicitudId: number }) {
    return {
      id: "SOL-2026-1007",
      estado: "borrador",
      mid,
      itemsDetalle: null,
      items: [],
    } as unknown as SolicitudDetalle;
  }

  function montar(solicitudDetalle: SolicitudDetalle): void {
    store.establecer(solicitudDetalle);
    fixture = TestBed.createComponent(PestanaItemsComponent);
    componente = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    store = new SolicitudDetalleStore();
    midItems = { listar: jest.fn(() => of(remotos)) };
    catalogos = {
      obtenerCatalogoParametro: jest.fn(() => of(catalogoUnidades)),
    };
    alerta = { showAlert: jest.fn() };

    TestBed.configureTestingModule({
      declarations: [PestanaItemsComponent, HtmlSeguroPipe],
      providers: [
        { provide: SolicitudDetalleStore, useValue: store },
        { provide: SolicitudItemsMidService, useValue: midItems },
        {
          provide: RegistroPersonaJuridicaCatalogosService,
          useValue: catalogos,
        },
        { provide: AlertService, useValue: alerta },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it("carga los ítems de la versión con el hist_mst_id de la solicitud", () => {
    montar(solicitud({ versionId: HIST_MST_ID, solicitudId: 3 }));

    expect(midItems.listar).toHaveBeenCalledWith(HIST_MST_ID);
    expect(componente.items().map((item) => item.id)).toEqual(["501", "502"]);
    expect(componente.items()[0]).toMatchObject({
      tipo: "bien",
      nombre: "Monitor 27 IPS",
      unidad: "Unidad",
      unidadId: 77,
      cantidad: 12.5,
    });
    expect(componente.items()[1].tipo).toBe("servicio");
  });

  it("muestra el estado vacío sin llamar al MID cuando la solicitud no tiene hist_mst_id", () => {
    montar(solicitud(undefined));

    expect(midItems.listar).not.toHaveBeenCalled();
    expect(componente.items()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain(
      "Sin ítems registrados",
    );
  });

  it("muestra el error de carga cuando el MID responde 502", () => {
    midItems.listar.mockReturnValue(
      throwError(
        () => new SolicitudCotizacionMidError("Dependencia caída", 502),
      ),
    );

    montar(solicitud({ versionId: HIST_MST_ID, solicitudId: 3 }));

    expect(componente.items()).toEqual([]);
    expect(componente.errorCarga()).toContain(
      "No fue posible cargar los ítems",
    );
    expect(fixture.nativeElement.textContent).toContain(
      "No fue posible cargar los ítems",
    );
  });

  it("conserva el filtro, la búsqueda y la página activa al llegar la respuesta", () => {
    const respuesta = new Subject<ItemSolicitudMidRespuesta[]>();
    midItems.listar.mockReturnValue(respuesta.asObservable());
    const lote = Array.from({ length: 7 }, (_, indice) => ({
      ...remotos[0],
      Id: 600 + indice,
      Nombre: `Ítem ${indice + 1}`,
    }));

    montar(solicitud({ versionId: HIST_MST_ID, solicitudId: 3 }));
    componente.filtro.set("ítem");
    componente.porPagina.set(5);
    componente.pagina.set(2);

    respuesta.next(lote);
    respuesta.complete();

    expect(componente.filtro()).toBe("ítem");
    expect(componente.pagina()).toBe(2);
    expect(componente.porPagina()).toBe(5);
    expect(componente.itemsFiltrados()).toHaveLength(7);
    expect(componente.itemsPagina().map((item) => item.nombre)).toEqual([
      "Ítem 6",
      "Ítem 7",
    ]);
  });
});
