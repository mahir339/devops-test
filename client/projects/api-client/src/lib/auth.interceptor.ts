import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { ConfigService } from './config.service';

export const AUTH_LOGIN_ENDPOINT = '/api/auth/login';

/**
 * For requests to the API gateway only (never to other origins):
 * - adds "Authorization: Bearer <token>" when signed in;
 * - on 401 (except from the login call itself, where 401 just means wrong credentials)
 *   clears the session and sends the user to /login?returnUrl=<current page>.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const config = inject(ConfigService);
  if (!config.isApiRequest(req.url)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const isLogin = req.url.split('?')[0] === config.apiUrl(AUTH_LOGIN_ENDPOINT);
  const token = isLogin ? null : auth.accessToken();
  const request =
    token && !req.headers.has('Authorization')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && !isLogin) {
        auth.handleUnauthorized();
      }
      return throwError(() => error);
    }),
  );
};
