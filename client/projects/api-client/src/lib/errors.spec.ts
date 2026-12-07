import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { errorMessage, loginErrorMessage, retryAfterSeconds } from './errors';

describe('errorMessage', () => {
  it('explains network failures (status 0)', () => {
    const error = new HttpErrorResponse({ status: 0, url: 'http://localhost:5000/api/products' });
    expect(errorMessage(error)).toContain('Cannot reach http://localhost:5000/api/products');
    expect(errorMessage(error)).toContain('apiBaseUrl');
  });

  it('joins validation errors from problem details', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        title: 'One or more validation errors occurred.',
        errors: { name: ['Name is required.'], price: ['Price must be greater than zero.'] },
      },
    });
    expect(errorMessage(error)).toBe('Name is required. Price must be greater than zero.');
  });

  it('uses problem details title and detail', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { title: 'Insufficient stock', detail: "Not enough stock for 'Webcam'.", service: 'order-service' },
    });
    expect(errorMessage(error)).toBe("Insufficient stock: Not enough stock for 'Webcam'.");
  });

  it('parses problem details delivered as text', () => {
    const error = new HttpErrorResponse({ status: 404, error: '{"title":"Order not found"}' });
    expect(errorMessage(error)).toBe('Order not found');
  });

  it('adds the correlation id to server errors', () => {
    const error = new HttpErrorResponse({
      status: 503,
      error: { title: 'Service unavailable', detail: 'inventory-service is down', correlationId: 'abc-123' },
    });
    expect(errorMessage(error)).toBe('Service unavailable: inventory-service is down (correlation ID abc-123)');
  });

  it('explains 401 and 403', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 401 }))).toContain('not signed in');
    expect(errorMessage(new HttpErrorResponse({ status: 401, error: { title: 'Invalid email or password.' } }))).toBe(
      'Invalid email or password.',
    );
    expect(errorMessage(new HttpErrorResponse({ status: 403 }))).toBe('You do not have permission to do this.');
    expect(errorMessage(new HttpErrorResponse({ status: 403, error: { title: 'Admin role required' } }))).toBe(
      'You do not have permission to do this. Admin role required',
    );
  });

  it('uses Retry-After for 429', () => {
    const limited = (value?: string) =>
      new HttpErrorResponse({ status: 429, headers: value ? new HttpHeaders({ 'Retry-After': value }) : undefined });
    expect(errorMessage(limited('30'))).toBe('Too many requests. Try again in 30 seconds before retrying.');
    expect(errorMessage(limited('1'))).toBe('Too many requests. Try again in 1 second before retrying.');
    expect(errorMessage(limited())).toBe('Too many requests. Please wait a moment before retrying.');
  });

  it('falls back to status text', () => {
    const error = new HttpErrorResponse({ status: 502, statusText: 'Bad Gateway' });
    expect(errorMessage(error)).toBe('502 Bad Gateway');
  });

  it('handles plain errors', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('text')).toBe('text');
  });
});

describe('retryAfterSeconds', () => {
  it('reads delta-seconds and HTTP dates', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    const withHeader = (value: string) =>
      new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': value }) });
    expect(retryAfterSeconds(withHeader('12'), now)).toBe(12);
    expect(retryAfterSeconds(withHeader('Thu, 01 Jan 2026 00:00:45 GMT'), now)).toBe(45);
    expect(retryAfterSeconds(withHeader('soon'), now)).toBeNull();
  });
});

describe('loginErrorMessage', () => {
  it('turns 401 into a credentials message and keeps other errors', () => {
    expect(loginErrorMessage(new HttpErrorResponse({ status: 401 }))).toBe('Invalid email or password.');
    const limited = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '5' }) });
    expect(loginErrorMessage(limited)).toBe('Too many requests. Try again in 5 seconds before retrying.');
  });
});
