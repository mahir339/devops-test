import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from './api.service';
import { LoginResponse, Role, User } from './models';

export interface AuthRoutes {
  /** Where unauthenticated users are sent. */
  loginPath: string;
  /** Where signed-in users without the required role are sent. */
  forbiddenPath: string;
}

export const AUTH_ROUTES = new InjectionToken<AuthRoutes>('AUTH_ROUTES', {
  providedIn: 'root',
  factory: () => ({ loginPath: '/login', forbiddenPath: '/forbidden' }),
});

/** sessionStorage key for the signed-in session. */
export const AUTH_STORAGE_KEY = new InjectionToken<string>('AUTH_STORAGE_KEY', {
  providedIn: 'root',
  factory: () => 'devops-test.session',
});

export interface AuthSession {
  accessToken: string;
  expiresAt: string;
  user: User;
}

/** Why the user was signed out; shown on the login page as ?reason=... */
export type SignOutReason = 'signed-out' | 'expired' | 'unauthorized';

/** setTimeout cannot wait longer than 2^31-1 ms; longer waits are re-armed when they fire. */
const MAX_TIMER_MS = 2_147_483_647;

/**
 * Returns the URL to go to after sign-in, or the fallback when the value is missing or not a
 * same-app path (prevents open redirects such as ?returnUrl=https://evil.example).
 */
export function safeReturnUrl(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }
  return value;
}

/**
 * Holds the signed-in session (JWT + user) in sessionStorage, so it survives a page reload
 * but not closing the tab. There is no refresh token: when the token expires the user is
 * signed out automatically and must sign in again.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly routes = inject(AUTH_ROUTES);
  private readonly storageKey = inject(AUTH_STORAGE_KEY);

  private readonly session = signal<AuthSession | null>(null);
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly expiresAt = computed(() => this.session()?.expiresAt ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimer());
    this.restore();
  }

  /**
   * Role check that matches the gateway policies: "staff" is satisfied by staff OR admin,
   * "admin" only by admin.
   */
  hasRole(role: Role): boolean {
    const roles = this.user()?.roles ?? [];
    return roles.includes(role) || (role === 'staff' && roles.includes('admin'));
  }

  /** The bearer token, or null when signed out. An expired session is ended here. */
  accessToken(): string | null {
    const current = this.session();
    if (!current) return null;
    if (isExpired(current)) {
      this.expire();
      return null;
    }
    return current.accessToken;
  }

  async login(email: string, password: string): Promise<User> {
    const response = await this.api.login(email, password);
    this.startSession(response);
    return response.user;
  }

  /** Starts a session from a login response (also useful in tests). */
  startSession(response: LoginResponse): void {
    const session: AuthSession = {
      accessToken: response.accessToken,
      expiresAt: response.expiresAt,
      user: response.user,
    };
    if (!isValidSession(session)) {
      throw new Error('The sign-in response did not contain a usable token, expiry and user.');
    }
    if (isExpired(session)) {
      throw new Error('The sign-in response contained a token that has already expired.');
    }
    this.session.set(session);
    this.persist(session);
    this.scheduleExpiry(session);
  }

  /** Re-reads the current user from GET /api/auth/me (401 is handled by the interceptor). */
  async refreshUser(): Promise<User> {
    const user = await this.api.me();
    const current = this.session();
    if (current) {
      const updated = { ...current, user };
      this.session.set(updated);
      this.persist(updated);
    }
    return user;
  }

  /** Ends the session and navigates to the login page. */
  signOut(reason: SignOutReason = 'signed-out', returnUrl?: string): Promise<boolean> {
    this.clearSession();
    const queryParams: Record<string, string> = {};
    if (reason !== 'signed-out') queryParams['reason'] = reason;
    if (returnUrl && returnUrl !== '/' && !this.isLoginUrl(returnUrl)) queryParams['returnUrl'] = returnUrl;
    return this.router.navigate([this.routes.loginPath], { queryParams });
  }

  /** Called by the auth interceptor when the API answers 401. */
  handleUnauthorized(): void {
    const current = this.router.url;
    if (this.isLoginUrl(current)) {
      this.clearSession();
      return;
    }
    void this.signOut('unauthorized', current);
  }

  /** Removes the session without navigating. */
  clearSession(): void {
    this.clearTimer();
    this.session.set(null);
    try {
      sessionStorage.removeItem(this.storageKey);
    } catch {
      // Storage can be unavailable (e.g. blocked by the browser); nothing to remove then.
    }
  }

  private expire(): void {
    if (!this.session()) return;
    void this.signOut('expired', this.router.url);
  }

  private restore(): void {
    let stored: unknown;
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      if (!raw) return;
      stored = JSON.parse(raw);
    } catch {
      this.clearSession();
      return;
    }
    if (!isValidSession(stored) || isExpired(stored)) {
      this.clearSession();
      return;
    }
    this.session.set(stored);
    this.scheduleExpiry(stored);
  }

  private persist(session: AuthSession): void {
    try {
      sessionStorage.setItem(this.storageKey, JSON.stringify(session));
    } catch {
      // Without storage the session still works until the page is reloaded.
    }
  }

  private scheduleExpiry(session: AuthSession): void {
    this.clearTimer();
    const remaining = Date.parse(session.expiresAt) - Date.now();
    this.expiryTimer = setTimeout(
      () => {
        const current = this.session();
        if (current === session && !isExpired(current)) {
          this.scheduleExpiry(current); // waited the maximum timer length; wait again
        } else if (current === session) {
          this.expire();
        }
      },
      Math.min(Math.max(remaining, 0), MAX_TIMER_MS),
    );
  }

  private clearTimer(): void {
    if (this.expiryTimer !== undefined) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = undefined;
    }
  }

  private isLoginUrl(url: string): boolean {
    const path = url.split(/[?#]/)[0];
    return path === this.routes.loginPath;
  }
}

function isExpired(session: AuthSession, now = Date.now()): boolean {
  return Date.parse(session.expiresAt) <= now;
}

function isValidSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<AuthSession>;
  return (
    typeof s.accessToken === 'string' &&
    s.accessToken.length > 0 &&
    typeof s.expiresAt === 'string' &&
    !Number.isNaN(Date.parse(s.expiresAt)) &&
    !!s.user &&
    typeof s.user === 'object' &&
    typeof s.user.email === 'string' &&
    Array.isArray(s.user.roles)
  );
}

/** Text for the login page, based on the ?reason= and ?returnUrl= query parameters. */
export function signInNotice(reason: string | null | undefined, returnUrl?: string | null): string {
  switch (reason) {
    case 'expired':
      return 'Your session expired. Please sign in again.';
    case 'unauthorized':
      return 'The API rejected your session. Please sign in again.';
    default:
      return returnUrl ? 'Please sign in to continue.' : '';
  }
}
