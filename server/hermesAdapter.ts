import type { AgentTaskPacket } from '../src/types/agents';

export function validateSafeEndpointUrl(rawUrl: string, allowLoopback: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid endpoint URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https protocols are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  const blockedHosts = new Set([
    '169.254.169.254',
    'metadata.google.internal',
    'metadata.goog',
    '0.0.0.0',
    '[::]',
  ]);
  if (blockedHosts.has(host) || host.startsWith('169.254.') || host.startsWith('fe80:') || host.startsWith('[fe80:')) {
    throw new Error('Access to link-local or cloud metadata addresses is blocked.');
  }
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (isLoopback && !allowLoopback) {
    throw new Error('Loopback addresses are only allowed for local Ollama or Hermes bridges.');
  }
  if (!isLoopback && parsed.protocol !== 'https:') {
    const isPrivateLan =
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    if (!allowLoopback || !isPrivateLan) {
      throw new Error('Remote endpoints must use HTTPS.');
    }
  }
  return parsed;
}

export function buildHermesTaskPrompt(packet: AgentTaskPacket): string {
  const lines = [
    `[KYROS TASK PACKET ${packet.taskId}]`,
    `OBJECTIVE: ${packet.objective}`,
    packet.context ? `CONTEXT:\n${packet.context}` : '',
    `RISK LEVEL: ${packet.riskLevel}`,
    `ALLOWED CAPABILITIES: ${packet.toolAllowlist.join(', ') || 'none'}`,
    `CONSTRAINTS:`,
    ...packet.constraints.map((c) => `- ${c}`),
    `REQUESTED OUTPUTS:`,
    ...packet.requestedOutputs.map((o) => `- ${o}`),
    `VERIFICATION PLAN:`,
    ...packet.verificationPlan.map((v) => `- ${v}`),
    `RESPONSE REQUIREMENTS: Report exact changed files, tool actions taken, and verification output. Never claim success unless verified.`,
  ];
  return lines.filter(Boolean).join('\n');
}

export interface HermesExecutionOutput {
  ok: true;
  summary: string;
  outputText: string;
  artifacts: string[];
  changedFiles: string[];
  toolActivity: Array<{ tool: string; detail: string; timestamp?: number }>;
  durationMs: number;
}

export interface HermesExecutionFailure {
  ok: false;
  code: 'OFFLINE' | 'TIMEOUT' | 'CANCELLED' | 'HTTP_ERROR';
  error: string;
  durationMs: number;
}

export async function executeHermesBridgeTask(params: {
  packet: AgentTaskPacket;
  baseUrl: string;
  timeoutMs: number;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<HermesExecutionOutput | HermesExecutionFailure> {
  const startedAt = Date.now();
  const targetUrl = params.baseUrl.trim().replace(/\/+$/, '');
  if (!targetUrl) {
    return {
      ok: false,
      code: 'OFFLINE',
      error: 'Hermes bridge URL is not configured.',
      durationMs: 0,
    };
  }

  let validated: URL;
  try {
    validated = validateSafeEndpointUrl(targetUrl, true);
  } catch (err) {
    return {
      ok: false,
      code: 'OFFLINE',
      error: err instanceof Error ? err.message : 'Invalid Hermes bridge URL.',
      durationMs: Date.now() - startedAt,
    };
  }

  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (params.signal.aborted) {
    return { ok: false, code: 'CANCELLED', error: 'Task cancelled before Hermes dispatch.', durationMs: 0 };
  }
  params.signal.addEventListener('abort', onParentAbort, { once: true });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(5_000, Math.min(180_000, params.timeoutMs)));

  const fetchFn = params.fetchImpl || fetch;
  const prompt = buildHermesTaskPrompt(params.packet);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.HERMES_API_KEY) {
      headers.Authorization = `Bearer ${process.env.HERMES_API_KEY}`;
    }

    const resp = await fetchFn(`${validated.origin}${validated.pathname.replace(/\/+$/, '')}/api/agent`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        taskId: params.packet.taskId,
        riskLevel: params.packet.riskLevel,
        toolAllowlist: params.packet.toolAllowlist,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);
    params.signal.removeEventListener('abort', onParentAbort);

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        ok: false,
        code: 'HTTP_ERROR',
        error: `Hermes returned HTTP ${resp.status}: ${errText.slice(0, 200) || resp.statusText}`,
        durationMs: Date.now() - startedAt,
      };
    }

    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const reply = String(json.reply || json.output || json.text || '').trim();
    const rawTools = Array.isArray(json.toolActivity) ? json.toolActivity : [];
    const toolActivity = rawTools.map((entry) => {
      if (typeof entry === 'string') return { tool: 'hermes', detail: entry, timestamp: Date.now() };
      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        return {
          tool: String(obj.tool || obj.name || 'hermes'),
          detail: String(obj.detail || obj.summary || obj.status || ''),
          timestamp: typeof obj.timestamp === 'number' ? obj.timestamp : Date.now(),
        };
      }
      return { tool: 'hermes', detail: String(entry), timestamp: Date.now() };
    });

    const changedFiles = Array.isArray(json.changedFiles)
      ? json.changedFiles.map((f) => String(f)).slice(0, 50)
      : [];
    const artifacts = Array.isArray(json.artifacts)
      ? json.artifacts.map((a) => String(a)).slice(0, 50)
      : [...changedFiles];

    return {
      ok: true,
      summary: reply ? reply.split('\n')[0].slice(0, 220) : 'Hermes returned an empty reply.',
      outputText: reply,
      artifacts,
      changedFiles,
      toolActivity,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    clearTimeout(timer);
    params.signal.removeEventListener('abort', onParentAbort);
    if (params.signal.aborted && !timedOut) {
      return {
        ok: false,
        code: 'CANCELLED',
        error: 'Hermes execution was cancelled by operator.',
        durationMs: Date.now() - startedAt,
      };
    }
    if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
      return {
        ok: false,
        code: 'TIMEOUT',
        error: `Hermes request timed out after ${Math.round(params.timeoutMs / 1000)}s.`,
        durationMs: Date.now() - startedAt,
      };
    }
    return {
      ok: false,
      code: 'OFFLINE',
      error: `Hermes bridge unreachable: ${err instanceof Error ? err.message : 'connection failed'}`,
      durationMs: Date.now() - startedAt,
    };
  }
}
