import type {
  AgentConfig,
  AgentExecutorType,
  AllowedToolId,
  ApprovalPolicy,
  WorkerCapabilityId,
} from '../src/types/agents';
import type { AIProviderId, RiskLevel } from '../src/types/kyros';

export const ALLOWED_TOOL_CATALOG: ReadonlySet<AllowedToolId> = new Set([
  'read_study_context',
  'web_search_grounding',
  'hermes_code_delegate',
  'opencode_code_task',
  'device_automation',
  'in_app_automation',
  'system_tasks',
  'workflow_execution',
  'worker_list_projects',
  'worker_read_file',
  'worker_patch_file',
  'worker_run_tests',
  'verification_review',
]);

export const WORKER_CAPABILITY_CATALOG: ReadonlySet<WorkerCapabilityId> = new Set([
  'hermes',
  'artemis',
  'opencode',
  'device_automation',
  'in_app_automation',
  'list_projects',
  'read_file',
  'patch_file',
  'run_tests',
  'run_build',
]);

export function createDefaultAgentRegistry(): AgentConfig[] {
  return [
    {
      agentId: 'supervisor',
      name: 'KYROS Supervisor',
      role: 'supervisor',
      enabled: true,
      description:
        'Fast front-desk intelligence for Hindi, Hinglish, and English voice/text queries, intent routing, and structured Task Packet generation.',
      capabilities: ['intent-routing', 'task-packet-planning', 'hindi-hinglish-english', 'fast-voice-qa'],
      executor: 'provider',
      providerId: 'gemini',
      model: 'gemini-3.5-flash-lite',
      timeoutMs: 10_000,
      maxRetries: 1,
      priority: 100,
      concurrencyLimit: 3,
      allowedTools: [],
      riskCeiling: 'T1',
      approvalPolicy: 'on_risk',
    },
    {
      agentId: 'coding-hermes',
      name: 'Hermes Coding Agent',
      role: 'coding',
      enabled: true,
      description:
        'Primary coding executor running on Termux/Ubuntu via Hermes bridge or paired Termux Worker. Never silently switches executors when offline.',
      capabilities: ['code-editing', 'debugging', 'refactoring', 'termux-hermes'],
      executor: 'hermes',
      baseUrlRef: 'env:HERMES_BASE_URL',
      timeoutMs: 90_000,
      maxRetries: 0,
      priority: 95,
      fallbackAgentId: 'coding-opencode',
      concurrencyLimit: 1,
      allowedTools: ['hermes_code_delegate', 'worker_list_projects', 'worker_read_file', 'worker_patch_file', 'worker_run_tests'],
      riskCeiling: 'T2',
      approvalPolicy: 'on_risk',
    },
    {
      agentId: 'coding-opencode',
      name: 'OpenCode Fallback Agent',
      role: 'coding_fallback',
      enabled: true,
      description:
        'Explicit secondary coding executor invoked through the authenticated Termux Local Worker only when manually selected or approved as fallback.',
      capabilities: ['code-editing', 'opencode-cli', 'termux-worker'],
      executor: 'opencode-worker',
      baseUrlRef: 'worker:termux',
      timeoutMs: 90_000,
      maxRetries: 0,
      priority: 80,
      concurrencyLimit: 1,
      allowedTools: ['opencode_code_task', 'worker_list_projects', 'worker_read_file', 'worker_patch_file', 'worker_run_tests'],
      riskCeiling: 'T2',
      approvalPolicy: 'always',
    },
    {
      agentId: 'artemis',
      name: 'Artemis Automation Agent',
      role: 'automation',
      enabled: true,
      description:
        'Executes Android in-app automation (YouTube subscribe, Instagram follow, WhatsApp, screen-aware loops), device tasks, and multi-step workflows via KyrosAccessibilityService or Artemis bridge.',
      capabilities: ['device_automation', 'in_app_automation', 'system_tasks', 'workflow_execution'],
      executor: 'artemis',
      baseUrlRef: 'env:ARTEMIS_BASE_URL',
      timeoutMs: 30_000,
      maxRetries: 0,
      priority: 94,
      concurrencyLimit: 1,
      allowedTools: ['device_automation', 'in_app_automation', 'system_tasks', 'workflow_execution'],
      riskCeiling: 'T2',
      approvalPolicy: 'on_risk',
    },
    {
      agentId: 'research',
      name: 'Research Agent',
      role: 'research',
      enabled: true,
      description:
        'Web-grounded research specialist using Google Search grounding to return verified source links and citations. Never labels ungrounded output as live research.',
      capabilities: ['live-web-search', 'source-citations', 'fact-checking'],
      executor: 'provider',
      providerId: 'gemini',
      model: 'gemini-4-hydrogen',
      timeoutMs: 45_000,
      maxRetries: 1,
      priority: 85,
      concurrencyLimit: 2,
      allowedTools: ['web_search_grounding'],
      riskCeiling: 'T0',
      approvalPolicy: 'never',
    },
    {
      agentId: 'study',
      name: 'Study Specialist',
      role: 'study',
      enabled: true,
      description:
        'Fast academic specialist with read-only access to Study Manager syllabus, spaced revisions, and weak chapters when permission is granted.',
      capabilities: ['study-planning', 'concept-explanation', 'revision-coaching'],
      executor: 'provider',
      providerId: 'gemini',
      model: 'gemini-4-hydrogen',
      timeoutMs: 30_000,
      maxRetries: 1,
      priority: 85,
      concurrencyLimit: 2,
      allowedTools: ['read_study_context'],
      riskCeiling: 'T0',
      approvalPolicy: 'never',
    },
    {
      agentId: 'reasoning',
      name: 'Deep Reasoning Agent',
      role: 'reasoning',
      enabled: true,
      description:
        'High-depth analysis, system architecture, math proofs, and trade-off evaluation using your configured Gemini, OpenAI-compatible, or Ollama model.',
      capabilities: ['deep-analysis', 'architecture', 'stem-reasoning'],
      executor: 'provider',
      providerId: 'gemini',
      model: 'gemini-4-hydrogen',
      timeoutMs: 60_000,
      maxRetries: 1,
      priority: 80,
      concurrencyLimit: 2,
      allowedTools: [],
      riskCeiling: 'T0',
      approvalPolicy: 'never',
    },
    {
      agentId: 'verification',
      name: 'Verification Agent',
      role: 'verification',
      enabled: true,
      description:
        'Independent post-execution verifier that checks task outputs, grounding links, and test evidence rather than blindly trusting self-reports.',
      capabilities: ['output-verification', 'constraint-checking', 'safety-review'],
      executor: 'provider',
      providerId: 'gemini',
      model: 'gemini-3.5-flash-lite',
      timeoutMs: 15_000,
      maxRetries: 0,
      priority: 90,
      concurrencyLimit: 2,
      allowedTools: ['verification_review'],
      riskCeiling: 'T0',
      approvalPolicy: 'never',
    },
  ];
}

