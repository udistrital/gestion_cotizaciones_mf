import type {
  DocumentoOfertaPersistido,
  DocumentoOferente,
} from "./documentos.model";
import { documentosDesdePersistidos } from "./mi-cotizacion.model";

describe("documentosDesdePersistidos", () => {
  const requeridos: DocumentoOferente[] = [
    {
      id: "rut",
      nombre: "RUT actualizado",
      clasificacion: "obligatorio",
      instruccion: "Adjunte el RUT vigente.",
      fijo: true,
      icono: "description",
      documentoId: 5,
    },
  ];
  const persistidos: DocumentoOfertaPersistido[] = [
    {
      DocumentoCotizacionId: 88,
      DocumentoId: 70,
      DocumentoRequeridoId: 5,
      TipoDocumentoCodigo: "DOC_REQ",
      Nombre: "RUT_2026.pdf",
      MimeType: "application/pdf",
      FechaCreacion: "2026-12-08T10:30:00-05:00",
    },
  ];

  it("proyecta el nombre e identificador de la asociación persistidos", () => {
    expect(documentosDesdePersistidos(requeridos, persistidos)).toEqual([
      expect.objectContaining({
        id: "88",
        requisitoId: "rut",
        nombreArchivo: "RUT_2026.pdf",
        estado: "cargado",
        principal: false,
      }),
    ]);
  });

  it("rechaza una asociación cuyo requisito no está en la solicitud", () => {
    expect(() =>
      documentosDesdePersistidos(requeridos, [
        { ...persistidos[0], DocumentoRequeridoId: 999 },
      ]),
    ).toThrow("no corresponde a un requisito de la solicitud");
  });
});
