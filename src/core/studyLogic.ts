import type {
  ActiveStudyTimerState,
  Chapter,
  DigitalHabitsState,
  ExamItem,
  FocusSession,
  MistakeEntry,
  PriorityLevel,
  StudySessionType,
  StudyStageProgress,
  StudyState,
  StudyTask,
  StudyWindow,
  Subject,
  SyllabusItemStatus,
  TestRecord,
} from '../types/kyros';
import { aggregateDigitalHabits, buildDigitalHabitsAiPromptContext } from './digitalHabits';

export const STAGE_KEYS: Array<keyof StudyStageProgress> = ['C', 'N', 'Q', 'T', 'R'];

export const STAGE_LABELS: Record<keyof StudyStageProgress, string> = {
  C: 'Concept',
  N: 'NCERT',
  Q: 'Questions',
  T: 'Test',
  R: 'Revision',
};

export const SYLLABUS_STATUS_LABELS: Record<SyllabusItemStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  needs_revision: 'Needs Revision',
  test_pending: 'Test Pending',
};

export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getWindowDurationMinutes(win: StudyWindow): number {
  const start = parseTimeToMinutes(win.startTime);
  const end = parseTimeToMinutes(win.endTime);
  if (end <= start) return 0;
  return end - start;
}

export function getDayShortName(isoDate: string): StudyWindow['days'][number] {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const map: StudyWindow['days'] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[dt.getUTCDay()] || 'Mon';
}

// =====================================================================
// 1. SYLLABUS PROGRESS & COMPLETION VS MASTERY (STRICTLY SEPARATED)
// =====================================================================

export function deriveChapterStatus(chapter: Chapter): SyllabusItemStatus {
  if (chapter.status) return chapter.status;
  const stagesDone = STAGE_KEYS.filter((k) => chapter.stages[k]).length;
  if (stagesDone === 0 && !chapter.topics.some((t) => t.completed)) {
    return 'not_started';
  }
  if (chapter.stages.C && chapter.stages.N && chapter.stages.Q && !chapter.stages.T) {
    return 'test_pending';
  }
  if (chapter.stages.C && chapter.stages.N && chapter.stages.Q && chapter.stages.T && !chapter.stages.R) {
    return 'needs_revision';
  }
  if (stagesDone === STAGE_KEYS.length) {
    return 'completed';
  }
  return 'in_progress';
}

export function isChapterMastered(chapter: Chapter, tests: TestRecord[] = [], mistakes: MistakeEntry[] = []): boolean {
  // Mastery is strictly distinct from completion: requires explicit mastery confirmation OR verified test evidence (>=80% with no unresolved mistakes)
  if (chapter.mastered) return true;
  const chapterTests = tests.filter((t) => t.chapterIds.includes(chapter.id) && t.maxMarks > 0);
  if (chapterTests.length === 0) return false;
  const latest = [...chapterTests].sort((a, b) => b.date.localeCompare(a.date))[0];
  const latestPct = (latest.obtainedMarks / latest.maxMarks) * 100;
  const unresolvedMistakes = mistakes.filter(
    (m) => m.chapterId === chapter.id && m.retryStatus !== 'mastered',
  ).length;
  return latestPct >= 80 && unresolvedMistakes === 0;
}

export function calculateChapterCompletion(chapter: Chapter): number {
  const status = deriveChapterStatus(chapter);
  if (status === 'completed') {
    const completedTopics = chapter.topics.filter((t) => t.completed || t.status === 'completed').length;
    if (chapter.topics.length === 0) return 100;
    return Math.round(60 + (completedTopics / chapter.topics.length) * 40);
  }
  const completedStages = STAGE_KEYS.filter((k) => chapter.stages[k]).length;
  const stageRatio = completedStages / STAGE_KEYS.length;

  if (!chapter.topics || chapter.topics.length === 0) {
    return Math.round(stageRatio * 100);
  }

  const completedTopics = chapter.topics.filter((t) => t.completed || t.status === 'completed').length;
  const topicRatio = completedTopics / chapter.topics.length;
  return Math.round((stageRatio * 0.6 + topicRatio * 0.4) * 100);
}

export function calculateSubjectCompletion(subjectId: string, chapters: Chapter[]): number | null {
  const subjectChapters = chapters.filter((c) => c.subjectId === subjectId);
  if (subjectChapters.length === 0) return null;
  const sum = subjectChapters.reduce((acc, ch) => acc + calculateChapterCompletion(ch), 0);
  return Math.round(sum / subjectChapters.length);
}

export function calculateOverallSyllabusProgress(
  chapters: Chapter[],
  tests: TestRecord[] = [],
  mistakes: MistakeEntry[] = [],
): {
  configured: boolean;
  percentage: number | null;
  completedChapters: number;
  masteredChapters: number;
  inProgressChapters: number;
  needsRevisionChapters: number;
  testPendingChapters: number;
  notStartedChapters: number;
  pendingChapters: number;
  totalChapters: number;
} {
  const totalChapters = chapters.length;
  if (totalChapters === 0) {
    return {
      configured: false,
      percentage: null,
      completedChapters: 0,
      masteredChapters: 0,
      inProgressChapters: 0,
      needsRevisionChapters: 0,
      testPendingChapters: 0,
      notStartedChapters: 0,
      pendingChapters: 0,
      totalChapters: 0,
    };
  }

  let completedChapters = 0;
  let masteredChapters = 0;
  let inProgressChapters = 0;
  let needsRevisionChapters = 0;
  let testPendingChapters = 0;
  let notStartedChapters = 0;

  let pctSum = 0;
  for (const ch of chapters) {
    const status = deriveChapterStatus(ch);
    const pct = calculateChapterCompletion(ch);
    pctSum += pct;
    if (status === 'completed' || pct >= 80) completedChapters++;
    if (status === 'in_progress') inProgressChapters++;
    if (status === 'needs_revision') needsRevisionChapters++;
    if (status === 'test_pending') testPendingChapters++;
    if (status === 'not_started') notStartedChapters++;
    if (isChapterMastered(ch, tests, mistakes)) masteredChapters++;
  }

  return {
    configured: true,
    percentage: Math.round(pctSum / totalChapters),
    completedChapters,
    masteredChapters,
    inProgressChapters,
    needsRevisionChapters,
    testPendingChapters,
    notStartedChapters,
    pendingChapters: totalChapters - completedChapters,
    totalChapters,
  };
}

// =====================================================================
// 2. STUDY SESSION TIMER ENGINE (PERSISTENT, EXCLUDES PAUSES, NO DOUBLE-COUNT)
// =====================================================================

export function createIdleActiveTimer(defaultMinutes = 45): ActiveStudyTimerState {
  return {
    id: `timer-${Date.now().toString(36)}`,
    status: 'idle',
    mode: 'focus',
    sessionType: 'learning',
    plannedMinutes: Math.max(5, defaultMinutes),
    selectedTaskId: '',
    subjectId: '',
    chapterId: '',
    topicId: '',
    startedAt: null,
    lastResumedAt: null,
    accumulatedFocusedMs: 0,
    pausedMs: 0,
    lastPausedAt: null,
    interruptions: 0,
    notes: '',
  };
}

