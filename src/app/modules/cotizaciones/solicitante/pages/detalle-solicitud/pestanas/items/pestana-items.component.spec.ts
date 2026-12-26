import { NO_ERRORS_SCHEMA } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ItemSolicitud } from "src/app/modules/cotizaciones/models/items.model";
import { SolicitudDetalle } from "src/app/modules/cotizaciones/models/solicitud.model";
import { HtmlSeguroPipe } from "src/app/shared/pipes/html-seguro.pipe";
import { AlertService } from "src/app/shared/services/alert.service";
import { SolicitudDetalleStore } from "../../solicitud-detalle.store";
import { PestanaItemsComponent } from "./pestana-items.component";

describe("PestanaItemsComponent · detalle desde el MID", () => {
  const items: readonly ItemSolicitud[] = [
    {
      id: "501",
      tipo: "bien",
      nombre: "Monitor 27 IPS",
      descripcion: "Panel UHD 4K HDMI DP",
      unidad: "Unidad",
      unidadId: 77,
      cantidad: 12.5,
    },
    {
      id: "502",
      tipo: "servicio",
      nombre: "Mantenimiento preventivo",
      descripcion: "Calibración anual de redes",
      unidad: "Unidad",
      unidadId: 77,
      cantidad: 1,
    },
  ];

  let fixture: ComponentFixture<PestanaItemsComponent>;
  let componente: PestanaItemsComponent;
  let store: SolicitudDetalleStore;
  let alerta: { showAlert: jest.Mock };

  function solicitud(
    itemsDetalle: readonly ItemSolicitud[] = items,
  ): SolicitudDetalle {
    return {
      id: "7",
      versionId: 7,
      solicitudId: 3,
      origenMid: true,
      estado: "borrador",
      mid: { versionId: 7, solicitudId: 3 },
      itemsDetalle: { unidadEjecutora: "Rectoría", codigoDependencia: "1", sede: "No disponible" },
      items: itemsDetalle,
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
    alerta = { showAlert: jest.fn() };

    TestBed.configureTestingModule({
      declarations: [PestanaItemsComponent, HtmlSeguroPipe],
      providers: [
        { provide: SolicitudDetalleStore, useValue: store },
        { provide: AlertService, useValue: alerta },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it("muestra los ítems reales que entrega el detalle del MID", () => {
    montar(solicitud());

    expect(componente.items().map((item) => item.id)).toEqual(["501", "502"]);
    expect(componente.resumen()).toMatchObject({
      totalItems: 2,
      bienes: 1,
      servicios: 1,
      tipo: "mixta",
    });
  });

  it("muestra el estado vacío cuando la solicitud no tiene ítems registrados", () => {
    montar(solicitud([]));

    expect(componente.items()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain("Sin ítems registrados");
  });

  it("conserva el filtro, la búsqueda y la página activa", () => {
    const lote = Array.from({ length: 7 }, (_, indice) => ({
      ...items[0],
      id: String(600 + indice),
      nombre: `Ítem ${indice + 1}`,
    }));
    montar(solicitud(lote));
    componente.filtro.set("ítem");
    componente.porPagina.set(5);
    componente.pagina.set(2);
    fixture.detectChanges();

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
