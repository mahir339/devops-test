// Shared setup for the admin portal's unit tests (excluded from the app build in tsconfig.app.json).
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { AuthService, ConfigService, User } from 'api-client';

export const GW = 'http://gateway.test';

export const STAFF: User = { id: 2, email: 'staff@example.com', displayName: 'Sam Staff', roles: ['staff'] };
export const ADMIN: User = { id: 1, email: 'admin@example.com', displayName: 'Ada Admin', roles: ['admin'] };

/** TestBed with HttpClient testing, a router and a loaded runtime config. */
export function setup(
  options: { routes?: Routes; providers?: (Provider | EnvironmentProviders)[]; user?: User } = {},
): HttpTestingController {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter(options.routes ?? [], withComponentInputBinding()),
      ...(options.providers ?? []),
    ],
  });
  TestBed.inject(ConfigService).useConfig({ apiBaseUrl: GW, environment: 'production' });
  if (options.user) signIn(options.user);
  return TestBed.inject(HttpTestingController);
}

export function signIn(user: User): void {
  TestBed.inject(AuthService).startSession({
    accessToken: 'test-token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    user,
  });
}

export function text(root: HTMLElement, testId: string): string {
  return root.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
}

/**
 * Lets pending promise continuations (e.g. `await api.x()` inside a component) run, then waits
 * for change detection. Needed after flushing requests that were started from an effect.
 */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await fixture.whenStable();
}
