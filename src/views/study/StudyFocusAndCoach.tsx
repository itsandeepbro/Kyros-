import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { MarkdownRenderer } from '../../components/MarkdownRenderer';
import {
  aggregateDigitalHabits,
  CATEGORY_LABELS,
  isAndroidUsageStatsPlatformSupported,
} from '../../core/digitalHabits';
import {
  buildStudyCoachContext,
  getActiveTimerFocusedMs,
  getActiveTimerPausedMs,
  getTodayIso,
} from '../../core/studyLogic';
import type {
  ActiveStudyTimerState,
  AppUsageCategory,
  DigitalHabitsState,
  StudySessionType,
  StudyState,
} from '../../types/kyros';

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================
// 1. PERSISTENT STUDY SESSION TIMER PANEL
// ============================================================

export interface StudyFocusPanelProps {
  study: StudyState;
  nowMs: number;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onCancel: () => void;
  onUpdateTimerMeta: (
    patch: Partial<
      Pick<
        ActiveStudyTimerState,
        'mode' | 'sessionType' | 'plannedMinutes' | 'selectedTaskId' | 'subjectId' | 'chapterId' | 'notes'
      >
    >,
  ) => void;
}

const SESSION_TYPES: Array<{ id: StudySessionType; label: string }> = [
  { id: 'learning', label: 'Learning' },
  { id: 'practice', label: 'Practice' },
  { id: 'revision', label: 'Revision' },
  { id: 'test', label: 'Test' },
  { id: 'other', label: 'Other' },
];