export function getActiveTimerFocusedMs(timer: ActiveStudyTimerState, nowMs: number = Date.now()): number {
  if (timer.status === 'idle') return 0;
  if (timer.status === 'paused') return Math.max(0, timer.accumulatedFocusedMs);
  const runningDelta = timer.lastResumedAt ? Math.max(0, nowMs - timer.lastResumedAt) : 0;
  return Math.max(0, timer.accumulatedFocusedMs + runningDelta);
}

export function getActiveTimerPausedMs(timer: ActiveStudyTimerState, nowMs: number = Date.now()): number {
  if (timer.status === 'idle') return 0;
  if (timer.status === 'paused' && timer.lastPausedAt) {
    return Math.max(0, timer.pausedMs + Math.max(0, nowMs - timer.lastPausedAt));
  }
  return Math.max(0, timer.pausedMs);
}

export function startActiveTimer(
  prev: ActiveStudyTimerState,
  nowMs: number = Date.now(),
  overrides?: Partial<
    Pick<
      ActiveStudyTimerState,
      'mode' | 'sessionType' | 'plannedMinutes' | 'selectedTaskId' | 'subjectId' | 'chapterId' | 'topicId' | 'notes'
    >
  >,
): ActiveStudyTimerState {
  return {
    ...prev,
    ...overrides,
    id: `timer-${nowMs.toString(36)}`,
    status: 'running',
    startedAt: nowMs,
    lastResumedAt: nowMs,
    accumulatedFocusedMs: 0,
    pausedMs: 0,
    lastPausedAt: null,
    interruptions: 0,
    finishedSessionId: undefined,
  };
}

export function pauseActiveTimer(
  prev: ActiveStudyTimerState,
  nowMs: number = Date.now(),
): ActiveStudyTimerState {
  if (prev.status !== 'running') return prev;
  const focusedMs = getActiveTimerFocusedMs(prev, nowMs);
  return {
    ...prev,
    status: 'paused',
    accumulatedFocusedMs: focusedMs,
    lastResumedAt: null,
    lastPausedAt: nowMs,
    interruptions: prev.interruptions + 1,
  };
}

export function resumeActiveTimer(
  prev: ActiveStudyTimerState,
  nowMs: number = Date.now(),
): ActiveStudyTimerState {
  if (prev.status !== 'paused') return prev;
  const extraPaused = prev.lastPausedAt ? Math.max(0, nowMs - prev.lastPausedAt) : 0;
  return {
    ...prev,
    status: 'running',
    lastResumedAt: nowMs,
    pausedMs: prev.pausedMs + extraPaused,
    lastPausedAt: null,
  };
}

export function finishActiveTimer(
  timer: ActiveStudyTimerState,
  study: StudyState,
  nowMs: number = Date.now(),
): {
  session: FocusSession | null;
  nextTimer: ActiveStudyTimerState;
  alreadyLogged: boolean;
} {
  if (timer.status === 'idle' || timer.finishedSessionId) {
    return {
      session: null,
      nextTimer: createIdleActiveTimer(timer.plannedMinutes),
      alreadyLogged: Boolean(timer.finishedSessionId),
    };
  }

  const focusedMs = getActiveTimerFocusedMs(timer, nowMs);
  const pausedMs = getActiveTimerPausedMs(timer, nowMs);
  // Require at least 15 seconds of actual focused time to record a session (avoid accidental 0s logs)
  const verifiedMinutes = focusedMs >= 15000 ? Math.max(1, Math.round(focusedMs / 60000)) : 0;
  const pausedMinutes = Math.round(pausedMs / 60000);

  if (verifiedMinutes === 0) {
    return {
      session: null,
      nextTimer: createIdleActiveTimer(timer.plannedMinutes),
      alreadyLogged: false,
    };
  }

  const task = study.tasks.find((t) => t.id === timer.selectedTaskId);
  const chapter = study.chapters.find((c) => c.id === (timer.chapterId || task?.chapterId));
  const subjectId = timer.subjectId || task?.subjectId || chapter?.subjectId;
  const sessionId = `fs-${timer.id}`;

  // Prevent double-counting if this timer id already exists in focusSessions
  if (study.focusSessions.some((s) => s.id === sessionId)) {
    return {
      session: null,
      nextTimer: createIdleActiveTimer(timer.plannedMinutes),
      alreadyLogged: true,
    };
  }

  const session: FocusSession = {
    id: sessionId,
    taskId: task?.id,
    taskTitle:
      task?.title ||
      chapter?.title ||
      (timer.mode === 'break' ? 'Recovery Break' : 'Focused Self-Study'),
    subjectId,
    chapterId: chapter?.id,
    topicId: timer.topicId || task?.topicId,
    sessionType: timer.sessionType,
    plannedMinutes: timer.plannedMinutes,
    durationMinutes: verifiedMinutes,
    pausedMinutes,
    interruptions: timer.interruptions,
    startedAt: timer.startedAt || nowMs - focusedMs,
    mode: timer.mode,
    completedAt: nowMs,
    completed: true,
    notes: timer.notes.trim() || undefined,
  };

  return {
    session,
    nextTimer: {
      ...createIdleActiveTimer(timer.plannedMinutes),
      finishedSessionId: sessionId,
    },
    alreadyLogged: false,
  };
}

// =====================================================================
// 3. REVISION ENGINE (OVERDUE / DUE TODAY / UPCOMING / RECENTLY REVISED)
// =====================================================================

export function computeNextRevisionDate(
  todayIso: string,
  revisionCount: number,
  confidence: number,
  intervals: number[] = [1, 3, 7, 14, 30],
): string {
  const safeIntervals = intervals.length > 0 ? intervals : [1, 3, 7, 14, 30];
  let index = Math.min(Math.max(0, revisionCount), safeIntervals.length - 1);
  if (confidence > 0 && confidence <= 2) {
    index = Math.max(0, index - 1);
  }
  return addDaysIso(todayIso, safeIntervals[index]);
}

export function getDueRevisions(chapters: Chapter[], todayIso: string): Chapter[] {
  return chapters
    .filter((ch) => {
      const status = deriveChapterStatus(ch);
      if (status === 'needs_revision') return true;
      if (!ch.nextRevisionDue) {
        return ch.stages.C && !ch.stages.R;
      }
      return ch.nextRevisionDue <= todayIso;
    })
    .sort((a, b) => {
      const aConf = a.confidence || 3;
      const bConf = b.confidence || 3;
      if (aConf !== bConf) return aConf - bConf;
      const aDue = a.nextRevisionDue || '9999-12-31';
      const bDue = b.nextRevisionDue || '9999-12-31';
      return aDue.localeCompare(bDue);
    });
}

