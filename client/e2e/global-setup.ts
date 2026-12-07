import { ADMIN_URL, STORE_URL, assertCredentials } from './support/env';

/** Fails the whole run immediately when credentials are missing. */
export default function globalSetup(): void {
  assertCredentials();
  console.log(`E2E against store ${STORE_URL} and admin portal ${ADMIN_URL}`);
}
