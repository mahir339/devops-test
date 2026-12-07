import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, Order, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';
import { OrderStatusBadge } from './order-status';

@Component({
  selector: 'app-order-list',
  imports: [CurrencyPipe, DatePipe, RouterLink, PageHeader, Alert, OrderStatusBadge],
  template: `
    <ui-page-header heading="Orders" subtitle="order-service" (refresh)="load()">
      <a class="btn btn-primary btn-sm" routerLink="/orders/new" data-testid="order-new">Place order</a>
    </ui-page-header>

    <ui-alert [message]="error()" />

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Customer</th>
              <th>Items</th>
              <th class="text-end">Total</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr data-testid="order-row" [attr.data-order-id]="o.id">
                <td><a [routerLink]="['/orders', o.id]">#{{ o.id }}</a></td>
                <td>{{ o.customerName }}</td>
                <td class="small">
                  @for (item of o.items; track item.productId) {
                    <div>{{ item.quantity }} x {{ item.productName }}</div>
                  }
                </td>
                <td class="text-end">{{ o.total | currency: 'USD' }}</td>
                <td><app-order-status [status]="o.status" /></td>
                <td class="small">{{ o.createdAt | date: 'short' }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="text-center text-body-secondary py-4">
                  {{ loading() ? 'Loading...' : 'No orders yet.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class OrderList {
  private readonly api = inject(ApiService);

  protected readonly orders = signal<Order[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.orders.set(await this.api.orders());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
