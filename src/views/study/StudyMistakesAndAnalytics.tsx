import React, { useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Plus, RotateCcw, Trash2, Trophy } from 'lucide-react';
import {
  addDaysIso,
  calculateSubjectCompletion,
  calculateTestStats,
  getTodayIso,
  getUpcomingExams,
} from '../../core/studyLogic';
import type { ExamItem, MistakeEntry, MistakeType, StudyState, TestRecord } from '../../types/kyros';

const MISTAKE_TYPES: MistakeType[] = [
  'Conceptual mistake',
  'Calculation mistake',
  'Sign error',
  'Formula forgotten',
  'Misreading question',
  'Time management',
  'Presentation error',
];

// --- G. MISTAKE NOTEBOOK ---
interface MistakeNotebookProps {
  study: StudyState;
  onAddMistake: (entry: Omit<MistakeEntry, 'id'>) => void;
  onMarkMistakeMastered: (id: string) => void;
  onRescheduleMistakeRetry: (id: string, nextDate: string) => void;
  onDeleteMistake: (id: string) => void;
}

export const StudyMistakesPanel: React.FC<MistakeNotebookProps> = ({
  study,
  onAddMistake,
  onMarkMistakeMastered,
  onRescheduleMistakeRetry,
  onDeleteMistake,
}) => {
  const todayIso = getTodayIso();
  const [questionTopic, setQuestionTopic] = useState('');
  const [subjectId, setSubjectId] = useState(study.subjects[0]?.id || 'sub-maths');
  const [mistakeType, setMistakeType] = useState<MistakeType>('Sign error');
  const [correctMethod, setCorrectMethod] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'mastered'>('all');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionTopic.trim() || !correctMethod.trim()) return;
    onAddMistake({
      questionTopic: questionTopic.trim(),
      subjectId,
      mistakeType,
      correctMethod: correctMethod.trim(),
      personalNotes: personalNotes.trim(),
      date: todayIso,
      retryDate: addDaysIso(todayIso, 2),
      retryStatus: 'pending',
      retryCount: 0,
    });
    setQuestionTopic('');
    setCorrectMethod('');
    setPersonalNotes('');
  };

  const filtered = study.mistakes.filter((m) =>
    filterStatus === 'all' ? true : filterStatus === 'mastered' ? m.retryStatus === 'mastered' : m.retryStatus !== 'mastered',
  );

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="kyros-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-medium text-cyan-200">Log Mistake (Auto-Schedules Retry in +2 Days)</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <label htmlFor="mistake-topic" className="sr-only">
              Question or topic
            </label>
            <input
              id="mistake-topic"
              type="text"
              required
              value={questionTopic}
              onChange={(e) => setQuestionTopic(e.target.value)}
              placeholder="Question or topic where mistake happened"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Mistake subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
            >
              {study.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Mistake type"
              value={mistakeType}
              onChange={(e) => setMistakeType(e.target.value as MistakeType)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
            >
              {MISTAKE_TYPES.map((mt) => (
                <option key={mt} value={mt}>
                  {mt}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-6">
            <label htmlFor="mistake-method" className="sr-only">
              Correct method
            </label>
            <input
              id="mistake-method"
              type="text"
              required
              value={correctMethod}
              onChange={(e) => setCorrectMethod(e.target.value)}
              placeholder="Correct method / formula to remember"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              value={personalNotes}
              onChange={(e) => setPersonalNotes(e.target.value)}
              placeholder="Personal takeaway note (optional)"
              aria-label="Personal notes"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log</span>
            </button>
          </div>
        </div>
      </form>

      <div className="flex items-center gap-1.5">
        {(['all', 'pending', 'mastered'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilterStatus(status)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
              filterStatus === status
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'bg-slate-900/70 text-slate-400 border border-slate-800'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="kyros-panel rounded-2xl p-8 text-center text-sm text-slate-400">
            No mistakes recorded in this filter.
          </div>
        ) : (
          filtered.map((m) => {
            const sub = study.subjects.find((s) => s.id === m.subjectId);
            const mastered = m.retryStatus === 'mastered';
            return (
              <article key={m.id} className="kyros-panel rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">
                      {sub?.name || 'Subject'} · <span className="text-amber-300">{m.mistakeType}</span> · Logged{' '}
                      <span className="font-mono-tabular">{m.date}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-0.5">{m.questionTopic}</h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!mastered ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onMarkMistakeMastered(m.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mastered</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRescheduleMistakeRetry(m.id, addDaysIso(todayIso, 3))}
                          className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry +3d</span>
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-emerald-300 font-medium">Mastered</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteMistake(m.id)}
                      aria-label={`Delete mistake ${m.questionTopic}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 text-xs space-y-1">
                  <div>
                    <span className="text-cyan-300 font-medium">Correct Method: </span>
                    <span className="text-slate-200">{m.correctMethod}</span>
                  </div>
                  {m.personalNotes && (
                    <div className="text-slate-400">Note: {m.personalNotes}</div>
                  )}
                  {!mastered && (
                    <div className="text-amber-300/90 font-mono-tabular pt-1">
                      Scheduled retry: {m.retryDate}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

// --- H. TESTS & ANALYTICS ---
interface StudyAnalyticsProps {
  study: StudyState;
  onAddTest: (record: Omit<TestRecord, 'id'>) => void;
  onDeleteTest: (id: string) => void;
}

export const StudyAnalyticsPanel: React.FC<StudyAnalyticsProps> = ({
  study,
  onAddTest,
  onDeleteTest,
}) => {
  const todayIso = getTodayIso();
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(study.subjects[0]?.id || 'sub-maths');
  const [date, setDate] = useState(todayIso);
  const [maxMarks, setMaxMarks] = useState(40);
  const [obtainedMarks, setObtainedMarks] = useState(32);
  const [totalQuestions, setTotalQuestions] = useState(20);
  const [correctAnswers, setCorrectAnswers] = useState(16);
  const [timeTakenMinutes, setTimeTakenMinutes] = useState(60);
  const [mistakeNotes, setMistakeNotes] = useState('');

  const stats = calculateTestStats(study);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || maxMarks <= 0) return;
    onAddTest({
      title: title.trim(),
      date,
      subjectId,
      chapterIds: [],
      maxMarks: Math.max(1, maxMarks),
      obtainedMarks: Math.max(0, Math.min(maxMarks, obtainedMarks)),
      timeTakenMinutes: Math.max(1, timeTakenMinutes),
      totalQuestions: Math.max(1, totalQuestions),
      correctAnswers: Math.max(0, Math.min(totalQuestions, correctAnswers)),
      mistakeNotes: mistakeNotes.trim(),
    });
    setTitle('');
    setMistakeNotes('');
  };

  // Real SVG trend polyline from recorded tests only
  const sortedTests = [...study.tests].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-5">
      {/* Real KPI Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="kyros-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Tests Recorded</div>
          <div className="font-mono-tabular text-2xl font-semibold text-white mt-1">{stats.totalTests}</div>
        </div>
        <div className="kyros-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Average Score</div>
          <div className="font-mono-tabular text-2xl font-semibold text-cyan-300 mt-1">
            {stats.totalTests > 0 ? `${stats.averagePercentage}%` : '—'}
          </div>
        </div>
        <div className="kyros-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Question Accuracy</div>
          <div className="font-mono-tabular text-2xl font-semibold text-emerald-300 mt-1">
            {stats.totalTests > 0 ? `${stats.averageAccuracy}%` : '—'}
          </div>
        </div>
      </div>

      {/* Record Real Test Form */}
      <form onSubmit={handleSubmit} className="kyros-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-medium text-cyan-200">Record Real Test / Mock Assessment</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Test name (e.g. Maths Ch 4 Unit Test)"
              aria-label="Test title"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              aria-label="Test subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
            >
              {study.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <input
              type="date"
              value={date}
              aria-label="Test date"
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Obtained</label>
            <input
              type="number"
              min={0}
              value={obtainedMarks}
              onChange={(e) => setObtainedMarks(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Max Marks</label>
            <input
              type="number"
              min={1}
              value={maxMarks}
              onChange={(e) => setMaxMarks(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Correct Qs</label>
            <input
              type="number"
              min={0}
              value={correctAnswers}
              onChange={(e) => setCorrectAnswers(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Total Qs</label>
            <input
              type="number"
              min={1}
              value={totalQuestions}
              onChange={(e) => setTotalQuestions(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-400 mb-1">Time (min)</label>
            <input
              type="number"
              min={1}
              value={timeTakenMinutes}
              onChange={(e) => setTimeTakenMinutes(Number(e.target.value))}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Save Test
            </button>
          </div>
        </div>
      </form>

      {/* Honest Analytics Display */}
      {sortedTests.length === 0 ? (
        <div className="kyros-panel rounded-2xl p-8 text-center">
          <Trophy className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-200 font-medium">No test results recorded yet</p>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            KYROS never fabricates test scores or performance curves. Log your first practice test above to unlock real accuracy and subject-wise trend graphs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 kyros-panel rounded-2xl p-4">
            <h3 className="font-display text-sm font-semibold text-white mb-3">Score Trend (%)</h3>
            <svg viewBox="0 0 420 150" className="w-full h-40">
              {[25, 50, 75, 100].map((yVal) => {
                const y = 135 - (yVal / 100) * 115;
                return (
                  <g key={yVal}>
                    <line x1="28" y1={y} x2="405" y2={y} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                    <text x="4" y={y + 3} fill="#64748b" fontSize="9" fontFamily="monospace">
                      {yVal}
                    </text>
                  </g>
                );
              })}
              {sortedTests.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="2.5"
                  points={sortedTests
                    .map((t, idx) => {
                      const x = 35 + (idx / Math.max(1, sortedTests.length - 1)) * 360;
                      const pct = (t.obtainedMarks / t.maxMarks) * 100;
                      const y = 135 - (pct / 100) * 115;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              )}
              {sortedTests.map((t, idx) => {
                const x =
                  sortedTests.length === 1
                    ? 210
                    : 35 + (idx / Math.max(1, sortedTests.length - 1)) * 360;
                const pct = Math.round((t.obtainedMarks / t.maxMarks) * 100);
                const y = 135 - (pct / 100) * 115;
                return (
                  <g key={t.id}>
                    <circle cx={x} cy={y} r="4.5" fill="#22d3ee" />
                    <text x={x} y={y - 8} textAnchor="middle" fill="#e2e8f0" fontSize="9" fontFamily="monospace">
                      {pct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="lg:col-span-5 kyros-panel rounded-2xl p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">Subject Performance</h3>
            {stats.subjectAverages.map((row) => (
              <div key={row.subject.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200">{row.subject.name}</span>
                  <span className="font-mono-tabular text-cyan-300">
                    {row.avgPercent}% ({row.count} {row.count === 1 ? 'test' : 'tests'})
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${row.avgPercent}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-12 kyros-panel rounded-2xl divide-y divide-slate-800/80">
            {sortedTests.map((t) => {
              const sub = study.subjects.find((s) => s.id === t.subjectId);
              const pct = Math.round((t.obtainedMarks / t.maxMarks) * 100);
              const acc = Math.round((t.correctAnswers / t.totalQuestions) * 100);
              return (
                <div key={t.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="text-sm font-medium text-white">{t.title}</div>
                    <div className="text-slate-400 mt-0.5">
                      {sub?.name} · {t.date} · {t.obtainedMarks}/{t.maxMarks} ({pct}%) · Accuracy {acc}% ·{' '}
                      {t.timeTakenMinutes} min
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTest(t.id)}
                    aria-label={`Delete test ${t.title}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

// --- J. EXAM COUNTDOWN ---
interface StudyExamsProps {
  study: StudyState;
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
}

export const StudyExamsPanel: React.FC<StudyExamsProps> = ({ study, onAddExam, onDeleteExam }) => {
  const todayIso = getTodayIso();
  const [name, setName] = useState('');
  const [date, setDate] = useState(addDaysIso(todayIso, 14));
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([study.subjects[0]?.id || 'sub-maths']);
  const [notes, setNotes] = useState('');

  const upcoming = getUpcomingExams(study.exams, todayIso);

  const toggleSub = (id: string) => {
    setSelectedSubjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return;
    onAddExam({
      name: name.trim(),
      date,
      subjectIds: selectedSubjectIds.length ? selectedSubjectIds : study.subjects.map((s) => s.id),
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="kyros-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-medium text-cyan-200">Create Exam Countdown</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Exam name (e.g. Board Final Mathematics)"
              aria-label="Exam name"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="date"
              required
              value={date}
              aria-label="Exam date"
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white font-mono-tabular"
            />
          </div>
          <div className="sm:col-span-4 flex gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prep note (optional)"
              aria-label="Exam notes"
              className="flex-1 rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs cursor-pointer shrink-0"
            >
              Add
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-slate-400 mr-1">Subjects:</span>
          {study.subjects.map((sub) => {
            const active = selectedSubjectIds.includes(sub.id);
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => toggleSub(sub.id)}
                className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer ${
                  active
                    ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {upcoming.length === 0 ? (
          <div className="md:col-span-2 kyros-panel rounded-2xl p-8 text-center text-sm text-slate-400">
            No upcoming exams scheduled.
          </div>
        ) : (
          upcoming.map((exam) => {
            const linkedSubjects = study.subjects.filter((s) => exam.subjectIds.includes(s.id));
            const readiness =
              linkedSubjects.length > 0
                ? Math.round(
                    linkedSubjects.reduce(
                      (acc, s) => acc + calculateSubjectCompletion(s.id, study.chapters),
                      0,
                    ) / linkedSubjects.length,
                  )
                : 0;
            return (
              <article key={exam.id} className="kyros-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs text-violet-300 font-mono-tabular">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{exam.date}</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white mt-1">{exam.name}</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {linkedSubjects.map((s) => s.name).join(' · ') || 'All subjects'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-2xl font-bold text-cyan-300">
                      {exam.daysRemaining}
                    </div>
                    <div className="text-[11px] text-slate-400">days left</div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-400">Linked syllabus readiness</span>
                    <span className="font-mono-tabular text-slate-200">{readiness}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-400 to-cyan-400 rounded-full"
                      style={{ width: `${readiness}%` }}
                    />
                  </div>
                  {exam.notes && <p className="text-xs text-slate-400 mt-2.5">{exam.notes}</p>}
                </div>

                <div className="flex justify-end border-t border-slate-800/80 pt-2.5">
                  <button
                    type="button"
                    onClick={() => onDeleteExam(exam.id)}
                    aria-label={`Delete exam ${exam.name}`}
                    className="text-xs text-slate-500 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

// unused icon guard
void AlertTriangle;
