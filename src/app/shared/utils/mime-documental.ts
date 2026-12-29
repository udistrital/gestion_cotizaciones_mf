interface ReglaMimeDocumental {
  readonly canonico: string;
  readonly alias: readonly string[];
}

const mimesPorExtension: Readonly<Record<string, ReglaMimeDocumental>> = {
  pdf: {
    canonico: "application/pdf",
    alias: ["application/x-pdf"],
  },
  html: {
    canonico: "text/html",
    alias: [],
  },
  png: {
    canonico: "image/png",
    alias: [],
  },
  jpg: {
    canonico: "image/jpeg",
    alias: ["image/pjpeg"],
  },
  xlsx: {
    canonico:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    alias: ["application/zip"],
  },
};

export function extensionConMimeDocumental(nombre: string): boolean {
  const extension = nombre.split(".").pop()?.toLowerCase() ?? "";
  return Object.prototype.hasOwnProperty.call(mimesPorExtension, extension);
}

export function normalizarMimeDocumental(
  nombre: string,
  mimeType: string,
): string | null {
  const extension = nombre.split(".").pop()?.toLowerCase() ?? "";
  const regla = mimesPorExtension[extension];
  if (!regla) {
    return null;
  }

  const mime = mimeType.split(";")[0].trim().toLowerCase();
  if (!mime || mime === regla.canonico || regla.alias.includes(mime)) {
    return regla.canonico;
  }
  return null;
}
