import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService, ConfigService } from 'api-client';
import { STAFF, setup, signIn, text } from '../testing/test-helpers';
import { App } from './app';

describe('App', () => {
  afterEach(() => sessionStorage.clear());

  it('renders the navbar with the environment from config.json', async () => {
    setup();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('ui-navbar')).toBeTruthy();
    expect(text(el, 'env-badge')).toBe('staging');
    expect(el.querySelector('[data-testid="config-error"]')).toBeNull();
  });

  it('shows only the public link and a sign-in button to anonymous users', async () => {
    setup();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect([...el.querySelectorAll('.nav-link')].map((a) => a.textContent?.trim())).toEqual(['Products']);
    expect(el.querySelector('[data-testid="nav-sign-in"]')).toBeTruthy();
  });

  it('shows the signed-in user and signs out', async () => {
    setup({ user: STAFF });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('.nav-link').length).toBe(4);
    expect(text(el, 'nav-user')).toContain('Sam Staff');

    el.querySelector<HTMLButtonElement>('[data-testid="nav-sign-out"]')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: {} });
    expect(el.querySelector('[data-testid="nav-user"]')).toBeNull();
  });

  it('shows a full-page configuration error instead of the app when config.json failed', async () => {
    setup();
    const config = TestBed.inject(ConfigService);
    config.status.set('error');
    config.loadError.set('config.json could not be loaded: HTTP 404 Not Found.');
    signIn(STAFF);

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(text(el, 'config-error-message')).toContain('HTTP 404');
    expect(el.querySelector('ui-navbar')).toBeNull();
    expect(el.querySelector('router-outlet')).toBeNull();
  });
});
