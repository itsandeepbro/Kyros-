import type {
  Chapter,
  ExamItem,
  MistakeEntry,
  StudyStageProgress,
  StudyState,
  StudyTask,
  Subject,
} from '../types/kyros';

export const STAGE_KEYS: Array<keyof StudyStageProgress> = ['C', 'N', 'Q', 'T', 'R'];

export const STAGE_LABELS: Record<keyof StudyStageProgress, string> = {
  C: 'Concept',
  N: 'NCERT',
  Q: 'Questions',
  T: 'Test',
  R: 'Revision',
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

/**
 * Computes chapter completion percentage combining C->N->Q->T->R stages (60% weight)
 * and topic checklist completion (40% weight). If no topics exist, uses stages only.
 */
export function calculateChapterCompletion(chapter: Chapter): number {
  const completedStages = STAGE_KEYS.filter((k) => chapter.stages[k]).length;
  const stageRatio = completedStages / STAGE_KEYS.length;

  if (!chapter.topics || chapter.topics.length === 0) {
    return Math.round(stageRatio * 100);
  }

  const completedTopics = chapter.topics.filter((t) => t.completed).length;
  const topicRatio = completedTopics / chapter.topics.length;
  return Math.round((stageRatio * 0.6 + topicRatio * 0.4) * 100);
}

export function calculateSubjectCompletion(subjectId: string, chapters: Chapter[]): number {
  const subjectChapters = chapters.filter((c) => c.subjectId === subjectId);
  if (subjectChapters.length === 0) return 0;
  const sum = subjectChapters.reduce((acc, ch) => acc + calculateChapterCompletion(ch), 0);
  return Math.round(sum / subjectChapters.length);
}

export function calculateOverallSyllabusProgress(chapters: Chapter[]): {
  percentage: number;
  completedChapters: number;
  pendingChapters: number;
  totalChapters: number;
} {
  const totalChapters = chapters.length;
  if (totalChapters === 0) {
    return { percentage: 0, completedChapters: 0, pendingChapters: 0, totalChapters: 0 };
  }

  const completedChapters = chapters.filter((ch) => calculateChapterCompletion(ch) >= 80).length;
  const sum = chapters.reduce((acc, ch) => acc + calculateChapterCompletion(ch), 0);

  return {
    percentage: Math.round(sum / totalChapters),
    completedChapters,
    pendingChapters: totalChapters - completedChapters,
    totalChapters,
  };
}

/**
 * Spaced revision scheduler using configurable intervals (e.g., [1, 3, 7, 14, 30]).
 * Low confidence (<= 2) shortens the interval to reinforce retention.
 */
export function computeNextRevisionDate(
  todayIso: string,
  revisionCount: number,
  confidence: number,
  intervals: number[] = [1, 3, 7, 14, 30],
): string {
  const safeIntervals = intervals.length > 0 ? intervals : [1, 3, 7, 14, 30];
  let index = Math.min(Math.max(0, revisionCount), safeIntervals.length - 1);
  if (confidence <= 2) {
    index = Math.max(0, index - 1);
  }
  return addDaysIso(todayIso, safeIntervals[index]);
}

export function getDueRevisions(chapters: Chapter[], todayIso: string): Chapter[] {
  return chapters
    .filter((ch) => {
      if (!ch.nextRevisionDue) {
        // Chapters with at least Concept learned but never revised are eligible
        return ch.stages.C && !ch.stages.R;
      }
      return ch.nextRevisionDue <= todayIso;
    })
    .sort((a, b) => {
      // Weak confidence & high priority first, then earliest due date
      if (a.confidence !== b.confidence) return a.confidence - b.confidence;
      const aDue = a.nextRevisionDue || '9999-12-31';
      const bDue = b.nextRevisionDue || '9999-12-31';
      return aDue.localeCompare(bDue);
    });
}

export function getWeakChapters(chapters: Chapter[]): Chapter[] {
  return chapters
    .filter((ch) => ch.confidence <= 2 || (ch.difficulty === 'Hard' && calculateChapterCompletion(ch) < 60))
    .sort((a, b) => a.confidence - b.confidence);
}

export function getTodayStudySummary(study: StudyState, todayIso: string) {
  const todayTasks = study.tasks.filter((t) => t.date === todayIso);
  const completedTodayTasks = todayTasks.filter((t) => t.status === 'completed');
  const pendingTodayTasks = todayTasks.filter((t) => t.status !== 'completed');

  const taskMinutes = completedTodayTasks.reduce(
    (sum, t) => sum + (t.actualMinutes > 0 ? t.actualMinutes : t.estimatedMinutes),
    0,
  );

  const focusMinutesToday = study.focusSessions
    .filter((s) => s.mode === 'focus' && s.completed && getTodayIso(new Date(s.completedAt)) === todayIso)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const doneMinutes = Math.max(taskMinutes, focusMinutesToday);
  const targetMinutes = Math.max(30, study.profile.dailyTargetMinutes || 360);
  const goalPercent = Math.min(100, Math.round((doneMinutes / targetMinutes) * 100));

  return {
    todayTasks,
    completedCount: completedTodayTasks.length,
    pendingCount: pendingTodayTasks.length,
    doneMinutes,
    targetMinutes,
    goalPercent,
  };
}

export function getNextRecommendedTask(study: StudyState, todayIso: string): StudyTask | null {
  const priorityRank: Record<string, number> = { High: 3, Medium: 2, Low: 1 };
  const pending = study.tasks
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => {
      const aToday = a.date <= todayIso ? 1 : 0;
      const bToday = b.date <= todayIso ? 1 : 0;
      if (aToday !== bToday) return bToday - aToday;
      const pDiff = (priorityRank[b.priority] || 1) - (priorityRank[a.priority] || 1);
      if (pDiff !== 0) return pDiff;
      return a.date.localeCompare(b.date);
    });
  return pending[0] || null;
}

