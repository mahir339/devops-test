import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

interface ProductModel {
  name: string;
  category: string;
  price: number | null;
  description: string;
}

/** Create (/products/new) or edit (/products/:id/edit) a product. */
@Component({
  selector: 'app-product-form',
  imports: [FormsModule, RouterLink, PageHeader, Alert],
  templateUrl: './product-form.html',
})
export class ProductForm {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  /** Route parameter; undefined when creating. */
  readonly id = input<string>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly model = signal<ProductModel>(emptyProduct());

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  protected update<K extends keyof ProductModel>(field: K, value: ProductModel[K]): void {
    this.model.update((m) => ({ ...m, [field]: value }));
  }

  protected async save(): Promise<void> {
    const model = this.model();
    const price = Number(model.price);
    if (!Number.isFinite(price) || price <= 0) {
      this.error.set('Price must be greater than zero.');
      return;
    }
    const request = {
      name: model.name.trim(),
      category: model.category.trim(),
      price,
      description: model.description.trim(),
    };
    this.saving.set(true);
    this.error.set('');
    try {
      const id = this.id();
      if (id) {
        await this.api.updateProduct(Number(id), request);
      } else {
        await this.api.createProduct(request);
      }
      await this.router.navigateByUrl('/products');
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(id: string | undefined): Promise<void> {
    if (!id) {
      this.model.set(emptyProduct());
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const product = await this.api.product(Number(id));
      this.model.set({
        name: product.name,
        category: product.category,
        price: product.price,
        description: product.description,
      });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}

function emptyProduct(): ProductModel {
  return { name: '', category: '', price: null, description: '' };
}
