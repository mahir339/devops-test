import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PLATFORM_SERVICES } from 'api-client';
import { GW, STAFF, setup } from '../../../testing/test-helpers';
import { Overview } from './overview';

describe('Overview', () => {
  let http: HttpTestingController;

  beforeEach(() => (http = setup({ user: STAFF })));

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('checks info and readiness of the gateway and every service', async () => {
    const fixture = TestBed.createComponent(Overview);
    const el = fixture.nativeElement as HTMLElement;

    for (const service of PLATFORM_SERVICES) {
      const base = service.key === 'gateway' ? GW : `${GW}/status/${service.key}`;
      http.expectOne(`${base}/`).flush({
        service: service.name,
        version: '2.0.0',
        environment: 'Staging',
        hostname: `${service.key}-host`,
        buildingBlocksVersion: '1.0.0',
        timestamp: '2026-01-01T00:00:00Z',
      });
      const ready = http.expectOne(`${base}/health/ready`);
      if (service.key === 'inventory') {
        ready.flush(
          { status: 'Unhealthy', totalDurationMs: 5, checks: [{ name: 'database', status: 'Unhealthy', durationMs: 5, description: null }] },
          { status: 503, statusText: 'Service Unavailable' },
        );
      } else {
        ready.flush({ status: 'Healthy', totalDurationMs: 1, checks: [] });
      }
    }
    await fixture.whenStable();

    expect(el.querySelectorAll('ui-service-status-card').length).toBe(PLATFORM_SERVICES.length);
    const badge = (name: string) =>
      el.querySelector(`[data-testid="service-${name}"] .badge`)?.getAttribute('data-state');
    expect(badge('api-gateway')).toBe('up');
    expect(badge('notification-worker')).toBe('up');
    expect(badge('inventory-service')).toBe('down');
  });
});
