import { filasRechazadas, rechazosDesdeLote } from "./rechazos-cargue";

describe("rechazosDesdeLote", () => {
  it("convierte cada error con su columna, su valor y su motivo", () => {
    const filas = rechazosDesdeLote([
      { Idx: 4, Columna: "C", Valor: "Bienes y servicios", Error: "tipo no permitido para un ítem" },
      { Idx: 4, Columna: "F", Valor: "QUILO", Error: "valor no encontrado en el catálogo" },
    ]);

    expect(filas).toEqual([
      { fila: 4, columna: "C", valor: "Bienes y servicios", motivo: "tipo no permitido para un ítem" },
      { fila: 4, columna: "F", valor: "QUILO", motivo: "valor no encontrado en el catálogo" },
    ]);
  });

  it("conserva un valor vacío y un valor nulo tal como llegan", () => {
    const filas = rechazosDesdeLote([
      { Idx: 5, Columna: "G", Valor: "", Error: "cantidad no válida" },
      { Idx: 6, Columna: "B", Valor: null, Error: "nombre de más de 300 caracteres" },
    ]);

    expect(filas[0].valor).toBe("");
    expect(filas[1].valor).toBeNull();
  });

  it("trata una respuesta sin columna ni valor como motivo de lote", () => {
    const filas = rechazosDesdeLote([{ Idx: 3, Error: "no fue posible registrar el ítem" }]);

    expect(filas).toEqual([
      { fila: 3, columna: "", valor: null, motivo: "no fue posible registrar el ítem" },
    ]);
  });
});

describe("filasRechazadas", () => {
  it("cuenta una fila una sola vez aunque tenga varios errores", () => {
    expect(
      filasRechazadas([
        { Idx: 4, Error: "tipo no permitido para un ítem" },
        { Idx: 4, Error: "valor no encontrado en el catálogo" },
        { Idx: 7, Error: "cantidad no válida" },
      ]),
    ).toBe(2);
  });

  it("devuelve cero cuando no hay errores", () => {
    expect(filasRechazadas([])).toBe(0);
  });
});