export function getRevisionQueues(chapters: Chapter[], todayIso: string): {
  overdue: Chapter[];
  dueToday: Chapter[];
  upcoming: Chapter[];
  recentlyRevised: Chapter[];
} {
  const overdue: Chapter[] = [];
  const dueToday: Chapter[] = [];
  const upcoming: Chapter[] = [];
  const recentlyRevised: Chapter[] = [];
  const sevenDaysAgoMs = Date.now() - 7 * 86400000;

  for (const ch of chapters) {
    const status = deriveChapterStatus(ch);
    if (ch.lastRevisedAt && ch.lastRevisedAt >= sevenDaysAgoMs) {
      recentlyRevised.push(ch);
    }
    if (ch.nextRevisionDue) {
      if (ch.nextRevisionDue < todayIso) {
        overdue.push(ch);
      } else if (ch.nextRevisionDue === todayIso) {
        dueToday.push(ch);
      } else {
        upcoming.push(ch);
      }
    } else if (status === 'needs_revision' || (ch.stages.C && !ch.stages.R)) {
      dueToday.push(ch);
    }
  }

  const byDue = (a: Chapter, b: Chapter) =>
    (a.nextRevisionDue || '9999-12-31').localeCompare(b.nextRevisionDue || '9999-12-31');

  return {
    overdue: overdue.sort(byDue),
    dueToday: dueToday.sort((a, b) => (a.confidence || 3) - (b.confidence || 3)),
    upcoming: upcoming.sort(byDue),
    recentlyRevised: recentlyRevised.sort((a, b) => (b.lastRevisedAt || 0) - (a.lastRevisedAt || 0)),
  };
}

// =====================================================================
// 4. WEAK TOPICS (EVIDENCE-BACKED ONLY) & TESTS ANALYSIS
// =====================================================================

export interface WeakTopicEvidence {
  id: string;
  chapterId?: string;
  subjectId: string;
  title: string;
  reasons: string[];
  unresolvedMistakes: number;
  latestTestPercent?: number;
  confidence?: number;
}

export function getWeakChapters(
  chapters: Chapter[],
  tests: TestRecord[] = [],
  mistakes: MistakeEntry[] = [],
): Chapter[] {
  return chapters
    .filter((ch) => {
      const hasUnresolvedMistake = mistakes.some(
        (m) => m.chapterId === ch.id && m.retryStatus !== 'mastered',
      );
      const lowTest = tests.some(
        (t) =>
          t.chapterIds.includes(ch.id) &&
          t.maxMarks > 0 &&
          (t.obtainedMarks / t.maxMarks) * 100 < 70,
      );
      const lowUserConfidence = ch.confidence > 0 && ch.confidence <= 2;
      return hasUnresolvedMistake || lowTest || lowUserConfidence;
    })
    .sort((a, b) => (a.confidence || 3) - (b.confidence || 3));
}

