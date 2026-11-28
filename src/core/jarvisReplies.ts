import { getNextRecommendedTask, getTodayIso } from './studyLogic';
import type { StudyState } from '../types/kyros';

export interface JarvisReplyBundle {
  spokenText: string;
  chatMarkdown: string;
  bannerText: string;
}

function getLatestStudyTopicHint(study: StudyState): string | null {
  const latestFocus = study.focusSessions[0]?.taskTitle?.trim();
  const nextTask = getNextRecommendedTask(study, getTodayIso());

  if (nextTask?.chapterId) {
    const chapter = study.chapters.find((c) => c.id === nextTask.chapterId);
    if (chapter?.title) return chapter.title;
  }
  if (nextTask?.title) return nextTask.title;
  if (latestFocus) return latestFocus;

  const firstPendingChapter = study.chapters.find((c) => !c.stages.R || !c.stages.Q);
  return firstPendingChapter?.title || null;
}

const JARVIS_OPENINGS = [
  'Certainly, Sir.',
  'Right away, Sir.',
  'On it, Sir.',
  'Understood, Sir.',
  'Very well, Sir.',
] as const;

let jarvisCursor = 0;

function nextJarvisOpening(): string {
  const opener = JARVIS_OPENINGS[jarvisCursor % JARVIS_OPENINGS.length];
  jarvisCursor += 1;
  return opener;
}

export function buildJarvisAppOpenReply(params: {
  appName: string;
  appId?: string;
  url: string;
  searchQuery?: string;
  openedNative: boolean;
  study: StudyState;
}): JarvisReplyBundle {
  const { appName, appId, url, searchQuery, openedNative, study } = params;
  const topicHint = getLatestStudyTopicHint(study);
  const actionVerb = openedNative ? `launching ${appName}` : `opening ${appName}`;
  const opener = nextJarvisOpening();

  if (searchQuery) {
    const spokenText = `${opener} I am ${actionVerb} and searching for ${searchQuery} right away. Let me know if you need notes or a summary alongside it.`;
    const chatMarkdown = [
      `${opener} I am ${actionVerb} and searching for **${searchQuery}** right away. Let me know if you would like notes or a quick summary alongside it.`,
      '',
      `[Open ${appName}: "${searchQuery}"](${url})`,
    ].join('\n');
    return {
      spokenText,
      chatMarkdown,
      bannerText: `${opener} Opening ${appName} for "${searchQuery}".`,
    };
  }

  if (appId === 'youtube') {
    const lectureSearchUrl = topicHint
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${topicHint} lecture`)}`
      : null;

    const spokenText = topicHint
      ? `${opener} I am ${actionVerb} for you now. What would you like to see there, or shall I resume a lecture on ${topicHint}?`
      : `${opener} I am ${actionVerb} for you now. What would you like to watch there?`;

    const links = [`[Open YouTube](${url})`];
    if (topicHint && lectureSearchUrl) {
      links.push(`[Resume "${topicHint}" Lecture on YouTube](${lectureSearchUrl})`);
    }

    const chatMarkdown = [
      topicHint
        ? `${opener} I am ${actionVerb} for you now. What would you like to see there, or shall I resume our previous lecture on **${topicHint}**?`
        : `${opener} I am ${actionVerb} for you now. What would you like to watch there?`,
      '',
      links.join(' · '),
    ].join('\n');

    return {
      spokenText,
      chatMarkdown,
      bannerText: topicHint
        ? `${opener} Opening YouTube — ready to resume ${topicHint} or watch anything you choose.`
        : `${opener} Opening YouTube now.`,
    };
  }

  if (appId === 'ncert' || appId === 'khanacademy' || appId === 'wikipedia' || appId === 'desmos') {
    const spokenText = topicHint
      ? `${opener} I am ${actionVerb} now. Shall we continue with ${topicHint}, or is there another topic you wish to explore?`
      : `${opener} I am ${actionVerb} for you now. What topic shall we look into?`;

    const chatMarkdown = [
      topicHint
        ? `${opener} I am ${actionVerb} now. Shall we continue with **${topicHint}**, or is there another topic you would like to explore?`
        : `${opener} I am ${actionVerb} for you now. What topic shall we look into?`,
      '',
      `[Open ${appName}](${url})`,
    ].join('\n');

    return {
      spokenText,
      chatMarkdown,
      bannerText: `${opener} Opening ${appName}.`,
    };
  }

  const spokenText = `${opener} I am ${actionVerb} for you now. What would you like to see or accomplish there?`;
  const chatMarkdown = [
    `${opener} I am ${actionVerb} for you now. What would you like to see or accomplish there?`,
    '',
    `[Open ${appName}](${url})`,
  ].join('\n');

  return {
    spokenText,
    chatMarkdown,
    bannerText: `${opener} Opening ${appName}.`,
  };
}

