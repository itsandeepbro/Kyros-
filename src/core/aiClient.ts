import type {
  AIProviderId,
  ApiKeyVault,
  HermesStatus,
  ProviderSettings,
  SystemMetricsSnapshot,
} from '../types/kyros';
import { resolveApiKeyForRequest } from './apiKeysStore';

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

function isCapacitorStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  return window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
}

export async function fetchProviderEnvStatus(): Promise<ProviderEnvStatus> {
  if (isCapacitorStandaloneApp()) {
    return {
      gemini: {
        configured: false,
        defaultModel: 'gemini-3.5-flash-lite',
        supportedModels: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'],
        authSource: 'On-device API Key Vault (Settings > API Keys)',
      },
      ollama: {
        configured: false,
        defaultBaseUrl: 'http://127.0.0.1:11434',
        defaultModel: 'llama3.2',
        apiModes: ['native', 'openai-compatible'],
      },
      openai: {
        configured: false,
        defaultBaseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'google/gemini-2.5-flash',
        authSource: 'On-device API Key Vault (OpenRouter / Groq / NVIDIA NIM)',
      },
      hermes: {
        configured: false,
        defaultBaseUrl: '',
      },
    };
  }
  const res = await fetch('/api/providers/status');
  if (!res.ok) {
    throw new Error(`Failed to fetch provider status (${res.status}).`);
  }
  return res.json();
}

export async function fetchSystemMetrics(): Promise<SystemMetricsSnapshot> {
  if (isCapacitorStandaloneApp()) {
    throw new Error('Standalone mobile runtime (no Node host server).');
  }
  const res = await fetch('/api/system/metrics');
  if (!res.ok) {
    throw new Error(`Failed to fetch host metrics (${res.status}).`);
  }
  return res.json();
}

// --- Direct Standalone Cloud API Helpers (Zero Backend / Zero Localhost Needed!) ---

function normalizeOpenAIChatEndpoint(baseUrl: string): string {
  const clean = (baseUrl || 'https://openrouter.ai/api/v1').trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

async function runGeminiDirect(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  stream: boolean;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { apiKey, model, systemInstruction, messages, stream, signal, onDelta } = params;
  const endpoint = stream
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const body: Record<string, unknown> = {
    contents,
    ...(systemInstruction
      ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
      : {}),
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Gemini API failed (${res.status}): ${errText.slice(0, 220) || res.statusText}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  if (!stream) {
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('') || '';
    if (text) onDelta(text);
    return { text, model };
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Gemini stream body unavailable.');

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const delta =
          parsed.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('') || '';
        if (delta) {
          fullText += delta;
          onDelta(delta);
        }
      } catch {
        // skip partial JSON chunk
      }
    }
  }

  return { text: fullText, model };
}

async function runOpenAICompatDirect(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  stream: boolean;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { apiKey, baseUrl, model, systemInstruction, messages, stream, signal, onDelta } = params;
  const endpoint = normalizeOpenAIChatEndpoint(baseUrl);

  const formattedMessages = [
    ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
    ...messages,
  ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (endpoint.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://kyros.app';
    headers['X-Title'] = 'KYROS Command Center';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      stream,
      messages: formattedMessages,
    }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Cloud API failed (${res.status}): ${errText.slice(0, 220) || res.statusText}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  if (!stream) {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content || '';
    if (text) onDelta(text);
    return { text, model };
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Cloud API stream unavailable.');

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content || '';
        if (delta) {
          fullText += delta;
          onDelta(delta);
        }
      } catch {
        // skip partial JSON chunk
      }
    }
  }

  return { text: fullText, model };
}

