import type { AgentTaskPacket } from '../src/types/agents';
import { validateSafeEndpointUrl } from './hermesAdapter';

export interface AccessibilityAutomationStep {
  action:
    | 'openAppByPackage'
    | 'openUrl'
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

const DYNAMIC_ARTEMIS_APPS: Array<{
  id: string;
  name: string;
  aliases: string[];
  packageName?: string;
  url: string;
  searchUrl?: (q: string) => string;
}> = [
  { id: 'youtube', name: 'YouTube', aliases: ['youtube', 'yt'], packageName: 'com.google.android.youtube', url: 'https://www.youtube.com', searchUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
  { id: 'instagram', name: 'Instagram', aliases: ['instagram', 'insta', 'ig'], packageName: 'com.instagram.android', url: 'https://www.instagram.com', searchUrl: (q) => `https://www.instagram.com/${encodeURIComponent(q.replace(/^@+/, ''))}/` },
  { id: 'whatsapp', name: 'WhatsApp', aliases: ['whatsapp', 'wa'], packageName: 'com.whatsapp', url: 'https://web.whatsapp.com', searchUrl: (q) => `https://wa.me/?text=${encodeURIComponent(q)}` },
  { id: 'spotify', name: 'Spotify', aliases: ['spotify'], packageName: 'com.spotify.music', url: 'https://open.spotify.com', searchUrl: (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}` },
  { id: 'github', name: 'GitHub', aliases: ['github'], packageName: 'com.github.android', url: 'https://github.com', searchUrl: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
  { id: 'gmail', name: 'Gmail', aliases: ['gmail', 'email', 'mail'], packageName: 'com.google.android.gm', url: 'https://mail.google.com' },
  { id: 'maps', name: 'Google Maps', aliases: ['google maps', 'maps'], packageName: 'com.google.android.apps.maps', url: 'https://maps.google.com', searchUrl: (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}` },
  { id: 'chrome', name: 'Chrome', aliases: ['chrome', 'browser'], packageName: 'com.android.chrome', url: 'https://www.google.com' },
  { id: 'google', name: 'Google', aliases: ['google'], packageName: 'com.google.android.googlequicksearchbox', url: 'https://www.google.com', searchUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'telegram', name: 'Telegram', aliases: ['telegram', 'tg'], packageName: 'org.telegram.messenger', url: 'https://web.telegram.org' },
  { id: 'twitter', name: 'X (Twitter)', aliases: ['twitter', 'x', 'x.com'], packageName: 'com.twitter.android', url: 'https://x.com', searchUrl: (q) => `https://x.com/search?q=${encodeURIComponent(q)}` },
  { id: 'reddit', name: 'Reddit', aliases: ['reddit'], packageName: 'com.reddit.frontpage', url: 'https://www.reddit.com', searchUrl: (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}` },
  { id: 'netflix', name: 'Netflix', aliases: ['netflix'], packageName: 'com.netflix.mediaclient', url: 'https://www.netflix.com' },
  { id: 'amazon', name: 'Amazon', aliases: ['amazon'], packageName: 'in.amazon.mShop.android.shopping', url: 'https://www.amazon.in', searchUrl: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
  { id: 'flipkart', name: 'Flipkart', aliases: ['flipkart'], packageName: 'com.flipkart.android', url: 'https://www.flipkart.com', searchUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  { id: 'drive', name: 'Google Drive', aliases: ['google drive', 'drive'], packageName: 'com.google.android.apps.docs', url: 'https://drive.google.com' },
  { id: 'linkedin', name: 'LinkedIn', aliases: ['linkedin'], packageName: 'com.linkedin.android', url: 'https://www.linkedin.com' },
  { id: 'notion', name: 'Notion', aliases: ['notion'], packageName: 'notion.id', url: 'https://www.notion.so' },
  { id: 'wikipedia', name: 'Wikipedia', aliases: ['wikipedia', 'wiki'], packageName: 'org.wikipedia', url: 'https://en.wikipedia.org', searchUrl: (q) => `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}` },
  { id: 'chatgpt', name: 'ChatGPT', aliases: ['chatgpt'], packageName: 'com.openai.chatgpt', url: 'https://chatgpt.com' },
];

function sanitizeDynamicUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
  const hasProto = /^https?:\/\//i.test(trimmed);
  const isDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s]*)?$/i.test(trimmed);
  if (!hasProto && !isDomain) return undefined;
  try {
    const parsed = new URL(hasProto ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function extractDynamicUrlFromObjective(objective: string): string | undefined {
  const full = objective.match(/https?:\/\/[^\s"'<>]+/i);
  if (full) return sanitizeDynamicUrl(full[0].replace(/[.,!?;:)]+$/, ''));
  const domain = objective.match(/\b((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s"'<>]*)?)\b/i);
  if (domain) return sanitizeDynamicUrl(domain[1].replace(/[.,!?;:)]+$/, ''));
  return undefined;
}

function matchDynamicArtemisApp(candidate: string) {
  const clean = candidate.trim().toLowerCase();
  if (!clean) return undefined;
  for (const app of DYNAMIC_ARTEMIS_APPS) {
    if (
      app.id === clean ||
      app.name.toLowerCase() === clean ||
      app.packageName?.toLowerCase() === clean ||
      app.aliases.some((alias) => alias === clean)
    ) {
      return app;
    }
  }
  for (const app of DYNAMIC_ARTEMIS_APPS) {
    if (
      app.aliases.some((alias) => {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`, 'i').test(clean);
      })
    ) {
      return app;
    }
  }
  return undefined;
}

