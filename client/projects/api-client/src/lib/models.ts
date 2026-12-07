// Types for the API gateway contract. Every call from the browser goes through ONE gateway base URL.

// ---------------------------------------------------------------------------
// Runtime config (config.json, rendered at deploy time next to index.html)
// ---------------------------------------------------------------------------

export type AppEnvironment = 'development' | 'staging' | 'production';

export const APP_ENVIRONMENTS: readonly AppEnvironment[] = ['development', 'staging', 'production'];

/** Shape of the runtime config.json file. */
export interface RuntimeConfig {
  /** Absolute http(s) URL of the API gateway, without a trailing slash. */
  apiBaseUrl: string;
  environment: AppEnvironment;
}

// ---------------------------------------------------------------------------
// Auth / identity
// ---------------------------------------------------------------------------

/** Roles issued by identity-service. "admin" also satisfies the gateway's "staff" policy. */
export type Role = 'admin' | 'staff';

export interface User {
  id: number;
  email: string;
  displayName: string;
  roles: string[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  /** ISO 8601 timestamp. */
  expiresAt: string;
  user: User;
}

// ---------------------------------------------------------------------------
// Platform status
// ---------------------------------------------------------------------------

/** Backend services reachable through the gateway at /status/{service}/... */
export type BackendService =
  | 'identity'
  | 'catalog'
  | 'customer'
  | 'inventory'
  | 'order'
  | 'notification'
  | 'notification-worker';

/** Anything the status pages can check: the gateway itself or a backend service. */
export type StatusTarget = 'gateway' | BackendService;

export interface ServiceDefinition {
  key: StatusTarget;
  name: string;
  description: string;
}

export const PLATFORM_SERVICES: readonly ServiceDefinition[] = [
  { key: 'gateway', name: 'api-gateway', description: 'Single entry point for the browser' },
  { key: 'identity', name: 'identity-service', description: 'Sign-in and users (JWT issuer)' },
  { key: 'catalog', name: 'catalog-service', description: 'Products' },
  { key: 'customer', name: 'customer-service', description: 'Customers' },
  { key: 'inventory', name: 'inventory-service', description: 'Stock levels' },
  { key: 'order', name: 'order-service', description: 'Orders (publishes order events)' },
  { key: 'notification', name: 'notification-service', description: 'Notification log' },
  {
    key: 'notification-worker',
    name: 'notification-worker',
    description: 'Consumes order events from the message broker',
  },
];

export interface ServiceInfo {
  service: string;
  version: string;
  environment: string;
  hostname: string;
  buildingBlocksVersion: string;
  timestamp: string;
}

export type HealthStatus = 'Healthy' | 'Degraded' | 'Unhealthy';

export interface HealthCheckEntry {
  name: string;
  status: HealthStatus;
  durationMs: number;
  description: string | null;
}

export interface HealthReport {
  status: HealthStatus;
  totalDurationMs: number;
  checks: HealthCheckEntry[];
}

/** Result of checking one service: info and readiness are fetched independently. */
export interface ServiceCheck {
  info: ServiceInfo | null;
  health: HealthReport | null;
  /** Readable error(s) when info and/or readiness could not be fetched. */
  error: string;
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  description: string;
}

export interface ProductRequest {
  name: string;
  category: string;
  price: number;
  description: string;
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export interface Customer {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  createdAt: string;
}

export interface CustomerRequest {
  firstName: string;
  lastName: string;
  email: string;
  city: string;
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

export interface StockItem {
  productId: number;
  quantity: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export type OrderStatus = 'Confirmed' | 'Cancelled';

export interface OrderItemRequest {
  productId: number;
  quantity: number;
}

export interface PlaceOrderRequest {
  customerId: number;
  items: OrderItemRequest[];
}

export interface OrderLine {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: number;
  customerId: number;
  customerName: string;
  items: OrderLine[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  cancelledAt: string | null;
}

// ---------------------------------------------------------------------------
// Notifications (created asynchronously by notification-worker from broker events)
// ---------------------------------------------------------------------------

export type NotificationType = 'OrderConfirmed' | 'OrderCancelled' | 'Manual';

export interface Notification {
  id: number;
  recipient: string;
  subject: string;
  message: string;
  channel: string;
  type: NotificationType;
  orderId: number | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** RFC 7807 problem+json returned by the gateway and every service. */
export interface ProblemDetails {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]>;
  service?: string;
  correlationId?: string;
}
