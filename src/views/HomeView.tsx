import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  HardDrive,
  ListChecks,
  MessageSquare,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { KyrosCoreOrb, getCoreStateLabel } from '../components/KyrosCoreOrb';
import { ProgressRing } from '../components/ProgressRing';
import {
  getDueRevisions,
  getNextRecommendedTask,
  getTodayIso,
  getTodayStudySummary,
  getUpcomingExams,
} from '../core/studyLogic';
import { formatBytes, type BrowserTelemetrySnapshot } from '../core/deviceCapabilities';
import type {
  ActiveOperation,
  ApprovalRequest,
  HermesStatus,
  KyrosCoreState,
  MoreSubView,
  PrimaryNavTab,
  ProviderSettings,
  StudyState,
  StudySubTab,
  SystemMetricsSnapshot,
  TaskHistoryEntry,
} from '../types/kyros';

interface HomeViewProps {
  coreState: KyrosCoreState;
  study: StudyState;
  providers: ProviderSettings;
  geminiConfigured: boolean;
  hermesStatus: HermesStatus;
  activeOps: ActiveOperation[];
  pendingApprovals: ApprovalRequest[];
  history: TaskHistoryEntry[];
  hostMetrics: SystemMetricsSnapshot | null;
  browserTelemetry: BrowserTelemetrySnapshot | null;
  onNavigate: (tab: PrimaryNavTab, sub?: StudySubTab | MoreSubView) => void;
  onStartFocusTask: (taskId?: string) => void;
  onRunCommand: (commandText: string) => void;
  onOpenVoice: () => void;
  onReviewApproval: (req: ApprovalRequest) => void;
}

function getLocalGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  coreState,
  study,
  providers,
  geminiConfigured,
  hermesStatus,
  activeOps,
  pendingApprovals,
  history,
  hostMetrics,
  browserTelemetry,
  onNavigate,
  onStartFocusTask,
  onRunCommand,
  onOpenVoice,
  onReviewApproval,
}) => {
  const todayIso = getTodayIso();
  const todaySummary = getTodayStudySummary(study, todayIso);
  const nextTask = getNextRecommendedTask(study, todayIso);
  const upcomingExams = getUpcomingExams(study.exams, todayIso);
  const nextExam = upcomingExams[0] || null;
  const dueRevisions = getDueRevisions(study.chapters, todayIso);
  const upcomingReminders = study.tasks
    .filter((t) => t.status !== 'completed' && t.reminderTime)
    .slice(0, 3);

  const greeting = getLocalGreeting();
  const doneHrs = (todaySummary.doneMinutes / 60).toFixed(1);
  const targetHrs = (todaySummary.targetMinutes / 60).toFixed(1);

  const activeProviderLabel =
    providers.activeProvider === 'gemini'
      ? geminiConfigured
        ? `Gemini · ${providers.geminiModel.replace('gemini-', '')}`
        : 'Gemini · Secret Needed'
      : providers.activeProvider === 'ollama'
        ? `Ollama · ${providers.ollamaModel}`
        : `OpenAI · ${providers.openaiModel}`;

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {greeting}, {study.profile.studentName}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            All local systems are operational.{' '}
            {todaySummary.pendingCount > 0
              ? `I've identified ${todaySummary.pendingCount} pending study ${todaySummary.pendingCount === 1 ? 'task' : 'tasks'} today.`
              : 'Today’s study queue is clear.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRunCommand('Morning briefing')}
            className="min-h-[40px] px-3.5 rounded-xl kyros-panel text-xs font-medium text-cyan-200 hover:border-cyan-400/50 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Run Briefing</span>
          </button>
        </div>
      </section>

      {/* Hero Split: KYROS Core Status + Today's Study Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 kyros-panel rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-5">
          <KyrosCoreOrb
            state={coreState}
            size="lg"
            onClick={onOpenVoice}
            ariaLabel="Activate KYROS Voice Core"
          />
          <div className="flex-1 min-w-0 w-full space-y-3 text-center sm:text-left">
            <div>
              <div className="text-xs text-slate-400">KYROS Core</div>
              <div className="font-display text-lg font-semibold text-white">
                {getCoreStateLabel(coreState)}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800/80 text-left">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">AI Provider</div>
                <div className="text-xs font-medium text-cyan-200 truncate">{activeProviderLabel}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">Hermes Bridge</div>
                <div
                  className={`text-xs font-medium ${
                    hermesStatus.connected ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {hermesStatus.connected
                    ? `Connected (${hermesStatus.latencyMs}ms)`
                    : hermesStatus.status === 'unconfigured'
                      ? 'Optional · Standby'
                      : 'Offline'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-400 pt-1">
              <span>Active tasks: <strong className="text-slate-100 font-mono-tabular">{activeOps.length}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Pending approvals: <strong className="text-slate-100 font-mono-tabular">{pendingApprovals.length}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Revisions due: <strong className="text-cyan-300 font-mono-tabular">{dueRevisions.length}</strong></span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 kyros-panel rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="text-xs text-slate-400">Today’s Study Progress</div>
            <div className="font-display text-xl font-semibold text-white">
              {doneHrs} / {targetHrs} hrs
            </div>
            <p className="text-xs text-slate-400">
              {todaySummary.completedCount} completed · {todaySummary.pendingCount} pending
            </p>
            <button
              type="button"
              onClick={() => onNavigate('study', 'overview')}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
            >
              <span>Open Study Manager</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <ProgressRing
            percent={todaySummary.goalPercent}
            size={108}
            strokeWidth={9}
            sublabel="Goal"
            accent="cyan"
          />
        </div>
      </section>

      {/* Pending Approval Alert (only visible when real T2 approvals await user action) */}
      {pendingApprovals.length > 0 && (
        <section className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-sm font-medium text-amber-100">
                {pendingApprovals.length} action awaiting explicit approval
              </div>
              <div className="text-xs text-amber-200/80">{pendingApprovals[0].title}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onReviewApproval(pendingApprovals[0])}
            className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
          >
            Review Action
          </button>
        </section>
      )}

      {/* 4-Column Real System & Task Telemetry Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('study', 'planner')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/35 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs">Pending Tasks</span>
            <ListChecks className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {todaySummary.pendingCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {todaySummary.completedCount} done today
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('more', 'monitor')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/35 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs">Host CPU</span>
            <Cpu className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {hostMetrics ? `${hostMetrics.cpu.usagePercent}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {hostMetrics ? `${hostMetrics.cpu.cores} cores · live OS` : 'Connecting telemetry'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('more', 'monitor')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/35 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs">Host RAM</span>
            <Activity className="w-4 h-4 text-violet-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {hostMetrics ? `${hostMetrics.ram.usagePercent}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {hostMetrics
              ? `${formatBytes(hostMetrics.ram.usedBytes)} / ${formatBytes(hostMetrics.ram.totalBytes)}`
              : 'Waiting for OS data'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('files')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/35 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs">Workspace Storage</span>
            <HardDrive className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {browserTelemetry?.storageUsedBytes !== null && browserTelemetry?.storageUsedBytes !== undefined
              ? formatBytes(browserTelemetry.storageUsedBytes)
              : 'Local'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {browserTelemetry?.batteryLevelPercent !== null && browserTelemetry?.batteryLevelPercent !== undefined
              ? `Battery ${browserTelemetry.batteryLevelPercent}%`
              : browserTelemetry?.storageQuotaBytes
                ? `of ${formatBytes(browserTelemetry.storageQuotaBytes)}`
                : 'Browser IndexedDB'}
          </div>
        </button>
      </section>

      {/* Next Study Task + Upcoming Exam Countdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 kyros-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-cyan-300 font-medium">Next Study Task</div>
              <h2 className="font-display text-lg font-semibold text-white mt-1">
                {nextTask ? nextTask.title : 'All scheduled tasks completed'}
              </h2>
              {nextTask ? (
                <p className="text-xs text-slate-400 mt-1">
                  {study.subjects.find((s) => s.id === nextTask.subjectId)?.name || 'Study'} · {nextTask.category} ·{' '}
                  <span className="font-mono-tabular">{nextTask.estimatedMinutes} min</span> · {nextTask.priority} priority
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-1">
                  Add a new task in Study Planner or launch a Focus Room session.
                </p>
              )}
            </div>
            <BookOpen className="w-5 h-5 text-cyan-400 shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartFocusTask(nextTask?.id)}
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Now</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('study', 'revision')}
              className="min-h-[42px] px-4 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs font-medium text-slate-200 hover:border-cyan-400/40 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              <span>Revision Queue ({dueRevisions.length})</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 kyros-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-violet-300 font-medium">Upcoming Exam</div>
              <h2 className="font-display text-lg font-semibold text-white mt-1">
                {nextExam ? nextExam.name : 'No exams scheduled'}
              </h2>
              {nextExam ? (
                <p className="text-xs text-slate-400 mt-1 font-mono-tabular">
                  {nextExam.date} · {nextExam.daysRemaining} {nextExam.daysRemaining === 1 ? 'day' : 'days'} remaining
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-1">Track exam milestones in Exam Countdown.</p>
              )}
            </div>
            <Calendar className="w-5 h-5 text-violet-400 shrink-0" />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">
              {upcomingExams.length} upcoming {upcomingExams.length === 1 ? 'exam' : 'exams'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('study', 'exams')}
              className="text-xs font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Manage Exams</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Quick Actions + Recent Activities & Reminders */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 kyros-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-white">Recent Activities</h2>
            <button
              type="button"
              onClick={() => onNavigate('terminal')}
              className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No activity logged yet.</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {history.slice(0, 5).map((entry) => (
                <li key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        entry.status === 'error'
                          ? 'text-rose-400'
                          : entry.status === 'denied'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm text-slate-100 truncate">{entry.title}</div>
                      <div className="text-xs text-slate-400 truncate">{entry.detail}</div>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 font-mono-tabular whitespace-nowrap shrink-0">
                    {formatRelativeTime(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5 kyros-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white mb-3">Upcoming Reminders & Quick Actions</h2>
            {upcomingReminders.length > 0 ? (
              <ul className="space-y-2 mb-4">
                {upcomingReminders.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-800/70"
                  >
                    <span className="text-slate-200 truncate">{task.title}</span>
                    <span className="inline-flex items-center gap-1 text-cyan-300 font-mono-tabular shrink-0">
                      <Clock className="w-3 h-3" />
                      {task.reminderTime}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 mb-4">No timed reminders set for today.</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="min-h-[42px] px-3 rounded-xl bg-slate-900/90 border border-slate-700/70 hover:border-cyan-400/45 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-cyan-400" />
              <span>AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('study', 'coach')}
              className="min-h-[42px] px-3 rounded-xl bg-slate-900/90 border border-slate-700/70 hover:border-violet-400/45 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-violet-400" />
              <span>Study Coach</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
