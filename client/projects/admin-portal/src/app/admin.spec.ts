import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService, ConfigService, Order } from 'api-client';
import { ADMIN, GW, STAFF, setup, settle, text } from '../testing/test-helpers';
import { App } from './app';
import { LoginPage } from './features/login/login-page';
import { Notifications } from './features/notifications/notifications';
import { Orders } from './features/orders/orders';

const ORDER: Order = {
  id: 5,
  customerId: 7,
  customerName: 'Alex Rivera',
  items: [],
  total: 10,
  status: 'Confirmed',
  createdAt: '2026-01-01T00:00:00Z',
  cancelledAt: null,
};

describe('admin portal', () => {
  let http: HttpTestingController;

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('shows admin links and the environment for an admin', async () => {
    http = setup({ user: ADMIN });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.nav-link').length).toBe(6);
    expect(text(el, 'env-badge')).toBe('production');
  });

  it('shows the configuration error screen when config.json is invalid', async () => {
    http = setup();
    const config = TestBed.inject(ConfigService);
    config.status.set('error');
    config.loadError.set('config.json is invalid');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(text(fixture.nativeElement, 'config-error-message')).toBe('config.json is invalid');
  });

  async function login(user: typeof ADMIN) {
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    for (const [id, value] of [
      ['login-email', user.email],
      ['login-password', 'from-test'],
    ]) {
      const input = el.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${GW}/api/auth/login`).flush({
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user,
    });
    await settle(fixture);
    return { el, navigateByUrl };
  }

  it('signs in admins', async () => {
    http = setup();
    const { navigateByUrl } = await login(ADMIN);
    expect(navigateByUrl).toHaveBeenCalledWith('/');
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(true);
  });

  it('rejects non-admin users with a clear message', async () => {
    http = setup();
    const { el, navigateByUrl } = await login(STAFF);
    expect(text(el, 'login-error')).toContain('Admin role required');
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });

  it('cancels an order after confirmation', async () => {
    http = setup({ user: ADMIN });
    const fixture = TestBed.createComponent(Orders);
    http.expectOne(`${GW}/api/orders`).flush([ORDER]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    el.querySelector<HTMLButtonElement>('[data-testid="order-cancel"]')!.click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-confirm"]')!.click();
    http
      .expectOne(`${GW}/api/orders/5/cancel`)
      .flush({ ...ORDER, status: 'Cancelled', cancelledAt: '2026-01-02T00:00:00Z' });
    await settle(fixture);
    expect(text(el, 'order-status')).toBe('Cancelled');
    expect(el.querySelector('[data-testid="order-cancel"]')).toBeNull();
  });

  it('lists notifications with type and order id', async () => {
    http = setup({ user: ADMIN });
    const fixture = TestBed.createComponent(Notifications);
    http.expectOne(`${GW}/api/notifications`).flush([
      { id: 2, recipient: 'a@example.com', subject: 's', message: 'm', channel: 'Email', type: 'OrderCancelled', orderId: 5, createdAt: '' },
      { id: 1, recipient: 'a@example.com', subject: 's', message: 'm', channel: 'Email', type: 'OrderConfirmed', orderId: 5, createdAt: '' },
    ]);
    await fixture.whenStable();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="notification-row"]')];
    expect(rows.map((r) => `${r.getAttribute('data-type')}:${r.getAttribute('data-order-id')}`)).toEqual([
      'OrderCancelled:5',
      'OrderConfirmed:5',
    ]);
  });
});
