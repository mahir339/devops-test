import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Customer } from 'api-client';
import { ADMIN, GW, STAFF, setup, settle } from '../../../testing/test-helpers';
import { CustomerForm } from './customer-form';
import { Customers } from './customers';

const ALEX: Customer = {
  id: 7,
  firstName: 'Alex',
  lastName: 'Rivera',
  email: 'alex.rivera@example.com',
  city: 'Austin',
  createdAt: '2026-01-01T00:00:00Z',
};

function type(el: HTMLElement, testId: string, value: string): void {
  const input = el.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Customers', () => {
  let http: HttpTestingController;

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('lists customers; staff cannot delete', async () => {
    http = setup({ user: STAFF });
    const fixture = TestBed.createComponent(Customers);
    http.expectOne(`${GW}/api/customers`).flush([ALEX]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="customer-row"]')?.textContent).toContain('Alex Rivera');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Delete'))).toBe(false);
  });

  it('lets admins delete after confirming', async () => {
    http = setup({ user: ADMIN });
    const fixture = TestBed.createComponent(Customers);
    http.expectOne(`${GW}/api/customers`).flush([ALEX]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;

    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Delete'))!.click();
    await settle(fixture);
    expect(el.querySelector('[data-testid="confirm-dialog"]')?.textContent).toContain('Delete Alex Rivera?');

    el.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-confirm"]')!.click();
    const del = http.expectOne(`${GW}/api/customers/7`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(el.querySelector('[data-testid="customer-row"]')).toBeNull();
    expect(el.querySelector('[data-testid="confirm-dialog"]')).toBeNull();
  });
});

describe('CustomerForm', () => {
  let http: HttpTestingController;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    http = setup({ user: STAFF });
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('creates a customer with trimmed values', async () => {
    const fixture = TestBed.createComponent(CustomerForm);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const save = el.querySelector<HTMLButtonElement>('[data-testid="customer-save"]')!;
    expect(save.disabled).toBe(true);

    type(el, 'customer-first-name', ' Jamie ');
    type(el, 'customer-last-name', 'Lee');
    type(el, 'customer-email', 'jamie.lee@example.com');
    type(el, 'customer-city', 'Denver');
    await settle(fixture);
    expect(save.disabled).toBe(false);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const post = http.expectOne(`${GW}/api/customers`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      firstName: 'Jamie',
      lastName: 'Lee',
      email: 'jamie.lee@example.com',
      city: 'Denver',
    });
    post.flush({ ...post.request.body, id: 9, createdAt: '' }, { status: 201, statusText: 'Created' });
    await settle(fixture);
    expect(navigateByUrl).toHaveBeenCalledWith('/customers');
  });

  it('loads and updates an existing customer', async () => {
    const fixture = TestBed.createComponent(CustomerForm);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    http.expectOne(`${GW}/api/customers/7`).flush(ALEX);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Edit customer #7');
    expect(el.querySelector<HTMLInputElement>('[data-testid="customer-email"]')!.value).toBe(ALEX.email);
    type(el, 'customer-city', 'Boston');
    await settle(fixture);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    const put = http.expectOne((r) => r.method === 'PUT');
    expect(put.request.url).toBe(`${GW}/api/customers/7`);
    expect(put.request.body.city).toBe('Boston');
    put.flush({ ...ALEX, city: 'Boston' });
    await settle(fixture);
    expect(navigateByUrl).toHaveBeenCalledWith('/customers');
  });

  it('shows validation problems from the API', async () => {
    const fixture = TestBed.createComponent(CustomerForm);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    type(el, 'customer-first-name', 'A');
    type(el, 'customer-last-name', 'B');
    type(el, 'customer-email', 'dup@example.com');
    await settle(fixture);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    http
      .expectOne(`${GW}/api/customers`)
      .flush(
        { title: 'Validation failed', errors: { email: ['Email is already in use.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle(fixture);
    expect(el.querySelector('.alert-danger')?.textContent).toContain('Email is already in use.');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
