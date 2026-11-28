import type { AIProviderId, CommandRouteType, RiskLevel } from '../types/kyros';

export interface ParsedCommand {
  raw: string;
  normalized: string;
  route: CommandRouteType;
  riskLevel: RiskLevel;
  intent:
    | 'open_app'
    | 'navigate'
    | 'check_storage'
    | 'check_battery'
    | 'set_timer'
    | 'take_screenshot'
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
    | 'artemis_delegate'
    | 'in_app_action'
    | 'switch_model'
    | 'ai_query'
    | 'blocked_privileged';
  target?: string;
  label: string;
  expectedEffect?: string;
  routedBy?: 'local-js' | 'needle3';
  payload?: Record<string, unknown>;
}

export interface ModelQuickOption {
  id: string;
  command: string;
  label: string;
  provider: AIProviderId;
  model: string;
  baseUrl?: string;
  badge: string;
  description: string;
}

export const MODEL_PICKER_OPTIONS: ModelQuickOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    command: '/model gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    badge: 'DEFAULT · FASTEST',
    description: 'Ultra-low latency streaming default (<0.5s TTFT)',
  },
  {
    id: 'gemini-3.8-flash',
    command: '/model gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    badge: 'BALANCED',
    description: 'High speed with stronger reasoning & study coaching',
  },
  {
    id: 'gemini-4-hydrogen',
    command: '/model hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    badge: 'FLAGSHIP',
    description: 'Deep reasoning with fast low-thinking stream',
  },
  {
    id: 'needle3',
    command: '/model needle3',
    label: 'Cactus Needle 3 (Local Router)',
    provider: 'ollama',
    model: 'cactus-needle-3',
    badge: 'LOCAL · EDGE',
    description: 'On-device local router & offline inference',
  },
  {
    id: 'ollama',
    command: '/model ollama',
    label: 'Ollama Local',
    provider: 'ollama',
    model: 'llama3.2',
    badge: 'LOCAL',
    description: 'Switch to local Ollama endpoint configured in Settings',
  },
  {
    id: 'groq',
    command: '/model groq',
    label: 'Groq (OpenAI-Compatible)',
    provider: 'openai',
    model: 'llama-3.3-70b-versatile',
    baseUrl: 'https://api.groq.com/openai/v1',
    badge: 'OPENAI API',
    description: 'Fast Llama 3.3 70B via Groq endpoint',
  },
  {
    id: 'openrouter',
    command: '/model openrouter',
    label: 'OpenRouter (OpenAI-Compatible)',
    provider: 'openai',
    model: 'google/gemini-2.5-flash',
    baseUrl: 'https://openrouter.ai/api/v1',
    badge: 'OPENAI API',
    description: 'Multi-model OpenRouter gateway',
  },
];

export interface AllowlistedApp {
  id: string;
  name: string;
  aliases: string[];
  url: string;
  packageName?: string;
  category: 'Media' | 'Learning' | 'Tools' | 'Productivity';
  description: string;
}

