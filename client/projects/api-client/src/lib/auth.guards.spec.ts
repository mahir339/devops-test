import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authGuard, roleGuard } from './auth.guards';
import { AUTH_ROUTES, AuthService } from './auth.service';
import { ConfigService } from './config.service';
import { User } from './models';

const staff: User = { id: 2, email: 'staff@example.com', displayName: 'Sam', roles: ['staff'] };
const admin: User = { id: 1, email: 'admin@example.com', displayName: 'Ada', roles: ['admin'] };

describe('auth guards', () => {
  let auth: AuthService;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AUTH_ROUTES, useValue: { loginPath: '/sign-in', forbiddenPath: '/no-access' } },
      ],
    });
    TestBed.inject(ConfigService).useConfig({ apiBaseUrl: 'http://gateway.test', environment: 'development' });
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => sessionStorage.clear());

  function signIn(user: User): void {
    auth.startSession({ accessToken: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(), user });
  }

  function run(guard: typeof authGuard, url: string): string | true {
    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
    return result instanceof UrlTree ? result.toString() : (result as true);
  }

  it('authGuard sends anonymous users to the login page with a returnUrl', () => {
    expect(run(authGuard, '/orders/7')).toBe('/sign-in?returnUrl=%2Forders%2F7');
    expect(run(authGuard, '/')).toBe('/sign-in');
    signIn(staff);
    expect(run(authGuard, '/orders/7')).toBe(true);
  });

  it('roleGuard(admin) rejects staff and allows admins', () => {
    expect(run(roleGuard('admin'), '/users')).toBe('/sign-in?returnUrl=%2Fusers');
    signIn(staff);
    expect(run(roleGuard('admin'), '/users')).toBe('/no-access?role=admin');
    signIn(admin);
    expect(run(roleGuard('admin'), '/users')).toBe(true);
  });

  it('roleGuard(staff) accepts staff and admins', () => {
    signIn(staff);
    expect(run(roleGuard('staff'), '/customers')).toBe(true);
    signIn(admin);
    expect(run(roleGuard('staff'), '/customers')).toBe(true);
  });
});
