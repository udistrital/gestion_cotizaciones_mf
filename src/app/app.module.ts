
import { NgModule } from "@angular/core";
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from "@angular/common/http";
import { AppRoutingModule } from "./app-routing.module";
import { AppComponent } from "./app.component";
import { BrowserModule } from "@angular/platform-browser";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import {
  DateAdapter,
  MAT_DATE_LOCALE,
  MAT_DATE_FORMATS,
} from "@angular/material/core";
import { AuthTokenInterceptor } from "./interceptors/auth-token.interceptor";
import {
  FechaDdMmAaaaAdapter,
  FORMATOS_FECHA_DD_MM_AAAA,
} from "./shared/adapters/fecha-dd-mm-aaaa.adapter";

@NgModule({
  declarations: [AppComponent],
  bootstrap: [AppComponent],
  imports: [
    AppRoutingModule,
    BrowserModule,
    BrowserAnimationsModule,
  ],
  providers: [
    provideHttpClient(withInterceptorsFromDi()),
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthTokenInterceptor,
      multi: true,
    },
    { provide: DateAdapter, useClass: FechaDdMmAaaaAdapter },
    { provide: MAT_DATE_LOCALE, useValue: "es-CO" },
    { provide: MAT_DATE_FORMATS, useValue: FORMATOS_FECHA_DD_MM_AAAA },
  ],
})
export class AppModule {}