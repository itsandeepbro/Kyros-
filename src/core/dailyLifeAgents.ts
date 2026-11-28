/**
 * KYROS Daily Task Agent, Calendar Intelligence Agent, Reminder Engine, & Daily Briefing Agent
 *
 * All outputs are strictly grounded in persisted user data and real connected APIs.
 * Never fabricates events, deadlines, weather, or completed tasks.
 */

import type { StudyState } from '../types/kyros';
import type {
  BriefingSettings,
  CalendarEvent,
  ContentCalendarEvent,
  CreatorLifeState,
  DailyBriefingRecord,
  DailyBriefingSection,
  DailyTask,
  DailyTaskCategory,
  DailyTaskPriority,
  ReminderItem,
  ReminderKind,
  ReminderRecurrence,
} from '../types/creatorLife';
import { kyrosAgentBus } from './agentEventBus';
import { createDefaultCreatorProfile } from './creatorIntelligence';
import { addDaysIso, getTodayIso, getTodayStudySummary } from './studyLogic';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Parses natural-language dates and times in English & Hinglish
 * (e.g., "today", "aaj", "tomorrow", "kal", "Sunday", "Friday at 5 PM", "by 7 PM").
 */
export function parseNaturalDateTime(
  input: string,
  referenceIso = getTodayIso(),
): { date: string; time?: string } {
  const lower = input.toLowerCase();
  let date = referenceIso;

  // Explicit YYYY-MM-DD
  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    date = isoMatch[1];
  } else if (/\b(day\s+after\s+tomorrow|parso|parson)\b/i.test(lower)) {
    date = addDaysIso(referenceIso, 2);
  } else if (/\b(tomorrow|tmrw|kal)\b/i.test(lower)) {
    date = addDaysIso(referenceIso, 1);
  } else if (/\b(today|aaj|tonight)\b/i.test(lower)) {
    date = referenceIso;
  } else {
    const inDaysMatch = lower.match(/\bin\s+(\d+)\s+days?\b/i);
    if (inDaysMatch) {
      date = addDaysIso(referenceIso, Math.max(0, Number(inDaysMatch[1]) || 0));
    } else {
      const refDate = new Date(`${referenceIso}T12:00:00`);
      const refDow = refDate.getDay();
      for (let dow = 0; dow < WEEKDAYS.length; dow++) {
        if (new RegExp(`\\b${WEEKDAYS[dow]}\\b`, 'i').test(lower)) {
          let delta = (dow - refDow + 7) % 7;
          if (delta === 0) delta = 7; // next occurrence
          date = addDaysIso(referenceIso, delta);
          break;
        }
      }
    }
  }

  // Parse time ("at 5 PM", "by 7:30 PM", "17:00", "9 am")
  let time: string | undefined;
  const ampmMatch = lower.match(/\b(?:at|by|around|for)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = Math.min(59, Number(ampmMatch[2] || '0'));
    const meridiem = ampmMatch[3].toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23) {
      time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
  } else {
    const militaryMatch = lower.match(/\b(?:at|by)\s*([01]?\d|2[0-3]):([0-5]\d)\b/i);
    if (militaryMatch) {
      time = `${String(Number(militaryMatch[1])).padStart(2, '0')}:${militaryMatch[2]}`;
    }
  }

  return { date, time };
}

export function inferTaskCategory(text: string): DailyTaskCategory {
  const lower = text.toLowerCase();
  if (/\b(youtube|yt|video|record|recording|edit|editing|thumbnail|script|upload|short|shorts|channel)\b/i.test(lower)) {
    return 'YouTube / Creator';
  }
  if (/\b(study|ncert|maths|physics|chemistry|biology|exam|revision|homework|chapter|test)\b/i.test(lower)) {
    return 'Study';
  }
  if (/\b(meeting|client|office|project|deploy|code|bug|server|report|work)\b/i.test(lower)) {
    return 'Work';
  }
  if (/\b(remind|reminder|alarm|call|pay|bill)\b/i.test(lower)) {
    return 'Reminders';
  }
  if (/\b(gym|workout|walk|groceries|home|family|health|clean|buy|personal)\b/i.test(lower)) {
    return 'Personal';
  }
  return 'Personal';
}

