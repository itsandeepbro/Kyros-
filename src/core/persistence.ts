import type {
  ApiKeyVault,
  AppSettings,
  Conversation,
  DigitalHabitsState,
  KyrosBackupPayload,
  KyrosShortcut,
  MemoryItem,
  StudyState,
  TaskHistoryEntry,
  WorkspaceFile,
} from '../types/kyros';
import type { CreatorLifeState } from '../types/creatorLife';
import { createInitialCreatorLifeState } from './dailyLifeAgents';
import { createInitialDigitalHabitsState } from './digitalHabits';
import { createIdleActiveTimer, getTodayIso } from './studyLogic';

export const KYROS_SCHEMA_VERSION = 3;
const DB_NAME = 'kyros_command_center_db';
const DB_STORE = 'state_snapshots';
const LOCAL_STORAGE_KEY = 'kyros_state_v1';

export interface PersistedAppState {
  schemaVersion: number;
  study: StudyState;
  digitalHabits: DigitalHabitsState;
  conversations: Conversation[];
  files: WorkspaceFile[];
  memories: MemoryItem[];
  shortcuts: KyrosShortcut[];
  history: TaskHistoryEntry[];
  settings: AppSettings;
  creatorLife: CreatorLifeState;
}

export function createInitialSeedState(now: Date = new Date()): PersistedAppState {
  const today = getTodayIso(now);
  const nowTs = now.getTime();

  // Confirmed CBSE Class 10 baseline subjects (editable/extensible by the student)
  const subjects = [
    { id: 'sub-maths', name: 'Mathematics', color: 'cyan' as const, icon: 'Sigma', targetHoursPerWeek: 0 },
    { id: 'sub-science', name: 'Science', color: 'emerald' as const, icon: 'FlaskConical', targetHoursPerWeek: 0 },
    { id: 'sub-sst', name: 'Social Science', color: 'amber' as const, icon: 'Globe2', targetHoursPerWeek: 0 },
    { id: 'sub-english', name: 'English', color: 'violet' as const, icon: 'BookOpen', targetHoursPerWeek: 0 },
    { id: 'sub-hindi', name: 'Hindi', color: 'rose' as const, icon: 'Languages', targetHoursPerWeek: 0 },
  ];

  // Unstarted sample chapters clearly marked Not Started with zero fabricated completion, marks, or mastery
  const chapters = [
    {
      id: 'ch-math-quad',
      subjectId: 'sub-maths',
      title: 'Quadratic Equations',
      topics: [
        { id: 't-q1', title: 'Standard form & factorization', completed: false, status: 'not_started' as const },
        { id: 't-q2', title: 'Quadratic formula & discriminant', completed: false, status: 'not_started' as const },
        { id: 't-q3', title: 'Nature of roots word problems', completed: false, status: 'not_started' as const },
      ],
      stages: { C: false, N: false, Q: false, T: false, R: false },
      status: 'not_started' as const,
      mastered: false,
      difficulty: 'Medium' as const,
      confidence: 0,
      priority: 'High' as const,
      notes: '',
      revisionCount: 0,
    },
    {
      id: 'ch-math-trig',
      subjectId: 'sub-maths',
      title: 'Introduction to Trigonometry',
      topics: [
        { id: 't-tr1', title: 'Trigonometric ratios table', completed: false, status: 'not_started' as const },
        { id: 't-tr2', title: 'Trigonometric identities proofs', completed: false, status: 'not_started' as const },
        { id: 't-tr3', title: 'Heights & distances applications', completed: false, status: 'not_started' as const },
      ],
      stages: { C: false, N: false, Q: false, T: false, R: false },
      status: 'not_started' as const,
      mastered: false,
      difficulty: 'Medium' as const,
      confidence: 0,
      priority: 'High' as const,
      notes: '',
      revisionCount: 0,
    },
    {
      id: 'ch-sci-elec',
      subjectId: 'sub-science',
      title: 'Electricity',
      topics: [
        { id: 't-el1', title: "Ohm's law & resistivity", completed: false, status: 'not_started' as const },
        { id: 't-el2', title: 'Series and parallel resistor networks', completed: false, status: 'not_started' as const },
        { id: 't-el3', title: 'Electric power & Joule heating', completed: false, status: 'not_started' as const },
      ],
      stages: { C: false, N: false, Q: false, T: false, R: false },
      status: 'not_started' as const,
      mastered: false,
      difficulty: 'Medium' as const,
      confidence: 0,
      priority: 'High' as const,
      notes: '',
      revisionCount: 0,
    },
    {
      id: 'ch-sci-life',
      subjectId: 'sub-science',
      title: 'Life Processes',
      topics: [
        { id: 't-lp1', title: 'Autotrophic & heterotrophic nutrition', completed: false, status: 'not_started' as const },
        { id: 't-lp2', title: 'Human respiratory & circulatory pathways', completed: false, status: 'not_started' as const },
        { id: 't-lp3', title: 'Excretion in nephrons', completed: false, status: 'not_started' as const },
      ],
      stages: { C: false, N: false, Q: false, T: false, R: false },
      status: 'not_started' as const,
      mastered: false,
      difficulty: 'Medium' as const,
      confidence: 0,
      priority: 'Medium' as const,
      notes: '',
      revisionCount: 0,
    },
    {
      id: 'ch-sst-eur',
      subjectId: 'sub-sst',
      title: 'The Rise of Nationalism in Europe',
      topics: [
        { id: 't-eu1', title: 'French Revolution & Napoleonic Code', completed: false, status: 'not_started' as const },
        { id: 't-eu2', title: 'Unification of Germany and Italy', completed: false, status: 'not_started' as const },
      ],
      stages: { C: false, N: false, Q: false, T: false, R: false },
      status: 'not_started' as const,
      mastered: false,
      difficulty: 'Medium' as const,
      confidence: 0,
      priority: 'Medium' as const,
      notes: '',
      revisionCount: 0,
    },
  ];

  // Confirmed exam milestone from user's academic profile: Pre-board on 14 December 2026
  const exams = [
    {
      id: 'exam-preboard-2026',
      name: 'Class 10 Pre-Board Examination',
      date: '2026-12-14',
      subjectIds: ['sub-maths', 'sub-science', 'sub-sst', 'sub-english', 'sub-hindi'],
      notes: 'Confirmed pre-board target date. Edit or add subject-specific dates in Exam Planner.',
      isPreBoard: true,
    },
  ];

  const files: WorkspaceFile[] = [];

  const memories: MemoryItem[] = [
    {
      id: 'mem-1',
      category: 'Study preference',
      title: 'CBSE Class 10 Academic Goal',
      content: 'Board: CBSE · Class 10 · Target: 95% · Pre-board date: 14 December 2026 · Morning school.',
      createdAt: nowTs,
      updatedAt: nowTs,
    },
  ];

  const shortcuts: KyrosShortcut[] = [
    {
      id: 'sc-briefing',
      name: 'Daily Briefing',
      description: 'Compile live study tasks, revisions due, exam countdown, and recorded focus time.',
      command: 'Morning briefing',
      category: 'Briefing',
      riskLevel: 'T0',
    },
    {
      id: 'sc-focus',
      name: 'Start Study Timer',
      description: 'Open Study Timer to start a verified focused study session.',
      command: 'Start study session',
      category: 'Study',
      riskLevel: 'T1',
    },
    {
      id: 'sc-tasks',
      name: 'Open Study Planner',
      description: 'View today’s adaptive study tasks and missed-task recovery.',
      command: "Show today's tasks",
      category: 'Study',
      riskLevel: 'T0',
    },
    {
      id: 'sc-summary',
      name: 'Daily Performance Summary',
      description: 'Review verified study hours and completion metrics from saved records.',
      command: 'Daily study summary',
      category: 'Study',
      riskLevel: 'T0',
    },
  ];

  const conversations: Conversation[] = [
    {
      id: 'conv-welcome',
      title: 'KYROS Study & Command Chat',
      createdAt: nowTs,
      updatedAt: nowTs,
      provider: 'gemini',
      messages: [
        {
          id: 'msg-init-1',
          role: 'assistant',
          content: [
            '### Ready to assist',
            '',
            'Your **CBSE Class 10** academic profile is prefilled with your confirmed details (`Pre-board: 14 Dec 2026`, `School: Morning`, `Target: 95%`). You can confirm your study windows and update chapter progress anytime in the **Study** tab.',
            '',
            'Ask me anything — study concepts with math equations (e.g. $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$), revision planning, or daily tasks.',
          ].join('\n'),
          timestamp: nowTs,
          provider: 'direct',
        },
      ],
    },
  ];

  const history: TaskHistoryEntry[] = [
    {
      id: 'hist-init-1',
      category: 'system',
      title: 'KYROS Local Workspace Ready',
      detail: 'Local-first IndexedDB storage initialized.',
      riskLevel: 'T0',
      status: 'success',
      timestamp: nowTs,
      durationMs: 12,
    },
  ];

  const settings: AppSettings = {
    theme: 'cosmic',
    reducedMotion: false,
    memoryEnabled: true,
    allowAgentMemoryAccess: true,
    runtimeMode: 'hybrid',
    notificationsEnabled: false,
    showRightActivityPanel: false,
    providers: {
      activeProvider: 'gemini',
      geminiModel: 'gemini-3.5-flash-lite',
      ollamaBaseUrl: 'http://127.0.0.1:11434',
      ollamaModel: 'llama3.2',
      ollamaApiMode: 'native',
      openaiBaseUrl: 'https://api.openai.com/v1',
      openaiModel: 'gpt-4o-mini',
      streaming: true,
      timeoutSeconds: 25,
    },
    hermes: {
      baseUrl: '',
      enabled: false,
      timeoutSeconds: 10,
    },
    needle3: {
      baseUrl: '',
      enabled: true,
      mode: 'in-app',
    },
    artemis: {
      baseUrl: '',
      token: '',
      enabled: true,
      mode: 'in-app',
      autoApproveSafeActions: true,
    },
    voice: {
      ttsEnabled: true,
      wakeWordEnabled: false,
      micHardDisabled: false,
      language: 'en-IN',
      speechRate: 1.0,
      pitch: 1.0,
      volume: 1.0,
      profile: 'jarvis',
      preferOffline: false,
      providerPriority: ['elevenlabs', 'gemini', 'openai_tts', 'android_native', 'opensource', 'device'],
      sttProvider: 'browser',
      ttsProvider: 'elevenlabs',
      elevenLabsVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
      geminiTtsVoice: 'Kore',
      geminiTtsModel: 'gemini-3.8-flash-lite-tts',
      openAiTtsVoice: 'echo',
      androidVoiceName: '',
      openSourceTtsPreset: 'kyros-clear',
      ttsFallbackToDevice: true,
    },
  };

  return {
    schemaVersion: KYROS_SCHEMA_VERSION,
    study: {
      profile: {
        studentName: 'Sandeep',
        className: 'Class 10',
        board: 'CBSE',
        academicYear: '2026–27',
        syllabusVersion: 'User-managed CBSE Class 10',
        preBoardDate: '2026-12-14',
        schoolTiming: 'Morning',
        schoolHours: '',
        academicTargetPercent: 95,
        profileConfirmed: false,
        dailyTargetMinutes: 0,
        preferredSessionMinutes: 45,
        breakMinutes: 10,
        rescheduleMode: 'recommend',
        availableStudyWindows: [],
        constraintsNotes: '',
        revisionIntervalsDays: [1, 3, 7, 14, 30],
        aiCoachPermission: true,
      },
      subjects,
      chapters,
      tasks: [],
      mistakes: [],
      revisionHistory: [],
      tests: [],
      focusSessions: [],
      activeTimer: createIdleActiveTimer(45),
      exams,
    },
    digitalHabits: createInitialDigitalHabitsState(),
    conversations,
    files,
    memories,
    shortcuts,
    history,
    settings,
    creatorLife: createInitialCreatorLifeState(today),
  };
}

