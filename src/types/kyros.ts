import type { CreatorLifeState } from './creatorLife';

export type PrimaryNavTab =
  | 'home'
  | 'chat'
  | 'study'
  | 'more';

export type MoreSubView =
  | 'hub'
  | 'voice_studio'
  | 'ai_runtime'
  | 'profile_goals'
  | 'appearance'
  | 'privacy_permissions'
  | 'command_center'
  | 'creator_studio'
  | 'content_calendar'
  | 'daily_tasks'
  | 'daily_briefing'
  | 'calendar'
  | 'reminders'
  | 'calendar_connections'
  | 'creator_profile'
  | 'agents'
  | 'launcher'
  | 'skills'
  | 'memory'
  | 'automations'
  | 'monitor'
  | 'settings';

export type StudySubTab =
  | 'overview'
  | 'planner'
  | 'syllabus'
  | 'revision'
  | 'tests'
  | 'performance'
  | 'focus'
  | 'exams'
  | 'habits'
  | 'coach';

export type KyrosCoreState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'executing'
  | 'approval'
  | 'error';

export type AIProviderId = 'gemini' | 'ollama' | 'openai';

export type CommandRouteType =
  | 'DIRECT'
  | 'AI'
  | 'HERMES'
  | 'ARTEMIS'
  | 'MODEL_SWITCH'
  | 'APPROVAL_REQUIRED';

export type RiskLevel = 'T0' | 'T1' | 'T2' | 'T3';

export interface ActiveOperation {
  id: string;
  label: string;
  kind: 'chat' | 'command' | 'hermes' | 'artemis' | 'focus' | 'test';
  startedAt: number;
  cancellable: boolean;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  action: string;
  target: string;
  expectedEffect: string;
  riskLevel: RiskLevel;
  createdAt: number;
  status: 'pending' | 'approved' | 'denied';
  payload?: Record<string, unknown>;
}

export interface TaskHistoryEntry {
  id: string;
  category: 'chat' | 'direct' | 'hermes' | 'artemis' | 'file' | 'study' | 'system' | 'error';
  title: string;
  detail: string;
  riskLevel: RiskLevel;
  status: 'success' | 'error' | 'cancelled' | 'denied' | 'pending';
  timestamp: number;
  durationMs: number;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
  textExcerpt?: string;
}

export interface ChatToolCard {
  id: string;
  action: string;
  status: 'running' | 'success' | 'failed';
  summary: string;
  detail?: string;
}

export interface ChatSourceCard {
  title: string;
  url: string;
  snippet?: string;
}

export interface ChatErrorInfo {
  code: string;
  title: string;
  summary: string;
  retryable: boolean;
  diagnostic?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  provider?: AIProviderId | 'hermes' | 'direct';
  model?: string;
  error?: string;
  errorInfo?: ChatErrorInfo;
  streaming?: boolean;
  stopped?: boolean;
  feedback?: 'helpful' | 'not_helpful';
  attachments?: ChatAttachment[];
  toolCards?: ChatToolCard[];
  sources?: ChatSourceCard[];
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  provider: AIProviderId;
  messages: ChatMessage[];
}

// --- Unified Study Intelligence Types ---
export interface StudyStageProgress {
  C: boolean; // Concept
  N: boolean; // NCERT
  Q: boolean; // Questions
  T: boolean; // Test
  R: boolean; // Revision
}

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type PriorityLevel = 'Low' | 'Medium' | 'High';

export type SyllabusItemStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'needs_revision'
  | 'test_pending';

export interface TopicItem {
  id: string;
  title: string;
  completed: boolean;
  status?: SyllabusItemStatus;
  mastered?: boolean;
  masteryEvidence?: string;
  startedAt?: string; // YYYY-MM-DD
  completedAt?: string; // YYYY-MM-DD
  lastRevisedAt?: string; // YYYY-MM-DD
  nextRevisionDue?: string; // YYYY-MM-DD
  confidence?: number; // 1-5 only if user-set
  notes?: string;
}

export interface Chapter {
  id: string;
  subjectId: string;
  title: string;
  topics: TopicItem[];
  stages: StudyStageProgress;
  status?: SyllabusItemStatus;
  mastered?: boolean;
  masteryEvidence?: string;
  difficulty: DifficultyLevel;
  confidence: number; // 0 = unset, 1-5 user-set/updated
  priority: PriorityLevel;
  notes: string;
  startedAt?: string; // YYYY-MM-DD
  completedAt?: string; // YYYY-MM-DD
  lastRevisedAt?: number;
  nextRevisionDue?: string; // YYYY-MM-DD
  revisionCount: number;
}

