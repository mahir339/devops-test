import { Routes } from '@angular/router';

const title = (page: string) => `${page} | DevOps Test Store`;

export const CUSTOMERS_ROUTES: Routes = [
  {
    path: '',
    title: title('Customers'),
    loadComponent: () => import('./customers').then((m) => m.Customers),
  },
  {
    path: 'new',
    title: title('New customer'),
    loadComponent: () => import('./customer-form').then((m) => m.CustomerForm),
  },
  {
    path: ':id/edit',
    title: title('Edit customer'),
    loadComponent: () => import('./customer-form').then((m) => m.CustomerForm),
  },
];
