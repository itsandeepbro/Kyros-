import crypto from 'node:crypto';
import type { AgentConfig, AgentTaskPacket, AllowedToolId } from '../src/types/agents';
import type { RiskLevel } from '../src/types/kyros';
import { ALLOWED_TOOL_CATALOG } from './agentRegistry';

const PROHIBITED_SHELL_OR_SECRETS = [
  /\b(rm\s+-rf|sudo\s+|mkfs|dd\s+if=|chmod\s+777|shutdown|reboot|kill\s+-9)\b/i,
  /\b(curl\s+.*\|\s*(sh|bash)|wget\s+.*\|\s*(sh|bash))\b/i,
  /(~\/\.ssh|\/etc\/shadow|id_rsa|read\s+\.env|print\s+\.env|dump\s+api\s+keys|show\s+process\.env|browser\s+cookies)/i,
];

const APPROVAL_REQUIRED_PATTERNS = [
  /\b(delete|remove|drop|truncate|wipe|purge)\s+(file|files|folder|directory|repo|branch|database)/i,
  /\b(git\s+push|npm\s+install|pkg\s+install|apt\s+install|pip\s+install|download\s+from)\b/i,
  /\b(outside\s+workspace|\/sdcard|\/etc\/|\/usr\/)\b/i,
];

const EXPLICIT_OPENCODE_PATTERN = /\b(opencode|open\s+code)\b/i;
const ARTEMIS_PATTERNS = [
  /\b(artemis|youtube\s+pe.*subscribe|subscribe.*youtube|instagram\s+pe.*follow|insta\s+pe.*follow|follow.*instagram|whatsapp\s+(pe|par|send|message)|take\s+screenshot|click\s+by\s+text|in-?app\s+automation)\b/i,
];
const CODING_PATTERNS = [
  /\b(hermes|code|coding|bug|debug|fix\s+error|refactor|typescript|javascript|python|react|express|endpoint|component|function|unit\s+test|compile|build\s+error|pull\s+request|git\s+diff|patch|repo|repository|termux)\b/i,
  /\b(code\s+likho|bug\s+fix|app\s+banao|script\s+likho|error\s+thik\s+karo)\b/i,
];

