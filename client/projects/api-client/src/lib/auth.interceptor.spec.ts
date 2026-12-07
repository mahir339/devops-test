import type { MockInstance } from 'vitest';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { ConfigService } from './config.service';

const GW = 'http://gateway.test';
const user = { id: 2, email: 'staff@example.com', displayName: 'Sam', roles: ['staff'] };

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let auth: AuthService;
  let navigate: MockInstance<Router['navigate']>;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    TestBed.inject(ConfigService).useConfig({ apiBaseUrl: GW, environment: 'development' });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    auth.startSession({ accessToken: 'abc.def.ghi', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user });
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('adds the bearer token to gateway requests', async () => {
    const request = firstValueFrom(client.get(`${GW}/api/orders`));
    const req = http.expectOne(`${GW}/api/orders`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc.def.ghi');
    req.flush([]);
    await request;
  });

  it('never sends the token to other origins or to the login endpoint', async () => {
    const other = firstValueFrom(client.get('https://cdn.example.com/data.json'));
    const config = firstValueFrom(client.get('config.json'));
    const login = firstValueFrom(client.post(`${GW}/api/auth/login`, {}));
    for (const url of ['https://cdn.example.com/data.json', 'config.json', `${GW}/api/auth/login`]) {
      const req = http.expectOne(url);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    }
    await Promise.all([other, config, login]);
  });

  it('sends no token once signed out', async () => {
    auth.clearSession();
    const request = firstValueFrom(client.get(`${GW}/api/products`));
    const req = http.expectOne(`${GW}/api/products`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
    await request;
  });

  it('clears the session and redirects to login on 401', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/orders');
    const request = firstValueFrom(client.get(`${GW}/api/orders`));
    http.expectOne(`${GW}/api/orders`).flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'unauthorized', returnUrl: '/orders' } });
  });

  it('keeps the session on 401 from the login endpoint and on 403', async () => {
    const login = firstValueFrom(client.post(`${GW}/api/auth/login`, {}));
    http.expectOne(`${GW}/api/auth/login`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(login).rejects.toMatchObject({ status: 401 });

    const forbidden = firstValueFrom(client.get(`${GW}/api/users`));
    http.expectOne(`${GW}/api/users`).flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toMatchObject({ status: 403 });

    expect(auth.isAuthenticated()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores 401 from other origins', async () => {
    const request = firstValueFrom(client.get('https://other.example.com/x'));
    http.expectOne('https://other.example.com/x').flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(request).rejects.toBeTruthy();
    expect(auth.isAuthenticated()).toBe(true);
  });
});
