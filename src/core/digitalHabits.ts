import type {
  AppUsageCategory,
  AppUsageDailySummary,
  AppUsageEntry,
  DigitalHabitsState,
  StudyWindow,
  UsagePermissionStatus,
} from '../types/kyros';

interface KyrosUsageStatsPluginInterface {
  checkUsagePermission(): Promise<{ granted: boolean; sdkInt?: number; supported?: boolean }>;
  openUsageAccessSettings(): Promise<{ opened: boolean }>;
  getUsageSummary(options: {
    days: number;
    studyWindows?: Array<{ startTime: string; endTime: string }>;
  }): Promise<{
    granted: boolean;
    syncedAt: number;
    dailySummaries: Array<{
      date: string;
      totalForegroundMinutes: number;
      studyWindowOverlapMinutes: number;
      apps: Array<{
        packageName: string;
        appName: string;
        foregroundMinutes: number;
        studyWindowOverlapMinutes?: number;
        launchCount?: number;
      }>;
    }>;
  }>;
}

function getNativeUsagePlugin(): KyrosUsageStatsPluginInterface | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as Window & {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: Record<string, unknown>;
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const plugin = cap.Plugins?.KyrosUsageStats as KyrosUsageStatsPluginInterface | undefined;
  return plugin || null;
}

export function isAndroidUsageStatsPlatformSupported(): boolean {
  return Boolean(getNativeUsagePlugin());
}

export const CATEGORY_LABELS: Record<AppUsageCategory, string> = {
  video: 'Video',
  social: 'Social',
  browser: 'Browser',
  games: 'Games',
  study: 'Study / Education',
  productivity: 'Productivity',
  other: 'Other',
};

const DEFAULT_PACKAGE_CATEGORY_RULES: Array<{ pattern: RegExp; category: AppUsageCategory }> = [
  { pattern: /youtube|netflix|hotstar|primevideo|mxplayer|vlc|twitch/i, category: 'video' },
  { pattern: /instagram|facebook|whatsapp|snapchat|twitter|x\.android|reddit|telegram|discord|threads/i, category: 'social' },
  { pattern: /chrome|firefox|brave|opera|edge|browser|samsung\.android\.app\.sbrowser/i, category: 'browser' },
  { pattern: /game|pubg|bgmi|freefire|minecraft|clash|roblox|chess|supercell|garena/i, category: 'games' },
  { pattern: /ncert|khanacademy|byjus|unacademy|vedantu|physicswallah|pw\.live|duolingo|anki|quizlet|coursera|udemy|classroom|desmos|photomath|kyros/i, category: 'study' },
  { pattern: /docs|sheets|notion|obsidian|keep|calendar|clock|calculator|notes|drive|adobe\.reader|microsoft\.office/i, category: 'productivity' },
];

export function classifyAppPackage(
  packageName: string,
  appName: string,
  customCategories: Record<string, AppUsageCategory> = {},
): AppUsageCategory {
  if (customCategories[packageName]) {
    return customCategories[packageName];
  }
  const haystack = `${packageName} ${appName}`;
  for (const rule of DEFAULT_PACKAGE_CATEGORY_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule.category;
    }
  }
  return 'other';
}

export function createInitialDigitalHabitsState(): DigitalHabitsState {
  return {
    enabled: false,
    shareWithAi: false,
    permissionStatus: isAndroidUsageStatsPlatformSupported() ? 'unknown' : 'unsupported_web',
    lastSyncedAt: null,
    dateRangeDays: 7,
    customCategories: {},
    dailySummaries: [],
    aiReports: [],
  };
}

export async function checkAndroidUsagePermission(): Promise<{
  status: UsagePermissionStatus;
  detail: string;
}> {
  const plugin = getNativeUsagePlugin();
  if (!plugin) {
    return {
      status: 'unsupported_web',
      detail:
        'Standard web browsers cannot access Android UsageStatsManager. Install the KYROS Android APK and grant Usage Access in Android Settings.',
    };
  }

  try {
    const res = await plugin.checkUsagePermission();
    if (res.granted) {
      return {
        status: 'granted',
        detail: 'Android Usage Access permission is granted.',
      };
    }
    return {
      status: 'denied',
      detail: 'Usage Access permission is not granted yet. Open Android Settings to enable KYROS.',
    };
  } catch (err) {
    return {
      status: 'denied',
      detail: err instanceof Error ? err.message : 'Unable to check Android Usage Access permission.',
    };
  }
}

export async function openAndroidUsageAccessSettings(): Promise<{ opened: boolean; message: string }> {
  const plugin = getNativeUsagePlugin();
  if (!plugin) {
    return {
      opened: false,
      message:
        'Usage Access Settings can only be opened inside the installed KYROS Android APK.',
    };
  }
  try {
    const res = await plugin.openUsageAccessSettings();
    return {
      opened: Boolean(res.opened),
      message: res.opened
        ? 'Opened Android Usage Access Settings. Enable KYROS and return to sync.'
        : 'Could not open Android Usage Access Settings.',
    };
  } catch (err) {
    return {
      opened: false,
      message: err instanceof Error ? err.message : 'Failed to open Android Usage Access Settings.',
    };
  }
}