// --- IndexedDB + localStorage Dual-Layer Local-First Persistence ---
function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Non-destructive migration preserving every existing user record (study, history, files, conversations, memories, settings).
 */
export function migrateState(raw: unknown): PersistedAppState {
  const seed = createInitialSeedState();
  if (!raw || typeof raw !== 'object') return seed;
  const obj = raw as Partial<PersistedAppState>;

  const mergedProfile = {
    ...seed.study.profile,
    ...(obj.study?.profile || {}),
    preBoardDate: obj.study?.profile?.preBoardDate || seed.study.profile.preBoardDate,
    schoolTiming: obj.study?.profile?.schoolTiming || seed.study.profile.schoolTiming,
    academicTargetPercent:
      typeof obj.study?.profile?.academicTargetPercent === 'number'
        ? obj.study.profile.academicTargetPercent
        : seed.study.profile.academicTargetPercent,
    availableStudyWindows: Array.isArray(obj.study?.profile?.availableStudyWindows)
      ? obj.study.profile.availableStudyWindows
      : seed.study.profile.availableStudyWindows,
    rescheduleMode: obj.study?.profile?.rescheduleMode || seed.study.profile.rescheduleMode,
  };

  const mergedExams = Array.isArray(obj.study?.exams) ? obj.study.exams : seed.study.exams;
  const hasPreBoard = mergedExams.some((e) => e.id === 'exam-preboard-2026' || e.isPreBoard || /pre-?board/i.test(e.name));
  const finalExams =
    hasPreBoard || mergedExams.length > 0
      ? mergedExams
      : seed.study.exams;

  const mergedActiveTimer = obj.study?.activeTimer
    ? {
        ...seed.study.activeTimer,
        ...obj.study.activeTimer,
      }
    : seed.study.activeTimer;

  const mergedStudy: StudyState = obj.study
    ? {
        ...seed.study,
        ...obj.study,
        profile: mergedProfile,
        subjects: Array.isArray(obj.study.subjects) ? obj.study.subjects : seed.study.subjects,
        chapters: Array.isArray(obj.study.chapters) ? obj.study.chapters : seed.study.chapters,
        tasks: Array.isArray(obj.study.tasks) ? obj.study.tasks : [],
        mistakes: Array.isArray(obj.study.mistakes) ? obj.study.mistakes : [],
        revisionHistory: Array.isArray(obj.study.revisionHistory) ? obj.study.revisionHistory : [],
        tests: Array.isArray(obj.study.tests) ? obj.study.tests : [],
        focusSessions: Array.isArray(obj.study.focusSessions) ? obj.study.focusSessions : [],
        activeTimer: mergedActiveTimer,
        exams: finalExams,
      }
    : seed.study;

  const mergedDigitalHabits: DigitalHabitsState = obj.digitalHabits
    ? {
        ...seed.digitalHabits,
        ...obj.digitalHabits,
        customCategories: {
          ...seed.digitalHabits.customCategories,
          ...(obj.digitalHabits.customCategories || {}),
        },
        dailySummaries: Array.isArray(obj.digitalHabits.dailySummaries)
          ? obj.digitalHabits.dailySummaries
          : [],
        aiReports: Array.isArray(obj.digitalHabits.aiReports) ? obj.digitalHabits.aiReports : [],
      }
    : seed.digitalHabits;

  return {
    schemaVersion: KYROS_SCHEMA_VERSION,
    study: mergedStudy,
    digitalHabits: mergedDigitalHabits,
    conversations:
      Array.isArray(obj.conversations) && obj.conversations.length > 0
        ? obj.conversations
        : seed.conversations,
    files: Array.isArray(obj.files) ? obj.files : seed.files,
    memories: Array.isArray(obj.memories) ? obj.memories : seed.memories,
    shortcuts:
      Array.isArray(obj.shortcuts) && obj.shortcuts.length > 0 ? obj.shortcuts : seed.shortcuts,
    history: Array.isArray(obj.history) ? obj.history : seed.history,
    settings: obj.settings
      ? {
          ...seed.settings,
          ...obj.settings,
          runtimeMode:
            obj.settings.runtimeMode === 'fully_offline' ||
            obj.settings.runtimeMode === 'hybrid' ||
            obj.settings.runtimeMode === 'cloud_preferred'
              ? obj.settings.runtimeMode
              : 'hybrid',
          allowAgentMemoryAccess:
            obj.settings.allowAgentMemoryAccess !== undefined
              ? Boolean(obj.settings.allowAgentMemoryAccess)
              : true,
          providers: {
            ...seed.settings.providers,
            ...(obj.settings.providers || {}),
            geminiModel:
              !obj.settings.providers?.geminiModel ||
              obj.settings.providers.geminiModel === 'gemini-3.1-flash-lite'
                ? 'gemini-3.5-flash-lite'
                : obj.settings.providers.geminiModel,
            timeoutSeconds: Math.max(20, Number(obj.settings.providers?.timeoutSeconds) || 25),
          },
          hermes: { ...seed.settings.hermes, ...(obj.settings.hermes || {}) },
          needle3: {
            ...seed.settings.needle3,
            ...(obj.settings.needle3 || {}),
            baseUrl: obj.settings.needle3?.baseUrl || '',
            mode: obj.settings.needle3?.mode === 'bridge' ? 'bridge' : 'in-app',
          },
          artemis: {
            ...seed.settings.artemis,
            ...(obj.settings.artemis || {}),
            baseUrl: obj.settings.artemis?.baseUrl || '',
            mode: obj.settings.artemis?.mode === 'bridge' ? 'bridge' : 'in-app',
            autoApproveSafeActions:
              obj.settings.artemis?.autoApproveSafeActions !== undefined
                ? Boolean(obj.settings.artemis.autoApproveSafeActions)
                : true,
          },
          voice: {
            ...seed.settings.voice,
            ...(obj.settings.voice || {}),
            sttProvider: 'browser',
            profile: obj.settings.voice?.profile || 'jarvis',
            pitch: typeof obj.settings.voice?.pitch === 'number' ? obj.settings.voice.pitch : 1.0,
            volume: typeof obj.settings.voice?.volume === 'number' ? obj.settings.voice.volume : 1.0,
            preferOffline: Boolean(obj.settings.voice?.preferOffline),
            providerPriority:
              Array.isArray(obj.settings.voice?.providerPriority) &&
              obj.settings.voice.providerPriority.length > 0
                ? obj.settings.voice.providerPriority
                : seed.settings.voice.providerPriority,
            openSourceTtsPreset: obj.settings.voice?.openSourceTtsPreset || 'kyros-clear',
          },
        }
      : seed.settings,
    creatorLife: obj.creatorLife
      ? {
          ...seed.creatorLife,
          ...obj.creatorLife,
          creatorProfile: {
            ...seed.creatorLife.creatorProfile,
            ...(obj.creatorLife.creatorProfile || {}),
          },
          briefingSettings: {
            ...seed.creatorLife.briefingSettings,
            ...(obj.creatorLife.briefingSettings || {}),
          },
          ideas: Array.isArray(obj.creatorLife.ideas) ? obj.creatorLife.ideas : [],
          videoProjects: Array.isArray(obj.creatorLife.videoProjects)
            ? obj.creatorLife.videoProjects
            : [],
          contentCalendar: Array.isArray(obj.creatorLife.contentCalendar)
            ? obj.creatorLife.contentCalendar
            : [],
          creatorTasks: Array.isArray(obj.creatorLife.creatorTasks)
            ? obj.creatorLife.creatorTasks
            : [],
          dailyTasks: Array.isArray(obj.creatorLife.dailyTasks)
            ? obj.creatorLife.dailyTasks
            : [],
          calendarEvents: Array.isArray(obj.creatorLife.calendarEvents)
            ? obj.creatorLife.calendarEvents
            : [],
          reminders: Array.isArray(obj.creatorLife.reminders) ? obj.creatorLife.reminders : [],
          briefingHistory: Array.isArray(obj.creatorLife.briefingHistory)
            ? obj.creatorLife.briefingHistory
            : [],
          connectedAccounts:
            Array.isArray(obj.creatorLife.connectedAccounts) &&
            obj.creatorLife.connectedAccounts.length > 0
              ? obj.creatorLife.connectedAccounts
              : seed.creatorLife.connectedAccounts,
          missions: Array.isArray(obj.creatorLife.missions) ? obj.creatorLife.missions : [],
          agentExecutions: Array.isArray(obj.creatorLife.agentExecutions)
            ? obj.creatorLife.agentExecutions
            : seed.creatorLife.agentExecutions,
        }
      : seed.creatorLife,
  };
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  try {
    const db = await openDatabase();
    if (db) {
      const fromIdb = await new Promise<unknown>((resolve) => {
        try {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).get('primary');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (fromIdb) {
        return migrateState(fromIdb);
      }
    }
  } catch {
    // fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return migrateState(JSON.parse(raw));
    }
  } catch {
    // fall through to seed
  }

  return createInitialSeedState();
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors in localStorage when IndexedDB is available
  }

  try {
    const db = await openDatabase();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(state, 'primary');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // ignore
  }
}

export function serializeBackup(state: PersistedAppState, apiKeys?: ApiKeyVault): string {
  const payload: KyrosBackupPayload = {
    schemaVersion: KYROS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    study: state.study,
    digitalHabits: state.digitalHabits,
    conversations: state.conversations,
    files: state.files,
    memories: state.memories,
    shortcuts: state.shortcuts,
    history: state.history,
    settings: state.settings,
    creatorLife: state.creatorLife,
    ...(apiKeys ? { apiKeys } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupWithKeys(jsonText: string): {
  state: PersistedAppState;
  apiKeys?: ApiKeyVault;
} {
  const parsed = JSON.parse(jsonText) as Partial<KyrosBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !parsed.study) {
    throw new Error('Invalid KYROS backup file: missing study state.');
  }
  return {
    state: migrateState(parsed),
    apiKeys: parsed.apiKeys,
  };
}

export function parseBackup(jsonText: string): PersistedAppState {
  return parseBackupWithKeys(jsonText).state;
}
