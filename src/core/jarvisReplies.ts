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

const NATURAL_OPENINGS = [
  'Right away.',
  'Done.',
  'On it.',
  'All set.',
  'Updated.',
  'Ready.',
] as const;

let openingCursor = 0;

export function pickNaturalOpening(): string {
  const choice = NATURAL_OPENINGS[openingCursor % NATURAL_OPENINGS.length];
  openingCursor += 1;
  return choice;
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
  const opener = pickNaturalOpening();

  if (searchQuery) {
    const spokenText = `${opener} I am ${actionVerb} and searching for ${searchQuery}. Let me know if you need notes or a summary alongside it.`;
    const chatMarkdown = [
      `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)} for **${searchQuery}**. Let me know if you want notes or a quick summary alongside it.`,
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
      ? `${opener} Opening YouTube. Would you like to watch something specific, or search a lecture on ${topicHint}?`
      : `${opener} Opening YouTube now. What would you like to watch?`;

    const links = [`[Open YouTube](${url})`];
    if (topicHint && lectureSearchUrl) {
      links.push(`[Search "${topicHint}" Lecture on YouTube](${lectureSearchUrl})`);
    }

    const chatMarkdown = [
      topicHint
        ? `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)}. Would you like to explore a topic, or jump into a lecture on **${topicHint}**?`
        : `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)}. What would you like to watch?`,
      '',
      links.join(' · '),
    ].join('\n');

    return {
      spokenText,
      chatMarkdown,
      bannerText: topicHint
        ? `Opening YouTube — ready to search ${topicHint} or anything else.`
        : `Opening YouTube now.`,
    };
  }

  if (appId === 'ncert' || appId === 'khanacademy' || appId === 'wikipedia' || appId === 'desmos') {
    const spokenText = topicHint
      ? `${opener} Opening ${appName}. Shall we continue with ${topicHint}, or pick another topic?`
      : `${opener} Opening ${appName}. What topic shall we look up?`;

    const chatMarkdown = [
      topicHint
        ? `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)}. Shall we continue with **${topicHint}**, or pick another topic?`
        : `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)}. What topic would you like to check?`,
      '',
      `[Open ${appName}](${url})`,
    ].join('\n');

    return {
      spokenText,
      chatMarkdown,
      bannerText: `Opening ${appName}.`,
    };
  }

  const spokenText = `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)} now.`;
  const chatMarkdown = [
    `${opener} ${actionVerb.charAt(0).toUpperCase() + actionVerb.slice(1)} now.`,
    '',
    `[Open ${appName}](${url})`,
  ].join('\n');

  return {
    spokenText,
    chatMarkdown,
    bannerText: `Opening ${appName}.`,
  };
}

export function buildJarvisTimerReply(minutesLabel: string): JarvisReplyBundle {
  const opener = pickNaturalOpening();
  const text = `${opener} Your ${minutesLabel} study timer is now running in Study Timer. Paused time will be excluded automatically.`;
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
      ? `Battery is at ${batteryLevelPercent}%${charging ? ' and charging' : ''}.`
      : 'This browser does not expose live battery telemetry directly.';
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
  const opener = pickNaturalOpening();
  const actionText = enabled ? 'turned on the device torch' : 'turned off the device torch';
  const spokenText = ok ? `${opener} I have ${actionText}.` : `Unable to toggle torch. ${detail}`;
  return {
    spokenText,
    chatMarkdown: ok ? `${opener} I have **${actionText}**.` : `Unable to toggle torch: ${detail}`,
    bannerText: ok ? `Torch ${enabled ? 'ON' : 'OFF'} — ${detail}` : detail,
  };
}

export function buildJarvisMicroTaskReply(
  goal: string,
  steps: Array<{ label: string; ok: boolean; summary: string; linkUrl?: string; linkLabel?: string }>,
): JarvisReplyBundle {
  const opener = pickNaturalOpening();
  const succeeded = steps.filter((s) => s.ok).length;
  const header =
    succeeded === steps.length
      ? `${opener} Completed all ${steps.length} steps for "${goal}":`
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
    bannerText: `Completed ${succeeded}/${steps.length} steps.`,
  };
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