export function getUpcomingExams(exams: ExamItem[], todayIso: string): Array<ExamItem & { daysRemaining: number }> {
  return exams
    .map((exam) => ({
      ...exam,
      daysRemaining: diffDaysIso(todayIso, exam.date),
    }))
    .filter((exam) => exam.daysRemaining >= 0)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function calculateTestStats(study: StudyState) {
  const tests = study.tests;
  if (tests.length === 0) {
    return {
      totalTests: 0,
      averagePercentage: 0,
      averageAccuracy: 0,
      subjectAverages: [] as Array<{ subject: Subject; avgPercent: number; count: number }>,
    };
  }

  const totalPercent = tests.reduce(
    (sum, t) => sum + (t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0),
    0,
  );
  const totalAccuracy = tests.reduce(
    (sum, t) => sum + (t.totalQuestions > 0 ? (t.correctAnswers / t.totalQuestions) * 100 : 0),
    0,
  );

  const subjectAverages = study.subjects
    .map((subject) => {
      const subTests = tests.filter((t) => t.subjectId === subject.id);
      if (subTests.length === 0) return { subject, avgPercent: 0, count: 0 };
      const avg =
        subTests.reduce((s, t) => s + (t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0), 0) /
        subTests.length;
      return { subject, avgPercent: Math.round(avg), count: subTests.length };
    })
    .filter((item) => item.count > 0);

  return {
    totalTests: tests.length,
    averagePercentage: Math.round(totalPercent / tests.length),
    averageAccuracy: Math.round(totalAccuracy / tests.length),
    subjectAverages,
  };
}

export function getPendingMistakeRetries(mistakes: MistakeEntry[], todayIso: string): MistakeEntry[] {
  return mistakes
    .filter((m) => m.retryStatus !== 'mastered' && m.retryDate <= todayIso)
    .sort((a, b) => a.retryDate.localeCompare(b.retryDate));
}

export function buildStudyCoachContext(study: StudyState, todayIso: string): string {
  if (!study.profile.aiCoachPermission) {
    return 'Study data access is currently disabled by user permission settings. Do not assume or invent any study progress.';
  }

  const syllabus = calculateOverallSyllabusProgress(study.chapters);
  const todaySummary = getTodayStudySummary(study, todayIso);
  const dueRevs = getDueRevisions(study.chapters, todayIso);
  const weak = getWeakChapters(study.chapters);
  const upcomingExams = getUpcomingExams(study.exams, todayIso);
  const pendingMistakes = study.mistakes.filter((m) => m.retryStatus !== 'mastered');

  const subjectLines = study.subjects.map((sub) => {
    const pct = calculateSubjectCompletion(sub.id, study.chapters);
    return `- ${sub.name}: ${pct}% syllabus completion`;
  });

  const pendingTaskLines = todaySummary.todayTasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 6)
    .map((t) => `- ${t.title} (${t.category}, ${t.estimatedMinutes}m, Priority: ${t.priority})`);

  const weakLines = weak.slice(0, 5).map((ch) => {
    const sub = study.subjects.find((s) => s.id === ch.subjectId)?.name || 'Subject';
    return `- ${sub}: ${ch.title} (Confidence ${ch.confidence}/5, ${calculateChapterCompletion(ch)}% done)`;
  });

  const examLines = upcomingExams.slice(0, 3).map((e) => `- ${e.name} on ${e.date} (${e.daysRemaining} days left)`);

  return [
    `REAL SAVED STUDY DATA FOR ${study.profile.studentName} (${study.profile.className}, ${study.profile.board}, ${study.profile.academicYear}) — Date: ${todayIso}`,
    `Overall syllabus: ${syllabus.percentage}% (${syllabus.completedChapters}/${syllabus.totalChapters} chapters >=80%)`,
    `Today's study target: ${todaySummary.targetMinutes} min | Completed today: ${todaySummary.doneMinutes} min (${todaySummary.goalPercent}%)`,
    `Today's pending tasks (${todaySummary.pendingCount}):`,
    ...(pendingTaskLines.length ? pendingTaskLines : ['- None scheduled today']),
    `Subject completion:`,
    ...subjectLines,
    `Revisions due today (${dueRevs.length}): ${dueRevs.slice(0, 4).map((c) => c.title).join(', ') || 'None'}`,
    `Weak chapters (${weak.length}):`,
    ...(weakLines.length ? weakLines : ['- None flagged']),
    `Pending mistake retries (${pendingMistakes.length}): ${pendingMistakes.slice(0, 4).map((m) => `${m.questionTopic} [${m.mistakeType}]`).join('; ') || 'None'}`,
    `Upcoming exams:`,
    ...(examLines.length ? examLines : ['- None scheduled']),
    `Recorded mock/practice tests: ${study.tests.length}`,
    'RULES: Use ONLY this saved data. Never fabricate test scores, chapter completion, or fake metrics. Be encouraging, realistic, and concise.',
  ].join('\n');
}
