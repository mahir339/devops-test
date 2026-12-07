import { Component, input } from '@angular/core';

/**
 * Full-page error shown instead of the app when config.json is missing or invalid.
 * Deliberately loud: the app must not guess an API URL.
 */
@Component({
  selector: 'ui-config-error',
  template: `
    <main class="container py-5" data-testid="config-error">
      <div class="card border-danger mx-auto" style="max-width: 42rem">
        <div class="card-header text-bg-danger fw-semibold">Configuration error</div>
        <div class="card-body">
          <p class="lead">{{ appName() }} cannot start because its runtime configuration is not usable.</p>
          <p class="font-monospace text-danger small" data-testid="config-error-message">{{ message() }}</p>
          <p class="mb-1">
            Every deployment must serve <code>{{ configUrl() }}</code> next to index.html, for example:
          </p>
          <pre class="bg-body-tertiary p-2 rounded small mb-3">{{ example }}</pre>
          <p class="small text-body-secondary mb-0">
            The file is rendered at deploy time by
            <code>node scripts/generate-config.mjs --app &lt;app&gt; --out &lt;folder&gt;/config.json</code>
            from the API_BASE_URL and APP_ENVIRONMENT variables. It is not part of the build output.
          </p>
        </div>
      </div>
    </main>
  `,
})
export class ConfigError {
  readonly appName = input('The application');
  readonly message = input('');
  readonly configUrl = input('config.json');

  protected readonly example = JSON.stringify(
    { apiBaseUrl: 'https://api.example.com', environment: 'staging' },
    null,
    2,
  );
}
