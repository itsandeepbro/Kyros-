import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { ProgressRing } from '../../components/ProgressRing';
import {
  addDaysIso,
  calculateChapterCompletion,
  calculateOverallSyllabusProgress,
  calculateSubjectCompletion,
  getDueRevisions,
  getTodayIso,
  getTodayStudySummary,
  getUpcomingExams,
  getWeakChapters,
} from '../../core/studyLogic';
import type {
  PriorityLevel,
  StudyState,
  StudySubTab,
  StudyTask,
  StudyTaskCategory,
  Subject,
} from '../../types/kyros';

const TASK_CATEGORIES: StudyTaskCategory[] = [
  'Concept learning',
  'NCERT reading',
  'Question practice',
  'PYQs',
  'Mock tests',
  'Revision',
  'Mistake correction',
  'School homework',
];

const SUBJECT_ACCENTS: Record<Subject['color'], string> = {
  cyan: 'text-cyan-300 border-cyan-500/25 bg-cyan-500/10',
  emerald: 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10',
  amber: 'text-amber-300 border-amber-500/25 bg-amber-500/10',
  violet: 'text-violet-300 border-violet-500/25 bg-violet-500/10',
  rose: 'text-rose-300 border-rose-500/25 bg-rose-500/10',
  sky: 'text-sky-300 border-sky-500/25 bg-sky-500/10',
};

interface StudyOverviewProps {
  study: StudyState;
  onSelectSubTab: (tab: StudySubTab) => void;
  onAddSubject: (name: string, color: Subject['color'], targetHours: number) => void;
  onStartFocus: (taskId?: string) => void;
}