export function buildJarvisTimerReply(minutesLabel: string): JarvisReplyBundle {
  const opener = nextJarvisOpening();
  const text = `${opener} Your ${minutesLabel} focus timer is now active in the Focus Room. I shall keep track of your progress.`;
  return {
    spokenText: text,
    chatMarkdown: text,
    bannerText: text,
  };
}

export function buildJarvisBatteryReply(
  batteryLevelPercent: number | null,
  charging: boolean | null,
): JarvisReplyBundle {
  const text =
    batteryLevelPercent !== null
      ? `Power levels stand at ${batteryLevelPercent}%${charging ? ' and currently charging' : ''}.`
      : 'This browser environment does not expose live battery telemetry directly, though all local KYROS systems are nominal.';
  return {
    spokenText: text,
    chatMarkdown: text,
    bannerText: text,
  };
}

export function buildJarvisTorchReply(
  enabled: boolean,
  ok: boolean,
  detail: string,
): JarvisReplyBundle {
  const opener = nextJarvisOpening();
  const actionText = enabled ? 'illuminated the device torch' : 'switched off the device torch';
  const spokenText = ok
    ? `${opener} I have ${actionText} for you.`
    : `Apologies, Sir. ${detail}`;
  return {
    spokenText,
    chatMarkdown: ok ? `${opener} I have **${actionText}** for you.` : `Apologies, Sir. ${detail}`,
    bannerText: ok ? `Torch ${enabled ? 'ON' : 'OFF'} — ${detail}` : detail,
  };
}

export function buildJarvisMicroTaskReply(
  goal: string,
  steps: Array<{ label: string; ok: boolean; summary: string; linkUrl?: string; linkLabel?: string }>,
): JarvisReplyBundle {
  const opener = nextJarvisOpening();
  const succeeded = steps.filter((s) => s.ok).length;
  const header =
    succeeded === steps.length
      ? `${opener} I have completed all ${steps.length} steps for "${goal}":`
      : `Completed ${succeeded} of ${steps.length} steps for "${goal}":`;

  const lines = steps.map((s, idx) => {
    const marker = s.ok ? 'Done' : 'Notice';
    const linkPart = s.linkUrl ? ` · [${s.linkLabel || 'Open'}](${s.linkUrl})` : '';
    return `${idx + 1}. **${s.label}** (${marker}) — ${s.summary}${linkPart}`;
  });

  const spokenText =
    succeeded === steps.length
      ? `${opener} All ${steps.length} steps are complete: ${steps.map((s) => s.label).join(', ')}.`
      : `Completed ${succeeded} of ${steps.length} steps. ${steps[0]?.summary || ''}`;

  return {
    spokenText,
    chatMarkdown: [header, '', ...lines].join('\n'),
    bannerText: `Completed ${succeeded}/${steps.length} autonomous steps.`,
  };
}

const NATURAL_OPENINGS = [
  'Right away.',
  'Done.',
  'On it.',
  'All set.',
  'Updated.',
  'Ready for you.',
];

let openingCursor = 0;

export function pickNaturalOpening(): string {
  const choice = NATURAL_OPENINGS[openingCursor % NATURAL_OPENINGS.length];
  openingCursor += 1;
  return choice;
}

export function buildNaturalAgentReply(params: {
  summary: string;
  details?: string[];
  spokenOverride?: string;
}): JarvisReplyBundle {
  const opener = pickNaturalOpening();
  const spokenText = params.spokenOverride || `${opener} ${params.summary}`;
  const chatMarkdown =
    params.details && params.details.length > 0
      ? [params.summary, '', ...params.details.map((d) => `- ${d}`)].join('\n')
      : params.summary;
  return {
    spokenText,
    chatMarkdown,
    bannerText: params.summary,
  };
}

