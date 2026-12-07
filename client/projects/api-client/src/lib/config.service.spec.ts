import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CLIENT_CONFIG_URL, ConfigService, parseRuntimeConfig } from './config.service';

describe('parseRuntimeConfig', () => {
  it('accepts a valid config and strips trailing slashes', () => {
    expect(parseRuntimeConfig({ apiBaseUrl: 'https://api.example.com/gateway//', environment: 'staging' })).toEqual({
      ok: true,
      config: { apiBaseUrl: 'https://api.example.com/gateway', environment: 'staging' },
    });
  });

  it('rejects non-objects', () => {
    for (const value of [null, 'text', 42, []]) {
      expect(parseRuntimeConfig(value).ok).toBe(false);
    }
  });

  it('reports every problem', () => {
    const result = parseRuntimeConfig({ apiBaseUrl: 'localhost:5000', environment: 'prod' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems).toHaveLength(2);
      expect(result.problems[0]).toContain('"apiBaseUrl" must start with http:// or https://');
      expect(result.problems[1]).toContain('"environment" must be one of development, staging, production');
    }
  });

  it('rejects missing values, credentials, query strings and the old per-service format', () => {
    expect(parseRuntimeConfig({ environment: 'development' }).ok).toBe(false);
    expect(parseRuntimeConfig({ apiBaseUrl: 'http://user:pw@host', environment: 'development' }).ok).toBe(false);
    expect(parseRuntimeConfig({ apiBaseUrl: 'http://host/?x=1', environment: 'development' }).ok).toBe(false);
    expect(parseRuntimeConfig({ catalogApiUrl: 'http://localhost:5001' }).ok).toBe(false);
  });
});

describe('ConfigService', () => {
  let http: HttpTestingController;
  let config: ConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CLIENT_CONFIG_URL, useValue: 'assets/runtime-config.json' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    config = TestBed.inject(ConfigService);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('starts in the loading state and refuses to build URLs', () => {
    expect(config.status()).toBe('loading');
    expect(() => config.apiBaseUrl).toThrow(/not available/);
  });

  it('loads from the configured URL', async () => {
    const loading = config.load();
    http
      .expectOne('assets/runtime-config.json')
      .flush({ apiBaseUrl: 'https://gateway.example.com/', environment: 'production' });
    await loading;

    expect(config.status()).toBe('ready');
    expect(config.environment()).toBe('production');
    expect(config.apiUrl('/api/products')).toBe('https://gateway.example.com/api/products');
    expect(config.apiUrl('api/orders')).toBe('https://gateway.example.com/api/orders');
    expect(config.loadError()).toBe('');
  });

  it('fails loudly (no localhost fallback) when the file is missing', async () => {
    const loading = config.load();
    http.expectOne('assets/runtime-config.json').flush('not found', { status: 404, statusText: 'Not Found' });
    await loading;

    expect(config.status()).toBe('error');
    expect(config.loadError()).toBe('assets/runtime-config.json could not be loaded: HTTP 404 Not Found.');
    expect(() => config.apiUrl('/api/products')).toThrow(/HTTP 404/);
    expect(console.error).toHaveBeenCalled();
  });

  it('explains when index.html was served instead of JSON', async () => {
    const loading = config.load();
    http.expectOne('assets/runtime-config.json').flush('<!doctype html><html></html>', {
      status: 200,
      statusText: 'OK',
    });
    await loading;

    expect(config.status()).toBe('error');
    expect(config.loadError()).toContain('index.html');
  });

  it('explains unreachable servers and unparseable responses', async () => {
    let loading = config.load();
    http.expectOne('assets/runtime-config.json').error(new ProgressEvent('error'), { status: 0 });
    await loading;
    expect(config.loadError()).toContain('the server could not be reached');

    loading = config.load();
    http.expectOne('assets/runtime-config.json').error(new ProgressEvent('error'), { status: 200 });
    await loading;
    expect(config.loadError()).toContain('not valid JSON');
  });

  it('rejects an invalid file', async () => {
    const loading = config.load();
    http.expectOne('assets/runtime-config.json').flush({ apiBaseUrl: 'http://localhost:5000', environment: 'qa' });
    await loading;

    expect(config.status()).toBe('error');
    expect(config.loadError()).toContain('is invalid: "environment" must be one of');
  });

  it('only treats gateway URLs as API requests', () => {
    expect(config.isApiRequest('http://gateway.test/api/products')).toBe(false);
    config.useConfig({ apiBaseUrl: 'http://gateway.test', environment: 'development' });

    expect(config.isApiRequest('http://gateway.test/api/products')).toBe(true);
    expect(config.isApiRequest('http://gateway.test')).toBe(true);
    expect(config.isApiRequest('http://gateway.test.evil.example/api')).toBe(false);
    expect(config.isApiRequest('config.json')).toBe(false);
  });

  it('useConfig validates its input', () => {
    expect(() => config.useConfig({ apiBaseUrl: 'nope', environment: 'development' })).toThrow(/Invalid runtime config/);
  });
});
