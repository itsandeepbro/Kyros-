import React, { useState } from 'react';
import { CalendarPlus, CheckCircle2, Clapperboard, RefreshCw } from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import type { ContentCalendarEvent, ContentCalendarStage } from '../../types/creatorLife';

interface ContentCalendarViewProps {
  events: ContentCalendarEvent[];
  onGenerateNextWeek: () => void;
  onSyncToMainCalendar: () => void;
  onToggleStatus: (id: string) => void;
  onRescheduleDate: (id: string, newDate: string) => void;
  onBack: () => void;
}

export const ContentCalendarView: React.FC<ContentCalendarViewProps> = ({
  events,
  onGenerateNextWeek,
  onSyncToMainCalendar,
  onToggleStatus,
  onRescheduleDate,
  onBack,
}) => {
  const [stageFilter, setStageFilter] = useState<'all' | ContentCalendarStage>('all');

  const filtered = events
    .filter((ev) => stageFilter === 'all' || ev.stage === stageFilter)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-6" data-testid="content-calendar-view">
      <MoreSubHeader
        title="YouTube Content Calendar"
        subtitle="Plan recording, editing, thumbnail, and upload dates across your weekly pipeline"
        onBack={onBack}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['all', 'recording', 'editing', 'thumbnail', 'upload'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`min-h-[34px] px-3 rounded-xl border text-xs capitalize cursor-pointer ${
                stageFilter === st
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGenerateNextWeek}
            className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>Generate Next Week Plan</span>
          </button>
          <button
            type="button"
            onClick={onSyncToMainCalendar}
            className="min-h-[36px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync to Main Calendar</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="kyros-panel rounded-2xl p-6 text-xs text-slate-400 flex items-center gap-3">
          <Clapperboard className="w-5 h-5 text-cyan-400 shrink-0" />
          <span>
            No content milestones match this filter yet. Click “Generate Next Week Plan” to populate recording, editing, thumbnail, and upload dates.
          </span>
        </div>
      ) : (
        <div className="kyros-panel rounded-2xl divide-y divide-slate-800/80">
          {filtered.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => onToggleStatus(item.id)}
                  aria-label={`Toggle completion for ${item.title}`}
                  className={`mt-0.5 cursor-pointer ${
                    item.status === 'completed' ? 'text-emerald-400' : 'text-slate-500 hover:text-cyan-300'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                </button>
                <div>
                  <div className="text-[11px] font-mono-tabular uppercase text-cyan-300">
                    {item.stage} · {item.format}
                  </div>
                  <div
                    className={`text-sm font-medium ${
                      item.status === 'completed' ? 'line-through text-slate-500' : 'text-white'
                    }`}
                  >
                    {item.title}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label={`Scheduled date for ${item.title}`}
                  value={item.date}
                  onChange={(e) => onRescheduleDate(item.id, e.target.value)}
                  className="rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white font-mono-tabular"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
