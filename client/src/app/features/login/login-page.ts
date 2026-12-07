import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, loginErrorMessage, safeReturnUrl, signInNotice } from 'api-client';
import { LoginCredentials, LoginForm } from 'ui-kit';

/** Staff sign-in. Any staff or admin account can use the store app. */
@Component({
  selector: 'app-login-page',
  imports: [LoginForm],
  template: `
    <ui-login-form
      heading="Sign in"
      subheading="DevOps Test Store - staff and admin accounts"
      [busy]="busy()"
      [error]="error()"
      [notice]="notice()"
      (submitted)="signIn($event)"
    />
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Query parameters (bound by withComponentInputBinding). */
  readonly returnUrl = input<string>();
  readonly reason = input<string>();

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = computed(() => (this.error() ? '' : signInNotice(this.reason(), this.returnUrl())));

  protected async signIn(credentials: LoginCredentials): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(credentials.email, credentials.password);
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error) {
      this.error.set(loginErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
