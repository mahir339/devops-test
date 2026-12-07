import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { EnvironmentProviders, inject, makeEnvironmentProviders, provideAppInitializer } from '@angular/core';
import { AUTH_ROUTES, AUTH_STORAGE_KEY, AuthRoutes } from './auth.service';
import { authInterceptor } from './auth.interceptor';
import { API_CLIENT_CONFIG_URL, ConfigService } from './config.service';
import { correlationIdInterceptor } from './correlation-id.interceptor';

export interface ApiClientOptions {
  /** Where to load the runtime config from. Defaults to "config.json" next to index.html. */
  configUrl?: string;
  /** sessionStorage key for the signed-in session. */
  storageKey?: string;
  /** Login / forbidden routes used by the guards and the 401 handling. */
  routes?: Partial<AuthRoutes>;
}

/**
 * Registers HttpClient with the correlation-id and auth interceptors, and loads config.json
 * before the application renders. A missing or invalid config.json does NOT stop the app
 * from starting: ConfigService.status() becomes 'error' so the app can show why.
 */
export function provideApiClient(options: ApiClientOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(withFetch(), withInterceptors([correlationIdInterceptor, authInterceptor])),
    { provide: API_CLIENT_CONFIG_URL, useValue: options.configUrl ?? 'config.json' },
    { provide: AUTH_STORAGE_KEY, useValue: options.storageKey ?? 'devops-test.session' },
    {
      provide: AUTH_ROUTES,
      useValue: { loginPath: '/login', forbiddenPath: '/forbidden', ...options.routes },
    },
    provideAppInitializer(() => inject(ConfigService).load()),
  ]);
}
