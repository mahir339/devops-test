import { Component, input } from '@angular/core';
import { OrderStatus } from 'api-client';

@Component({
  selector: 'app-order-status',
  template: `
    <span
      class="badge"
      data-testid="order-status"
      [class.text-bg-success]="status() === 'Confirmed'"
      [class.text-bg-secondary]="status() !== 'Confirmed'"
      >{{ status() }}</span
    >
  `,
})
export class OrderStatusBadge {
  readonly status = input.required<OrderStatus>();
}
