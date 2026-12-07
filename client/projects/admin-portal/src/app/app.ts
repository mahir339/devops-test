import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService, ConfigService } from 'api-client';
import { ConfigError, NavLink, Navbar } from 'ui-kit';

export const APP_NAME = 'DevOps Test Admin';

const ADMIN_LINKS: NavLink[] = [
  { path: '/', label: 'Dashboard', exact: true },
  { path: '/products', label: 'Products' },
  { path: '/inventory', label: 'Inventory' },
  { path: '/orders', label: 'Orders' },
  { path: '/notifications', label: 'Notifications' },
  { path: '/users', label: 'Users' },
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
  /** Links are only useful to admins; everyone else only sees the login page. */
  protected readonly links = computed(() => (this.auth.user() && this.auth.hasRole('admin') ? ADMIN_LINKS : []));

  protected signOut(): void {
    void this.auth.signOut();
  }
}