export const StudyOverviewPanel: React.FC<StudyOverviewProps> = ({
  study,
  onSelectSubTab,
  onAddSubject,
  onStartFocus,
}) => {
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubColor, setNewSubColor] = useState<Subject['color']>('sky');
  const [newSubHours, setNewSubHours] = useState(5);

  const todayIso = getTodayIso();
  const overall = calculateOverallSyllabusProgress(study.chapters);
  const todaySummary = getTodayStudySummary(study, todayIso);
  const dueRevisions = getDueRevisions(study.chapters, todayIso);
  const weakChapters = getWeakChapters(study.chapters);
  const upcomingExams = getUpcomingExams(study.exams, todayIso);

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    onAddSubject(newSubName.trim(), newSubColor, Math.max(1, Number(newSubHours) || 4));
    setNewSubName('');
    setShowAddSubject(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Progress Hero matching Reference Image */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 kyros-panel rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <ProgressRing percent={overall.percentage} size={118} strokeWidth={10} accent="cyan" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Syllabus Progress</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {study.profile.className} · {study.profile.board} · {study.profile.academicYear}
              </p>
              <div className="mt-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-400">Completed chapters (≥80%)</span>
                  <span className="font-mono-tabular font-semibold text-emerald-300">
                    {overall.completedChapters}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-400">Pending chapters</span>
                  <span className="font-mono-tabular font-semibold text-amber-300">
                    {overall.pendingChapters}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="text-slate-400">Total chapters tracked</span>
                  <span className="font-mono-tabular font-semibold text-white">{overall.totalChapters}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <div className="kyros-panel rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400">Today’s Target</span>
            <div className="font-mono-tabular text-2xl font-semibold text-white mt-2">
              {(todaySummary.targetMinutes / 60).toFixed(1)} hrs
            </div>
            <span className="text-[11px] text-slate-400 mt-1">
              {todaySummary.pendingCount} pending · {todaySummary.completedCount} done
            </span>
          </div>

          <div className="kyros-panel rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400">Done Today</span>
            <div className="font-mono-tabular text-2xl font-semibold text-emerald-300 mt-2">
              {(todaySummary.doneMinutes / 60).toFixed(1)} hrs
            </div>
            <span className="text-[11px] text-slate-400 mt-1">
              {todaySummary.goalPercent}% of daily target
            </span>
          </div>

          <div className="kyros-panel rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400">Revision Due</span>
            <div className="font-mono-tabular text-2xl font-semibold text-cyan-300 mt-2">
              {dueRevisions.length}
            </div>
            <button
              type="button"
              onClick={() => onSelectSubTab('revision')}
              className="text-[11px] text-cyan-300 hover:text-cyan-200 text-left mt-1 cursor-pointer"
            >
              Open queue →
            </button>
          </div>

          <div className="kyros-panel rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400">Weak Chapters</span>
            <div className="font-mono-tabular text-2xl font-semibold text-amber-300 mt-2">
              {weakChapters.length}
            </div>
            <button
              type="button"
              onClick={() => onSelectSubTab('syllabus')}
              className="text-[11px] text-amber-300 hover:text-amber-200 text-left mt-1 cursor-pointer"
            >
              Inspect syllabus →
            </button>
          </div>
        </div>
      </section>

      {/* Subject Progress Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">Subject Progress</h2>
          <button
            type="button"
            onClick={() => setShowAddSubject((v) => !v)}
            className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-cyan-500/25 text-xs font-medium text-cyan-200 hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subject</span>
          </button>
        </div>

        {showAddSubject && (
          <form
            onSubmit={handleCreateSubject}
            className="kyros-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label htmlFor="new-subject-name" className="block text-xs text-slate-400 mb-1">
                Subject Name
              </label>
              <input
                id="new-subject-name"
                type="text"
                required
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="e.g. Computer Science"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label htmlFor="new-subject-color" className="block text-xs text-slate-400 mb-1">
                Accent
              </label>
              <select
                id="new-subject-color"
                value={newSubColor}
                onChange={(e) => setNewSubColor(e.target.value as Subject['color'])}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
              >
                <option value="cyan">Cyan</option>
                <option value="emerald">Emerald</option>
                <option value="amber">Amber</option>
                <option value="violet">Violet</option>
                <option value="rose">Rose</option>
                <option value="sky">Sky</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[38px] rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowAddSubject(false)}
                className="min-h-[38px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {study.subjects.map((subject) => {
            const pct = calculateSubjectCompletion(subject.id, study.chapters);
            const count = study.chapters.filter((c) => c.subjectId === subject.id).length;
            const pendingTasks = study.tasks.filter(
              (t) => t.subjectId === subject.id && t.status !== 'completed',
            ).length;
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => onSelectSubTab('syllabus')}
                className="kyros-panel rounded-2xl p-4 text-left hover:border-cyan-400/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-white">{subject.name}</span>
                  <span className={`font-mono-tabular text-sm font-semibold px-2 py-0.5 rounded-lg border ${SUBJECT_ACCENTS[subject.color]}`}>
                    {pct}%
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                  <span>{count} chapters</span>
                  <span>{pendingTasks} pending tasks</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Actions + Upcoming Tests & Weak Chapters */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 kyros-panel rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-white mb-3">Quick Actions</h3>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onStartFocus()}
              className="rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-400/45 p-3 flex flex-col items-center text-center gap-2 transition-colors cursor-pointer"
            >
              <Flame className="w-5 h-5 text-amber-400" />
              <span className="text-xs font-medium text-slate-200">Focus Mode</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSubTab('revision')}
              className="rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-400/45 p-3 flex flex-col items-center text-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-5 h-5 text-cyan-400" />
              <span className="text-xs font-medium text-slate-200">Revision Queue</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSubTab('analytics')}
              className="rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-400/45 p-3 flex flex-col items-center text-center gap-2 transition-colors cursor-pointer"
            >
              <Trophy className="w-5 h-5 text-violet-400" />
              <span className="text-xs font-medium text-slate-200">Mock Tests</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 kyros-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-base font-semibold text-white">Priority Focus Radar</h3>
            <button
              type="button"
              onClick={() => onSelectSubTab('coach')}
              className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Ask AI Coach</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
              <div className="text-slate-400 mb-2">Chapters needing reinforcement</div>
              {weakChapters.length === 0 ? (
                <p className="text-slate-500">No weak chapters flagged.</p>
              ) : (
                <ul className="space-y-1.5">
                  {weakChapters.slice(0, 3).map((ch) => (
                    <li key={ch.id} className="flex items-center justify-between gap-2 text-slate-200">
                      <span className="truncate">{ch.title}</span>
                      <span className="font-mono-tabular text-amber-300 shrink-0">
                        {calculateChapterCompletion(ch)}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
              <div className="text-slate-400 mb-2">Upcoming exams</div>
              {upcomingExams.length === 0 ? (
                <p className="text-slate-500">No upcoming exams scheduled.</p>
              ) : (
                <ul className="space-y-1.5">
                  {upcomingExams.slice(0, 3).map((ex) => (
                    <li key={ex.id} className="flex items-center justify-between gap-2 text-slate-200">
                      <span className="truncate">{ex.name}</span>
                      <span className="font-mono-tabular text-violet-300 shrink-0">{ex.daysRemaining}d left</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

// --- D. STUDY PLANNER ---
interface StudyPlannerProps {
  study: StudyState;
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocusTask: (taskId: string) => void;
  onAskCoachPlan: () => void;
}

export const StudyPlannerPanel: React.FC<StudyPlannerProps> = ({
  study,
  onAddTask,
  onToggleTask,
  onRescheduleTask,
  onDeleteTask,
  onStartFocusTask,
  onAskCoachPlan,
}) => {
  const todayIso = getTodayIso();
  const [viewMode, setViewMode] = useState<'today' | 'week' | 'calendar'>('today');
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(study.subjects[0]?.id || '');
  const [category, setCategory] = useState<StudyTaskCategory>('Question practice');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [reminderTime, setReminderTime] = useState('');

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, i));
  }, [todayIso]);

  const filteredTasks = useMemo(() => {
    if (viewMode === 'today') {
      return study.tasks.filter((t) => t.date === selectedDate);
    }
    if (viewMode === 'week') {
      const endWeek = addDaysIso(todayIso, 6);
      return study.tasks
        .filter((t) => t.date >= todayIso && t.date <= endWeek)
        .sort((a, b) => a.date.localeCompare(b.date));
    }
    return study.tasks.filter((t) => t.date === selectedDate);
  }, [study.tasks, viewMode, selectedDate, todayIso]);

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask({
      title: title.trim(),
      subjectId: subjectId || study.subjects[0]?.id || 'sub-maths',
      category,
      date: selectedDate,
      estimatedMinutes: Math.max(10, Number(estimatedMinutes) || 30),
      actualMinutes: 0,
      priority,
      status: 'pending',
      reminderTime: reminderTime || undefined,
      createdBy: 'user',
    });
    setTitle('');
    setReminderTime('');
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher & AI Plan Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-800">
          {(['today', 'week', 'calendar'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setViewMode(mode);
                if (mode === 'today') setSelectedDate(todayIso);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                viewMode === mode
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {mode === 'today' ? 'Today' : mode === 'week' ? 'This Week' : 'Calendar'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onAskCoachPlan}
          className="min-h-[38px] px-3.5 rounded-xl bg-violet-500/15 border border-violet-400/35 text-xs font-medium text-violet-200 hover:bg-violet-500/25 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Generate Daily Plan with AI Coach</span>
        </button>
      </div>

      {/* Horizontal Week/Calendar Selector */}
      {(viewMode === 'today' || viewMode === 'calendar') && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {weekDates.map((d) => {
            const dt = new Date(`${d}T00:00:00`);
            const dayName = dt.toLocaleDateString(undefined, { weekday: 'short' });
            const dayNum = dt.getDate();
            const count = study.tasks.filter((t) => t.date === d).length;
            const active = selectedDate === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`min-w-[74px] px-3 py-2 rounded-xl border text-center transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-white'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-[11px]">{dayName}</div>
                <div className="font-mono-tabular text-sm font-semibold mt-0.5">{dayNum}</div>
                <div className="text-[10px] text-cyan-300/80 font-mono-tabular mt-0.5">{count} tasks</div>
              </button>
            );
          })}
          {viewMode === 'calendar' && (
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/70 text-xs text-slate-300 shrink-0">
              <CalendarIcon className="w-3.5 h-3.5 text-cyan-400" />
              <input
                type="date"
                aria-label="Pick calendar date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs text-slate-100 focus:outline-none"
              />
            </label>
          )}
        </div>
      )}

      {/* Add Task Form */}
      <form onSubmit={handleSubmitTask} className="kyros-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-medium text-cyan-200">Add Study Task ({selectedDate})</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <label htmlFor="planner-task-title" className="sr-only">
              Task title
            </label>
            <input
              id="planner-task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Solve Quadratic Formula Set"
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="planner-subject" className="sr-only">
              Subject
            </label>
            <select
              id="planner-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-2 text-xs text-slate-100"
            >
              {study.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="planner-category" className="sr-only">
              Task category
            </label>
            <select
              id="planner-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as StudyTaskCategory)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-2 text-xs text-slate-100"
            >
              {TASK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="planner-minutes" className="block text-[11px] text-slate-400 mb-1">
              Duration (min)
            </label>
            <input
              id="planner-minutes"
              type="number"
              min={10}
              max={300}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="planner-priority" className="block text-[11px] text-slate-400 mb-1">
              Priority
            </label>
            <select
              id="planner-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-2 text-xs text-slate-100"
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="planner-reminder" className="block text-[11px] text-slate-400 mb-1">
              Reminder (optional)
            </label>
            <input
              id="planner-reminder"
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-2 text-xs text-slate-100 font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs hover:brightness-110 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          </div>
        </div>
      </form>

      {/* Task List */}
      <div className="kyros-panel rounded-2xl divide-y divide-slate-800/80">
        {filteredTasks.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-300">No tasks scheduled for this view.</p>
            <p className="text-xs text-slate-500 mt-1">Add a study block above or ask the AI Study Coach.</p>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const sub = study.subjects.find((s) => s.id === task.subjectId);
            const done = task.status === 'completed';
            return (
              <div
                key={task.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={done ? `Mark ${task.title} pending` : `Complete ${task.title}`}
                    className="mt-0.5 text-cyan-400 hover:text-cyan-300 cursor-pointer shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-500" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${done ? 'line-through text-slate-500' : 'text-slate-100'}`}>
                      {task.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{sub?.name || 'Study'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{task.estimatedMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.priority === 'High'
                            ? 'text-rose-300'
                            : task.priority === 'Medium'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }
                      >
                        {task.priority}
                      </span>
                      {viewMode === 'week' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{task.date}</span>
                        </>
                      )}
                      {task.reminderTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-cyan-300 font-mono-tabular">
                            <Clock className="w-3 h-3" />
                            {task.reminderTime}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  {!done && (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartFocusTask(task.id)}
                        className="min-h-[34px] px-3 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        Focus
                      </button>
                      <button
                        type="button"
                        onClick={() => onRescheduleTask(task.id, addDaysIso(task.date, 1))}
                        className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-700/80 text-xs text-slate-300 hover:text-white cursor-pointer"
                      >
                        +1 Day
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
