import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

export interface InventoryRow {
  productId: number;
  productName: string;
  /** Null when inventory-service has no stock record for the product yet. */
  quantity: number | null;
  updatedAt: string | null;
  newQuantity: number | null;
}

/**
 * Stock level per product. Products come from catalog-service and stock from inventory-service,
 * so products without a stock record are listed too (and can be given one).
 */
@Component({
  selector: 'app-inventory',
  imports: [FormsModule, DatePipe, PageHeader, Alert],
  templateUrl: './inventory.html',
})
export class Inventory {
  private readonly api = inject(ApiService);

  protected readonly rows = signal<InventoryRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly savingId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly success = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.success.set('');
    try {
      const [stock, products] = await Promise.all([this.api.inventory(), this.api.products()]);
      const byProduct = new Map(stock.map((s) => [s.productId, s]));
      const rows: InventoryRow[] = products.map((p) => {
        const item = byProduct.get(p.id);
        return {
          productId: p.id,
          productName: p.name,
          quantity: item?.quantity ?? null,
          updatedAt: item?.updatedAt ?? null,
          newQuantity: item?.quantity ?? 0,
        };
      });
      // Stock records whose product no longer exists in the catalog.
      for (const item of stock) {
        if (!products.some((p) => p.id === item.productId)) {
          rows.push({
            productId: item.productId,
            productName: `(product ${item.productId} not in catalog)`,
            quantity: item.quantity,
            updatedAt: item.updatedAt,
            newQuantity: item.quantity,
          });
        }
      }
      this.rows.set(rows.sort((a, b) => a.productId - b.productId));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async save(row: InventoryRow): Promise<void> {
    const quantity = Number(row.newQuantity);
    this.error.set('');
    this.success.set('');
    if (!Number.isInteger(quantity) || quantity < 0) {
      this.error.set(`Stock for "${row.productName}" must be a whole number of 0 or more.`);
      return;
    }
    this.savingId.set(row.productId);
    try {
      const item = await this.api.setStock(row.productId, quantity);
      this.rows.update((rows) =>
        rows.map((r) =>
          r.productId === row.productId
            ? { ...r, quantity: item.quantity, updatedAt: item.updatedAt, newQuantity: item.quantity }
            : r,
        ),
      );
      this.success.set(`Stock for "${row.productName}" set to ${item.quantity}.`);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.savingId.set(null);
    }
  }

  protected stockBadge(quantity: number | null): string {
    if (quantity === null) return 'text-bg-light';
    if (quantity === 0) return 'text-bg-danger';
    return quantity < 10 ? 'text-bg-warning' : 'text-bg-success';
  }
}
