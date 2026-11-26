import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  Flame,
  LayoutGrid,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { StudyOverviewPanel, StudyPlannerPanel } from './study/StudyOverviewAndPlanner';
import { StudyRevisionPanel, StudySyllabusPanel } from './study/StudySyllabusAndRevision';
import {
  StudyAnalyticsPanel,
  StudyExamsPanel,
  StudyMistakesPanel,
} from './study/StudyMistakesAndAnalytics';
import {
  StudyCoachPanel,
  StudyFocusPanel,
  type FocusTimerState,
} from './study/StudyFocusAndCoach';
import type {
  Chapter,
  DifficultyLevel,
  ExamItem,
  MistakeEntry,
  PriorityLevel,
  StudyProfile,
  StudyStageProgress,
  StudyState,
  StudySubTab,
  StudyTask,
  Subject,
  TestRecord,
} from '../types/kyros';

interface StudyManagerViewProps {
  study: StudyState;
  activeTab: StudySubTab;
  focusTimer: FocusTimerState;
  onSelectTab: (tab: StudySubTab) => void;
  onAddSubject: (name: string, color: Subject['color'], targetHours: number) => void;
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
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
  onCompleteRevision: (chapterId: string, confidenceAfter: number, questionsSolved: number) => void;
  onUpdateRevisionIntervals: (intervals: number[]) => void;
  onAddMistake: (entry: Omit<MistakeEntry, 'id'>) => void;
  onMarkMistakeMastered: (id: string) => void;
  onRescheduleMistakeRetry: (id: string, nextDate: string) => void;
  onDeleteMistake: (id: string) => void;
  onAddTest: (record: Omit<TestRecord, 'id'>) => void;
  onDeleteTest: (id: string) => void;
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
  onStartFocusTask: (taskId?: string) => void;
  onFocusStartPause: () => void;
  onFocusReset: () => void;
  onFocusSetPreset: (minutes: number, mode: 'focus' | 'break') => void;
  onFocusSelectTask: (taskId: string) => void;
  onFocusCompleteSession: () => void;
  onLaunchCoachPrompt: (prompt: string) => void;
}

const STUDY_TABS: Array<{ id: StudySubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'planner', label: 'Planner', icon: Calendar },
  { id: 'syllabus', label: 'Syllabus', icon: BookOpen },
  { id: 'revision', label: 'Revision', icon: RotateCcw },
  { id: 'mistakes', label: 'Mistakes', icon: AlertTriangle },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'focus', label: 'Focus Room', icon: Flame },
  { id: 'exams', label: 'Exams', icon: CalendarClock },
  { id: 'coach', label: 'AI Coach', icon: Sparkles },
];

export const StudyManagerView: React.FC<StudyManagerViewProps> = (props) => {
  const { study, activeTab, onSelectTab } = props;

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Study Manager</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {study.profile.className} · {study.profile.board} · Local-first C → N → Q → T → R learning engine
          </p>
        </div>
      </header>

      {/* Responsive Study Sub-Navigation (fits all 9 tabs on desktop, scrolls cleanly on mobile) */}
      <nav
        aria-label="Study Manager sections"
        className="flex items-center gap-1 overflow-x-auto lg:flex-wrap pb-1 border-b border-slate-800/80"
      >
        {STUDY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[38px] px-2.5 rounded-t-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                active
                  ? 'border-cyan-400 text-cyan-200 bg-cyan-500/10'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Study Panel */}
      <div>
        {activeTab === 'overview' && (
          <StudyOverviewPanel
            study={study}
            onSelectSubTab={onSelectTab}
            onAddSubject={props.onAddSubject}
            onStartFocus={props.onStartFocusTask}
          />
        )}
        {activeTab === 'planner' && (
          <StudyPlannerPanel
            study={study}
            onAddTask={props.onAddTask}
            onToggleTask={props.onToggleTask}
            onRescheduleTask={props.onRescheduleTask}
            onDeleteTask={props.onDeleteTask}
            onStartFocusTask={props.onStartFocusTask}
            onAskCoachPlan={() =>
              props.onLaunchCoachPrompt(
                'Generate a realistic daily study plan for today using my saved tasks, weak chapters, and daily target.',
              )
            }
          />
        )}
        {activeTab === 'syllabus' && (
          <StudySyllabusPanel
            study={study}
            onUpdateProfile={props.onUpdateProfile}
            onToggleStage={props.onToggleStage}
            onToggleTopic={props.onToggleTopic}
            onUpdateChapterMeta={props.onUpdateChapterMeta}
            onAddChapter={props.onAddChapter}
            onDeleteChapter={props.onDeleteChapter}
            onExportSyllabus={props.onExportSyllabus}
            onImportSyllabus={props.onImportSyllabus}
          />
        )}
        {activeTab === 'revision' && (
          <StudyRevisionPanel
            study={study}
            onCompleteRevision={props.onCompleteRevision}
            onUpdateIntervals={props.onUpdateRevisionIntervals}
          />
        )}
        {activeTab === 'mistakes' && (
          <StudyMistakesPanel
            study={study}
            onAddMistake={props.onAddMistake}
            onMarkMistakeMastered={props.onMarkMistakeMastered}
            onRescheduleMistakeRetry={props.onRescheduleMistakeRetry}
            onDeleteMistake={props.onDeleteMistake}
          />
        )}
        {activeTab === 'analytics' && (
          <StudyAnalyticsPanel
            study={study}
            onAddTest={props.onAddTest}
            onDeleteTest={props.onDeleteTest}
          />
        )}
        {activeTab === 'focus' && (
          <StudyFocusPanel
            study={study}
            timer={props.focusTimer}
            onStartPause={props.onFocusStartPause}
            onReset={props.onFocusReset}
            onSetPreset={props.onFocusSetPreset}
            onSelectTask={props.onFocusSelectTask}
            onCompleteSession={props.onFocusCompleteSession}
          />
        )}
        {activeTab === 'exams' && (
          <StudyExamsPanel
            study={study}
            onAddExam={props.onAddExam}
            onDeleteExam={props.onDeleteExam}
          />
        )}
        {activeTab === 'coach' && (
          <StudyCoachPanel
            study={study}
            onTogglePermission={(allowed) => props.onUpdateProfile({ aiCoachPermission: allowed })}
            onLaunchCoachPrompt={props.onLaunchCoachPrompt}
          />
        )}
      </div>
    </div>
  );
};
