# client

Angular 22 workspace for the DevOps Test Store front ends. The browser talks **only** to the API gateway (JWT auth); see the API contract for the endpoints.

## Workspace

| Project | Path | Type | What it is |
| --- | --- | --- | --- |
| `api-client` | `projects/api-client` | library | Runtime config loading, typed `ApiService` for every gateway endpoint, `AuthService`, auth + correlation-id interceptors, `authGuard` / `roleGuard`, error messages |
| `ui-kit` | `projects/ui-kit` | library | Presentational components: navbar, login form, alert, page header, status badge, service status card, confirm dialog, config-error and access-denied screens |
| `devops-client` | `src/`, `public/` | app (port 4200) | Store app for staff: public product browse, status overview, customers, orders |
| `admin-portal` | `projects/admin-portal` | app (port 4300) | Admin-only: dashboard, products CRUD, inventory, order cancellation, notification log, users |
| E2E | `e2e/` | Playwright | Browser tests against the running apps and backend |

## Build order

```
api-client  ->  ui-kit  ->  devops-client, admin-portal
```

`tsconfig.json` maps `api-client` and `ui-kit` to `dist/api-client` and `dist/ui-kit`, so the apps (and `ui-kit`, which uses `api-client` types) compile against the **built** libraries, exactly like a published package. If a library was not built first, `npm run build:store` / `build:admin` stop with "library output not found ... run npm run build:libs"; a direct `ng build devops-client` fails with `Cannot find module 'api-client'`. A stale `dist/` means the apps compile against old library code, so rebuild the libraries whenever they change.

Outputs: `dist/api-client`, `dist/ui-kit`, `dist/devops-client/browser`, `dist/admin-portal/browser` (the two `browser` folders are the static sites to deploy).

## Runtime config: one artifact for every environment

Builds contain **no** API URL. Each deployed app must serve a `config.json` next to `index.html`:

```json
{ "apiBaseUrl": "https://api.example.com", "environment": "staging" }
```

- The production build does not emit `config.json` (it ships `config.template.json` to show the shape). Build once, then promote the same `browser` folder DEV -> STG -> PROD, rendering `config.json` per environment at deploy time:

  ```
  API_BASE_URL=https://gateway.stg.example.com APP_ENVIRONMENT=staging \
    node scripts/generate-config.mjs --app devops-client --out dist/devops-client/browser/config.json
  ```

- The script validates the values (absolute http(s) URL without credentials/query; known environment name) and exits non-zero with a clear message when they are missing or invalid. Real environment variables override `client/.env`.
- At startup the app loads `config.json`. If it is missing, not JSON (for example a server returning `index.html` instead) or invalid, the app shows a full-page **Configuration error** instead of guessing a URL.
- The navbar environment badge comes from `environment` in `config.json`.
- Serve `config.json` with caching disabled or short, so a re-rendered file takes effect.

| Variable | Used by | Example |
| --- | --- | --- |
| `API_BASE_URL` | `generate-config.mjs` (deploy time, `npm start`) | `http://localhost:5000` |
| `APP_ENVIRONMENT` | `generate-config.mjs` | `development`, `staging` or `production` |
| `STORE_URL`, `ADMIN_URL` | E2E | defaults `http://localhost:4200`, `http://localhost:4300` |
| `E2E_STAFF_EMAIL`, `E2E_STAFF_PASSWORD`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | E2E | seeded test accounts, never committed |

## Auth (client side)

- `POST /api/auth/login` returns a JWT, its expiry and the user. The session is kept in `sessionStorage` (per tab, per app origin) and restored on reload until it expires.
- The auth interceptor adds `Authorization: Bearer <token>` **only** to requests for `apiBaseUrl`. Any 401 (except from the login call) clears the session and opens `/login?returnUrl=...`. When the token expires, a timer signs the user out. There is no refresh token.
- Roles: `staff` and `admin`; admin also satisfies staff, matching the gateway policies. The store requires staff for everything except `/products` and `/login`. The admin portal requires admin and refuses staff accounts at sign-in ("Admin role required").
- The UI hides what a role cannot do, but the gateway is what enforces it.

## Commands

```bash
npm ci
cp .env.example .env          # local development only
npm run build:libs            # api-client, then ui-kit
npm start                     # store on :4200 (renders public/config.json from .env first)
npm run start:admin           # admin portal on :4300
```

| Script | Does |
| --- | --- |
| `build:libs`, `build:store`, `build:admin`, `build` | Build in order (`build` = libraries, then both apps) |
| `config:render -- --app <app> --out <file>` | Render config.json (deploy time) |
| `lint` | ESLint for all four projects, plus type-check and lint `e2e/` |
| `test:ci` | node:test for the scripts, then unit tests (Vitest) with coverage for all four projects. Needs `build:libs` first |
| `test:api-client`, `test:ui-kit`, `test:store`, `test:admin`, `test:scripts` | Individual test suites |
| `e2e:install`, `e2e` | Install the Playwright browser, run the E2E tests |

Test reports for pipelines: JUnit in `test-results/<project>/junit.xml`, coverage (Cobertura, lcov, HTML) in `coverage/<project>/`, E2E JUnit in `e2e/results/junit.xml` and HTML report in `e2e/playwright-report/`.

## E2E tests

E2E needs everything running: the gateway, all backend services, the message broker and notification-worker, both apps (served with a `config.json` pointing at the gateway), and seeded staff + admin users whose credentials are passed in the `E2E_*` variables. The run stops immediately when credentials are missing. `npx playwright test --config e2e/playwright.config.ts --list` works without a backend.

Scenarios: staff sign-in/sign-out, anonymous redirect, placing an order, admin cancelling it with stock restored, the order-confirmation and cancellation notifications appearing (asynchronously, polled for up to 20 s), staff rejected by the admin portal, and admin product create/edit/delete. Tests create their own data with unique `E2E ...` names. On a fresh Linux agent, install browser dependencies with `npx playwright install --with-deps chromium`.

## Run locally against the backend (no containers)

1. Start the backend as described in [`../server/README.md`](../server/README.md) section 7. The gateway must answer on `http://localhost:5000`.
   Its `Cors__AllowedOrigins` must include `http://localhost:4200` and `http://localhost:4300` (the defaults do).
2. `npm ci`, `cp .env.example .env`, `npm run build:libs`.
3. `npm start` (store, :4200) and `npm run start:admin` (admin portal, :4300), each in its own terminal.
   The `prestart` steps check the libraries are built and write `public/config.json` / `projects/admin-portal/public/config.json` from `.env`.
4. Sign in with a seed user from identity-service (`staff@example.com` for the store, `admin@example.com` for both apps).
   The passwords are whatever you set in `Identity__SeedUsers__N__Password`.
5. E2E against this setup:
   ```bash
   E2E_STAFF_EMAIL=staff@example.com E2E_STAFF_PASSWORD=<pw> E2E_ADMIN_EMAIL=admin@example.com E2E_ADMIN_PASSWORD=<pw> npm run e2e
   ```
   Each run signs in many times. The gateway allows 10 sign-ins per IP per minute by default, so run the
   gateway with `Gateway__LoginPermitsPerMinute=200` (or similar) in any environment used for E2E. Otherwise tests fail with 429.

Deploying a built app: copy `dist/<app>/browser/` to any static web server, then render `config.json` next to `index.html` with
`API_BASE_URL=<public gateway URL> APP_ENVIRONMENT=<development|staging|production> node scripts/generate-config.mjs --app <app> --out <folder>/config.json`.
The server must send `index.html` for unknown paths (client-side routing) and must not cache `config.json`.
