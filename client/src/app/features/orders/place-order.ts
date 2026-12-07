import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, Customer, Product, errorMessage } from 'api-client';
import { Alert, PageHeader } from 'ui-kit';

export interface CartLine {
  product: Product;
  quantity: number;
}

/**
 * Builds a cart and places the order. Stock levels are shown as a hint only: the order
 * service reserves stock and answers 409 when there is not enough.
 */
@Component({
  selector: 'app-place-order',
  imports: [FormsModule, CurrencyPipe, RouterLink, PageHeader, Alert],
  templateUrl: './place-order.html',
})
export class PlaceOrder {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly customers = signal<Customer[]>([]);
  protected readonly products = signal<Product[]>([]);
  /** productId -> quantity in stock; empty when inventory could not be loaded. */
  protected readonly stock = signal(new Map<number, number>());
  protected readonly cart = signal<CartLine[]>([]);
  protected readonly cartTotal = computed(() =>
    this.cart().reduce((sum, line) => sum + line.product.price * line.quantity, 0),
  );

  protected readonly customerId = signal('');
  protected readonly productId = signal('');
  protected readonly quantity = signal(1);

  protected readonly loading = signal(false);
  protected readonly placing = signal(false);
  protected readonly error = signal('');
  protected readonly warning = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.warning.set('');
    // Loaded independently so one failing service does not hide the others.
    const [customers, products, inventory] = await Promise.allSettled([
      this.api.customers(),
      this.api.products(),
      this.api.inventory(),
    ]);
    const failures: string[] = [];
    if (customers.status === 'fulfilled') this.customers.set(customers.value);
    else failures.push(errorMessage(customers.reason));
    if (products.status === 'fulfilled') this.products.set(products.value);
    else failures.push(errorMessage(products.reason));
    if (inventory.status === 'fulfilled') {
      this.stock.set(new Map(inventory.value.map((s) => [s.productId, s.quantity])));
    } else {
      this.warning.set(`Stock levels unavailable: ${errorMessage(inventory.reason)}`);
    }
    this.error.set([...new Set(failures)].join(' '));
    this.loading.set(false);
  }

  /** Stock left for a product after what is already in the cart (null when unknown). */
  protected available(productId: number): number | null {
    const inStock = this.stock().get(productId);
    if (inStock === undefined) return null;
    const inCart = this.cart().find((l) => l.product.id === productId)?.quantity ?? 0;
    return inStock - inCart;
  }

  protected addToCart(): void {
    this.error.set('');
    const product = this.products().find((p) => p.id === Number(this.productId()));
    const quantity = Number(this.quantity());
    if (!product) return;
    if (!Number.isInteger(quantity) || quantity < 1) {
      this.error.set('Quantity must be a whole number of at least 1.');
      return;
    }
    const available = this.available(product.id);
    if (available !== null && quantity > available) {
      this.error.set(`Only ${Math.max(available, 0)} more of "${product.name}" in stock.`);
      return;
    }
    this.cart.update((cart) => {
      const existing = cart.find((l) => l.product.id === product.id);
      return existing
        ? cart.map((l) => (l === existing ? { ...l, quantity: l.quantity + quantity } : l))
        : [...cart, { product, quantity }];
    });
    this.quantity.set(1);
  }

  protected removeFromCart(line: CartLine): void {
    this.cart.update((cart) => cart.filter((l) => l !== line));
  }

  protected async placeOrder(): Promise<void> {
    const customerId = Number(this.customerId());
    if (!customerId || !this.cart().length) return;
    this.placing.set(true);
    this.error.set('');
    try {
      const order = await this.api.placeOrder(
        customerId,
        this.cart().map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      );
      this.cart.set([]);
      await this.router.navigate(['/orders', order.id], { queryParams: { placed: 1 } });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.placing.set(false);
    }
  }
}
