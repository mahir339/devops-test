import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, Order, errorMessage } from 'api-client';
import { Alert, ConfirmDialog, PageHeader } from 'ui-kit';

/**
 * All orders, newest first. Cancelling releases the reserved stock and publishes an
 * OrderCancelled event; the notification for it arrives asynchronously.
 */
@Component({
  selector: 'app-orders',
  imports: [CurrencyPipe, DatePipe, PageHeader, Alert, ConfirmDialog],
  templateUrl: './orders.html',
})
export class Orders {
  private readonly api = inject(ApiService);

  protected readonly orders = signal<Order[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly toCancel = signal<Order | null>(null);
  protected readonly cancelling = signal(false);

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

  protected async confirmCancel(): Promise<void> {
    const order = this.toCancel();
    if (!order) return;
    this.cancelling.set(true);
    this.error.set('');
    this.success.set('');
    try {
      const cancelled = await this.api.cancelOrder(order.id);
      this.orders.update((list) => list.map((o) => (o.id === cancelled.id ? cancelled : o)));
      this.success.set(`Order #${cancelled.id} cancelled. Its stock has been released.`);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.cancelling.set(false);
      this.toCancel.set(null);
    }
  }
}
