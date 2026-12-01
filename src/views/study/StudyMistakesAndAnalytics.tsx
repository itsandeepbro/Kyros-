import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addDaysIso,
  buildDailyPerformanceMonitor,
  calculateTestStats,
  evaluateExamReadiness,
  getEvidenceBackedWeakTopics,
  getTodayIso,
  getUpcomingExams,
} from '../../core/studyLogic';
import type {
  ExamItem,
  MistakeEntry,
  MistakeType,
  StudyState,
  TestRecord,
} from '../../types/kyros';

function formatHoursMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins === 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ============================================================
// 1. TESTS, RESULTS & MISTAKES PANEL
// ============================================================

const MISTAKE_TYPES: MistakeType[] = [
  'Conceptual mistake',
  'Calculation mistake',
  'Sign error',
  'Formula forgotten',
  'Misreading question',
  'Time management',
  'Presentation error',
];

export interface StudyTestsPanelProps {
  study: StudyState;
  onAddTest: (record: Omit<TestRecord, 'id'>) => void;
  onDeleteTest: (id: string) => void;
  onAddMistake: (entry: Omit<MistakeEntry, 'id'>) => void;
  onMarkMistakeMastered: (id: string) => void;
  onRescheduleMistakeRetry: (id: string, nextDate: string) => void;
  onDeleteMistake: (id: string) => void;
}

