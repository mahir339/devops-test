import type { MockInstance } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AUTH_STORAGE_KEY, AuthService, AuthSession, safeReturnUrl, signInNotice } from './auth.service';
import { ConfigService } from './config.service';
import { LoginResponse, User } from './models';

const GW = 'http://gateway.test';
const KEY = 'test.session';
const STAFF: User = { id: 2, email: 'staff@example.com', displayName: 'Sam Staff', roles: ['staff'] };
const ADMIN: User = { id: 1, email: 'admin@example.com', displayName: 'Ada Admin', roles: ['admin'] };

function inMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function response(user: User, expiresAt = inMinutes(60)): LoginResponse {
  return { accessToken: `token-for-${user.id}`, expiresAt, user };
}

describe('AuthService', () => {
  let http: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;

  function setup(): AuthService {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AUTH_STORAGE_KEY, useValue: KEY },
      ],
    });
    TestBed.inject(ConfigService).useConfig({ apiBaseUrl: GW, environment: 'development' });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => sessionStorage.clear());

  afterEach(() => {
    http?.verify();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('logs in, keeps the session in sessionStorage and exposes signals', async () => {
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(false);

    const login = auth.login('staff@example.com', 'pw');
    http.expectOne(`${GW}/api/auth/login`).flush(response(STAFF));
    expect(await login).toEqual(STAFF);

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.user()).toEqual(STAFF);
    expect(auth.accessToken()).toBe('token-for-2');
    const stored = JSON.parse(sessionStorage.getItem(KEY)!) as AuthSession;
    expect(stored.user.email).toBe('staff@example.com');
  });

  it('does not start a session when the login fails', async () => {
    const auth = setup();
    const login = auth.login('staff@example.com', 'wrong');
    http.expectOne(`${GW}/api/auth/login`).flush({ title: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });
    await expect(login).rejects.toMatchObject({ status: 401 });
    expect(auth.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('rejects unusable or already expired login responses', () => {
    const auth = setup();
    expect(() => auth.startSession({ ...response(STAFF), accessToken: '' })).toThrow(/usable token/);
    expect(() => auth.startSession(response(STAFF, inMinutes(-1)))).toThrow(/already expired/);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('applies the gateway role policies (admin satisfies staff)', () => {
    const auth = setup();
    auth.startSession(response(STAFF));
    expect(auth.hasRole('staff')).toBe(true);
    expect(auth.hasRole('admin')).toBe(false);

    auth.startSession(response(ADMIN));
    expect(auth.hasRole('staff')).toBe(true);
    expect(auth.hasRole('admin')).toBe(true);
  });

  it('restores a valid session after a reload', () => {
    sessionStorage.setItem(KEY, JSON.stringify(response(ADMIN)));
    const auth = setup();
    expect(auth.user()).toEqual(ADMIN);
  });

  it('discards expired or corrupt stored sessions', () => {
    sessionStorage.setItem(KEY, JSON.stringify(response(ADMIN, inMinutes(-5))));
    expect(setup().isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();

    TestBed.resetTestingModule();
    sessionStorage.setItem(KEY, '{not json');
    expect(setup().isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('signs out automatically when the token expires', async () => {
    vi.useFakeTimers();
    const auth = setup();
    auth.startSession(response(STAFF, inMinutes(30)));

    await vi.advanceTimersByTimeAsync(29 * 60_000);
    expect(auth.isAuthenticated()).toBe(true);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(auth.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'expired' } });
  });

  it('treats a token as gone once it has expired, even before the timer fires', () => {
    vi.useFakeTimers();
    const auth = setup();
    auth.startSession(response(STAFF, inMinutes(1)));
    vi.setSystemTime(Date.now() + 2 * 60_000);
    expect(auth.accessToken()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('signs out to the login page with an optional reason and returnUrl', async () => {
    const auth = setup();
    auth.startSession(response(STAFF));
    await auth.signOut();
    expect(navigate).toHaveBeenLastCalledWith(['/login'], { queryParams: {} });
    expect(auth.isAuthenticated()).toBe(false);

    await auth.signOut('unauthorized', '/orders/5');
    expect(navigate).toHaveBeenLastCalledWith(['/login'], {
      queryParams: { reason: 'unauthorized', returnUrl: '/orders/5' },
    });
  });

  it('handles 401 by clearing the session, without redirect loops on the login page', () => {
    const auth = setup();
    const router = TestBed.inject(Router);
    auth.startSession(response(STAFF));

    vi.spyOn(router, 'url', 'get').mockReturnValue('/login?returnUrl=%2Forders');
    auth.handleUnauthorized();
    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    auth.startSession(response(STAFF));
    vi.spyOn(router, 'url', 'get').mockReturnValue('/customers');
    auth.handleUnauthorized();
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { reason: 'unauthorized', returnUrl: '/customers' },
    });
  });

  it('refreshes the user from /api/auth/me', async () => {
    const auth = setup();
    auth.startSession(response(STAFF));
    const refreshed = auth.refreshUser();
    http.expectOne(`${GW}/api/auth/me`).flush({ ...STAFF, displayName: 'Renamed' });
    await refreshed;
    expect(auth.user()?.displayName).toBe('Renamed');
    expect((JSON.parse(sessionStorage.getItem(KEY)!) as AuthSession).user.displayName).toBe('Renamed');
  });
});

describe('safeReturnUrl', () => {
  it('only allows same-app paths', () => {
    expect(safeReturnUrl('/orders/5?tab=items')).toBe('/orders/5?tab=items');
    expect(safeReturnUrl(null)).toBe('/');
    expect(safeReturnUrl('https://evil.example')).toBe('/');
    expect(safeReturnUrl('//evil.example')).toBe('/');
    expect(safeReturnUrl('/\\evil.example')).toBe('/');
    expect(safeReturnUrl('javascript:alert(1)', '/home')).toBe('/home');
  });
});

describe('signInNotice', () => {
  it('explains why the login page is shown', () => {
    expect(signInNotice('expired')).toContain('expired');
    expect(signInNotice('unauthorized')).toContain('rejected');
    expect(signInNotice(null, '/orders')).toBe('Please sign in to continue.');
    expect(signInNotice(undefined)).toBe('');
  });
});
