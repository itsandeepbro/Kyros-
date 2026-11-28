/**
 * KYROS CREATOR INTELLIGENCE AGENT & MAYA Multi-Step Creator Mission Engine
 *
 * Manages YouTube video ideas, SEO metadata packages, weekly content calendars,
 * and resumable 9-step creator production missions using the editable CreatorProfile.
 * Never promises guaranteed views, viral results, or rankings, and never executes
 * external YouTube publishing actions without explicit user approval.
 */

import type { AIProviderId, ApiKeyVault, ProviderSettings } from '../types/kyros';
import type {
  ContentCalendarEvent,
  ContentIdea,
  CreatorFormat,
  CreatorMission,
  CreatorMissionStep,
  CreatorProfile,
  DailyTask,
  VideoChecklistItem,
  VideoProject,
} from '../types/creatorLife';
import { completeOneShotAI } from './aiClient';
import { kyrosAgentBus } from './agentEventBus';
import { addDaysIso, getTodayIso } from './studyLogic';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface GeneratedSeoPackage {
  titleOptions: string[];
  recommendedTitle: string;
  description: string;
  hashtags: string[];
  tags: string[];
  thumbnailTexts: string[];
  thumbnailConcepts: string[];
  openingHook: string;
  outline: string[];
  pinnedComments: string[];
  source: 'cloud-ai' | 'local-structured';
}

export function createDefaultCreatorProfile(): CreatorProfile {
  return {
    channelName: '',
    channelUrl: '',
    niche: 'Tech, Productivity & Student Workflows',
    targetAudience: 'Students, self-learners, and young creators',
    preferredLanguage: 'Hinglish / English',
    videoStyle: 'Clear, practical, step-by-step walkthroughs',
    contentFormats: ['Long-form tutorials', 'YouTube Shorts', 'Workflow breakdowns'],
    uploadFrequency: '2 long videos + 3 Shorts per week',
    preferredTitleStyle: 'Direct benefit with curiosity gap (no clickbait)',
    goals: 'Consistent weekly uploads and higher audience retention',
    updatedAt: Date.now(),
  };
}

export function buildDefaultUploadChecklist(): VideoChecklistItem[] {
  return [
    { id: uid('chk'), label: 'Verify final video export (1080p/4K, clean audio levels)', completed: false },
    { id: uid('chk'), label: 'Finalize thumbnail & check mobile legibility', completed: false },
    { id: uid('chk'), label: 'Review title, description, hashtags & chapters', completed: false },
    { id: uid('chk'), label: 'Add end screen, cards & pinned comment draft', completed: false },
    { id: uid('chk'), label: 'Explicitly confirm visibility (Private / Unlisted / Public) before publishing', completed: false },
  ];
}

function extractJsonBlock(rawText: string): unknown {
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
    throw new Error('Response was not valid JSON.');
  }
}

function normalizeIdeaKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function buildFallbackIdeas(
  profile: CreatorProfile,
  existingTitles: Set<string>,
  count: number,
  formatFilter: CreatorFormat | 'mixed',
  topicHint?: string,
): ContentIdea[] {
  const niche = profile.niche.trim() || 'Productivity & Tech';
  const audience = profile.targetAudience.trim() || 'your viewers';
  const topic = topicHint?.trim() || niche;
  const now = Date.now();

  const templates: Array<{
    title: string;
    format: CreatorFormat;
    hook: string;
    rationale: string;
    tags: string[];
  }> = [
    {
      title: `My Complete ${topic} Workflow from Zero to Finished`,
      format: 'long',
      hook: `Most people overcomplicate ${topic}. Here is the exact repeatable setup I actually use every week.`,
      rationale: `Matches your "${profile.videoStyle || 'practical'}" style and gives ${audience} an end-to-end blueprint they can save and revisit.`,
      tags: ['workflow', 'tutorial', topic.toLowerCase().split(/[,\s]+/)[0] || 'creator'],
    },
    {
      title: `3 Mistakes Slowing Down Your ${topic} Results (And Simple Fixes)`,
      format: 'short',
      hook: `If ${topic} still feels harder than it should, check whether you are making mistake number two.`,
      rationale: `Concise problem-solution Shorts work well for introducing new viewers from ${audience} to your main channel.`,
      tags: ['shorts', 'mistakes', 'tips'],
    },
    {
      title: `I Tested a Focused 7-Day ${topic} System — What Actually Worked`,
      format: 'long',
      hook: `Instead of theory, I tracked every single session for seven days so you can see what stayed useful and what I dropped.`,
      rationale: `Honest experiment-style breakdowns encourage comments and sustained watch time without exaggerated claims.`,
      tags: ['experiment', 'review', 'honest'],
    },
    {
      title: `60-Second Setup Checklist Before You Start ${topic}`,
      format: 'short',
      hook: `Save this 3-step checklist before your next session so you do not lose half an hour setting up.`,
      rationale: `High-utility quick checklists fit ${profile.preferredLanguage || 'English/Hinglish'} delivery cleanly and require minimal editing overhead.`,
      tags: ['checklist', 'shorts', 'quickstart'],
    },
    {
      title: `Beginner to Confident: Step-by-Step Roadmap for ${topic}`,
      format: 'long',
      hook: `If you are starting from scratch this month, follow these four milestones in order instead of jumping between random tips.`,
      rationale: `Evergreen roadmap videos attract search traffic consistently over time for ${audience}.`,
      tags: ['roadmap', 'beginners', 'guide'],
    },
    {
      title: `One Habit That Cut My ${topic} Prep Time in Half`,
      format: 'short',
      hook: `This tiny change before hitting record saves me an hour of rework every single week.`,
      rationale: `Tight single-takeaway Shorts pair naturally with your longer tutorial uploads.`,
      tags: ['habits', 'productivity', 'shorts'],
    },
  ];

  const filtered = templates.filter((t) => {
    if (formatFilter !== 'mixed' && t.format !== formatFilter) return false;
    return !existingTitles.has(normalizeIdeaKey(t.title));
  });

  const pool = filtered.length >= count ? filtered : templates.filter((t) => formatFilter === 'mixed' || t.format === formatFilter);

  return pool.slice(0, Math.max(1, count)).map((item, idx) => ({
    id: uid(`idea-${idx}`),
    title: item.title,
    format: item.format,
    hook: item.hook,
    rationale: item.rationale,
    tags: item.tags,
    status: 'idea' as const,
    createdAt: now + idx,
    updatedAt: now + idx,
  }));
}

