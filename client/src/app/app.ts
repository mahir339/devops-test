import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService, ConfigService } from 'api-client';
import { ConfigError, NavLink, Navbar } from 'ui-kit';

export const APP_NAME = 'DevOps Test Store';

const PUBLIC_LINKS: NavLink[] = [{ path: '/products', label: 'Products' }];

const STAFF_LINKS: NavLink[] = [
  { path: '/', label: 'Overview', exact: true },
  { path: '/products', label: 'Products' },
  { path: '/customers', label: 'Customers' },
  { path: '/orders', label: 'Orders' },
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, ConfigError],
  templateUrl: './app.html',
})
export class App {
  protected readonly appName = APP_NAME;
  protected readonly config = inject(ConfigService);
  protected readonly auth = inject(AuthService);
  protected readonly links = computed(() => (this.auth.isAuthenticated() ? STAFF_LINKS : PUBLIC_LINKS));

  protected signOut(): void {
    void this.auth.signOut();
  }
}
