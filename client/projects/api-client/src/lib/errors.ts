import { HttpErrorResponse } from '@angular/common/http';
import { ProblemDetails } from './models';

/**
 * Seconds to wait according to the Retry-After header (delta-seconds or an HTTP date),
 * or null when the header is missing or unparseable.
 */
export function retryAfterSeconds(error: HttpErrorResponse, now: number = Date.now()): number | null {
  const header = error.headers?.get('Retry-After')?.trim();
  if (!header) return null;
  if (/^\d+$/.test(header)) return Number(header);
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

/** Turns an HTTP error (including RFC 7807 problem details) into a readable message. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof Error ? error.message : String(error);
  }

  if (error.status === 0) {
    return `Cannot reach ${error.url ?? 'the API gateway'}. Is the gateway running, and is apiBaseUrl in config.json correct?`;
  }

  const problem = asProblem(error.error);
  const detail = problem ? problemText(problem) : '';

  switch (error.status) {
    case 401:
      return detail || 'You are not signed in or your session has expired. Please sign in again.';
    case 403:
      return `You do not have permission to do this.${detail ? ` ${detail}` : ''}`;
    case 429: {
      const seconds = retryAfterSeconds(error);
      const wait = seconds === null ? 'Please wait a moment' : `Try again in ${seconds} second${seconds === 1 ? '' : 's'}`;
      return `Too many requests. ${wait} before retrying.`;
    }
  }

  if (detail) {
    // Server errors carry a correlation id: show it so the logs can be searched.
    return error.status >= 500 && problem?.correlationId
      ? `${detail} (correlation ID ${problem.correlationId})`
      : detail;
  }
  return `${error.status} ${error.statusText}`.trim();
}

function asProblem(body: unknown): ProblemDetails | null {
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === 'object' ? (body as ProblemDetails) : null;
}

function problemText(problem: ProblemDetails): string {
  if (problem.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors).flat();
    if (messages.length) return messages.join(' ');
  }
  if (problem.detail) return problem.title ? `${problem.title}: ${problem.detail}` : problem.detail;
  return problem.title ?? '';
}

/** Message for a failed sign-in: 401 from the login endpoint means wrong credentials. */
export function loginErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 401) {
    return 'Invalid email or password.';
  }
  return errorMessage(error);
}