export function inferTaskPriority(text: string): DailyTaskPriority {
  if (/\b(urgent|important|critical|asap|high\s+priority|deadline|must)\b/i.test(text)) return 'High';
  if (/\b(low\s+priority|later|whenever|optional)\b/i.test(text)) return 'Low';
  return 'Medium';
}

export function buildTaskDedupeKey(title: string, dueDate: string): string {
  return `${title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}::${dueDate}`;
}

export function parseNaturalDailyTask(
  rawText: string,
  referenceIso = getTodayIso(),
): Omit<DailyTask, 'id' | 'createdAt' | 'updatedAt'> {
  const { date, time } = parseNaturalDateTime(rawText, referenceIso);
  const cleanedTitle = rawText
    .replace(/^(?:hey\s+)?kyros[\s,.:-]*/i, '')
    .replace(
      /^(?:(?:add|create|make|new)\s+(?:a\s+)?(?:daily\s+)?task(?:\s+(?:to|for))?|remind\s+me(?:\s+to)?|daily\s+task:?)\s+/i,
      '',
    )
    .replace(/\b(?:by|at)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/\b(?:on\s+)?(?:today|tomorrow|tmrw|tonight|aaj|kal|parso|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,:-]+|[\s,.:-]+$/g, '')
    .trim();

  const title = cleanedTitle
    ? cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1)
    : rawText.trim();

  return {
    title,
    category: inferTaskCategory(rawText),
    priority: inferTaskPriority(rawText),
    dueDate: date,
    dueTime: time,
    status: 'pending',
    steps: [],
    dedupeKey: buildTaskDedupeKey(title, date),
  };
}

export function generateTaskBreakdownSteps(taskTitle: string): Array<{ id: string; title: string; completed: boolean }> {
  const lower = taskTitle.toLowerCase();
  if (/\b(record|video|shoot)\b/.test(lower)) {
    return [
      { id: uid('st'), title: 'Review hook & key talking points', completed: false },
      { id: uid('st'), title: 'Check mic, framing & lighting', completed: false },
      { id: uid('st'), title: 'Record main segments & quick B-roll', completed: false },
      { id: uid('st'), title: 'Back up raw clips to project folder', completed: false },
    ];
  }
  if (/\b(edit|editing|cut)\b/.test(lower)) {
    return [
      { id: uid('st'), title: 'Import footage & assemble rough cut', completed: false },
      { id: uid('st'), title: 'Trim silences & polish audio levels', completed: false },
      { id: uid('st'), title: 'Add captions, callouts & final export', completed: false },
    ];
  }
  if (/\b(thumbnail)\b/.test(lower)) {
    return [
      { id: uid('st'), title: 'Pick strongest visual frame or concept', completed: false },
      { id: uid('st'), title: 'Add 2–3 bold high-contrast words', completed: false },
      { id: uid('st'), title: 'Preview at small mobile size for legibility', completed: false },
    ];
  }
  return [
    { id: uid('st'), title: `Define clear finish criteria for "${taskTitle.slice(0, 42)}"`, completed: false },
    { id: uid('st'), title: 'Complete first focused 25-minute work block', completed: false },
    { id: uid('st'), title: 'Review output & mark task done', completed: false },
  ];
}

export function computeDailyTaskStats(tasks: DailyTask[], todayIso = getTodayIso()) {
  const todayTasks = tasks.filter((t) => t.dueDate === todayIso);
  const completedToday = todayTasks.filter((t) => t.status === 'completed');
  const pendingToday = todayTasks.filter((t) => t.status !== 'completed');
  const overdue = tasks.filter((t) => t.status !== 'completed' && t.dueDate < todayIso);
  const importantPending = tasks.filter(
    (t) => t.status !== 'completed' && t.priority === 'High' && t.dueDate <= addDaysIso(todayIso, 1),
  );
  const completionPercent =
    todayTasks.length > 0 ? Math.round((completedToday.length / todayTasks.length) * 100) : 0;

  return {
    todayTasks,
    completedToday,
    pendingToday,
    overdue,
    importantPending,
    completionPercent,
  };
}

