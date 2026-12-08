import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Flame,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  addDaysIso,
  buildMissedTaskRecoveryPlan,
  buildStudyIntelligenceSummary,
  calculateSubjectCompletion,
  generateAdaptiveDayPlan,
  getTodayIso,
  type RescheduleProposal,
} from '../../core/studyLogic';
import type {
  DigitalHabitsState,
  PriorityLevel,
  RescheduleMode,
  StudyProfile,
  StudyState,
  StudySubTab,
  StudyTask,
  StudyTaskCategory,
  Subject,
} from '../../types/kyros';

const SUBJECT_COLOR_CLASSES: Record<Subject['color'], { bar: string; badge: string; border: string }> = {
  cyan: {
    bar: 'bg-[#20C8F5]',
    badge: 'bg-[#20C8F5]/15 text-[#20C8F5] border-[#20C8F5]/30',
    border: 'border-[#20C8F5]/25',
  },
  emerald: {
    bar: 'bg-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    border: 'border-emerald-500/25',
  },
  amber: {
    bar: 'bg-amber-400',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    border: 'border-amber-500/25',
  },
  violet: {
    bar: 'bg-[#987BFF]',
    badge: 'bg-[#987BFF]/15 text-[#987BFF] border-[#987BFF]/35',
    border: 'border-[#987BFF]/25',
  },
  rose: {
    bar: 'bg-rose-400',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    border: 'border-rose-500/25',
  },
  sky: {
    bar: 'bg-sky-400',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
    border: 'border-sky-500/25',
  },
};

function formatHoursMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins === 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ============================================================
// 1. STUDY OVERVIEW PANEL ("Class 10 Study Hub")
// ============================================================

export interface StudyOverviewPanelProps {
  study: StudyState;
  digitalHabits: DigitalHabitsState;
  onSelectSubTab: (tab: StudySubTab) => void;
  onOpenProfileSettings: () => void;
  onConfirmProfile: () => void;
  onAddSubject: (name: string, color: Subject['color'], targetHours: number) => void;
  onStartFocus: (taskId?: string) => void;
}

