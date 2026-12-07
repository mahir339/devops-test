import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, Product, errorMessage } from 'api-client';
import { Alert, ConfirmDialog, PageHeader } from 'ui-kit';

@Component({
  selector: 'app-product-list',
  imports: [CurrencyPipe, RouterLink, PageHeader, Alert, ConfirmDialog],
  templateUrl: './product-list.html',
})
export class ProductList {
  private readonly api = inject(ApiService);

  protected readonly products = signal<Product[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly toDelete = signal<Product | null>(null);
  protected readonly deleting = signal(false);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.products.set(await this.api.products());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const product = this.toDelete();
    if (!product) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteProduct(product.id);
      this.products.update((list) => list.filter((p) => p.id !== product.id));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.deleting.set(false);
      this.toDelete.set(null);
    }
  }
}
