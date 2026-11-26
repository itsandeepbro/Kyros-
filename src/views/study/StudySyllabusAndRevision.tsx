import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  STAGE_KEYS,
  STAGE_LABELS,
  calculateChapterCompletion,
  getDueRevisions,
  getTodayIso,
} from '../../core/studyLogic';
import type {
  Chapter,
  DifficultyLevel,
  PriorityLevel,
  StudyProfile,
  StudyStageProgress,
  StudyState,
} from '../../types/kyros';

interface StudySyllabusProps {
  study: StudyState;
  onUpdateProfile: (patch: Partial<StudyProfile>) => void;
  onToggleStage: (chapterId: string, stage: keyof StudyStageProgress) => void;
  onToggleTopic: (chapterId: string, topicId: string) => void;
  onUpdateChapterMeta: (
    chapterId: string,
    patch: Partial<Pick<Chapter, 'confidence' | 'difficulty' | 'priority' | 'notes'>>,
  ) => void;
  onAddChapter: (chapter: {
    subjectId: string;
    title: string;
    difficulty: DifficultyLevel;
    priority: PriorityLevel;
    topics: string[];
  }) => void;
  onDeleteChapter: (chapterId: string) => void;
  onExportSyllabus: () => void;
  onImportSyllabus: (jsonText: string) => void;
}

