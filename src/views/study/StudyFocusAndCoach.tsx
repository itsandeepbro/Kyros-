import React, { useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ProgressRing } from '../../components/ProgressRing';
import { buildStudyCoachContext, getTodayIso } from '../../core/studyLogic';
import type { StudyState } from '../../types/kyros';

export interface FocusTimerState {
  running: boolean;
  mode: 'focus' | 'break';
  totalSeconds: number;
  remainingSeconds: number;
  selectedTaskId: string;
}

interface FocusRoomProps {
  study: StudyState;
  timer: FocusTimerState;
  onStartPause: () => void;
  onReset: () => void;
  onSetPreset: (minutes: number, mode: 'focus' | 'break') => void;
  onSelectTask: (taskId: string) => void;
  onCompleteSession: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudyFocusPanel: React.FC<FocusRoomProps> = ({
  study,
  timer,
  onStartPause,
  onReset,
  onSetPreset,
  onSelectTask,
  onCompleteSession,
}) => {
  const [ambientMode, setAmbientMode] = useState(false);

  const pendingTasks = study.tasks.filter((t) => t.status !== 'completed');
  const currentTask = study.tasks.find((t) => t.id === timer.selectedTaskId);
  const elapsedPct =
    timer.totalSeconds > 0
      ? Math.round(((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <section
        className={`rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center transition-colors ${
          ambientMode
            ? 'bg-gradient-to-b from-[#07142b] via-[#060b1d] to-[#040712] border border-cyan-400/30'
            : 'kyros-panel'
        }`}
      >
        <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-6">
          <div className="inline-flex items-center gap-1.5 text-xs text-cyan-300 font-medium">
            {timer.mode === 'focus' ? <Flame className="w-4 h-4" /> : <Coffee className="w-4 h-4" />}
            <span>{timer.mode === 'focus' ? 'Distraction-Free Study Session' : 'Recovery Break Timer'}</span>
          </div>
          <button
            type="button"
            onClick={() => setAmbientMode((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/70 text-xs text-slate-300 hover:text-cyan-200 cursor-pointer"
          >
            {ambientMode ? 'Standard Panel' : 'Ambient Focus Backdrop'}
          </button>
        </div>

        <ProgressRing
          percent={elapsedPct}
          size={190}
          strokeWidth={11}
          label={formatClock(timer.remainingSeconds)}
          sublabel={timer.running ? (timer.mode === 'focus' ? 'Focusing' : 'Break') : 'Ready'}
          accent={timer.mode === 'focus' ? 'cyan' : 'emerald'}
        />

        {/* Current Task Selector */}
        <div className="mt-6 w-full max-w-md text-left">
          <label htmlFor="focus-task-select" className="block text-[11px] text-slate-400 mb-1">
            Active Study Task
          </label>
          <select
            id="focus-task-select"
            value={timer.selectedTaskId}
            onChange={(e) => onSelectTask(e.target.value)}
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2.5 text-xs text-white"
          >
            <option value="">General Self-Study Session</option>
            {pendingTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.estimatedMinutes}m)
              </option>
            ))}
          </select>
          {currentTask && (
            <p className="text-[11px] text-slate-400 mt-1">
              Category: {currentTask.category} · Target: {currentTask.estimatedMinutes} min
            </p>
          )}
        </div>

        {/* Presets */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {[
            { label: '25m Focus', min: 25, mode: 'focus' as const },
            { label: '45m Deep', min: 45, mode: 'focus' as const },
            { label: '60m Exam', min: 60, mode: 'focus' as const },
            { label: '5m Break', min: 5, mode: 'break' as const },
            { label: '15m Break', min: 15, mode: 'break' as const },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSetPreset(p.min, p.mode)}
              className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700/70 text-xs text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Main Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartPause}
            className="min-h-[44px] px-7 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:brightness-110 cursor-pointer"
          >
            {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{timer.running ? 'Pause Session' : 'Start Session'}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onCompleteSession}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Complete & Log</span>
          </button>
        </div>
      </section>

      {/* Focus Session History */}
      <section className="kyros-panel rounded-2xl p-4">
        <h3 className="font-display text-sm font-semibold text-white mb-3">
          Session History ({study.focusSessions.length})
        </h3>
        {study.focusSessions.length === 0 ? (
          <p className="text-xs text-slate-400">No focus sessions completed yet.</p>
        ) : (
          <ul className="divide-y divide-slate-800/70 text-xs">
            {study.focusSessions.slice(0, 8).map((s) => (
              <li key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-100 font-medium">{s.taskTitle}</span>
                  <span className="text-slate-500 ml-2">({s.mode})</span>
                </div>
                <div className="font-mono-tabular text-cyan-300 shrink-0">
                  {s.durationMinutes} min · {new Date(s.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

// --- K. AI STUDY COACH ---
interface StudyCoachProps {
  study: StudyState;
  onTogglePermission: (allowed: boolean) => void;
  onLaunchCoachPrompt: (prompt: string) => void;
}

export const StudyCoachPanel: React.FC<StudyCoachProps> = ({
  study,
  onTogglePermission,
  onLaunchCoachPrompt,
}) => {
  const todayIso = getTodayIso();
  const contextPreview = buildStudyCoachContext(study, todayIso);

  const coachActions = [
    {
      title: 'Recommend Next Study Task',
      description: 'Prioritize based on today’s tasks, due revisions, and upcoming exam countdown.',
      prompt:
        'Based strictly on my saved study data, what single task should I study next and why? Keep the answer concise and actionable.',
    },
    {
      title: 'Generate Realistic Daily Plan',
      description: 'Create a balanced time-blocked schedule with breaks matching my daily target.',
      prompt:
        'Generate a realistic study schedule for the rest of today using only my pending tasks, weak chapters, and daily target. Include short breaks.',
    },
    {
      title: 'Analyze My Mistake Notebook',
      description: 'Identify recurring error patterns from my logged mistakes and suggest fixes.',
      prompt:
        'Analyze the mistakes currently saved in my Mistake Notebook and give me concrete strategies to avoid repeating them in exams.',
    },
    {
      title: 'Create 5 Practice Questions',
      description: 'Targeted questions on my lowest-confidence chapters.',
      prompt:
        'Create 5 exam-style practice questions targeting my weak chapters from saved syllabus data. Wait for my answers before revealing solutions.',
    },
    {
      title: 'Summarize Daily Progress',
      description: 'Honest summary of completed vs pending work and syllabus momentum.',
      prompt:
        'Summarize my study progress today honestly using my saved study data, highlighting one strength and one focus area.',
    },
    {
      title: 'Exam Preparation Strategy',
      description: 'Build a focused countdown revision roadmap for my nearest upcoming exam.',
      prompt:
        'Build a practical preparation roadmap for my nearest upcoming exam using my actual chapter completion and weak topics.',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Permission Control Banner */}
      <div className="kyros-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm font-semibold text-white">
              AI Study Coach Data Permission
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              When enabled, KYROS passes your saved subjects, chapters, tasks, mistakes, and exam dates to the selected AI provider. You remain in control of every plan.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={study.profile.aiCoachPermission}
          onClick={() => onTogglePermission(!study.profile.aiCoachPermission)}
          className={`min-h-[38px] px-4 rounded-xl border text-xs font-medium transition-colors cursor-pointer shrink-0 ${
            study.profile.aiCoachPermission
              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
              : 'bg-slate-900 border-slate-700 text-slate-400'
          }`}
        >
          {study.profile.aiCoachPermission ? 'Permission Granted' : 'Access Disabled'}
        </button>
      </div>

      {/* Coaching Workflows */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {coachActions.map((act) => (
          <button
            key={act.title}
            type="button"
            onClick={() => onLaunchCoachPrompt(act.prompt)}
            className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/45 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Study Coach</span>
              </div>
              <h3 className="font-display text-sm font-semibold text-white mt-1.5">{act.title}</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">{act.description}</p>
            </div>
            <span className="text-xs font-medium text-cyan-300">Run in AI Chat →</span>
          </button>
        ))}
      </div>

      {/* Transparent Live Context Snapshot */}
      <div className="kyros-panel rounded-2xl p-4">
        <div className="text-xs font-medium text-slate-300 mb-2">
          Verified Local Study Data Context (Transparent Preview)
        </div>
        <pre className="rounded-xl bg-slate-950/90 border border-slate-800/90 p-3 text-[11px] font-mono-tabular text-slate-300 whitespace-pre-wrap overflow-x-auto leading-relaxed">
          {contextPreview}
        </pre>
      </div>
    </div>
  );
};