export const ALLOWLISTED_WEB_APPS: AllowlistedApp[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    aliases: ['youtube', 'yt', 'you tube'],
    url: 'https://www.youtube.com',
    packageName: 'com.google.android.youtube',
    category: 'Media',
    description: 'Open YouTube in a browser tab or native Android app',
  },
  {
    id: 'google',
    name: 'Google',
    aliases: ['google', 'google search'],
    url: 'https://www.google.com',
    packageName: 'com.google.android.googlequicksearchbox',
    category: 'Tools',
    description: 'Open Google Search',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    aliases: ['instagram', 'insta', 'ig'],
    url: 'https://www.instagram.com',
    packageName: 'com.instagram.android',
    category: 'Media',
    description: 'Open Instagram via verified link or Android app',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    aliases: ['whatsapp', 'wa', 'whats app'],
    url: 'https://web.whatsapp.com',
    packageName: 'com.whatsapp',
    category: 'Productivity',
    description: 'Open WhatsApp Web or Android app',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    aliases: ['gmail', 'google mail', 'email', 'mail'],
    url: 'https://mail.google.com',
    packageName: 'com.google.android.gm',
    category: 'Productivity',
    description: 'Open Gmail inbox',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    aliases: ['spotify'],
    url: 'https://open.spotify.com',
    packageName: 'com.spotify.music',
    category: 'Media',
    description: 'Stream music and focus playlists on Spotify',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    aliases: ['chatgpt', 'chat gpt', 'openai'],
    url: 'https://chatgpt.com',
    category: 'Tools',
    description: 'Open ChatGPT web portal',
  },
  {
    id: 'github',
    name: 'GitHub',
    aliases: ['github', 'git hub', 'git'],
    url: 'https://github.com',
    packageName: 'com.github.android',
    category: 'Tools',
    description: 'Code repositories and documentation',
  },
  {
    id: 'twitter',
    name: 'X (Twitter)',
    aliases: ['twitter', 'x', 'x.com'],
    url: 'https://x.com',
    packageName: 'com.twitter.android',
    category: 'Media',
    description: 'Open X / Twitter feed',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    aliases: ['reddit'],
    url: 'https://www.reddit.com',
    packageName: 'com.reddit.frontpage',
    category: 'Media',
    description: 'Open Reddit communities',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    aliases: ['netflix'],
    url: 'https://www.netflix.com',
    packageName: 'com.netflix.mediaclient',
    category: 'Media',
    description: 'Open Netflix streaming',
  },
  {
    id: 'amazon',
    name: 'Amazon',
    aliases: ['amazon'],
    url: 'https://www.amazon.in',
    packageName: 'in.amazon.mShop.android.shopping',
    category: 'Productivity',
    description: 'Open Amazon storefront',
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    aliases: ['flipkart'],
    url: 'https://www.flipkart.com',
    packageName: 'com.flipkart.android',
    category: 'Productivity',
    description: 'Open Flipkart storefront',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    aliases: ['telegram', 'tg'],
    url: 'https://web.telegram.org',
    packageName: 'org.telegram.messenger',
    category: 'Productivity',
    description: 'Open Telegram Web or native app',
  },
  {
    id: 'drive',
    name: 'Google Drive',
    aliases: ['google drive', 'drive', 'gdrive'],
    url: 'https://drive.google.com',
    packageName: 'com.google.android.apps.docs',
    category: 'Productivity',
    description: 'Open Google Drive cloud files',
  },
  {
    id: 'maps',
    name: 'Google Maps',
    aliases: ['google maps', 'maps'],
    url: 'https://maps.google.com',
    packageName: 'com.google.android.apps.maps',
    category: 'Tools',
    description: 'Open Google Maps navigation',
  },
  {
    id: 'notion',
    name: 'Notion',
    aliases: ['notion'],
    url: 'https://www.notion.so',
    category: 'Productivity',
    description: 'Open Notion workspace',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    aliases: ['linkedin'],
    url: 'https://www.linkedin.com',
    packageName: 'com.linkedin.android',
    category: 'Productivity',
    description: 'Open LinkedIn network',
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

function stripConversationalPrefix(text: string): string {
  return text
    .replace(
      /^(?:(?:hey|ok|okay|hi|hello)\s+)?(?:kyros|kairos|kairo|cyrus)?[\s,.:;-]*(?:(?:please|plz|pls|can\s+you|could\s+you|would\s+you|kindly)\s+)*/i,
      '',
    )
    .replace(/\s+(?:please|plz|pls|for\s+me|now|right\s+now|app|website|site)$/i, '')
    .trim();
}

function parseSafeWebsiteTarget(requested: string): { name: string; url: string } | null {
  const cleaned = requested
    .replace(/^(?:the\s+)?(?:website|site|url|link|page)\s+/i, '')
    .trim();
  if (!cleaned || /\s/.test(cleaned)) return null;
  if (/^(javascript|data|vbscript|file):/i.test(cleaned)) return null;

  const hasProtocol = /^https?:\/\//i.test(cleaned);
  const looksLikeDomain =
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s]*)?$/i.test(cleaned);
  if (!hasProtocol && !looksLikeDomain) return null;

  try {
    const candidate = hasProtocol ? cleaned : `https://${cleaned}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const hostLabel = parsed.hostname.replace(/^www\./i, '');
    return { name: hostLabel, url: parsed.toString() };
  } catch {
    return null;
  }
}

const PRIVILEGED_PATTERNS = [
  /\b(rm\s+-rf|sudo\s+|shutdown|reboot|format\s+disk|mkfs|dd\s+if=|chmod\s+777|kill\s+-9)\b/i,
  /\b(wipe\s+phone|factory\s+reset|uninstall\s+system|root\s+access)\b/i,
];

const DESTRUCTIVE_APPROVAL_PATTERNS = [
  /\b(clear|purge|delete|wipe)\s+(all\s+)?(task\s+)?history\b/i,
  /\b(empty|clear)\s+trash\b/i,
];

const HERMES_PREFIX_PATTERN = /^(\/hermes|hermes:|ask\s+hermes|delegate\s+to\s+hermes)\b\s*/i;
const ARTEMIS_PREFIX_PATTERN = /^(\/artemis|artemis:|ask\s+artemis|delegate\s+to\s+artemis)\b\s*/i;
const MODEL_PREFIX_PATTERN = /^\/model(?:\s+(.*))?$/i;

export function resolveModelOption(arg: string): ModelQuickOption | null {
  const clean = arg.trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'hydrogen' || clean === 'gemini-4-hydrogen' || clean === '4-hydrogen') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'gemini-4-hydrogen') || null;
  }
  if (clean === '3.5' || clean === 'flash-lite' || clean === 'gemini-3.5-flash-lite') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'gemini-3.5-flash-lite') || null;
  }
  if (clean === '3.8' || clean === 'flash' || clean === 'gemini-3.8-flash') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'gemini-3.8-flash') || null;
  }
  if (clean === 'needle' || clean === 'needle3' || clean === 'cactus') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'needle3') || null;
  }
  if (clean === 'ollama' || clean === 'local') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'ollama') || null;
  }
  if (clean === 'groq') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'groq') || null;
  }
  if (clean === 'openrouter') {
    return MODEL_PICKER_OPTIONS.find((m) => m.id === 'openrouter') || null;
  }
  return MODEL_PICKER_OPTIONS.find((m) => m.id === clean || m.model.toLowerCase() === clean) || null;
}

function parseTimerSeconds(normalized: string): number | null {
  const match = normalized.match(
    /\b(?:set\s+(?:a\s+)?)?timer(?:\s+for)?\s+(\d+)\s*(sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours)\b/i,
  );
  if (!match) return null;
  const amount = Math.max(1, Number(match[1]) || 1);
  const unit = match[2].toLowerCase();
  if (unit.startsWith('sec')) return amount;
  if (unit.startsWith('hr') || unit.startsWith('hour')) return amount * 3600;
  return amount * 60;
}

function parseYouTubeSubscribe(raw: string): string | null {
  const patterns = [
    /\byoutube\s+(?:pe|par|on|channel)?\s*["']?([^"']+?)["']?\s+(?:ko\s+)?subscribe(?:\s+karo|\s+krdo|\s+kar\s+do)?\b/i,
    /\bsubscribe\s+(?:to\s+)?["']?([^"']+?)["']?\s+(?:on\s+|pe\s+)?youtube\b/i,
    /\bsubscribe\s+(?:youtube\s+channel\s+|channel\s+)["']?([^"']+?)["']?$/i,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m?.[1]?.trim()) {
      return m[1].replace(/\b(channel|ko|pe|par)\b$/i, '').trim();
    }
  }
  return null;
}

function parseInstagramFollow(raw: string): string | null {
  const patterns = [
    /\b(?:instagram|insta|ig)\s+(?:pe|par|on)?\s*@?([a-zA-Z0-9._-]+)\s+(?:ko\s+)?follow(?:\s+karo|\s+krdo|\s+kar\s+do)?\b/i,
    /\bfollow\s+@?([a-zA-Z0-9._-]+)\s+(?:on\s+|pe\s+)?(?:instagram|insta|ig)\b/i,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m?.[1]?.trim()) {
      return m[1].trim();
    }
  }
  return null;
}

function parseWhatsAppSend(raw: string): { recipient: string; message: string } | null {
  const patterns = [
    /\bwhatsapp\s+(?:pe|par|on)?\s+([a-zA-Z0-9 _-]+?)\s+ko\s+["']?(.+?)["']?\s+(?:bhejo|send\s+karo|message\s+karo)$/i,
    /\bsend\s+whatsapp\s+(?:message\s+)?to\s+([a-zA-Z0-9 _-]+?)\s*[:,-]?\s+["']?(.+?)["']?$/i,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m?.[1]?.trim() && m?.[2]?.trim()) {
      return { recipient: m[1].trim(), message: m[2].trim() };
    }
  }
  return null;
}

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
      routedBy: 'local-js',
    };
  }

  // Instant /model switcher
  const modelMatch = raw.match(MODEL_PREFIX_PATTERN);
  if (modelMatch) {
    const arg = (modelMatch[1] || '').trim();
    const resolved = resolveModelOption(arg);
    return {
      raw,
      normalized,
      route: 'MODEL_SWITCH',
      riskLevel: 'T0',
      intent: 'switch_model',
      target: resolved ? resolved.id : arg || 'picker',
      label: resolved ? `Switch model -> ${resolved.label}` : 'Open model switcher',
      routedBy: 'local-js',
      payload: resolved ? { option: resolved } : undefined,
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
    };
  }

  // Explicit Artemis delegation
  if (ARTEMIS_PREFIX_PATTERN.test(raw)) {
    const prompt = raw.replace(ARTEMIS_PREFIX_PATTERN, '').trim();
    return {
      raw,
      normalized,
      route: 'ARTEMIS',
      riskLevel: 'T2',
      intent: 'artemis_delegate',
      target: prompt || raw,
      label: 'Delegate to Artemis automation agent',
      expectedEffect: 'Dispatches automation workflow to Artemis with explicit approval gate.',
      routedBy: 'local-js',
    };
  }

  // In-app Android Accessibility / Artemis automation playbooks (T2 gated!)
  const ytChannel = parseYouTubeSubscribe(raw);
  if (ytChannel) {
    return {
      raw,
      normalized,
      route: 'ARTEMIS',
      riskLevel: 'T2',
      intent: 'in_app_action',
      target: ytChannel,
      label: `YouTube Subscribe -> ${ytChannel}`,
      expectedEffect: `Opens YouTube, searches for "${ytChannel}", and taps Subscribe (T2 approval required).`,
      routedBy: 'local-js',
      payload: { actionType: 'youtube_subscribe', channel: ytChannel },
    };
  }

  const igUser = parseInstagramFollow(raw);
  if (igUser) {
    return {
      raw,
      normalized,
      route: 'ARTEMIS',
      riskLevel: 'T2',
      intent: 'in_app_action',
      target: igUser,
      label: `Instagram Follow -> @${igUser}`,
      expectedEffect: `Opens Instagram, searches for "@${igUser}", and taps Follow (T2 approval required).`,
      routedBy: 'local-js',
      payload: { actionType: 'instagram_follow', username: igUser },
    };
  }

  const waSend = parseWhatsAppSend(raw);
  if (waSend) {
    return {
      raw,
      normalized,
      route: 'ARTEMIS',
      riskLevel: 'T2',
      intent: 'in_app_action',
      target: waSend.recipient,
      label: `WhatsApp Send -> ${waSend.recipient}`,
      expectedEffect: `Opens WhatsApp and sends "${waSend.message}" to ${waSend.recipient} (T2 approval required).`,
      routedBy: 'local-js',
      payload: { actionType: 'whatsapp_send', recipient: waSend.recipient, message: waSend.message },
    };
  }

  // Optimistic <20ms screenshot intent
  if (/\b(take\s+(a\s+)?screenshot|capture\s+screen|screenshot\s+le\s*lo)\b/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T1',
      intent: 'take_screenshot',
      label: 'Capture screenshot',
      routedBy: 'local-js',
    };
  }

  // Optimistic <20ms battery check
  if (/\b(check\s+)?battery(\s+level|\s+status|\s+percentage)?\b/i.test(normalized)) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T0',
      intent: 'check_battery',
      label: 'Check device battery status',
      routedBy: 'local-js',
    };
  }

  // Optimistic <20ms timer intent
  const timerSeconds = parseTimerSeconds(normalized);
  if (timerSeconds !== null) {
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T1',
      intent: 'set_timer',
      target: String(timerSeconds),
      label: `Start ${Math.max(1, Math.round(timerSeconds / 60))}m focus timer`,
      routedBy: 'local-js',
      payload: { seconds: timerSeconds },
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
      routedBy: 'local-js',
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
        routedBy: 'local-js',
      };
    }
  }

  // Direct: Search or play directly on YouTube / Google (e.g., "play trigonometry on yt", "search quadratic on youtube")
  const conversationalClean = stripConversationalPrefix(normalized);

  const ytSearchMatch =
    conversationalClean.match(/^(?:open\s+(?:youtube|yt)\s+(?:and\s+)?(?:search|play|watch)\s+)(.+)$/i) ||
    conversationalClean.match(/^(?:search|play|watch)\s+(.+?)\s+(?:on|in|pe|par)\s+(?:youtube|yt)$/i);
  if (ytSearchMatch?.[1]?.trim()) {
    const query = ytSearchMatch[1].trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T1',
      intent: 'open_app',
      target: 'youtube',
      label: `Search YouTube: ${query}`,
      routedBy: 'local-js',
      payload: {
        appId: 'youtube',
        appName: 'YouTube',
        url,
        searchQuery: query,
        packageName: 'com.google.android.youtube',
      },
    };
  }

  const googleSearchMatch =
    conversationalClean.match(/^(?:open\s+google\s+(?:and\s+)?search\s+)(.+)$/i) ||
    conversationalClean.match(/^(?:search|google)\s+(.+?)(?:\s+(?:on|in)\s+google)?$/i);
  if (googleSearchMatch?.[1]?.trim() && /^(?:open\s+google|search\s+.+\s+on\s+google|google\s+)/i.test(conversationalClean)) {
    const query = googleSearchMatch[1].trim();
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    return {
      raw,
      normalized,
      route: 'DIRECT',
      riskLevel: 'T1',
      intent: 'open_app',
      target: 'google',
      label: `Search Google: ${query}`,
      routedBy: 'local-js',
      payload: {
        appId: 'google',
        appName: 'Google',
        url,
        searchQuery: query,
      },
    };
  }

  // Direct: Open allowlisted app OR any safe website URL/domain (English + Hinglish "kholo" / "chalu karo")
  const openAppMatch =
    conversationalClean.match(/^(?:open|launch|go\s+to|visit|start|browse)\s+(.+)$/i) ||
    conversationalClean.match(/^(.+?)\s+(?:kholo|khol\s+do|open\s+karo|chalu\s+karo)$/i);

  if (openAppMatch) {
    const requestedName = openAppMatch[1]
      .replace(/^(?:the\s+)?(?:app|website|site)\s+/i, '')
      .replace(/\s+(?:app|website|site)$/i, '')
      .trim();

    // Explicit URLs / domains (e.g., "open openai.com", "open https://docs.github.com") take precedence
    const customSite = parseSafeWebsiteTarget(requestedName);
    if (customSite) {
      const matchedByHost = ALLOWLISTED_WEB_APPS.find((app) => {
        try {
          return new URL(app.url).hostname.replace(/^www\./i, '') === customSite.name.toLowerCase();
        } catch {
          return false;
        }
      });
      return {
        raw,
        normalized,
        route: 'DIRECT',
        riskLevel: 'T1',
        intent: 'open_app',
        target: matchedByHost?.id || customSite.name,
        label: `Open ${matchedByHost?.name || customSite.name}`,
        routedBy: 'local-js',
        payload: {
          appId: matchedByHost?.id,
          appName: matchedByHost?.name || customSite.name,
          url: customSite.url,
          packageName: matchedByHost?.packageName,
        },
      };
    }

    const matched = ALLOWLISTED_WEB_APPS.find((app) =>
      app.aliases.some(
        (alias) =>
          requestedName === alias ||
          new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(requestedName),
      ),
    );
    if (matched) {
      return {
        raw,
        normalized,
        route: 'DIRECT',
        riskLevel: 'T1',
        intent: 'open_app',
        target: matched.id,
        label: `Open ${matched.name}`,
        routedBy: 'local-js',
        payload: {
          appId: matched.id,
          appName: matched.name,
          url: matched.url,
          packageName: matched.packageName,
        },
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
    routedBy: 'local-js',
  };
}

interface Needle3RouteResponse {
  tool?:
    | 'navigate_tab'
    | 'open_app'
    | 'in_app_action'
    | 'check_battery'
    | 'set_timer'
    | 'take_screenshot'
    | 'trigger_artemis'
    | 'chat_llm';
  args?: Record<string, unknown>;
}

/**
 * Cactus Needle 3 local HTTP tool-calling router with strict 800ms timeout
 * and instant <20ms deterministic JS fallback.
 */
export async function routeCommandWithNeedle3(
  input: string,
  options: {
    hermesConnected: boolean;
    needle3Url?: string;
    needle3Enabled?: boolean;
  },
): Promise<ParsedCommand> {
  // Always run fast deterministic parser first for security gates, /model, and instant local actions
  const local = routeCommand(input, options.hermesConnected);
  if (
    local.route !== 'AI' ||
    !options.needle3Enabled ||
    !options.needle3Url?.trim()
  ) {
    return local;
  }

  const baseUrl = options.needle3Url.trim().replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/route') ? baseUrl : `${baseUrl}/route`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: input.trim(),
        tools: [
          'navigate_tab',
          'open_app',
          'in_app_action',
          'check_battery',
          'set_timer',
          'take_screenshot',
          'trigger_artemis',
          'chat_llm',
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return local;
    const data = (await res.json().catch(() => null)) as Needle3RouteResponse | null;
    if (!data?.tool || data.tool === 'chat_llm') return local;

    const args = data.args || {};
    const raw = input.trim();
    const normalized = raw.toLowerCase();

    switch (data.tool) {
      case 'navigate_tab':
        return {
          raw,
          normalized,
          route: 'DIRECT',
          riskLevel: 'T0',
          intent: 'navigate',
          target: String(args.tab || 'home'),
          label: `Needle 3 -> Open ${String(args.tab || 'home')}`,
          routedBy: 'needle3',
        };
      case 'open_app': {
        const appArg = String(args.app || '').toLowerCase();
        const matched = ALLOWLISTED_WEB_APPS.find((a) =>
          a.aliases.some((alias) => appArg.includes(alias)),
        );
        if (!matched) return local;
        return {
          raw,
          normalized,
          route: 'DIRECT',
          riskLevel: 'T1',
          intent: 'open_app',
          target: matched.id,
          label: `Needle 3 -> Open ${matched.name}`,
          routedBy: 'needle3',
        };
      }
      case 'in_app_action':
        return {
          raw,
          normalized,
          route: 'ARTEMIS',
          riskLevel: 'T2',
          intent: 'in_app_action',
          target: String(args.target || args.channel || args.username || raw),
          label: `Needle 3 -> In-App Action (${String(args.actionType || 'generic_click')})`,
          expectedEffect: `Executes in-app automation "${String(args.actionType || 'generic_click')}" via Accessibility / Artemis.`,
          routedBy: 'needle3',
          payload: args,
        };
      case 'check_battery':
        return {
          raw,
          normalized,
          route: 'DIRECT',
          riskLevel: 'T0',
          intent: 'check_battery',
          label: 'Needle 3 -> Check battery',
          routedBy: 'needle3',
        };
      case 'set_timer': {
        const secs = Math.max(10, Number(args.seconds) || Number(args.minutes || 5) * 60);
        return {
          raw,
          normalized,
          route: 'DIRECT',
          riskLevel: 'T1',
          intent: 'set_timer',
          target: String(secs),
          label: `Needle 3 -> Timer (${Math.max(1, Math.round(secs / 60))}m)`,
          routedBy: 'needle3',
          payload: { seconds: secs },
        };
      }
      case 'take_screenshot':
        return {
          raw,
          normalized,
          route: 'DIRECT',
          riskLevel: 'T1',
          intent: 'take_screenshot',
          label: 'Needle 3 -> Capture screenshot',
          routedBy: 'needle3',
        };
      case 'trigger_artemis':
        return {
          raw,
          normalized,
          route: 'ARTEMIS',
          riskLevel: 'T2',
          intent: 'artemis_delegate',
          target: String(args.prompt || raw),
          label: 'Needle 3 -> Delegate to Artemis',
          expectedEffect: 'Executes Artemis automation workflow with approval gate.',
          routedBy: 'needle3',
          payload: args,
        };
      default:
        return local;
    }
  } catch {
    return local;
  } finally {
    clearTimeout(timer);
  }
}
