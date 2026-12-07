# api-client

Angular library used by both apps. Build it first: `npm run build:api-client` (output `dist/api-client`).

- `ConfigService`: loads runtime `config.json` (`apiBaseUrl`, `environment`); no fallback, reports an error instead.
- `ApiService`: typed calls for every API gateway endpoint.
- `AuthService`, `authInterceptor`, `authGuard`, `roleGuard(role)`: JWT session handling.
- `correlationIdInterceptor`, `errorMessage()`, `provideApiClient()`.
