import { firstValueFrom } from "rxjs";

import {
  ArchivosOfertaService,
  ArchivosOfertaServicePendiente,
  ArchivosOfertaServiceSimulado,
  CargaArchivosOfertaNoDisponibleError,
} from "./archivos-oferta.service";

/** Mismo patrón con el que el MID valida `SoporteCotizacion`. */
const PATRON_UUID_MID =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

describe("ArchivosOfertaServiceSimulado", () => {
  // Se usa por el contrato abstracto, como lo inyecta RespuestaProveedorServiceMid.
  const servicio: ArchivosOfertaService = new ArchivosOfertaServiceSimulado();
  const archivo = new File(["x"], "cotización final.pdf", { type: "application/pdf" });

  it("devuelve un UUID que el MID acepta y un enlace no vacío con el nombre", async () => {
    const cargado = await firstValueFrom(servicio.cargar(7, archivo, { tipo: "soporte" }));

    expect(cargado.uuid).toMatch(PATRON_UUID_MID);
    expect(cargado.nombre).toBe("cotización final.pdf");
    expect(cargado.enlace).toBe(
      `simulado://oferta/7/${cargado.uuid}/${encodeURIComponent("cotización final.pdf")}`,
    );
  });

  it("genera referencias distintas en cada carga", async () => {
    const uso = { tipo: "documento", documentoRequeridoId: 3 } as const;
    const a = await firstValueFrom(servicio.cargar(7, archivo, uso));
    const b = await firstValueFrom(servicio.cargar(7, archivo, uso));

    expect(a.uuid).not.toBe(b.uuid);
    expect(a.enlace).not.toBe(b.enlace);
  });
});

describe("ArchivosOfertaServicePendiente", () => {
  it("falla de forma explícita", async () => {
    await expect(firstValueFrom(new ArchivosOfertaServicePendiente().cargar())).rejects.toBeInstanceOf(
      CargaArchivosOfertaNoDisponibleError,
    );
  });
});
