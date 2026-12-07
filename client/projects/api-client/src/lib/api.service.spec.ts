import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';
import { ConfigService } from './config.service';
import { HealthReport, Order, Product, ServiceInfo } from './models';

const GW = 'http://gateway.test';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiService);
    TestBed.inject(ConfigService).useConfig({ apiBaseUrl: `${GW}/`, environment: 'development' });
  });

  afterEach(() => http.verify());

  it('builds every URL from apiBaseUrl', () => {
    expect(api.url('/api/products')).toBe(`${GW}/api/products`);
    expect(api.statusPath('gateway')).toBe('');
    expect(api.statusPath('notification-worker')).toBe('/status/notification-worker');
  });

  it('logs in with email and password', async () => {
    const result = api.login('staff@example.com', 'secret');
    const req = http.expectOne(`${GW}/api/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'staff@example.com', password: 'secret' });
    req.flush({ accessToken: 't', expiresAt: '2030-01-01T00:00:00Z', user: { id: 1 } });
    expect((await result).accessToken).toBe('t');
  });

  it('reads the current user and the user list', async () => {
    const me = api.me();
    http.expectOne(`${GW}/api/auth/me`).flush({ id: 1 });
    await me;
    const users = api.users();
    http.expectOne(`${GW}/api/users`).flush([]);
    expect(await users).toEqual([]);
  });

  it('gets products, optionally filtered by category', async () => {
    const products: Product[] = [{ id: 1, name: 'Mouse', category: 'Accessories', price: 10, description: '' }];
    const all = api.products();
    http.expectOne(`${GW}/api/products`).flush(products);
    expect(await all).toEqual(products);

    const filtered = api.products('Audio & Video');
    const req = http.expectOne((r) => r.url === `${GW}/api/products`);
    expect(req.request.params.get('category')).toBe('Audio & Video');
    expect(req.request.urlWithParams).toBe(`${GW}/api/products?category=Audio%20%26%20Video`);
    req.flush([]);
    await filtered;
  });

  it('creates, updates and deletes products', async () => {
    const body = { name: 'Mouse', category: 'Accessories', price: 10, description: '' };
    const created = api.createProduct(body);
    const post = http.expectOne(`${GW}/api/products`);
    expect(post.request.method).toBe('POST');
    post.flush({ id: 5, ...body });
    expect((await created).id).toBe(5);

    const updated = api.updateProduct(5, { ...body, price: 12 });
    const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${GW}/api/products/5`);
    expect(put.request.body.price).toBe(12);
    put.flush({ id: 5, ...body, price: 12 });
    expect((await updated).price).toBe(12);

    const one = api.product(5);
    http.expectOne((r) => r.method === 'GET' && r.url === `${GW}/api/products/5`).flush({ id: 5, ...body });
    await one;

    const deleted = api.deleteProduct(5);
    const del = http.expectOne((r) => r.method === 'DELETE');
    expect(del.request.url).toBe(`${GW}/api/products/5`);
    del.flush(null, { status: 204, statusText: 'No Content' });
    await deleted;
  });

  it('calls the customer endpoints', async () => {
    const request = { firstName: 'Alex', lastName: 'Rivera', email: 'alex@example.com', city: 'Austin' };
    const calls: [Promise<unknown>, string, string][] = [
      [api.customers(), 'GET', '/api/customers'],
      [api.customer(3), 'GET', '/api/customers/3'],
      [api.createCustomer(request), 'POST', '/api/customers'],
      [api.updateCustomer(3, request), 'PUT', '/api/customers/3'],
      [api.deleteCustomer(3), 'DELETE', '/api/customers/3'],
    ];
    for (const [, method, path] of calls) {
      const req = http.expectOne((r) => r.method === method && r.url === `${GW}${path}`);
      req.flush(method === 'DELETE' ? null : {});
    }
    await Promise.all(calls.map(([p]) => p));
  });

  it('reads and sets stock levels', async () => {
    const list = api.inventory();
    http.expectOne(`${GW}/api/inventory`).flush([]);
    await list;
    const one = api.stock(4);
    http.expectOne((r) => r.method === 'GET' && r.url === `${GW}/api/inventory/4`).flush({});
    await one;

    const result = api.setStock(4, 12);
    const req = http.expectOne((r) => r.method === 'PUT');
    expect(req.request.url).toBe(`${GW}/api/inventory/4`);
    expect(req.request.body).toEqual({ quantity: 12 });
    req.flush({ productId: 4, quantity: 12, updatedAt: '' });
    await result;
  });

  it('places, reads and cancels orders', async () => {
    const placed = api.placeOrder(3, [{ productId: 1, quantity: 2 }]);
    const post = http.expectOne(`${GW}/api/orders`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ customerId: 3, items: [{ productId: 1, quantity: 2 }] });
    post.flush({ id: 9 } as Order);
    expect((await placed).id).toBe(9);

    const list = api.orders();
    http.expectOne((r) => r.method === 'GET' && r.url === `${GW}/api/orders`).flush([]);
    await list;
    const one = api.order(9);
    http.expectOne(`${GW}/api/orders/9`).flush({ id: 9 });
    await one;

    const cancelled = api.cancelOrder(9);
    const cancel = http.expectOne(`${GW}/api/orders/9/cancel`);
    expect(cancel.request.method).toBe('POST');
    cancel.flush({ id: 9, status: 'Cancelled' });
    expect((await cancelled).status).toBe('Cancelled');
  });

  it('reads notifications', async () => {
    const list = api.notifications();
    http.expectOne(`${GW}/api/notifications`).flush([]);
    await list;
    const one = api.notification(2);
    http.expectOne(`${GW}/api/notifications/2`).flush({ id: 2 });
    expect((await one).id).toBe(2);
  });

  describe('platform status', () => {
    const info: ServiceInfo = {
      service: 'catalog-service',
      version: '2.0.0',
      environment: 'Development',
      hostname: 'host-1',
      buildingBlocksVersion: '1.0.0',
      timestamp: '2026-01-01T00:00:00Z',
    };
    const unhealthy: HealthReport = {
      status: 'Unhealthy',
      totalDurationMs: 12,
      checks: [{ name: 'database', status: 'Unhealthy', durationMs: 10, description: 'timeout' }],
    };

    it('reads gateway info and liveness from the gateway root', async () => {
      const result = api.serviceInfo('gateway');
      http.expectOne(`${GW}/`).flush(info);
      await result;
      const live = api.gatewayLive();
      const req = http.expectOne(`${GW}/health/live`);
      expect(req.request.responseType).toBe('text');
      req.flush('Healthy');
      expect(await live).toBe(true);
    });

    it('returns the HealthReport body of a 503 readiness response', async () => {
      const result = api.readiness('catalog');
      http
        .expectOne(`${GW}/status/catalog/health/ready`)
        .flush(unhealthy, { status: 503, statusText: 'Service Unavailable' });
      expect(await result).toEqual(unhealthy);
    });

    it('rethrows readiness errors that are not health reports', async () => {
      const result = api.readiness('gateway');
      http.expectOne(`${GW}/health/ready`).flush('Bad gateway', { status: 502, statusText: 'Bad Gateway' });
      await expect(result).rejects.toMatchObject({ status: 502 });
    });

    it('checks info and readiness independently', async () => {
      const result = api.checkService('order');
      http.expectOne(`${GW}/status/order/`).flush(info);
      http
        .expectOne(`${GW}/status/order/health/ready`)
        .flush({ title: 'Upstream down' }, { status: 502, statusText: 'Bad Gateway' });
      const check = await result;
      expect(check.info).toEqual(info);
      expect(check.health).toBeNull();
      expect(check.error).toBe('Upstream down');
    });
  });
});
