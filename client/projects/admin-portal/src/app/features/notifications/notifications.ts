import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService, Notification, NotificationType, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

const TYPE_BADGES: Record<NotificationType, string> = {
  OrderConfirmed: 'text-bg-success',
  OrderCancelled: 'text-bg-secondary',
  Manual: 'text-bg-info',
};

/**
 * Notification log. Entries are created asynchronously by notification-worker from
 * message-broker events, so a new order's notification can take a few seconds to appear.
 */
@Component({
  selector: 'app-notifications',
  imports: [DatePipe, PageHeader, Alert],
  templateUrl: './notifications.html',
})
export class Notifications {
  private readonly api = inject(ApiService);

  protected readonly types: NotificationType[] = ['OrderConfirmed', 'OrderCancelled', 'Manual'];
  protected readonly notifications = signal<Notification[]>([]);
  protected readonly typeFilter = signal<NotificationType | ''>('');
  protected readonly visible = computed(() => {
    const type = this.typeFilter();
    return type ? this.notifications().filter((n) => n.type === type) : this.notifications();
  });
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.notifications.set(await this.api.notifications());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected badge(type: NotificationType): string {
    return TYPE_BADGES[type] ?? 'text-bg-light';
  }

  protected setFilter(value: string): void {
    this.typeFilter.set(value as NotificationType | '');
  }
}
