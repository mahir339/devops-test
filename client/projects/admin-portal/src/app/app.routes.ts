import { Routes } from '@angular/router';
import { roleGuard } from 'api-client';

const title = (page: string) => `${page} | DevOps Test Admin`;

// Every page except /login and /forbidden requires the admin role.
export const routes: Routes = [
  {
    path: 'login',
    title: title('Sign in'),
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'forbidden',
    title: title('Access denied'),
    loadComponent: () => import('./features/forbidden/forbidden').then((m) => m.Forbidden),
  },
  {
    path: '',
    canActivateChild: [roleGuard('admin')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: title('Dashboard'),
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'products',
        title: title('Products'),
        loadComponent: () => import('./features/products/product-list').then((m) => m.ProductList),
      },
      {
        path: 'products/new',
        title: title('New product'),
        loadComponent: () => import('./features/products/product-form').then((m) => m.ProductForm),
      },
      {
        path: 'products/:id/edit',
        title: title('Edit product'),
        loadComponent: () => import('./features/products/product-form').then((m) => m.ProductForm),
      },
      {
        path: 'inventory',
        title: title('Inventory'),
        loadComponent: () => import('./features/inventory/inventory').then((m) => m.Inventory),
      },
      {
        path: 'orders',
        title: title('Orders'),
        loadComponent: () => import('./features/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'notifications',
        title: title('Notifications'),
        loadComponent: () => import('./features/notifications/notifications').then((m) => m.Notifications),
      },
      {
        path: 'users',
        title: title('Users'),
        loadComponent: () => import('./features/users/users').then((m) => m.Users),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