export async function testProviderCompletion(
  provider: AIProviderId,
  settings: ProviderSettings,
  apiKeys?: ApiKeyVault,
): Promise<ProviderTestResult> {
  const startedAt = Date.now();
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

  const resolvedKey = resolveApiKeyForRequest(provider, baseUrl, apiKeys);
  const timeoutMs = Math.min(12000, Math.max(5000, settings.timeoutSeconds * 1000));

  const runDirectTest = async (): Promise<ProviderTestResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      if (provider === 'gemini') {
        if (!resolvedKey.key) {
          return {
            ok: false,
            provider,
            model,
            latencyMs: Date.now() - startedAt,
            error: 'No Gemini API key saved. Add your Gemini API key in Settings > API Keys.',
          };
        }
        const candidates = Array.from(new Set([model || 'gemini-3.5-flash-lite', ...GEMINI_FAST_FALLBACKS]));
        let lastErr = '';
        for (const cand of candidates) {
          try {
            const resp = await runGeminiDirect({
              apiKey: resolvedKey.key,
              model: cand,
              systemInstruction: 'Reply concisely in one short sentence.',
              messages: [{ role: 'user', content: 'Reply with: KYROS connection verified.' }],
              stream: false,
              signal: controller.signal,
              onDelta: () => {},
            });
            if (resp.text.trim()) {
              return {
                ok: true,
                provider,
                model: cand,
                latencyMs: Date.now() - startedAt,
                sampleReply: resp.text.trim().slice(0, 140),
                capabilities: { streaming: true, systemInstruction: true, toolCalling: true },
              };
            }
          } catch (e) {
            lastErr = e instanceof Error ? e.message : String(e);
          }
        }
        return {
          ok: false,
          provider,
          model,
          latencyMs: Date.now() - startedAt,
          error: lastErr || 'Gemini direct completion test failed.',
        };
      }

      if (provider === 'openai') {
        if (!resolvedKey.key) {
          return {
            ok: false,
            provider,
            model,
            latencyMs: Date.now() - startedAt,
            error: 'No OpenRouter / Groq / NVIDIA NIM API key saved. Add a key in Settings > API Keys.',
          };
        }
        const resp = await runOpenAICompatDirect({
          apiKey: resolvedKey.key,
          baseUrl: baseUrl || 'https://openrouter.ai/api/v1',
          model,
          systemInstruction: 'Reply concisely.',
          messages: [{ role: 'user', content: 'Reply with: KYROS connection verified.' }],
          stream: false,
          signal: controller.signal,
          onDelta: () => {},
        });
        return {
          ok: Boolean(resp.text.trim()),
          provider,
          model,
          latencyMs: Date.now() - startedAt,
          sampleReply: resp.text.trim().slice(0, 140),
          capabilities: { streaming: true, systemInstruction: true, toolCalling: true },
        };
      }

      return {
        ok: false,
        provider,
        model,
        latencyMs: Date.now() - startedAt,
        error: 'Direct mobile test supports Gemini, OpenRouter, Groq, and NVIDIA NIM.',
      };
    } catch (err) {
      return {
        ok: false,
        provider,
        model,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Direct API connection test failed.',
      };
    } finally {
      clearTimeout(timer);
    }
  };

  if (isCapacitorStandaloneApp()) {
    return runDirectTest();
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (resolvedKey.key) {
      headers['x-kyros-api-key'] = resolvedKey.key;
    }

    const res = await fetch('/api/ai/test', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        provider,
        model,
        baseUrl,
        ollamaApiMode: settings.ollamaApiMode,
        timeoutMs,
      }),
    });

    if (res.status === 404 && resolvedKey.key) {
      return runDirectTest();
    }

    const data = (await res.json().catch(() => ({}))) as ProviderTestResult;
    return {
      ok: Boolean(res.ok && data.ok),
      provider,
      model: data.model || model,
      latencyMs: data.latencyMs || Date.now() - startedAt,
      sampleReply: data.sampleReply,
      error: data.error || (!res.ok ? `Request failed (${res.status})` : undefined),
      capabilities: data.capabilities,
    };
  } catch {
    if (resolvedKey.key) {
      return runDirectTest();
    }
    return {
      ok: false,
      provider,
      model,
      latencyMs: Date.now() - startedAt,
      error: 'Unable to reach AI backend. Add your API key in Settings > API Keys for standalone mode.',
    };
  }
}

