import { Component, computed, inject, signal } from '@angular/core';
import { ApiService, PLATFORM_SERVICES, ServiceCheck, ServiceDefinition } from 'api-client';
import { PageHeader, ServiceStatusCard } from 'ui-kit';

interface StatusCard {
  service: ServiceDefinition;
  check: ServiceCheck | null;
}

/** Status grid: info + readiness of the gateway and every backend service. */
@Component({
  selector: 'app-dashboard',
  imports: [PageHeader, ServiceStatusCard],
  template: `
    <ui-page-header heading="Dashboard" subtitle="platform status through the API gateway" (refresh)="load()" />
    <p class="small" data-testid="status-summary">
      {{ summary().healthy }} of {{ cards().length }} healthy
      @if (summary().degraded) {
        , {{ summary().degraded }} degraded
      }
      @if (summary().down) {
        , <span class="text-danger">{{ summary().down }} unhealthy or unreachable</span>
      }
      @if (summary().pending) {
        ({{ summary().pending }} still checking)
      }
    </p>
    <div class="row g-3">
      @for (card of cards(); track card.service.key) {
        <div class="col-12 col-md-6 col-xl-3">
          <ui-service-status-card
            [name]="card.service.name"
            [description]="card.service.description"
            [check]="card.check"
          />
        </div>
      }
    </div>
  `,
})
export class Dashboard {
  private readonly api = inject(ApiService);

  protected readonly cards = signal<StatusCard[]>([]);
  protected readonly summary = computed(() => {
    const result = { healthy: 0, degraded: 0, down: 0, pending: 0 };
    for (const { check } of this.cards()) {
      if (!check) result.pending++;
      else if (check.health?.status === 'Healthy') result.healthy++;
      else if (check.health?.status === 'Degraded') result.degraded++;
      else result.down++;
    }
    return result;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.cards.set(PLATFORM_SERVICES.map((service) => ({ service, check: null })));
    for (const service of PLATFORM_SERVICES) {
      void this.api.checkService(service.key).then((check) =>
        this.cards.update((cards) => cards.map((c) => (c.service.key === service.key ? { ...c, check } : c))),
      );
    }
  }
}
