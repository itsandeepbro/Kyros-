import React, { useMemo } from 'react';
import { BookOpen, Clock, Play, RotateCcw, Smartphone, Sun, Target, Volume2 } from 'lucide-react';
import { buildStudyIntelligenceSummary, getTodayIso } from '../../core/studyLogic';
import { MoreSubHeader } from '../MoreHubViews';
import type { BriefingSettings, DailyBriefingRecord } from '../../types/creatorLife';
import type { DigitalHabitsState, StudyState } from '../../types/kyros';

interface DailyBriefingViewProps {
  history: DailyBriefingRecord[];
  settings: BriefingSettings;
  study?: StudyState;
  digitalHabits?: DigitalHabitsState;
  onGenerateBriefing: () => Promise<void>;
  onSpeakBriefing: (script: string) => void;
  onUpdateSettings: (patch: Partial<BriefingSettings>) => void;
  onBack: () => void;
}

export const DailyBriefingView: React.FC<DailyBriefingViewProps> = ({
  history,
  settings,
  study,
  digitalHabits,
  onGenerateBriefing,
  onSpeakBriefing,
  onUpdateSettings,
  onBack,
}) => {
  const latest = history[0];
  const todayIso = getTodayIso();
  const studySummary = useMemo(
    () => (study ? buildStudyIntelligenceSummary(study, todayIso, digitalHabits) : null),
    [study, todayIso, digitalHabits],
  );

  return (
    <div className="space-y-6" data-testid="daily-briefing-view">
      <MoreSubHeader
        title="Daily Briefing"
        subtitle="Grounded daily report across study progress, tasks, calendar, and optional voice briefing"
        onBack={onBack}
      />

      {/* Grounded Study Intelligence Daily Report */}
      {studySummary && (
        <section className="kyros-panel-elevated p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#20C8F5]">
                Verified Study Report · {todayIso}
              </div>
              <h2 className="font-display text-base font-semibold text-[#F3F7FC] mt-0.5">
                {studySummary.profile.className} ({studySummary.profile.board}) Daily Pulse
              </h2>
            </div>
            {studySummary.upcomingExams[0] && (
              <span className="px-3 py-1 rounded-xl bg-[#987BFF]/15 border border-[#987BFF]/35 text-xs font-mono-tabular text-[#987BFF]">
                {studySummary.upcomingExams[0].name}: {studySummary.upcomingExams[0].daysRemaining}d left
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800">
              <div className="text-[#91A3B8] flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#20C8F5]" />
                <span>Focused Today</span>
              </div>
              <div className="font-mono-tabular text-base font-semibold text-[#F3F7FC] mt-1">
                {studySummary.performance.hasSessions
                  ? `${studySummary.performance.todayVerifiedMinutes}m`
                  : 'No sessions recorded'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800">
              <div className="text-[#91A3B8] flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                <span>Syllabus</span>
              </div>
              <div className="font-mono-tabular text-base font-semibold text-[#F3F7FC] mt-1">
                {studySummary.syllabus.configured
                  ? `${studySummary.syllabus.percentage}% (${studySummary.syllabus.pendingChapters} pending)`
                  : 'Not configured'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800">
              <div className="text-[#91A3B8] flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                <span>Revisions Due</span>
              </div>
              <div className="font-mono-tabular text-base font-semibold text-[#F3F7FC] mt-1">
                {studySummary.revisions.overdue.length + studySummary.revisions.dueToday.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800">
              <div className="text-[#91A3B8] flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-[#987BFF]" />
                <span>Digital Habits</span>
              </div>
              <div className="text-xs font-medium text-[#F3F7FC] mt-1 leading-snug">
                {studySummary.digitalHabitsSnapshot.statusLabel}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#07111F] border border-[#20C8F5]/25 flex items-start gap-2.5 text-xs">
            <Target className="w-4 h-4 text-[#20C8F5] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#F3F7FC]">
                Recommended Next Action: {studySummary.recommendedNextAction.title}
              </div>
              <div className="text-[#91A3B8] mt-0.5">{studySummary.recommendedNextAction.reason}</div>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 kyros-panel rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <Sun className="w-6 h-6 text-amber-300 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">On-Demand Voice &amp; Text Briefing</h2>
            <p className="text-xs text-[#91A3B8]">
              Strictly grounded in your saved study schedule, tasks, calendar, creator schedule, and live weather.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onGenerateBriefing()}
            className="min-h-[40px] px-4 rounded-xl bg-[#20C8F5]/20 border border-[#20C8F5]/40 text-xs font-medium text-[#20C8F5] hover:bg-[#20C8F5]/30 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Generate Today&apos;s Briefing</span>
          </button>
          {latest && (
            <button
              type="button"
              onClick={() => onSpeakBriefing(latest.spokenScript)}
              className="min-h-[40px] px-4 rounded-xl bg-[#12243A] border border-slate-700 text-xs font-medium text-[#F3F7FC] hover:border-[#20C8F5]/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#20C8F5]" />
              <span>Play Spoken Script</span>
            </button>
          )}
        </div>
      </div>

      {latest && (
        <section className="kyros-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">{latest.dayLabel}</h3>
            <span className="text-xs font-mono-tabular text-[#20C8F5]">{latest.mode.toUpperCase()}</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed rounded-xl bg-[#07111F] border border-slate-800/80 p-3.5">
            {latest.spokenScript}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {latest.sections.map((sec) => (
              <div key={sec.id} className="rounded-xl bg-[#07111F] border border-slate-800/80 p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-[#20C8F5]">{sec.title}</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {sec.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Briefing Settings */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-base font-semibold text-white">Briefing Preferences</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label htmlFor="brief-time" className="block text-[11px] text-[#91A3B8] mb-1">
              Preferred Time
            </label>
            <input
              id="brief-time"
              type="time"
              value={settings.preferredTime}
              onChange={(e) => onUpdateSettings({ preferredTime: e.target.value })}
              className="w-full rounded-xl bg-[#07111F] border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="brief-mode" className="block text-[11px] text-[#91A3B8] mb-1">
              Delivery Mode
            </label>
            <select
              id="brief-mode"
              value={settings.deliveryMode}
              onChange={(e) => onUpdateSettings({ deliveryMode: e.target.value as 'voice' | 'text' })}
              className="w-full rounded-xl bg-[#07111F] border border-slate-700/80 px-3 py-2 text-xs text-white"
            >
              <option value="voice">Spoken Voice + Text</option>
              <option value="text">Text Summary Only</option>
            </select>
          </div>
          <div>
            <label htmlFor="brief-city" className="block text-[11px] text-[#91A3B8] mb-1">
              Weather City (Open-Meteo Live)
            </label>
            <input
              id="brief-city"
              type="text"
              value={settings.weatherCity}
              onChange={(e) => onUpdateSettings({ weatherCity: e.target.value })}
              placeholder="Leave blank to omit weather"
              className="w-full rounded-xl bg-[#07111F] border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-slate-800/80">
          {(
            [
              { key: 'includeWeather', label: 'Include Live Weather' },
              { key: 'includeStudy', label: 'Include Study Pulse' },
              { key: 'includeCreator', label: 'Include YouTube Schedule' },
              { key: 'includeCalendar', label: 'Include Calendar Events' },
              { key: 'includeMissions', label: 'Include Active Missions' },
            ] as const
          ).map((item) => (
            <label key={item.key} className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                className="accent-[#20C8F5]"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