export function buildRealisticDailySchedule(
  tasks: DailyTask[],
  events: CalendarEvent[],
  todayIso = getTodayIso(),
): Array<{ slot: string; title: string; kind: 'event' | 'task'; priority?: DailyTaskPriority }> {
  const todayEvents = events
    .filter((e) => e.date === todayIso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const pendingTasks = tasks
    .filter((t) => t.status !== 'completed' && t.dueDate <= todayIso)
    .sort((a, b) => {
      const rank = { High: 0, Medium: 1, Low: 2 };
      return rank[a.priority] - rank[b.priority];
    });

  const schedule: Array<{ slot: string; title: string; kind: 'event' | 'task'; priority?: DailyTaskPriority }> = [];
  for (const ev of todayEvents) {
    schedule.push({ slot: `${ev.startTime}–${ev.endTime}`, title: ev.title, kind: 'event' });
  }

  const freeSlots = suggestAvailableSlots(events, todayIso, 60);
  pendingTasks.slice(0, freeSlots.length).forEach((task, idx) => {
    const slot = freeSlots[idx];
    schedule.push({
      slot: task.dueTime ? `${task.dueTime} (target)` : `${slot.startTime}–${slot.endTime}`,
      title: task.title,
      kind: 'task',
      priority: task.priority,
    });
  });

  return schedule.sort((a, b) => a.slot.localeCompare(b.slot));
}

// --- KYROS CALENDAR AGENT ---

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

export function minutesToTime(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  return minutesToTime(Math.min(23 * 60 + 45, timeToMinutes(hhmm) + deltaMinutes));
}

export function buildCalendarDedupeKey(title: string, date: string, startTime: string): string {
  return `local:${title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}::${date}::${startTime}`;
}

export function detectCalendarConflicts(
  events: CalendarEvent[],
  candidate: { date: string; startTime: string; endTime: string; excludeId?: string },
): CalendarEvent[] {
  const candStart = timeToMinutes(candidate.startTime);
  const candEnd = Math.max(candStart + 15, timeToMinutes(candidate.endTime));

  return events.filter((ev) => {
    if (ev.id === candidate.excludeId) return false;
    if (ev.date !== candidate.date) return false;
    const evStart = timeToMinutes(ev.startTime);
    const evEnd = Math.max(evStart + 15, timeToMinutes(ev.endTime));
    return candStart < evEnd && evStart < candEnd;
  });
}

export function suggestAvailableSlots(
  events: CalendarEvent[],
  dateIso: string,
  durationMinutes = 60,
): Array<{ startTime: string; endTime: string }> {
  const dayStart = 9 * 60; // 09:00
  const dayEnd = 21 * 60; // 21:00
  const busy = events
    .filter((e) => e.date === dateIso)
    .map((e) => ({
      start: timeToMinutes(e.startTime),
      end: Math.max(timeToMinutes(e.startTime) + 15, timeToMinutes(e.endTime)),
    }))
    .sort((a, b) => a.start - b.start);

  const slots: Array<{ startTime: string; endTime: string }> = [];
  let cursor = dayStart;

  for (const block of busy) {
    if (block.start - cursor >= durationMinutes) {
      slots.push({
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + durationMinutes),
      });
    }
    cursor = Math.max(cursor, block.end);
    if (slots.length >= 4) break;
  }

  while (slots.length < 4 && dayEnd - cursor >= durationMinutes) {
    slots.push({
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(cursor + durationMinutes),
    });
    cursor += durationMinutes + 30;
  }

  return slots;
}

export function addCalendarEventDeduplicated(
  existing: CalendarEvent[],
  draft: {
    title: string;
    date: string;
    startTime: string;
    endTime?: string;
    description?: string;
    location?: string;
    source?: 'local' | 'google';
    googleEventId?: string;
    linkedProjectId?: string;
    linkedTaskId?: string;
    reminderMinutesBefore?: number;
  },
): { events: CalendarEvent[]; created: CalendarEvent | null; duplicate: boolean; conflicts: CalendarEvent[] } {
  const startTime = draft.startTime || '10:00';
  const endTime = draft.endTime || addMinutesToTime(startTime, 60);
  const dedupeKey =
    draft.source === 'google' && draft.googleEventId
      ? `google:${draft.googleEventId}`
      : buildCalendarDedupeKey(draft.title, draft.date, startTime);

  const existingDup = existing.find((e) => e.dedupeKey === dedupeKey);
  if (existingDup) {
    return {
      events: existing,
      created: null,
      duplicate: true,
      conflicts: [],
    };
  }

  const conflicts = detectCalendarConflicts(existing, { date: draft.date, startTime, endTime });
  const now = Date.now();
  const created: CalendarEvent = {
    id: uid('cal'),
    title: draft.title.trim(),
    date: draft.date,
    startTime,
    endTime,
    description: draft.description,
    location: draft.location,
    source: draft.source || 'local',
    googleEventId: draft.googleEventId,
    linkedProjectId: draft.linkedProjectId,
    linkedTaskId: draft.linkedTaskId,
    reminderMinutesBefore: draft.reminderMinutesBefore,
    dedupeKey,
    createdAt: now,
    updatedAt: now,
  };

  kyrosAgentBus.publish({
    fromAgent: 'calendar-agent',
    toAgent: 'broadcast',
    kind: 'calendar_updated',
    summary: `Scheduled "${created.title}" on ${created.date} (${created.startTime}–${created.endTime}).`,
    payload: { eventId: created.id, conflicts: conflicts.length },
  });

  return {
    events: [...existing, created].sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)),
    created,
    duplicate: false,
    conflicts,
  };
}

