import React from 'react';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  Clapperboard,
  Link2,
  Play,
  Sparkles,
  Sun,
  UserCheck,
  Youtube,
} from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import { computeDailyTaskStats } from '../../core/dailyLifeAgents';
import { getTodayIso } from '../../core/studyLogic';
import type { CreatorLifeState } from '../../types/creatorLife';
import type { MoreSubView } from '../../types/kyros';

interface CommandCenterViewProps {
  creatorLife: CreatorLifeState;
  onNavigateSubView: (sub: MoreSubView) => void;
  onRunDailyBriefing: () => void;
  onBack: () => void;
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  creatorLife,
  onNavigateSubView,
  onRunDailyBriefing,
  onBack,
}) => {
  const todayIso = getTodayIso();
  const taskStats = computeDailyTaskStats(creatorLife.dailyTasks, todayIso);
  const todayEvents = creatorLife.calendarEvents
    .filter((e) => e.date === todayIso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const upcomingEvents = creatorLife.calendarEvents
    .filter((e) => e.date >= todayIso)
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
    .slice(0, 5);
  const nextUpload = creatorLife.contentCalendar
    .filter((c) => c.status === 'pending' && c.stage === 'upload' && c.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const pendingCreatorTasks = creatorLife.creatorTasks.filter((t) => t.status === 'pending');
  const activeMissions = creatorLife.missions.filter(
    (m) => m.status === 'running' || m.status === 'waiting_approval' || m.status === 'paused',
  );
  const nextReminder = creatorLife.reminders
    .filter((r) => r.status === 'active')
    .sort((a, b) => `${a.triggerDate}T${a.triggerTime}`.localeCompare(`${b.triggerDate}T${b.triggerTime}`))[0];
  const latestBriefing = creatorLife.briefingHistory[0];
  const googleCal = creatorLife.connectedAccounts.find((a) => a.provider === 'google_calendar');

  return (
    <div className="space-y-6" data-testid="command-center-view">
      <MoreSubHeader
        title="My Command Center"
        subtitle="Unified overview of today’s tasks, YouTube production, calendar, missions, and briefing"
        onBack={onBack}
      />

      {/* Top Live Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateSubView('daily_tasks')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Today’s Tasks</span>
            <CheckSquare className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {taskStats.completedToday.length}/{taskStats.todayTasks.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {taskStats.completionPercent}% done · {taskStats.pendingToday.length} pending
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSubView('calendar')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Events Today</span>
            <CalendarDays className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {todayEvents.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {todayEvents[0] ? `Next: ${todayEvents[0].startTime} ${todayEvents[0].title}` : 'No events today'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSubView('creator_studio')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>YouTube Pipeline</span>
            <Youtube className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {creatorLife.videoProjects.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {nextUpload ? `Next upload: ${nextUpload.date}` : `${pendingCreatorTasks.length} creator tasks pending`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSubView('reminders')}
          className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Missions & Alerts</span>
            <Bell className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {activeMissions.length} / {creatorLife.reminders.filter((r) => r.status === 'active').length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {nextReminder ? `Next: ${nextReminder.triggerDate} ${nextReminder.triggerTime}` : 'No active reminders'}
          </div>
        </button>
      </div>

      {/* Latest Daily Briefing Card */}
      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-amber-300" />
            <h2 className="font-display text-base font-semibold text-white">Daily Briefing</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRunDailyBriefing}
              className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Generate Today’s Briefing</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSubView('daily_briefing')}
              className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 cursor-pointer"
            >
              Open Briefing Studio
            </button>
          </div>
        </div>
        {latestBriefing ? (
          <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3.5 space-y-1.5 text-xs">
            <div className="text-cyan-300 font-medium">{latestBriefing.dayLabel}</div>
            <p className="text-slate-200 leading-relaxed">{latestBriefing.spokenScript}</p>
            {latestBriefing.recommendedFirstStep && (
              <div className="text-emerald-300 pt-1">Recommended first step: {latestBriefing.recommendedFirstStep}</div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No briefing generated yet today. Click “Generate Today’s Briefing” or ask KYROS “Give me my morning briefing”.
          </p>
        )}
      </section>

      {/* Two-Column Breakdown: Upcoming Calendar & Creator Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="kyros-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Upcoming Schedule</h2>
            <button
              type="button"
              onClick={() => onNavigateSubView('calendar_connections')}
              className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{googleCal?.status === 'connected' ? 'Google Connected' : 'Connect Google Calendar'}</span>
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-slate-400">
              No upcoming events stored locally. Schedule events via Calendar Intelligence or connect Google Calendar.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {upcomingEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">{ev.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">
                      {ev.date} · {ev.startTime}–{ev.endTime}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-cyan-300 shrink-0 uppercase">{ev.source}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="kyros-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Creator Workspace</h2>
            <button
              type="button"
              onClick={() => onNavigateSubView('creator_profile')}
              className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 text-xs space-y-1">
            <div className="text-white font-medium">
              {creatorLife.creatorProfile.channelName || 'Creator Channel (Configure in Profile)'}
            </div>
            <div className="text-slate-400">Niche: {creatorLife.creatorProfile.niche}</div>
            <div className="text-slate-400">Cadence: {creatorLife.creatorProfile.uploadFrequency}</div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateSubView('creator_studio')}
              className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Creator Studio</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSubView('content_calendar')}
              className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clapperboard className="w-3.5 h-3.5 text-violet-400" />
              <span>Content Calendar ({creatorLife.contentCalendar.length})</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
