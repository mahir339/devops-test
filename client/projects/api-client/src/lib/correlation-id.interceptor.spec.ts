import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CORRELATION_ID_HEADER, correlationIdInterceptor, newCorrelationId } from './correlation-id.interceptor';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('correlationIdInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([correlationIdInterceptor])), provideHttpClientTesting()],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('adds a unique correlation id to each request', async () => {
    const first = firstValueFrom(client.get('/a'));
    const second = firstValueFrom(client.get('/b'));
    const reqA = http.expectOne('/a');
    const reqB = http.expectOne('/b');
    const idA = reqA.request.headers.get(CORRELATION_ID_HEADER);
    const idB = reqB.request.headers.get(CORRELATION_ID_HEADER);

    expect(idA).toMatch(UUID_PATTERN);
    expect(idB).toMatch(UUID_PATTERN);
    expect(idA).not.toBe(idB);

    reqA.flush({});
    reqB.flush({});
    await Promise.all([first, second]);
  });

  it('keeps an existing correlation id', async () => {
    const request = firstValueFrom(client.get('/c', { headers: { [CORRELATION_ID_HEADER]: 'fixed-id' } }));
    const req = http.expectOne('/c');
    expect(req.request.headers.get(CORRELATION_ID_HEADER)).toBe('fixed-id');
    req.flush({});
    await request;
  });
});

describe('newCorrelationId', () => {
  it('falls back to getRandomValues when randomUUID is unavailable', () => {
    const original = crypto.randomUUID;
    try {
      Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
      expect(newCorrelationId()).toMatch(UUID_PATTERN);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
