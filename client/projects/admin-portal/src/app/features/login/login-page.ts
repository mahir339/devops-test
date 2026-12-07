import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, loginErrorMessage, safeReturnUrl, signInNotice } from 'api-client';
import { LoginCredentials, LoginForm } from 'ui-kit';

/**
 * Admin sign-in. identity-service happily signs in staff users too, so the role is checked
 * here: a non-admin session is discarded immediately with a clear message.
 */
@Component({
  selector: 'app-login-page',
  imports: [LoginForm],
  template: `
    <ui-login-form
      heading="Admin sign-in"
      subheading="DevOps Test Admin - admin accounts only"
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
      const user = await this.auth.login(credentials.email, credentials.password);
      if (!this.auth.hasRole('admin')) {
        this.auth.clearSession();
        this.error.set(
          `Admin role required. ${user.email} has the role(s) "${user.roles.join(', ') || 'none'}" and cannot use the admin portal.`,
        );
        return;
      }
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error) {
      this.error.set(loginErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
