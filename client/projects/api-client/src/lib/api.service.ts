import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from './config.service';
import { errorMessage } from './errors';
import {
  Customer,
  CustomerRequest,
  HealthReport,
  LoginResponse,
  Notification,
  Order,
  OrderItemRequest,
  Product,
  ProductRequest,
  ServiceCheck,
  ServiceInfo,
  StatusTarget,
  StockItem,
  User,
} from './models';

/** Typed client for the API gateway. Every URL is built from config.json's apiBaseUrl. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  url(path: string): string {
    return this.config.apiUrl(path);
  }

  // -- Auth (identity-service) ------------------------------------------------

  login(email: string, password: string): Promise<LoginResponse> {
    return firstValueFrom(this.http.post<LoginResponse>(this.url('/api/auth/login'), { email, password }));
  }

  me(): Promise<User> {
    return firstValueFrom(this.http.get<User>(this.url('/api/auth/me')));
  }

  /** admin */
  users(): Promise<User[]> {
    return firstValueFrom(this.http.get<User[]>(this.url('/api/users')));
  }

  // -- Platform status (anonymous) -------------------------------------------

  /** Base path of a status target: the gateway itself, or /status/{service} through the gateway. */
  statusPath(target: StatusTarget): string {
    return target === 'gateway' ? '' : `/status/${target}`;
  }

  serviceInfo(target: StatusTarget): Promise<ServiceInfo> {
    return firstValueFrom(this.http.get<ServiceInfo>(this.url(`${this.statusPath(target)}/`)));
  }

  /**
   * Readiness report. A service answers 503 with a HealthReport body when it is Unhealthy;
   * that report is returned instead of an error so the UI can show which check failed.
   */
  async readiness(target: StatusTarget): Promise<HealthReport> {
    try {
      return await firstValueFrom(
        this.http.get<HealthReport>(this.url(`${this.statusPath(target)}/health/ready`)),
      );
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 503 && isHealthReport(error.error)) {
        return error.error;
      }
      throw error;
    }
  }

  /** Gateway liveness (GET /health/live). Resolves true when the gateway answers 2xx. */
  async gatewayLive(): Promise<boolean> {
    await firstValueFrom(this.http.get(this.url('/health/live'), { responseType: 'text' }));
    return true;
  }

  /** Fetches info and readiness independently; one failing does not hide the other. */
  async checkService(target: StatusTarget): Promise<ServiceCheck> {
    const [info, health] = await Promise.allSettled([this.serviceInfo(target), this.readiness(target)]);
    const errors = [info, health]
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => errorMessage(r.reason));
    return {
      info: info.status === 'fulfilled' ? info.value : null,
      health: health.status === 'fulfilled' ? health.value : null,
      error: [...new Set(errors)].join(' '),
    };
  }

  // -- Catalog ------------------------------------------------------------------

  /** anonymous; optional category filter */
  products(category?: string): Promise<Product[]> {
    const params = category ? new HttpParams().set('category', category) : undefined;
    return firstValueFrom(this.http.get<Product[]>(this.url('/api/products'), { params }));
  }

  product(id: number): Promise<Product> {
    return firstValueFrom(this.http.get<Product>(this.url(`/api/products/${id}`)));
  }

  /** admin */
  createProduct(request: ProductRequest): Promise<Product> {
    return firstValueFrom(this.http.post<Product>(this.url('/api/products'), request));
  }

  /** admin */
  updateProduct(id: number, request: ProductRequest): Promise<Product> {
    return firstValueFrom(this.http.put<Product>(this.url(`/api/products/${id}`), request));
  }

  /** admin */
  deleteProduct(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(this.url(`/api/products/${id}`)));
  }

  // -- Customers (staff; delete is admin) ---------------------------------------

  customers(): Promise<Customer[]> {
    return firstValueFrom(this.http.get<Customer[]>(this.url('/api/customers')));
  }

  customer(id: number): Promise<Customer> {
    return firstValueFrom(this.http.get<Customer>(this.url(`/api/customers/${id}`)));
  }

  createCustomer(request: CustomerRequest): Promise<Customer> {
    return firstValueFrom(this.http.post<Customer>(this.url('/api/customers'), request));
  }

  updateCustomer(id: number, request: CustomerRequest): Promise<Customer> {
    return firstValueFrom(this.http.put<Customer>(this.url(`/api/customers/${id}`), request));
  }

  /** admin */
  deleteCustomer(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(this.url(`/api/customers/${id}`)));
  }

  // -- Inventory (staff; set is admin) -------------------------------------------

  inventory(): Promise<StockItem[]> {
    return firstValueFrom(this.http.get<StockItem[]>(this.url('/api/inventory')));
  }

  stock(productId: number): Promise<StockItem> {
    return firstValueFrom(this.http.get<StockItem>(this.url(`/api/inventory/${productId}`)));
  }

  /** admin */
  setStock(productId: number, quantity: number): Promise<StockItem> {
    return firstValueFrom(this.http.put<StockItem>(this.url(`/api/inventory/${productId}`), { quantity }));
  }

  // -- Orders (staff; cancel is admin) -------------------------------------------

  /** Newest first. */
  orders(): Promise<Order[]> {
    return firstValueFrom(this.http.get<Order[]>(this.url('/api/orders')));
  }

  order(id: number): Promise<Order> {
    return firstValueFrom(this.http.get<Order>(this.url(`/api/orders/${id}`)));
  }

  /** 400 invalid customer/product, 409 insufficient stock, 503 a downstream service is down. */
  placeOrder(customerId: number, items: OrderItemRequest[]): Promise<Order> {
    return firstValueFrom(this.http.post<Order>(this.url('/api/orders'), { customerId, items }));
  }

  /** admin; 409 if already cancelled, 404 if unknown. */
  cancelOrder(id: number): Promise<Order> {
    return firstValueFrom(this.http.post<Order>(this.url(`/api/orders/${id}/cancel`), null));
  }

  // -- Notifications (admin) ---------------------------------------------------------

  /** Newest first. Created asynchronously by notification-worker from broker events. */
  notifications(): Promise<Notification[]> {
    return firstValueFrom(this.http.get<Notification[]>(this.url('/api/notifications')));
  }

  notification(id: number): Promise<Notification> {
    return firstValueFrom(this.http.get<Notification>(this.url(`/api/notifications/${id}`)));
  }
}

function isHealthReport(body: unknown): body is HealthReport {
  return !!body && typeof body === 'object' && 'status' in body && Array.isArray((body as HealthReport).checks);
}
