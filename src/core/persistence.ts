import type {
  ApiKeyVault,
  AppSettings,
  Conversation,
  KyrosBackupPayload,
  KyrosShortcut,
  MemoryItem,
  StudyState,
  TaskHistoryEntry,
  WorkspaceFile,
} from '../types/kyros';
import type { CreatorLifeState } from '../types/creatorLife';
import { createInitialCreatorLifeState } from './dailyLifeAgents';
import { addDaysIso, getTodayIso } from './studyLogic';

export const KYROS_SCHEMA_VERSION = 2;
const DB_NAME = 'kyros_command_center_db';
const DB_STORE = 'state_snapshots';
const LOCAL_STORAGE_KEY = 'kyros_state_v1';

export interface PersistedAppState {
  schemaVersion: number;
  study: StudyState;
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

  const subjects = [
    { id: 'sub-maths', name: 'Mathematics', color: 'cyan' as const, icon: 'Sigma', targetHoursPerWeek: 10 },
    { id: 'sub-science', name: 'Science', color: 'emerald' as const, icon: 'FlaskConical', targetHoursPerWeek: 9 },
    { id: 'sub-sst', name: 'Social Science', color: 'amber' as const, icon: 'Globe2', targetHoursPerWeek: 7 },
    { id: 'sub-english', name: 'English', color: 'violet' as const, icon: 'BookOpen', targetHoursPerWeek: 5 },
    { id: 'sub-hindi', name: 'Hindi', color: 'rose' as const, icon: 'Languages', targetHoursPerWeek: 4 },
  ];

  const chapters = [
    {
      id: 'ch-math-quad',
      subjectId: 'sub-maths',
      title: 'Quadratic Equations',
      topics: [
        { id: 't-q1', title: 'Standard form & factorization', completed: true },
        { id: 't-q2', title: 'Quadratic formula & discriminant', completed: true },
        { id: 't-q3', title: 'Nature of roots word problems', completed: false },
      ],
      stages: { C: true, N: true, Q: true, T: false, R: false },
      difficulty: 'Hard' as const,
      confidence: 3,
      priority: 'High' as const,
      notes: 'Watch sign errors when evaluating b² - 4ac for negative coefficients.',
      nextRevisionDue: today,
      revisionCount: 1,
    },
    {
      id: 'ch-math-trig',
      subjectId: 'sub-maths',
      title: 'Introduction to Trigonometry',
      topics: [
        { id: 't-tr1', title: 'Trigonometric ratios table', completed: true },
        { id: 't-tr2', title: 'Trigonometric identities proofs', completed: true },
        { id: 't-tr3', title: 'Heights & distances applications', completed: true },
      ],
      stages: { C: true, N: true, Q: true, T: true, R: false },
      difficulty: 'Hard' as const,
      confidence: 2,
      priority: 'High' as const,
      notes: 'Rehearse sin²θ + cos²θ transformations before pre-board.',
      nextRevisionDue: today,
      revisionCount: 2,
    },
    {
      id: 'ch-sci-life',
      subjectId: 'sub-science',
      title: 'Life Processes',
      topics: [
        { id: 't-lp1', title: 'Autotrophic & heterotrophic nutrition', completed: true },
        { id: 't-lp2', title: 'Human respiratory & circulatory pathways', completed: true },
        { id: 't-lp3', title: 'Excretion in nephrons', completed: true },
      ],
      stages: { C: true, N: true, Q: true, T: true, R: true },
      difficulty: 'Medium' as const,
      confidence: 4,
      priority: 'Medium' as const,
      notes: 'Practice labeled heart and nephron diagrams.',
      lastRevisedAt: nowTs - 86400000 * 2,
      nextRevisionDue: addDaysIso(today, 5),
      revisionCount: 3,
    },
    {
      id: 'ch-sci-elec',
      subjectId: 'sub-science',
      title: 'Electricity',
      topics: [
        { id: 't-el1', title: "Ohm's law & resistivity", completed: true },
        { id: 't-el2', title: 'Series and parallel resistor networks', completed: false },
        { id: 't-el3', title: 'Electric power & Joule heating', completed: false },
      ],
      stages: { C: true, N: true, Q: false, T: false, R: false },
      difficulty: 'Hard' as const,
      confidence: 2,
      priority: 'High' as const,
      notes: 'Need more numerical practice on mixed parallel-series circuits.',
      nextRevisionDue: today,
      revisionCount: 0,
    },
    {
      id: 'ch-sst-eur',
      subjectId: 'sub-sst',
      title: 'The Rise of Nationalism in Europe',
      topics: [
        { id: 't-eu1', title: 'French Revolution & Napoleonic Code', completed: true },
        { id: 't-eu2', title: 'Unification of Germany and Italy', completed: false },
        { id: 't-eu3', title: 'Balkan tensions & allegory', completed: false },
      ],
      stages: { C: true, N: false, Q: false, T: false, R: false },
      difficulty: 'Medium' as const,
      confidence: 3,
      priority: 'Medium' as const,
      notes: 'Create timeline flashcards for 1815, 1848, 1861, and 1871.',
      nextRevisionDue: addDaysIso(today, 2),
      revisionCount: 0,
    },
    {
      id: 'ch-eng-letter',
      subjectId: 'sub-english',
      title: 'A Letter to God & Analytical Writing',
      topics: [
        { id: 't-en1', title: 'Theme & irony summary', completed: true },
        { id: 't-en2', title: 'Extract-based comprehension', completed: true },
      ],
      stages: { C: true, N: true, Q: true, T: true, R: true },
      difficulty: 'Easy' as const,
      confidence: 5,
      priority: 'Low' as const,
      notes: 'Focus on crisp paragraph transitions.',
      nextRevisionDue: addDaysIso(today, 10),
      revisionCount: 2,
    },
    {
      id: 'ch-hin-surdas',
      subjectId: 'sub-hindi',
      title: 'Surdas ke Pad',
      topics: [
        { id: 't-hi1', title: 'Bhavarth & poetic devices', completed: true },
        { id: 't-hi2', title: 'NCERT textbook exercises', completed: false },
      ],
      stages: { C: true, N: true, Q: false, T: false, R: false },
      difficulty: 'Medium' as const,
      confidence: 3,
      priority: 'Medium' as const,
      notes: 'Revise Brajbhasha key vocabulary.',
      nextRevisionDue: addDaysIso(today, 3),
      revisionCount: 1,
    },
  ];

