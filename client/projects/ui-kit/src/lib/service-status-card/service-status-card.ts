import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import type { ServiceCheck } from 'api-client';
import { ServiceState, StatusBadge, healthState } from '../status-badge/status-badge';

/** Card with a service's info (version, host, ...) and its readiness checks. */
@Component({
  selector: 'ui-service-status-card',
  imports: [DatePipe, StatusBadge],
  template: `
    <div class="card h-100" [attr.data-testid]="'service-' + name()">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-start mb-1">
          <h2 class="h6 mb-0">{{ name() }}</h2>
          <ui-status-badge [state]="state()" downLabel="Unhealthy" />
        </div>
        @if (description()) {
          <p class="small text-body-secondary mb-2">{{ description() }}</p>
        }
        @if (check()?.info; as info) {
          <dl class="row small mb-2">
            <dt class="col-5">Version</dt>
            <dd class="col-7 mb-0">{{ info.version }}</dd>
            <dt class="col-5">Environment</dt>
            <dd class="col-7 mb-0">{{ info.environment }}</dd>
            <dt class="col-5">Hostname</dt>
            <dd class="col-7 mb-0 text-break">{{ info.hostname }}</dd>
            <dt class="col-5">Building blocks</dt>
            <dd class="col-7 mb-0">{{ info.buildingBlocksVersion }}</dd>
            <dt class="col-5">Server time</dt>
            <dd class="col-7 mb-0">{{ info.timestamp | date: 'mediumTime' }}</dd>
          </dl>
        }
        @if (check()?.health; as health) {
          <ul class="list-unstyled small mb-2" aria-label="Readiness checks">
            @for (entry of health.checks; track entry.name) {
              <li class="d-flex justify-content-between gap-2">
                <span class="text-break">
                  {{ entry.name }}
                  @if (entry.description) {
                    <span class="text-body-secondary">- {{ entry.description }}</span>
                  }
                </span>
                <span class="text-nowrap" [class.text-danger]="entry.status === 'Unhealthy'">
                  {{ entry.status }} ({{ entry.durationMs }} ms)
                </span>
              </li>
            }
          </ul>
        }
        @if (check()?.error; as error) {
          <div class="small text-danger">{{ error }}</div>
        }
      </div>
    </div>
  `,
})
export class ServiceStatusCard {
  readonly name = input.required<string>();
  readonly description = input('');
  /** Null while the check is running. */
  readonly check = input<ServiceCheck | null>(null);

  protected readonly state = computed<ServiceState>(() => {
    const check = this.check();
    if (!check) return 'loading';
    return check.health ? healthState(check.health.status) : 'down';
  });
}
