import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { APP_ENVIRONMENTS, AppEnvironment, RuntimeConfig } from './models';

/** URL of the runtime config file. Defaults to "config.json" next to index.html. */
export const API_CLIENT_CONFIG_URL = new InjectionToken<string>('API_CLIENT_CONFIG_URL', {
  providedIn: 'root',
  factory: () => 'config.json',
});

export type ConfigStatus = 'loading' | 'ready' | 'error';

// Typical when a web server's SPA fallback answers a missing config.json with index.html.
const INDEX_HTML_HINT = 'was index.html returned because config.json is missing?';

export type RuntimeConfigResult =
  | { ok: true; config: RuntimeConfig }
  | { ok: false; problems: string[] };

/**
 * Validates the parsed content of config.json. Mirrors scripts/config-validation.mjs, which
 * renders the file at deploy time: apiBaseUrl must be an absolute http(s) URL without
 * credentials, query string or fragment; environment must be a known environment name.
 */
export function parseRuntimeConfig(value: unknown): RuntimeConfigResult {
  if (typeof value === 'string' && value.trimStart().startsWith('<')) {
    return { ok: false, problems: [`the response is HTML, not JSON (${INDEX_HTML_HINT})`] };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, problems: ['the file must contain a JSON object'] };
  }
  const raw = value as Record<string, unknown>;
  const problems: string[] = [];

  let apiBaseUrl = '';
  if (typeof raw['apiBaseUrl'] !== 'string' || !raw['apiBaseUrl'].trim()) {
    problems.push('"apiBaseUrl" is missing or empty');
  } else {
    apiBaseUrl = raw['apiBaseUrl'].trim();
    const problem = urlProblem(apiBaseUrl);
    if (problem) problems.push(`"apiBaseUrl" ${problem}`);
  }

  const environment = raw['environment'];
  if (typeof environment !== 'string' || !APP_ENVIRONMENTS.includes(environment as AppEnvironment)) {
    problems.push(`"environment" must be one of ${APP_ENVIRONMENTS.join(', ')}`);
  }

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    config: { apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''), environment: environment as AppEnvironment },
  };
}

function urlProblem(value: string): string | null {
  if (!/^https?:\/\/[^\s/?#]+/i.test(value)) return 'must start with http:// or https:// followed by a host';
  if (/\s/.test(value)) return 'must not contain spaces';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'is not a valid URL';
  }
  if (url.username || url.password) return 'must not contain credentials';
  if (url.search || url.hash) return 'must not contain a query string or fragment';
  return null;
}

/**
 * Loads config.json when the app starts. Because the file is read at runtime (not compiled
 * in), the SAME build artifact can be promoted from DEV to STG to PROD: only config.json
 * differs per environment.
 *
 * There is deliberately no fallback: when the file is missing or invalid, status() becomes
 * 'error', loadError() explains why, and the apps render a full-page configuration error
 * instead of silently talking to the wrong API.
 */
@Injectable({ providedIn: 'root' })
export class ConfigService {
  private readonly http = inject(HttpClient);
  readonly configUrl = inject(API_CLIENT_CONFIG_URL);

  private readonly current = signal<RuntimeConfig | null>(null);

  readonly status = signal<ConfigStatus>('loading');
  /** Why config.json could not be used. Empty when status() is not 'error'. */
  readonly loadError = signal('');
  readonly config = this.current.asReadonly();
  readonly environment = computed(() => this.current()?.environment ?? null);

  async load(): Promise<void> {
    let body: unknown;
    try {
      body = await firstValueFrom(this.http.get<unknown>(this.configUrl));
    } catch (error) {
      this.fail(`${this.configUrl} could not be loaded: ${describeLoadError(error)}`);
      return;
    }
    const result = parseRuntimeConfig(body);
    if (result.ok) {
      this.useConfig(result.config);
    } else {
      this.fail(`${this.configUrl} is invalid: ${result.problems.join('; ')}.`);
    }
  }

  /** Applies an already validated config (used by load() and by unit tests). */
  useConfig(config: RuntimeConfig): void {
    const result = parseRuntimeConfig(config);
    if (!result.ok) {
      throw new Error(`Invalid runtime config: ${result.problems.join('; ')}`);
    }
    this.current.set(result.config);
    this.loadError.set('');
    this.status.set('ready');
  }

  /** Gateway base URL. Throws when config.json has not been loaded successfully. */
  get apiBaseUrl(): string {
    const config = this.current();
    if (!config) {
      throw new Error(
        `Runtime configuration is not available (${this.loadError() || 'config.json not loaded yet'}).`,
      );
    }
    return config.apiBaseUrl;
  }

  /** Absolute URL for a gateway path, e.g. apiUrl('/api/products'). */
  apiUrl(path: string): string {
    return `${this.apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }

  /** True when the request goes to the gateway (only those get the access token). */
  isApiRequest(url: string): boolean {
    const config = this.current();
    if (!config) return false;
    return url === config.apiBaseUrl || url.startsWith(`${config.apiBaseUrl}/`);
  }

  private fail(message: string): void {
    this.current.set(null);
    this.status.set('error');
    this.loadError.set(message);
    console.error(`[config] ${message}`);
  }
}

function describeLoadError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'the server could not be reached.';
    if (error.status >= 200 && error.status < 300) {
      return `the response is not valid JSON (${INDEX_HTML_HINT}).`;
    }
    return `HTTP ${error.status} ${error.statusText}`.trim() + '.';
  }
  return error instanceof Error ? error.message : String(error);
}