  const tasks = [
    {
      id: 'task-1',
      title: 'Quadratic Equations Practice Set',
      subjectId: 'sub-maths',
      chapterId: 'ch-math-quad',
      category: 'Question practice' as const,
      date: today,
      estimatedMinutes: 60,
      actualMinutes: 0,
      priority: 'High' as const,
      status: 'pending' as const,
      reminderTime: '18:30',
      notes: 'Solve 12 PYQ discriminant & word problems.',
      createdBy: 'user' as const,
    },
    {
      id: 'task-2',
      title: 'Read Nationalism in Europe (NCERT)',
      subjectId: 'sub-sst',
      chapterId: 'ch-sst-eur',
      category: 'NCERT reading' as const,
      date: today,
      estimatedMinutes: 45,
      actualMinutes: 0,
      priority: 'Medium' as const,
      status: 'pending' as const,
      reminderTime: '20:00',
      notes: 'Highlight unification dates and key leaders.',
      createdBy: 'user' as const,
    },
    {
      id: 'task-3',
      title: 'Revise Trigonometry Identities',
      subjectId: 'sub-maths',
      chapterId: 'ch-math-trig',
      category: 'Revision' as const,
      date: today,
      estimatedMinutes: 30,
      actualMinutes: 0,
      priority: 'High' as const,
      status: 'pending' as const,
      notes: 'Rapid flashcard recall + 5 identity proofs.',
      createdBy: 'kyros' as const,
    },
    {
      id: 'task-4',
      title: 'Life Processes Diagram Review',
      subjectId: 'sub-science',
      chapterId: 'ch-sci-life',
      category: 'Revision' as const,
      date: today,
      estimatedMinutes: 45,
      actualMinutes: 45,
      priority: 'Medium' as const,
      status: 'completed' as const,
      createdBy: 'user' as const,
    },
    {
      id: 'task-5',
      title: 'Electricity Circuit Numericals',
      subjectId: 'sub-science',
      chapterId: 'ch-sci-elec',
      category: 'PYQs' as const,
      date: addDaysIso(today, 1),
      estimatedMinutes: 50,
      actualMinutes: 0,
      priority: 'High' as const,
      status: 'pending' as const,
      createdBy: 'user' as const,
    },
  ];