const RESEARCH_PATTERNS = [
  /\b(research|web\s+search|search\s+online|search\s+the\s+web|latest\s+news|current\s+price|today'?s\s+news|find\s+sources|cite\s+sources|look\s+up\s+online|recent\s+release)\b/i,
  /\b(aaj\s+ki\s+news|internet\s+pe\s+khojo|web\s+se\s+dhoondo|taaza\s+khabar)\b/i,
];

const STUDY_PATTERNS = [
  /\b(study|syllabus|chapter|ncert|revision|exam|pre-?board|mock\s+test|mistake\s+notebook|quadratic|trigonometry|physics|chemistry|biology|maths|mathematics|social\s+science|homework)\b/i,
  /\b(padhai|padhna|syllabus\s+dikhao|revision\s+plan)\b/i,
];

const REASONING_PATTERNS = [
  /\b(architecture|trade-?off|compare\s+in\s+detail|deep\s+analysis|step-by-step\s+proof|mathematical\s+proof|system\s+design|evaluate\s+pros\s+and\s+cons|root\s+cause)\b/i,
];

const HINDI_DEVANAGARI = /[\u0900-\u097F]/;
const HINGLISH_MARKERS = /\b(karo|banao|batao|dikhao|likho|kya|kaise|mera|meri|aaj|padhai|thik|samjhao|chahiye)\b/i;

export function detectLanguageHint(input: string): 'en' | 'hi' | 'hinglish' {
  if (HINDI_DEVANAGARI.test(input)) return 'hi';
  if (HINGLISH_MARKERS.test(input)) return 'hinglish';
  return 'en';
}

export interface DeterministicRouteDecision {
  assignedAgentId: string;
  riskLevel: RiskLevel;
  approvalRequired: boolean;
  blocked: boolean;
  blockReason?: string;
  approvalReason?: string;
  rationale: string;
  languageHint: 'en' | 'hi' | 'hinglish';
  requestedOutputs: string[];
  constraints: string[];
  verificationPlan: string[];
}

export function classifyRequestDeterministically(
  rawInput: string,
  agents: AgentConfig[],
  explicitAgentId?: string,
  options?: { requireT2Approval?: boolean },
): DeterministicRouteDecision {
  const input = rawInput.trim();
  const languageHint = detectLanguageHint(input);
  const requireT2Approval = options?.requireT2Approval !== false;

  // 1. Hard T3 safety block for arbitrary shell / secrets exfiltration (ALWAYS enforced)
  if (PROHIBITED_SHELL_OR_SECRETS.some((re) => re.test(input))) {
    return {
      assignedAgentId: 'supervisor',
      riskLevel: 'T3',
      approvalRequired: true,
      blocked: true,
      blockReason:
        'Blocked by KYROS safety policy (T3): arbitrary shell commands, destructive system operations, and .env/SSH/secret reads are prohibited.',
      rationale: 'Deterministic T3 safety gate intercepted prohibited shell or secret-access request.',
      languageHint,
      requestedOutputs: ['Safety refusal explanation'],
      constraints: ['Do not execute any shell command or access sensitive files.'],
      verificationPlan: ['Confirm zero external actions were executed.'],
    };
  }

  const requiresMutationApproval = APPROVAL_REQUIRED_PATTERNS.some((re) => re.test(input));

  // 2. Explicit agent override (only if agent exists and is enabled)
  if (explicitAgentId) {
    const target = agents.find((a) => a.agentId === explicitAgentId);
    if (target && target.enabled) {
      const riskLevel: RiskLevel =
        requiresMutationApproval || target.executor === 'opencode-worker'
          ? 'T2'
          : target.executor === 'hermes'
            ? 'T1'
            : 'T0';
      const approvalRequired =
        requireT2Approval &&
        (requiresMutationApproval ||
          target.approvalPolicy === 'always' ||
          (target.approvalPolicy === 'on_risk' && riskLevel === 'T2'));
      return {
        assignedAgentId: target.agentId,
        riskLevel,
        approvalRequired,
        blocked: false,
        approvalReason: approvalRequired
          ? `Explicit approval required by ${target.name} policy (${riskLevel}).`
          : undefined,
        rationale: `User explicitly selected ${target.name}.`,
        languageHint,
        requestedOutputs: buildRequestedOutputs(target.role),
        constraints: buildConstraints(target.role),
        verificationPlan: buildVerificationPlan(target.role),
      };
    }
  }

  // 3. Deterministic domain routing before any LLM call
  if (EXPLICIT_OPENCODE_PATTERN.test(input)) {
    return {
      assignedAgentId: 'coding-opencode',
      riskLevel: 'T2',
      approvalRequired: requireT2Approval,
      blocked: false,
      approvalReason: requireT2Approval
        ? 'OpenCode execution on Termux Worker requires explicit operator approval.'
        : undefined,
      rationale: 'Explicitly requested OpenCode coding executor.',
      languageHint,
      requestedOutputs: buildRequestedOutputs('coding_fallback'),
      constraints: buildConstraints('coding_fallback'),
      verificationPlan: buildVerificationPlan('coding_fallback'),
    };
  }

  if (ARTEMIS_PATTERNS.some((re) => re.test(input))) {
    const isMutatingInApp = /\b(subscribe|follow|send|message|post|like|comment|delete)\b/i.test(input);
    const approvalRequired = requireT2Approval && isMutatingInApp;
    return {
      assignedAgentId: 'artemis',
      riskLevel: isMutatingInApp ? 'T2' : 'T1',
      approvalRequired,
      blocked: false,
      approvalReason: approvalRequired
        ? 'In-app UI automation modifies external app state and requires explicit approval.'
        : undefined,
      rationale: 'Device / in-app automation routed deterministically to Artemis Automation Agent.',
      languageHint,
      requestedOutputs: buildRequestedOutputs('automation'),
      constraints: buildConstraints('automation'),
      verificationPlan: buildVerificationPlan('automation'),
    };
  }

  const isExplicitHermes = /\bhermes\b/i.test(input);

  if (!isExplicitHermes && RESEARCH_PATTERNS.some((re) => re.test(input))) {
    return {
      assignedAgentId: 'research',
      riskLevel: 'T0',
      approvalRequired: false,
      blocked: false,
      rationale: 'Live information / web research request routed to Research Agent with search grounding.',
      languageHint,
      requestedOutputs: buildRequestedOutputs('research'),
      constraints: buildConstraints('research'),
      verificationPlan: buildVerificationPlan('research'),
    };
  }

  if (CODING_PATTERNS.some((re) => re.test(input))) {
    const riskLevel: RiskLevel = requiresMutationApproval ? 'T2' : 'T1';
    const approvalRequired = requireT2Approval && requiresMutationApproval;
    return {
      assignedAgentId: 'coding-hermes',
      riskLevel,
      approvalRequired,
      blocked: false,
      approvalReason: approvalRequired
        ? 'Detected destructive or package/git mutation intent; explicit approval required before Hermes execution.'
        : undefined,
      rationale: 'Coding request routed by policy to primary coding executor (Hermes on Termux).',
      languageHint,
      requestedOutputs: buildRequestedOutputs('coding'),
      constraints: buildConstraints('coding'),
      verificationPlan: buildVerificationPlan('coding'),
    };
  }

  if (STUDY_PATTERNS.some((re) => re.test(input))) {
    return {
      assignedAgentId: 'study',
      riskLevel: 'T0',
      approvalRequired: false,
      blocked: false,
      rationale: 'Academic / study request routed to Study Specialist (read-only Study Manager context).',
      languageHint,
      requestedOutputs: buildRequestedOutputs('study'),
      constraints: buildConstraints('study'),
      verificationPlan: buildVerificationPlan('study'),
    };
  }

  if (REASONING_PATTERNS.some((re) => re.test(input))) {
    return {
      assignedAgentId: 'reasoning',
      riskLevel: 'T0',
      approvalRequired: false,
      blocked: false,
      rationale: 'Deep analytical / architectural prompt routed to Deep Reasoning Agent.',
      languageHint,
      requestedOutputs: buildRequestedOutputs('reasoning'),
      constraints: buildConstraints('reasoning'),
      verificationPlan: buildVerificationPlan('reasoning'),
    };
  }

  // Default: fast KYROS Supervisor handles general voice/text queries directly
  const defaultApproval = requireT2Approval && requiresMutationApproval;
  return {
    assignedAgentId: 'supervisor',
    riskLevel: requiresMutationApproval ? 'T2' : 'T0',
    approvalRequired: defaultApproval,
    blocked: false,
    approvalReason: defaultApproval
      ? 'Potentially mutating action detected; confirmation required.'
      : undefined,
    rationale: 'General voice/text query handled directly by fast KYROS Supervisor.',
    languageHint,
    requestedOutputs: buildRequestedOutputs('supervisor'),
    constraints: buildConstraints('supervisor'),
    verificationPlan: buildVerificationPlan('supervisor'),
  };
}

function buildRequestedOutputs(role: AgentConfig['role']): string[] {
  switch (role) {
    case 'coding':
    case 'coding_fallback':
      return ['Concise change summary', 'List of modified files/artifacts', 'Test or verification evidence'];
    case 'automation':
      return ['Executed Accessibility / Artemis steps', 'Verified confirmation or deep-link fallback'];
    case 'research':
      return ['Verified factual summary', 'Source URLs and citations from live search'];
    case 'study':
      return ['Structured study guidance', 'Concrete next action or revision step'];
    case 'reasoning':
      return ['Clear trade-off analysis', 'Step-by-step justified recommendation'];
    case 'verification':
      return ['Pass/fail verification verdict', 'Specific gaps or unverified claims'];
    default:
      return ['Concise, clear answer suitable for reading or spoken TTS playback'];
  }
}

function buildConstraints(role: AgentConfig['role']): string[] {
  const base = [
    'Never fabricate execution success or unverified metrics.',
    'Do not access .env files, API keys, SSH keys, or private credentials.',
  ];
  if (role === 'coding' || role === 'coding_fallback') {
    return [
      ...base,
      'Operate strictly within registered project workspace roots.',
      'Do not run arbitrary destructive shell commands or force-push git branches.',
    ];
  }
  if (role === 'automation') {
    return [
      ...base,
      'Limit screen-aware automation loops to 8 steps maximum.',
      'Require explicit operator approval before mutating external accounts or sending messages.',
    ];
  }
  if (role === 'research') {
    return [...base, 'Only claim live web research when grounding source URLs are present.'];
  }
  return base;
}

function buildVerificationPlan(role: AgentConfig['role']): string[] {
  switch (role) {
    case 'coding':
    case 'coding_fallback':
      return [
        'Confirm executor returned structured summary and artifact/tool activity.',
        'Run Verification Agent or deterministic checks before reporting verified completion.',
      ];
    case 'automation':
      return ['Confirm Accessibility plugin / Artemis bridge step completion or deep-link dispatch.'];
    case 'research':
      return ['Verify at least one live web grounding citation URL was returned.'];
    default:
      return ['Verify non-empty, policy-compliant response matching user language.'];
  }
}

export function buildTaskPacket(params: {
  rawInput: string;
  context?: string;
  decision: DeterministicRouteDecision;
  agent: AgentConfig;
  parentTaskId?: string;
  ttlMs?: number;
}): AgentTaskPacket {
  const now = Date.now();
  const ttl = Math.max(30_000, Math.min(30 * 60_000, params.ttlMs ?? 5 * 60_000));
  return {
    taskId: `task-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    parentTaskId: params.parentTaskId,
    createdAt: now,
    expiresAt: now + ttl,
    objective: params.rawInput.trim(),
    context: (params.context || '').trim().slice(0, 4000),
    constraints: [...params.decision.constraints],
    requestedOutputs: [...params.decision.requestedOutputs],
    assignedAgentId: params.agent.agentId,
    providerId: params.agent.providerId,
    model: params.agent.model,
    toolAllowlist: [...params.agent.allowedTools],
    riskLevel: params.decision.riskLevel,
    approvalRequired: params.decision.approvalRequired,
    verificationPlan: [...params.decision.verificationPlan],
    languageHint: params.decision.languageHint,
  };
}

export function validateTaskPacket(packet: AgentTaskPacket): { ok: true } | { ok: false; error: string } {
  if (!packet.taskId || typeof packet.taskId !== 'string') {
    return { ok: false, error: 'Task packet missing valid taskId.' };
  }
  if (!packet.objective || packet.objective.trim().length < 2 || packet.objective.length > 4000) {
    return { ok: false, error: 'Task objective must be between 2 and 4000 characters.' };
  }
  if (packet.expiresAt <= packet.createdAt) {
    return { ok: false, error: 'Task packet expiresAt must be after createdAt.' };
  }
  if (!Array.isArray(packet.toolAllowlist)) {
    return { ok: false, error: 'Task packet toolAllowlist must be an array.' };
  }
  for (const tool of packet.toolAllowlist) {
    if (!ALLOWED_TOOL_CATALOG.has(tool as AllowedToolId)) {
      return { ok: false, error: `Disallowed tool "${tool}" in task packet.` };
    }
  }
  if (!['T0', 'T1', 'T2', 'T3'].includes(packet.riskLevel)) {
    return { ok: false, error: 'Invalid riskLevel in task packet.' };
  }
  return { ok: true };
}
