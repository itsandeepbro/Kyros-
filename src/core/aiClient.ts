import type {
  AIProviderId,
  HermesStatus,
  ProviderSettings,
  SystemMetricsSnapshot,
} from '../types/kyros';

export interface ProviderEnvStatus {
  gemini: {
    configured: boolean;
    defaultModel: string;
    supportedModels: string[];
    authSource: string;
  };
  ollama: {
    configured: boolean;
    defaultBaseUrl: string;
    defaultModel: string;
    apiModes: string[];
  };
  openai: {
    configured: boolean;
    defaultBaseUrl: string;
    defaultModel: string;
    authSource: string;
  };
  hermes: {
    configured: boolean;
    defaultBaseUrl: string;
  };
  artemis?: {
    configured: boolean;
    defaultBaseUrl: string;
  };
}

export interface ProviderTestResult {
  ok: boolean;
  provider: AIProviderId;
  model?: string;
  latencyMs: number;
  sampleReply?: string;
  error?: string;
  capabilities?: {
    streaming: boolean;
    systemInstruction: boolean;
    toolCalling: boolean;
  };
}

export const GEMINI_FAST_FALLBACKS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

export async function fetchProviderEnvStatus(): Promise<ProviderEnvStatus> {
  const res = await fetch('/api/providers/status');
  if (!res.ok) {
    throw new Error(`Failed to fetch provider status (${res.status}).`);
  }
  return res.json();
}

export async function fetchSystemMetrics(): Promise<SystemMetricsSnapshot> {
  const res = await fetch('/api/system/metrics');
  if (!res.ok) {
    throw new Error(`Failed to fetch host metrics (${res.status}).`);
  }
  return res.json();
}

