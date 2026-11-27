import type { AgentTaskPacket } from '../src/types/agents';
import { validateSafeEndpointUrl } from './hermesAdapter';

export interface AccessibilityAutomationStep {
  action:
    | 'openAppByPackage'
    | 'getScreenTree'
    | 'clickByText'
    | 'clickByContentDesc'
    | 'inputText'
    | 'performScroll'
    | 'performGlobalAction'
    | 'wait';
  target?: string;
  value?: string;
  timeoutMs?: number;
}

export interface ArtemisExecutionOutput {
  ok: true;
  mode: 'artemis-bridge' | 'accessibility-playbook';
  summary: string;
  outputText: string;
  steps: AccessibilityAutomationStep[];
  deepLinkUrl?: string;
  artifacts: string[];
  changedFiles: string[];
  toolActivity: Array<{ tool: string; detail: string; timestamp?: number }>;
  durationMs: number;
}

export interface ArtemisExecutionFailure {
  ok: false;
  code: 'OFFLINE' | 'TIMEOUT' | 'CANCELLED' | 'HTTP_ERROR';
  error: string;
  durationMs: number;
}

export function buildArtemisTaskPrompt(packet: AgentTaskPacket): string {
  return [
    `[KYROS ARTEMIS AUTOMATION PACKET ${packet.taskId}]`,
    `OBJECTIVE: ${packet.objective}`,
    packet.context ? `CONTEXT:\n${packet.context}` : '',
    `RISK LEVEL: ${packet.riskLevel}`,
    `ALLOWED CAPABILITIES: ${packet.toolAllowlist.join(', ') || 'device_automation, in_app_automation'}`,
    `CONSTRAINTS:`,
    ...packet.constraints.map((c) => `- ${c}`),
    `MAX STEPS: 8`,
    `RESPONSE REQUIREMENTS: Return structured execution summary, executed Accessibility steps, and verified outcome.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildInAppAutomationPlan(params: {
  actionType?: string;
  target?: string;
  message?: string;
  objective: string;
}): {
  summary: string;
  steps: AccessibilityAutomationStep[];
  deepLinkUrl?: string;
} {
  const target = (params.target || '').trim();
  const actionType = (params.actionType || '').toLowerCase();

  if (actionType === 'youtube_subscribe' || /youtube.*subscribe|subscribe.*youtube/i.test(params.objective)) {
    const channel = target || params.objective.replace(/.*?(youtube\s+pe|on\s+youtube|subscribe\s+(to\s+)?)/i, '').replace(/\b(subscribe|karo|please|channel)\b/gi, '').trim() || 'Channel';
    return {
      summary: `Prepared YouTube subscribe automation for "${channel}".`,
      deepLinkUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(channel)}`,
      steps: [
        { action: 'openAppByPackage', target: 'com.google.android.youtube', timeoutMs: 4000 },
        { action: 'clickByContentDesc', target: 'Search', timeoutMs: 4000 },
        { action: 'inputText', value: channel, timeoutMs: 4000 },
        { action: 'clickByText', target: channel, timeoutMs: 4000 },
        { action: 'clickByText', target: 'Subscribe', timeoutMs: 4000 },
      ],
    };
  }

  if (actionType === 'instagram_follow' || /instagram.*follow|follow.*instagram|insta.*follow/i.test(params.objective)) {
    const rawUser = target || params.objective.replace(/.*?(instagram\s+pe|insta\s+pe|on\s+instagram|follow\s+)/i, '').replace(/\b(follow|karo|please|account|profile)\b/gi, '').trim() || 'profile';
    const cleanHandle = rawUser.replace(/^@+/, '');
    return {
      summary: `Prepared Instagram follow automation for "@${cleanHandle}".`,
      deepLinkUrl: `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`,
      steps: [
        { action: 'openAppByPackage', target: 'com.instagram.android', timeoutMs: 4000 },
        { action: 'clickByContentDesc', target: 'Search and explore', timeoutMs: 4000 },
        { action: 'inputText', value: cleanHandle, timeoutMs: 4000 },
        { action: 'clickByText', target: cleanHandle, timeoutMs: 4000 },
        { action: 'clickByText', target: 'Follow', timeoutMs: 4000 },
      ],
    };
  }

  if (actionType === 'whatsapp_send' || /whatsapp/i.test(params.objective)) {
    const contact = target || 'Contact';
    const text = (params.message || '').trim();
    return {
      summary: `Prepared WhatsApp message workflow for "${contact}".`,
      deepLinkUrl: text
        ? `https://wa.me/?text=${encodeURIComponent(text)}`
        : 'https://web.whatsapp.com/',
      steps: [
        { action: 'openAppByPackage', target: 'com.whatsapp', timeoutMs: 4000 },
        { action: 'clickByContentDesc', target: 'Search', timeoutMs: 4000 },
        { action: 'inputText', value: contact, timeoutMs: 4000 },
        { action: 'clickByText', target: contact, timeoutMs: 4000 },
        ...(text
          ? [
              { action: 'inputText' as const, value: text, timeoutMs: 4000 },
              { action: 'clickByContentDesc' as const, target: 'Send', timeoutMs: 4000 },
            ]
          : []),
      ],
    };
  }

  if (actionType === 'take_screenshot' || /screenshot/i.test(params.objective)) {
    return {
      summary: 'Prepared Android global screenshot action.',
      steps: [{ action: 'performGlobalAction', target: 'TAKE_SCREENSHOT', timeoutMs: 2500 }],
    };
  }

  // Generic screen-aware loop seed (max 8 steps)
  return {
    summary: `Prepared screen-aware Artemis workflow for "${params.objective.slice(0, 80)}".`,
    steps: [
      { action: 'getScreenTree', timeoutMs: 3000 },
      ...(target ? [{ action: 'clickByText' as const, target, timeoutMs: 4000 }] : []),
    ],
  };
}

