/**
 * KYROS Autonomous Micro-Task Execution Engine (Maya AI Style)
 *
 * Breaks multi-step user requests into sequential safe micro-tasks and runs them
 * completely in-app — either via instant <10ms offline Needle 3 decomposition or
 * via the user's configured Cloud AI provider (Gemini / OpenRouter / NVIDIA NIM / Groq).
 */

import type { AIProviderId, ApiKeyVault, ProviderSettings } from '../types/kyros';
import {
  ALLOWLISTED_WEB_APPS,
  routeSingleCommand,
  splitCompoundClauses,
  type ParsedCommand,
} from './commandRouter';
import { completeOneShotAI } from './aiClient';

export type MicroTaskAction =
  | 'open_app'
  | 'youtube_search'
  | 'web_search'
  | 'set_timer'
  | 'toggle_torch'
  | 'check_battery'
  | 'take_screenshot'
  | 'navigate'
  | 'start_study'
  | 'in_app_action'
  | 'speak';

export interface MicroTaskStep {
  id: string;
  action: MicroTaskAction;
  label: string;
  args: Record<string, unknown>;
}

export interface MicroTaskPlan {
  goal: string;
  plannerSource: 'needle3-offline' | 'cloud-ai';
  steps: MicroTaskStep[];
}

export interface MicroTaskStepOutcome {
  stepId: string;
  label: string;
  ok: boolean;
  summary: string;
  linkUrl?: string;
  linkLabel?: string;
}

const ALLOWED_ACTIONS = new Set<MicroTaskAction>([
  'open_app',
  'youtube_search',
  'web_search',
  'set_timer',
  'toggle_torch',
  'check_battery',
  'take_screenshot',
  'navigate',
  'start_study',
  'in_app_action',
  'speak',
]);

function parsedToMicroStep(parsed: ParsedCommand, idx: number): MicroTaskStep | null {
  const id = `step-${idx + 1}`;
  switch (parsed.intent) {
    case 'open_app': {
      const searchQuery = typeof parsed.payload?.searchQuery === 'string' ? parsed.payload.searchQuery : '';
      if (parsed.target === 'youtube' && searchQuery) {
        return {
          id,
          action: 'youtube_search',
          label: `Search YouTube: ${searchQuery}`,
          args: { query: searchQuery, url: parsed.payload?.url },
        };
      }
      if (parsed.target === 'google' && searchQuery) {
        return {
          id,
          action: 'web_search',
          label: `Search Web: ${searchQuery}`,
          args: { query: searchQuery, url: parsed.payload?.url },
        };
      }
      return {
        id,
        action: 'open_app',
        label: parsed.label,
        args: {
          appId: parsed.payload?.appId || parsed.target,
          appName: parsed.payload?.appName || parsed.target || 'App',
          url: parsed.payload?.url || '',
          packageName: parsed.payload?.packageName,
        },
      };
    }
    case 'set_timer':
      return {
        id,
        action: 'set_timer',
        label: parsed.label,
        args: { seconds: Number(parsed.payload?.seconds) || Number(parsed.target) || 300 },
      };
    case 'toggle_torch':
      return {
        id,
        action: 'toggle_torch',
        label: parsed.label,
        args: { enabled: Boolean(parsed.payload?.enabled) },
      };
    case 'check_battery':
      return {
        id,
        action: 'check_battery',
        label: 'Check device battery',
        args: {},
      };
    case 'take_screenshot':
      return {
        id,
        action: 'take_screenshot',
        label: 'Capture screenshot',
        args: {},
      };
    case 'navigate':
      return {
        id,
        action: 'navigate',
        label: parsed.label,
        args: { tab: parsed.target || 'home' },
      };
    case 'start_study':
      return {
        id,
        action: 'start_study',
        label: parsed.label,
        args: { subjectHint: parsed.target || '' },
      };
    case 'in_app_action':
      return {
        id,
        action: 'in_app_action',
        label: parsed.label,
        args: { ...(parsed.payload || {}), target: parsed.target },
      };
    default:
      return null;
  }
}

/**
 * Instant <10ms offline micro-task decomposer for compound commands.
 */
export function buildOfflineMicroTaskPlan(
  goal: string,
  preSplitClauses?: string[],
): MicroTaskPlan | null {
  const clauses = (preSplitClauses && preSplitClauses.length > 0 ? preSplitClauses : splitCompoundClauses(goal))
    .map((c) => c.trim())
    .filter(Boolean);

  if (clauses.length < 2) return null;

  const steps: MicroTaskStep[] = [];
  for (let i = 0; i < clauses.length && steps.length < 6; i++) {
    const parsed = routeSingleCommand(clauses[i], false);
    const step = parsedToMicroStep(parsed, steps.length);
    if (step) steps.push(step);
  }

  if (steps.length < 2) return null;
  return {
    goal,
    plannerSource: 'needle3-offline',
    steps,
  };
}

function extractJsonObject(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Planner did not return valid JSON.');
  }
}

