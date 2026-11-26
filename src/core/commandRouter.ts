import type { CommandRouteType, RiskLevel } from '../types/kyros';

export interface ParsedCommand {
  raw: string;
  normalized: string;
  route: CommandRouteType;
  riskLevel: RiskLevel;
  intent:
    | 'open_app'
    | 'navigate'
    | 'check_storage'
    | 'show_tasks'
    | 'start_study'
    | 'next_study'
    | 'summarize_pending'
    | 'morning_briefing'
    | 'daily_study_summary'
    | 'connect_hermes'
    | 'clear_history'
    | 'system_status'
    | 'hermes_delegate'
    | 'ai_query'
    | 'blocked_privileged';
  target?: string;
  label: string;
  expectedEffect?: string;
}

export interface AllowlistedApp {
  id: string;
  name: string;
  aliases: string[];
  url: string;
  category: 'Media' | 'Learning' | 'Tools' | 'Productivity';
  description: string;
}

export const ALLOWLISTED_WEB_APPS: AllowlistedApp[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    aliases: ['youtube', 'yt'],
    url: 'https://www.youtube.com',
    category: 'Media',
    description: 'Open YouTube in a browser tab via verified link',
  },
  {
    id: 'ncert',
    name: 'NCERT Portal',
    aliases: ['ncert', 'textbooks'],
    url: 'https://ncert.nic.in/textbook.php',
    category: 'Learning',
    description: 'Official NCERT digital textbook repository',
  },
  {
    id: 'khanacademy',
    name: 'Khan Academy',
    aliases: ['khan academy', 'khan'],
    url: 'https://www.khanacademy.org',
    category: 'Learning',
    description: 'Interactive mathematics and science lessons',
  },
  {
    id: 'github',
    name: 'GitHub',
    aliases: ['github', 'git'],
    url: 'https://github.com',
    category: 'Tools',
    description: 'Code repositories and documentation',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    aliases: ['wikipedia', 'wiki'],
    url: 'https://en.wikipedia.org',
    category: 'Learning',
    description: 'Reference encyclopedia',
  },
  {
    id: 'desmos',
    name: 'Desmos Graphing',
    aliases: ['desmos', 'graphing calculator', 'calculator'],
    url: 'https://www.desmos.com/calculator',
    category: 'Tools',
    description: 'Interactive graphing calculator for Maths',
  },
];

const PRIVILEGED_PATTERNS = [
  /\b(rm\s+-rf|sudo\s+|shutdown|reboot|format\s+disk|mkfs|dd\s+if=|chmod\s+777|kill\s+-9)\b/i,
  /\b(wipe\s+phone|factory\s+reset|uninstall\s+system|root\s+access)\b/i,
];

const DESTRUCTIVE_APPROVAL_PATTERNS = [
  /\b(clear|purge|delete|wipe)\s+(all\s+)?(task\s+)?history\b/i,
  /\b(empty|clear)\s+trash\b/i,
];

const HERMES_PREFIX_PATTERN = /^(\/hermes|hermes:|ask\s+hermes|delegate\s+to\s+hermes)\b\s*/i;

