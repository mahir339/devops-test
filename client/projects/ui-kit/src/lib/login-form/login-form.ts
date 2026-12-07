import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Alert } from '../alert/alert';

export interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Presentational sign-in form. The page that hosts it calls the API and passes back
 * busy / error / notice; this component only collects and validates the input.
 */
@Component({
  selector: 'ui-login-form',
  imports: [FormsModule, Alert],
  template: `
    <div class="card mx-auto mt-4" style="max-width: 26rem">
      <div class="card-body p-4">
        <h1 class="h4 mb-1">{{ heading() }}</h1>
        @if (subheading()) {
          <p class="text-body-secondary small">{{ subheading() }}</p>
        }
        <ui-alert type="info" [message]="notice()" data-testid="login-notice" />
        <ui-alert [message]="error()" data-testid="login-error" />
        <form #form="ngForm" (ngSubmit)="submit(form.valid)" novalidate>
          <div class="mb-3">
            <label class="form-label" for="login-email">Email</label>
            <input
              id="login-email"
              class="form-control"
              type="email"
              name="email"
              autocomplete="username"
              data-testid="login-email"
              required
              email
              [(ngModel)]="credentials.email"
            />
          </div>
          <div class="mb-3">
            <label class="form-label" for="login-password">Password</label>
            <input
              id="login-password"
              class="form-control"
              type="password"
              name="password"
              autocomplete="current-password"
              data-testid="login-password"
              required
              [(ngModel)]="credentials.password"
            />
          </div>
          <button
            class="btn btn-primary w-100"
            type="submit"
            data-testid="login-submit"
            [disabled]="busy() || !form.valid"
          >
            {{ busy() ? 'Signing in...' : 'Sign in' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class LoginForm {
  readonly heading = input('Sign in');
  readonly subheading = input('');
  readonly busy = input(false);
  readonly error = input<string | null>('');
  readonly notice = input<string | null>('');
  readonly submitted = output<LoginCredentials>();

  protected readonly credentials: LoginCredentials = { email: '', password: '' };

  protected submit(valid: boolean | null): void {
    if (!valid || this.busy()) return;
    this.submitted.emit({ email: this.credentials.email.trim(), password: this.credentials.password });
  }
}
