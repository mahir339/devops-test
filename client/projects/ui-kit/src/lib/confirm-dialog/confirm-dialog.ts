import { Component, input, output } from '@angular/core';

/** Bootstrap-styled modal asking the user to confirm an action. Escape cancels. */
@Component({
  selector: 'ui-confirm-dialog',
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    @if (open()) {
      <div
        class="modal d-block"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        data-testid="confirm-dialog"
      >
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h2 class="modal-title h5" id="confirm-dialog-title">{{ heading() }}</h2>
            </div>
            <div class="modal-body">
              <p class="mb-0">{{ message() }}</p>
              <ng-content />
            </div>
            <div class="modal-footer">
              <button
                type="button"
                class="btn btn-outline-secondary"
                data-testid="confirm-dialog-cancel"
                [disabled]="busy()"
                (click)="cancel()"
              >
                {{ cancelLabel() }}
              </button>
              <button
                type="button"
                data-testid="confirm-dialog-confirm"
                [class]="'btn ' + confirmClass()"
                [disabled]="busy()"
                (click)="confirmed.emit()"
              >
                {{ busy() ? 'Working...' : confirmLabel() }}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-backdrop show"></div>
    }
  `,
})
export class ConfirmDialog {
  readonly open = input(false);
  readonly heading = input('Are you sure?');
  readonly message = input('');
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly confirmClass = input('btn-danger');
  readonly busy = input(false);
  readonly confirmed = output();
  readonly cancelled = output();

  protected cancel(): void {
    if (this.open() && !this.busy()) this.cancelled.emit();
  }
}