export const StudyFocusPanel: React.FC<StudyFocusPanelProps> = ({
  study,
  nowMs,
  onStart,
  onPause,
  onResume,
  onFinish,
  onCancel,
  onUpdateTimerMeta,
}) => {
  const timer = study.activeTimer;
  const focusedMs = getActiveTimerFocusedMs(timer, nowMs);
  const pausedMs = getActiveTimerPausedMs(timer, nowMs);
  const plannedMs = Math.max(1, timer.plannedMinutes) * 60_000;
  const remainingMs = Math.max(0, plannedMs - focusedMs);
  const progressPct = Math.min(100, Math.round((focusedMs / plannedMs) * 100));

  const subjectChapters = useMemo(
    () =>
      timer.subjectId
        ? study.chapters.filter((c) => c.subjectId === timer.subjectId)
        : study.chapters,
    [study.chapters, timer.subjectId],
  );

  const pendingTasks = useMemo(
    () => study.tasks.filter((t) => t.status !== 'completed'),
    [study.tasks],
  );

  return (
    <div className="space-y-5" data-testid="study-focus-panel">
      {/* Main Timer Card */}
      <section className="kyros-panel-elevated p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#20C8F5]" />
            <div>
              <h2 className="text-base font-semibold text-[#F3F7FC]">Study Session Timer</h2>
              <p className="text-xs text-[#91A3B8]">
                Persists across reload · Paused time is tracked separately and never counted as focus.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-[#07111F] border border-slate-800 p-1">
            {(['focus', 'break'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={timer.status !== 'idle'}
                onClick={() =>
                  onUpdateTimerMeta({
                    mode: m,
                    plannedMinutes: m === 'break' ? study.profile.breakMinutes || 10 : study.profile.preferredSessionMinutes || 45,
                  })
                }
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer disabled:opacity-50 ${
                  timer.mode === m ? 'bg-[#20C8F5]/20 text-[#20C8F5]' : 'text-[#91A3B8]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Clock Display */}
        <div className="text-center py-4 space-y-2">
          <div
            data-testid="study-timer-clock"
            className="font-mono-tabular text-5xl sm:text-6xl font-bold tracking-tight text-[#F3F7FC]"
          >
            {timer.status === 'idle' ? formatClock(plannedMs) : formatClock(focusedMs)}
          </div>
          <div className="text-xs text-[#91A3B8] font-mono-tabular">
            {timer.status === 'idle'
              ? `Planned: ${timer.plannedMinutes}m`
              : `Verified Focused · Remaining to target: ${formatClock(remainingMs)} · Paused: ${formatClock(pausedMs)} · Interruptions: ${timer.interruptions}`}
          </div>
          <div className="max-w-md mx-auto h-2 rounded-full bg-[#07111F] overflow-hidden border border-slate-800">
            <div
              className="h-full bg-[#20C8F5] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Presets (editable when idle) */}
        {timer.status === 'idle' && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {[25, 40, 45, 60].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => onUpdateTimerMeta({ plannedMinutes: mins, mode: 'focus' })}
                className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-mono-tabular cursor-pointer ${
                  timer.plannedMinutes === mins && timer.mode === 'focus'
                    ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                    : 'bg-[#07111F] border-slate-800 text-[#91A3B8]'
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>
        )}

        {/* Timer Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {timer.status === 'idle' && (
            <button
              type="button"
              onClick={onStart}
              data-testid="timer-start-btn"
              className="min-h-[46px] px-6 rounded-xl bg-[#20C8F5] text-[#07111F] text-sm font-semibold hover:brightness-110 inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Session</span>
            </button>
          )}
          {timer.status === 'running' && (
            <button
              type="button"
              onClick={onPause}
              data-testid="timer-pause-btn"
              className="min-h-[46px] px-5 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Pause</span>
            </button>
          )}
          {timer.status === 'paused' && (
            <button
              type="button"
              onClick={onResume}
              data-testid="timer-resume-btn"
              className="min-h-[46px] px-5 rounded-xl bg-[#20C8F5] text-[#07111F] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume</span>
            </button>
          )}
          {timer.status !== 'idle' && (
            <>
              <button
                type="button"
                onClick={onFinish}
                data-testid="timer-finish-btn"
                className="min-h-[46px] px-5 rounded-xl bg-emerald-500 text-[#07111F] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Finish &amp; Log</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                data-testid="timer-cancel-btn"
                className="min-h-[46px] px-4 rounded-xl bg-[#0D1B2D] border border-slate-700 text-xs text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </>
          )}
        </div>

        {/* Session Context Linking */}
        <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={timer.sessionType}
            onChange={(e) => onUpdateTimerMeta({ sessionType: e.target.value as StudySessionType })}
            aria-label="Session type"
            className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            {SESSION_TYPES.map((st) => (
              <option key={st.id} value={st.id}>
                Type: {st.label}
              </option>
            ))}
          </select>

          <select
            value={timer.subjectId}
            onChange={(e) => onUpdateTimerMeta({ subjectId: e.target.value, chapterId: '' })}
            aria-label="Link subject"
            className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="">Link Subject (optional)</option>
            {study.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={timer.chapterId}
            onChange={(e) => onUpdateTimerMeta({ chapterId: e.target.value })}
            aria-label="Link chapter"
            className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="">Link Chapter (optional)</option>
            {subjectChapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={timer.selectedTaskId}
            onChange={(e) => {
              const task = pendingTasks.find((t) => t.id === e.target.value);
              onUpdateTimerMeta({
                selectedTaskId: e.target.value,
                subjectId: task?.subjectId || timer.subjectId,
                chapterId: task?.chapterId || timer.chapterId,
                plannedMinutes: task?.estimatedMinutes || timer.plannedMinutes,
              });
            }}
            aria-label="Link planned task"
            className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="">Link Planned Task (optional)</option>
            {pendingTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.estimatedMinutes}m)
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={timer.notes}
          onChange={(e) => onUpdateTimerMeta({ notes: e.target.value })}
          placeholder="Session notes (what did you cover or finish?)"
          className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
        />
      </section>

      {/* Verified Session History (Inside Study Area — Replaces Old Activity Log) */}
      <section className="kyros-panel p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
            <Clock className="w-4 h-4 text-[#20C8F5]" />
            <span>Study Session History ({study.focusSessions.length})</span>
          </div>
          <span className="text-[11px] text-[#91A3B8]">Verified actual duration</span>
        </div>

        {study.focusSessions.length === 0 ? (
          <div className="text-xs text-[#91A3B8] py-3">
            No sessions recorded yet. Sessions longer than 15 seconds are logged here when you tap &quot;Finish &amp; Log&quot;.
          </div>
        ) : (
          <div className="space-y-2">
            {study.focusSessions.slice(0, 15).map((s) => {
              const sub = study.subjects.find((item) => item.id === s.subjectId);
              return (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-[#07111F] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#F3F7FC]">{s.taskTitle}</div>
                    <div className="text-[11px] text-[#91A3B8] mt-0.5">
                      {sub?.name || 'General'} · {s.sessionType || 'learning'}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-[#20C8F5] font-semibold">
                      {s.durationMinutes}m focused
                      {s.plannedMinutes ? ` / ${s.plannedMinutes}m planned` : ''}
                    </div>
                    <div className="text-[11px] text-[#91A3B8]">
                      {s.pausedMinutes ? `${s.pausedMinutes}m paused · ` : ''}
                      {new Date(s.completedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

// ============================================================
// 2. DIGITAL HABITS & FOCUS INTELLIGENCE PANEL
// ============================================================

export interface StudyDigitalHabitsPanelProps {
  digitalHabits: DigitalHabitsState;
  isGeneratingReport: boolean;
  onCheckAndSync: () => void;
  onOpenAndroidSettings: () => void;
  onUpdateDigitalHabits: (patch: Partial<DigitalHabitsState>) => void;
  onSetAppCategory: (packageName: string, category: AppUsageCategory) => void;
  onClearUsageData: () => void;
  onGenerateAiReport: () => void;
}

export const StudyDigitalHabitsPanel: React.FC<StudyDigitalHabitsPanelProps> = ({
  digitalHabits,
  isGeneratingReport,
  onCheckAndSync,
  onOpenAndroidSettings,
  onUpdateDigitalHabits,
  onSetAppCategory,
  onClearUsageData,
  onGenerateAiReport,
}) => {
  const nativeSupported = isAndroidUsageStatsPlatformSupported();
  const aggregated = useMemo(() => aggregateDigitalHabits(digitalHabits), [digitalHabits]);
  const latestReport = digitalHabits.aiReports[0];

  const statusBadge =
    digitalHabits.permissionStatus === 'granted'
      ? { label: 'Android Usage Access Granted', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35' }
      : digitalHabits.permissionStatus === 'denied'
        ? { label: 'Permission Denied', cls: 'bg-amber-500/15 text-amber-200 border-amber-400/35' }
        : {
            label: nativeSupported ? 'Permission Not Checked' : 'Android APK Required (Web Unsupported)',
            cls: 'bg-slate-800/80 text-[#91A3B8] border-slate-700',
          };

  return (
    <div className="space-y-5" data-testid="study-digital-habits-panel">
      {/* Truthful Platform & Permission Header */}
      <section className="kyros-panel-elevated p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#20C8F5]/15 border border-[#20C8F5]/30 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#20C8F5]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F3F7FC]">Digital Habits &amp; Focus Intelligence</h2>
              <p className="text-xs text-[#91A3B8] mt-0.5 leading-relaxed">
                Uses official Android <code className="font-mono-tabular text-[#20C8F5]">UsageStatsManager</code> (PACKAGE_USAGE_STATS) to measure foreground app duration and study-window overlap locally.
              </p>
            </div>
          </div>
          <span className={`px-3 py-1 rounded-xl border text-xs font-medium shrink-0 ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>

        {/* Truthful Capability Notice */}
        <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800 text-xs text-[#91A3B8] space-y-1">
          <div className="font-medium text-[#F3F7FC] flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#20C8F5]" />
            <span>Privacy &amp; Accuracy Guarantees</span>
          </div>
          <p>
            KYROS never reads messages, DMs, notifications, passwords, or video content. Time spent in YouTube or a browser cannot automatically distinguish study lectures from entertainment without your note.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCheckAndSync}
            className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{nativeSupported ? 'Check Permission & Sync' : 'Check Platform Status'}</span>
          </button>

          {nativeSupported && (
            <button
              type="button"
              onClick={onOpenAndroidSettings}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#12243A] border border-slate-700 text-xs font-medium text-[#F3F7FC] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#20C8F5]" />
              <span>Open Android Usage Access Settings</span>
            </button>
          )}

          {digitalHabits.dailySummaries.length > 0 && (
            <button
              type="button"
              onClick={onClearUsageData}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0D1B2D] border border-slate-700 text-xs text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Usage Data</span>
            </button>
          )}
        </div>

        {/* Controls: Enable Tracking, Share with AI, Range */}
        <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#07111F] border border-slate-800 cursor-pointer">
            <span className="text-[#F3F7FC]">Enable Usage Sync</span>
            <input
              type="checkbox"
              checked={digitalHabits.enabled}
              onChange={(e) => onUpdateDigitalHabits({ enabled: e.target.checked })}
              className="accent-[#20C8F5]"
            />
          </label>

          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#07111F] border border-slate-800 cursor-pointer">
            <span className="text-[#F3F7FC]">Share Summary with AI</span>
            <input
              type="checkbox"
              checked={digitalHabits.shareWithAi}
              onChange={(e) => onUpdateDigitalHabits({ shareWithAi: e.target.checked })}
              className="accent-[#20C8F5]"
            />
          </label>

          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#07111F] border border-slate-800">
            <span className="text-[#91A3B8]">Range</span>
            <select
              value={digitalHabits.dateRangeDays}
              onChange={(e) => onUpdateDigitalHabits({ dateRangeDays: Number(e.target.value) })}
              className="bg-[#0D1B2D] border border-slate-700 rounded-lg px-2 py-1 text-xs text-[#F3F7FC]"
            >
              <option value={1}>Today (1d)</option>
              <option value={7}>Last 7 days</option>
              <option value={14}>Last 14 days</option>
            </select>
          </div>
        </div>
      </section>

      {/* Honest Empty State vs Measured Data */}
      {!aggregated.hasData ? (
        <section className="kyros-panel p-6 text-center space-y-2">
          <Info className="w-6 h-6 text-[#91A3B8] mx-auto" />
          <div className="text-sm font-semibold text-[#F3F7FC]">No usage data available</div>
          <p className="text-xs text-[#91A3B8] max-w-lg mx-auto leading-relaxed">
            {nativeSupported
              ? 'Grant Usage Access to KYROS in Android Settings, enable Usage Sync above, and tap "Check Permission & Sync" to measure real app durations.'
              : 'Standard web browsers do not expose Android UsageStatsManager. Build and install the KYROS Android APK (`npm run build:apk`) to enable legitimate Usage Access tracking.'}
          </p>
        </section>
      ) : (
        <>
          {/* Measured Facts */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="kyros-panel p-4">
              <div className="text-[11px] font-mono-tabular uppercase text-[#91A3B8]">Total Foreground</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
                {aggregated.totalForegroundMinutes}m
              </div>
              <div className="text-[11px] text-[#91A3B8]">Across {aggregated.daysCovered} day(s)</div>
            </div>
            <div className="kyros-panel p-4">
              <div className="text-[11px] font-mono-tabular uppercase text-[#91A3B8]">Study-Window Overlap</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-300">
                {aggregated.totalStudyWindowOverlapMinutes}m
              </div>
              <div className="text-[11px] text-[#91A3B8]">Foreground usage during study slots</div>
            </div>
            <div className="kyros-panel p-4">
              <div className="text-[11px] font-mono-tabular uppercase text-[#91A3B8]">Last Synced</div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#20C8F5]">
                {digitalHabits.lastSyncedAt
                  ? new Date(digitalHabits.lastSyncedAt).toLocaleString()
                  : 'Never'}
              </div>
            </div>
          </section>

          {/* Editable App Category List */}
          <section className="kyros-panel p-4 space-y-3">
            <div className="text-sm font-semibold text-[#F3F7FC]">Measured Apps &amp; Editable Categories</div>
            <div className="space-y-2">
              {aggregated.topApps.map((app) => (
                <div
                  key={app.packageName}
                  className="p-3 rounded-xl bg-[#07111F] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#F3F7FC]">{app.appName}</div>
                    <div className="text-[11px] text-[#91A3B8] font-mono-tabular">
                      {app.minutes}m total · {app.studyWindowOverlapMinutes}m during study windows
                    </div>
                  </div>
                  <select
                    value={app.category}
                    onChange={(e) => onSetAppCategory(app.packageName, e.target.value as AppUsageCategory)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#0D1B2D] border border-slate-700 text-xs text-[#F3F7FC]"
                  >
                    {(Object.keys(CATEGORY_LABELS) as AppUsageCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>

          {/* Optional AI Focus Report via Existing AI Gateway */}
          <section className="kyros-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#F3F7FC]">AI Digital Habits Report</div>
                <div className="text-xs text-[#91A3B8]">
                  Uses your single configured KYROS AI Gateway. Requires &quot;Share Summary with AI&quot; enabled.
                </div>
              </div>
              <button
                type="button"
                disabled={!digitalHabits.shareWithAi || isGeneratingReport}
                onClick={onGenerateAiReport}
                className="min-h-[40px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGeneratingReport ? 'Generating...' : 'Generate Focus Report'}</span>
              </button>
            </div>
            {latestReport && (
              <div className="p-3.5 rounded-xl bg-[#07111F] border border-slate-800">
                <div className="text-[11px] font-mono-tabular text-[#91A3B8] mb-2">
                  Generated {new Date(latestReport.createdAt).toLocaleString()} · {latestReport.model}
                </div>
                <MarkdownRenderer content={latestReport.markdown} />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

// ============================================================
// 3. STUDY AI COACH PANEL
// ============================================================

export interface StudyCoachPanelProps {
  study: StudyState;
  digitalHabits: DigitalHabitsState;
  onTogglePermission: (allowed: boolean) => void;
  onLaunchCoachPrompt: (prompt: string) => void;
}

export const StudyCoachPanel: React.FC<StudyCoachPanelProps> = ({
  study,
  digitalHabits,
  onTogglePermission,
  onLaunchCoachPrompt,
}) => {
  const todayIso = getTodayIso();
  const contextPreview = useMemo(
    () => buildStudyCoachContext(study, todayIso, digitalHabits, 'study briefing progress'),
    [study, todayIso, digitalHabits],
  );

  const prompts = [
    'What should I study right now based on my overdue revisions and exam dates?',
    'Build a realistic evening study schedule for my Class 10 Pre-Board prep.',
    'Review my recorded tests and weak topics — suggest a 3-day improvement plan.',
    'Explain how to master Trigonometry identities with step-by-step LaTeX examples.',
  ];

  return (
    <div className="space-y-5" data-testid="study-coach-panel">
      <section className="kyros-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F3F7FC]">KYROS Study Coach (Connected to Main Chat)</h2>
          <p className="text-xs text-[#91A3B8] mt-0.5">
            Uses your existing KYROS AI Gateway &amp; main Chat screen with verified local study facts. No separate chatbot.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#F3F7FC] cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={study.profile.aiCoachPermission}
            onChange={(e) => onTogglePermission(e.target.checked)}
            className="accent-[#20C8F5]"
          />
          <span>Allow AI Study Context</span>
        </label>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onLaunchCoachPrompt(prompt)}
            className="kyros-panel p-4 text-left hover:border-[#20C8F5]/50 transition-colors cursor-pointer space-y-1.5"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#20C8F5]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask in KYROS Chat</span>
            </div>
            <div className="text-xs text-[#F3F7FC] leading-relaxed">{prompt}</div>
          </button>
        ))}
      </section>

      <section className="kyros-panel p-4 space-y-2">
        <div className="text-xs font-semibold text-[#F3F7FC]">
          Transparent Context Shared with AI (Only on Study Queries)
        </div>
        <pre className="p-3 rounded-xl bg-[#07111F] border border-slate-800 text-[11px] font-mono-tabular text-[#91A3B8] whitespace-pre-wrap overflow-x-auto max-h-64">
          {contextPreview}
        </pre>
      </section>
    </div>
  );
};