export interface Subject {
  id: string;
  name: string;
  color: 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose' | 'sky';
  icon: string;
  targetHoursPerWeek: number;
}

export type StudyTaskCategory =
  | 'Concept learning'
  | 'NCERT reading'
  | 'Question practice'
  | 'PYQs'
  | 'Mock tests'
  | 'Revision'
  | 'Mistake correction'
  | 'School homework';

export type StudySessionType = 'learning' | 'practice' | 'revision' | 'test' | 'other';

export interface StudyTask {
  id: string;
  title: string;
  subjectId: string;
  chapterId?: string;
  topicId?: string;
  category: StudyTaskCategory;
  date: string; // YYYY-MM-DD
  scheduledStart?: string; // HH:mm
  scheduledEnd?: string; // HH:mm
  estimatedMinutes: number;
  actualMinutes: number;
  priority: PriorityLevel;
  status: 'pending' | 'in_progress' | 'completed' | 'missed' | 'rescheduled';
  reason?: string;
  rescheduledFrom?: string;
  rescheduledCount?: number;
  reminderTime?: string;
  notes?: string;
  createdBy: 'user' | 'kyros';
}

export type MistakeType =
  | 'Conceptual mistake'
  | 'Calculation mistake'
  | 'Sign error'
  | 'Formula forgotten'
  | 'Misreading question'
  | 'Time management'
  | 'Presentation error';

export interface MistakeEntry {
  id: string;
  questionTopic: string;
  subjectId: string;
  chapterId?: string;
  topicId?: string;
  testRecordId?: string;
  mistakeType: MistakeType;
  correctMethod: string;
  personalNotes: string;
  date: string; // YYYY-MM-DD
  retryDate: string; // YYYY-MM-DD
  retryStatus: 'pending' | 'mastered' | 'needs_review';
  retryCount: number;
}

export interface RevisionLogEntry {
  id: string;
  chapterId: string;
  topicId?: string;
  subjectId: string;
  completedAt: number;
  confidenceAfter: number;
  questionsSolved: number;
  nextDueDate: string;
  notes?: string;
  linkedTestId?: string;
}

export interface TestRecord {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  subjectId: string;
  chapterIds: string[];
  topicIds?: string[];
  source?: 'quiz' | 'offline';
  maxMarks: number;
  obtainedMarks: number;
  timeTakenMinutes: number;
  totalQuestions: number;
  correctAnswers: number;
  mistakeNotes: string;
  weakTopics?: string[];
}

export interface FocusSession {
  id: string;
  taskId?: string;
  taskTitle: string;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  sessionType?: StudySessionType;
  plannedMinutes?: number;
  durationMinutes: number; // actual verified focused minutes (excludes pauses)
  pausedMinutes?: number;
  interruptions?: number;
  startedAt?: number;
  mode: 'focus' | 'break';
  completedAt: number;
  completed: boolean;
  notes?: string;
}

export interface ActiveStudyTimerState {
  id: string;
  status: 'idle' | 'running' | 'paused';
  mode: 'focus' | 'break';
  sessionType: StudySessionType;
  plannedMinutes: number;
  selectedTaskId: string;
  subjectId: string;
  chapterId: string;
  topicId: string;
  startedAt: number | null;
  lastResumedAt: number | null;
  accumulatedFocusedMs: number;
  pausedMs: number;
  lastPausedAt: number | null;
  interruptions: number;
  notes: string;
  finishedSessionId?: string; // guard against double-logging
}

export interface ExamItem {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  subjectIds: string[];
  notes: string;
  isPreBoard?: boolean;
}

export interface StudyWindow {
  id: string;
  label: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  days: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'>;
}

export type RescheduleMode = 'adaptive' | 'manual' | 'recommend';

export interface StudyProfile {
  studentName: string;
  className: string;
  board: string;
  academicYear: string;
  syllabusVersion: string;
  preBoardDate: string; // Confirmed: 2026-12-14
  schoolTiming: 'Morning' | 'Afternoon' | 'Evening' | 'Flexible';
  schoolHours: string; // Optional user-confirmed exact hours (empty until supplied)
  academicTargetPercent: number; // Confirmed: 95
  profileConfirmed: boolean;
  dailyTargetMinutes: number; // 0 when user has not confirmed daily hours
  preferredSessionMinutes: number;
  breakMinutes: number;
  rescheduleMode: RescheduleMode;
  availableStudyWindows: StudyWindow[];
  constraintsNotes: string;
  revisionIntervalsDays: number[];
  aiCoachPermission: boolean;
}