export const StudySyllabusPanel: React.FC<StudySyllabusProps> = ({
  study,
  onUpdateProfile,
  onToggleStage,
  onToggleTopic,
  onUpdateChapterMeta,
  onAddChapter,
  onDeleteChapter,
  onExportSyllabus,
  onImportSyllabus,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubId, setNewSubId] = useState(study.subjects[0]?.id || 'sub-maths');
  const [newDifficulty, setNewDifficulty] = useState<DifficultyLevel>('Medium');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('Medium');
  const [newTopicsText, setNewTopicsText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visibleChapters =
    selectedSubject === 'all'
      ? study.chapters
      : study.chapters.filter((c) => c.subjectId === selectedSubject);

  const handleCreateChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const topics = newTopicsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    onAddChapter({
      subjectId: newSubId,
      title: newTitle.trim(),
      difficulty: newDifficulty,
      priority: newPriority,
      topics,
    });
    setNewTitle('');
    setNewTopicsText('');
    setShowAddForm(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportSyllabus(text);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import syllabus JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Academic Profile Bar */}
      <div className="kyros-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="syllabus-class" className="block text-[11px] text-slate-400 mb-1">
            Class
          </label>
          <input
            id="syllabus-class"
            type="text"
            value={study.profile.className}
            onChange={(e) => onUpdateProfile({ className: e.target.value })}
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="syllabus-board" className="block text-[11px] text-slate-400 mb-1">
            Board
          </label>
          <input
            id="syllabus-board"
            type="text"
            value={study.profile.board}
            onChange={(e) => onUpdateProfile({ board: e.target.value })}
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="syllabus-year" className="block text-[11px] text-slate-400 mb-1">
            Academic Year
          </label>
          <input
            id="syllabus-year"
            type="text"
            value={study.profile.academicYear}
            onChange={(e) => onUpdateProfile({ academicYear: e.target.value })}
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportSyllabus}
            className="flex-1 min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-slate-200 hover:border-cyan-400/50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-slate-200 hover:border-cyan-400/50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Import syllabus JSON file"
          />
        </div>
      </div>

      {importError && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3 text-xs text-rose-200">
          {importError}
        </div>
      )}

      {/* Subject Filter + Add Chapter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubject('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedSubject === 'all'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            All Subjects ({study.chapters.length})
          </button>
          {study.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubject(sub.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedSubject === sub.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Chapter</span>
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleCreateChapter} className="kyros-panel rounded-2xl p-4 space-y-3">
          <div className="text-xs font-medium text-cyan-200">New Syllabus Chapter (C → N → Q → T → R)</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5">
              <label htmlFor="ch-title" className="sr-only">
                Chapter title
              </label>
              <input
                id="ch-title"
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Chapter title (e.g. Arithmetic Progressions)"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Chapter subject"
                value={newSubId}
                onChange={(e) => setNewSubId(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
              >
                {study.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                aria-label="Chapter difficulty"
                value={newDifficulty}
                onChange={(e) => setNewDifficulty(e.target.value as DifficultyLevel)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                aria-label="Chapter priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="sm:col-span-9">
              <input
                type="text"
                value={newTopicsText}
                onChange={(e) => setNewTopicsText(e.target.value)}
                placeholder="Topics separated by commas (optional)"
                aria-label="Topics separated by commas"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-3 flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[36px] rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Chapter Cards with C -> N -> Q -> T -> R Pipeline */}
      <div className="space-y-3.5">
        {visibleChapters.map((chapter) => {
          const subject = study.subjects.find((s) => s.id === chapter.subjectId);
          const completion = calculateChapterCompletion(chapter);
          return (
            <article key={chapter.id} className="kyros-panel rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {subject?.name || 'Subject'} · {chapter.difficulty} · {chapter.priority} priority
                  </div>
                  <h3 className="font-display text-base font-semibold text-white mt-0.5">
                    {chapter.title}
                  </h3>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-tabular text-sm font-semibold text-cyan-300">
                    {completion}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteChapter(chapter.id)}
                    aria-label={`Delete chapter ${chapter.title}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* C -> N -> Q -> T -> R Interactive Stage Pipeline */}
              <div>
                <div className="text-[11px] text-slate-400 mb-2">
                  Study Method Pipeline (Concept → NCERT → Questions → Test → Revision)
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {STAGE_KEYS.map((stage) => {
                    const active = chapter.stages[stage];
                    return (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => onToggleStage(chapter.id, stage)}
                        aria-pressed={active}
                        aria-label={`${chapter.title} stage ${STAGE_LABELS[stage]}`}
                        className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex flex-col items-center justify-center ${
                          active
                            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                            : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        <span className="font-mono-tabular font-semibold">{stage}</span>
                        <span className="text-[10px] hidden sm:inline">{STAGE_LABELS[stage]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Topics Checklist & Confidence */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-800/80">
                <div className="md:col-span-7 space-y-1.5">
                  <div className="text-[11px] text-slate-400">Topic Checklist</div>
                  {chapter.topics.length === 0 ? (
                    <p className="text-xs text-slate-500">No sub-topics listed.</p>
                  ) : (
                    chapter.topics.map((topic) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onToggleTopic(chapter.id, topic.id)}
                        className="w-full flex items-center gap-2 text-left py-1 text-xs text-slate-200 hover:text-cyan-200 cursor-pointer"
                      >
                        {topic.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className={topic.completed ? 'line-through text-slate-500' : ''}>
                          {topic.title}
                        </span>
                      </button>
                    ))
                  )}
                </div>

                <div className="md:col-span-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Confidence Level</span>
                    <span className="font-mono-tabular text-cyan-300">{chapter.confidence} / 5</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={chapter.confidence}
                    aria-label={`Confidence level for ${chapter.title}`}
                    onChange={(e) =>
                      onUpdateChapterMeta(chapter.id, { confidence: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  {chapter.notes && (
                    <p className="text-xs text-slate-400 leading-relaxed">{chapter.notes}</p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

// --- F. REVISION ENGINE ---
interface StudyRevisionProps {
  study: StudyState;
  onCompleteRevision: (chapterId: string, confidenceAfter: number, questionsSolved: number) => void;
  onUpdateIntervals: (intervals: number[]) => void;
}

export const StudyRevisionPanel: React.FC<StudyRevisionProps> = ({
  study,
  onCompleteRevision,
  onUpdateIntervals,
}) => {
  const todayIso = getTodayIso();
  const dueChapters = getDueRevisions(study.chapters, todayIso);
  const [intervalsInput, setIntervalsInput] = useState(study.profile.revisionIntervalsDays.join(', '));
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [questionsSolved, setQuestionsSolved] = useState(8);
  const [confidenceAfter, setConfidenceAfter] = useState(4);

  const handleSaveIntervals = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = intervalsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 180);
    if (parsed.length > 0) {
      onUpdateIntervals(parsed);
    }
  };

  return (
    <div className="space-y-5">
      {/* Spaced Repetition Configuration */}
      <form
        onSubmit={handleSaveIntervals}
        className="kyros-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
      >
        <div className="flex-1">
          <label htmlFor="rev-intervals" className="block text-xs text-slate-300 font-medium">
            Spaced Revision Intervals (days)
          </label>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Weak confidence (≤ 2/5) automatically shortens the next interval to reinforce memory.
          </p>
          <input
            id="rev-intervals"
            type="text"
            value={intervalsInput}
            onChange={(e) => setIntervalsInput(e.target.value)}
            className="mt-2 w-full sm:max-w-xs rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-cyan-200 font-mono-tabular"
          />
        </div>
        <button
          type="submit"
          className="min-h-[38px] px-4 rounded-xl bg-slate-900 border border-cyan-500/30 text-xs font-medium text-cyan-200 hover:bg-slate-800 cursor-pointer shrink-0"
        >
          Update Intervals
        </button>
      </form>

      {/* Due Revision Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Revision Queue Due ({dueChapters.length})
          </h2>
          <span className="text-xs text-slate-400">Sorted by weak confidence first</span>
        </div>

        {dueChapters.length === 0 ? (
          <div className="kyros-panel rounded-2xl p-8 text-center">
            <p className="text-sm text-emerald-300 font-medium">All due revisions are up to date.</p>
            <p className="text-xs text-slate-400 mt-1">
              Upcoming spaced revisions will automatically appear here as due dates arrive.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {dueChapters.map((ch) => {
              const sub = study.subjects.find((s) => s.id === ch.subjectId);
              const isOpen = activeChapterId === ch.id;
              return (
                <div key={ch.id} className="kyros-panel rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-400">
                        {sub?.name || 'Subject'} · Due: {ch.nextRevisionDue || 'Ready now'} · Confidence{' '}
                        <span className="font-mono-tabular text-amber-300">{ch.confidence}/5</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-white mt-0.5">
                        {ch.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChapterId(isOpen ? null : ch.id);
                        setConfidenceAfter(Math.min(5, ch.confidence + 1));
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isOpen ? 'Close' : 'Log Revision'}</span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Practice Questions Solved
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={questionsSolved}
                          onChange={(e) => setQuestionsSolved(Number(e.target.value))}
                          className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Post-Revision Confidence ({confidenceAfter}/5)
                        </label>
                        <input
                          type="range"
                          min={1}
                          max={5}
                          value={confidenceAfter}
                          onChange={(e) => setConfidenceAfter(Number(e.target.value))}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onCompleteRevision(ch.id, confidenceAfter, questionsSolved);
                          setActiveChapterId(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        Complete & Schedule Next
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Revision History */}
      <section className="kyros-panel rounded-2xl p-4">
        <h3 className="font-display text-sm font-semibold text-white mb-3">
          Revision Completion History ({study.revisionHistory.length})
        </h3>
        {study.revisionHistory.length === 0 ? (
          <p className="text-xs text-slate-400">
            Completed revision sessions will be logged here with next spaced due dates.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/70 text-xs">
            {study.revisionHistory.slice(0, 8).map((log) => {
              const ch = study.chapters.find((c) => c.id === log.chapterId);
              return (
                <li key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-100 font-medium">{ch?.title || 'Chapter'}</div>
                    <div className="text-slate-400">
                      {log.questionsSolved} questions · Confidence {log.confidenceAfter}/5 · Next due{' '}
                      <span className="font-mono-tabular text-cyan-300">{log.nextDueDate}</span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-slate-500 shrink-0">
                    {new Date(log.completedAt).toLocaleDateString()}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