export async function testProviderCompletion(
  provider: AIProviderId,
  settings: ProviderSettings,
): Promise<ProviderTestResult> {
  const model =
    provider === 'gemini'
      ? settings.geminiModel
      : provider === 'ollama'
        ? settings.ollamaModel
        : settings.openaiModel;
  const baseUrl =
    provider === 'ollama'
      ? settings.ollamaBaseUrl
      : provider === 'openai'
        ? settings.openaiBaseUrl
        : undefined;

  const res = await fetch('/api/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      model,
      baseUrl,
      ollamaApiMode: settings.ollamaApiMode,
      timeoutMs: Math.min(10000, Math.max(4000, settings.timeoutSeconds * 1000)),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as ProviderTestResult;
  return {
    ok: Boolean(res.ok && data.ok),
    provider,
    model: data.model || model,
    latencyMs: data.latencyMs || 0,
    sampleReply: data.sampleReply,
    error: data.error || (!res.ok ? `Request failed (${res.status})` : undefined),
    capabilities: data.capabilities,
  };
}

async function runSingleStreamAttempt(params: {
  provider: AIProviderId;
  model: string;
  baseUrl?: string;
  settings: ProviderSettings;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  externalSignal: AbortSignal;
  timeoutMs: number;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const {
    provider,
    model,
    baseUrl,
    settings,
    systemInstruction,
    messages,
    externalSignal,
    timeoutMs,
    onDelta,
  } = params;

  const attemptController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => attemptController.abort();
  if (externalSignal.aborted) {
    attemptController.abort();
  } else {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    attemptController.abort();
  }, timeoutMs);

  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider,
        model,
        baseUrl,
        ollamaApiMode: settings.ollamaApiMode,
        stream: settings.streaming,
        timeoutMs,
        systemInstruction,
        messages,
      }),
      signal: attemptController.signal,
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      const err = new Error(errJson.error || `AI request failed with status ${res.status}.`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const json = (await res.json()) as { text?: string; model?: string; error?: string };
      if (json.error) throw new Error(json.error);
      const full = json.text || '';
      if (full) onDelta(full);
      return { text: full, model: json.model || model };
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response body is not readable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let resolvedModel = model;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const block of events) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }
        if (!dataStr) continue;
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          continue;
        }

        if (eventName === 'delta' && typeof parsed.text === 'string') {
          fullText += parsed.text;
          onDelta(parsed.text);
        } else if (eventName === 'done') {
          if (typeof parsed.model === 'string') resolvedModel = parsed.model;
          if (typeof parsed.text === 'string' && !fullText) {
            fullText = parsed.text;
          }
        } else if (eventName === 'error') {
          throw new Error(typeof parsed.error === 'string' ? parsed.error : 'Stream interrupted.');
        }
      }
    }

    return { text: fullText, model: resolvedModel };
  } catch (err) {
    if (timedOut && !externalSignal.aborted) {
      throw new Error(`Model ${model} timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

export async function streamAIChat(params: {
  provider: AIProviderId;
  settings: ProviderSettings;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { provider, settings, systemInstruction, messages, signal, onDelta } = params;

  const primaryModel =
    provider === 'gemini'
      ? settings.geminiModel || 'gemini-3.5-flash-lite'
      : provider === 'ollama'
        ? settings.ollamaModel
        : settings.openaiModel;

  const baseUrl =
    provider === 'ollama'
      ? settings.ollamaBaseUrl
      : provider === 'openai'
        ? settings.openaiBaseUrl
        : undefined;

  // Give server enough headroom to perform fast multi-model failover within a single request
  const timeoutMs = Math.min(35000, Math.max(20000, (settings.timeoutSeconds || 25) * 1000));

  const candidates =
    provider === 'gemini'
      ? Array.from(new Set([primaryModel, ...GEMINI_FAST_FALLBACKS]))
      : [primaryModel];

  let lastError: unknown = null;
  for (let idx = 0; idx < candidates.length; idx++) {
    const candidateModel = candidates[idx];
    let emittedAny = false;
    try {
      return await runSingleStreamAttempt({
        provider,
        model: candidateModel,
        baseUrl,
        settings,
        systemInstruction,
        messages,
        externalSignal: signal,
        timeoutMs,
        onDelta: (chunk) => {
          emittedAny = true;
          onDelta(chunk);
        },
      });
    } catch (err) {
      lastError = err;
      if (signal.aborted || emittedAny) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const status = (err as Error & { status?: number })?.status;
      const retryable =
        status === 429 ||
        status === 503 ||
        status === 404 ||
        /429|503|quota|rate|overload|timed\s*out|timeout|unavailable/i.test(msg);
      if (!retryable || idx === candidates.length - 1) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('AI streaming failed.');
}

export async function discoverHermesBridge(baseUrl: string, timeoutSeconds = 10): Promise<HermesStatus> {
  try {
    const res = await fetch('/api/hermes/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl, timeoutMs: timeoutSeconds * 1000 }),
    });
    if (!res.ok) {
      return {
        connected: false,
        status: 'error',
        latencyMs: 0,
        message: `Hermes probe failed (HTTP ${res.status}).`,
        capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
      };
    }
    return (await res.json()) as HermesStatus;
  } catch (err) {
    return {
      connected: false,
      status: 'offline',
      latencyMs: 0,
      message: err instanceof Error ? err.message : 'Unable to reach KYROS Hermes adapter.',
      capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
    };
  }
}

export async function delegateToHermes(baseUrl: string, prompt: string, timeoutSeconds = 30) {
  const res = await fetch('/api/hermes/delegate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, prompt, timeoutMs: timeoutSeconds * 1000 }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    reply?: string;
    toolActivity?: unknown[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Hermes delegation failed (${res.status}).`);
  }
  return data;
}

export async function discoverArtemis(baseUrl: string, token?: string, timeoutSeconds = 10) {
  const res = await fetch('/api/agents/artemis/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl,
      token: token || undefined,
      timeoutMs: timeoutSeconds * 1000,
    }),
  });
  return (await res.json().catch(() => ({
    connected: false,
    status: 'error',
    latencyMs: 0,
    message: `Artemis discovery failed (HTTP ${res.status}).`,
  }))) as {
    connected: boolean;
    status: string;
    latencyMs: number;
    message: string;
  };
}

export async function delegateToArtemis(params: {
  baseUrl?: string;
  token?: string;
  prompt: string;
  action?: string;
  target?: string;
  timeoutSeconds?: number;
}) {
  const res = await fetch('/api/agents/artemis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl: params.baseUrl || undefined,
      token: params.token || undefined,
      prompt: params.prompt,
      action: params.action,
      target: params.target,
      timeoutMs: (params.timeoutSeconds || 15) * 1000,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    reply?: string;
    endpointUsed?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Artemis automation failed (${res.status}).`);
  }
  return data;
}
