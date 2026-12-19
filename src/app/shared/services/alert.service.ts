import { Injectable } from "@angular/core";
// @ts-ignore
import Swal, { SweetAlertResult } from "sweetalert2";

@Injectable({
  providedIn: "root",
})
export class AlertService {
  constructor() {}

  showAlert(title: string, text: string) {
    Swal.fire({
      icon: "info",
      title: title,
      text: text,
      confirmButtonText: "Aceptar",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        cancelButton: "alertaCancelarBoton",
        icon: "alertaIconoWarn",
      },
    });
  }

  showSuccessAlert(
    text: string,
    title: string = "Operación exitosa",
  ): Promise<SweetAlertResult> {
    return Swal.fire({
      icon: "success",
      title: title,
      text: text,
      confirmButtonText: "Aceptar",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        cancelButton: "alertaCancelarBoton",
        icon: "alertaIconoSuccess",
      },
    });
  }

  showObservacionRegistradaAlert(
    text: string,
    elementoRetorno?: HTMLElement,
  ): Promise<SweetAlertResult> {
    return Swal.fire({
      icon: "success",
      title: "Observación registrada correctamente",
      text,
      confirmButtonText: "Ver historial de observaciones",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        icon: "alertaIconoSuccess",
      },
      didOpen: () => Swal.getConfirmButton()?.focus(),
      didClose: () => elementoRetorno?.focus(),
    });
  }

  showErrorAlert(text: string): Promise<SweetAlertResult> {
    return Swal.fire({
      icon: "error",
      title: "Error",
      text: text,
      confirmButtonText: "Aceptar",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        cancelButton: "alertaCancelarBoton",
      },
    });
  }

  showConfirmAlert(
    text: string,
    title: string = "Atención",
  ): Promise<SweetAlertResult> {
    return Swal.fire({
      title: title,
      text: text,
      icon: "warning",
      showCancelButton: true,
      cancelButtonText: "Cancelar",
      confirmButtonText: "Aceptar",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        cancelButton: "alertaCancelarBoton",
        icon: "alertaIconoConfirmacion",
      },
    });
  }

  showNotification(title: string, text: string): Promise<any> {
    return Swal.fire({
      icon: "info",
      title: title,
      text: text,
      confirmButtonText: "Aceptar",
      customClass: {
        confirmButton: "alertaConfirmarBoton",
        icon: "alertaIconoWarn",
      },
    });
  }

  /**
   * Muestra un aviso de espera que cubre la pantalla sin botones ni cierre por
   * clic fuera o Escape. Se cierra con `cerrarEspera`.
   */
  mostrarEspera(titulo: string, texto: string): void {
    Swal.fire({
      title: titulo,
      text: texto,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => Swal.showLoading(),
    });
  }

  /** Cierra el aviso de espera abierto con `mostrarEspera`. */
  cerrarEspera(): void {
    Swal.close();
  }
}