export function syncCreatorCalendarToLocalEvents(
  contentCalendar: ContentCalendarEvent[],
  existingEvents: CalendarEvent[],
): { events: CalendarEvent[]; addedCount: number } {
  let working = [...existingEvents];
  let addedCount = 0;

  for (const item of contentCalendar) {
    if (item.status === 'completed') continue;
    const startTime = item.time || '17:00';
    const res = addCalendarEventDeduplicated(working, {
      title: `[Creator · ${item.stage}] ${item.title}`,
      date: item.date,
      startTime,
      endTime: addMinutesToTime(startTime, 60),
      description: `Synced from KYROS Content Calendar (${item.format.toUpperCase()} · ${item.stage}).`,
      source: 'local',
      linkedProjectId: item.videoProjectId,
      reminderMinutesBefore: 60,
    });
    if (res.created) {
      working = res.events;
      addedCount += 1;
    }
  }

  return { events: working, addedCount };
}

// --- REMINDER & NOTIFICATION ENGINE ---

export function createReminderDeduplicated(
  existing: ReminderItem[],
  draft: {
    title: string;
    notes?: string;
    kind: ReminderKind;
    triggerDate: string;
    triggerTime: string;
    recurrence?: ReminderRecurrence;
    linkedEntityId?: string;
  },
): { reminders: ReminderItem[]; created: ReminderItem | null; duplicate: boolean } {
  const dedupeKey = `${draft.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}::${draft.triggerDate}::${draft.triggerTime}`;
  if (existing.some((r) => r.status === 'active' && r.dedupeKey === dedupeKey)) {
    return { reminders: existing, created: null, duplicate: true };
  }
  const now = Date.now();
  const created: ReminderItem = {
    id: uid('rem'),
    title: draft.title.trim(),
    notes: draft.notes,
    kind: draft.kind,
    triggerDate: draft.triggerDate,
    triggerTime: draft.triggerTime || '09:00',
    recurrence: draft.recurrence || 'none',
    status: 'active',
    linkedEntityId: draft.linkedEntityId,
    dedupeKey,
    createdAt: now,
    updatedAt: now,
  };
  return {
    reminders: [created, ...existing].sort((a, b) =>
      `${a.triggerDate}T${a.triggerTime}`.localeCompare(`${b.triggerDate}T${b.triggerTime}`),
    ),
    created,
    duplicate: false,
  };
}

export function evaluateDueReminders(
  reminders: ReminderItem[],
  now = new Date(),
): { due: ReminderItem[]; updated: ReminderItem[] } {
  const nowY = now.getFullYear();
  const nowM = String(now.getMonth() + 1).padStart(2, '0');
  const nowD = String(now.getDate()).padStart(2, '0');
  const nowIso = `${nowY}-${nowM}-${nowD}`;
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const nowStamp = `${nowIso}T${nowTime}`;

  const due: ReminderItem[] = [];
  const updated = reminders.map((rem) => {
    if (rem.status !== 'active') return rem;
    const remStamp = `${rem.triggerDate}T${rem.triggerTime}`;
    if (remStamp <= nowStamp) {
      due.push(rem);
      if (rem.recurrence === 'daily') {
        return {
          ...rem,
          triggerDate: addDaysIso(rem.triggerDate, 1),
          firedAt: now.getTime(),
          updatedAt: now.getTime(),
        };
      }
      if (rem.recurrence === 'weekly') {
        return {
          ...rem,
          triggerDate: addDaysIso(rem.triggerDate, 7),
          firedAt: now.getTime(),
          updatedAt: now.getTime(),
        };
      }
      return {
        ...rem,
        status: 'fired' as const,
        firedAt: now.getTime(),
        updatedAt: now.getTime(),
      };
    }
    return rem;
  });

  for (const r of due) {
    kyrosAgentBus.publish({
      fromAgent: 'reminder-engine',
      toAgent: 'primary-assistant',
      kind: 'reminder_fired',
      summary: `Reminder due: ${r.title}`,
      payload: { reminderId: r.id, kind: r.kind },
    });
  }

  return { due, updated };
}