export function getEvidenceBackedWeakTopics(study: StudyState): WeakTopicEvidence[] {
  const results: WeakTopicEvidence[] = [];

  for (const ch of study.chapters) {
    const reasons: string[] = [];
    const unresolved = study.mistakes.filter(
      (m) => m.chapterId === ch.id && m.retryStatus !== 'mastered',
    );
    if (unresolved.length > 0) {
      reasons.push(`${unresolved.length} unresolved mistake${unresolved.length === 1 ? '' : 's'}`);
    }
    const chTests = study.tests
      .filter((t) => t.chapterIds.includes(ch.id) && t.maxMarks > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    let latestTestPercent: number | undefined;
    if (chTests.length > 0) {
      latestTestPercent = Math.round((chTests[0].obtainedMarks / chTests[0].maxMarks) * 100);
      if (latestTestPercent < 75) {
        reasons.push(`Latest test attempt: ${latestTestPercent}%`);
      }
    }
    if (ch.confidence > 0 && ch.confidence <= 2) {
      reasons.push(`Self-rated confidence ${ch.confidence}/5`);
    }

    if (reasons.length > 0) {
      results.push({
        id: `weak-${ch.id}`,
        chapterId: ch.id,
        subjectId: ch.subjectId,
        title: ch.title,
        reasons,
        unresolvedMistakes: unresolved.length,
        latestTestPercent,
        confidence: ch.confidence > 0 ? ch.confidence : undefined,
      });
    }
  }

  // Also include mistakes not mapped to a chapter yet
  const unmappedMistakes = study.mistakes.filter(
    (m) => !m.chapterId && m.retryStatus !== 'mastered',
  );
  for (const m of unmappedMistakes) {
    results.push({
      id: `weak-m-${m.id}`,
      subjectId: m.subjectId,
      title: m.questionTopic,
      reasons: [`Unresolved ${m.mistakeType} logged ${m.date}`],
      unresolvedMistakes: 1,
    });
  }

  return results.sort((a, b) => b.unresolvedMistakes - a.unresolvedMistakes);
}

export function calculateTestStats(study: StudyState) {
  const tests = study.tests;
  if (tests.length === 0) {
    return {
      hasTests: false,
      totalTests: 0,
      averagePercentage: null as number | null,
      averageAccuracy: null as number | null,
      trendDelta: null as number | null,
      subjectAverages: [] as Array<{ subject: Subject; avgPercent: number; count: number; latestPercent: number }>,
      repeatedMistakeTypes: [] as Array<{ type: string; count: number }>,
    };
  }

  const sorted = [...tests].sort((a, b) => a.date.localeCompare(b.date));
  const totalPercent = sorted.reduce(
    (sum, t) => sum + (t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0),
    0,
  );
  const totalAccuracy = sorted.reduce(
    (sum, t) => sum + (t.totalQuestions > 0 ? (t.correctAnswers / t.totalQuestions) * 100 : 0),
    0,
  );

  const trendDelta =
    sorted.length >= 2
      ? Math.round(
          (sorted[sorted.length - 1].obtainedMarks / sorted[sorted.length - 1].maxMarks) * 100 -
            (sorted[sorted.length - 2].obtainedMarks / sorted[sorted.length - 2].maxMarks) * 100,
        )
      : null;

  const subjectAverages = study.subjects
    .map((subject) => {
      const subTests = sorted.filter((t) => t.subjectId === subject.id);
      if (subTests.length === 0) return { subject, avgPercent: 0, count: 0, latestPercent: 0 };
      const avg =
        subTests.reduce((s, t) => s + (t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0), 0) /
        subTests.length;
      const latest = subTests[subTests.length - 1];
      const latestPercent = Math.round((latest.obtainedMarks / latest.maxMarks) * 100);
      return { subject, avgPercent: Math.round(avg), count: subTests.length, latestPercent };
    })
    .filter((item) => item.count > 0);

  const mistakeTypeCounts = new Map<string, number>();
  for (const m of study.mistakes) {
    if (m.retryStatus !== 'mastered') {
      mistakeTypeCounts.set(m.mistakeType, (mistakeTypeCounts.get(m.mistakeType) || 0) + 1);
    }
  }
  const repeatedMistakeTypes = Array.from(mistakeTypeCounts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  return {
    hasTests: true,
    totalTests: tests.length,
    averagePercentage: Math.round(totalPercent / tests.length),
    averageAccuracy: Math.round(totalAccuracy / tests.length),
    trendDelta,
    subjectAverages,
    repeatedMistakeTypes,
  };
}

// =====================================================================
// 5. ADAPTIVE STUDY PLANNER & REALISTIC MISSED-TASK RECOVERY
// =====================================================================

export function getAvailableCapacityMinutes(study: StudyState, targetIso: string): {
  capacityMinutes: number;
  source: 'study_windows' | 'daily_target' | 'unconfigured';
  windowsForDay: StudyWindow[];
} {
  const dayShort = getDayShortName(targetIso);
  const windowsForDay = (study.profile.availableStudyWindows || []).filter(
    (w) => w.days.length === 0 || w.days.includes(dayShort),
  );
  const windowSum = windowsForDay.reduce((acc, w) => acc + getWindowDurationMinutes(w), 0);
  if (windowSum > 0) {
    return { capacityMinutes: windowSum, source: 'study_windows', windowsForDay };
  }
  if (study.profile.dailyTargetMinutes > 0) {
    return {
      capacityMinutes: study.profile.dailyTargetMinutes,
      source: 'daily_target',
      windowsForDay: [],
    };
  }
  // Safe conservative fallback only when generating on explicit user action (flagged as unconfigured)
  return { capacityMinutes: 120, source: 'unconfigured', windowsForDay: [] };
}

export function getMissedTasks(tasks: StudyTask[], todayIso: string): StudyTask[] {
  return tasks
    .filter((t) => t.date < todayIso && (t.status === 'pending' || t.status === 'in_progress' || t.status === 'missed'))
    .sort((a, b) => {
      const rank: Record<PriorityLevel, number> = { High: 3, Medium: 2, Low: 1 };
      return (rank[b.priority] || 1) - (rank[a.priority] || 1);
    });
}

export interface RescheduleProposal {
  taskId: string;
  taskTitle: string;
  fromDate: string;
  toDate: string;
  estimatedMinutes: number;
  reason: string;
}

/**
 * Computes a realistic capacity-aware rescheduling plan for missed tasks.
 * Never blindly dumps every missed task into tomorrow and never silently marks them complete.
 */
export function buildMissedTaskRecoveryPlan(
  study: StudyState,
  todayIso: string,
): RescheduleProposal[] {
  const missed = getMissedTasks(study.tasks, todayIso);
  if (missed.length === 0) return [];

  const proposals: RescheduleProposal[] = [];
  const loadByDate = new Map<string, number>();

  for (const t of study.tasks) {
    if (t.date >= todayIso && t.status !== 'completed') {
      loadByDate.set(t.date, (loadByDate.get(t.date) || 0) + t.estimatedMinutes);
    }
  }

  for (const task of missed) {
    let assignedDate = addDaysIso(todayIso, 1);
    let placed = false;

    for (let offset = 0; offset < 7; offset++) {
      const candidateDate = addDaysIso(todayIso, offset);
      const { capacityMinutes } = getAvailableCapacityMinutes(study, candidateDate);
      const currentLoad = loadByDate.get(candidateDate) || 0;
      const breakBuffer = study.profile.breakMinutes || 10;
      if (currentLoad + task.estimatedMinutes + breakBuffer <= capacityMinutes) {
        assignedDate = candidateDate;
        loadByDate.set(candidateDate, currentLoad + task.estimatedMinutes);
        placed = true;
        break;
      }
    }

    if (!placed) {
      // Spread across days 1..5 picking the lightest day
      let bestDate = addDaysIso(todayIso, 1);
      let minLoad = Infinity;
      for (let offset = 1; offset <= 5; offset++) {
        const d = addDaysIso(todayIso, offset);
        const l = loadByDate.get(d) || 0;
        if (l < minLoad) {
          minLoad = l;
          bestDate = d;
        }
      }
      assignedDate = bestDate;
      loadByDate.set(bestDate, minLoad + task.estimatedMinutes);
    }

    proposals.push({
      taskId: task.id,
      taskTitle: task.title,
      fromDate: task.date,
      toDate: assignedDate,
      estimatedMinutes: task.estimatedMinutes,
      reason:
        assignedDate === todayIso
          ? `Fits within today's remaining study capacity (${task.priority} priority).`
          : `Scheduled on ${assignedDate} to keep daily workload realistic with breaks.`,
    });
  }

  return proposals;
}

/**
 * Generates realistic adaptive study tasks for a target day within confirmed study windows / capacity.
 * Explains WHY each task is recommended.
 */
export function generateAdaptiveDayPlan(
  study: StudyState,
  targetIso: string,
): {
  tasks: Array<Omit<StudyTask, 'id'>>;
  totalPlannedMinutes: number;
  capacityMinutes: number;
  capacitySource: 'study_windows' | 'daily_target' | 'unconfigured';
  warnings: string[];
} {
  const { capacityMinutes, source, windowsForDay } = getAvailableCapacityMinutes(study, targetIso);
  const warnings: string[] = [];
  if (source === 'unconfigured') {
    warnings.push(
      'No study windows or daily hours confirmed yet. Using a conservative 2-hour cap until you confirm your availability in Academic Profile.',
    );
  }
  if (study.chapters.length === 0) {
    warnings.push('No syllabus chapters configured yet. Add subjects and chapters to unlock syllabus-based recommendations.');
    return { tasks: [], totalPlannedMinutes: 0, capacityMinutes, capacitySource: source, warnings };
  }

  const existingMinutes = study.tasks
    .filter((t) => t.date === targetIso && t.status !== 'completed')
    .reduce((sum, t) => sum + t.estimatedMinutes, 0);

  const sessionLen = Math.max(20, Math.min(60, study.profile.preferredSessionMinutes || 45));
  const breakLen = Math.max(5, Math.min(20, study.profile.breakMinutes || 10));
  let remainingBudget = Math.max(0, capacityMinutes - existingMinutes);
  const created: Array<Omit<StudyTask, 'id'>> = [];

  // Track slot clock if study windows exist
  let windowIdx = 0;
  let windowCursorMin = windowsForDay[0] ? parseTimeToMinutes(windowsForDay[0].startTime) : 0;

  const allocateSlot = (minutes: number): { scheduledStart?: string; scheduledEnd?: string } => {
    while (windowIdx < windowsForDay.length) {
      const winEnd = parseTimeToMinutes(windowsForDay[windowIdx].endTime);
      if (windowCursorMin + minutes <= winEnd) {
        const start = formatMinutesToHHMM(windowCursorMin);
        const end = formatMinutesToHHMM(windowCursorMin + minutes);
        windowCursorMin += minutes + breakLen;
        return { scheduledStart: start, scheduledEnd: end };
      }
      windowIdx++;
      if (windowIdx < windowsForDay.length) {
        windowCursorMin = parseTimeToMinutes(windowsForDay[windowIdx].startTime);
      }
    }
    return {};
  };

  const existingChapterIdsToday = new Set(
    study.tasks.filter((t) => t.date === targetIso).map((t) => t.chapterId).filter(Boolean),
  );

  // 1. Overdue / due revisions first (short 30m focused revision)
  const dueRevs = getDueRevisions(study.chapters, targetIso).filter(
    (ch) => !existingChapterIdsToday.has(ch.id),
  );
  for (const ch of dueRevs.slice(0, 2)) {
    const dur = Math.min(35, sessionLen);
    if (remainingBudget < dur) break;
    const slot = allocateSlot(dur);
    created.push({
      title: `Revise: ${ch.title}`,
      subjectId: ch.subjectId,
      chapterId: ch.id,
      category: 'Revision',
      date: targetIso,
      ...slot,
      estimatedMinutes: dur,
      actualMinutes: 0,
      priority: 'High',
      status: 'pending',
      reason: ch.nextRevisionDue && ch.nextRevisionDue < targetIso
        ? `Overdue revision (was due ${ch.nextRevisionDue}).`
        : 'Scheduled in your active revision queue.',
      createdBy: 'kyros',
    });
    existingChapterIdsToday.add(ch.id);
    remainingBudget -= dur + breakLen;
  }

  // 2. Evidence-backed weak chapters / mistake retries
  const weakTopics = getEvidenceBackedWeakTopics(study).filter(
    (w) => w.chapterId && !existingChapterIdsToday.has(w.chapterId),
  );
  for (const w of weakTopics.slice(0, 2)) {
    if (remainingBudget < sessionLen) break;
    const slot = allocateSlot(sessionLen);
    created.push({
      title: `Practice weak topic: ${w.title}`,
      subjectId: w.subjectId,
      chapterId: w.chapterId,
      category: 'Mistake correction',
      date: targetIso,
      ...slot,
      estimatedMinutes: sessionLen,
      actualMinutes: 0,
      priority: 'High',
      status: 'pending',
      reason: `Backed by evidence: ${w.reasons.join('; ')}.`,
      createdBy: 'kyros',
    });
    if (w.chapterId) existingChapterIdsToday.add(w.chapterId);
    remainingBudget -= sessionLen + breakLen;
  }

  // 3. Pending syllabus chapters prioritized by upcoming exams
  const upcomingExams = getUpcomingExams(study.exams, targetIso);
  const examSubjectPriority = new Set(upcomingExams.slice(0, 2).flatMap((e) => e.subjectIds));

  const pendingSyllabus = study.chapters
    .filter((ch) => {
      const st = deriveChapterStatus(ch);
      return st !== 'completed' && !existingChapterIdsToday.has(ch.id);
    })
    .sort((a, b) => {
      const aExam = examSubjectPriority.has(a.subjectId) ? 1 : 0;
      const bExam = examSubjectPriority.has(b.subjectId) ? 1 : 0;
      if (aExam !== bExam) return bExam - aExam;
      const pRank: Record<PriorityLevel, number> = { High: 3, Medium: 2, Low: 1 };
      return (pRank[b.priority] || 1) - (pRank[a.priority] || 1);
    });

  for (const ch of pendingSyllabus) {
    if (remainingBudget < sessionLen) break;
    const st = deriveChapterStatus(ch);
    const slot = allocateSlot(sessionLen);
    const cat =
      st === 'test_pending'
        ? 'Mock tests'
        : st === 'not_started'
          ? 'Concept learning'
          : 'Question practice';
    const nearestExam = upcomingExams.find((e) => e.subjectIds.includes(ch.subjectId));
    created.push({
      title: `${st === 'test_pending' ? 'Test check' : st === 'not_started' ? 'Start' : 'Continue'}: ${ch.title}`,
      subjectId: ch.subjectId,
      chapterId: ch.id,
      category: cat,
      date: targetIso,
      ...slot,
      estimatedMinutes: sessionLen,
      actualMinutes: 0,
      priority: ch.priority,
      status: 'pending',
      reason: nearestExam
        ? `Linked to ${nearestExam.name} (${nearestExam.daysRemaining}d left) · Status: ${SYLLABUS_STATUS_LABELS[st]}.`
        : `Pending syllabus (${SYLLABUS_STATUS_LABELS[st]}, ${ch.priority} priority).`,
      createdBy: 'kyros',
    });
    existingChapterIdsToday.add(ch.id);
    remainingBudget -= sessionLen + breakLen;
  }

  return {
    tasks: created,
    totalPlannedMinutes: created.reduce((s, t) => s + t.estimatedMinutes, 0),
    capacityMinutes,
    capacitySource: source,
    warnings,
  };
}

// =====================================================================
// 6. DAILY PERFORMANCE MONITOR (VERIFIED RECORDED DATA ONLY)
// =====================================================================

export function getTodayStudySummary(study: StudyState, todayIso: string) {
  const todayTasks = study.tasks.filter((t) => t.date === todayIso);
  const completedTodayTasks = todayTasks.filter((t) => t.status === 'completed');
  const pendingTodayTasks = todayTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress');
  const missedOrRescheduledCount = study.tasks.filter(
    (t) =>
      (t.date < todayIso && (t.status === 'pending' || t.status === 'in_progress' || t.status === 'missed')) ||
      t.status === 'rescheduled',
  ).length;

  const plannedMinutesToday = todayTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);

  // Verified focused minutes strictly from completed timer focus sessions
  const verifiedFocusedMinutesToday = study.focusSessions
    .filter((s) => s.mode === 'focus' && s.completed && getTodayIso(new Date(s.completedAt)) === todayIso)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const targetMinutes = study.profile.dailyTargetMinutes > 0 ? study.profile.dailyTargetMinutes : 0;
  const goalPercent =
    targetMinutes > 0
      ? Math.min(100, Math.round((verifiedFocusedMinutesToday / targetMinutes) * 100))
      : 0;

  return {
    todayTasks,
    completedCount: completedTodayTasks.length,
    pendingCount: pendingTodayTasks.length,
    missedOrRescheduledCount,
    plannedMinutesToday,
    doneMinutes: verifiedFocusedMinutesToday,
    verifiedFocusedMinutesToday,
    targetMinutes,
    targetConfigured: targetMinutes > 0,
    goalPercent,
  };
}

export interface DailyPerformanceMonitorReport {
  hasSessions: boolean;
  todayVerifiedMinutes: number;
  weekVerifiedMinutes: number;
  monthVerifiedMinutes: number;
  totalAccumulatedVerifiedMinutes: number;
  plannedMinutesToday: number;
  plannedTasksToday: number;
  completedTasksToday: number;
  missedTasksTotal: number;
  rescheduledTasksTotal: number;
  completedSessionsCount: number;
  bySubject: Array<{ subject: Subject; minutes: number; sessions: number }>;
  bySessionType: Array<{ type: StudySessionType; label: string; minutes: number }>;
  last7Days: Array<{ date: string; label: string; verifiedMinutes: number; plannedMinutes: number }>;
  last4Weeks: Array<{ label: string; verifiedMinutes: number }>;
}

const SESSION_TYPE_LABELS: Record<StudySessionType, string> = {
  learning: 'Learning',
  practice: 'Practice',
  revision: 'Revision',
  test: 'Test',
  other: 'Other',
};

export function buildDailyPerformanceMonitor(
  study: StudyState,
  todayIso: string,
): DailyPerformanceMonitorReport {
  const focusOnly = study.focusSessions.filter((s) => s.mode === 'focus' && s.completed && s.durationMinutes > 0);
  const weekStartIso = addDaysIso(todayIso, -6);
  const monthStartIso = addDaysIso(todayIso, -29);

  let todayVerifiedMinutes = 0;
  let weekVerifiedMinutes = 0;
  let monthVerifiedMinutes = 0;
  let totalAccumulatedVerifiedMinutes = 0;

  const subjectMap = new Map<string, { minutes: number; sessions: number }>();
  const typeMap = new Map<StudySessionType, number>();
  const dayMap = new Map<string, number>();

  for (const s of focusOnly) {
    const iso = getTodayIso(new Date(s.completedAt));
    totalAccumulatedVerifiedMinutes += s.durationMinutes;
    if (iso === todayIso) todayVerifiedMinutes += s.durationMinutes;
    if (iso >= weekStartIso && iso <= todayIso) weekVerifiedMinutes += s.durationMinutes;
    if (iso >= monthStartIso && iso <= todayIso) monthVerifiedMinutes += s.durationMinutes;

    dayMap.set(iso, (dayMap.get(iso) || 0) + s.durationMinutes);

    if (s.subjectId) {
      const prev = subjectMap.get(s.subjectId) || { minutes: 0, sessions: 0 };
      subjectMap.set(s.subjectId, {
        minutes: prev.minutes + s.durationMinutes,
        sessions: prev.sessions + 1,
      });
    }

    const st: StudySessionType = s.sessionType || 'other';
    typeMap.set(st, (typeMap.get(st) || 0) + s.durationMinutes);
  }

  const bySubject = study.subjects
    .map((subject) => {
      const row = subjectMap.get(subject.id);
      return {
        subject,
        minutes: row?.minutes || 0,
        sessions: row?.sessions || 0,
      };
    })
    .filter((r) => r.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const bySessionType = (['learning', 'practice', 'revision', 'test', 'other'] as StudySessionType[])
    .map((type) => ({
      type,
      label: SESSION_TYPE_LABELS[type],
      minutes: typeMap.get(type) || 0,
    }))
    .filter((r) => r.minutes > 0);

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = addDaysIso(todayIso, i - 6);
    const plannedMinutes = study.tasks
      .filter((t) => t.date === d)
      .reduce((acc, t) => acc + t.estimatedMinutes, 0);
    return {
      date: d,
      label: getDayShortName(d),
      verifiedMinutes: dayMap.get(d) || 0,
      plannedMinutes,
    };
  });

  const last4Weeks = [3, 2, 1, 0].map((weeksAgo) => {
    const end = addDaysIso(todayIso, -weeksAgo * 7);
    const start = addDaysIso(end, -6);
    let verifiedMinutes = 0;
    for (const s of focusOnly) {
      const iso = getTodayIso(new Date(s.completedAt));
      if (iso >= start && iso <= end) verifiedMinutes += s.durationMinutes;
    }
    return {
      label: weeksAgo === 0 ? 'This wk' : `${weeksAgo}w ago`,
      verifiedMinutes,
    };
  });

  const todayTasks = study.tasks.filter((t) => t.date === todayIso);
  const missedTasksTotal = getMissedTasks(study.tasks, todayIso).length;
  const rescheduledTasksTotal = study.tasks.filter(
    (t) => t.status === 'rescheduled' || (t.rescheduledCount || 0) > 0,
  ).length;

  return {
    hasSessions: focusOnly.length > 0,
    todayVerifiedMinutes,
    weekVerifiedMinutes,
    monthVerifiedMinutes,
    totalAccumulatedVerifiedMinutes,
    plannedMinutesToday: todayTasks.reduce((s, t) => s + t.estimatedMinutes, 0),
    plannedTasksToday: todayTasks.length,
    completedTasksToday: todayTasks.filter((t) => t.status === 'completed').length,
    missedTasksTotal,
    rescheduledTasksTotal,
    completedSessionsCount: focusOnly.length,
    bySubject,
    bySessionType,
    last7Days,
    last4Weeks,
  };
}

