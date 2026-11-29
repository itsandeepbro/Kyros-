import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  HardDrive,
  ListChecks,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import { KyrosCoreOrb, getCoreStateBadge } from '../components/KyrosCoreOrb';
import { ProgressRing } from '../components/ProgressRing';
import { MODEL_PICKER_OPTIONS, type ModelQuickOption } from '../core/commandRouter';
import {
  getDueRevisions,
  getNextRecommendedTask,
  getTodayIso,
  getTodayStudySummary,
  getUpcomingExams,
} from '../core/studyLogic';
import { formatBytes, type BrowserTelemetrySnapshot } from '../core/deviceCapabilities';
import type { KyrosVoiceController } from '../hooks/useKyrosVoice';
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
  VoiceSettings,
} from '../types/kyros';

interface HomeViewProps {
  coreState: KyrosCoreState;
  study: StudyState;
  providers: ProviderSettings;
  voiceSettings: VoiceSettings;
  voice: KyrosVoiceController;
  accessibilityEnabled: boolean;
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
  onSelectModel: (option: ModelQuickOption) => void;
  onToggleWakeWord: () => void;
  onTapToTalk: () => void;
  onStopSpeaking: () => void;
  onRequestAccessibility: () => void;
  onReviewApproval: (req: ApprovalRequest) => void;
}

