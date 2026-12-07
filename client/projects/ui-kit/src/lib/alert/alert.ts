import { Component, input } from '@angular/core';

export type AlertType = 'danger' | 'warning' | 'success' | 'info';

/** Bootstrap alert that renders only when there is a message. */
@Component({
  selector: 'ui-alert',
  template: `
    @if (message()) {
      <div class="alert" [class]="'alert-' + type()" role="alert">{{ message() }}</div>
    }
  `,
})
export class Alert {
  readonly message = input<string | null | undefined>('');
  readonly type = input<AlertType>('danger');
}
