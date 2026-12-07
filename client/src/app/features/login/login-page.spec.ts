import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from 'api-client';
import { GW, STAFF, setup, text } from '../../../testing/test-helpers';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  let http: HttpTestingController;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    http = setup();
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  async function submit(returnUrl?: string) {
    const fixture = TestBed.createComponent(LoginPage);
    if (returnUrl) fixture.componentRef.setInput('returnUrl', returnUrl);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const email = el.querySelector<HTMLInputElement>('[data-testid="login-email"]')!;
    const password = el.querySelector<HTMLInputElement>('[data-testid="login-password"]')!;
    email.value = 'staff@example.com';
    email.dispatchEvent(new Event('input'));
    password.value = 'from-test';
    password.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    return { fixture, el };
  }

  it('signs in and returns to the requested page', async () => {
    const { fixture } = await submit('/orders/7');
    http.expectOne(`${GW}/api/auth/login`).flush({
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: STAFF,
    });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).user()).toEqual(STAFF);
    expect(navigateByUrl).toHaveBeenCalledWith('/orders/7');
  });

  it('ignores a returnUrl that points to another site', async () => {
    const { fixture } = await submit('https://evil.example/');
    http.expectOne(`${GW}/api/auth/login`).flush({
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      user: STAFF,
    });
    await fixture.whenStable();
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows invalid credentials on 401', async () => {
    const { fixture, el } = await submit();
    http.expectOne(`${GW}/api/auth/login`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    expect(text(el, 'login-error')).toBe('Invalid email or password.');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('explains why the user was sent to the login page', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.componentRef.setInput('reason', 'expired');
    await fixture.whenStable();
    expect(text(fixture.nativeElement, 'login-notice')).toContain('session expired');
  });
});
