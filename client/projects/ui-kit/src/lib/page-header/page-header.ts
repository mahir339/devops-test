import { Component, input, output } from '@angular/core';

/**
 * Page title with an optional subtitle (e.g. the backing service), a Refresh button and a slot
 * for extra actions: <ui-page-header heading="Orders"><a class="btn ...">New</a></ui-page-header>
 */
@Component({
  selector: 'ui-page-header',
  template: `
    <div class="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">
        {{ heading() }}
        @if (subtitle()) {
          <small class="text-body-secondary fs-6">{{ subtitle() }}</small>
        }
      </h1>
      <div class="d-flex gap-2">
        <ng-content />
        @if (showRefresh()) {
          <button type="button" class="btn btn-outline-secondary btn-sm" data-testid="refresh" (click)="refresh.emit()">
            Refresh
          </button>
        }
      </div>
    </div>
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly showRefresh = input(true);
  readonly refresh = output();
}
