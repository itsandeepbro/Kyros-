export type CreatorFormat = 'short' | 'long';

export type VideoPublishingStatus =
  | 'idea'
  | 'scripting'
  | 'recording'
  | 'editing'
  | 'ready'
  | 'scheduled'
  | 'published';

export type ContentCalendarStage = 'recording' | 'editing' | 'thumbnail' | 'upload';

export type DailyTaskCategory =
  | 'Personal'
  | 'YouTube / Creator'
  | 'Study'
  | 'Work'
  | 'Reminders'
  | 'Other';

export type DailyTaskPriority = 'Low' | 'Medium' | 'High';

export type DailyTaskStatus = 'pending' | 'in_progress' | 'completed';

export type ReminderKind =
  | 'one-time'
  | 'recurring'
  | 'deadline'
  | 'calendar'
  | 'creator'
  | 'task'
  | 'mission';

export type ReminderRecurrence = 'none' | 'daily' | 'weekly';

export type MissionStepStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'waiting_approval';

export type MissionStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CreatorProfile {
  channelName: string;
  channelUrl: string;
  niche: string;
  targetAudience: string;
  preferredLanguage: string;
  videoStyle: string;
  contentFormats: string[];
  uploadFrequency: string;
  preferredTitleStyle: string;
  goals: string;
  updatedAt: number;
}

export interface ContentIdea {
  id: string;
  title: string;
  format: CreatorFormat;
  hook: string;
  rationale: string;
  tags: string[];
  status: 'idea' | 'planned' | 'archived';
  createdAt: number;
  updatedAt: number;
}

export interface VideoChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface VideoProject {
  id: string;
  ideaId?: string;
  topic: string;
  format: CreatorFormat;
  titleOptions: string[];
  recommendedTitle: string;
  description: string;
  hashtags: string[];
  tags: string[];
  thumbnailTexts: string[];
  thumbnailConcepts: string[];
  openingHook: string;
  outline: string[];
  pinnedComments: string[];
  recordingDate?: string; // YYYY-MM-DD
  editingDeadline?: string; // YYYY-MM-DD
  thumbnailDeadline?: string; // YYYY-MM-DD
  uploadDate?: string; // YYYY-MM-DD
  publishingStatus: VideoPublishingStatus;
  uploadChecklist: VideoChecklistItem[];
  youtubeVideoId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ContentCalendarEvent {
  id: string;
  videoProjectId?: string;
  title: string;
  format: CreatorFormat;
  stage: ContentCalendarStage;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  status: 'pending' | 'completed';
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreatorTask {
  id: string;
  videoProjectId?: string;
  title: string;
  stage: ContentCalendarStage | 'scripting' | 'publish';
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'completed';
  createdAt: number;
}

export interface DailyTaskStep {
  id: string;
  title: string;
  completed: boolean;
}

export interface DailyTask {
  id: string;
  title: string;
  notes?: string;
  category: DailyTaskCategory;
  priority: DailyTaskPriority;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM
  status: DailyTaskStatus;
  steps: DailyTaskStep[];
  linkedProjectId?: string;
  dedupeKey?: string;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  description?: string;
  location?: string;
  source: 'local' | 'google';
  googleEventId?: string;
  linkedProjectId?: string;
  linkedTaskId?: string;
  reminderMinutesBefore?: number;
  dedupeKey: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReminderItem {
  id: string;
  title: string;
  notes?: string;
  kind: ReminderKind;
  triggerDate: string; // YYYY-MM-DD
  triggerTime: string; // HH:MM
  recurrence: ReminderRecurrence;
  status: 'active' | 'fired' | 'dismissed';
  firedAt?: number;
  linkedEntityId?: string;
  dedupeKey?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DailyBriefingSection {
  id: string;
  title: string;
  items: string[];
}

export interface DailyBriefingRecord {
  id: string;
  date: string; // YYYY-MM-DD
  dayLabel: string;
  generatedAt: number;
  mode: 'voice' | 'text';
  summaryText: string;
  spokenScript: string;
  sections: DailyBriefingSection[];
  weatherSummary?: string;
  recommendedFirstStep?: string;
}

export interface BriefingSettings {
  enabled: boolean;
  preferredTime: string; // HH:MM
  deliveryMode: 'voice' | 'text';
  includeWeather: boolean;
  weatherCity: string;
  includeStudy: boolean;
  includeCreator: boolean;
  includeCalendar: boolean;
  includeMissions: boolean;
}

export interface YouTubeChannelSnapshot {
  channelId: string;
  title: string;
  customUrl?: string;
  subscriberCount?: number;
  viewCount?: number;
  videoCount?: number;
  recentVideos: Array<{
    id: string;
    title: string;
    description: string;
    publishedAt: string;
    viewCount?: number;
    likeCount?: number;
    commentCount?: number;
    privacyStatus?: string;
  }>;
  fetchedAt: number;
}

export interface ConnectedAccount {
  provider: 'google_calendar' | 'youtube';
  status: 'disconnected' | 'connected' | 'expired' | 'error';
  accountEmail?: string;
  displayName?: string;
  grantedScopes: string[];
  requiredScopes: string[];
  lastSyncedAt?: number;
  errorMessage?: string;
}

export interface AgentExecutionRecord {
  id: string;
  agentId:
    | 'creator-intelligence'
    | 'daily-task-agent'
    | 'daily-briefing-agent'
    | 'calendar-agent'
    | 'reminder-engine'
    | 'maya-coordinator'
    | 'needle3-router';
  missionId?: string;
  action: string;
  status: 'running' | 'completed' | 'failed' | 'waiting_approval';
  summary: string;
  timestamp: number;
  durationMs?: number;
}

export interface CreatorMissionStep {
  id: string;
  title: string;
  agentId: AgentExecutionRecord['agentId'];
  status: MissionStepStatus;
  outputSummary?: string;
  error?: string;
  requiresApproval?: boolean;
  startedAt?: number;
  completedAt?: number;
}

export interface CreatorMission {
  id: string;
  goal: string;
  topic: string;
  format: CreatorFormat;
  status: MissionStatus;
  linkedProjectId?: string;
  steps: CreatorMissionStep[];
  createdAt: number;
  updatedAt: number;
  pausedAt?: number;
  completedAt?: number;
}

export interface CreatorLifeState {
  creatorProfile: CreatorProfile;
  ideas: ContentIdea[];
  videoProjects: VideoProject[];
  contentCalendar: ContentCalendarEvent[];
  creatorTasks: CreatorTask[];
  dailyTasks: DailyTask[];
  calendarEvents: CalendarEvent[];
  reminders: ReminderItem[];
  briefingHistory: DailyBriefingRecord[];
  briefingSettings: BriefingSettings;
  connectedAccounts: ConnectedAccount[];
  youtubeSnapshot?: YouTubeChannelSnapshot;
  missions: CreatorMission[];
  agentExecutions: AgentExecutionRecord[];
}
