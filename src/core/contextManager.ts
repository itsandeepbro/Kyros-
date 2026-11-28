import { buildStudyCoachContext } from './studyLogic';
import type { ChatMessage, MemoryItem, StudyState } from '../types/kyros';
import type { CreatorLifeState } from '../types/creatorLife';

export interface KyrosActiveContext {
  lastOpenedApp?: {
    id?: string;
    name: string;
    url: string;
  };
  lastAction?: string;
  lastTopic?: string;
  lastMissionId?: string;
  updatedAt: number;
}

export function createEmptyActiveContext(): KyrosActiveContext {
  return {
    updatedAt: 0,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Resolves ambiguous follow-up references like "open that app again",
 * "the previous one", "continue", or "summarize that" using active context
 * and recent conversation messages.
 */
export function resolveFollowUpInput(
  rawInput: string,
  context: KyrosActiveContext,
  recentMessages: ChatMessage[],
): { resolvedText: string; usedContextHint?: string } {
  const clean = rawInput.trim();
  const lower = clean.toLowerCase();

  if (!clean) return { resolvedText: clean };

  // Follow-up: "open that app", "reopen it", "open the previous app again"
  if (
    /^(?:reopen|open)\s+(?:that\s+app|that\s+site|that\s+website|the\s+previous\s+(?:app|one)|it)(?:\s+again)?[.!?]*$/i.test(
      lower,
    ) ||
    /^(?:open\s+it\s+again|reopen\s+it|same\s+app)[.!?]*$/i.test(lower)
  ) {
    if (context.lastOpenedApp?.name) {
      return {
        resolvedText: `open ${context.lastOpenedApp.id || context.lastOpenedApp.name}`,
        usedContextHint: `Re-using last opened app: ${context.lastOpenedApp.name}`,
      };
    }
  }

  // Follow-up: "continue" / "resume" / "carry on"
  if (/^(?:continue|resume|carry on|aage badho|continue that)[.!?]*$/i.test(lower)) {
    const lastAssistant = [...recentMessages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
    if (context.lastTopic) {
      return {
        resolvedText: `Please continue from our previous point on "${context.lastTopic}".`,
        usedContextHint: `Continuing topic: ${context.lastTopic}`,
      };
    }
    if (lastAssistant) {
      return {
        resolvedText: `Please continue and expand concisely from your last reply.`,
        usedContextHint: 'Continuing previous assistant response',
      };
    }
  }

  // Follow-up: "summarize that" / "explain that simply"
  if (/^(?:summarize|explain|simplify)\s+(?:that|this|the previous one|it)[.!?]*$/i.test(lower)) {
    const lastAssistant = [...recentMessages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
    if (lastAssistant) {
      const snippet = lastAssistant.content.slice(0, 420);
      return {
        resolvedText: `${clean}\n\nContext from your previous message:\n${snippet}`,
        usedContextHint: 'Attached previous message context',
      };
    }
  }

  return { resolvedText: clean };
}

/**
 * Selects the most relevant memories for the current query instead of dumping blindly.
 */
export function selectRelevantMemories(
  query: string,
  memories: MemoryItem[],
  limit = 6,
): MemoryItem[] {
  if (memories.length <= limit) return memories;
  const queryTokens = new Set(tokenize(query));
  const now = Date.now();

  const scored = memories.map((mem) => {
    const textTokens = tokenize(`${mem.title} ${mem.content} ${mem.category}`);
    let overlap = 0;
    for (const tok of textTokens) {
      if (queryTokens.has(tok)) overlap += 2;
    }
    // Slight preference boost for User preference & recent updates
    const prefBoost = mem.category === 'User preference' ? 1.2 : 0;
    const ageDays = Math.max(0, (now - (mem.updatedAt || now)) / 86400000);
    const recencyBoost = Math.max(0, 1 - ageDays / 30);
    return { mem, score: overlap + prefBoost + recencyBoost };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.mem);
}

/**
 * Keeps the most recent turns verbatim and compresses older turns into
 * a short, factual summary without inventing facts.
 */
export function compactConversationMessages(
  messages: ChatMessage[],
  maxRecent = 12,
): {
  recentMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  olderSummary: string;
} {
  const valid = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.error && m.content.trim())
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content.trim() }));

  if (valid.length <= maxRecent) {
    return { recentMessages: valid, olderSummary: '' };
  }

  const older = valid.slice(0, valid.length - maxRecent);
  const recentMessages = valid.slice(-maxRecent);
  const olderHighlights = older
    .filter((m) => m.role === 'user')
    .slice(-5)
    .map((m) => `- User asked: ${m.content.replace(/\s+/g, ' ').slice(0, 110)}`);

  const olderSummary =
    olderHighlights.length > 0
      ? `EARLIER IN THIS SESSION (${older.length} earlier messages summarized):\n${olderHighlights.join('\n')}`
      : '';

  return { recentMessages, olderSummary };
}

export function buildCreatorLifeContextSnippet(creatorLife: CreatorLifeState, todayIso: string): string {
  const openDaily = creatorLife.dailyTasks.filter((t) => t.status !== 'completed');
  const openCreator = creatorLife.creatorTasks.filter((t) => t.status !== 'completed');
  const todayEvents = creatorLife.calendarEvents.filter((e) => e.date === todayIso);
  const nextUpload = creatorLife.contentCalendar
    .filter((c) => c.status !== 'completed' && c.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const lines: string[] = [
    `CREATOR & DAILY LIFE SNAPSHOT (${todayIso}):`,
    `- Niche: ${creatorLife.creatorProfile.niche || 'General'} | Channel: ${creatorLife.creatorProfile.channelName || 'Creator Channel'}`,
    `- Open Daily Tasks: ${openDaily.length} (e.g. ${openDaily.slice(0, 3).map((t) => `"${t.title}"`).join(', ') || 'None'})`,
    `- Open Creator Tasks: ${openCreator.length}`,
    `- Events Today: ${todayEvents.length}${todayEvents[0] ? ` (Next: ${todayEvents[0].title} at ${todayEvents[0].startTime})` : ''}`,
    nextUpload
      ? `- Next Scheduled Upload: "${nextUpload.title}" on ${nextUpload.date} (${nextUpload.stage})`
      : '- Next Scheduled Upload: None scheduled yet',
  ];
  return lines.join('\n');
}

export function buildJarvisSystemPrompt(params: {
  query: string;
  studentName: string;
  memories: MemoryItem[];
  memoryEnabled: boolean;
  includeStudyContext: boolean;
  study: StudyState;
  creatorLife?: CreatorLifeState;
  activeContext: KyrosActiveContext;
  olderSummary?: string;
  todayIso: string;
}): string {
  const {
    query,
    studentName,
    memories,
    memoryEnabled,
    includeStudyContext,
    study,
    creatorLife,
    activeContext,
    olderSummary,
    todayIso,
  } = params;

  const name = studentName || 'Sir';
  const parts: string[] = [
    `You are KYROS, a refined, calm, intelligent personal AI assistant inspired by JARVIS, assisting ${name}.`,
    'Respond naturally and concisely so replies read cleanly and sound great when spoken aloud. Vary your openings naturally (e.g., "Right away.", "Done.", "Here is what I found.", or answer directly) instead of repeating "Certainly, Sir" on every turn.',
    'Match the user’s language seamlessly across English, Hindi, and Hinglish while keeping a composed, respectful tone. Avoid excessive emojis or walls of text.',
    'HONESTY RULE: Never claim an action executed, a live weather forecast loaded, or an external account synced unless verified by tool/data output. Never fabricate memories or test scores.',
  ];

  if (activeContext.lastOpenedApp || activeContext.lastTopic || activeContext.lastAction) {
    const ctxLines: string[] = ['ACTIVE SESSION CONTEXT:'];
    if (activeContext.lastOpenedApp) {
      ctxLines.push(`- Last opened app/site: ${activeContext.lastOpenedApp.name} (${activeContext.lastOpenedApp.url})`);
    }
    if (activeContext.lastAction) {
      ctxLines.push(`- Last completed action: ${activeContext.lastAction}`);
    }
    if (activeContext.lastTopic) {
      ctxLines.push(`- Recent focus/topic: ${activeContext.lastTopic}`);
    }
    parts.push(ctxLines.join('\n'));
  }

  if (olderSummary) {
    parts.push(olderSummary);
  }

  if (memoryEnabled && memories.length > 0) {
    const relevant = selectRelevantMemories(query, memories, 6);
    if (relevant.length > 0) {
      parts.push(
        'RELEVANT USER MEMORY:\n' +
          relevant.map((m) => `- [${m.category}] ${m.title}: ${m.content}`).join('\n'),
      );
    }
  }

  if (includeStudyContext) {
    parts.push(buildStudyCoachContext(study, todayIso));
  }

  if (creatorLife) {
    parts.push(buildCreatorLifeContextSnippet(creatorLife, todayIso));
  }

  return parts.join('\n\n');
}
