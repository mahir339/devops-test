import { Component, computed, input } from '@angular/core';
import type { HealthStatus } from 'api-client';

export type ServiceState = 'loading' | 'up' | 'degraded' | 'down';

/** Maps a HealthReport status from the API to a badge state. */
export function healthState(status: HealthStatus | null | undefined): ServiceState {
  switch (status) {
    case 'Healthy':
      return 'up';
    case 'Degraded':
      return 'degraded';
    default:
      return 'down';
  }
}

/** Coloured badge for a service, dependency or health check status. */
@Component({
  selector: 'ui-status-badge',
  template: `<span class="badge" [class]="badgeClass()" [attr.data-state]="state()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly state = input.required<ServiceState>();
  readonly upLabel = input('Healthy');
  readonly degradedLabel = input('Degraded');
  readonly downLabel = input('Unreachable');

  protected readonly label = computed(() => {
    switch (this.state()) {
      case 'up':
        return this.upLabel();
      case 'degraded':
        return this.degradedLabel();
      case 'down':
        return this.downLabel();
      default:
        return 'Checking';
    }
  });

  protected readonly badgeClass = computed(() => {
    switch (this.state()) {
      case 'up':
        return 'text-bg-success';
      case 'degraded':
        return 'text-bg-warning';
      case 'down':
        return 'text-bg-danger';
      default:
        return 'text-bg-secondary';
    }
  });
}
