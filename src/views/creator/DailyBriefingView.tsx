import React from 'react';
import { Play, Sun, Volume2 } from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import type { BriefingSettings, DailyBriefingRecord } from '../../types/creatorLife';

interface DailyBriefingViewProps {
  history: DailyBriefingRecord[];
  settings: BriefingSettings;
  onGenerateBriefing: () => Promise<void>;
  onSpeakBriefing: (script: string) => void;
  onUpdateSettings: (patch: Partial<BriefingSettings>) => void;
  onBack: () => void;
}

export const DailyBriefingView: React.FC<DailyBriefingViewProps> = ({
  history,
  settings,
  onGenerateBriefing,
  onSpeakBriefing,
  onUpdateSettings,
  onBack,
}) => {
  const latest = history[0];

  return (
    <div className="space-y-6" data-testid="daily-briefing-view">
      <MoreSubHeader
        title="Daily Briefing Agent"
        subtitle="Voice & text morning summary across tasks, calendar events, YouTube deadlines, missions, and optional weather"
        onBack={onBack}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 kyros-panel rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <Sun className="w-6 h-6 text-amber-300 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">On-Demand Briefing</h2>
            <p className="text-xs text-slate-400">
              Strictly grounded in your saved tasks, calendar, creator schedule, and live weather (when city is configured).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onGenerateBriefing()}
            className="min-h-[38px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Give Me Today’s Briefing</span>
          </button>
          {latest && (
            <button
              type="button"
              onClick={() => onSpeakBriefing(latest.spokenScript)}
              className="min-h-[38px] px-4 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              <span>Play Spoken Script</span>
            </button>
          )}
        </div>
      </div>

      {latest && (
        <section className="kyros-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">{latest.dayLabel}</h3>
            <span className="text-xs font-mono-tabular text-cyan-300">{latest.mode.toUpperCase()}</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed rounded-xl bg-slate-950/70 border border-slate-800/80 p-3.5">
            {latest.spokenScript}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {latest.sections.map((sec) => (
              <div key={sec.id} className="rounded-xl bg-slate-950/60 border border-slate-800/80 p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-cyan-200">{sec.title}</div>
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
            <label htmlFor="brief-time" className="block text-[11px] text-slate-400 mb-1">
              Preferred Time
            </label>
            <input
              id="brief-time"
              type="time"
              value={settings.preferredTime}
              onChange={(e) => onUpdateSettings({ preferredTime: e.target.value })}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="brief-mode" className="block text-[11px] text-slate-400 mb-1">
              Delivery Mode
            </label>
            <select
              id="brief-mode"
              value={settings.deliveryMode}
              onChange={(e) => onUpdateSettings({ deliveryMode: e.target.value as 'voice' | 'text' })}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            >
              <option value="voice">Spoken Voice + Text</option>
              <option value="text">Text Summary Only</option>
            </select>
          </div>
          <div>
            <label htmlFor="brief-city" className="block text-[11px] text-slate-400 mb-1">
              Weather City (Open-Meteo Live)
            </label>
            <input
              id="brief-city"
              type="text"
              value={settings.weatherCity}
              onChange={(e) => onUpdateSettings({ weatherCity: e.target.value })}
              placeholder="Leave blank to omit weather"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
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
                className="accent-cyan-400"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <p className="text-[11px] text-slate-500">
          Android Note: Automatic background alarm brief playback relies on the OS staying awake; tap KYROS anytime for instant morning briefing.
        </p>
      </section>
    </div>
  );
};