export function routeCommand(input: string, hermesConnected: boolean): ParsedCommand {
  const raw = input.trim();
  const normalized = raw.toLowerCase().replace(/[.!?]+$/g, '').trim();

  if (!raw) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'system_status',
      label: 'System overview',
    };
  }

  // T3: Block privileged or arbitrary shell instructions immediately
  if (PRIVILEGED_PATTERNS.some((re) => re.test(raw))) {
    return {
      raw,
      normalized,
      route: 'APPROVAL_REQUIRED',
      riskLevel: 'T3',
      intent: 'blocked_privileged',
      target: raw,
      label: 'Blocked T3 privileged request',
      expectedEffect: 'Blocked by KYROS safety policy. Arbitrary shell or privileged device commands are prohibited.',
    };
  }

  // T2: Sensitive / destructive local actions requiring explicit approval
  if (DESTRUCTIVE_APPROVAL_PATTERNS.some((re) => re.test(normalized))) {
    return {
      raw,
      normalized,
      route: 'APPROVAL_REQUIRED',
      riskLevel: 'T2',
      intent: 'clear_history',
      target: 'Task History Log',
      label: 'Clear task history',
      expectedEffect: 'Permanently removes recorded entries from the local KYROS task history log.',
    };
  }

  // Explicit Hermes delegation
  if (HERMES_PREFIX_PATTERN.test(raw)) {
    const prompt = raw.replace(HERMES_PREFIX_PATTERN, '').trim();
    return {
      raw,
      normalized,
      route: 'HERMES',
      riskLevel: 'T1',
      intent: 'hermes_delegate',
      target: prompt || raw,
      label: hermesConnected ? 'Delegate to Hermes agent' : 'Hermes delegation (bridge offline)',
    };
  }

  // Direct: Connect / check Hermes
  if (/^(connect\s+(to\s+)?hermes|check\s+hermes|hermes\s+status|ping\s+hermes)$/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'connect_hermes',
      label: 'Probe Hermes bridge',
    };
  }

  // Direct: Storage check
  if (/\b(check|show|report|inspect)\s+(my\s+)?storage\b/i.test(normalized) || normalized === 'storage') {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'check_storage',
      label: 'Inspect workspace & browser storage',
    };
  }

  // Direct: System status / monitor
  if (/^(system\s+status|system\s+monitor|check\s+system|diagnostics|cpu|ram)$/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'system_status',
      label: 'Open System Monitor',
    };
  }

  // Direct: Morning briefing
  if (/^(morning\s+briefing|briefing|daily\s+briefing|status\s+report)$/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'morning_briefing',
      label: 'Generate live KYROS briefing',
    };
  }

  // Direct: Daily study summary
  if (/^(daily\s+study\s+summary|study\s+summary|summarize\s+(my\s+)?pending\s+work|pending\s+work)$/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'daily_study_summary',
      label: 'Summarize pending study tasks & syllabus',
    };
  }

  // Direct: Show today's tasks / pending tasks
  if (/\b(show|list|view|open)\s+(today'?s?\s+|my\s+)?(pending\s+)?tasks\b/i.test(normalized) || normalized === 'tasks') {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'show_tasks',
      label: "Open today's study planner",
    };
  }

  // Direct: What should I study next?
  if (/^(what\s+should\s+i\s+study\s+next|next\s+study\s+task|recommend\s+study)$/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'next_study',
      label: 'Compute next priority study task',
    };
  }

  // Direct: Start study session / Start <Subject> revision
  const startStudyMatch = normalized.match(/^start\s+(.+?)\s*(revision|study|session|focus|practice)?$/i);
  if (
    /^(start\s+study(\s+session)?|start\s+focus(\s+mode|\s+room)?|focus\s+mode)$/i.test(normalized) ||
    (startStudyMatch && /(maths|math|science|sst|social|english|hindi|revision|study|focus)/i.test(startStudyMatch[1]))
  ) {
    const subjectHint = startStudyMatch?.[1]?.replace(/\b(study|session|focus|mode|room)\b/gi, '').trim() || '';
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T1',
      intent: 'start_study',
      target: subjectHint || undefined,
      label: subjectHint ? `Start ${subjectHint} focus session` : 'Start Focus Room session',
    };
  }

  // Direct: Navigate to internal workspace sections
  const navMap: Array<{ re: RegExp; target: string; label: string }> = [
    { re: /^(open\s+)?(home|dashboard)$/i, target: 'home', label: 'Open Home Dashboard' },
    { re: /^(open\s+)?(ai\s+)?chat$/i, target: 'chat', label: 'Open AI Chat' },
    { re: /^(open\s+)?study(\s+manager|\s+dashboard)?$/i, target: 'study', label: 'Open Study Manager' },
    { re: /^(open\s+)?(syllabus|syllabus\s+center)$/i, target: 'study:syllabus', label: 'Open Syllabus Center' },
    { re: /^(open\s+)?(revision|revision\s+queue)$/i, target: 'study:revision', label: 'Open Revision Queue' },
    { re: /^(open\s+)?(mistakes|mistake\s+notebook)$/i, target: 'study:mistakes', label: 'Open Mistake Notebook' },
    { re: /^(open\s+)?(terminal|activity|task\s+history|history)$/i, target: 'terminal', label: 'Open Terminal & Activity' },
    { re: /^(open\s+)?(files|file\s+manager|workspace)$/i, target: 'files', label: 'Open Files Workspace' },
    { re: /^(open\s+)?memory$/i, target: 'more:memory', label: 'Open Memory Vault' },
    { re: /^(open\s+)?(settings|preferences)$/i, target: 'more:settings', label: 'Open Settings' },
    { re: /^(open\s+)?(shortcuts|automations)$/i, target: 'more:automations', label: 'Open Automations & Shortcuts' },
  ];

  for (const item of navMap) {
    if (item.re.test(normalized)) {
      return {
        raw,
        normalized,
        route: 'DIRECT',
        riskLevel: 'T0',
        intent: 'navigate',
        target: item.target,
        label: item.label,
      };
    }
  }

  // Direct: Open allowlisted external app (e.g., "Open YouTube")
  const openAppMatch = normalized.match(/^(open|launch)\s+(.+)$/i);
  if (openAppMatch) {
    const requestedName = openAppMatch[2].trim();
    const matched = ALLOWLISTED_WEB_APPS.find((app) =>
      app.aliases.some((alias) => requestedName === alias || requestedName.includes(alias)),
    );
    if (matched) {
      return {
        raw,
        normalized,
        route: 'DIRECT',
        riskLevel: 'T1',
        intent: 'open_app',
        target: matched.id,
        label: `Launch ${matched.name} (verified link)`,
      };
    }
  }

  // Default: Route open-ended reasoning to selected AI provider
  return {
    raw,
    normalized,
    route: 'AI',
    riskLevel: 'T0',
    intent: 'ai_query',
    target: raw,
    label: 'Send to AI Assistant',
  };
}
