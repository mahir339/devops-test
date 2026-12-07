import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, CustomerRequest, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

/** Create (/customers/new) or edit (/customers/:id/edit) a customer. */
@Component({
  selector: 'app-customer-form',
  imports: [FormsModule, RouterLink, PageHeader, Alert],
  templateUrl: './customer-form.html',
})
export class CustomerForm {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  /** Route parameter; undefined when creating. */
  readonly id = input<string>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly model = signal<CustomerRequest>(emptyCustomer());

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  protected isEdit(): boolean {
    return !!this.id();
  }

  protected update(field: keyof CustomerRequest, value: string): void {
    this.model.update((m) => ({ ...m, [field]: value }));
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    const request = trimmed(this.model());
    try {
      const id = this.id();
      if (id) {
        await this.api.updateCustomer(Number(id), request);
      } else {
        await this.api.createCustomer(request);
      }
      await this.router.navigateByUrl('/customers');
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(id: string | undefined): Promise<void> {
    if (!id) {
      this.model.set(emptyCustomer());
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const customer = await this.api.customer(Number(id));
      this.model.set({
        firstName: customer.firstName,
        lastName: customer.lastName,
        email: customer.email,
        city: customer.city,
      });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}

function emptyCustomer(): CustomerRequest {
  return { firstName: '', lastName: '', email: '', city: '' };
}

function trimmed(request: CustomerRequest): CustomerRequest {
  return {
    firstName: request.firstName.trim(),
    lastName: request.lastName.trim(),
    email: request.email.trim(),
    city: request.city.trim(),
  };
}