const HUD_WAVE_HEIGHTS = [12, 22, 32, 18, 28, 36, 20, 30, 16, 24, 14];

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
  voiceSettings,
  voice,
  accessibilityEnabled,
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
  onSelectModel,
  onToggleWakeWord,
  onTapToTalk,
  onStopSpeaking,
  onRequestAccessibility,
  onReviewApproval,
}) => {
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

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

  const effectiveCoreState: KyrosCoreState = voice.listening
    ? 'listening'
    : voice.transcribing
      ? 'thinking'
      : coreState;

  const activeModelName =
    providers.activeProvider === 'gemini'
      ? providers.geminiModel
      : providers.activeProvider === 'ollama'
        ? providers.ollamaModel
        : providers.openaiModel;

  const stateBadgeStyle =
    effectiveCoreState === 'speaking'
      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
      : effectiveCoreState === 'thinking' || effectiveCoreState === 'approval'
        ? 'bg-amber-500/15 border-amber-400/45 text-amber-300'
        : effectiveCoreState === 'listening'
          ? 'bg-cyan-500/20 border-cyan-300/60 text-cyan-200'
          : effectiveCoreState === 'error'
            ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
            : 'bg-cyan-500/10 border-cyan-400/35 text-cyan-300';

  const waveActive = effectiveCoreState === 'listening' || effectiveCoreState === 'speaking';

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

      {/* Hero Split: JARVIS Voice Command HUD + Today's Study Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* JARVIS Voice Command HUD Card */}
        <div
          data-testid="jarvis-voice-hud"
          className="lg:col-span-7 kyros-obsidian-hud rounded-2xl p-5 flex flex-col gap-4 relative"
        >
          {/* Top Status Row: Dynamic State Badge + Active Model Pill + Accessibility Status Pill */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 relative">
            <span
              data-testid="hud-state-badge"
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-mono-tabular font-semibold tracking-wider whitespace-nowrap ${stateBadgeStyle}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  effectiveCoreState === 'speaking'
                    ? 'bg-emerald-400 animate-pulse'
                    : effectiveCoreState === 'thinking'
                      ? 'bg-amber-400 animate-pulse'
                      : effectiveCoreState === 'listening'
                        ? 'bg-cyan-300 animate-ping'
                        : 'bg-cyan-400'
                }`}
              />
              {voice.transcribing ? 'KYROS • TRANSCRIBING' : getCoreStateBadge(effectiveCoreState)}
            </span>

            <div className="flex flex-wrap items-center gap-1.5 relative">
              {/* Clickable Active Model Pill */}
              <button
                type="button"
                data-testid="active-model-pill"
                onClick={() => setModelPickerOpen((v) => !v)}
                className="min-h-[30px] px-2 rounded-lg bg-[#081020] border border-cyan-500/30 hover:border-cyan-400/60 text-[10.5px] font-mono-tabular text-cyan-200 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                title="Switch active AI model"
              >
                <Cpu className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>Model: {activeModelName}</span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {/* Accessibility Status Pill */}
              <button
                type="button"
                data-testid="accessibility-status-pill"
                onClick={onRequestAccessibility}
                className={`min-h-[30px] px-2 rounded-lg border text-[10.5px] font-mono-tabular inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  accessibilityEnabled
                    ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200'
                }`}
              >
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>
                  Accessibility: {accessibilityEnabled ? 'Active' : 'Grant Permission'}
                </span>
              </button>

              {/* Inline Model Switcher Dropdown */}
              {modelPickerOpen && (
                <div
                  data-testid="home-model-dropdown"
                  className="absolute right-0 top-full mt-2 z-40 w-72 rounded-2xl bg-[#070e1d] border border-cyan-400/35 p-2 shadow-2xl shadow-black/80 space-y-1"
                >
                  <div className="px-2 py-1 text-[11px] font-mono-tabular text-cyan-300/90 flex items-center justify-between">
                    <span>Switch Active Model</span>
                    <span className="text-slate-500">/model</span>
                  </div>
                  {MODEL_PICKER_OPTIONS.map((opt) => {
                    const isSelected = activeModelName === opt.model;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onSelectModel(opt);
                          setModelPickerOpen(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-500/15 border border-cyan-400/45 text-white'
                            : 'hover:bg-slate-900/90 border border-transparent text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{opt.label}</div>
                          <div className="text-[10px] font-mono-tabular text-slate-400 truncate">
                            {opt.model}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono-tabular text-cyan-300 shrink-0">
                          {opt.badge.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Centerpiece: Hero Hologram Orb + Live Waveform + Transcript + Voice Controls */}
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="shrink-0">
              <KyrosCoreOrb
                variant="hero"
                size="lg"
                state={effectiveCoreState}
                micLevel={voice.micLevel}
                onClick={onTapToTalk}
                ariaLabel={voice.listening ? 'Stop listening' : 'Tap to speak to KYROS'}
              />
            </div>

            <div className="flex-1 min-w-0 w-full space-y-3 text-center sm:text-left">
              {/* Live Cyan Audio Waveform */}
              <div
                className="flex items-center justify-center sm:justify-start gap-1 h-9"
                aria-label="Live voice audio waveform"
              >
                {HUD_WAVE_HEIGHTS.map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-all duration-150 ${
                      effectiveCoreState === 'speaking'
                        ? 'bg-emerald-400 animate-kyros-wave'
                        : waveActive
                          ? 'bg-cyan-400 animate-kyros-wave'
                          : 'bg-cyan-500/35'
                    }`}
                    style={{
                      height: waveActive
                        ? `${Math.max(8, Math.round(h * (0.55 + voice.micLevel * 0.85)))}px`
                        : `${Math.max(6, Math.round(h * 0.28))}px`,
                      animationDelay: `${idx * 80}ms`,
                    }}
                  />
                ))}
                <span className="ml-2 text-[11px] font-mono-tabular text-slate-400">
                  {voice.listening
                    ? 'LIVE MIC'
                    : voice.transcribing
                      ? 'WHISPER BASE'
                      : effectiveCoreState === 'speaking'
                        ? 'VOICE STREAM'
                        : effectiveCoreState === 'thinking'
                          ? 'ROUTING'
                          : 'READY'}
                </span>
              </div>

              {/* Live Transcript Readout */}
              <div className="rounded-xl bg-[#040812]/90 border border-slate-800/80 px-3 py-2 text-left min-h-[46px] flex items-center">
                <p
                  data-testid="hud-live-transcript"
                  className="text-xs leading-relaxed text-slate-200 line-clamp-2"
                >
                  {voice.transcribing
                    ? 'Transcribing speech with Whisper Base (q8)...'
                    : voice.liveTranscript
                      ? `“${voice.liveTranscript}”`
                      : voice.errorMessage
                        ? voice.errorMessage
                        : voiceSettings.wakeWordEnabled
                          ? 'Listening for "Kyros" — say "Kyros, check battery" or "Kyros, open Study".'
                          : 'Tap-to-Talk (Whisper Base) or enable Wake Word: Kyros for hands-free voice commands.'}
                </p>
              </div>

              {/* Primary HUD Voice Buttons */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  data-testid="hud-tap-to-talk"
                  onClick={onTapToTalk}
                  className={`min-h-[40px] px-4 rounded-xl font-semibold text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    voice.listening
                      ? 'bg-rose-500/20 border border-rose-400/50 text-rose-200'
                      : 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:brightness-110'
                  }`}
                >
                  {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{voice.listening ? 'Stop Listening' : 'Tap to Talk'}</span>
                </button>

                <button
                  type="button"
                  data-testid="hud-wake-word-toggle"
                  onClick={onToggleWakeWord}
                  aria-pressed={voiceSettings.wakeWordEnabled}
                  className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    voiceSettings.wakeWordEnabled
                      ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-200'
                      : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-cyan-400/40'
                  }`}
                >
                  <Radio className={`w-3.5 h-3.5 ${voiceSettings.wakeWordEnabled ? 'text-cyan-300' : 'text-slate-400'}`} />
                  <span>Wake Word: Kyros {voiceSettings.wakeWordEnabled ? 'ON' : 'OFF'}</span>
                </button>

                {effectiveCoreState === 'speaking' && (
                  <button
                    type="button"
                    onClick={onStopSpeaking}
                    className="min-h-[40px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-medium text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Mute</span>
                  </button>
                )}
              </div>

              {/* Compact Telemetry Footer */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                <span>
                  Gemini:{' '}
                  <strong className={geminiConfigured ? 'text-cyan-300' : 'text-amber-300'}>
                    {geminiConfigured ? 'Ready' : 'Key Needed'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Hermes:{' '}
                  <strong className={hermesStatus.connected ? 'text-emerald-300' : 'text-slate-300'}>
                    {hermesStatus.connected ? `${hermesStatus.latencyMs}ms` : 'Standby'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Active: <strong className="text-slate-100 font-mono-tabular">{activeOps.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Revisions due: <strong className="text-cyan-300 font-mono-tabular">{dueRevisions.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  STT:{' '}
                  <strong className="text-cyan-300">
                    {voiceSettings.sttProvider === 'browser' ? 'Web Speech' : 'Whisper Base'}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Today's Study Progress Card (Preserved) */}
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

      {/* Pending Approval Alert */}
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
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition-all inline-flex items-center gap-2 cursor-pointer"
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

      {/* Recent Activities + Upcoming Reminders & Quick Actions */}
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