async function runSingleStreamAttempt(params: {
  provider: AIProviderId;
  model: string;
  baseUrl?: string;
  settings: ProviderSettings;
  apiKeys?: ApiKeyVault;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  externalSignal: AbortSignal;
  timeoutMs: number;
  forceNonStream?: boolean;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const {
    provider,
    model,
    baseUrl,
    settings,
    apiKeys,
    systemInstruction,
    messages,
    externalSignal,
    timeoutMs,
    forceNonStream,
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

  const resolvedKey = resolveApiKeyForRequest(provider, baseUrl, apiKeys);
  const wantStream = !forceNonStream && settings.streaming;

  const runDirectCloud = async () => {
    if (provider === 'gemini') {
      if (!resolvedKey.key) {
        throw new Error('No Gemini API key saved. Open Settings > API Keys and add your Gemini key.');
      }
      return runGeminiDirect({
        apiKey: resolvedKey.key,
        model,
        systemInstruction,
        messages,
        stream: wantStream,
        signal: attemptController.signal,
        onDelta,
      });
    }
    if (provider === 'openai') {
      if (!resolvedKey.key) {
        throw new Error('No API key saved for OpenRouter / Groq / NVIDIA NIM. Add one in Settings > API Keys.');
      }
      return runOpenAICompatDirect({
        apiKey: resolvedKey.key,
        baseUrl: baseUrl || 'https://openrouter.ai/api/v1',
        model,
        systemInstruction,
        messages,
        stream: wantStream,
        signal: attemptController.signal,
        onDelta,
      });
    }
    throw new Error('Standalone mode requires a Cloud API key (Gemini, OpenRouter, Groq, or NVIDIA NIM) in Settings > API Keys.');
  };

  try {
    // 100% Standalone Capacitor APK: call Cloud API directly without any Express or localhost server!
    if (isCapacitorStandaloneApp()) {
      return await runDirectCloud();
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (resolvedKey.key) {
      headers['x-kyros-api-key'] = resolvedKey.key;
    }

    let res: Response;
    try {
      res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider,
          model,
          baseUrl,
          ollamaApiMode: settings.ollamaApiMode,
          stream: wantStream,
          timeoutMs,
          systemInstruction,
          messages,
        }),
        signal: attemptController.signal,
      });
    } catch (networkErr) {
      if (resolvedKey.key && !attemptController.signal.aborted) {
        return await runDirectCloud();
      }
      throw networkErr;
    }

    // If static host / Capacitor bundle has no /api/ai/chat route, seamlessly execute direct cloud call
    if (res.status === 404 && resolvedKey.key) {
      return await runDirectCloud();
    }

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
  apiKeys?: ApiKeyVault;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { provider, settings, apiKeys, systemInstruction, messages, signal, onDelta } = params;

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
        apiKeys,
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

/**
 * Fast non-streaming completion helper for the Maya-style Autonomous Micro-Task Planner.
 */
export async function completeOneShotAI(params: {
  provider: AIProviderId;
  settings: ProviderSettings;
  apiKeys?: ApiKeyVault;
  systemInstruction: string;
  prompt: string;
  signal?: AbortSignal;
}): Promise<{ text: string; model: string }> {
  const controller = new AbortController();
  const externalSignal = params.signal || controller.signal;
  const effectiveProvider: AIProviderId = params.provider === 'ollama' ? 'gemini' : params.provider;
  const primaryModel =
    effectiveProvider === 'gemini'
      ? params.settings.geminiModel || 'gemini-3.5-flash-lite'
      : params.settings.openaiModel;
  const baseUrl = effectiveProvider === 'openai' ? params.settings.openaiBaseUrl : undefined;

  return runSingleStreamAttempt({
    provider: effectiveProvider,
    model: primaryModel,
    baseUrl,
    settings: params.settings,
    apiKeys: params.apiKeys,
    systemInstruction: params.systemInstruction,
    messages: [{ role: 'user', content: params.prompt }],
    externalSignal,
    timeoutMs: 12000,
    forceNonStream: true,
    onDelta: () => {},
  });
}

export async function discoverHermesBridge(baseUrl: string, timeoutSeconds = 10): Promise<HermesStatus> {
  if (!baseUrl.trim()) {
    return {
      connected: false,
      status: 'unconfigured',
      latencyMs: 0,
      message: 'Optional Termux/Hermes bridge not configured. KYROS runs 100% standalone.',
      capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
    };
  }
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
      message: err instanceof Error ? err.message : 'Optional Hermes bridge unreachable.',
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
  if (!baseUrl.trim()) {
    return {
      connected: true,
      status: 'in-app',
      latencyMs: 1,
      message: 'In-App Artemis is active (Android Intents, deep links, Torch & Accessibility Service). Zero localhost server required.',
    };
  }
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