const VALID_PROVIDERS: ReadonlySet<AIProviderId> = new Set(['gemini', 'ollama', 'openai']);
const VALID_EXECUTORS: ReadonlySet<AgentExecutorType> = new Set(['provider', 'hermes', 'artemis', 'opencode-worker', 'local-tool']);
const VALID_POLICIES: ReadonlySet<ApprovalPolicy> = new Set(['never', 'on_risk', 'always']);
const VALID_RISKS: ReadonlySet<RiskLevel> = new Set(['T0', 'T1', 'T2']); // T3 is never auto-permitted

export function validateAgentConfigPatch(
  raw: unknown,
  existing: AgentConfig,
): { ok: true; patch: Partial<AgentConfig> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Configuration payload must be a JSON object.' };
  }
  const input = raw as Record<string, unknown>;
  const patch: Partial<AgentConfig> = {};

  // Reject any attempt to send secrets in agent config
  for (const forbidden of ['apiKey', 'api_key', 'secret', 'token', 'password']) {
    if (forbidden in input) {
      return { ok: false, error: `Field "${forbidden}" is prohibited. Store secrets strictly in server environment variables.` };
    }
  }

  if (typeof input.enabled === 'boolean') {
    patch.enabled = input.enabled;
  }

  if (typeof input.providerId === 'string') {
    if (!VALID_PROVIDERS.has(input.providerId as AIProviderId)) {
      return { ok: false, error: `Unsupported providerId "${input.providerId}".` };
    }
    patch.providerId = input.providerId as AIProviderId;
  }

  if (typeof input.model === 'string') {
    const cleanModel = input.model.trim();
    if (!cleanModel || cleanModel.length > 120 || !/^[a-zA-Z0-9._:/-]+$/.test(cleanModel)) {
      return { ok: false, error: 'Invalid model identifier format.' };
    }
    patch.model = cleanModel;
  }

  if (typeof input.executor === 'string') {
    if (!VALID_EXECUTORS.has(input.executor as AgentExecutorType)) {
      return { ok: false, error: `Unsupported executor "${input.executor}".` };
    }
    // Keep coding agents aligned to their safe executor boundary
    if (existing.agentId === 'coding-hermes' && input.executor !== 'hermes') {
      return { ok: false, error: 'Hermes Coding Agent executor must remain "hermes".' };
    }
    patch.executor = input.executor as AgentExecutorType;
  }

  if (typeof input.timeoutMs === 'number') {
    if (!Number.isFinite(input.timeoutMs) || input.timeoutMs < 5_000 || input.timeoutMs > 300_000) {
      return { ok: false, error: 'timeoutMs must be between 5000 and 300000 ms.' };
    }
    patch.timeoutMs = Math.floor(input.timeoutMs);
  }

  if (typeof input.maxRetries === 'number') {
    if (!Number.isInteger(input.maxRetries) || input.maxRetries < 0 || input.maxRetries > 3) {
      return { ok: false, error: 'maxRetries must be an integer between 0 and 3.' };
    }
    patch.maxRetries = input.maxRetries;
  }

  if (typeof input.priority === 'number') {
    if (!Number.isInteger(input.priority) || input.priority < 1 || input.priority > 100) {
      return { ok: false, error: 'priority must be an integer between 1 and 100.' };
    }
    patch.priority = input.priority;
  }

  if (typeof input.concurrencyLimit === 'number') {
    if (!Number.isInteger(input.concurrencyLimit) || input.concurrencyLimit < 1 || input.concurrencyLimit > 5) {
      return { ok: false, error: 'concurrencyLimit must be an integer between 1 and 5.' };
    }
    patch.concurrencyLimit = input.concurrencyLimit;
  }

  if (typeof input.approvalPolicy === 'string') {
    if (!VALID_POLICIES.has(input.approvalPolicy as ApprovalPolicy)) {
      return { ok: false, error: `Invalid approvalPolicy "${input.approvalPolicy}".` };
    }
    patch.approvalPolicy = input.approvalPolicy as ApprovalPolicy;
  }

  if (typeof input.riskCeiling === 'string') {
    if (!VALID_RISKS.has(input.riskCeiling as RiskLevel)) {
      return { ok: false, error: 'riskCeiling must be T0, T1, or T2 (T3 privileged actions are blocked).' };
    }
    patch.riskCeiling = input.riskCeiling as RiskLevel;
  }

  if (Array.isArray(input.allowedTools)) {
    const cleanTools: AllowedToolId[] = [];
    for (const t of input.allowedTools) {
      if (typeof t !== 'string' || !ALLOWED_TOOL_CATALOG.has(t as AllowedToolId)) {
        return { ok: false, error: `Tool "${String(t)}" is not in the KYROS capability catalog.` };
      }
      cleanTools.push(t as AllowedToolId);
    }
    patch.allowedTools = cleanTools;
  }

  if (typeof input.fallbackAgentId === 'string') {
    patch.fallbackAgentId = input.fallbackAgentId.trim() || undefined;
  }

  return { ok: true, patch };
}