export function buildInAppAutomationPlan(params: {
  actionType?: string;
  target?: string;
  url?: string;
  packageName?: string;
  app?: string;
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

  if (actionType === 'whatsapp_send' || /\bwhatsapp\b/i.test(params.objective)) {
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

  if (actionType === 'take_screenshot' || /\bscreenshot\b/i.test(params.objective)) {
    return {
      summary: 'Prepared Android global screenshot action.',
      steps: [{ action: 'performGlobalAction', target: 'TAKE_SCREENSHOT', timeoutMs: 2500 }],
    };
  }

  // Dynamic explicit URL / domain resolution
  const resolvedUrl =
    sanitizeDynamicUrl(params.url) ||
    sanitizeDynamicUrl(target) ||
    extractDynamicUrlFromObjective(params.objective);
  if (resolvedUrl) {
    let label = resolvedUrl;
    try {
      label = new URL(resolvedUrl).hostname.replace(/^www\./i, '');
    } catch {
      // keep raw
    }
    return {
      summary: `Prepared dynamic link launch for ${label}.`,
      deepLinkUrl: resolvedUrl,
      steps: [{ action: 'openUrl', target: resolvedUrl, timeoutMs: 4000 }],
    };
  }

  // Dynamic app / Android package resolution (Spotify, GitHub, Gmail, Maps, Instagram, etc.)
  const explicitPkg = (params.packageName || '').trim();
  const matchedApp =
    (params.app ? matchDynamicArtemisApp(params.app) : undefined) ||
    (explicitPkg ? matchDynamicArtemisApp(explicitPkg) : undefined) ||
    (target ? matchDynamicArtemisApp(target) : undefined) ||
    matchDynamicArtemisApp(params.objective);

  if (matchedApp || explicitPkg) {
    const pkg = explicitPkg || matchedApp?.packageName;
    const label = matchedApp?.name || explicitPkg;
    const steps: AccessibilityAutomationStep[] = pkg
      ? [{ action: 'openAppByPackage', target: pkg, timeoutMs: 4000 }]
      : matchedApp?.url
        ? [{ action: 'openUrl', target: matchedApp.url, timeoutMs: 4000 }]
        : [{ action: 'getScreenTree', timeoutMs: 3000 }];

    return {
      summary: `Prepared dynamic app launch for ${label}.`,
      deepLinkUrl: matchedApp?.url,
      steps,
    };
  }

  // Dynamic web search when explicitly asked to search
  const searchMatch = params.objective.match(/\b(?:search|google|look\s+up)\s+(?:for\s+)?(.+)$/i);
  if (actionType === 'search_web' || searchMatch?.[1]?.trim()) {
    const q = (searchMatch?.[1] || target || params.objective).trim();
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    return {
      summary: `Prepared web search for "${q}".`,
      deepLinkUrl: searchUrl,
      steps: [{ action: 'openUrl', target: searchUrl, timeoutMs: 4000 }],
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
  url?: string;
  packageName?: string;
  app?: string;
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
    url: params.url,
    packageName: params.packageName,
    app: params.app,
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
