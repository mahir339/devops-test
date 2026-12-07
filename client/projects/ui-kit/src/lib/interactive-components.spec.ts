import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ServiceCheck, User } from 'api-client';
import { ConfirmDialog } from './confirm-dialog/confirm-dialog';
import { LoginCredentials, LoginForm } from './login-form/login-form';
import { Navbar } from './navbar/navbar';
import { ServiceStatusCard } from './service-status-card/service-status-card';

const user: User = { id: 1, email: 'admin@example.com', displayName: 'Ada Admin', roles: ['admin'] };

describe('Navbar', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  async function render(signedIn: User | null) {
    const fixture = TestBed.createComponent(Navbar);
    fixture.componentRef.setInput('brand', 'DevOps Test Store');
    fixture.componentRef.setInput('environment', 'staging');
    fixture.componentRef.setInput('links', [
      { path: '/', label: 'Overview', exact: true },
      { path: '/products', label: 'Products' },
    ]);
    fixture.componentRef.setInput('user', signedIn);
    await fixture.whenStable();
    return fixture;
  }

  it('renders brand, environment and links', async () => {
    const el = (await render(null)).nativeElement as HTMLElement;
    expect(el.querySelector('.navbar-brand')?.textContent).toContain('DevOps Test Store');
    expect(el.querySelector('[data-testid="env-badge"]')?.textContent?.trim()).toBe('staging');
    expect(el.querySelectorAll('.nav-link').length).toBe(2);
    expect(el.querySelector('[data-testid="nav-products"]')).toBeTruthy();
  });

  it('shows sign in when anonymous, and the user with sign out when signed in', async () => {
    let el = (await render(null)).nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-sign-in"]')?.getAttribute('href')).toBe('/login');
    expect(el.querySelector('[data-testid="nav-user"]')).toBeNull();

    const fixture = await render(user);
    el = fixture.nativeElement as HTMLElement;
    let signedOut = 0;
    fixture.componentInstance.signOut.subscribe(() => signedOut++);
    expect(el.querySelector('[data-testid="nav-user"]')?.textContent).toContain('Ada Admin');
    expect(el.querySelector('[data-testid="nav-user"]')?.textContent).toContain('(admin)');
    el.querySelector<HTMLButtonElement>('[data-testid="nav-sign-out"]')!.click();
    expect(signedOut).toBe(1);
  });

  it('toggles the mobile menu', async () => {
    const fixture = await render(null);
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('.navbar-toggler')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.navbar-collapse')?.classList).toContain('show');
  });
});

describe('LoginForm', () => {
  async function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('emits trimmed credentials only when the form is valid', async () => {
    const fixture = TestBed.createComponent(LoginForm);
    const emitted: LoginCredentials[] = [];
    fixture.componentInstance.submitted.subscribe((c) => emitted.push(c));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const submit = el.querySelector<HTMLButtonElement>('[data-testid="login-submit"]')!;

    expect(submit.disabled).toBe(true);
    await type(el.querySelector('[data-testid="login-email"]')!, 'not-an-email');
    await type(el.querySelector('[data-testid="login-password"]')!, 'pw');
    await fixture.whenStable();
    expect(submit.disabled).toBe(true);

    await type(el.querySelector('[data-testid="login-email"]')!, ' staff@example.com ');
    await fixture.whenStable();
    expect(submit.disabled).toBe(false);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(emitted).toEqual([{ email: 'staff@example.com', password: 'pw' }]);
  });

  it('shows errors, notices and the busy state', async () => {
    const fixture = TestBed.createComponent(LoginForm);
    fixture.componentRef.setInput('error', 'Invalid email or password.');
    fixture.componentRef.setInput('notice', 'Your session expired.');
    fixture.componentRef.setInput('busy', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="login-error"] .alert-danger')?.textContent).toContain('Invalid email');
    expect(el.querySelector('[data-testid="login-notice"] .alert-info')?.textContent).toContain('expired');
    expect(el.querySelector('[data-testid="login-submit"]')?.textContent).toContain('Signing in...');
  });
});

describe('ConfirmDialog', () => {
  it('renders only when open and emits confirm / cancel', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    let confirmed = 0;
    let cancelled = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="confirm-dialog"]')).toBeNull();

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('message', 'Cancel order #5?');
    fixture.componentRef.setInput('confirmLabel', 'Cancel order');
    await fixture.whenStable();
    expect(el.querySelector('.modal-body')?.textContent).toContain('Cancel order #5?');
    el.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-confirm"]')!.click();
    el.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-cancel"]')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(confirmed).toBe(1);
    expect(cancelled).toBe(2);
  });

  it('disables the buttons while busy', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('busy', true);
    await fixture.whenStable();
    const confirm = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="confirm-dialog-confirm"]',
    )!;
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent).toContain('Working...');
  });
});

describe('ServiceStatusCard', () => {
  async function render(check: ServiceCheck | null) {
    const fixture = TestBed.createComponent(ServiceStatusCard);
    fixture.componentRef.setInput('name', 'catalog-service');
    fixture.componentRef.setInput('check', check);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows checking while loading', async () => {
    expect((await render(null)).querySelector('.badge')?.textContent).toBe('Checking');
  });

  it('shows info and readiness checks', async () => {
    const el = await render({
      info: {
        service: 'catalog-service',
        version: '2.1.0',
        environment: 'Staging',
        hostname: 'catalog-7f9c',
        buildingBlocksVersion: '1.4.0',
        timestamp: '2026-01-01T10:00:00Z',
      },
      health: {
        status: 'Degraded',
        totalDurationMs: 30,
        checks: [{ name: 'database', status: 'Degraded', durationMs: 25, description: 'slow' }],
      },
      error: '',
    });
    expect(el.querySelector('[data-testid="service-catalog-service"]')).toBeTruthy();
    expect(el.querySelector('.badge')?.textContent).toBe('Degraded');
    expect(el.textContent).toContain('2.1.0');
    expect(el.textContent).toContain('catalog-7f9c');
    expect(el.textContent).toContain('database');
    expect(el.textContent).toContain('Degraded (25 ms)');
  });

  it('shows unhealthy with the error when readiness failed', async () => {
    const el = await render({ info: null, health: null, error: 'Cannot reach the gateway' });
    expect(el.querySelector('.badge')?.textContent).toBe('Unhealthy');
    expect(el.querySelector('.text-danger')?.textContent).toContain('Cannot reach the gateway');
  });
});
