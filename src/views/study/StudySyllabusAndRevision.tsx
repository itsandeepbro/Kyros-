import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  calculateChapterCompletion,
  calculateSubjectCompletion,
  deriveChapterStatus,
  getRevisionQueues,
  getTodayIso,
  isChapterMastered,
  STAGE_KEYS,
  STAGE_LABELS,
  SYLLABUS_STATUS_LABELS,
} from '../../core/studyLogic';
import type {
  Chapter,
  DifficultyLevel,
  PriorityLevel,
  StudyProfile,
  StudyStageProgress,
  StudyState,
  SyllabusItemStatus,
} from '../../types/kyros';

// ============================================================
// 1. SUBJECTS & SYLLABUS MANAGER
// ============================================================

export interface StudySyllabusPanelProps {
  study: StudyState;
  onUpdateProfile: (patch: Partial<StudyProfile>) => void;
  onToggleStage: (chapterId: string, stage: keyof StudyStageProgress) => void;
  onToggleTopic: (chapterId: string, topicId: string) => void;
  onAddChapterTopic: (chapterId: string, topicTitle: string) => void;
  onUpdateChapterStatus: (chapterId: string, status: SyllabusItemStatus) => void;
  onToggleChapterMastered: (chapterId: string, mastered: boolean, evidence?: string) => void;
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

const STATUS_STYLE: Record<SyllabusItemStatus, string> = {
  not_started: 'bg-slate-800/80 text-[#91A3B8] border-slate-700',
  in_progress: 'bg-[#20C8F5]/15 text-[#20C8F5] border-[#20C8F5]/35',
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  needs_revision: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
  test_pending: 'bg-[#987BFF]/15 text-[#987BFF] border-[#987BFF]/35',
};

export const StudySyllabusPanel: React.FC<StudySyllabusPanelProps> = ({
  study,
  onToggleStage,
  onToggleTopic,
  onAddChapterTopic,
  onUpdateChapterStatus,
  onToggleChapterMastered,
  onUpdateChapterMeta,
  onAddChapter,
  onDeleteChapter,
  onExportSyllabus,
  onImportSyllabus,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(study.subjects[0]?.id || 'all');
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(null);
  const [newTopicText, setNewTopicText] = useState<Record<string, string>>({});
  const [masteryEvidenceText, setMasteryEvidenceText] = useState<Record<string, string>>({});

  const [showAddChapter, setShowAddChapter] = useState(false);
  const [chSubjectId, setChSubjectId] = useState(study.subjects[0]?.id || '');
  const [chTitle, setChTitle] = useState('');
  const [chDifficulty, setChDifficulty] = useState<DifficultyLevel>('Medium');
  const [chPriority, setChPriority] = useState<PriorityLevel>('High');
  const [chTopicsRaw, setChTopicsRaw] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visibleChapters = useMemo(() => {
    if (selectedSubjectId === 'all') return study.chapters;
    return study.chapters.filter((c) => c.subjectId === selectedSubjectId);
  }, [study.chapters, selectedSubjectId]);

  const handleAddChapterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chTitle.trim() || !chSubjectId) return;
    const topics = chTopicsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onAddChapter({
      subjectId: chSubjectId,
      title: chTitle.trim(),
      difficulty: chDifficulty,
      priority: chPriority,
      topics,
    });
    setChTitle('');
    setChTopicsRaw('');
    setShowAddChapter(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportSyllabus(text);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5" data-testid="study-syllabus-panel">
      {/* Header & JSON Export/Import */}
      <section className="kyros-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[#F3F7FC]">
            {study.profile.board} · {study.profile.className} Syllabus ({study.profile.syllabusVersion})
          </div>
          <p className="text-xs text-[#91A3B8] mt-0.5">
            Track 5 statuses (Not Started, In Progress, Completed, Needs Revision, Test Pending). Marking a chapter Completed is separate from Mastery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddChapter((v) => !v)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Chapter</span>
          </button>
          <button
            type="button"
            onClick={onExportSyllabus}
            className="min-h-[40px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#F3F7FC] hover:border-[#20C8F5]/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#F3F7FC] hover:border-[#20C8F5]/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
        </div>
      </section>

      {/* Add Chapter Form */}
      {showAddChapter && (
        <form onSubmit={handleAddChapterSubmit} className="kyros-panel-elevated p-4 space-y-3">
          <div className="text-sm font-semibold text-[#F3F7FC]">New Chapter</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              value={chSubjectId}
              onChange={(e) => setChSubjectId(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              {study.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={chTitle}
              onChange={(e) => setChTitle(e.target.value)}
              placeholder="Chapter title"
              required
              className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-sm text-[#F3F7FC]"
            />
            <select
              value={chDifficulty}
              onChange={(e) => setChDifficulty(e.target.value as DifficultyLevel)}
              className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              <option value="Easy">Difficulty: Easy</option>
              <option value="Medium">Difficulty: Medium</option>
              <option value="Hard">Difficulty: Hard</option>
            </select>
            <select
              value={chPriority}
              onChange={(e) => setChPriority(e.target.value as PriorityLevel)}
              className="min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            >
              <option value="High">Priority: High</option>
              <option value="Medium">Priority: Medium</option>
              <option value="Low">Priority: Low</option>
            </select>
          </div>
          <input
            type="text"
            value={chTopicsRaw}
            onChange={(e) => setChTopicsRaw(e.target.value)}
            placeholder="Optional topics (comma-separated, e.g., Euclid's Lemma, Prime Factorisation)"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddChapter(false)}
              className="min-h-[38px] px-3 rounded-xl bg-[#0D1B2D] border border-slate-700 text-xs text-[#91A3B8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold cursor-pointer"
            >
              Create Chapter
            </button>
          </div>
        </form>
      )}

      {/* Subject Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedSubjectId('all')}
          className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer ${
            selectedSubjectId === 'all'
              ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
              : 'bg-[#0D1B2D] border-slate-800 text-[#91A3B8]'
          }`}
        >
          All ({study.chapters.length})
        </button>
        {study.subjects.map((sub) => {
          const pct = calculateSubjectCompletion(sub.id, study.chapters);
          const active = selectedSubjectId === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubjectId(sub.id)}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                  : 'bg-[#0D1B2D] border-slate-800 text-[#91A3B8] hover:text-white'
              }`}
            >
              {sub.name} {pct !== null ? `(${pct}%)` : '(0)'}
            </button>
          );
        })}
      </div>

      {/* Chapters List */}
      <div className="space-y-3">
        {visibleChapters.length === 0 ? (
          <div className="kyros-panel p-6 text-center text-xs text-[#91A3B8]">
            No chapters configured for this subject yet. Click &quot;Add Chapter&quot; to start tracking.
          </div>
        ) : (
          visibleChapters.map((ch) => {
            const status = deriveChapterStatus(ch);
            const pct = calculateChapterCompletion(ch);
            const mastered = isChapterMastered(ch, study.tests, study.mistakes);
            const expanded = expandedChapterId === ch.id;
            const subject = study.subjects.find((s) => s.id === ch.subjectId);

            return (
              <article key={ch.id} className="kyros-panel p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[#F3F7FC]">{ch.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium ${STATUS_STYLE[status]}`}
                      >
                        {SYLLABUS_STATUS_LABELS[status]}
                      </span>
                      {mastered && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-medium text-emerald-200 inline-flex items-center gap-1">
                          <Award className="w-3 h-3" />
                          <span>Mastered</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#91A3B8]">
                      <span>{subject?.name}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{pct}% syllabus</span>
                      <span>·</span>
                      <span>{ch.priority} priority</span>
                      {ch.nextRevisionDue && (
                        <>
                          <span>·</span>
                          <span className="font-mono-tabular">Next rev: {ch.nextRevisionDue}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${ch.title}`}
                      value={status}
                      onChange={(e) => onUpdateChapterStatus(ch.id, e.target.value as SyllabusItemStatus)}
                      className="min-h-[38px] px-2.5 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
                    >
                      {(Object.keys(SYLLABUS_STATUS_LABELS) as SyllabusItemStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {SYLLABUS_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setExpandedChapterId(expanded ? null : ch.id)}
                      aria-label={expanded ? 'Collapse chapter details' : 'Expand chapter details'}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#12243A] border border-slate-700 text-[#91A3B8] hover:text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* C -> N -> Q -> T -> R Stage Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {STAGE_KEYS.map((key) => {
                    const active = ch.stages[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onToggleStage(ch.id, key)}
                        className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                            : 'bg-[#07111F] border-slate-800 text-[#91A3B8] hover:text-white'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 text-[#20C8F5]" />}
                        <span>
                          {key}: {STAGE_LABELS[key]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Expanded Topics, Mastery Separation, Confidence & Notes */}
                {expanded && (
                  <div className="pt-3 border-t border-slate-800/80 space-y-4">
                    {/* Topics */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[#F3F7FC]">Topics ({ch.topics.length})</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {ch.topics.map((topic) => (
                          <label
                            key={topic.id}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#07111F] border border-slate-800 text-xs text-[#F3F7FC] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={topic.completed}
                              onChange={() => onToggleTopic(ch.id, topic.id)}
                              className="accent-[#20C8F5]"
                            />
                            <span className={topic.completed ? 'line-through text-[#91A3B8]' : ''}>
                              {topic.title}
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newTopicText[ch.id] || ''}
                          onChange={(e) =>
                            setNewTopicText((prev) => ({ ...prev, [ch.id]: e.target.value }))
                          }
                          placeholder="Add custom topic..."
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = (newTopicText[ch.id] || '').trim();
                            if (!val) return;
                            onAddChapterTopic(ch.id, val);
                            setNewTopicText((prev) => ({ ...prev, [ch.id]: '' }));
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#20C8F5] hover:border-[#20C8F5]/50 cursor-pointer"
                        >
                          Add Topic
                        </button>
                      </div>
                    </div>

                    {/* Mastery vs Completion Control */}
                    <div className="p-3 rounded-xl bg-[#07111F] border border-slate-800 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#F3F7FC]">
                            Mastery Verification (Separate from Completion)
                          </div>
                          <div className="text-[11px] text-[#91A3B8]">
                            Auto-verified when latest chapter test is ≥80% with 0 unresolved mistakes, or confirm manually with evidence below.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleChapterMastered(
                              ch.id,
                              !ch.mastered,
                              masteryEvidenceText[ch.id] || ch.masteryEvidence || 'Verified via timed practice',
                            )
                          }
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-medium cursor-pointer border ${
                            ch.mastered
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                              : 'bg-[#12243A] border-slate-700 text-[#F3F7FC]'
                          }`}
                        >
                          {ch.mastered ? 'Mastered (Undo)' : 'Confirm Mastered'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={masteryEvidenceText[ch.id] ?? ch.masteryEvidence ?? ''}
                        onChange={(e) =>
                          setMasteryEvidenceText((prev) => ({ ...prev, [ch.id]: e.target.value }))
                        }
                        placeholder="Mastery evidence (e.g., Scored 18/20 in chapter test on 12 Oct)"
                        className="w-full min-h-[36px] px-3 rounded-lg bg-[#0D1B2D] border border-slate-700/80 text-xs text-[#F3F7FC]"
                      />
                    </div>

                    {/* Confidence, Notes & Delete */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                      <div className="flex items-center gap-2 text-xs text-[#91A3B8]">
                        <span>Confidence:</span>
                        <select
                          value={ch.confidence}
                          onChange={(e) =>
                            onUpdateChapterMeta(ch.id, { confidence: Number(e.target.value) })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
                        >
                          <option value={0}>Unset</option>
                          <option value={1}>1 / 5</option>
                          <option value={2}>2 / 5</option>
                          <option value={3}>3 / 5</option>
                          <option value={4}>4 / 5</option>
                          <option value={5}>5 / 5</option>
                        </select>
                      </div>

                      <input
                        type="text"
                        value={ch.notes}
                        onChange={(e) => onUpdateChapterMeta(ch.id, { notes: e.target.value })}
                        placeholder="Chapter notes / formulas to watch..."
                        className="min-h-[36px] px-3 rounded-lg bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
                      />

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onDeleteChapter(ch.id)}
                          className="min-h-[36px] px-3 rounded-lg text-xs text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Chapter</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

// ============================================================
// 2. REVISION CENTER PANEL (OVERDUE / DUE TODAY / UPCOMING / RECENT)
// ============================================================

export interface StudyRevisionPanelProps {
  study: StudyState;
  onCompleteRevision: (
    chapterId: string,
    confidenceAfter: number,
    questionsSolved: number,
    notes?: string,
  ) => void;
  onStartRevisionTimer: (chapter: Chapter) => void;
  onUpdateIntervals: (intervals: number[]) => void;
}

export const StudyRevisionPanel: React.FC<StudyRevisionPanelProps> = ({
  study,
  onCompleteRevision,
  onStartRevisionTimer,
  onUpdateIntervals,
}) => {
  const todayIso = getTodayIso();
  const queues = useMemo(() => getRevisionQueues(study.chapters, todayIso), [study.chapters, todayIso]);

  const [confidenceMap, setConfidenceMap] = useState<Record<string, number>>({});
  const [questionsMap, setQuestionsMap] = useState<Record<string, number>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [intervalsDraft, setIntervalsDraft] = useState(
    study.profile.revisionIntervalsDays.join(', '),
  );

  const handleSaveIntervals = () => {
    const parsed = intervalsDraft
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 120);
    if (parsed.length > 0) {
      onUpdateIntervals(parsed);
    }
  };

  const renderQueueSection = (
    title: string,
    items: Chapter[],
    tone: 'rose' | 'amber' | 'cyan' | 'emerald',
    showAction: boolean,
  ) => {
    const toneClass =
      tone === 'rose'
        ? 'text-rose-300 border-rose-500/25'
        : tone === 'amber'
          ? 'text-amber-200 border-amber-400/25'
          : tone === 'emerald'
            ? 'text-emerald-300 border-emerald-400/25'
            : 'text-[#20C8F5] border-[#20C8F5]/25';

    return (
      <section className={`kyros-panel p-4 space-y-3 border ${toneClass.split(' ')[1]}`}>
        <div className="flex items-center justify-between">
          <h3 className={`text-sm font-semibold ${toneClass.split(' ')[0]}`}>
            {title} ({items.length})
          </h3>
        </div>
        {items.length === 0 ? (
          <div className="text-xs text-[#91A3B8]">Nothing in this queue.</div>
        ) : (
          <div className="space-y-2.5">
            {items.map((ch) => {
              const subject = study.subjects.find((s) => s.id === ch.subjectId);
              const conf = confidenceMap[ch.id] ?? (ch.confidence || 3);
              const qs = questionsMap[ch.id] ?? 10;
              const note = notesMap[ch.id] ?? '';
              return (
                <div
                  key={ch.id}
                  className="p-3 rounded-xl bg-[#07111F] border border-slate-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-[#F3F7FC]">{ch.title}</div>
                      <div className="text-[11px] text-[#91A3B8] font-mono-tabular">
                        {subject?.name} · Revised {ch.revisionCount}x
                        {ch.nextRevisionDue ? ` · Due ${ch.nextRevisionDue}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartRevisionTimer(ch)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#20C8F5]/15 border border-[#20C8F5]/35 text-xs font-medium text-[#20C8F5] hover:bg-[#20C8F5]/25 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Start Revision Timer</span>
                    </button>
                  </div>

                  {showAction && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
                      <select
                        value={conf}
                        onChange={(e) =>
                          setConfidenceMap((prev) => ({ ...prev, [ch.id]: Number(e.target.value) }))
                        }
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0D1B2D] border border-slate-700 text-xs text-[#F3F7FC]"
                      >
                        <option value={1}>Confidence 1/5</option>
                        <option value={2}>Confidence 2/5</option>
                        <option value={3}>Confidence 3/5</option>
                        <option value={4}>Confidence 4/5</option>
                        <option value={5}>Confidence 5/5</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={qs}
                        onChange={(e) =>
                          setQuestionsMap((prev) => ({ ...prev, [ch.id]: Number(e.target.value) }))
                        }
                        placeholder="Questions solved"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0D1B2D] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
                      />
                      <input
                        type="text"
                        value={note}
                        onChange={(e) =>
                          setNotesMap((prev) => ({ ...prev, [ch.id]: e.target.value }))
                        }
                        placeholder="Short revision note..."
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0D1B2D] border border-slate-700 text-xs text-[#F3F7FC]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onCompleteRevision(ch.id, conf, qs, note);
                          setNotesMap((prev) => ({ ...prev, [ch.id]: '' }));
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-500 text-[#07111F] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Revised</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-5" data-testid="study-revision-panel">
      {/* Spaced-Repetition Intervals Config */}
      <section className="kyros-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <RotateCcw className="w-5 h-5 text-[#20C8F5] shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-[#F3F7FC]">Spaced-Repetition Schedule</div>
            <p className="text-xs text-[#91A3B8]">
              Intervals in days after each revision (low confidence repeats sooner).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={intervalsDraft}
            onChange={(e) => setIntervalsDraft(e.target.value)}
            aria-label="Revision intervals in days"
            className="w-40 min-h-[38px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
          />
          <button
            type="button"
            onClick={handleSaveIntervals}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#12243A] border border-slate-700 text-xs font-medium text-[#20C8F5] cursor-pointer"
          >
            Save
          </button>
        </div>
      </section>

      {renderQueueSection('Overdue Revisions', queues.overdue, 'rose', true)}
      {renderQueueSection('Due Today', queues.dueToday, 'amber', true)}
      {renderQueueSection('Upcoming Revisions', queues.upcoming, 'cyan', false)}
      {renderQueueSection('Recently Revised (Last 7 Days)', queues.recentlyRevised, 'emerald', false)}

      {/* Recent Revision History */}
      {study.revisionHistory.length > 0 && (
        <section className="kyros-panel p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7FC]">
            <Clock className="w-4 h-4 text-[#20C8F5]" />
            <span>Revision Log ({study.revisionHistory.length})</span>
          </div>
          <div className="space-y-1.5">
            {study.revisionHistory.slice(0, 8).map((log) => {
              const ch = study.chapters.find((c) => c.id === log.chapterId);
              return (
                <div
                  key={log.id}
                  className="px-3 py-2 rounded-xl bg-[#07111F] border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-medium text-[#F3F7FC]">{ch?.title || 'Chapter'}</span>
                    {log.notes && <span className="text-[#91A3B8] ml-2">· {log.notes}</span>}
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#91A3B8]">
                    Conf {log.confidenceAfter}/5 · {log.questionsSolved} Qs · Next {log.nextDueDate}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
