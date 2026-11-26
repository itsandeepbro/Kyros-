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
      timeoutMs: Math.min(30000, settings.timeoutSeconds * 1000),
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

export async function streamAIChat(params: {
  provider: AIProviderId;
  settings: ProviderSettings;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { provider, settings, systemInstruction, messages, signal, onDelta } = params;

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

  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      model,
      baseUrl,
      ollamaApiMode: settings.ollamaApiMode,
      stream: settings.streaming,
      timeoutMs: settings.timeoutSeconds * 1000,
      systemInstruction,
      messages,
    }),
    signal,
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error || `AI request failed with status ${res.status}.`);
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
