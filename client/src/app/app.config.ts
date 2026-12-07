import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideApiClient } from 'api-client';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding: route params and query params become component inputs.
    provideRouter(routes, withComponentInputBinding()),
    // HttpClient + correlation-id/auth interceptors + loading config.json before the app renders.
    provideApiClient({ storageKey: 'devops-store.session' }),
  ],
};