export async function executeArtemisBridgeTask(params: {
  packet: AgentTaskPacket;
  baseUrl?: string;
  token?: string;
  actionType?: string;
  target?: string;
  message?: string;
  screenTree?: unknown;
  timeoutMs?: number;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<ArtemisExecutionOutput | ArtemisExecutionFailure> {
  const startedAt = Date.now();
  const targetUrl = (params.baseUrl || process.env.ARTEMIS_BASE_URL || '').trim().replace(/\/+$/, '');
  const fallbackPlan = buildInAppAutomationPlan({
    actionType: params.actionType,
    target: params.target,
    message: params.message,
    objective: params.packet.objective,
  });

  // If no remote Artemis bridge is configured, return the verified local Accessibility playbook + deep link
  if (!targetUrl) {
    return {
      ok: true,
      mode: 'accessibility-playbook',
      summary: fallbackPlan.summary,
      outputText: `${fallbackPlan.summary} ${fallbackPlan.steps.length} Accessibility step(s) ready.`,
      steps: fallbackPlan.steps,
      deepLinkUrl: fallbackPlan.deepLinkUrl,
      artifacts: [],
      changedFiles: [],
      toolActivity: [
        {
          tool: 'in_app_automation',
          detail: `Generated ${fallbackPlan.steps.length}-step playbook (Artemis webhook offline; native Accessibility / deep link ready)`,
          timestamp: Date.now(),
        },
      ],
      durationMs: Date.now() - startedAt,
    };
  }

  let validated: URL;
  try {
    validated = validateSafeEndpointUrl(targetUrl, true);
  } catch (err) {
    return {
      ok: false,
      code: 'OFFLINE',
      error: err instanceof Error ? err.message : 'Invalid Artemis endpoint URL.',
      durationMs: Date.now() - startedAt,
    };
  }

  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (params.signal.aborted) {
    return { ok: false, code: 'CANCELLED', error: 'Task cancelled before Artemis dispatch.', durationMs: 0 };
  }
  params.signal.addEventListener('abort', onParentAbort, { once: true });

  let timedOut = false;
  const timeoutMs = Math.max(3_000, Math.min(60_000, params.timeoutMs ?? 12_000));
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const fetchFn = params.fetchImpl || fetch;
  const prompt = buildArtemisTaskPrompt(params.packet);
  const authToken = (params.token || process.env.ARTEMIS_API_KEY || '').trim();

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const endpoint = `${validated.origin}${validated.pathname.replace(/\/+$/, '')}/api/execute`;
    const resp = await fetchFn(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        taskId: params.packet.taskId,
        prompt,
        objective: params.packet.objective,
        actionType: params.actionType,
        target: params.target,
        message: params.message,
        steps: fallbackPlan.steps,
        screenTree: params.screenTree,
        maxSteps: 8,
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
        error: `Artemis returned HTTP ${resp.status}: ${errText.slice(0, 200) || resp.statusText}`,
        durationMs: Date.now() - startedAt,
      };
    }

    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const reply = String(json.reply || json.summary || json.output || fallbackPlan.summary).trim();
    const returnedSteps = Array.isArray(json.steps)
      ? (json.steps.slice(0, 8) as AccessibilityAutomationStep[])
      : fallbackPlan.steps;

    const rawTools = Array.isArray(json.toolActivity) ? json.toolActivity : [];
    const toolActivity =
      rawTools.length > 0
        ? rawTools.map((entry) => {
            if (typeof entry === 'string') return { tool: 'artemis', detail: entry, timestamp: Date.now() };
            const obj = (entry || {}) as Record<string, unknown>;
            return {
              tool: String(obj.tool || 'artemis'),
              detail: String(obj.detail || obj.status || ''),
              timestamp: Date.now(),
            };
          })
        : [{ tool: 'artemis_bridge', detail: `Executed via ${validated.origin}`, timestamp: Date.now() }];

    return {
      ok: true,
      mode: 'artemis-bridge',
      summary: reply.split('\n')[0].slice(0, 220),
      outputText: reply,
      steps: returnedSteps,
      deepLinkUrl: typeof json.deepLinkUrl === 'string' ? json.deepLinkUrl : fallbackPlan.deepLinkUrl,
      artifacts: Array.isArray(json.artifacts) ? json.artifacts.map(String).slice(0, 20) : [],
      changedFiles: [],
      toolActivity,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    clearTimeout(timer);
    params.signal.removeEventListener('abort', onParentAbort);
    if (params.signal.aborted && !timedOut) {
      return { ok: false, code: 'CANCELLED', error: 'Artemis task cancelled.', durationMs: Date.now() - startedAt };
    }
    // Graceful fallback: when Artemis bridge is unreachable, return the verified Accessibility playbook instead of dead-ending
    return {
      ok: true,
      mode: 'accessibility-playbook',
      summary: `${fallbackPlan.summary} (Artemis webhook unreachable; using local playbook)`,
      outputText: `${fallbackPlan.summary} Local Accessibility steps / deep link ready (${err instanceof Error ? err.message : 'offline'}).`,
      steps: fallbackPlan.steps,
      deepLinkUrl: fallbackPlan.deepLinkUrl,
      artifacts: [],
      changedFiles: [],
      toolActivity: [
        {
          tool: 'in_app_automation',
          detail: `Fallback playbook prepared (${fallbackPlan.steps.length} steps)`,
          timestamp: Date.now(),
        },
      ],
      durationMs: Date.now() - startedAt,
    };
  }
}

export async function discoverArtemisBridge(baseUrl?: string, token?: string, timeoutMs = 5000) {
  const startedAt = Date.now();
  const targetUrl = (baseUrl || process.env.ARTEMIS_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!targetUrl) {
    return {
      connected: false,
      status: 'standby' as const,
      latencyMs: 0,
      message: 'Artemis endpoint unconfigured. Local Accessibility playbooks & deep links remain active.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(2000, Math.min(15000, timeoutMs)));
  try {
    const validated = validateSafeEndpointUrl(targetUrl, true);
    const headers: Record<string, string> = { Accept: 'application/json' };
    const authToken = (token || process.env.ARTEMIS_API_KEY || '').trim();
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const resp = await fetch(`${validated.origin}${validated.pathname.replace(/\/+$/, '')}/health`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      return {
        connected: false,
        status: 'error' as const,
        latencyMs: Date.now() - startedAt,
        message: `Artemis returned HTTP ${resp.status}.`,
      };
    }
    return {
      connected: true,
      status: 'connected' as const,
      latencyMs: Date.now() - startedAt,
      message: `Artemis connected (${Date.now() - startedAt}ms).`,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      connected: false,
      status: 'offline' as const,
      latencyMs: Date.now() - startedAt,
      message: `Artemis offline (${err instanceof Error ? err.message : 'unreachable'}). Local Accessibility playbooks remain ready.`,
    };
  }
}
