import { TestBed } from '@angular/core/testing';
import { AccessDenied } from './access-denied/access-denied';
import { Alert } from './alert/alert';
import { ConfigError } from './config-error/config-error';
import { EnvironmentBadge } from './environment-badge/environment-badge';
import { PageHeader } from './page-header/page-header';
import { ServiceState, StatusBadge, healthState } from './status-badge/status-badge';

describe('Alert', () => {
  it('renders only when there is a message', async () => {
    const fixture = TestBed.createComponent(Alert);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.alert')).toBeNull();

    fixture.componentRef.setInput('message', 'Saved');
    fixture.componentRef.setInput('type', 'success');
    await fixture.whenStable();
    const alert = (fixture.nativeElement as HTMLElement).querySelector('.alert');
    expect(alert?.classList).toContain('alert-success');
    expect(alert?.textContent).toBe('Saved');
  });
});

describe('PageHeader', () => {
  it('shows the heading and subtitle and emits refresh', async () => {
    const fixture = TestBed.createComponent(PageHeader);
    fixture.componentRef.setInput('heading', 'Products');
    fixture.componentRef.setInput('subtitle', 'catalog-service');
    let refreshed = 0;
    fixture.componentInstance.refresh.subscribe(() => refreshed++);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Products');
    expect(el.querySelector('small')?.textContent).toBe('catalog-service');

    el.querySelector<HTMLButtonElement>('[data-testid="refresh"]')!.click();
    expect(refreshed).toBe(1);
  });

  it('can hide the refresh button', async () => {
    const fixture = TestBed.createComponent(PageHeader);
    fixture.componentRef.setInput('heading', 'Order 5');
    fixture.componentRef.setInput('showRefresh', false);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
  });
});

describe('StatusBadge', () => {
  async function render(state: ServiceState, upLabel?: string) {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('state', state);
    if (upLabel) fixture.componentRef.setInput('upLabel', upLabel);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('.badge')!;
  }

  it('colours each state', async () => {
    expect((await render('up')).classList).toContain('text-bg-success');
    expect((await render('degraded')).classList).toContain('text-bg-warning');
    expect((await render('down')).classList).toContain('text-bg-danger');
    expect((await render('loading')).classList).toContain('text-bg-secondary');
  });

  it('shows labels and supports custom ones', async () => {
    expect((await render('up')).textContent).toBe('Healthy');
    expect((await render('down')).textContent).toBe('Unreachable');
    expect((await render('loading')).textContent).toBe('Checking');
    expect((await render('up', 'Reachable')).textContent).toBe('Reachable');
  });

  it('maps health report statuses', () => {
    expect(healthState('Healthy')).toBe('up');
    expect(healthState('Degraded')).toBe('degraded');
    expect(healthState('Unhealthy')).toBe('down');
    expect(healthState(null)).toBe('down');
  });
});

describe('EnvironmentBadge', () => {
  it('colours production, staging and development differently', async () => {
    const fixture = TestBed.createComponent(EnvironmentBadge);
    const badge = async (environment: string | null) => {
      fixture.componentRef.setInput('environment', environment);
      await fixture.whenStable();
      return (fixture.nativeElement as HTMLElement).querySelector('[data-testid="env-badge"]');
    };
    expect((await badge('production'))?.classList).toContain('text-bg-danger');
    expect((await badge('staging'))?.classList).toContain('text-bg-warning');
    expect((await badge('development'))?.textContent?.trim()).toBe('development');
    expect(await badge(null)).toBeNull();
  });
});

describe('ConfigError', () => {
  it('explains the configuration problem', async () => {
    const fixture = TestBed.createComponent(ConfigError);
    fixture.componentRef.setInput('appName', 'Admin portal');
    fixture.componentRef.setInput('message', 'config.json could not be loaded: HTTP 404 Not Found.');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Admin portal cannot start');
    expect(el.querySelector('[data-testid="config-error-message"]')?.textContent).toContain('HTTP 404');
    expect(el.querySelector('pre')?.textContent).toContain('"apiBaseUrl"');
  });
});

describe('AccessDenied', () => {
  it('names the missing role', async () => {
    const fixture = TestBed.createComponent(AccessDenied);
    fixture.componentRef.setInput('role', 'admin');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('requires the admin role');
  });
});
