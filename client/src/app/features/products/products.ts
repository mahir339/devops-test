import { CurrencyPipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, AuthService, Product, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

/** Public, read-only product browse page with a category filter (?category=...). */
@Component({
  selector: 'app-products',
  imports: [CurrencyPipe, RouterLink, PageHeader, Alert],
  templateUrl: './products.html',
})
export class Products {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  /** ?category= query parameter (bound by withComponentInputBinding). */
  readonly category = input<string>();

  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<string[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    // Reload whenever the category in the URL changes.
    effect(() => {
      const category = this.category();
      untracked(() => void this.load(category));
    });
  }

  async load(category = this.category()): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const products = await this.api.products(category || undefined);
      this.products.set(products);
      if (!category) {
        this.categories.set(categoriesOf(products));
      } else if (!this.categories().length) {
        void this.loadCategories();
      }
    } catch (error) {
      this.products.set([]);
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected selectCategory(category: string): void {
    void this.router.navigate([], { queryParams: { category: category || null } });
  }

  /** The category list comes from the unfiltered product list. */
  private async loadCategories(): Promise<void> {
    try {
      this.categories.set(categoriesOf(await this.api.products()));
    } catch {
      this.categories.set([]); // the product list shows the error
    }
  }
}

function categoriesOf(products: Product[]): string[] {
  return [...new Set(products.map((p) => p.category))].sort((a, b) => a.localeCompare(b));
}
