import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AUTH_ROUTES, AuthService } from './auth.service';
import { Role } from './models';

function loginRedirect(returnUrl: string): UrlTree {
  const { loginPath } = inject(AUTH_ROUTES);
  const queryParams = returnUrl && returnUrl !== '/' ? { returnUrl } : {};
  return inject(Router).createUrlTree([loginPath], { queryParams });
}

/** Allows signed-in users; others go to /login?returnUrl=<requested page>. */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AuthService).accessToken() ? true : loginRedirect(state.url);

/**
 * Allows signed-in users with the role (see AuthService.hasRole: admin also satisfies staff).
 * Signed-out users go to the login page, signed-in users without the role to the
 * forbidden page (?role=<role>).
 */
export function roleGuard(role: Role): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    if (!auth.accessToken()) return loginRedirect(state.url);
    if (auth.hasRole(role)) return true;
    const { forbiddenPath } = inject(AUTH_ROUTES);
    return inject(Router).createUrlTree([forbiddenPath], { queryParams: { role } });
  };
}