export async function syncAndroidUsageSummaries(params: {
  days: number;
  studyWindows: StudyWindow[];
  customCategories: Record<string, AppUsageCategory>;
}): Promise<{
  ok: boolean;
  permissionStatus: UsagePermissionStatus;
  summaries: AppUsageDailySummary[];
  syncedAt: number | null;
  message: string;
}> {
  const plugin = getNativeUsagePlugin();
  if (!plugin) {
    return {
      ok: false,
      permissionStatus: 'unsupported_web',
      summaries: [],
      syncedAt: null,
      message: 'Web browser cannot read Android-wide app usage. No usage data collected.',
    };
  }

  try {
    const perm = await plugin.checkUsagePermission();
    if (!perm.granted) {
      return {
        ok: false,
        permissionStatus: 'denied',
        summaries: [],
        syncedAt: null,
        message: 'Usage Access permission is denied. No usage data was collected.',
      };
    }

    const raw = await plugin.getUsageSummary({
      days: Math.max(1, Math.min(30, params.days)),
      studyWindows: params.studyWindows.map((w) => ({
        startTime: w.startTime,
        endTime: w.endTime,
      })),
    });

    if (!raw.granted) {
      return {
        ok: false,
        permissionStatus: 'denied',
        summaries: [],
        syncedAt: null,
        message: 'Android declined usage stats query. Grant Usage Access in Settings.',
      };
    }

    const syncedAt = raw.syncedAt || Date.now();
    const summaries: AppUsageDailySummary[] = (raw.dailySummaries || []).map((day) => ({
      date: day.date,
      totalForegroundMinutes: Math.max(0, Math.round(day.totalForegroundMinutes || 0)),
      studyWindowOverlapMinutes: Math.max(0, Math.round(day.studyWindowOverlapMinutes || 0)),
      source: 'android_usage_stats',
      syncedAt,
      apps: (day.apps || []).map((app) => ({
        packageName: app.packageName,
        appName: app.appName || app.packageName,
        category: classifyAppPackage(app.packageName, app.appName || '', params.customCategories),
        foregroundMinutes: Math.max(0, Math.round(app.foregroundMinutes || 0)),
        studyWindowOverlapMinutes:
          typeof app.studyWindowOverlapMinutes === 'number'
            ? Math.max(0, Math.round(app.studyWindowOverlapMinutes))
            : undefined,
        launchCount: typeof app.launchCount === 'number' ? app.launchCount : undefined,
      })),
    }));

    return {
      ok: true,
      permissionStatus: 'granted',
      summaries,
      syncedAt,
      message: `Synced ${summaries.length} day(s) of aggregated Android app usage.`,
    };
  } catch (err) {
    return {
      ok: false,
      permissionStatus: 'denied',
      summaries: [],
      syncedAt: null,
      message: err instanceof Error ? err.message : 'Failed to sync Android UsageStatsManager.',
    };
  }
}

export interface AggregatedDigitalHabitsReport {
  hasData: boolean;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  daysCovered: number;
  totalForegroundMinutes: number;
  totalStudyWindowOverlapMinutes: number;
  dailyAverageMinutes: number;
  previousDayDeltaMinutes: number | null;
  categoryTotals: Array<{
    category: AppUsageCategory;
    label: string;
    minutes: number;
    sharePercent: number;
  }>;
  topApps: Array<{
    packageName: string;
    appName: string;
    category: AppUsageCategory;
    minutes: number;
    studyWindowOverlapMinutes: number;
  }>;
  measuredFacts: string[];
  derivedCalculations: string[];
  limitations: string[];
}

