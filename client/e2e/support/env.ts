// E2E settings come from environment variables only (never commit credentials).

export const STORE_URL = process.env['STORE_URL'] || 'http://localhost:4200';
export const ADMIN_URL = process.env['ADMIN_URL'] || 'http://localhost:4300';

export const CREDENTIAL_VARIABLES = [
  'E2E_STAFF_EMAIL',
  'E2E_STAFF_PASSWORD',
  'E2E_ADMIN_EMAIL',
  'E2E_ADMIN_PASSWORD',
] as const;

export interface Credentials {
  email: string;
  password: string;
}

/** Throws a clear error listing every missing credential variable. */
export function assertCredentials(): void {
  const missing = CREDENTIAL_VARIABLES.filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    throw new Error(
      `E2E credentials missing: ${missing.join(', ')}.\n` +
        'Set them to seeded test accounts (a staff user and an admin user) before running npm run e2e.',
    );
  }
}

export function staff(): Credentials {
  assertCredentials();
  return { email: process.env['E2E_STAFF_EMAIL']!, password: process.env['E2E_STAFF_PASSWORD']! };
}

export function admin(): Credentials {
  assertCredentials();
  return { email: process.env['E2E_ADMIN_EMAIL']!, password: process.env['E2E_ADMIN_PASSWORD']! };
}

/** Unique suffix so parallel or repeated runs never collide on test data. */
export function runId(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}