export const StudyTestsPanel: React.FC<StudyTestsPanelProps> = ({
  study,
  onAddTest,
  onDeleteTest,
  onAddMistake,
  onMarkMistakeMastered,
  onRescheduleMistakeRetry,
  onDeleteMistake,
}) => {
  const todayIso = getTodayIso();
  const stats = useMemo(() => calculateTestStats(study), [study]);
  const weakTopics = useMemo(() => getEvidenceBackedWeakTopics(study), [study]);

  // Test form state
  const [testTitle, setTestTitle] = useState('');
  const [testSubjectId, setTestSubjectId] = useState(study.subjects[0]?.id || '');
  const [testChapterId, setTestChapterId] = useState('');
  const [testDate, setTestDate] = useState(todayIso);
  const [testSource, setTestSource] = useState<'offline' | 'quiz'>('offline');
  const [obtainedMarks, setObtainedMarks] = useState(34);
  const [maxMarks, setMaxMarks] = useState(40);
  const [totalQuestions, setTotalQuestions] = useState(20);
  const [correctAnswers, setCorrectAnswers] = useState(17);
  const [timeTaken, setTimeTaken] = useState(45);
  const [mistakeNotes, setMistakeNotes] = useState('');

  // Mistake form state
  const [mTopic, setMTopic] = useState('');
  const [mSubjectId, setMSubjectId] = useState(study.subjects[0]?.id || '');
  const [mChapterId, setMChapterId] = useState('');
  const [mType, setMType] = useState<MistakeType>('Conceptual mistake');
  const [mCorrectMethod, setMCorrectMethod] = useState('');
  const [mNotes, setMNotes] = useState('');

  const testSubjectChapters = useMemo(
    () => study.chapters.filter((c) => c.subjectId === testSubjectId),
    [study.chapters, testSubjectId],
  );
  const mistakeSubjectChapters = useMemo(
    () => study.chapters.filter((c) => c.subjectId === mSubjectId),
    [study.chapters, mSubjectId],
  );

  const handleAddTestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTitle.trim() || !testSubjectId || maxMarks <= 0) return;
    onAddTest({
      title: testTitle.trim(),
      date: testDate,
      subjectId: testSubjectId,
      chapterIds: testChapterId ? [testChapterId] : [],
      source: testSource,
      maxMarks: Math.max(1, Number(maxMarks)),
      obtainedMarks: Math.max(0, Math.min(Number(maxMarks), Number(obtainedMarks))),
      timeTakenMinutes: Math.max(1, Number(timeTaken) || 30),
      totalQuestions: Math.max(1, Number(totalQuestions) || 10),
      correctAnswers: Math.max(0, Math.min(Number(totalQuestions) || 10, Number(correctAnswers))),
      mistakeNotes: mistakeNotes.trim(),
    });
    setTestTitle('');
    setMistakeNotes('');
  };

  const handleAddMistakeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTopic.trim() || !mSubjectId) return;
    onAddMistake({
      questionTopic: mTopic.trim(),
      subjectId: mSubjectId,
      chapterId: mChapterId || undefined,
      mistakeType: mType,
      correctMethod: mCorrectMethod.trim() || 'Review NCERT derivation & worked example',
      personalNotes: mNotes.trim(),
      date: todayIso,
      retryDate: addDaysIso(todayIso, 3),
      retryStatus: 'pending',
      retryCount: 0,
    });
    setMTopic('');
    setMCorrectMethod('');
    setMNotes('');
  };

  const sortedTests = useMemo(
    () => [...study.tests].sort((a, b) => a.date.localeCompare(b.date)),
    [study.tests],
  );

  return (
    <div className="space-y-5" data-testid="study-tests-panel">
      {/* Honest KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Recorded Tests
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
            {stats.hasTests ? stats.totalTests : 'No test data yet'}
          </div>
          <div className="text-xs text-[#91A3B8] mt-1">
            {stats.hasTests ? 'From verified offline & practice attempts' : 'Log your first test below'}
          </div>
        </div>

        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Average Score
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#20C8F5]">
            {stats.averagePercentage !== null ? `${stats.averagePercentage}%` : '—'}
          </div>
          <div className="text-xs text-[#91A3B8] mt-1">
            {stats.trendDelta !== null
              ? `Latest change: ${stats.trendDelta >= 0 ? '+' : ''}${stats.trendDelta}%`
              : 'Need ≥2 tests for attempt trend'}
          </div>
        </div>

        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Evidence-Backed Weak Topics
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-amber-300">
            {weakTopics.length}
          </div>
          <div className="text-xs text-[#91A3B8] mt-1">
            Flagged only from mistakes, tests, or low self-rating
          </div>
        </div>
      </section>

      {/* Non-Shaming Grounded Note */}
      <div className="px-3.5 py-2.5 rounded-xl bg-[#0D1B2D] border border-slate-800 text-xs text-[#91A3B8] flex items-center gap-2">
        <Info className="w-4 h-4 text-[#20C8F5] shrink-0" />
        <span>
          Test results reflect specific attempts, not a permanent label. Map mistakes to chapters to turn errors into quick wins.
        </span>
      </div>

      {/* Real Attempt Trend Chart (only shown when >= 2 tests exist) */}
      {sortedTests.length >= 2 && (
        <section className="kyros-panel p-4 space-y-2.5">
          <div className="text-sm font-semibold text-[#F3F7FC]">Score Trend Across Recorded Attempts</div>
          <div className="overflow-x-auto">
            <svg viewBox="0 0 560 150" className="w-full min-w-[320px] h-36">
              {[25, 50, 75, 100].map((yVal) => {
                const y = 130 - yVal * 1.1;
                return (
                  <g key={yVal}>
                    <line x1="36" y1={y} x2="544" y2={y} stroke="#1E293B" strokeDasharray="3 3" />
                    <text x="6" y={y + 4} fill="#91A3B8" fontSize="10">
                      {yVal}%
                    </text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="#20C8F5"
                strokeWidth="2.5"
                points={sortedTests
                  .map((t, idx) => {
                    const x = 44 + (idx / Math.max(1, sortedTests.length - 1)) * 490;
                    const pct = t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0;
                    const y = 130 - pct * 1.1;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {sortedTests.map((t, idx) => {
                const x = 44 + (idx / Math.max(1, sortedTests.length - 1)) * 490;
                const pct = Math.round(t.maxMarks > 0 ? (t.obtainedMarks / t.maxMarks) * 100 : 0);
                const y = 130 - pct * 1.1;
                return (
                  <g key={t.id}>
                    <circle cx={x} cy={y} r="4.5" fill="#20C8F5" />
                    <text x={x} y={Math.max(14, y - 9)} textAnchor="middle" fill="#F3F7FC" fontSize="10">
                      {pct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}

      {/* Record Test Result Form */}
      <form onSubmit={handleAddTestSubmit} className="kyros-panel p-4 space-y-3" data-testid="log-test-form">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
          <ClipboardCheck className="w-4 h-4 text-[#20C8F5]" />
          <span>Log Offline Test or Chapter Check</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={testTitle}
            onChange={(e) => setTestTitle(e.target.value)}
            placeholder="Test title (e.g., Maths Unit Test 2)"
            required
            className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-sm text-[#F3F7FC]"
          />
          <select
            value={testSubjectId}
            onChange={(e) => {
              setTestSubjectId(e.target.value);
              setTestChapterId('');
            }}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            {study.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={testChapterId}
            onChange={(e) => setTestChapterId(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="">All / General Chapters</option>
            {testSubjectChapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            value={obtainedMarks}
            onChange={(e) => setObtainedMarks(Number(e.target.value))}
            aria-label="Obtained marks"
            placeholder="Marks obtained"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <input
            type="number"
            min={1}
            value={maxMarks}
            onChange={(e) => setMaxMarks(Number(e.target.value))}
            aria-label="Maximum marks"
            placeholder="Max marks"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <input
            type="date"
            value={testDate}
            onChange={(e) => setTestDate(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <select
            value={testSource}
            onChange={(e) => setTestSource(e.target.value as 'offline' | 'quiz')}
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            <option value="offline">Offline / School Test</option>
            <option value="quiz">Self-Check Quiz</option>
          </select>
          <input
            type="number"
            min={1}
            value={totalQuestions}
            onChange={(e) => setTotalQuestions(Number(e.target.value))}
            aria-label="Total questions"
            placeholder="Total Qs"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <input
            type="number"
            min={0}
            value={correctAnswers}
            onChange={(e) => setCorrectAnswers(Number(e.target.value))}
            aria-label="Correct answers"
            placeholder="Correct Qs"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <input
            type="number"
            min={5}
            value={timeTaken}
            onChange={(e) => setTimeTaken(Number(e.target.value))}
            aria-label="Time taken in minutes"
            placeholder="Minutes"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold hover:brightness-110 cursor-pointer"
          >
            Save Test Result
          </button>
        </div>
        <input
          type="text"
          value={mistakeNotes}
          onChange={(e) => setMistakeNotes(e.target.value)}
          placeholder="Notes on where marks were lost (optional)"
          className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
        />
      </form>

      {/* Recorded Tests List */}
      {study.tests.length > 0 && (
        <section className="kyros-panel p-4 space-y-2.5">
          <div className="text-sm font-semibold text-[#F3F7FC]">Recorded Test History</div>
          <div className="space-y-2">
            {[...study.tests]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((t) => {
                const sub = study.subjects.find((s) => s.id === t.subjectId);
                const pct = t.maxMarks > 0 ? Math.round((t.obtainedMarks / t.maxMarks) * 100) : 0;
                return (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#07111F] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[#F3F7FC]">{t.title}</div>
                      <div className="text-[11px] text-[#91A3B8] font-mono-tabular mt-0.5">
                        {sub?.name} · {t.date} · {t.obtainedMarks}/{t.maxMarks} ({pct}%) · {t.timeTakenMinutes}m
                      </div>
                      {t.mistakeNotes && (
                        <div className="text-[11px] text-amber-200/80 mt-0.5">{t.mistakeNotes}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTest(t.id)}
                      aria-label={`Delete test ${t.title}`}
                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#91A3B8] hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Evidence-Backed Weak Topics & Mistake Notebook */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="kyros-panel p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
            <AlertTriangle className="w-4 h-4 text-amber-300" />
            <span>Weak Topics (Evidence-Backed)</span>
          </div>
          {weakTopics.length === 0 ? (
            <div className="text-xs text-[#91A3B8]">
              No weak topics flagged yet. Log test scores, mistakes, or low chapter confidence to surface targeted practice.
            </div>
          ) : (
            <div className="space-y-2">
              {weakTopics.map((w) => {
                const sub = study.subjects.find((s) => s.id === w.subjectId);
                return (
                  <div key={w.id} className="p-3 rounded-xl bg-[#07111F] border border-amber-400/25 text-xs">
                    <div className="font-medium text-[#F3F7FC]">
                      {sub?.name}: {w.title}
                    </div>
                    <div className="text-[11px] text-amber-200/85 mt-1">{w.reasons.join(' · ')}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mistake Logger */}
        <form onSubmit={handleAddMistakeSubmit} className="kyros-panel p-4 space-y-2.5">
          <div className="text-sm font-semibold text-[#F3F7FC]">Log Mistake to Chapter</div>
          <input
            type="text"
            value={mTopic}
            onChange={(e) => setMTopic(e.target.value)}
            placeholder="Question or concept where mistake occurred"
            required
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={mSubjectId}
              onChange={(e) => {
                setMSubjectId(e.target.value);
                setMChapterId('');
              }}
              className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              {study.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={mChapterId}
              onChange={(e) => setMChapterId(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              <option value="">Link Chapter (optional)</option>
              {mistakeSubjectChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <select
            value={mType}
            onChange={(e) => setMType(e.target.value as MistakeType)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          >
            {MISTAKE_TYPES.map((mt) => (
              <option key={mt} value={mt}>
                {mt}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={mCorrectMethod}
            onChange={(e) => setMCorrectMethod(e.target.value)}
            placeholder="Correct method / takeaway"
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
          <button
            type="submit"
            className="w-full min-h-[40px] rounded-xl bg-[#12243A] border border-[#20C8F5]/40 text-xs font-semibold text-[#20C8F5] hover:bg-[#20C8F5]/15 cursor-pointer"
          >
            Log Mistake (Schedules Retry in 3 Days)
          </button>
        </form>
      </section>

      {/* Active Mistakes List */}
      {study.mistakes.length > 0 && (
        <section className="kyros-panel p-4 space-y-2.5">
          <div className="text-sm font-semibold text-[#F3F7FC]">Mistake Notebook ({study.mistakes.length})</div>
          <div className="space-y-2">
            {study.mistakes.map((m) => {
              const sub = study.subjects.find((s) => s.id === m.subjectId);
              const mastered = m.retryStatus === 'mastered';
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-[#07111F] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#F3F7FC]">
                      {m.questionTopic}{' '}
                      <span className="text-[11px] text-[#91A3B8]">
                        ({sub?.name} · {m.mistakeType})
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-300/90 mt-0.5">Fix: {m.correctMethod}</div>
                    <div className="text-[11px] text-[#91A3B8] font-mono-tabular mt-0.5">
                      Retry due: {m.retryDate} · Status: {m.retryStatus}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!mastered && (
                      <>
                        <button
                          type="button"
                          onClick={() => onMarkMistakeMastered(m.id)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mastered</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRescheduleMistakeRetry(m.id, addDaysIso(todayIso, 2))}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#12243A] border border-slate-700 text-[#91A3B8] cursor-pointer"
                        >
                          +2d
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteMistake(m.id)}
                      aria-label="Delete mistake"
                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#91A3B8] hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

// ============================================================
// 2. DAILY PERFORMANCE MONITOR PANEL (VERIFIED RECORDED DATA ONLY)
// ============================================================

export interface StudyPerformanceMonitorPanelProps {
  study: StudyState;
  onStartTimer: () => void;
}

export const StudyPerformanceMonitorPanel: React.FC<StudyPerformanceMonitorPanelProps> = ({
  study,
  onStartTimer,
}) => {
  const todayIso = getTodayIso();
  const report = useMemo(() => buildDailyPerformanceMonitor(study, todayIso), [study, todayIso]);

  const maxDayMin = Math.max(30, ...report.last7Days.map((d) => Math.max(d.verifiedMinutes, d.plannedMinutes)));
  const maxWeekMin = Math.max(60, ...report.last4Weeks.map((w) => w.verifiedMinutes));

  return (
    <div className="space-y-5" data-testid="study-performance-panel">
      {/* Top Verified Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Today Verified
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#20C8F5]">
            {report.hasSessions ? formatHoursMinutes(report.todayVerifiedMinutes) : 'No sessions'}
          </div>
          <div className="text-[11px] text-[#91A3B8] mt-1">
            Planned today: {formatHoursMinutes(report.plannedMinutesToday)}
          </div>
        </div>

        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Last 7 Days
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
            {report.hasSessions ? formatHoursMinutes(report.weekVerifiedMinutes) : '—'}
          </div>
          <div className="text-[11px] text-[#91A3B8] mt-1">Excludes paused time</div>
        </div>

        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Total Accumulated
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
            {report.hasSessions ? formatHoursMinutes(report.totalAccumulatedVerifiedMinutes) : '—'}
          </div>
          <div className="text-[11px] text-[#91A3B8] mt-1">
            {report.completedSessionsCount} verified session(s)
          </div>
        </div>

        <div className="kyros-panel p-4">
          <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
            Tasks Today
          </div>
          <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F3F7FC]">
            {report.plannedTasksToday > 0
              ? `${report.completedTasksToday}/${report.plannedTasksToday}`
              : 'None'}
          </div>
          <div className="text-[11px] text-[#91A3B8] mt-1">
            Missed: {report.missedTasksTotal} · Rescheduled: {report.rescheduledTasksTotal}
          </div>
        </div>
      </section>

      {!report.hasSessions ? (
        <section className="kyros-panel p-6 text-center space-y-3">
          <Activity className="w-7 h-7 text-[#20C8F5] mx-auto" />
          <div className="text-base font-semibold text-[#F3F7FC]">No study sessions recorded yet</div>
          <p className="text-xs text-[#91A3B8] max-w-md mx-auto leading-relaxed">
            Daily Performance Monitor shows only verified focus sessions from your Study Session Timer. Planned minutes are never counted as completed study time.
          </p>
          <button
            type="button"
            onClick={onStartTimer}
            className="min-h-[42px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold cursor-pointer"
          >
            Open Study Timer
          </button>
        </section>
      ) : (
        <>
          {/* 7-Day Daily Trend (Verified vs Planned) */}
          <section className="kyros-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
                <BarChart3 className="w-4 h-4 text-[#20C8F5]" />
                <span>7-Day Verified Focus Trend</span>
              </div>
              <span className="text-[11px] text-[#91A3B8]">Cyan = Verified · Slate = Planned</span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
              {report.last7Days.map((day) => {
                const vH = Math.round((day.verifiedMinutes / maxDayMin) * 100);
                const pH = Math.round((day.plannedMinutes / maxDayMin) * 100);
                return (
                  <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className="text-[10px] font-mono-tabular text-[#20C8F5]">
                      {day.verifiedMinutes > 0 ? `${day.verifiedMinutes}m` : ''}
                    </div>
                    <div className="w-full flex items-end justify-center gap-1 h-24">
                      <div
                        className="w-3 rounded-t-md bg-slate-700/70"
                        style={{ height: `${Math.max(day.plannedMinutes > 0 ? 6 : 0, pH)}%` }}
                        title={`Planned: ${day.plannedMinutes}m`}
                      />
                      <div
                        className="w-3 rounded-t-md bg-[#20C8F5]"
                        style={{ height: `${Math.max(day.verifiedMinutes > 0 ? 6 : 0, vH)}%` }}
                        title={`Verified: ${day.verifiedMinutes}m`}
                      />
                    </div>
                    <div className="text-[11px] text-[#91A3B8] font-mono-tabular">{day.label}</div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Breakdown by Subject & Session Type + 4-Week Trend */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="kyros-panel p-4 space-y-2.5">
              <div className="text-sm font-semibold text-[#F3F7FC]">By Subject</div>
              {report.bySubject.length === 0 ? (
                <div className="text-xs text-[#91A3B8]">No subject-linked sessions yet.</div>
              ) : (
                <div className="space-y-2">
                  {report.bySubject.map((row) => {
                    const pct = Math.round(
                      (row.minutes / Math.max(1, report.totalAccumulatedVerifiedMinutes)) * 100,
                    );
                    return (
                      <div key={row.subject.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#F3F7FC]">{row.subject.name}</span>
                          <span className="font-mono-tabular text-[#91A3B8]">
                            {formatHoursMinutes(row.minutes)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#07111F] overflow-hidden">
                          <div className="h-full bg-[#20C8F5]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="kyros-panel p-4 space-y-2.5">
              <div className="text-sm font-semibold text-[#F3F7FC]">By Session Type</div>
              <div className="space-y-2">
                {report.bySessionType.map((row) => (
                  <div
                    key={row.type}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#07111F] border border-slate-800 text-xs"
                  >
                    <span className="text-[#F3F7FC]">{row.label}</span>
                    <span className="font-mono-tabular text-[#20C8F5]">
                      {formatHoursMinutes(row.minutes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="kyros-panel p-4 space-y-2.5">
              <div className="text-sm font-semibold text-[#F3F7FC]">4-Week Trend</div>
              <div className="space-y-2">
                {report.last4Weeks.map((wk) => {
                  const pct = Math.round((wk.verifiedMinutes / maxWeekMin) * 100);
                  return (
                    <div key={wk.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#91A3B8]">{wk.label}</span>
                        <span className="font-mono-tabular text-[#F3F7FC]">
                          {formatHoursMinutes(wk.verifiedMinutes)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#07111F] overflow-hidden">
                        <div className="h-full bg-[#987BFF]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

// ============================================================
// 3. EXAM PLANNER & EXPLAINABLE READINESS PANEL
// ============================================================

export interface StudyExamsPanelProps {
  study: StudyState;
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
}

export const StudyExamsPanel: React.FC<StudyExamsPanelProps> = ({
  study,
  onAddExam,
  onDeleteExam,
}) => {
  const todayIso = getTodayIso();
  const upcoming = useMemo(() => getUpcomingExams(study.exams, todayIso), [study.exams, todayIso]);

  const [name, setName] = useState('');
  const [date, setDate] = useState(study.profile.preBoardDate || addDaysIso(todayIso, 30));
  const [notes, setNotes] = useState('');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>(
    study.subjects.map((s) => s.id),
  );

  const handleToggleSubject = (id: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return;
    onAddExam({
      name: name.trim(),
      date,
      subjectIds: selectedSubjectIds.length > 0 ? selectedSubjectIds : study.subjects.map((s) => s.id),
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
  };

  return (
    <div className="space-y-5" data-testid="study-exams-panel">
      {/* Upcoming Exams with Transparent Readiness Formula */}
      <section className="space-y-3">
        {upcoming.length === 0 ? (
          <div className="kyros-panel p-6 text-center text-xs text-[#91A3B8]">
            No upcoming exams scheduled. Add your pre-board or unit tests below.
          </div>
        ) : (
          upcoming.map((exam) => {
            const readiness = evaluateExamReadiness(exam, study, todayIso);
            return (
              <article key={exam.id} className="kyros-panel p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-[#987BFF]" />
                      <h3 className="text-base font-semibold text-[#F3F7FC]">{exam.name}</h3>
                    </div>
                    <div className="text-xs text-[#91A3B8] font-mono-tabular mt-1">
                      Date: {exam.date} · {exam.daysRemaining} days remaining
                    </div>
                    {exam.notes && <p className="text-xs text-[#91A3B8] mt-1">{exam.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteExam(exam.id)}
                    aria-label={`Delete exam ${exam.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-xl text-[#91A3B8] hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Readiness Breakdown (NEVER fabricated) */}
                <div className="p-3.5 rounded-xl bg-[#07111F] border border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F3F7FC]">Exam Readiness</span>
                    {readiness.available ? (
                      <span className="font-mono-tabular text-base font-bold text-[#20C8F5]">
                        {readiness.scorePercent}%
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] font-medium text-amber-200">
                        Insufficient data
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="px-3 py-2 rounded-lg bg-[#0D1B2D] border border-slate-800">
                      <div className="text-[11px] text-[#91A3B8]">Syllabus (40%)</div>
                      <div className="font-mono-tabular text-[#F3F7FC] font-medium mt-0.5">
                        {readiness.components.syllabusCompletionPercent !== null
                          ? `${readiness.components.syllabusCompletionPercent}% (${readiness.pendingChaptersCount} pending)`
                          : 'Not configured'}
                      </div>
                    </div>
                    <div className="px-3 py-2 rounded-lg bg-[#0D1B2D] border border-slate-800">
                      <div className="text-[11px] text-[#91A3B8]">Revisions (25%)</div>
                      <div className="font-mono-tabular text-[#F3F7FC] font-medium mt-0.5">
                        {readiness.components.revisionCoveragePercent !== null
                          ? `${readiness.components.revisionCoveragePercent}% (${readiness.revisionBacklogCount} due)`
                          : 'Not configured'}
                      </div>
                    </div>
                    <div className="px-3 py-2 rounded-lg bg-[#0D1B2D] border border-slate-800">
                      <div className="text-[11px] text-[#91A3B8]">Tests Avg (35%)</div>
                      <div className="font-mono-tabular text-[#F3F7FC] font-medium mt-0.5">
                        {readiness.components.testAveragePercent !== null
                          ? `${readiness.components.testAveragePercent}% (${readiness.testsRecordedCount} test)`
                          : 'No test data yet'}
                      </div>
                    </div>
                  </div>

                  {!readiness.available && readiness.missingInputs.length > 0 && (
                    <div className="text-[11px] text-amber-200/90">
                      Missing: {readiness.missingInputs.join(' · ')}
                    </div>
                  )}
                  <div className="text-[11px] text-[#91A3B8]">{readiness.formulaDescription}</div>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Add Exam Form */}
      <form onSubmit={handleSubmit} className="kyros-panel p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
          <Plus className="w-4 h-4 text-[#20C8F5]" />
          <span>Schedule Exam</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Exam name (e.g., CBSE Board Final)"
            required
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-sm text-[#F3F7FC]"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Syllabus scope / notes"
            className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {study.subjects.map((s) => {
            const active = selectedSubjectIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleToggleSubject(s.id)}
                className={`min-h-[34px] px-2.5 rounded-lg border text-xs cursor-pointer ${
                  active
                    ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                    : 'bg-[#07111F] border-slate-800 text-[#91A3B8]'
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
        <button
          type="submit"
          className="min-h-[40px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold cursor-pointer"
        >
          Add Exam
        </button>
      </form>
    </div>
  );
};