// =====================================================================
// 7. EXAM PLANNER & EXPLAINABLE READINESS (NEVER FABRICATED)
// =====================================================================

export function getUpcomingExams(
  exams: ExamItem[],
  todayIso: string,
): Array<ExamItem & { daysRemaining: number }> {
  return exams
    .map((exam) => ({
      ...exam,
      daysRemaining: diffDaysIso(todayIso, exam.date),
    }))
    .filter((exam) => exam.daysRemaining >= 0)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export interface ExamReadinessAssessment {
  available: boolean;
  scorePercent: number | null;
  formulaDescription: string;
  missingInputs: string[];
  components: {
    syllabusCompletionPercent: number | null;
    revisionCoveragePercent: number | null;
    testAveragePercent: number | null;
  };
  pendingChaptersCount: number;
  revisionBacklogCount: number;
  testsRecordedCount: number;
}

/**
 * Computes transparent exam readiness ONLY when all 3 real evidence inputs exist:
 * 1) Syllabus chapters configured for linked subjects (40% weight)
 * 2) Revision tracking for those chapters (25% weight)
 * 3) At least 1 recorded test for those subjects (35% weight)
 * Never equates syllabus completion alone with exam readiness.
 */
export function evaluateExamReadiness(
  exam: ExamItem,
  study: StudyState,
  todayIso: string,
): ExamReadinessAssessment {
  const formulaDescription =
    'Readiness = 40% Syllabus Completion + 25% On-Time Revision Coverage + 35% Recorded Test Average (requires syllabus, revision data, and >=1 recorded test).';

  const linkedChapters =
    exam.subjectIds.length > 0
      ? study.chapters.filter((c) => exam.subjectIds.includes(c.subjectId))
      : study.chapters;

  const linkedTests =
    exam.subjectIds.length > 0
      ? study.tests.filter((t) => exam.subjectIds.includes(t.subjectId) && t.maxMarks > 0)
      : study.tests.filter((t) => t.maxMarks > 0);

  const missingInputs: string[] = [];

  const syllabusCompletionPercent =
    linkedChapters.length > 0
      ? Math.round(
          linkedChapters.reduce((sum, ch) => sum + calculateChapterCompletion(ch), 0) /
            linkedChapters.length,
        )
      : null;
  if (syllabusCompletionPercent === null) {
    missingInputs.push('Syllabus chapters not configured for this exam');
  }

  const dueRevs = getDueRevisions(linkedChapters, todayIso);
  const revisedChapters = linkedChapters.filter((c) => c.revisionCount > 0 || c.stages.R).length;
  const revisionCoveragePercent =
    linkedChapters.length > 0
      ? Math.round((revisedChapters / linkedChapters.length) * 100)
      : null;

  const testAveragePercent =
    linkedTests.length > 0
      ? Math.round(
          linkedTests.reduce((sum, t) => sum + (t.obtainedMarks / t.maxMarks) * 100, 0) /
            linkedTests.length,
        )
      : null;
  if (testAveragePercent === null) {
    missingInputs.push('No test/quiz results recorded yet for linked subjects');
  }

  const pendingChaptersCount = linkedChapters.filter(
    (c) => deriveChapterStatus(c) !== 'completed' && calculateChapterCompletion(c) < 80,
  ).length;

  if (missingInputs.length > 0 || syllabusCompletionPercent === null || revisionCoveragePercent === null || testAveragePercent === null) {
    return {
      available: false,
      scorePercent: null,
      formulaDescription,
      missingInputs,
      components: {
        syllabusCompletionPercent,
        revisionCoveragePercent,
        testAveragePercent,
      },
      pendingChaptersCount,
      revisionBacklogCount: dueRevs.length,
      testsRecordedCount: linkedTests.length,
    };
  }

  const scorePercent = Math.round(
    syllabusCompletionPercent * 0.4 +
      revisionCoveragePercent * 0.25 +
      testAveragePercent * 0.35,
  );

  return {
    available: true,
    scorePercent,
    formulaDescription,
    missingInputs: [],
    components: {
      syllabusCompletionPercent,
      revisionCoveragePercent,
      testAveragePercent,
    },
    pendingChaptersCount,
    revisionBacklogCount: dueRevs.length,
    testsRecordedCount: linkedTests.length,
  };
}

// =====================================================================
// 8. CENTRAL STUDY INTELLIGENCE SUMMARY (SINGLE SHARED SOURCE OF TRUTH)
// =====================================================================

export function getNextRecommendedTask(study: StudyState, todayIso: string): StudyTask | null {
  const priorityRank: Record<string, number> = { High: 3, Medium: 2, Low: 1 };
  const pending = study.tasks
    .filter((t) => t.status === 'pending' || t.status === 'in_progress')
    .sort((a, b) => {
      const aToday = a.date === todayIso ? 2 : a.date < todayIso ? 1 : 0;
      const bToday = b.date === todayIso ? 2 : b.date < todayIso ? 1 : 0;
      if (aToday !== bToday) return bToday - aToday;
      const pDiff = (priorityRank[b.priority] || 1) - (priorityRank[a.priority] || 1);
      if (pDiff !== 0) return pDiff;
      return a.date.localeCompare(b.date);
    });
  return pending[0] || null;
}

export function getPendingMistakeRetries(mistakes: MistakeEntry[], todayIso: string): MistakeEntry[] {
  return mistakes
    .filter((m) => m.retryStatus !== 'mastered' && m.retryDate <= todayIso)
    .sort((a, b) => a.retryDate.localeCompare(b.retryDate));
}

export interface StudyIntelligenceSummary {
  date: string;
  profile: {
    board: string;
    className: string;
    preBoardDate: string;
    daysToPreBoard: number | null;
    schoolTiming: string;
    targetPercent: number;
    profileConfirmed: boolean;
  };
  syllabus: ReturnType<typeof calculateOverallSyllabusProgress>;
  today: ReturnType<typeof getTodayStudySummary>;
  performance: DailyPerformanceMonitorReport;
  revisions: ReturnType<typeof getRevisionQueues>;
  weakTopics: WeakTopicEvidence[];
  testStats: ReturnType<typeof calculateTestStats>;
  upcomingExams: Array<ExamItem & { daysRemaining: number; readiness: ExamReadinessAssessment }>;
  missedTasks: StudyTask[];
  currentPriorities: string[];
  recommendedNextAction: {
    title: string;
    reason: string;
    targetSubTab: 'planner' | 'syllabus' | 'revision' | 'tests' | 'focus' | 'exams';
    taskId?: string;
  };
  digitalHabitsSnapshot: {
    statusLabel: string;
    hasData: boolean;
    totalMinutes?: number;
    studyOverlapMinutes?: number;
  };
}

export function buildStudyIntelligenceSummary(
  study: StudyState,
  todayIso: string,
  digitalHabits?: DigitalHabitsState,
): StudyIntelligenceSummary {
  const syllabus = calculateOverallSyllabusProgress(study.chapters, study.tests, study.mistakes);
  const today = getTodayStudySummary(study, todayIso);
  const performance = buildDailyPerformanceMonitor(study, todayIso);
  const revisions = getRevisionQueues(study.chapters, todayIso);
  const weakTopics = getEvidenceBackedWeakTopics(study);
  const testStats = calculateTestStats(study);
  const missedTasks = getMissedTasks(study.tasks, todayIso);
  const upcomingExams = getUpcomingExams(study.exams, todayIso).map((ex) => ({
    ...ex,
    readiness: evaluateExamReadiness(ex, study, todayIso),
  }));

  const daysToPreBoard = study.profile.preBoardDate
    ? diffDaysIso(todayIso, study.profile.preBoardDate)
    : null;

  const currentPriorities: string[] = [];
  if (revisions.overdue.length > 0) {
    currentPriorities.push(`${revisions.overdue.length} overdue revision(s): ${revisions.overdue[0].title}`);
  } else if (revisions.dueToday.length > 0) {
    currentPriorities.push(`${revisions.dueToday.length} revision(s) due today: ${revisions.dueToday[0].title}`);
  }
  if (missedTasks.length > 0) {
    currentPriorities.push(`${missedTasks.length} missed task(s) waiting for realistic rescheduling`);
  }
  if (weakTopics.length > 0) {
    currentPriorities.push(`Weak topic needing practice: ${weakTopics[0].title}`);
  }
  if (upcomingExams.length > 0) {
    currentPriorities.push(`Nearest exam: ${upcomingExams[0].name} in ${upcomingExams[0].daysRemaining} days`);
  }

  // Pick single most helpful next action strictly from actual records
  const nextTask = getNextRecommendedTask(study, todayIso);
  let recommendedNextAction: StudyIntelligenceSummary['recommendedNextAction'];

  if (!syllabus.configured) {
    recommendedNextAction = {
      title: 'Configure your subjects & syllabus chapters',
      reason: 'No syllabus chapters are added yet. Adding your chapters unlocks adaptive planning and revision tracking.',
      targetSubTab: 'syllabus',
    };
  } else if (revisions.overdue.length > 0) {
    recommendedNextAction = {
      title: `Revise ${revisions.overdue[0].title}`,
      reason: `Overdue since ${revisions.overdue[0].nextRevisionDue || 'earlier'} — a short 25–30 min recall session keeps memory fresh.`,
      targetSubTab: 'revision',
    };
  } else if (nextTask && nextTask.date === todayIso) {
    recommendedNextAction = {
      title: `Start "${nextTask.title}" (${nextTask.estimatedMinutes}m)`,
      reason: nextTask.reason || `Highest-priority scheduled task for today (${nextTask.priority} priority).`,
      targetSubTab: 'focus',
      taskId: nextTask.id,
    };
  } else if (missedTasks.length > 0) {
    recommendedNextAction = {
      title: `Review ${missedTasks.length} missed task(s)`,
      reason: 'Reschedule unfinished work realistically across upcoming study windows.',
      targetSubTab: 'planner',
    };
  } else if (!testStats.hasTests) {
    recommendedNextAction = {
      title: 'Log a practice test or chapter check',
      reason: 'Recording test scores unlocks evidence-based weak-topic analysis and exam readiness.',
      targetSubTab: 'tests',
    };
  } else {
    recommendedNextAction = {
      title: 'Generate today’s adaptive study plan',
      reason: 'No pending tasks scheduled for today — create a balanced session plan within your study hours.',
      targetSubTab: 'planner',
    };
  }

  let digitalHabitsSnapshot: StudyIntelligenceSummary['digitalHabitsSnapshot'] = {
    statusLabel: 'Usage permission not connected',
    hasData: false,
  };
  if (digitalHabits) {
    if (digitalHabits.permissionStatus === 'unsupported_web') {
      digitalHabitsSnapshot = {
        statusLabel: 'Android APK required (Usage Access unavailable in browser)',
        hasData: false,
      };
    } else if (digitalHabits.permissionStatus !== 'granted') {
      digitalHabitsSnapshot = {
        statusLabel: 'Usage permission not connected',
        hasData: false,
      };
    } else {
      const agg = aggregateDigitalHabits(digitalHabits);
      digitalHabitsSnapshot = agg.hasData
        ? {
            statusLabel: `${agg.totalForegroundMinutes}m measured (${agg.daysCovered}d)`,
            hasData: true,
            totalMinutes: agg.totalForegroundMinutes,
            studyOverlapMinutes: agg.totalStudyWindowOverlapMinutes,
          }
        : {
            statusLabel: 'Connected — no usage data synced yet',
            hasData: false,
          };
    }
  }

  return {
    date: todayIso,
    profile: {
      board: study.profile.board,
      className: study.profile.className,
      preBoardDate: study.profile.preBoardDate,
      daysToPreBoard,
      schoolTiming: study.profile.schoolTiming,
      targetPercent: study.profile.academicTargetPercent,
      profileConfirmed: study.profile.profileConfirmed,
    },
    syllabus,
    today,
    performance,
    revisions,
    weakTopics,
    testStats,
    upcomingExams,
    missedTasks,
    currentPriorities,
    recommendedNextAction,
    digitalHabitsSnapshot,
  };
}

/**
 * Checks whether a chat query is genuinely study/academic/habit related so we do NOT dump
 * all academic & phone data into unrelated general chat turns.
 */
export function isStudyRelatedQuery(query: string): boolean {
  const q = (query || '').toLowerCase();
  if (!q.trim()) return false;
  return /\b(study|studying|syllabus|chapter|topic|revision|revise|exam|pre-?board|preboard|board|class\s*10|cbse|ncert|homework|planner|schedule|task|hours|timer|focus|test|quiz|marks|score|mistake|weak|readiness|math|maths|science|physics|chemistry|biology|sst|history|geography|english|hindi|quadratic|trigonometry|electricity|briefing|progress|next\s+task|what\s+should\s+i\s+study|screen\s*time|phone\s*usage|digital\s*habit|distract|padhai|padhna|tayari|taiyari)\b/i.test(
    q,
  );
}

export function buildStudyCoachContext(
  study: StudyState,
  todayIso: string,
  digitalHabits?: DigitalHabitsState,
  query = '',
): string {
  if (!study.profile.aiCoachPermission) {
    return 'Study data access is currently disabled by user permission settings. Do not assume or invent any study progress.';
  }

  const summary = buildStudyIntelligenceSummary(study, todayIso, digitalHabits);
  const subjectLines = study.subjects.map((sub) => {
    const pct = calculateSubjectCompletion(sub.id, study.chapters);
    return `- ${sub.name}: ${pct === null ? 'Not configured (0 chapters)' : `${pct}% syllabus completion`}`;
  });

  const pendingTaskLines = summary.today.todayTasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 6)
    .map((t) => `- ${t.title} (${t.category}, ${t.estimatedMinutes}m planned, Priority: ${t.priority})`);

  const weakLines = summary.weakTopics.slice(0, 5).map((w) => {
    const sub = study.subjects.find((s) => s.id === w.subjectId)?.name || 'Subject';
    return `- ${sub}: ${w.title} (${w.reasons.join('; ')})`;
  });

  const examLines = summary.upcomingExams.slice(0, 3).map((e) => {
    const readyStr = e.readiness.available
      ? `Readiness ${e.readiness.scorePercent}%`
      : `Readiness unavailable (${e.readiness.missingInputs[0] || 'Insufficient data'})`;
    return `- ${e.name} on ${e.date} (${e.daysRemaining}d left) — ${readyStr}`;
  });

  const lines: string[] = [
    `VERIFIED LOCAL STUDY INTELLIGENCE (${todayIso}):`,
    `Profile: ${study.profile.className} · ${study.profile.board} · Pre-board: ${study.profile.preBoardDate || 'Not set'} · School: ${study.profile.schoolTiming}${study.profile.schoolHours ? ` (${study.profile.schoolHours})` : ' (exact hours not confirmed)'} · Target: ${study.profile.academicTargetPercent}% · Confirmed: ${study.profile.profileConfirmed ? 'Yes' : 'Needs user confirmation'}`,
    `Overall syllabus: ${summary.syllabus.configured ? `${summary.syllabus.percentage}% (${summary.syllabus.completedChapters}/${summary.syllabus.totalChapters} completed, ${summary.syllabus.masteredChapters} mastered with evidence)` : 'Not configured (0 chapters)'}`,
    `Verified focused study time: Today ${summary.performance.todayVerifiedMinutes}m | Last 7 days ${summary.performance.weekVerifiedMinutes}m | Total recorded ${summary.performance.totalAccumulatedVerifiedMinutes}m (${summary.performance.completedSessionsCount} completed sessions)`,
    `Daily study target: ${summary.today.targetConfigured ? `${summary.today.targetMinutes}m` : 'Not configured'} | Today planned tasks: ${summary.today.todayTasks.length} (${summary.today.completedCount} done, ${summary.today.pendingCount} pending) | Missed past tasks: ${summary.missedTasks.length}`,
    `Today's pending tasks:`,
    ...(pendingTaskLines.length ? pendingTaskLines : ['- None scheduled today']),
    `Subjects:`,
    ...(subjectLines.length ? subjectLines : ['- Not configured']),
    `Revisions: ${summary.revisions.overdue.length} overdue, ${summary.revisions.dueToday.length} due today (${[...summary.revisions.overdue, ...summary.revisions.dueToday].slice(0, 4).map((c) => c.title).join(', ') || 'None'})`,
    `Evidence-backed weak topics (${summary.weakTopics.length}):`,
    ...(weakLines.length ? weakLines : ['- Insufficient data / none flagged']),
    `Recorded tests: ${summary.testStats.hasTests ? `${summary.testStats.totalTests} test(s), avg ${summary.testStats.averagePercentage}%` : 'No test data yet'}`,
    `Upcoming exams:`,
    ...(examLines.length ? examLines : ['- None scheduled']),
    `Recommended next action: ${summary.recommendedNextAction.title} — ${summary.recommendedNextAction.reason}`,
  ];

  // Include Digital Habits ONLY when the query touches screen time/habits/focus/briefing AND user allowed AI sharing
  if (
    digitalHabits &&
    /\b(habit|screen\s*time|phone|usage|distract|youtube|instagram|focus|briefing|report)\b/i.test(query)
  ) {
    const dhContext = buildDigitalHabitsAiPromptContext(digitalHabits);
    lines.push(dhContext.summaryText);
  }

  lines.push(
    'STRICT HONESTY RULES: Use ONLY these verified records. Never invent marks, hours, readiness, or phone usage. If data is missing, say so plainly and ask for the minimum needed info. Be supportive, specific, and never shaming.',
  );

  return lines.join('\n');
}
