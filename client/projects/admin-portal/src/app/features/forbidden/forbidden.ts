import { Component, inject, input } from '@angular/core';
import { AuthService } from 'api-client';
import { AccessDenied } from 'ui-kit';

@Component({
  selector: 'app-forbidden',
  imports: [AccessDenied],
  template: `
    <ui-access-denied [role]="role()">
      <button type="button" class="btn btn-primary mt-3" (click)="switchAccount()">Sign in as another user</button>
    </ui-access-denied>
  `,
})
export class Forbidden {
  private readonly auth = inject(AuthService);

  /** ?role= query parameter set by roleGuard. */
  readonly role = input<string>();

  protected switchAccount(): void {
    void this.auth.signOut();
  }
}
