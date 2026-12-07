import { Component, inject, signal } from '@angular/core';
import { ApiService, User, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

/** Read-only list of identity-service users. */
@Component({
  selector: 'app-users',
  imports: [PageHeader, Alert],
  template: `
    <ui-page-header heading="Users" subtitle="identity-service (read-only)" (refresh)="load()" />
    <ui-alert [message]="error()" />
    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Roles</th>
            </tr>
          </thead>
          <tbody>
            @for (u of users(); track u.id) {
              <tr data-testid="user-row">
                <td>{{ u.id }}</td>
                <td>{{ u.displayName }}</td>
                <td>{{ u.email }}</td>
                <td>
                  @for (role of u.roles; track role) {
                    <span class="badge me-1" [class]="role === 'admin' ? 'text-bg-dark' : 'text-bg-light'">{{ role }}</span>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="4" class="text-center text-body-secondary py-4">
                  {{ loading() ? 'Loading...' : 'No users.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class Users {
  private readonly api = inject(ApiService);

  protected readonly users = signal<User[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.users.set(await this.api.users());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