  const mistakes = [
    {
      id: 'mis-1',
      questionTopic: 'Discriminant sign error in 2x² - 5x - 3 = 0',
      subjectId: 'sub-maths',
      chapterId: 'ch-math-quad',
      mistakeType: 'Sign error' as const,
      correctMethod: 'Write c = -3 explicitly before computing D = (-5)² - 4(2)(-3) = 25 + 24 = 49.',
      personalNotes: 'Always wrap negative terms in parentheses during substitution.',
      date: addDaysIso(today, -2),
      retryDate: today,
      retryStatus: 'pending' as const,
      retryCount: 0,
    },
    {
      id: 'mis-2',
      questionTopic: 'Equivalent resistance of parallel resistors (forgot reciprocal)',
      subjectId: 'sub-science',
      chapterId: 'ch-sci-elec',
      mistakeType: 'Formula forgotten' as const,
      correctMethod: 'Compute 1/Rp = 1/R1 + 1/R2 and invert the final fraction to get Rp.',
      personalNotes: 'Sanity check: Rp must always be smaller than the smallest branch resistor.',
      date: addDaysIso(today, -1),
      retryDate: addDaysIso(today, 1),
      retryStatus: 'pending' as const,
      retryCount: 1,
    },
  ];

  const exams = [
    {
      id: 'exam-preboard-math',
      name: 'Mathematics Pre-Board',
      date: addDaysIso(today, 21),
      subjectIds: ['sub-maths'],
      notes: 'Full syllabus NCERT + Exemplar + past 5 years PYQs.',
    },
    {
      id: 'exam-sci-unit',
      name: 'Science Mock Assessment',
      date: addDaysIso(today, 12),
      subjectIds: ['sub-science'],
      notes: 'Focus on Electricity numericals and Life Processes diagrams.',
    },
  ];

  const files: WorkspaceFile[] = [
    {
      id: 'file-1',
      name: 'Quadratic_Formula_Sheet.md',
      folder: 'Study Notes',
      category: 'Notes',
      mimeType: 'text/markdown',
      sizeBytes: 428,
      content:
        '# Quadratic Equations — Quick Reference\n\n- Standard Form: `ax² + bx + c = 0` (a ≠ 0)\n- Discriminant: `D = b² - 4ac`\n- Roots: `x = (-b ± √D) / (2a)`\n\n## Nature of Roots\n1. `D > 0`: Two distinct real roots\n2. `D = 0`: Two equal real roots\n3. `D < 0`: No real roots\n',
      createdAt: nowTs - 86400000 * 3,
      updatedAt: nowTs - 3600000 * 5,
      source: 'browser-workspace',
    },
    {
      id: 'file-2',
      name: 'Trigonometry_Identities.md',
      folder: 'Study Notes',
      category: 'Notes',
      mimeType: 'text/markdown',
      sizeBytes: 312,
      content:
        '# Core Trigonometric Identities\n\n- `sin²θ + cos²θ = 1`\n- `1 + tan²θ = sec²θ`\n- `1 + cot²θ = csc²θ`\n- `tan θ = sin θ / cos θ`\n',
      createdAt: nowTs - 86400000 * 2,
      updatedAt: nowTs - 3600000 * 2,
      source: 'browser-workspace',
    },
    {
      id: 'file-3',
      name: 'PreBoard_PYQ_Checklist.txt',
      folder: 'PYQs',
      category: 'Documents',
      mimeType: 'text/plain',
      sizeBytes: 245,
      content:
        'CBSE Class 10 Pre-Board PYQ Plan:\n[x] 2024 Set 1 - Life Processes\n[ ] 2024 Set 2 - Quadratic Equations\n[ ] 2023 Set 1 - Electricity Numericals\n[ ] 2023 Set 3 - Nationalism in Europe\n',
      createdAt: nowTs - 86400000,
      updatedAt: nowTs - 1800000,
      source: 'browser-workspace',
    },
  ];