export function sanitizeCloudMicroSteps(rawSteps: unknown): MicroTaskStep[] {
  if (!Array.isArray(rawSteps)) return [];
  const valid: MicroTaskStep[] = [];

  for (let i = 0; i < rawSteps.length && valid.length < 6; i++) {
    const item = rawSteps[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const action = String(obj.action || '').trim() as MicroTaskAction;
    if (!ALLOWED_ACTIONS.has(action)) continue;

    const rawArgs = obj.args && typeof obj.args === 'object' ? (obj.args as Record<string, unknown>) : {};
    const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 80) : action;

    // Normalize app targets cleanly against allowlisted apps when possible
    if (action === 'open_app') {
      const appQuery = String(rawArgs.app || rawArgs.appId || rawArgs.appName || '').toLowerCase();
      const matched = ALLOWLISTED_WEB_APPS.find(
        (a) => a.id === appQuery || a.aliases.some((al) => appQuery.includes(al)),
      );
      if (matched) {
        valid.push({
          id: `step-${valid.length + 1}`,
          action,
          label: label || `Open ${matched.name}`,
          args: {
            appId: matched.id,
            appName: matched.name,
            url: matched.url,
            packageName: matched.packageName,
          },
        });
        continue;
      }
      const rawUrl = String(rawArgs.url || '').trim();
      if (/^https?:\/\//i.test(rawUrl)) {
        valid.push({
          id: `step-${valid.length + 1}`,
          action,
          label,
          args: {
            appName: String(rawArgs.appName || rawArgs.app || 'Website'),
            url: rawUrl,
          },
        });
      }
      continue;
    }

    valid.push({
      id: `step-${valid.length + 1}`,
      action,
      label,
      args: rawArgs,
    });
  }

  return valid;
}

const PLANNER_SYSTEM_PROMPT = `You are KYROS Autonomous Micro-Task Planner (Maya AI style).
Convert the user's request into a concise JSON execution plan of 1 to 6 safe sequential device/app micro-tasks.
Return ONLY valid JSON with this exact shape (no markdown, no explanation):
{
  "steps": [
    {
      "action": "open_app" | "youtube_search" | "web_search" | "set_timer" | "toggle_torch" | "check_battery" | "take_screenshot" | "navigate" | "start_study" | "in_app_action" | "speak",
      "label": "Short human-readable step label",
      "args": {}
    }
  ]
}
Action args rules:
- open_app: { "app": "youtube" | "spotify" | "whatsapp" | "instagram" | "gmail" | "desmos" | "ncert" | "khanacademy" | "google" | "github", "url"?: "https://..." }
- youtube_search: { "query": "search terms" }
- web_search: { "query": "search terms" }
- set_timer: { "seconds": 1200 }
- toggle_torch: { "enabled": true | false }
- check_battery: {}
- take_screenshot: {}
- navigate: { "tab": "home" | "chat" | "study" | "study:planner" | "study:focus" | "study:performance" | "more:settings" }
- start_study: { "subjectHint": "Maths" }
- in_app_action: { "actionType": "youtube_subscribe" | "instagram_follow", "channel"?: "...", "username"?: "..." }
- speak: { "text": "Brief JARVIS confirmation" }
NEVER output shell commands or destructive operations.`;

/**
 * Plans sequential micro-tasks using offline Needle 3 first, then Cloud AI (Gemini / OpenRouter / NVIDIA NIM / Groq).
 */
export async function planMicroTasks(params: {
  goal: string;
  offlineClauses?: string[];
  forceCloudPlanner?: boolean;
  provider: AIProviderId;
  providerSettings: ProviderSettings;
  apiKeys?: ApiKeyVault;
  signal?: AbortSignal;
}): Promise<MicroTaskPlan> {
  const { goal, offlineClauses, forceCloudPlanner, provider, providerSettings, apiKeys, signal } = params;

  if (!forceCloudPlanner) {
    const offline = buildOfflineMicroTaskPlan(goal, offlineClauses);
    if (offline) return offline;
  }

  try {
    const response = await completeOneShotAI({
      provider,
      settings: providerSettings,
      apiKeys,
      systemInstruction: PLANNER_SYSTEM_PROMPT,
      prompt: `Plan micro-tasks for: ${goal}`,
      signal,
    });
    const parsed = extractJsonObject(response.text) as { steps?: unknown };
    const steps = sanitizeCloudMicroSteps(parsed?.steps);
    if (steps.length > 0) {
      return {
        goal,
        plannerSource: 'cloud-ai',
        steps,
      };
    }
  } catch {
    // Fall back to offline splitter if cloud planning fails or no API key is configured yet
  }

  const fallbackOffline = buildOfflineMicroTaskPlan(goal, offlineClauses);
  if (fallbackOffline) return fallbackOffline;

  // Single-step safe fallback if even offline splitter couldn't find multiple clauses
  const single = routeSingleCommand(goal, false);
  const singleStep = parsedToMicroStep(single, 0);
  if (singleStep) {
    return {
      goal,
      plannerSource: 'needle3-offline',
      steps: [singleStep],
    };
  }

  return {
    goal,
    plannerSource: 'needle3-offline',
    steps: [
      {
        id: 'step-1',
        action: 'web_search',
        label: `Search web: ${goal.slice(0, 48)}`,
        args: { query: goal },
      },
    ],
  };
}
