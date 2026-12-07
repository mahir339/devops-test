import { Component, computed, input } from '@angular/core';

/** Shows which environment the app is running in (from the runtime config.json). */
@Component({
  selector: 'ui-environment-badge',
  template: `
    @if (environment()) {
      <span class="badge env-badge" data-testid="env-badge" [class]="badgeClass()">{{ environment() }}</span>
    }
  `,
})
export class EnvironmentBadge {
  readonly environment = input<string | null>(null);

  protected readonly badgeClass = computed(() => {
    switch (this.environment()) {
      case 'production':
        return 'text-bg-danger';
      case 'staging':
        return 'text-bg-warning';
      default:
        return 'text-bg-secondary';
    }
  });
}