  const memories: MemoryItem[] = [
    {
      id: 'mem-1',
      category: 'Study preference',
      title: 'C -> N -> Q -> T -> R Study Method',
      content: 'Prefers tracking every chapter through Concept, NCERT, Questions, Test, and Revision stages.',
      createdAt: nowTs - 86400000 * 5,
      updatedAt: nowTs - 86400000 * 5,
    },
    {
      id: 'mem-2',
      category: 'User preference',
      title: 'Communication Style',
      content: 'Concise, calm, direct responses in JARVIS style without unnecessary filler or emojis.',
      createdAt: nowTs - 86400000 * 4,
      updatedAt: nowTs - 86400000 * 4,
    },
    {
      id: 'mem-3',
      category: 'Project context',
      title: 'Hermes Bridge Isolation',
      content: 'Hermes is an external agent. KYROS connects strictly via configurable read/delegate endpoints when available.',
      createdAt: nowTs - 86400000 * 2,
      updatedAt: nowTs - 86400000 * 2,
    },
  ];

  const shortcuts: KyrosShortcut[] = [
    {
      id: 'sc-briefing',
      name: 'Morning Briefing',
      description: 'Compile live study target, pending tasks, due revisions, and exam countdown.',
      command: 'Morning briefing',
      category: 'Briefing',
      riskLevel: 'T0',
    },
    {
      id: 'sc-focus',
      name: 'Start Study Session',
      description: 'Launch distraction-free Focus Room with your highest-priority task.',
      command: 'Start study session',
      category: 'Study',
      riskLevel: 'T1',
    },
    {
      id: 'sc-tasks',
      name: 'Show Pending Tasks',
      description: 'Open today’s Study Planner filtered to active tasks.',
      command: "Show today's tasks",
      category: 'Study',
      riskLevel: 'T0',
    },
    {
      id: 'sc-summary',
      name: 'Daily Study Summary',
      description: 'Compute real completion stats from saved syllabus and tasks.',
      command: 'Daily study summary',
      category: 'Study',
      riskLevel: 'T0',
    },
    {
      id: 'sc-storage',
      name: 'Check Storage',
      description: 'Inspect browser workspace quota and saved file footprint.',
      command: 'Check my storage',
      category: 'System',
      riskLevel: 'T0',
    },
    {
      id: 'sc-hermes',
      name: 'Connect to Hermes',
      description: 'Run capability discovery and health check on configured Hermes bridge.',
      command: 'Connect to Hermes',
      category: 'System',
      riskLevel: 'T0',
    },
  ];

  const conversations: Conversation[] = [
    {
      id: 'conv-welcome',
      title: 'KYROS Command Briefing',
      createdAt: nowTs - 3600000,
      updatedAt: nowTs - 3600000,
      provider: 'gemini',
      messages: [
        {
          id: 'msg-init-1',
          role: 'assistant',
          content:
            'All local subsystems are online. Your Study Manager is synced with 3 pending tasks for today and 3 chapters due for revision. How may I assist you?',
          timestamp: nowTs - 3600000,
          provider: 'direct',
        },
      ],
    },
  ];

  const history: TaskHistoryEntry[] = [
    {
      id: 'hist-init-1',
      category: 'study',
      title: 'Completed: Life Processes Diagram Review',
      detail: '45 min logged toward daily study target.',
      riskLevel: 'T1',
      status: 'success',
      timestamp: nowTs - 1200000,
      durationMs: 12,
    },
    {
      id: 'hist-init-2',
      category: 'system',
      title: 'KYROS Local Workspace Initialized',
      detail: 'Local-first storage verified and schema v1 mounted.',
      riskLevel: 'T0',
      status: 'success',
      timestamp: nowTs - 3600000,
      durationMs: 28,
    },
  ];

