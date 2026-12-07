import { Component, input, output, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { User } from 'api-client';
import { EnvironmentBadge } from '../environment-badge/environment-badge';

export interface NavLink {
  path: string;
  label: string;
  /** Match the path exactly for the active state (use for "/"). */
  exact?: boolean;
}

/** Top navigation bar: brand + environment badge, links, signed-in user and sign out. */
@Component({
  selector: 'ui-navbar',
  imports: [RouterLink, RouterLinkActive, EnvironmentBadge],
  templateUrl: './navbar.html',
})
export class Navbar {
  readonly brand = input.required<string>();
  readonly environment = input<string | null>(null);
  readonly links = input<NavLink[]>([]);
  readonly user = input<User | null>(null);
  /** Route of the login page; shows a "Sign in" button when nobody is signed in. Null hides it. */
  readonly signInPath = input<string | null>('/login');
  readonly signOut = output();

  protected readonly menuOpen = signal(false);

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }
}
