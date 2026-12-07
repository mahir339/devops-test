import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, Order, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';
import { OrderStatusBadge } from './order-status';

@Component({
  selector: 'app-order-detail',
  imports: [CurrencyPipe, DatePipe, RouterLink, PageHeader, Alert, OrderStatusBadge],
  templateUrl: './order-detail.html',
})
export class OrderDetail {
  private readonly api = inject(ApiService);

  /** Route parameter. */
  readonly id = input.required<string>();
  /** ?placed=1 after the order was just placed. */
  readonly placed = input<string>();

  protected readonly order = signal<Order | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  async load(id = this.id()): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.order.set(await this.api.order(Number(id)));
    } catch (error) {
      this.order.set(null);
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