export interface StudyState {
  profile: StudyProfile;
  subjects: Subject[];
  chapters: Chapter[];
  tasks: StudyTask[];
  mistakes: MistakeEntry[];
  revisionHistory: RevisionLogEntry[];
  tests: TestRecord[];
  focusSessions: FocusSession[];
  activeTimer: ActiveStudyTimerState;
  exams: ExamItem[];
}

// --- Digital Habits & Focus Intelligence Types ---
export type AppUsageCategory =
  | 'video'
  | 'social'
  | 'browser'
  | 'games'
  | 'study'
  | 'productivity'
  | 'other';

export type UsagePermissionStatus =
  | 'unknown'
  | 'unsupported_web'
  | 'denied'
  | 'granted';

export interface AppUsageEntry {
  packageName: string;
  appName: string;
  category: AppUsageCategory;
  foregroundMinutes: number;
  studyWindowOverlapMinutes?: number;
  launchCount?: number;
}

export interface AppUsageDailySummary {
  date: string; // YYYY-MM-DD
  totalForegroundMinutes: number;
  studyWindowOverlapMinutes: number;
  apps: AppUsageEntry[];
  source: 'android_usage_stats';
  syncedAt: number;
}

export interface DigitalHabitsAiReport {
  id: string;
  createdAt: number;
  dateRangeStart: string;
  dateRangeEnd: string;
  provider: AIProviderId;
  model: string;
  markdown: string;
}

export interface DigitalHabitsState {
  enabled: boolean;
  shareWithAi: boolean;
  permissionStatus: UsagePermissionStatus;
  lastSyncedAt: number | null;
  dateRangeDays: number;
  customCategories: Record<string, AppUsageCategory>;
  dailySummaries: AppUsageDailySummary[];
  aiReports: DigitalHabitsAiReport[];
}

// --- Files Workspace Storage Types (Underlying storage preserved for attachments/notes) ---
export interface WorkspaceFile {
  id: string;
  name: string;
  folder: string;
  category: 'Documents' | 'Images' | 'Notes' | 'Others';
  mimeType: string;
  sizeBytes: number;
  content: string;
  createdAt: number;
  updatedAt: number;
  trashedAt?: number;
  source: 'browser-workspace';
}

// --- Memory System Types ---
export type MemoryCategory =
  | 'User preference'
  | 'Project context'
  | 'Study preference'
  | 'Conversation summary'
  | 'Saved fact';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

// --- Automations & Shortcuts ---
export interface KyrosShortcut {
  id: string;
  name: string;
  description: string;
  command: string;
  category: 'Briefing' | 'Study' | 'System' | 'Workspace';
  riskLevel: RiskLevel;
  lastRunAt?: number;
}

// --- Provider & Hermes Configuration ---
export interface ProviderSettings {
  activeProvider: AIProviderId;
  geminiModel: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  ollamaApiMode: 'native' | 'openai-compatible';
  openaiBaseUrl: string;
  openaiModel: string;
  streaming: boolean;
  timeoutSeconds: number;
}

export interface HermesSettings {
  baseUrl: string;
  enabled: boolean;
  timeoutSeconds: number;
}

export interface HermesStatus {
  connected: boolean;
  status: 'unconfigured' | 'connected' | 'offline' | 'error' | 'checking';
  latencyMs: number;
  version?: string;
  providerInfo?: string;
  message: string;
  capabilities: {
    chat: boolean;
    sessions: boolean;
    history: boolean;
    memory: boolean;
    tools: boolean;
    streaming: boolean;
  };
}

export type TtsProviderId =
  | 'elevenlabs'
  | 'gemini'
  | 'openai_tts'
  | 'android_native'
  | 'opensource'
  | 'device';

export type VoiceProfileId = 'ares' | 'jarvis' | 'hindi' | 'nova';

export type AiRuntimeMode = 'fully_offline' | 'hybrid' | 'cloud_preferred';

export type SttProviderId = 'browser';

export type GeminiTtsVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type OpenSourceTtsPresetId = 'kyros-clear' | 'jarvis-deep' | 'bright' | 'warm';

export type VoiceLifecycleState =
  | 'IDLE'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'EXECUTING'
  | 'RESPONDING'
  | 'SPEAKING';

export interface TtsStatusSnapshot {
  elevenlabs: {
    configured: boolean;
    model: string;
    defaultVoiceId: string;
  };
  gemini: {
    configured: boolean;
    defaultModel: string;
    defaultVoice: GeminiTtsVoiceName;
    voices: GeminiTtsVoiceName[];
  };
  openai_tts?: {
    configured: boolean;
    model: string;
    defaultVoice: string;
    voices: string[];
  };
  opensource?: {
    configured: boolean;
    engine: string;
    presets: OpenSourceTtsPresetId[];
  };
  activeDefault: TtsProviderId;
}

