import React from 'react';
import {
  Activity,
  BookOpen,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  Flame,
  LayoutGrid,
  RotateCcw,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { RescheduleProposal } from '../core/studyLogic';
import { StudyOverviewPanel, StudyPlannerPanel } from './study/StudyOverviewAndPlanner';
import { StudyRevisionPanel, StudySyllabusPanel } from './study/StudySyllabusAndRevision';
import {
  StudyExamsPanel,
  StudyPerformanceMonitorPanel,
  StudyTestsPanel,
} from './study/StudyMistakesAndAnalytics';
import {
  StudyCoachPanel,
  StudyDigitalHabitsPanel,
  StudyFocusPanel,
} from './study/StudyFocusAndCoach';
import type {
  ActiveStudyTimerState,
  AppUsageCategory,
  Chapter,
  DifficultyLevel,
  DigitalHabitsState,
  ExamItem,
  MistakeEntry,
  PriorityLevel,
  StudyProfile,
  StudyStageProgress,
  StudyState,
  StudySubTab,
  StudyTask,
  Subject,
  SyllabusItemStatus,
  TestRecord,
} from '../types/kyros';

export interface StudyManagerViewProps {
  study: StudyState;
  digitalHabits: DigitalHabitsState;
  activeTab: StudySubTab;
  timerNowMs: number;
  isGeneratingHabitsReport: boolean;
  onSelectTab: (tab: StudySubTab) => void;
  onOpenProfileSettings: () => void;
  onAddSubject: (name: string, color: Subject['color'], targetHours: number) => void;
  onAddTask: (task: Omit<StudyTask, 'id'>) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onDeleteTask: (taskId: string) => void;
  onApplyGeneratedTasks: (tasks: Array<Omit<StudyTask, 'id'>>) => void;
  onApplyMissedRecovery: (proposals: RescheduleProposal[]) => void;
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
  onCompleteRevision: (
    chapterId: string,
    confidenceAfter: number,
    questionsSolved: number,
    notes?: string,
  ) => void;
  onStartRevisionTimer: (chapter: Chapter) => void;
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
  onTimerStart: () => void;
  onTimerPause: () => void;
  onTimerResume: () => void;
  onTimerFinish: () => void;
  onTimerCancel: () => void;
  onUpdateTimerMeta: (
    patch: Partial<
      Pick<
        ActiveStudyTimerState,
        'mode' | 'sessionType' | 'plannedMinutes' | 'selectedTaskId' | 'subjectId' | 'chapterId' | 'notes'
      >
    >,
  ) => void;
  onCheckAndSyncDigitalHabits: () => void;
  onOpenAndroidUsageSettings: () => void;
  onUpdateDigitalHabits: (patch: Partial<DigitalHabitsState>) => void;
  onSetAppCategory: (packageName: string, category: AppUsageCategory) => void;
  onClearUsageData: () => void;
  onGenerateDigitalHabitsReport: () => void;
  onLaunchCoachPrompt: (prompt: string) => void;
}

const STUDY_TABS: Array<{ id: StudySubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'planner', label: 'Planner', icon: Calendar },
  { id: 'syllabus', label: 'Syllabus', icon: BookOpen },
  { id: 'revision', label: 'Revision', icon: RotateCcw },
  { id: 'tests', label: 'Tests', icon: ClipboardCheck },
  { id: 'performance', label: 'Performance', icon: Activity },
  { id: 'focus', label: 'Timer', icon: Flame },
  { id: 'exams', label: 'Exams', icon: CalendarClock },
  { id: 'habits', label: 'Habits', icon: Smartphone },
  { id: 'coach', label: 'AI Coach', icon: Sparkles },
];

