import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Product } from 'api-client';
import { GW, STAFF, setup, settle } from '../../../testing/test-helpers';
import { Products } from './products';

const PRODUCTS: Product[] = [
  { id: 1, name: 'Wireless Mouse', category: 'Accessories', price: 24.99, description: '' },
  { id: 2, name: 'Monitor', category: 'Displays', price: 199, description: '' },
  { id: 3, name: 'USB-C Hub', category: 'Accessories', price: 39.5, description: '' },
];

describe('Products (public browse)', () => {
  let http: HttpTestingController;

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('lists products for anonymous users and builds the category filter', async () => {
    http = setup();
    const fixture = TestBed.createComponent(Products);
    fixture.detectChanges();
    http.expectOne(`${GW}/api/products`).flush(PRODUCTS);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;

    const rows = el.querySelectorAll('[data-testid="product-row"]');
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain('Wireless Mouse');
    expect(rows[0].textContent).toContain('$24.99');
    const options = [...el.querySelectorAll('[data-testid="category-filter"] option')].map((o) => o.textContent);
    expect(options).toEqual(['All categories', 'Accessories', 'Displays']);
    expect(el.querySelector('[data-testid="products-anonymous-hint"]')).toBeTruthy();
  });

  it('filters by the category query parameter', async () => {
    http = setup({ user: STAFF });
    const fixture = TestBed.createComponent(Products);
    fixture.componentRef.setInput('category', 'Accessories');
    fixture.detectChanges();

    const filtered = http.expectOne((r) => r.url === `${GW}/api/products` && r.params.get('category') === 'Accessories');
    filtered.flush(PRODUCTS.filter((p) => p.category === 'Accessories'));
    await settle(fixture);
    // Categories come from the unfiltered list.
    http.expectOne((r) => r.url === `${GW}/api/products` && !r.params.has('category')).flush(PRODUCTS);
    await settle(fixture);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="product-row"]').length).toBe(2);
    expect(el.querySelectorAll('[data-testid="category-filter"] option').length).toBe(3);
    expect(el.querySelector('[data-testid="products-anonymous-hint"]')).toBeNull();
  });

  it('puts the selected category in the URL', async () => {
    http = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Products);
    fixture.detectChanges();
    http.expectOne(`${GW}/api/products`).flush(PRODUCTS);
    await settle(fixture);

    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      '[data-testid="category-filter"]',
    )!;
    select.value = 'Displays';
    select.dispatchEvent(new Event('change'));
    expect(navigate).toHaveBeenCalledWith([], { queryParams: { category: 'Displays' } });
  });

  it('shows an error when the gateway is unreachable', async () => {
    http = setup();
    const fixture = TestBed.createComponent(Products);
    fixture.detectChanges();
    http.expectOne(`${GW}/api/products`).error(new ProgressEvent('error'), { status: 0 });
    await settle(fixture);

    const alert = (fixture.nativeElement as HTMLElement).querySelector('.alert-danger');
    expect(alert?.textContent).toContain('Cannot reach');
  });
});