export async function generateVideoIdeas(params: {
  profile: CreatorProfile;
  recentIdeas: ContentIdea[];
  count?: number;
  format?: CreatorFormat | 'mixed';
  topicHint?: string;
  aiContext?: {
    provider: AIProviderId;
    settings: ProviderSettings;
    apiKeys?: ApiKeyVault;
    signal?: AbortSignal;
  };
}): Promise<{ ideas: ContentIdea[]; source: 'cloud-ai' | 'local-structured' }> {
  const count = Math.min(8, Math.max(1, params.count ?? 5));
  const format = params.format ?? 'mixed';
  const existingTitles = new Set(params.recentIdeas.map((i) => normalizeIdeaKey(i.title)));

  kyrosAgentBus.publish({
    fromAgent: 'creator-intelligence',
    toAgent: 'broadcast',
    kind: 'step_started',
    summary: `Generating ${count} YouTube video ideas (${format}) using Creator Profile.`,
  });

  if (params.aiContext) {
    try {
      const recentList = params.recentIdeas
        .slice(0, 12)
        .map((i) => `- ${i.title}`)
        .join('\n');
      const sys = `You are KYROS CREATOR INTELLIGENCE, an ethical YouTube strategist.
Return ONLY valid JSON with this exact shape:
{
  "ideas": [
    {
      "title": "Specific video title",
      "format": "short" | "long",
      "hook": "1-2 sentence opening hook",
      "rationale": "Why this idea is useful for the audience (never promise guaranteed views or viral results)",
      "tags": ["tag1", "tag2", "tag3"]
    }
  ]
}`;
      const prompt = [
        `Creator Profile:`,
        `- Channel: ${params.profile.channelName || 'Not specified'}`,
        `- Niche: ${params.profile.niche}`,
        `- Audience: ${params.profile.targetAudience}`,
        `- Language: ${params.profile.preferredLanguage}`,
        `- Style: ${params.profile.videoStyle}`,
        `- Title style: ${params.profile.preferredTitleStyle}`,
        `- Goals: ${params.profile.goals}`,
        `Requested count: ${count}. Format: ${format}.`,
        params.topicHint ? `Topic focus: ${params.topicHint}` : '',
        recentList ? `Avoid repeating these recent ideas:\n${recentList}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const resp = await completeOneShotAI({
        provider: params.aiContext.provider,
        settings: params.aiContext.settings,
        apiKeys: params.aiContext.apiKeys,
        systemInstruction: sys,
        prompt,
        signal: params.aiContext.signal,
      });

      const parsed = extractJsonBlock(resp.text) as { ideas?: Array<Record<string, unknown>> };
      const now = Date.now();
      const rawIdeas = Array.isArray(parsed?.ideas) ? parsed.ideas : [];
      const clean: ContentIdea[] = [];
      for (const item of rawIdeas) {
        const title = String(item.title || '').trim();
        if (!title || existingTitles.has(normalizeIdeaKey(title))) continue;
        existingTitles.add(normalizeIdeaKey(title));
        const itemFmt: CreatorFormat =
          format !== 'mixed' ? format : item.format === 'short' ? 'short' : 'long';
        clean.push({
          id: uid('idea'),
          title: title.slice(0, 120),
          format: itemFmt,
          hook: String(item.hook || '').trim() || `Open with the core problem behind ${title}.`,
          rationale:
            String(item.rationale || '').trim() ||
            `Aligned with your ${params.profile.niche} audience and preferred format.`,
          tags: Array.isArray(item.tags)
            ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
            : [],
          status: 'idea',
          createdAt: now + clean.length,
          updatedAt: now + clean.length,
        });
        if (clean.length >= count) break;
      }

      if (clean.length > 0) {
        kyrosAgentBus.publish({
          fromAgent: 'creator-intelligence',
          toAgent: 'primary-assistant',
          kind: 'step_completed',
          summary: `Generated ${clean.length} creator ideas via Cloud AI.`,
        });
        return { ideas: clean, source: 'cloud-ai' };
      }
    } catch {
      // Gracefully fall back to structured local generator
    }
  }

  const fallback = buildFallbackIdeas(params.profile, existingTitles, count, format, params.topicHint);
  kyrosAgentBus.publish({
    fromAgent: 'creator-intelligence',
    toAgent: 'primary-assistant',
    kind: 'step_completed',
    summary: `Generated ${fallback.length} profile-grounded video ideas locally.`,
  });
  return { ideas: fallback, source: 'local-structured' };
}

export function buildLocalSeoPackage(
  topic: string,
  format: CreatorFormat,
  profile: CreatorProfile,
): GeneratedSeoPackage {
  const cleanTopic = topic.trim() || profile.niche || 'Creator Workflow';
  const slugTag = cleanTopic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 22);
  const nicheTag = (profile.niche || 'creator')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);

  const titleOptions =
    format === 'short'
      ? [
          `${cleanTopic}: The 60-Second Breakdown`,
          `Stop Doing ${cleanTopic} the Hard Way`,
          `3 Quick Fixes for Better ${cleanTopic}`,
          `How I Handle ${cleanTopic} in Under a Minute`,
        ]
      : [
          `${cleanTopic} — Complete Step-by-Step Guide`,
          `How to Master ${cleanTopic} (Practical Workflow)`,
          `${cleanTopic}: What Actually Works & What to Skip`,
          `My Real ${cleanTopic} Setup Explained Clearly`,
        ];

  const recommendedTitle = titleOptions[0];
  const openingHook =
    format === 'short'
      ? `Most people waste time on ${cleanTopic} because they miss one simple step—here is the fast version.`
      : `In this video, we break down ${cleanTopic} step by step—no fluff, just the exact workflow you can apply today.`;

  const outline =
    format === 'short'
      ? [
          '0:00–0:06 Hook: State the exact problem clearly',
          '0:06–0:35 Core demonstration: Show the step-by-step fix',
          '0:35–0:52 Quick proof / before-and-after takeaway',
          '0:52–0:60 Call to action: Ask viewers what topic to cover next',
        ]
      : [
          '0:00 Intro & Hook — What you will walk away with',
          `1:10 Why most approaches to ${cleanTopic} stall early`,
          `3:00 Core Walkthrough — Step-by-step ${cleanTopic} breakdown`,
          '7:30 Common pitfalls & practical fixes',
          '10:00 Recap checklist & next steps',
        ];

  const hashtags = [
    `#${slugTag || 'youtube'}`,
    `#${nicheTag || 'productivity'}`,
    format === 'short' ? '#shorts' : '#tutorial',
    '#creatorworkflow',
  ];

  const tags = [
    cleanTopic,
    `${cleanTopic} guide`,
    `${cleanTopic} tutorial`,
    profile.niche || 'productivity',
    format === 'short' ? 'youtube shorts' : 'step by step',
  ];

  const description = [
    `${openingHook}`,
    '',
    `In this ${format === 'short' ? 'Short' : 'video'}, we cover ${cleanTopic} tailored for ${profile.targetAudience || 'learners and creators'}.`,
    '',
    'Chapters / Outline:',
    ...outline.map((line) => `- ${line}`),
    '',
    'Resources & Notes:',
    '- Share your questions or topic requests in the comments below.',
    '',
    hashtags.join(' '),
  ].join('\n');

  const thumbnailTexts = [
    `${cleanTopic.split(' ').slice(0, 3).join(' ').toUpperCase()}`,
    'STEP-BY-STEP',
    'SIMPLE FIX',
  ];

  const thumbnailConcepts = [
    `Clean high-contrast split frame: cluttered "Before" on left vs streamlined "${cleanTopic}" setup on right, max 3 bold words.`,
    `Close-up expressive reaction shot on dark obsidian studio backdrop with a single glowing graphic representing ${cleanTopic}.`,
  ];

  const pinnedComments = [
    `Which part of ${cleanTopic} do you want a deeper breakdown on next? Let me know below!`,
    `Quick question: Are you trying this workflow today or adapting it to your own setup?`,
  ];

  return {
    titleOptions,
    recommendedTitle,
    description,
    hashtags,
    tags,
    thumbnailTexts,
    thumbnailConcepts,
    openingHook,
    outline,
    pinnedComments,
    source: 'local-structured',
  };
}

export async function generateYouTubeSeoPackage(params: {
  topic: string;
  format: CreatorFormat;
  profile: CreatorProfile;
  aiContext?: {
    provider: AIProviderId;
    settings: ProviderSettings;
    apiKeys?: ApiKeyVault;
    signal?: AbortSignal;
  };
}): Promise<GeneratedSeoPackage> {
  kyrosAgentBus.publish({
    fromAgent: 'creator-intelligence',
    toAgent: 'broadcast',
    kind: 'step_started',
    summary: `Preparing YouTube SEO package for "${params.topic}".`,
  });

  if (params.aiContext) {
    try {
      const sys = `You are KYROS CREATOR INTELLIGENCE (YouTube SEO Assistant).
Never promise guaranteed views, viral results, or search rankings.
Return ONLY valid JSON with exact keys:
{
  "titleOptions": ["string (4 options)"],
  "recommendedTitle": "string",
  "description": "string",
  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4"],
  "tags": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
  "thumbnailTexts": ["2-4 words max", "option 2", "option 3"],
  "thumbnailConcepts": ["visual concept 1", "visual concept 2"],
  "openingHook": "1-2 sentence spoken hook",
  "outline": ["timestamped beat 1", "beat 2", "beat 3", "beat 4"],
  "pinnedComments": ["comment 1", "comment 2"]
}`;
      const prompt = [
        `Video Topic: ${params.topic}`,
        `Format: ${params.format === 'short' ? 'YouTube Short (<60s)' : 'Long-form YouTube Video'}`,
        `Channel Niche: ${params.profile.niche}`,
        `Target Audience: ${params.profile.targetAudience}`,
        `Preferred Language: ${params.profile.preferredLanguage}`,
        `Preferred Title Style: ${params.profile.preferredTitleStyle}`,
      ].join('\n');

      const resp = await completeOneShotAI({
        provider: params.aiContext.provider,
        settings: params.aiContext.settings,
        apiKeys: params.aiContext.apiKeys,
        systemInstruction: sys,
        prompt,
        signal: params.aiContext.signal,
      });

      const parsed = extractJsonBlock(resp.text) as Partial<GeneratedSeoPackage>;
      const fallback = buildLocalSeoPackage(params.topic, params.format, params.profile);
      const titleOptions =
        Array.isArray(parsed.titleOptions) && parsed.titleOptions.length > 0
          ? parsed.titleOptions.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
          : fallback.titleOptions;

      const result: GeneratedSeoPackage = {
        titleOptions,
        recommendedTitle:
          typeof parsed.recommendedTitle === 'string' && parsed.recommendedTitle.trim()
            ? parsed.recommendedTitle.trim()
            : titleOptions[0],
        description:
          typeof parsed.description === 'string' && parsed.description.trim()
            ? parsed.description.trim()
            : fallback.description,
        hashtags:
          Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
            ? parsed.hashtags.map((h) => (String(h).startsWith('#') ? String(h) : `#${String(h)}`)).slice(0, 8)
            : fallback.hashtags,
        tags:
          Array.isArray(parsed.tags) && parsed.tags.length > 0
            ? parsed.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
            : fallback.tags,
        thumbnailTexts:
          Array.isArray(parsed.thumbnailTexts) && parsed.thumbnailTexts.length > 0
            ? parsed.thumbnailTexts.map((t) => String(t).trim()).filter(Boolean).slice(0, 5)
            : fallback.thumbnailTexts,
        thumbnailConcepts:
          Array.isArray(parsed.thumbnailConcepts) && parsed.thumbnailConcepts.length > 0
            ? parsed.thumbnailConcepts.map((t) => String(t).trim()).filter(Boolean).slice(0, 4)
            : fallback.thumbnailConcepts,
        openingHook:
          typeof parsed.openingHook === 'string' && parsed.openingHook.trim()
            ? parsed.openingHook.trim()
            : fallback.openingHook,
        outline:
          Array.isArray(parsed.outline) && parsed.outline.length > 0
            ? parsed.outline.map((o) => String(o).trim()).filter(Boolean).slice(0, 8)
            : fallback.outline,
        pinnedComments:
          Array.isArray(parsed.pinnedComments) && parsed.pinnedComments.length > 0
            ? parsed.pinnedComments.map((c) => String(c).trim()).filter(Boolean).slice(0, 4)
            : fallback.pinnedComments,
        source: 'cloud-ai',
      };

      kyrosAgentBus.publish({
        fromAgent: 'creator-intelligence',
        toAgent: 'primary-assistant',
        kind: 'step_completed',
        summary: `Generated SEO metadata & thumbnail concepts for "${params.topic}" via Cloud AI.`,
      });
      return result;
    } catch {
      // Fall back cleanly to structured SEO generator
    }
  }

  const local = buildLocalSeoPackage(params.topic, params.format, params.profile);
  kyrosAgentBus.publish({
    fromAgent: 'creator-intelligence',
    toAgent: 'primary-assistant',
    kind: 'step_completed',
    summary: `Generated structured SEO metadata package for "${params.topic}".`,
  });
  return local;
}

export function buildVideoProjectFromSeo(params: {
  topic: string;
  format: CreatorFormat;
  seo: GeneratedSeoPackage;
  ideaId?: string;
  startDateIso?: string;
}): {
  project: VideoProject;
  calendarMilestones: ContentCalendarEvent[];
  suggestedTasks: DailyTask[];
} {
  const baseDate = params.startDateIso || getTodayIso();
  const recordingDate = addDaysIso(baseDate, 1);
  const editingDeadline = addDaysIso(baseDate, 2);
  const thumbnailDeadline = addDaysIso(baseDate, 2);
  const uploadDate = addDaysIso(baseDate, 3);
  const now = Date.now();
  const projectId = uid('vid');

  const project: VideoProject = {
    id: projectId,
    ideaId: params.ideaId,
    topic: params.topic,
    format: params.format,
    titleOptions: params.seo.titleOptions,
    recommendedTitle: params.seo.recommendedTitle,
    description: params.seo.description,
    hashtags: params.seo.hashtags,
    tags: params.seo.tags,
    thumbnailTexts: params.seo.thumbnailTexts,
    thumbnailConcepts: params.seo.thumbnailConcepts,
    openingHook: params.seo.openingHook,
    outline: params.seo.outline,
    pinnedComments: params.seo.pinnedComments,
    recordingDate,
    editingDeadline,
    thumbnailDeadline,
    uploadDate,
    publishingStatus: 'scripting',
    uploadChecklist: buildDefaultUploadChecklist(),
    createdAt: now,
    updatedAt: now,
  };

  const calendarMilestones: ContentCalendarEvent[] = [
    {
      id: uid('ccal'),
      videoProjectId: projectId,
      title: `Record: ${project.recommendedTitle}`,
      format: params.format,
      stage: 'recording',
      date: recordingDate,
      time: '17:00',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('ccal'),
      videoProjectId: projectId,
      title: `Edit: ${project.recommendedTitle}`,
      format: params.format,
      stage: 'editing',
      date: editingDeadline,
      time: '19:00',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('ccal'),
      videoProjectId: projectId,
      title: `Thumbnail: ${project.recommendedTitle}`,
      format: params.format,
      stage: 'thumbnail',
      date: thumbnailDeadline,
      time: '16:00',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('ccal'),
      videoProjectId: projectId,
      title: `Upload: ${project.recommendedTitle}`,
      format: params.format,
      stage: 'upload',
      date: uploadDate,
      time: '18:00',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const suggestedTasks: DailyTask[] = [
    {
      id: uid('dtask'),
      title: `Record video: ${project.recommendedTitle}`,
      category: 'YouTube / Creator',
      priority: 'High',
      dueDate: recordingDate,
      dueTime: '17:00',
      status: 'pending',
      steps: [
        { id: uid('st'), title: 'Review opening hook & outline', completed: false },
        { id: uid('st'), title: 'Check mic audio & lighting', completed: false },
        { id: uid('st'), title: 'Record A-roll & screen capture', completed: false },
      ],
      linkedProjectId: projectId,
      dedupeKey: `project:${projectId}:record`,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('dtask'),
      title: `Edit & craft thumbnail: ${project.recommendedTitle}`,
      category: 'YouTube / Creator',
      priority: 'High',
      dueDate: editingDeadline,
      dueTime: '19:00',
      status: 'pending',
      steps: [
        { id: uid('st'), title: 'Rough cut & remove pauses', completed: false },
        { id: uid('st'), title: 'Design mobile-legible thumbnail', completed: false },
        { id: uid('st'), title: 'Export final video & check checklist', completed: false },
      ],
      linkedProjectId: projectId,
      dedupeKey: `project:${projectId}:edit`,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { project, calendarMilestones, suggestedTasks };
}

/**
 * Generates next week's content calendar milestones cleanly without duplicating existing entries.
 */
export function generateWeeklyContentCalendar(
  profile: CreatorProfile,
  existingCalendar: ContentCalendarEvent[],
  todayIso = getTodayIso(),
): ContentCalendarEvent[] {
  const niche = profile.niche.trim() || 'Creator Workflow';
  const existingKeys = new Set(existingCalendar.map((e) => `${e.date}::${e.stage}::${e.title.toLowerCase()}`));
  const now = Date.now();

  const plan: Array<{ offsetDays: number; stage: ContentCalendarEvent['stage']; format: CreatorFormat; title: string; time: string }> = [
    { offsetDays: 1, stage: 'recording', format: 'long', title: `Record Long-Form: ${niche} Deep Dive`, time: '17:00' },
    { offsetDays: 2, stage: 'editing', format: 'long', title: `Edit Long-Form: ${niche} Deep Dive`, time: '18:30' },
    { offsetDays: 3, stage: 'thumbnail', format: 'long', title: `Thumbnail: ${niche} Deep Dive`, time: '16:00' },
    { offsetDays: 4, stage: 'upload', format: 'long', title: `Upload Long-Form: ${niche} Deep Dive`, time: '18:00' },
    { offsetDays: 5, stage: 'recording', format: 'short', title: `Record Short: 60s ${niche} Tip`, time: '17:00' },
    { offsetDays: 6, stage: 'upload', format: 'short', title: `Upload Short: 60s ${niche} Tip`, time: '19:00' },
  ];

  const created: ContentCalendarEvent[] = [];
  for (const item of plan) {
    const date = addDaysIso(todayIso, item.offsetDays);
    const key = `${date}::${item.stage}::${item.title.toLowerCase()}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    created.push({
      id: uid('ccal'),
      title: item.title,
      format: item.format,
      stage: item.stage,
      date,
      time: item.time,
      status: 'pending',
      createdAt: now + created.length,
      updatedAt: now + created.length,
    });
  }
  return created;
}

// --- MAYA Multi-Step Creator Mission Engine ---

export function createCreatorProductionMission(params: {
  goal: string;
  topic: string;
  format?: CreatorFormat;
}): CreatorMission {
  const now = Date.now();
  const missionId = uid('mission');
  const cleanTopic = params.topic.trim();
  const hasTopic = cleanTopic.length >= 2;

  const steps: CreatorMissionStep[] = [
    {
      id: `${missionId}-s1`,
      title: 'Confirm video topic & audience fit',
      agentId: 'maya-coordinator',
      status: hasTopic ? 'completed' : 'waiting_approval',
      outputSummary: hasTopic
        ? `Topic locked: "${cleanTopic}".`
        : 'Video topic missing — please enter your video topic before continuing.',
      requiresApproval: !hasTopic,
      completedAt: hasTopic ? now : undefined,
    },
    {
      id: `${missionId}-s2`,
      title: 'Generate video angle & structured outline',
      agentId: 'creator-intelligence',
      status: 'pending',
    },
    {
      id: `${missionId}-s3`,
      title: 'Generate title options & recommended title',
      agentId: 'creator-intelligence',
      status: 'pending',
    },
    {
      id: `${missionId}-s4`,
      title: 'Draft description, hashtags & keywords',
      agentId: 'creator-intelligence',
      status: 'pending',
    },
    {
      id: `${missionId}-s5`,
      title: 'Suggest thumbnail texts & visual concepts',
      agentId: 'creator-intelligence',
      status: 'pending',
    },
    {
      id: `${missionId}-s6`,
      title: 'Create recording & editing daily tasks',
      agentId: 'daily-task-agent',
      status: 'pending',
    },
    {
      id: `${missionId}-s7`,
      title: 'Add deadlines to Content Calendar & Reminder Engine',
      agentId: 'calendar-agent',
      status: 'pending',
    },
    {
      id: `${missionId}-s8`,
      title: 'Prepare upload verification checklist',
      agentId: 'creator-intelligence',
      status: 'pending',
    },
    {
      id: `${missionId}-s9`,
      title: 'Await explicit approval before any external YouTube publish action',
      agentId: 'maya-coordinator',
      status: 'pending',
      requiresApproval: true,
    },
  ];

  const mission: CreatorMission = {
    id: missionId,
    goal: params.goal.trim() || `Prepare YouTube video: ${cleanTopic || 'Pending Topic'}`,
    topic: cleanTopic,
    format: params.format || 'long',
    status: hasTopic ? 'pending' : 'waiting_approval',
    steps,
    createdAt: now,
    updatedAt: now,
  };

  kyrosAgentBus.publish({
    missionId,
    fromAgent: 'maya-coordinator',
    toAgent: 'broadcast',
    kind: 'mission_created',
    summary: `MAYA initialized 9-step Creator Mission: ${mission.goal}`,
    payload: { topic: cleanTopic, format: mission.format },
  });

  return mission;
}

export interface MissionStepExecutionBundle {
  mission: CreatorMission;
  createdProject?: VideoProject;
  createdCalendarMilestones?: ContentCalendarEvent[];
  createdTasks?: DailyTask[];
  seo?: GeneratedSeoPackage;
}

/**
 * Executes a Creator Mission end-to-end (pausing cleanly at Step 1 if topic is missing,
 * or at Step 9 waiting_approval before any external publishing action).
 */
export async function runCreatorMissionSteps(params: {
  mission: CreatorMission;
  profile: CreatorProfile;
  aiContext?: {
    provider: AIProviderId;
    settings: ProviderSettings;
    apiKeys?: ApiKeyVault;
    signal?: AbortSignal;
  };
  onMissionProgress?: (updated: CreatorMission) => void;
}): Promise<MissionStepExecutionBundle> {
  let current: CreatorMission = {
    ...params.mission,
    steps: params.mission.steps.map((s) => ({ ...s })),
  };

  if (current.status === 'cancelled' || current.status === 'paused') {
    return { mission: current };
  }

  if (!current.topic.trim()) {
    current.status = 'waiting_approval';
    current.updatedAt = Date.now();
    params.onMissionProgress?.(current);
    return { mission: current };
  }

  // Ensure step 1 is marked completed once topic is provided
  if (current.steps[0] && current.steps[0].status !== 'completed') {
    current.steps[0] = {
      ...current.steps[0],
      status: 'completed',
      outputSummary: `Topic locked: "${current.topic}".`,
      requiresApproval: false,
      completedAt: Date.now(),
    };
  }

  current.status = 'running';
  current.updatedAt = Date.now();
  params.onMissionProgress?.(current);

  let seo: GeneratedSeoPackage;
  try {
    // Mark step 2 running while fetching SEO + outline package
    current.steps[1] = { ...current.steps[1], status: 'running', startedAt: Date.now() };
    params.onMissionProgress?.({ ...current, steps: [...current.steps] });

    seo = await generateYouTubeSeoPackage({
      topic: current.topic,
      format: current.format,
      profile: params.profile,
      aiContext: params.aiContext,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SEO generation failed';
    current.steps[1] = { ...current.steps[1], status: 'failed', error: msg };
    current.status = 'failed';
    current.updatedAt = Date.now();
    kyrosAgentBus.publish({
      missionId: current.id,
      fromAgent: 'creator-intelligence',
      toAgent: 'maya-coordinator',
      kind: 'step_failed',
      summary: msg,
    });
    params.onMissionProgress?.(current);
    return { mission: current };
  }

  const bundle = buildVideoProjectFromSeo({
    topic: current.topic,
    format: current.format,
    seo,
  });

  const now = Date.now();
  current.linkedProjectId = bundle.project.id;

  // Populate completed statuses for steps 2 through 8 with real outputs
  const summaries: Record<number, string> = {
    1: `Outline prepared (${seo.outline.length} beats) + opening hook drafted.`,
    2: `Recommended title: "${seo.recommendedTitle}" (+${seo.titleOptions.length - 1} alternatives).`,
    3: `Description, ${seo.hashtags.length} hashtags, and ${seo.tags.length} keywords ready.`,
    4: `${seo.thumbnailConcepts.length} thumbnail concepts & ${seo.thumbnailTexts.length} text options created.`,
    5: `Added ${bundle.suggestedTasks.length} creator tasks (Recording & Editing).`,
    6: `Scheduled ${bundle.calendarMilestones.length} Content Calendar milestones (Upload target: ${bundle.project.uploadDate}).`,
    7: `Upload verification checklist ready (${bundle.project.uploadChecklist.length} items).`,
  };

  for (let i = 1; i <= 7; i++) {
    if (current.steps[i]) {
      current.steps[i] = {
        ...current.steps[i],
        status: 'completed',
        outputSummary: summaries[i],
        completedAt: now,
      };
      kyrosAgentBus.publish({
        missionId: current.id,
        fromAgent: current.steps[i].agentId,
        toAgent: 'maya-coordinator',
        kind: 'step_completed',
        summary: summaries[i],
      });
    }
  }

  // Step 9 ALWAYS stops at waiting_approval — never publishes externally without explicit confirmation!
  if (current.steps[8]) {
    current.steps[8] = {
      ...current.steps[8],
      status: 'waiting_approval',
      requiresApproval: true,
      outputSummary: 'Awaiting explicit operator confirmation before any external YouTube publish or upload action.',
    };
  }

  current.status = 'waiting_approval';
  current.updatedAt = Date.now();
  kyrosAgentBus.publish({
    missionId: current.id,
    fromAgent: 'maya-coordinator',
    toAgent: 'primary-assistant',
    kind: 'approval_requested',
    summary: `Video production pack for "${bundle.project.recommendedTitle}" is ready. Waiting for your approval before external publishing.`,
    payload: { projectId: bundle.project.id },
  });

  params.onMissionProgress?.(current);
  return {
    mission: current,
    createdProject: bundle.project,
    createdCalendarMilestones: bundle.calendarMilestones,
    createdTasks: bundle.suggestedTasks,
    seo,
  };
}

export function pauseCreatorMission(mission: CreatorMission): CreatorMission {
  return {
    ...mission,
    status: 'paused',
    pausedAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function cancelCreatorMission(mission: CreatorMission): CreatorMission {
  return {
    ...mission,
    status: 'cancelled',
    updatedAt: Date.now(),
  };
}

export function approveCreatorMissionFinalGate(mission: CreatorMission): CreatorMission {
  const now = Date.now();
  return {
    ...mission,
    status: 'completed',
    completedAt: now,
    updatedAt: now,
    steps: mission.steps.map((s, idx) =>
      idx === mission.steps.length - 1
        ? {
            ...s,
            status: 'completed',
            outputSummary:
              'Confirmed by operator. Upload checklist & metadata marked ready for YouTube Studio.',
            completedAt: now,
          }
        : s,
    ),
  };
}
