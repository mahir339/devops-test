import { Routes } from '@angular/router';

const title = (page: string) => `${page} | DevOps Test Store`;

export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    title: title('Orders'),
    loadComponent: () => import('./order-list').then((m) => m.OrderList),
  },
  {
    path: 'new',
    title: title('Place order'),
    loadComponent: () => import('./place-order').then((m) => m.PlaceOrder),
  },
  {
    path: ':id',
    title: title('Order'),
    loadComponent: () => import('./order-detail').then((m) => m.OrderDetail),
  },
];