export interface TtsPlaybackStatus {
  provider: TtsProviderId;
  state: 'idle' | 'fetching' | 'playing' | 'paused' | 'fallback' | 'error';
  message: string;
  updatedAt: number;
  profile?: VoiceProfileId;
}

export interface VoiceSettings {
  ttsEnabled: boolean;
  wakeWordEnabled: boolean;
  micHardDisabled?: boolean;
  language: 'en-IN' | 'en-US' | 'hi-IN';
  speechRate: number;
  pitch?: number;
  volume?: number;
  profile?: VoiceProfileId;
  preferOffline?: boolean;
  providerPriority?: TtsProviderId[];
  sttProvider?: SttProviderId;
  ttsProvider?: TtsProviderId;
  elevenLabsVoiceId?: string;
  geminiTtsVoice?: GeminiTtsVoiceName;
  geminiTtsModel?: string;
  openAiTtsVoice?: string;
  androidVoiceName?: string;
  openSourceTtsPreset?: OpenSourceTtsPresetId;
  ttsFallbackToDevice?: boolean;
}

export interface Needle3Settings {
  baseUrl: string;
  enabled: boolean;
  mode?: 'in-app' | 'bridge';
}

export interface ArtemisSettings {
  baseUrl: string;
  token: string;
  enabled: boolean;
  mode?: 'in-app' | 'bridge';
  autoApproveSafeActions?: boolean;
}

export interface ApiKeyVault {
  gemini: string;
  openrouter: string;
  nvidia: string;
  groq: string;
}

export interface AppSettings {
  theme: 'cosmic' | 'midnight';
  reducedMotion: boolean;
  memoryEnabled: boolean;
  allowAgentMemoryAccess?: boolean;
  runtimeMode?: AiRuntimeMode;
  notificationsEnabled: boolean;
  showRightActivityPanel: boolean;
  providers: ProviderSettings;
  hermes: HermesSettings;
  needle3: Needle3Settings;
  artemis: ArtemisSettings;
  voice: VoiceSettings;
}

export type ServiceConnectionState = 'connected' | 'disconnected' | 'error' | 'in-app';

export interface LocalServiceStatusCard {
  id: 'ollama' | 'needle3' | 'artemis' | 'hermes';
  name: string;
  status: ServiceConnectionState;
  connected: boolean;
  endpoint: string;
  activeModel?: string;
  models?: string[];
  capabilities: string[];
  latencyMs: number;
  message: string;
  checkedAt: number;
  inAppFallbackReady?: boolean;
}

export interface LocalRuntimeHealthSnapshot {
  checkedAt: number;
  ollama: LocalServiceStatusCard;
  needle3: LocalServiceStatusCard;
  artemis: LocalServiceStatusCard;
  hermes: LocalServiceStatusCard;
}

export type AllowlistedToolName =
  | 'open_approved_app'
  | 'study_list_pending_chapters'
  | 'study_create_day_plan'
  | 'study_create_task'
  | 'study_start_focus_timer'
  | 'study_summarize_progress'
  | 'notes_search_local'
  | 'system_read_status'
  | 'artemis_workflow';

export interface KyrosToolCall {
  id: string;
  tool: AllowlistedToolName;
  args: Record<string, unknown>;
  requestedBy: 'user' | 'needle3' | 'ollama' | 'artemis' | 'cloud';
  idempotencyKey?: string;
}

export interface KyrosToolExecutionRecord {
  id: string;
  tool: AllowlistedToolName;
  argsSummary: string;
  riskLevel: RiskLevel;
  requestedBy: KyrosToolCall['requestedBy'];
  status: 'executed' | 'awaiting_approval' | 'blocked' | 'deduplicated' | 'failed';
  summary: string;
  timestamp: number;
  durationMs: number;
}

export interface SystemMetricsSnapshot {
  source: string;
  timestamp: number;
  cpu: {
    usagePercent: number;
    cores: number;
    model: string;
    loadAvg: number[];
  };
  ram: {
    usagePercent: number;
    usedBytes: number;
    totalBytes: number;
    freeBytes: number;
  };
  process: {
    uptimeSeconds: number;
    rssBytes: number;
    heapUsedBytes: number;
    nodeVersion: string;
    platform: string;
    arch: string;
  };
}

export interface KyrosBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  study: StudyState;
  digitalHabits?: DigitalHabitsState;
  conversations: Conversation[];
  files: WorkspaceFile[];
  memories: MemoryItem[];
  shortcuts: KyrosShortcut[];
  history: TaskHistoryEntry[];
  settings: AppSettings;
  apiKeys?: ApiKeyVault;
  creatorLife?: CreatorLifeState;
}
