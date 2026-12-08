import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import {
  addMinutesToTime,
  detectCalendarConflicts,
  suggestAvailableSlots,
} from '../../core/dailyLifeAgents';
import { getTodayIso } from '../../core/studyLogic';
import type {
  CalendarEvent,
  ConnectedAccount,
  ReminderItem,
  ReminderRecurrence,
} from '../../types/creatorLife';

interface CalendarViewProps {
  events: CalendarEvent[];
  googleAccount?: ConnectedAccount;
  onAddLocalEvent: (draft: { title: string; date: string; startTime: string; endTime: string; description?: string }) => void;
  onRequestAddGoogleEvent: (draft: { title: string; date: string; startTime: string; endTime: string; description?: string }) => void;
  onRequestDeleteGoogleEvent: (event: CalendarEvent) => void;
  onDeleteLocalEvent: (id: string) => void;
  onSyncGoogleCalendar: () => Promise<void>;
  onOpenConnections: () => void;
  onBack: () => void;
}

export const CalendarIntelligenceView: React.FC<CalendarViewProps> = ({
  events,
  googleAccount,
  onAddLocalEvent,
  onRequestAddGoogleEvent,
  onRequestDeleteGoogleEvent,
  onDeleteLocalEvent,
  onSyncGoogleCalendar,
  onOpenConnections,
  onBack,
}) => {
  const todayIso = getTodayIso();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:00');
  const [syncTargetGoogle, setSyncTargetGoogle] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const conflicts = detectCalendarConflicts(events, { date: selectedDate, startTime, endTime });
  const freeSlots = suggestAvailableSlots(events, selectedDate, 60);
  const dayEvents = events
    .filter((e) => e.date === selectedDate)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      date: selectedDate,
      startTime,
      endTime: endTime || addMinutesToTime(startTime, 60),
    };
    if (syncTargetGoogle && googleAccount?.status === 'connected') {
      onRequestAddGoogleEvent(payload);
    } else {
      onAddLocalEvent(payload);
    }
    setTitle('');
  };

  return (
    <div className="space-y-6" data-testid="calendar-intelligence-view">
      <MoreSubHeader
        title="Calendar Intelligence"
        subtitle="Schedule events with automatic conflict detection, free slot suggestions, and Google Calendar sync"
        onBack={onBack}
      />

      {/* Google Calendar Quick Status Bar */}
      <div className="kyros-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="text-white font-medium">
            Google Calendar: {googleAccount?.status === 'connected' ? `Connected (${googleAccount.accountEmail || 'Signed In'})` : 'Local Mode (Disconnected)'}
          </div>
          <div className="text-slate-400 mt-0.5">
            External Google Calendar additions and deletions always require your explicit confirmation.
          </div>
        </div>
        <div className="flex items-center gap-2">
          {googleAccount?.status === 'connected' && (
            <button
              type="button"
              onClick={async () => {
                setSyncing(true);
                try {
                  await onSyncGoogleCalendar();
                } finally {
                  setSyncing(false);
                }
              }}
              className="min-h-[34px] px-3 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sync Events</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenConnections}
            className="min-h-[34px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Connections</span>
          </button>
        </div>
      </div>

      {/* Create Event + Conflict Detection */}
      <form onSubmit={handleAdd} className="kyros-panel rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-white">Schedule Event</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="cal-title" className="block text-[11px] text-slate-400 mb-1">
              Event Title
            </label>
            <input
              id="cal-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Record YouTube tutorial"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="cal-date" className="block text-[11px] text-slate-400 mb-1">
              Date
            </label>
            <input
              id="cal-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="cal-start" className="block text-[11px] text-slate-400 mb-1">
                Start
              </label>
              <input
                id="cal-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setEndTime(addMinutesToTime(e.target.value, 60));
                }}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="cal-end" className="block text-[11px] text-slate-400 mb-1">
                End
              </label>
              <input
                id="cal-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
          </div>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3 text-xs text-amber-100 space-y-1.5">
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-300" />
              <span>Conflict detected with: {conflicts.map((c) => `${c.title} (${c.startTime}–${c.endTime})`).join(', ')}</span>
            </div>
            {freeSlots.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-amber-200/80">Suggested open slots:</span>
                {freeSlots.map((slot) => (
                  <button
                    key={slot.startTime}
                    type="button"
                    onClick={() => {
                      setStartTime(slot.startTime);
                      setEndTime(slot.endTime);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-950/80 border border-amber-400/30 text-[11px] font-mono-tabular text-amber-200 cursor-pointer"
                  >
                    {slot.startTime}–{slot.endTime}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {googleAccount?.status === 'connected' ? (
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncTargetGoogle}
                onChange={(e) => setSyncTargetGoogle(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Also create in Google Calendar (asks confirmation)</span>
            </label>
          ) : (
            <span className="text-[11px] text-slate-500">Saved in local KYROS Calendar</span>
          )}
          <button
            type="submit"
            className="min-h-[36px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>
      </form>

      {/* Events for Selected Date */}
      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-cyan-400" />
          <h2 className="font-display text-base font-semibold text-white">Events on {selectedDate}</h2>
        </div>
        {dayEvents.length === 0 ? (
          <p className="text-xs text-slate-400">No events on {selectedDate}.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {dayEvents.map((ev) => (
              <li
                key={ev.id}
                className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-white font-medium">{ev.title}</div>
                  <div className="text-[11px] text-slate-400 font-mono-tabular">
                    {ev.startTime}–{ev.endTime} · {ev.source}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    ev.source === 'google' && ev.googleEventId
                      ? onRequestDeleteGoogleEvent(ev)
                      : onDeleteLocalEvent(ev.id)
                  }
                  aria-label={`Delete event ${ev.title}`}
                  className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

interface RemindersViewProps {
  reminders: ReminderItem[];
  onAddReminder: (draft: { title: string; triggerDate: string; triggerTime: string; recurrence: ReminderRecurrence }) => void;
  onDismissReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onBack: () => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  onAddReminder,
  onDismissReminder,
  onDeleteReminder,
  onBack,
}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [time, setTime] = useState('18:00');
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('none');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddReminder({ title: title.trim(), triggerDate: date, triggerTime: time, recurrence });
    setTitle('');
  };

  return (
    <div className="space-y-6" data-testid="reminders-view">
      <MoreSubHeader
        title="Reminders & Alerts"
        subtitle="One-time and recurring reminders with local browser notifications"
        onBack={onBack}
      />

      <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2.5 text-xs text-amber-100">
        Android / Mobile Notice: Background reminders fire reliably while KYROS is open; on Android devices, disable battery optimization if exact background wakeups are needed.
      </div>

      <form onSubmit={handleSubmit} className="kyros-panel rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="rem-title" className="block text-[11px] text-slate-400 mb-1">
            Reminder Title
          </label>
          <input
            id="rem-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Check recording mic levels"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="rem-date" className="block text-[11px] text-slate-400 mb-1">
            Date
          </label>
          <input
            id="rem-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
          />
        </div>
        <div>
          <label htmlFor="rem-time" className="block text-[11px] text-slate-400 mb-1">
            Time
          </label>
          <input
            id="rem-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
          />
        </div>
        <div className="flex flex-col justify-between gap-1">
          <label htmlFor="rem-rec" className="block text-[11px] text-slate-400">
            Repeat
          </label>
          <div className="flex gap-2">
            <select
              id="rem-rec"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as ReminderRecurrence)}
              className="flex-1 rounded-xl bg-slate-900 border border-slate-700/80 px-2 py-2 text-xs text-white"
            >
              <option value="none">Once</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <button
              type="submit"
              className="min-h-[36px] px-3 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>
      </form>

      <div className="kyros-panel rounded-2xl divide-y divide-slate-800/80">
        {reminders.length === 0 ? (
          <div className="p-6 text-xs text-slate-400 flex items-center gap-3">
            <Bell className="w-5 h-5 text-cyan-400" />
            <span>No reminders scheduled.</span>
          </div>
        ) : (
          reminders.map((rem) => (
            <div key={rem.id} className="p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className={`font-medium ${rem.status === 'dismissed' ? 'line-through text-slate-500' : 'text-white'}`}>
                  {rem.title}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular">
                  {rem.triggerDate} {rem.triggerTime} · {rem.recurrence} · {rem.status}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {rem.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => onDismissReminder(rem.id)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteReminder(rem.id)}
                  aria-label={`Delete reminder ${rem.title}`}
                  className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface CalendarConnectionsViewProps {
  accounts: ConnectedAccount[];
  onConnectGoogleCalendar: () => Promise<void>;
  onSyncGoogleCalendar: () => Promise<void>;
  onDisconnectGoogleCalendar: () => Promise<void>;
  onOpenCreatorStudio: () => void;
  onBack: () => void;
}

export const CalendarConnectionsView: React.FC<CalendarConnectionsViewProps> = ({
  accounts,
  onConnectGoogleCalendar,
  onSyncGoogleCalendar,
  onDisconnectGoogleCalendar,
  onOpenCreatorStudio,
  onBack,
}) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const google = accounts.find((a) => a.provider === 'google_calendar');
  const youtube = accounts.find((a) => a.provider === 'youtube');

  return (
    <div className="space-y-6" data-testid="calendar-connections-view">
      <MoreSubHeader
        title="Calendar & Account Connections"
        subtitle="Official Google Calendar OAuth (in-memory session tokens) and YouTube read-only integration"
        onBack={onBack}
      />

      {msg && (
        <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/30 px-3.5 py-2.5 text-xs text-cyan-100">
          {msg}
        </div>
      )}

      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className={`w-4 h-4 ${google?.status === 'connected' ? 'text-emerald-400' : 'text-slate-500'}`}
            />
            <h2 className="font-display text-base font-semibold text-white">Google Calendar (Official OAuth)</h2>
          </div>
          <span className="text-xs font-mono-tabular text-slate-300">{google?.status || 'disconnected'}</span>
        </div>
        <p className="text-xs text-slate-400">
          Scope: <span className="font-mono-tabular text-slate-300">https://www.googleapis.com/auth/calendar.events</span>. Access tokens remain strictly in-memory for security and are cleared on sign-out.
        </p>
        {google?.accountEmail && (
          <div className="text-xs text-cyan-200">Signed in as: {google.accountEmail}</div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
              try {
                await onConnectGoogleCalendar();
                setMsg('Connected Google Calendar and synced upcoming events.');
              } catch (err) {
                setMsg(err instanceof Error ? err.message : 'Google Calendar sign-in failed.');
              } finally {
                setBusy(false);
              }
            }}
            className="min-h-[38px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
          >
            {google?.status === 'connected' ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
          </button>

          {google?.status === 'connected' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setMsg(null);
                  try {
                    await onSyncGoogleCalendar();
                    setMsg('Synced latest Google Calendar events.');
                  } catch (err) {
                    setMsg(err instanceof Error ? err.message : 'Sync failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[38px] px-4 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                Sync Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onDisconnectGoogleCalendar();
                  setMsg('Disconnected Google Calendar and cleared session tokens.');
                  setBusy(false);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 cursor-pointer"
              >
                Disconnect
              </button>
            </>
          )}
        </div>
      </section>

      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">YouTube Data API v3 (Read-Only)</h2>
          <span className="text-xs font-mono-tabular text-slate-300">{youtube?.status || 'disconnected'}</span>
        </div>
        <p className="text-xs text-slate-400">
          Connect an authorized YouTube read-only token inside Creator Studio to fetch real channel subscribers, views, and recent video performance.
        </p>
        <button
          type="button"
          onClick={onOpenCreatorStudio}
          className="min-h-[36px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 cursor-pointer"
        >
          Manage in Creator Studio
        </button>
      </section>
    </div>
  );
};
