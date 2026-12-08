import type { ChatErrorInfo } from '../types/kyros';

/**
 * Strips API keys, bearer tokens, and sensitive query parameters before displaying or logging diagnostics.
 */
export function redactSecrets(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/nvapi-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
}

/**
 * Normalizes raw provider / HTTP / network errors into friendly user-facing cards
 * without leaking raw API JSON, stack traces, or secrets.
 */
export function normalizeChatError(err: unknown, providerLabel = 'AI Provider'): ChatErrorInfo {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown error');
  const status = (err as { status?: number } | null)?.status;
  const safeDiag = redactSecrets(rawMessage).slice(0, 320);
  const lower = safeDiag.toLowerCase();

  if (status === 429 || /429|rate\s*limit|quota|resource_exhausted|too many requests/i.test(lower)) {
    return {
      code: 'RATE_LIMIT_429',
      title: 'Provider rate limit reached',
      summary: `${providerLabel} is temporarily rate-limiting requests. Wait a moment and retry, or switch to another configured model.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /api\s*key|unauthoriz|invalid.*key|permission_denied|not configured|no .* key saved/i.test(lower)
  ) {
    return {
      code: 'AUTH_KEY_INVALID',
      title: 'API key missing or invalid',
      summary: `Check your ${providerLabel} credentials in More → Settings → API Keys, then retry.`,
      retryable: false,
      diagnostic: safeDiag,
    };
  }

  if (status === 503 || /503|service\s*unavailable|overloaded|model.*unavailable/i.test(lower)) {
    return {
      code: 'PROVIDER_UNAVAILABLE_503',
      title: 'Provider temporarily unavailable',
      summary: `${providerLabel} is currently overloaded or unavailable. Retry shortly or switch models.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (status === 500 || status === 502 || /500|502|internal\s*server\s*error/i.test(lower)) {
    return {
      code: 'SERVER_ERROR_500',
      title: 'Provider server error',
      summary: `${providerLabel} returned an internal error while generating a reply. Please retry.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (/timed\s*out|timeout|etimedout/i.test(lower)) {
    return {
      code: 'TIMEOUT',
      title: 'Request timed out',
      summary: `${providerLabel} took too long to respond. Retry or try a faster model.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (/failed to fetch|networkerror|network|offline|enotfound|econnrefused/i.test(lower)) {
    return {
      code: 'NETWORK_UNAVAILABLE',
      title: 'Network unavailable',
      summary: 'Could not reach the AI service. Check your internet connection or local provider address and retry.',
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (/empty response|no response/i.test(lower)) {
    return {
      code: 'EMPTY_RESPONSE',
      title: 'Empty response received',
      summary: `${providerLabel} finished without returning text. Try rephrasing or retrying.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  if (/json|malformed|unexpected token|parse/i.test(lower)) {
    return {
      code: 'MALFORMED_RESPONSE',
      title: 'Unexpected provider response',
      summary: `${providerLabel} returned an unreadable payload. Retry or switch models.`,
      retryable: true,
      diagnostic: safeDiag,
    };
  }

  return {
    code: 'REQUEST_FAILED',
    title: 'Could not complete request',
    summary: `Something interrupted the response from ${providerLabel}. You can retry without duplicating your message.`,
    retryable: true,
    diagnostic: safeDiag,
  };
}
