import { Component, inject, signal } from '@angular/core';
import { ApiService, PLATFORM_SERVICES, ServiceCheck, ServiceDefinition } from 'api-client';
import { PageHeader, ServiceStatusCard } from 'ui-kit';

interface StatusCard {
  service: ServiceDefinition;
  check: ServiceCheck | null;
}

/** Info and readiness of the gateway and every backend service (via /status/{service}/...). */
@Component({
  selector: 'app-overview',
  imports: [PageHeader, ServiceStatusCard],
  template: `
    <ui-page-header heading="Platform status" subtitle="through the API gateway" (refresh)="load()" />
    <div class="row g-3">
      @for (card of cards(); track card.service.key) {
        <div class="col-12 col-md-6 col-xl-4">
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
export class Overview {
  private readonly api = inject(ApiService);

  protected readonly cards = signal<StatusCard[]>([]);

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
