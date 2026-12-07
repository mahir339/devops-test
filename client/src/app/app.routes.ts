import { Routes } from '@angular/router';
import { roleGuard } from 'api-client';
import { AccessDenied } from 'ui-kit';

const title = (page: string) => `${page} | DevOps Test Store`;

// Every feature is lazy-loaded into its own JavaScript chunk.
// Everything except /login and the public /products browse page requires a staff (or admin) user.
export const routes: Routes = [
  {
    path: 'login',
    title: title('Sign in'),
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'products',
    title: title('Products'),
    loadComponent: () => import('./features/products/products').then((m) => m.Products),
  },
  { path: 'forbidden', title: title('Access denied'), component: AccessDenied },
  {
    path: '',
    pathMatch: 'full',
    title: title('Overview'),
    canActivate: [roleGuard('staff')],
    loadComponent: () => import('./features/overview/overview').then((m) => m.Overview),
  },
  {
    path: 'customers',
    canActivate: [roleGuard('staff')],
    loadChildren: () => import('./features/customers/customers.routes').then((m) => m.CUSTOMERS_ROUTES),
  },
  {
    path: 'orders',
    canActivate: [roleGuard('staff')],
    loadChildren: () => import('./features/orders/orders.routes').then((m) => m.ORDERS_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