export const StudyOverviewPanel: React.FC<StudyOverviewPanelProps> = ({
  study,
  digitalHabits,
  onSelectSubTab,
  onOpenProfileSettings,
  onConfirmProfile,
  onAddSubject,
  onStartFocus,
}) => {
  const todayIso = getTodayIso();
  const summary = useMemo(
    () => buildStudyIntelligenceSummary(study, todayIso, digitalHabits),
    [study, todayIso, digitalHabits],
  );

  const [showAddSub, setShowAddSub] = useState(false);
  const [subName, setSubName] = useState('');
  const [subColor, setSubColor] = useState<Subject['color']>('cyan');
  const [subTarget, setSubTarget] = useState(4);

  const nextExam = summary.upcomingExams[0];
  const dueRevisionTotal = summary.revisions.overdue.length + summary.revisions.dueToday.length;

  const syllabusPct = summary.syllabus.percentage;
  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = syllabusPct !== null ? ringCirc - (syllabusPct / 100) * ringCirc : ringCirc;

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    onAddSubject(subName.trim(), subColor, Math.max(1, Number(subTarget) || 3));
    setSubName('');
    setShowAddSub(false);
  };

  return (
    <div className="space-y-5" data-testid="study-overview-panel">
      {/* Academic Profile Confirmation Banner (shown until user confirms) */}
      {!study.profile.profileConfirmed && (
        <section
          data-testid="study-profile-confirm-banner"
          className="kyros-panel-elevated p-4 border border-[#20C8F5]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="text-xs font-mono-tabular uppercase tracking-wider text-[#20C8F5]">
              Academic Profile · Needs Confirmation
            </div>
            <p className="text-sm text-[#F3F7FC]">
              {study.profile.board} · {study.profile.className} · Pre-board{' '}
              <span className="font-mono-tabular text-[#20C8F5]">{study.profile.preBoardDate || 'Not set'}</span> ·{' '}
              {study.profile.schoolTiming} school · Target{' '}
              <span className="font-mono-tabular text-emerald-300">{study.profile.academicTargetPercent}%</span>
            </p>
            <p className="text-xs text-[#91A3B8]">
              Confirm these defaults or add your exact school hours and daily study windows for tailored scheduling.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProfileSettings}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0D1B2D] border border-slate-700 text-xs font-medium text-[#F3F7FC] hover:border-[#20C8F5]/40 cursor-pointer"
            >
              Edit Profile & Windows
            </button>
            <button
              type="button"
              onClick={onConfirmProfile}
              className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold hover:brightness-110 cursor-pointer"
            >
              Confirm Profile
            </button>
          </div>
        </section>
      )}

      {/* Top Hero Cards — Midnight Glass Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Syllabus Progress Ring (Completed vs Mastered separated) */}
        <button
          type="button"
          onClick={() => onSelectSubTab('syllabus')}
          className="kyros-panel p-4 text-left hover:border-[#20C8F5]/40 transition-colors cursor-pointer flex items-center gap-4"
        >
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="#12243A"
                strokeWidth="7"
              />
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="#20C8F5"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute font-mono-tabular text-lg font-semibold text-[#F3F7FC]">
              {syllabusPct !== null ? `${syllabusPct}%` : '—'}
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
              Syllabus Progress
            </div>
            <div className="text-sm font-semibold text-[#F3F7FC] mt-1">
              {summary.syllabus.configured
                ? `${summary.syllabus.completedChapters}/${summary.syllabus.totalChapters} completed`
                : 'Not configured'}
            </div>
            <div className="text-xs text-[#91A3B8] mt-1">
              {summary.syllabus.configured
                ? `${summary.syllabus.masteredChapters} mastered with evidence`
                : 'Add subjects & chapters'}
            </div>
          </div>
        </button>

        {/* Card 2: Pre-Board / Next Exam Countdown */}
        <button
          type="button"
          onClick={() => onSelectSubTab('exams')}
          className="kyros-panel p-4 text-left hover:border-[#987BFF]/45 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            <span>Next Exam</span>
            <CalendarClock className="w-4 h-4 text-[#987BFF]" />
          </div>
          {nextExam ? (
            <>
              <div className="mt-2">
                <div className="font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
                  {nextExam.daysRemaining} <span className="text-sm font-normal text-[#91A3B8]">days left</span>
                </div>
                <div className="text-xs font-medium text-[#20C8F5] truncate mt-0.5">{nextExam.name}</div>
                <div className="text-[11px] text-[#91A3B8] font-mono-tabular">{nextExam.date}</div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[11px] text-[#91A3B8]">
                Readiness:{' '}
                <span className="font-mono-tabular text-[#F3F7FC]">
                  {nextExam.readiness.available
                    ? `${nextExam.readiness.scorePercent}%`
                    : 'Insufficient data'}
                </span>
              </div>
            </>
          ) : (
            <div className="mt-3 text-xs text-[#91A3B8]">No upcoming exams scheduled.</div>
          )}
        </button>

        {/* Card 3: Verified Focused Time Today & Total Accumulated */}
        <button
          type="button"
          onClick={() => onSelectSubTab('performance')}
          className="kyros-panel p-4 text-left hover:border-[#20C8F5]/40 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            <span>Verified Focus</span>
            <Clock className="w-4 h-4 text-[#20C8F5]" />
          </div>
          <div className="mt-2">
            <div className="font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
              {summary.performance.hasSessions
                ? formatHoursMinutes(summary.performance.todayVerifiedMinutes)
                : 'No sessions'}
            </div>
            <div className="text-xs text-[#91A3B8] mt-1">
              {summary.today.targetConfigured
                ? `Target: ${formatHoursMinutes(summary.today.targetMinutes)}/day`
                : 'Daily target not configured'}
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[11px] text-[#91A3B8] flex items-center justify-between">
            <span>Total accumulated</span>
            <span className="font-mono-tabular text-[#20C8F5]">
              {formatHoursMinutes(summary.performance.totalAccumulatedVerifiedMinutes)}
            </span>
          </div>
        </button>

        {/* Card 4: Today's Schedule Summary */}
        <button
          type="button"
          onClick={() => onSelectSubTab('planner')}
          className="kyros-panel p-4 text-left hover:border-emerald-400/40 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            <span>Today&apos;s Schedule</span>
            <Calendar className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2">
            <div className="font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
              {summary.today.todayTasks.length > 0
                ? `${summary.today.completedCount}/${summary.today.todayTasks.length}`
                : 'No tasks'}
            </div>
            <div className="text-xs text-[#91A3B8] mt-1">
              {summary.today.plannedMinutesToday > 0
                ? `${formatHoursMinutes(summary.today.plannedMinutesToday)} planned today`
                : 'Tap to generate adaptive day plan'}
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[11px] text-[#91A3B8] flex items-center justify-between">
            <span>Missed tasks</span>
            <span
              className={`font-mono-tabular ${
                summary.missedTasks.length > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {summary.missedTasks.length}
            </span>
          </div>
        </button>
      </section>

      {/* Recommended Next Action Banner */}
      <section className="kyros-panel-elevated p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#20C8F5]/15 border border-[#20C8F5]/30 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-[#20C8F5]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#20C8F5]">
              Recommended Next Action
            </div>
            <div className="text-[15px] font-semibold text-[#F3F7FC] mt-0.5">
              {summary.recommendedNextAction.title}
            </div>
            <p className="text-xs text-[#91A3B8] mt-0.5 leading-relaxed">
              {summary.recommendedNextAction.reason}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (summary.recommendedNextAction.taskId) {
              onStartFocus(summary.recommendedNextAction.taskId);
            } else {
              onSelectSubTab(summary.recommendedNextAction.targetSubTab);
            }
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Go Now</span>
        </button>
      </section>

      {/* Subjects Grid + Add Subject */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F3F7FC]">Subjects</h2>
            <p className="text-xs text-[#91A3B8]">
              Completion tracks syllabus progress; mastery requires verified test/practice evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddSub((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs font-medium text-[#F3F7FC] hover:border-[#20C8F5]/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#20C8F5]" />
            <span>Add Subject</span>
          </button>
        </div>

        {showAddSub && (
          <form onSubmit={handleCreateSubject} className="kyros-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Subject name (e.g., Computer Applications)"
              required
              className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-sm text-[#F3F7FC] focus:outline-none focus:border-[#20C8F5]"
            />
            <select
              value={subColor}
              onChange={(e) => setSubColor(e.target.value as Subject['color'])}
              className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              <option value="cyan">Cyan</option>
              <option value="emerald">Emerald</option>
              <option value="amber">Amber</option>
              <option value="violet">Violet</option>
              <option value="rose">Rose</option>
              <option value="sky">Sky</option>
            </select>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={20}
                value={subTarget}
                onChange={(e) => setSubTarget(Number(e.target.value))}
                aria-label="Weekly target hours"
                className="w-20 min-h-[42px] px-2.5 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
              />
              <button
                type="submit"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {study.subjects.map((subject) => {
            const pct = calculateSubjectCompletion(subject.id, study.chapters);
            const count = study.chapters.filter((c) => c.subjectId === subject.id).length;
            const palette = SUBJECT_COLOR_CLASSES[subject.color] || SUBJECT_COLOR_CLASSES.cyan;
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => onSelectSubTab('syllabus')}
                className={`kyros-panel p-4 text-left hover:border-[#20C8F5]/45 transition-colors cursor-pointer ${palette.border}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-[#F3F7FC] truncate">
                    {subject.name}
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold text-[#F3F7FC]">
                    {pct !== null ? `${pct}%` : 'Not configured'}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 rounded-full bg-[#07111F] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${palette.bar}`}
                    style={{ width: `${pct ?? 0}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#91A3B8]">
                  <span>{count} {count === 1 ? 'chapter' : 'chapters'}</span>
                  <span>{subject.targetHoursPerWeek}h/wk goal</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Study Modules Quick List (Matching Approved Mockup List Design) */}
      <section className="kyros-panel divide-y divide-slate-800/80 overflow-hidden">
        {[
          {
            tab: 'revision' as StudySubTab,
            icon: RotateCcw,
            title: 'Revision Center',
            subtitle:
              dueRevisionTotal > 0
                ? `${summary.revisions.overdue.length} overdue · ${summary.revisions.dueToday.length} due today`
                : 'All scheduled revisions up to date',
            badge: dueRevisionTotal > 0 ? `${dueRevisionTotal} due` : undefined,
          },
          {
            tab: 'tests' as StudySubTab,
            icon: ShieldCheck,
            title: 'Tests, Results & Mistakes',
            subtitle: summary.testStats.hasTests
              ? `${summary.testStats.totalTests} test(s) · Avg ${summary.testStats.averagePercentage}% · ${summary.weakTopics.length} weak topic(s)`
              : 'No test data yet — log offline tests or practice scores',
          },
          {
            tab: 'performance' as StudySubTab,
            icon: Activity,
            title: 'Daily Performance Monitor',
            subtitle: summary.performance.hasSessions
              ? `${formatHoursMinutes(summary.performance.weekVerifiedMinutes)} verified in last 7 days`
              : 'No sessions recorded yet — verified timer metrics appear here',
          },
          {
            tab: 'focus' as StudySubTab,
            icon: Flame,
            title: 'Study Session Timer',
            subtitle:
              study.activeTimer.status === 'running'
                ? 'Timer currently running — tap to view'
                : study.activeTimer.status === 'paused'
                  ? 'Timer paused — tap to resume'
                  : 'Track focused sessions with pause exclusion & topic links',
          },
          {
            tab: 'habits' as StudySubTab,
            icon: Smartphone,
            title: 'Digital Habits & Focus Intelligence',
            subtitle: summary.digitalHabitsSnapshot.statusLabel,
          },
        ].map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.tab}
              type="button"
              onClick={() => onSelectSubTab(row.tab)}
              className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#12243A]/70 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#12243A] border border-slate-700/70 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#20C8F5]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F3F7FC]">{row.title}</div>
                  <div className="text-xs text-[#91A3B8] truncate">{row.subtitle}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {row.badge && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] font-mono-tabular text-amber-200">
                    {row.badge}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-[#91A3B8]" />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
};

// ============================================================
// 2. ADAPTIVE STUDY PLANNER PANEL
// ============================================================

export interface StudyPlannerPanelProps {
  study: StudyState;
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocusTask: (taskId?: string) => void;
  onUpdateProfile: (patch: Partial<StudyProfile>) => void;
  onApplyGeneratedTasks: (tasks: Array<Omit<StudyTask, 'id'>>) => void;
  onApplyMissedRecovery: (proposals: RescheduleProposal[]) => void;
  onAskCoachPlan: () => void;
}

const TASK_CATEGORIES: StudyTaskCategory[] = [
  'Concept learning',
  'NCERT reading',
  'Question practice',
  'PYQs',
  'Mock tests',
  'Revision',
  'Mistake correction',
  'School homework',
];

export const StudyPlannerPanel: React.FC<StudyPlannerPanelProps> = ({
  study,
  onAddTask,
  onToggleTask,
  onRescheduleTask,
  onDeleteTask,
  onStartFocusTask,
  onUpdateProfile,
  onApplyGeneratedTasks,
  onApplyMissedRecovery,
  onAskCoachPlan,
}) => {
  const todayIso = getTodayIso();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [viewMode, setViewMode] = useState<'today' | 'week'>('today');
  const [planFeedback, setPlanFeedback] = useState<{ warnings: string[]; addedCount: number } | null>(null);

  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(study.subjects[0]?.id || '');
  const [category, setCategory] = useState<StudyTaskCategory>('Concept learning');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [reason, setReason] = useState('');

  const recoveryProposals = useMemo(
    () => buildMissedTaskRecoveryPlan(study, todayIso),
    [study, todayIso],
  );

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, i)),
    [todayIso],
  );

  const displayedTasks = useMemo(() => {
    if (viewMode === 'today') {
      return study.tasks.filter((t) => t.date === selectedDate);
    }
    const endIso = addDaysIso(todayIso, 6);
    return study.tasks
      .filter((t) => t.date >= todayIso && t.date <= endIso)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [study.tasks, viewMode, selectedDate, todayIso]);

  const handleGenerateAdaptivePlan = () => {
    const plan = generateAdaptiveDayPlan(study, selectedDate);
    if (plan.tasks.length > 0) {
      onApplyGeneratedTasks(plan.tasks);
    }
    setPlanFeedback({ warnings: plan.warnings, addedCount: plan.tasks.length });
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subjectId) return;
    onAddTask({
      title: title.trim(),
      subjectId,
      category,
      date: selectedDate,
      estimatedMinutes: Math.max(10, Number(estimatedMinutes) || 30),
      actualMinutes: 0,
      priority,
      status: 'pending',
      reason: reason.trim() || undefined,
      createdBy: 'user',
    });
    setTitle('');
    setReason('');
  };

  return (
    <div className="space-y-5" data-testid="study-planner-panel">
      {/* Missed-Task Recovery Banner (Constructive, Capacity-Aware, Never Auto-Completed) */}
      {recoveryProposals.length > 0 && (
        <section
          data-testid="missed-task-recovery-banner"
          className="kyros-panel-elevated p-4 border border-amber-400/35 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#F3F7FC]">
                  {recoveryProposals.length} unfinished task{recoveryProposals.length === 1 ? '' : 's'} from earlier days
                </div>
                <p className="text-xs text-[#91A3B8] mt-0.5">
                  Unfinished tasks are never silently marked done. Spread them realistically across upcoming study windows.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Reschedule mode"
                value={study.profile.rescheduleMode}
                onChange={(e) => onUpdateProfile({ rescheduleMode: e.target.value as RescheduleMode })}
                className="min-h-[38px] px-2.5 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
              >
                <option value="recommend">Mode: Recommend</option>
                <option value="adaptive">Mode: Adaptive Auto</option>
                <option value="manual">Mode: Manual Only</option>
              </select>
              {study.profile.rescheduleMode !== 'manual' && (
                <button
                  type="button"
                  onClick={() => onApplyMissedRecovery(recoveryProposals)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 text-[#07111F] text-xs font-semibold hover:brightness-110 cursor-pointer"
                >
                  Apply Realistic Reschedule
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            {recoveryProposals.slice(0, 4).map((p) => (
              <div
                key={p.taskId}
                className="px-3 py-2 rounded-xl bg-[#07111F]/80 border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[#F3F7FC]">{p.taskTitle}</span>
                  <span className="text-[#91A3B8] ml-2">({p.estimatedMinutes}m)</span>
                  <div className="text-[11px] text-[#91A3B8]">{p.reason}</div>
                </div>
                <span className="font-mono-tabular text-[11px] text-amber-200 shrink-0">
                  {p.fromDate} → {p.toDate}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Adaptive Plan Controls */}
      <section className="kyros-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#07111F] border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode('today')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === 'today' ? 'bg-[#20C8F5]/20 text-[#20C8F5]' : 'text-[#91A3B8]'
              }`}
            >
              Day View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === 'week' ? 'bg-[#20C8F5]/20 text-[#20C8F5]' : 'text-[#91A3B8]'
              }`}
            >
              7-Day Schedule
            </button>
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAdaptivePlan}
            data-testid="generate-adaptive-plan-btn"
            className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold hover:brightness-110 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Generate Adaptive Plan</span>
          </button>
          <button
            type="button"
            onClick={onAskCoachPlan}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#12243A] border border-slate-700 text-xs font-medium text-[#F3F7FC] hover:border-[#20C8F5]/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#987BFF]" />
            <span>Ask AI Coach</span>
          </button>
        </div>
      </section>

      {planFeedback && (
        <div className="kyros-panel p-3.5 border border-[#20C8F5]/30 text-xs space-y-1">
          <div className="font-medium text-[#20C8F5]">
            {planFeedback.addedCount > 0
              ? `Added ${planFeedback.addedCount} realistic task(s) for ${selectedDate} within your study capacity.`
              : `No additional tasks added for ${selectedDate} (capacity full or syllabus empty).`}
          </div>
          {planFeedback.warnings.map((w, idx) => (
            <div key={idx} className="text-[#91A3B8]">
              • {w}
            </div>
          ))}
        </div>
      )}

      {/* Quick 7-Day Selector Pills */}
      {viewMode === 'today' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {weekDates.map((d) => {
            const count = study.tasks.filter((t) => t.date === d).length;
            const active = selectedDate === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-mono-tabular shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                    : 'bg-[#0D1B2D] border-slate-800 text-[#91A3B8] hover:text-white'
                }`}
              >
                <div>{d === todayIso ? 'Today' : d.slice(5)}</div>
                <div className="text-[10px] opacity-75">{count} tasks</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Task List */}
      <section className="space-y-2.5">
        {displayedTasks.length === 0 ? (
          <div className="kyros-panel p-6 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-[#91A3B8] mx-auto" />
            <div className="text-sm font-medium text-[#F3F7FC]">No study tasks planned for this period</div>
            <p className="text-xs text-[#91A3B8]">
              Use &quot;Generate Adaptive Plan&quot; or add a custom task below.
            </p>
          </div>
        ) : (
          displayedTasks.map((task) => {
            const subject = study.subjects.find((s) => s.id === task.subjectId);
            const done = task.status === 'completed';
            return (
              <div
                key={task.id}
                className={`kyros-panel p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  done ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={done ? 'Mark task incomplete' : 'Mark task complete'}
                    className="mt-0.5 text-[#20C8F5] hover:scale-105 transition-transform cursor-pointer shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#91A3B8]" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium ${
                        done ? 'line-through text-[#91A3B8]' : 'text-[#F3F7FC]'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#91A3B8]">
                      <span>{subject?.name || 'General'}</span>
                      <span>·</span>
                      <span>{task.category}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">
                        Planned {task.estimatedMinutes}m
                        {task.actualMinutes > 0 ? ` · Focused ${task.actualMinutes}m` : ''}
                      </span>
                      {task.scheduledStart && task.scheduledEnd && (
                        <>
                          <span>·</span>
                          <span className="font-mono-tabular text-[#20C8F5]">
                            {task.scheduledStart}–{task.scheduledEnd}
                          </span>
                        </>
                      )}
                      {viewMode === 'week' && (
                        <>
                          <span>·</span>
                          <span className="font-mono-tabular">{task.date}</span>
                        </>
                      )}
                    </div>
                    {task.reason && (
                      <div className="mt-1 text-[11px] text-cyan-200/80">
                        Why: {task.reason}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!done && (
                    <button
                      type="button"
                      onClick={() => onStartFocusTask(task.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#20C8F5]/15 border border-[#20C8F5]/35 text-xs font-medium text-[#20C8F5] hover:bg-[#20C8F5]/25 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Focus</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRescheduleTask(task.id, addDaysIso(task.date, 1))}
                    title="Move to next day"
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#91A3B8] hover:text-white cursor-pointer"
                  >
                    +1d
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="min-h-[38px] min-w-[38px] rounded-xl text-[#91A3B8] hover:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Manual Add Task Form */}
      <form onSubmit={handleManualAdd} className="kyros-panel p-4 space-y-3">
        <div className="text-sm font-semibold text-[#F3F7FC]">Add Study Task</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title (e.g., Practice Quadratic Equations Ex 4.3)"
            required
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-sm text-[#F3F7FC] focus:outline-none focus:border-[#20C8F5]"
          />
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            {study.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as StudyTaskCategory)}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            {TASK_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={10}
            max={240}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
            aria-label="Planned duration in minutes"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as PriorityLevel)}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="High">High Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="Low">Low Priority</option>
          </select>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional note / reason"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold hover:brightness-110 cursor-pointer"
          >
            Add Task
          </button>
        </div>
      </form>
    </div>
  );
};
