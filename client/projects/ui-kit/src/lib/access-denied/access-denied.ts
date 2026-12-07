import { Component, input } from '@angular/core';

/**
 * Shown when a signed-in user lacks the role a page requires. Routed directly; with
 * withComponentInputBinding() the ?role= query parameter fills the "role" input.
 */
@Component({
  selector: 'ui-access-denied',
  template: `
    <div class="card mx-auto mt-4" style="max-width: 32rem" data-testid="access-denied">
      <div class="card-body">
        <h1 class="h4">Access denied</h1>
        <p class="mb-0">
          @if (role()) {
            This page requires the <strong>{{ role() }}</strong> role.
          } @else {
            You do not have permission to view this page.
          }
          Sign in with an account that has the required role.
        </p>
        <ng-content />
      </div>
    </div>
  `,
})
export class AccessDenied {
  readonly role = input<string | null | undefined>('');
}