export function dispatchBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body, icon: '/pwa-192x192.png' });
    return true;
  } catch {
    return false;
  }
}

// --- OPTIONAL LIVE WEATHER (Open-Meteo, only when city is configured; never fabricated) ---

export async function fetchLiveWeatherSummary(city: string): Promise<string | null> {
  const cleanCity = city.trim();
  if (!cleanCity) return null;
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=en&format=json`,
    );
    if (!geoRes.ok) return null;
    const geo = (await geoRes.json()) as {
      results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
    };
    const place = geo.results?.[0];
    if (!place) return null;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
    );
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      current?: { temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number; weather_code?: number };
    };
    const temp = wx.current?.temperature_2m;
    if (typeof temp !== 'number') return null;
    const humidity = wx.current?.relative_humidity_2m;
    const wind = wx.current?.wind_speed_10m;
    const label = weatherCodeToLabel(wx.current?.weather_code ?? 0);
    return `${place.name}: ${Math.round(temp)}°C, ${label}${typeof humidity === 'number' ? `, humidity ${humidity}%` : ''}${typeof wind === 'number' ? `, wind ${Math.round(wind)} km/h` : ''}`;
  } catch {
    return null;
  }
}

function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'clear sky';
  if (code <= 3) return 'partly cloudy';
  if (code <= 48) return 'foggy';
  if (code <= 67) return 'rain';
  if (code <= 77) return 'snow';
  if (code <= 82) return 'rain showers';
  return 'thunderstorms';
}

// --- KYROS DAILY BRIEFING AGENT ---

export function createDefaultBriefingSettings(): BriefingSettings {
  return {
    enabled: true,
    preferredTime: '08:00',
    deliveryMode: 'voice',
    includeWeather: false,
    weatherCity: '',
    includeStudy: true,
    includeCreator: true,
    includeCalendar: true,
    includeMissions: true,
  };
}

function getTimeOfDayGreeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function buildDailyBriefing(params: {
  life: CreatorLifeState;
  study?: StudyState;
  todayIso?: string;
  now?: Date;
  weatherSummary?: string | null;
}): DailyBriefingRecord {
  const now = params.now || new Date();
  const todayIso = params.todayIso || getTodayIso();
  const dayLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const { life, study } = params;
  const cfg = life.briefingSettings;
  const taskStats = computeDailyTaskStats(life.dailyTasks, todayIso);
  const todayEvents = life.calendarEvents
    .filter((e) => e.date === todayIso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const upcomingDeadlines = life.contentCalendar
    .filter((c) => c.status === 'pending' && c.date >= todayIso && c.date <= addDaysIso(todayIso, 3))
    .sort((a, b) => a.date.localeCompare(b.date));
  const activeMissions = life.missions.filter(
    (m) => m.status === 'running' || m.status === 'waiting_approval' || m.status === 'paused',
  );
  const activeReminders = life.reminders
    .filter((r) => r.status === 'active' && r.triggerDate <= addDaysIso(todayIso, 1))
    .sort((a, b) => `${a.triggerDate}T${a.triggerTime}`.localeCompare(`${b.triggerDate}T${b.triggerTime}`));

  const sections: DailyBriefingSection[] = [];

  // 1. Date & Tasks
  const taskItems: string[] = [];
  if (taskStats.importantPending.length > 0) {
    taskItems.push(
      `High-priority focus (${taskStats.importantPending.length}): ${taskStats.importantPending
        .slice(0, 3)
        .map((t) => `${t.title}${t.dueTime ? ` (${t.dueTime})` : ''}`)
        .join('; ')}.`,
    );
  }
  taskItems.push(
    `Today: ${taskStats.pendingToday.length} pending, ${taskStats.completedToday.length} completed (${taskStats.completionPercent}%).`,
  );
  if (taskStats.overdue.length > 0) {
    taskItems.push(
      `Overdue (${taskStats.overdue.length}): ${taskStats.overdue
        .slice(0, 3)
        .map((t) => `${t.title} (due ${t.dueDate})`)
        .join('; ')}.`,
    );
  }
  sections.push({ id: 'tasks', title: 'Daily Tasks & Priorities', items: taskItems });

  // 2. Calendar Events
  if (cfg.includeCalendar) {
    sections.push({
      id: 'calendar',
      title: "Today's Calendar",
      items:
        todayEvents.length > 0
          ? todayEvents.map((e) => `${e.startTime}–${e.endTime} · ${e.title}${e.source === 'google' ? ' (Google)' : ''}`)
          : ['No calendar events scheduled for today.'],
    });
  }

  // 3. Creator Schedule
  if (cfg.includeCreator) {
    const todayCreator = upcomingDeadlines.filter((c) => c.date === todayIso);
    const nextUpload = life.contentCalendar
      .filter((c) => c.status === 'pending' && c.stage === 'upload' && c.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const creatorItems: string[] = [];
    if (todayCreator.length > 0) {
      creatorItems.push(
        ...todayCreator.map((c) => `Today (${c.stage}): ${c.title}${c.time ? ` at ${c.time}` : ''}`),
      );
    }
    if (upcomingDeadlines.length > todayCreator.length) {
      creatorItems.push(
        ...upcomingDeadlines
          .filter((c) => c.date > todayIso)
          .slice(0, 3)
          .map((c) => `${c.date} (${c.stage}): ${c.title}`),
      );
    }
    if (nextUpload) {
      creatorItems.push(`Next planned upload: ${nextUpload.title} on ${nextUpload.date}.`);
    }
    if (creatorItems.length === 0) {
      creatorItems.push('No upcoming YouTube milestones scheduled in your Content Calendar yet.');
    }
    sections.push({ id: 'creator', title: 'YouTube Content Schedule', items: creatorItems });
  }

  // 4. Active Missions
  if (cfg.includeMissions) {
    sections.push({
      id: 'missions',
      title: 'Active KYROS Missions',
      items:
        activeMissions.length > 0
          ? activeMissions.map(
              (m) =>
                `${m.goal} — ${m.status.replace('_', ' ')} (${m.steps.filter((s) => s.status === 'completed').length}/${m.steps.length} steps)`,
            )
          : ['No active multi-step missions running right now.'],
    });
  }

  // 5. Reminders
  sections.push({
    id: 'reminders',
    title: 'Upcoming Reminders',
    items:
      activeReminders.length > 0
        ? activeReminders.slice(0, 4).map((r) => `${r.triggerDate} ${r.triggerTime} · ${r.title}`)
        : ['No pending reminders scheduled for today or tomorrow.'],
  });

  // 6. Study Manager (optional)
  if (cfg.includeStudy && study) {
    const studyToday = getTodayStudySummary(study, todayIso);
    sections.push({
      id: 'study',
      title: 'Study Manager Pulse',
      items: [
        `${studyToday.pendingCount} pending and ${studyToday.completedCount} completed study tasks (${studyToday.doneMinutes}/${studyToday.targetMinutes} min).`,
      ],
    });
  }

  // 7. Weather (ONLY when live weather provider returned real data)
  if (params.weatherSummary) {
    sections.push({
      id: 'weather',
      title: 'Local Weather',
      items: [params.weatherSummary],
    });
  }

  // Recommended first step (grounded strictly in real tasks/deadlines)
  const firstPriorityTask = taskStats.importantPending[0] || taskStats.overdue[0] || taskStats.pendingToday[0];
  const firstCreator = upcomingDeadlines[0];
  const recommendedFirstStep = firstPriorityTask
    ? `Start with "${firstPriorityTask.title}"${firstPriorityTask.dueTime ? ` (target ${firstPriorityTask.dueTime})` : ''}.`
    : firstCreator
      ? `Begin your ${firstCreator.stage} milestone: "${firstCreator.title}" (${firstCreator.date}).`
      : 'Your schedule is clear right now — ideal time to brainstorm a new video idea or review weekly goals.';

  const greeting = getTimeOfDayGreeting(now);
  const spokenParts: string[] = [
    `${greeting}, Sir. Today is ${dayLabel}.`,
    taskStats.pendingToday.length > 0
      ? `You have ${taskStats.pendingToday.length} pending ${taskStats.pendingToday.length === 1 ? 'task' : 'tasks'} scheduled for today${taskStats.overdue.length > 0 ? `, plus ${taskStats.overdue.length} overdue` : ''}.`
      : taskStats.overdue.length > 0
        ? `No new tasks are due today, though ${taskStats.overdue.length} earlier ${taskStats.overdue.length === 1 ? 'task remains' : 'tasks remain'} overdue.`
        : 'Your daily task list is clear for today.',
  ];

  if (cfg.includeCalendar) {
    if (todayEvents.length > 0) {
      spokenParts.push(
        `On your calendar: ${todayEvents.length} ${todayEvents.length === 1 ? 'event' : 'events'}, starting with ${todayEvents[0].title} at ${todayEvents[0].startTime}.`,
      );
    } else {
      spokenParts.push('Your calendar has no scheduled events today.');
    }
  }

  if (cfg.includeCreator && upcomingDeadlines.length > 0) {
    const nextC = upcomingDeadlines[0];
    spokenParts.push(
      nextC.date === todayIso
        ? `For YouTube, "${nextC.title}" is scheduled for ${nextC.stage} today.`
        : `Your next YouTube milestone is "${nextC.title}" on ${nextC.date}.`,
    );
  }

  if (activeMissions.length > 0) {
    spokenParts.push(
      `You also have ${activeMissions.length} active KYROS ${activeMissions.length === 1 ? 'mission' : 'missions'}.`,
    );
  }

  if (params.weatherSummary) {
    spokenParts.push(`Current weather in ${params.weatherSummary}.`);
  }

  spokenParts.push(`I recommend this first: ${recommendedFirstStep} Would you like me to start your daily plan?`);

  const spokenScript = spokenParts.join(' ');
  const summaryText = sections
    .map((sec) => `${sec.title}: ${sec.items.join(' ')}`)
    .join('\n');

  const record: DailyBriefingRecord = {
    id: uid('brief'),
    date: todayIso,
    dayLabel,
    generatedAt: now.getTime(),
    mode: cfg.deliveryMode,
    summaryText,
    spokenScript,
    sections,
    weatherSummary: params.weatherSummary || undefined,
    recommendedFirstStep,
  };

  kyrosAgentBus.publish({
    fromAgent: 'daily-briefing-agent',
    toAgent: 'primary-assistant',
    kind: 'briefing_ready',
    summary: `Prepared daily briefing for ${dayLabel}.`,
    payload: { briefingId: record.id, pendingToday: taskStats.pendingToday.length, eventsToday: todayEvents.length },
  });

  return record;
}

export function createInitialCreatorLifeState(todayIso = getTodayIso()): CreatorLifeState {
  const now = Date.now();
  return {
    creatorProfile: createDefaultCreatorProfile(),
    ideas: [],
    videoProjects: [],
    contentCalendar: [],
    creatorTasks: [],
    dailyTasks: [],
    calendarEvents: [],
    reminders: [],
    briefingHistory: [],
    briefingSettings: createDefaultBriefingSettings(),
    connectedAccounts: [
      {
        provider: 'google_calendar',
        status: 'disconnected',
        grantedScopes: [],
        requiredScopes: ['https://www.googleapis.com/auth/calendar.events'],
      },
      {
        provider: 'youtube',
        status: 'disconnected',
        grantedScopes: [],
        requiredScopes: ['https://www.googleapis.com/auth/youtube.readonly'],
      },
    ],
    missions: [],
    agentExecutions: [
      {
        id: `exec-init-${now.toString(36)}`,
        agentId: 'needle3-router',
        action: 'Initialize Personal & Creator Intelligence Subsystems',
        status: 'completed',
        summary: `Creator Intelligence, Daily Tasks, Calendar, Reminders & Briefing initialized (${todayIso}).`,
        timestamp: now,
      },
    ],
  };
}
