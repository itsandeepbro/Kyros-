import React, { useState } from 'react';
import { CheckCircle2, ListPlus, ListTree, Plus, Trash2 } from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import { buildRealisticDailySchedule, computeDailyTaskStats } from '../../core/dailyLifeAgents';
import { getTodayIso } from '../../core/studyLogic';
import type { CalendarEvent, DailyTask, DailyTaskCategory } from '../../types/creatorLife';

interface DailyTasksViewProps {
  tasks: DailyTask[];
  calendarEvents: CalendarEvent[];
  onAddNaturalTask: (input: string) => void;
  onToggleTaskComplete: (taskId: string) => void;
  onGenerateBreakdown: (taskId: string) => void;
  onToggleStepComplete: (taskId: string, stepId: string) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
  onBack: () => void;
}

const CATEGORIES: Array<'All' | DailyTaskCategory> = [
  'All',
  'Personal',
  'YouTube / Creator',
  'Study',
  'Work',
  'Reminders',
  'Other',
];

export const DailyTasksView: React.FC<DailyTasksViewProps> = ({
  tasks,
  calendarEvents,
  onAddNaturalTask,
  onToggleTaskComplete,
  onGenerateBreakdown,
  onToggleStepComplete,
  onRescheduleTask,
  onDeleteTask,
  onBack,
}) => {
  const [quickInput, setQuickInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DailyTaskCategory>('All');
  const todayIso = getTodayIso();
  const stats = computeDailyTaskStats(tasks, todayIso);
  const schedule = buildRealisticDailySchedule(tasks, calendarEvents, todayIso);

  const visibleTasks = tasks
    .filter((t) => categoryFilter === 'All' || t.category === categoryFilter)
    .sort((a, b) => `${a.status === 'completed' ? 1 : 0}-${a.dueDate}`.localeCompare(`${b.status === 'completed' ? 1 : 0}-${b.dueDate}`));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    onAddNaturalTask(quickInput.trim());
    setQuickInput('');
  };

  return (
    <div className="space-y-6" data-testid="daily-tasks-view">
      <MoreSubHeader
        title="Daily Tasks & Life Organizer"
        subtitle="Add tasks naturally in English or Hinglish, break big work into steps, and track completion"
        onBack={onBack}
      />

      {/* Quick Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="kyros-panel rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">Today Completion</div>
          <div className="font-mono-tabular text-xl font-semibold text-cyan-300 mt-1">
            {stats.completionPercent}%
          </div>
        </div>
        <div className="kyros-panel rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">Pending Today</div>
          <div className="font-mono-tabular text-xl font-semibold text-white mt-1">
            {stats.pendingToday.length}
          </div>
        </div>
        <div className="kyros-panel rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">Overdue</div>
          <div className="font-mono-tabular text-xl font-semibold text-amber-300 mt-1">
            {stats.overdue.length}
          </div>
        </div>
        <div className="kyros-panel rounded-2xl p-3.5">
          <div className="text-[11px] text-slate-400">All Tasks</div>
          <div className="font-mono-tabular text-xl font-semibold text-slate-200 mt-1">{tasks.length}</div>
        </div>
      </div>

      {/* Natural Language Quick Add */}
      <form onSubmit={handleSubmit} className="kyros-panel rounded-2xl p-4 flex flex-wrap gap-2.5">
        <label htmlFor="daily-task-quick-input" className="sr-only">
          Add a daily task in natural language
        </label>
        <input
          id="daily-task-quick-input"
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder='e.g. "Record video tomorrow at 5 PM" or "Edit thumbnail tonight urgent"'
          className="flex-1 min-w-[220px] rounded-xl bg-slate-900 border border-slate-700/80 px-3.5 py-2 text-xs text-white"
        />
        <button
          type="submit"
          className="min-h-[38px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      </form>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`min-h-[34px] px-3 rounded-xl border text-xs cursor-pointer ${
              categoryFilter === cat
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 border-slate-800 text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="space-y-3">
        {visibleTasks.length === 0 ? (
          <div className="kyros-panel rounded-2xl p-6 text-xs text-slate-400 flex items-center gap-3">
            <ListPlus className="w-5 h-5 text-cyan-400 shrink-0" />
            <span>No tasks in this category yet. Add one above or ask KYROS in chat or voice.</span>
          </div>
        ) : (
          visibleTasks.map((task) => (
            <div key={task.id} className="kyros-panel rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTaskComplete(task.id)}
                    aria-label={`Toggle task ${task.title}`}
                    className={`mt-0.5 cursor-pointer ${
                      task.status === 'completed' ? 'text-emerald-400' : 'text-slate-500 hover:text-cyan-300'
                    }`}
                  >
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        task.status === 'completed' ? 'line-through text-slate-500' : 'text-white'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                      {task.category} · {task.priority} · Due {task.dueDate}
                      {task.dueTime ? ` at ${task.dueTime}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onGenerateBreakdown(task.id)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ListTree className="w-3.5 h-3.5" />
                    <span>Break Down</span>
                  </button>
                  <input
                    type="date"
                    aria-label={`Due date for ${task.title}`}
                    value={task.dueDate}
                    onChange={(e) => onRescheduleTask(task.id, e.target.value)}
                    className="rounded-lg bg-slate-900 border border-slate-700/80 px-2 py-1 text-[11px] text-white font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {task.steps.length > 0 && (
                <div className="pl-8 space-y-1.5 border-t border-slate-800/70 pt-2.5 text-xs">
                  {task.steps.map((step) => (
                    <label key={step.id} className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={step.completed}
                        onChange={() => onToggleStepComplete(task.id, step.id)}
                        className="accent-cyan-400"
                      />
                      <span className={step.completed ? 'line-through text-slate-500' : ''}>{step.title}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Realistic Daily Schedule Block */}
      {schedule.length > 0 && (
        <section className="kyros-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">Suggested Today Schedule</h2>
          <ul className="space-y-2 text-xs">
            {schedule.map((slot, idx) => (
              <li
                key={`${slot.slot}-${idx}`}
                className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-mono-tabular text-cyan-300">{slot.slot}</span>
                <span className="text-slate-100 truncate flex-1 mx-2">{slot.title}</span>
                <span className="text-[10px] uppercase text-slate-400">{slot.kind}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
