import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Order } from 'api-client';
import { GW, STAFF, setup, text, settle } from '../../../testing/test-helpers';
import { OrderDetail } from './order-detail';
import { OrderList } from './order-list';
import { PlaceOrder } from './place-order';

const ORDER: Order = {
  id: 42,
  customerId: 7,
  customerName: 'Alex Rivera',
  items: [{ productId: 1, productName: 'Wireless Mouse', quantity: 2, unitPrice: 25, lineTotal: 50 }],
  total: 50,
  status: 'Confirmed',
  createdAt: '2026-01-01T10:00:00Z',
  cancelledAt: null,
};

describe('PlaceOrder', () => {
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    http = setup({ user: STAFF });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  async function render() {
    const fixture = TestBed.createComponent(PlaceOrder);
    http.expectOne(`${GW}/api/customers`).flush([
      { id: 7, firstName: 'Alex', lastName: 'Rivera', email: 'alex@example.com', city: 'Austin', createdAt: '' },
    ]);
    http.expectOne(`${GW}/api/products`).flush([
      { id: 1, name: 'Wireless Mouse', category: 'Accessories', price: 25, description: '' },
      { id: 2, name: 'Webcam', category: 'Accessories', price: 60, description: '' },
    ]);
    http.expectOne(`${GW}/api/inventory`).flush([
      { productId: 1, quantity: 3, updatedAt: '' },
      { productId: 2, quantity: 0, updatedAt: '' },
    ]);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function choose(el: HTMLElement, testId: string, value: string): void {
    const select = el.querySelector<HTMLSelectElement>(`[data-testid="${testId}"]`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  function setQuantity(el: HTMLElement, value: string): void {
    const input = el.querySelector<HTMLInputElement>('[data-testid="order-quantity"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('shows stock levels next to products', async () => {
    const { el } = await render();
    const options = [...el.querySelectorAll('[data-testid="order-product"] option')].map((o) =>
      o.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(options).toEqual(['Select product', 'Wireless Mouse - $25.00 (3 in stock)', 'Webcam - $60.00 (out of stock)']);
  });

  it('builds a cart, refuses more than the stock and places the order', async () => {
    const { fixture, el } = await render();
    choose(el, 'order-customer', '7');
    choose(el, 'order-product', '1');
    setQuantity(el, '2');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[data-testid="order-add-item"]')!.click();
    await settle(fixture);
    expect(el.querySelectorAll('[data-testid="cart-line"]').length).toBe(1);
    expect(text(el, 'cart-total')).toBe('$50.00');

    // Only 1 left after the 2 in the cart.
    setQuantity(el, '2');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[data-testid="order-add-item"]')!.click();
    await settle(fixture);
    expect(text(el, 'order-error')).toContain('Only 1 more of "Wireless Mouse" in stock.');

    el.querySelector<HTMLButtonElement>('[data-testid="order-place"]')!.click();
    const post = http.expectOne(`${GW}/api/orders`);
    expect(post.request.body).toEqual({ customerId: 7, items: [{ productId: 1, quantity: 2 }] });
    post.flush(ORDER, { status: 201, statusText: 'Created' });
    await settle(fixture);
    expect(navigate).toHaveBeenCalledWith(['/orders', 42], { queryParams: { placed: 1 } });
  });

  it('shows the API error when stock ran out (409)', async () => {
    const { fixture, el } = await render();
    choose(el, 'order-customer', '7');
    choose(el, 'order-product', '1');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[data-testid="order-add-item"]')!.click();
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[data-testid="order-place"]')!.click();

    http
      .expectOne(`${GW}/api/orders`)
      .flush(
        { title: 'Insufficient stock', detail: "Not enough stock for 'Wireless Mouse'." },
        { status: 409, statusText: 'Conflict' },
      );
    await settle(fixture);
    expect(text(el, 'order-error')).toBe("Insufficient stock: Not enough stock for 'Wireless Mouse'.");
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps working when inventory is unavailable', async () => {
    const fixture = TestBed.createComponent(PlaceOrder);
    http.expectOne(`${GW}/api/customers`).flush([]);
    http.expectOne(`${GW}/api/products`).flush([]);
    http.expectOne(`${GW}/api/inventory`).flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('.alert-warning')?.textContent).toContain(
      'Stock levels unavailable',
    );
  });
});

describe('OrderList and OrderDetail', () => {
  let http: HttpTestingController;

  beforeEach(() => (http = setup({ user: STAFF })));

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('lists orders with their status', async () => {
    const fixture = TestBed.createComponent(OrderList);
    http.expectOne(`${GW}/api/orders`).flush([ORDER, { ...ORDER, id: 41, status: 'Cancelled' }]);
    await settle(fixture);
    const statuses = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="order-status"]')];
    expect(statuses.map((s) => s.textContent)).toEqual(['Confirmed', 'Cancelled']);
  });

  it('shows the order, the placed message and the cancellation date', async () => {
    const fixture = TestBed.createComponent(OrderDetail);
    fixture.componentRef.setInput('id', '42');
    fixture.componentRef.setInput('placed', '1');
    fixture.detectChanges();
    http.expectOne(`${GW}/api/orders/42`).flush(ORDER);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="order-detail"]')?.getAttribute('data-order-id')).toBe('42');
    expect(text(el, 'order-placed')).toContain('Order #42 placed');
    expect(text(el, 'order-total')).toBe('$50.00');

    fixture.componentRef.setInput('id', '41');
    fixture.detectChanges();
    http.expectOne(`${GW}/api/orders/41`).flush({ ...ORDER, id: 41, status: 'Cancelled', cancelledAt: '2026-01-02T00:00:00Z' });
    await settle(fixture);
    expect(text(el, 'order-status')).toBe('Cancelled');
    expect(el.querySelector('[data-testid="order-cancelled-at"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="order-placed"]')).toBeNull();
  });

  it('shows a not-found error', async () => {
    const fixture = TestBed.createComponent(OrderDetail);
    fixture.componentRef.setInput('id', '999');
    fixture.detectChanges();
    http.expectOne(`${GW}/api/orders/999`).flush({ title: 'Order not found' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('.alert-danger')?.textContent).toContain(
      'Order not found',
    );
  });
});