export const StudyManagerView: React.FC<StudyManagerViewProps> = (props) => {
  const { study, digitalHabits, activeTab, onSelectTab } = props;

  return (
    <div className="space-y-5" data-testid="study-manager-view">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F3F7FC]">
            {study.profile.className} Study Hub
          </h1>
          <p className="text-xs text-[#91A3B8] mt-0.5">
            {study.profile.board} · Pre-board {study.profile.preBoardDate || 'Not set'} · Target{' '}
            {study.profile.academicTargetPercent}%
          </p>
        </div>
      </header>

      {/* Scrollable Mobile-Friendly Midnight Glass Sub-Navigation */}
      <nav
        aria-label="Study Intelligence sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1.5 border-b border-slate-800/80"
      >
        {STUDY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'border-[#20C8F5]/45 text-[#20C8F5] bg-[#20C8F5]/14'
                  : 'border-transparent text-[#91A3B8] hover:text-[#F3F7FC] hover:bg-[#12243A]/60'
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
            digitalHabits={digitalHabits}
            onSelectSubTab={onSelectTab}
            onOpenProfileSettings={props.onOpenProfileSettings}
            onConfirmProfile={() => props.onUpdateProfile({ profileConfirmed: true })}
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
            onUpdateProfile={props.onUpdateProfile}
            onApplyGeneratedTasks={props.onApplyGeneratedTasks}
            onApplyMissedRecovery={props.onApplyMissedRecovery}
            onAskCoachPlan={() =>
              props.onLaunchCoachPrompt(
                'Generate a realistic daily study plan for today using my saved schedule, overdue revisions, and upcoming pre-board exam.',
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
            onAddChapterTopic={props.onAddChapterTopic}
            onUpdateChapterStatus={props.onUpdateChapterStatus}
            onToggleChapterMastered={props.onToggleChapterMastered}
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
            onStartRevisionTimer={props.onStartRevisionTimer}
            onUpdateIntervals={props.onUpdateRevisionIntervals}
          />
        )}
        {activeTab === 'tests' && (
          <StudyTestsPanel
            study={study}
            onAddTest={props.onAddTest}
            onDeleteTest={props.onDeleteTest}
            onAddMistake={props.onAddMistake}
            onMarkMistakeMastered={props.onMarkMistakeMastered}
            onRescheduleMistakeRetry={props.onRescheduleMistakeRetry}
            onDeleteMistake={props.onDeleteMistake}
          />
        )}
        {activeTab === 'performance' && (
          <StudyPerformanceMonitorPanel
            study={study}
            onStartTimer={() => onSelectTab('focus')}
          />
        )}
        {activeTab === 'focus' && (
          <StudyFocusPanel
            study={study}
            nowMs={props.timerNowMs}
            onStart={props.onTimerStart}
            onPause={props.onTimerPause}
            onResume={props.onTimerResume}
            onFinish={props.onTimerFinish}
            onCancel={props.onTimerCancel}
            onUpdateTimerMeta={props.onUpdateTimerMeta}
          />
        )}
        {activeTab === 'exams' && (
          <StudyExamsPanel
            study={study}
            onAddExam={props.onAddExam}
            onDeleteExam={props.onDeleteExam}
          />
        )}
        {activeTab === 'habits' && (
          <StudyDigitalHabitsPanel
            digitalHabits={digitalHabits}
            isGeneratingReport={props.isGeneratingHabitsReport}
            onCheckAndSync={props.onCheckAndSyncDigitalHabits}
            onOpenAndroidSettings={props.onOpenAndroidUsageSettings}
            onUpdateDigitalHabits={props.onUpdateDigitalHabits}
            onSetAppCategory={props.onSetAppCategory}
            onClearUsageData={props.onClearUsageData}
            onGenerateAiReport={props.onGenerateDigitalHabitsReport}
          />
        )}
        {activeTab === 'coach' && (
          <StudyCoachPanel
            study={study}
            digitalHabits={digitalHabits}
            onTogglePermission={(allowed) => props.onUpdateProfile({ aiCoachPermission: allowed })}
            onLaunchCoachPrompt={props.onLaunchCoachPrompt}
          />
        )}
      </div>
    </div>
  );
};