  const settings: AppSettings = {
    theme: 'cosmic',
    reducedMotion: false,
    memoryEnabled: true,
    notificationsEnabled: false,
    showRightActivityPanel: true,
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
      sttProvider: 'whisper-base',
      whisperModelId: 'onnx-community/whisper-base',
      ttsProvider: 'elevenlabs',
      elevenLabsVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
      geminiTtsVoice: 'Kore',
      geminiTtsModel: 'gemini-3.8-flash-lite-tts',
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
        dailyTargetMinutes: 360,
        revisionIntervalsDays: [1, 3, 7, 14, 30],
        aiCoachPermission: true,
      },
      subjects,
      chapters,
      tasks,
      mistakes,
      revisionHistory: [],
      tests: [],
      focusSessions: [
        {
          id: 'fs-1',
          taskId: 'task-4',
          taskTitle: 'Life Processes Diagram Review',
          subjectId: 'sub-science',
          durationMinutes: 45,
          mode: 'focus',
          completedAt: nowTs - 1200000,
          completed: true,
        },
      ],
      exams,
    },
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

export function migrateState(raw: unknown): PersistedAppState {
  const seed = createInitialSeedState();
  if (!raw || typeof raw !== 'object') return seed;
  const obj = raw as Partial<PersistedAppState>;
  return {
    schemaVersion: KYROS_SCHEMA_VERSION,
    study: obj.study ? { ...seed.study, ...obj.study, profile: { ...seed.study.profile, ...obj.study.profile } } : seed.study,
    conversations: Array.isArray(obj.conversations) && obj.conversations.length > 0 ? obj.conversations : seed.conversations,
    files: Array.isArray(obj.files) ? obj.files : seed.files,
    memories: Array.isArray(obj.memories) ? obj.memories : seed.memories,
    shortcuts: Array.isArray(obj.shortcuts) && obj.shortcuts.length > 0 ? obj.shortcuts : seed.shortcuts,
    history: Array.isArray(obj.history) ? obj.history : seed.history,
    settings: obj.settings
      ? {
          ...seed.settings,
          ...obj.settings,
          providers: {
            ...seed.settings.providers,
            ...(obj.settings.providers || {}),
            geminiModel:
              !obj.settings.providers?.geminiModel || obj.settings.providers.geminiModel === 'gemini-3.1-flash-lite'
                ? 'gemini-3.5-flash-lite'
                : obj.settings.providers.geminiModel,
            timeoutSeconds: Math.max(20, Number(obj.settings.providers?.timeoutSeconds) || 25),
          },
          hermes: { ...seed.settings.hermes, ...(obj.settings.hermes || {}) },
          needle3: {
            ...seed.settings.needle3,
            ...(obj.settings.needle3 || {}),
            // Strip legacy localhost server defaults so Needle 3 runs 100% in-app offline
            baseUrl:
              obj.settings.needle3?.baseUrl === 'http://127.0.0.1:8081'
                ? ''
                : obj.settings.needle3?.baseUrl || '',
            mode: 'in-app',
          },
          artemis: {
            ...seed.settings.artemis,
            ...(obj.settings.artemis || {}),
            baseUrl:
              obj.settings.artemis?.baseUrl === 'http://127.0.0.1:8788'
                ? ''
                : obj.settings.artemis?.baseUrl || '',
            mode: 'in-app',
            autoApproveSafeActions:
              obj.settings.artemis?.autoApproveSafeActions !== undefined
                ? Boolean(obj.settings.artemis.autoApproveSafeActions)
                : true,
          },
          voice: { ...seed.settings.voice, ...(obj.settings.voice || {}) },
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
          videoProjects: Array.isArray(obj.creatorLife.videoProjects) ? obj.creatorLife.videoProjects : [],
          contentCalendar: Array.isArray(obj.creatorLife.contentCalendar) ? obj.creatorLife.contentCalendar : [],
          creatorTasks: Array.isArray(obj.creatorLife.creatorTasks) ? obj.creatorLife.creatorTasks : [],
          dailyTasks: Array.isArray(obj.creatorLife.dailyTasks) ? obj.creatorLife.dailyTasks : [],
          calendarEvents: Array.isArray(obj.creatorLife.calendarEvents) ? obj.creatorLife.calendarEvents : [],
          reminders: Array.isArray(obj.creatorLife.reminders) ? obj.creatorLife.reminders : [],
          briefingHistory: Array.isArray(obj.creatorLife.briefingHistory) ? obj.creatorLife.briefingHistory : [],
          connectedAccounts:
            Array.isArray(obj.creatorLife.connectedAccounts) && obj.creatorLife.connectedAccounts.length > 0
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
  // Fast check from localStorage first, then verify IndexedDB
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
