import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, AuthService, Customer, errorMessage } from 'api-client';
import { Alert, ConfirmDialog, PageHeader } from 'ui-kit';

/** Customer list. Deleting is admin-only (the gateway enforces it; the button is hidden for staff). */
@Component({
  selector: 'app-customers',
  imports: [DatePipe, RouterLink, PageHeader, Alert, ConfirmDialog],
  templateUrl: './customers.html',
})
export class Customers {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly customers = signal<Customer[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly toDelete = signal<Customer | null>(null);
  protected readonly deleting = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.customers.set(await this.api.customers());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const customer = this.toDelete();
    if (!customer) return;
    this.deleting.set(true);
    try {
      await this.api.deleteCustomer(customer.id);
      this.customers.update((list) => list.filter((c) => c.id !== customer.id));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.deleting.set(false);
      this.toDelete.set(null);
    }
  }
}