export function aggregateDigitalHabits(
  state: DigitalHabitsState,
  daysWindow: number = state.dateRangeDays || 7,
): AggregatedDigitalHabitsReport {
  const sorted = [...state.dailySummaries].sort((a, b) => a.date.localeCompare(b.date));
  const slice = sorted.slice(-Math.max(1, daysWindow));

  const limitations = [
    'App usage duration alone cannot tell whether YouTube, Instagram, or a browser was used for lectures, school communication, or entertainment.',
    'KYROS never reads private messages, DMs, passwords, notification text, or in-app content.',
  ];

  if (slice.length === 0) {
    return {
      hasData: false,
      dateRangeStart: null,
      dateRangeEnd: null,
      daysCovered: 0,
      totalForegroundMinutes: 0,
      totalStudyWindowOverlapMinutes: 0,
      dailyAverageMinutes: 0,
      previousDayDeltaMinutes: null,
      categoryTotals: [],
      topApps: [],
      measuredFacts: [],
      derivedCalculations: [],
      limitations,
    };
  }

  let totalForegroundMinutes = 0;
  let totalStudyWindowOverlapMinutes = 0;
  const catMap = new Map<AppUsageCategory, number>();
  const appMap = new Map<
    string,
    { packageName: string; appName: string; category: AppUsageCategory; minutes: number; studyWindowOverlapMinutes: number }
  >();

  for (const day of slice) {
    totalForegroundMinutes += day.totalForegroundMinutes;
    totalStudyWindowOverlapMinutes += day.studyWindowOverlapMinutes;
    for (const app of day.apps) {
      const cat = classifyAppPackage(app.packageName, app.appName, state.customCategories);
      catMap.set(cat, (catMap.get(cat) || 0) + app.foregroundMinutes);
      const prev = appMap.get(app.packageName);
      if (prev) {
        prev.minutes += app.foregroundMinutes;
        prev.studyWindowOverlapMinutes += app.studyWindowOverlapMinutes || 0;
        prev.category = cat;
      } else {
        appMap.set(app.packageName, {
          packageName: app.packageName,
          appName: app.appName,
          category: cat,
          minutes: app.foregroundMinutes,
          studyWindowOverlapMinutes: app.studyWindowOverlapMinutes || 0,
        });
      }
    }
  }

  const categoryTotals = Array.from(catMap.entries())
    .map(([category, minutes]) => ({
      category,
      label: CATEGORY_LABELS[category],
      minutes,
      sharePercent:
        totalForegroundMinutes > 0 ? Math.round((minutes / totalForegroundMinutes) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const topApps = Array.from(appMap.values())
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 10);

  const dailyAverageMinutes = Math.round(totalForegroundMinutes / slice.length);
  const previousDayDeltaMinutes =
    slice.length >= 2
      ? slice[slice.length - 1].totalForegroundMinutes - slice[slice.length - 2].totalForegroundMinutes
      : null;

  const measuredFacts = [
    `Measured foreground usage across ${slice.length} day(s) (${slice[0].date} to ${slice[slice.length - 1].date}): ${totalForegroundMinutes} min total.`,
    `Measured usage overlapping configured study windows: ${totalStudyWindowOverlapMinutes} min.`,
    ...(topApps.slice(0, 3).map((a) => `${a.appName} (${CATEGORY_LABELS[a.category]}): ${a.minutes} min`) || []),
  ];

  const derivedCalculations = [
    `Daily average measured foreground time: ${dailyAverageMinutes} min/day.`,
    ...(previousDayDeltaMinutes !== null
      ? [
          `Latest day vs previous day: ${previousDayDeltaMinutes >= 0 ? '+' : ''}${previousDayDeltaMinutes} min.`,
        ]
      : []),
  ];

  return {
    hasData: true,
    dateRangeStart: slice[0].date,
    dateRangeEnd: slice[slice.length - 1].date,
    daysCovered: slice.length,
    totalForegroundMinutes,
    totalStudyWindowOverlapMinutes,
    dailyAverageMinutes,
    previousDayDeltaMinutes,
    categoryTotals,
    topApps,
    measuredFacts,
    derivedCalculations,
    limitations,
  };
}

/**
 * Builds the minimal privacy-respecting summary payload for the existing AI Gateway.
 * Returns null if user has not enabled AI sharing or if no real data exists.
 */
export function buildDigitalHabitsAiPromptContext(
  state: DigitalHabitsState,
): { allowed: boolean; summaryText: string } {
  if (!state.enabled) {
    return { allowed: false, summaryText: 'Digital Habits tracking is disabled by user.' };
  }
  if (!state.shareWithAi) {
    return {
      allowed: false,
      summaryText: 'Digital Habits AI sharing is turned off in Privacy & Permissions.',
    };
  }
  if (state.permissionStatus !== 'granted') {
    return {
      allowed: false,
      summaryText:
        state.permissionStatus === 'unsupported_web'
          ? 'Usage permission not connected (Web browser cannot access Android UsageStatsManager).'
          : 'Android Usage Access permission not granted.',
    };
  }

  const agg = aggregateDigitalHabits(state);
  if (!agg.hasData) {
    return { allowed: false, summaryText: 'No usage data synced yet.' };
  }

  const lines = [
    `DIGITAL HABITS AGGREGATED SUMMARY (${agg.dateRangeStart} to ${agg.dateRangeEnd}, ${agg.daysCovered} days):`,
    'MEASURED FACTS:',
    ...agg.measuredFacts.map((f) => `- ${f}`),
    'DERIVED CALCULATIONS:',
    ...agg.derivedCalculations.map((c) => `- ${c}`),
    'CATEGORY BREAKDOWN:',
    ...agg.categoryTotals.map((c) => `- ${c.label}: ${c.minutes} min (${c.sharePercent}%)`),
    'UNKNOWN / UNAVAILABLE DATA:',
    '- Exact in-app content (e.g., whether a YouTube video or browser session was educational or entertainment) is NOT available.',
    '- Private messages, DMs, and notification contents are NOT collected.',
    'REPORTING RULES: Separate Measured Facts, Derived Calculations, Practical Next-Day Suggestion, and Unknown/Unavailable Data. Never shame or label all phone use as wasted time.',
  ];

  return { allowed: true, summaryText: lines.join('\n') };
}
