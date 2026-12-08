import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Home,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Settings,
  X,
} from 'lucide-react';
import { GlobalCommandBar } from './components/GlobalCommandBar';
import { KyrosCoreOrb, getCoreStateLabel } from './components/KyrosCoreOrb';
import { VoiceOverlay } from './components/VoiceOverlay';
import { ApprovalModal } from './components/ApprovalModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HomeView } from './views/HomeView';
import { ChatView } from './views/ChatView';
import { StudyManagerView } from './views/StudyManagerView';
import {
  AppearanceView,
  AppLauncherView,
  AutomationsView,
  MemoryView,
  MoreHubPanel,
  PrivacyPermissionsView,
  ProfileGoalsView,
  SkillsView,
  SystemMonitorView,
} from './views/MoreHubViews';
import { SettingsView } from './views/SettingsView';
import { CommandCenterView } from './views/creator/CommandCenterView';
import { CreatorStudioView } from './views/creator/CreatorStudioView';
import { ContentCalendarView } from './views/creator/ContentCalendarView';
import { DailyTasksView } from './views/creator/DailyTasksView';
import {
  CalendarConnectionsView,
  CalendarIntelligenceView,
  RemindersView,
} from './views/creator/CalendarAndConnectionsView';
import { DailyBriefingView } from './views/creator/DailyBriefingView';
import {
  ALLOWLISTED_WEB_APPS,
  resolveModelOption,
  routeCommand,
  routeCommandWithNeedle3,
  type ModelQuickOption,
  type ParsedCommand,
} from './core/commandRouter';
import {
  completeOneShotAI,
  delegateToArtemis,
  delegateToHermes,
  discoverArtemis,
  discoverHermesBridge,
  fetchProviderEnvStatus,
  fetchSystemMetrics,
  streamAIChat,
  type ProviderEnvStatus,
} from './core/aiClient';
import { normalizeChatError } from './core/chatErrors';
import {
  buildDigitalHabitsAiPromptContext,
  checkAndroidUsagePermission,
  openAndroidUsageAccessSettings,
  syncAndroidUsageSummaries,
} from './core/digitalHabits';
import { fetchTtsStatus, StreamingTTSEngine } from './core/speechEngine';
import {
  buildJarvisSystemPrompt,
  compactConversationMessages,
  createEmptyActiveContext,
  resolveFollowUpInput,
  type KyrosActiveContext,
} from './core/contextManager';
import {
  buildJarvisAppOpenReply,
  buildJarvisBatteryReply,
  buildJarvisMicroTaskReply,
  buildJarvisTimerReply,
  buildJarvisTorchReply,
  buildNaturalAgentReply,
} from './core/jarvisReplies';
import {
  approveCreatorMissionFinalGate,
  buildVideoProjectFromSeo,
  cancelCreatorMission,
  createCreatorProductionMission,
  generateVideoIdeas,
  generateWeeklyContentCalendar,
  generateYouTubeSeoPackage,
  pauseCreatorMission,
  runCreatorMissionSteps,
} from './core/creatorIntelligence';
import {
  addCalendarEventDeduplicated,
  addMinutesToTime,
  buildDailyBriefing,
  buildTaskDedupeKey,
  computeDailyTaskStats,
  createReminderDeduplicated,
  dispatchBrowserNotification,
  evaluateDueReminders,
  fetchLiveWeatherSummary,
  generateTaskBreakdownSteps,
  parseNaturalDailyTask,
  parseNaturalDateTime,
  syncCreatorCalendarToLocalEvents,
} from './core/dailyLifeAgents';
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  disconnectGoogleCalendar,
  disconnectYouTubeSession,
  fetchAuthorizedYouTubeChannel,
  fetchGoogleCalendarEvents,
  initGoogleWorkspaceAuth,
  setYouTubeSessionToken,
  signInGoogleCalendar,
} from './core/googleWorkspaceAuth';
import {
  buildGenericScreenPlaybook,
  buildInstagramFollowPlaybook,
  buildScreenshotPlaybook,
  buildWhatsAppSendPlaybook,
  buildYouTubeSubscribePlaybook,
  executeAccessibilityPlaybook,
  isAccessibilityEnabled,
  openAppByPackage,
  openIntentUrl,
  performGlobalAction,
  requestAccessibilityPermission,
  setDeviceTorch,
  type InAppPlaybook,
} from './core/accessibilityBridge';
import {
  EMPTY_API_KEY_VAULT,
  loadApiKeys,
  loadApiKeysSync,
  saveApiKeys,
} from './core/apiKeysStore';
import {
  planMicroTasks,
  type MicroTaskStep,
  type MicroTaskStepOutcome,
} from './core/microTaskEngine';
import { useKyrosVoice } from './hooks/useKyrosVoice';
import {
  formatBytes,
  readBrowserTelemetry,
  type BrowserTelemetrySnapshot,
} from './core/deviceCapabilities';
import {
  createInitialSeedState,
  loadPersistedState,
  parseBackupWithKeys,
  savePersistedState,
  serializeBackup,
  type PersistedAppState,
} from './core/persistence';
import {
  addDaysIso,
  calculateOverallSyllabusProgress,
  computeNextRevisionDate,
  createIdleActiveTimer,
  finishActiveTimer,
  getActiveTimerFocusedMs,
  getDueRevisions,
  getNextRecommendedTask,
  getTodayIso,
  getTodayStudySummary,
  getUpcomingExams,
  pauseActiveTimer,
  resumeActiveTimer,
  startActiveTimer,
  type RescheduleProposal,
} from './core/studyLogic';
import type {
  ActiveOperation,
  AIProviderId,
  ApiKeyVault,
  ApprovalRequest,
  AppUsageCategory,
  ChatAttachment,
  HermesStatus,
  KyrosCoreState,
  MoreSubView,
  PrimaryNavTab,
  RiskLevel,
  StudySubTab,
  SyllabusItemStatus,
  SystemMetricsSnapshot,
  TaskHistoryEntry,
  TtsPlaybackStatus,
  TtsStatusSnapshot,
} from './types/kyros';
import type { CalendarEvent, CreatorFormat, CreatorMission, DailyTask } from './types/creatorLife';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Opens an external http(s) URL in a new browser tab using a standard DOM anchor click
 * (avoids window.open while still launching cleanly on user-initiated commands).
 */
function launchExternalUrl(rawUrl: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const anchor = document.createElement('a');
    anchor.href = parsed.toString();
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}

const PRIMARY_NAV: Array<{
  id: PrimaryNavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'study', label: 'Study', shortLabel: 'Study', icon: BookOpen },
  { id: 'more', label: 'More', shortLabel: 'More', icon: MoreHorizontal },
];

export default function App() {
  const [state, setState] = useState<PersistedAppState>(() => createInitialSeedState());
  const [apiKeys, setApiKeys] = useState<ApiKeyVault>(() => loadApiKeysSync());
  const [hydrated, setHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<PrimaryNavTab>('home');
  const [studyTab, setStudyTab] = useState<StudySubTab>('overview');
  const [moreSubView, setMoreSubView] = useState<MoreSubView>('hub');
  const [activeConversationId, setActiveConversationId] = useState<string>('conv-welcome');

  const [coreState, setCoreState] = useState<KyrosCoreState>('idle');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [includeStudyContext, setIncludeStudyContext] = useState(true);

  const [envStatus, setEnvStatus] = useState<ProviderEnvStatus | null>(null);
  const [hostMetrics, setHostMetrics] = useState<SystemMetricsSnapshot | null>(null);
  const [metricsHistory, setMetricsHistory] = useState<Array<{ cpu: number; ram: number; ts: number }>>([]);
  const [browserTelemetry, setBrowserTelemetry] = useState<BrowserTelemetrySnapshot | null>(null);
  const [hermesStatus, setHermesStatus] = useState<HermesStatus>({
    connected: false,
    status: 'unconfigured',
    latencyMs: 0,
    message: 'Optional Termux/Hermes bridge not configured. KYROS runs 100% standalone.',
    capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
  });

  const [activeOps, setActiveOps] = useState<ActiveOperation[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  const [activeApprovalModal, setActiveApprovalModal] = useState<ApprovalRequest | null>(null);
  const [accessibilityEnabled, setAccessibilityEnabled] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<{
    title: string;
    body: string;
    tone: 'cyan' | 'amber' | 'rose';
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);
  const [lastJarvisReply, setLastJarvisReply] = useState<string>('');
  const [ttsStatus, setTtsStatus] = useState<TtsStatusSnapshot | null>(null);
  const [ttsPlaybackStatus, setTtsPlaybackStatus] = useState<TtsPlaybackStatus | null>(null);
  const [consoleOutputs, setConsoleOutputs] = useState<
    Array<{ id: string; command: string; output: string; route: string; timestamp: number }>
  >([]);

  // Persistent Study Session Timer UI clock + Digital Habits report loading flag
  const [timerNowMs, setTimerNowMs] = useState<number>(() => Date.now());
  const [isGeneratingHabitsReport, setIsGeneratingHabitsReport] = useState(false);

  const chatAbortRef = useRef<AbortController | null>(null);
  const isGeneratingRef = useRef(false);
  const ttsEngineRef = useRef<StreamingTTSEngine | null>(null);
  const runCommandTextRef = useRef<(text: string) => void>(() => {});
  const activeContextRef = useRef<KyrosActiveContext>(createEmptyActiveContext());

  // --- Hydrate from local-first IndexedDB / localStorage + Capacitor Preferences API Key Vault ---
  useEffect(() => {
    let mounted = true;
    Promise.all([loadPersistedState(), loadApiKeys()]).then(([loaded, loadedKeys]) => {
      if (!mounted) return;
      setState(loaded);
      setApiKeys(loadedKeys);
      if (loaded.conversations[0]?.id) {
        setActiveConversationId(loaded.conversations[0].id);
      }
      setHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleUpdateApiKeys = useCallback((patch: Partial<ApiKeyVault>) => {
    setApiKeys((prev) => {
      const next = { ...EMPTY_API_KEY_VAULT, ...prev, ...patch };
      void saveApiKeys(next);
      return next;
    });
  }, []);

  const handleReplaceApiKeys = useCallback((nextKeys: ApiKeyVault) => {
    const clean = { ...EMPTY_API_KEY_VAULT, ...nextKeys };
    setApiKeys(clean);
    void saveApiKeys(clean);
  }, []);

  // --- Debounced Persistence Save ---
  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      savePersistedState(state);
    }, 180);
    return () => clearTimeout(handle);
  }, [state, hydrated]);

  // --- Real Telemetry & Provider Env Discovery ---
  const sampleTelemetry = useCallback(async () => {
    try {
      const [metrics, browser] = await Promise.all([
        fetchSystemMetrics().catch(() => null),
        readBrowserTelemetry().catch(() => null),
      ]);
      if (metrics) {
        setHostMetrics(metrics);
        setMetricsHistory((prev) => [
          ...prev.slice(-23),
          { cpu: metrics.cpu.usagePercent, ram: metrics.ram.usagePercent, ts: metrics.timestamp },
        ]);
      }
      if (browser) {
        setBrowserTelemetry(browser);
      }
    } catch {
      // ignore transient poll failures
    }
  }, []);

  useEffect(() => {
    fetchProviderEnvStatus()
      .then((status) => setEnvStatus(status))
      .catch(() => null);
    sampleTelemetry();
    const interval = setInterval(sampleTelemetry, 12000);
    return () => clearInterval(interval);
  }, [sampleTelemetry]);

  // --- Helper: Log Task History ---
  const logHistory = useCallback(
    (entry: Omit<TaskHistoryEntry, 'id' | 'timestamp'>) => {
      setState((prev) => ({
        ...prev,
        history: [
          {
            ...entry,
            id: uid('hist'),
            timestamp: Date.now(),
          },
          ...prev.history,
        ].slice(0, 150),
      }));
    },
    [],
  );

  // --- Check Native Android Accessibility Status on Mount ---
  useEffect(() => {
    isAccessibilityEnabled()
      .then((enabled) => setAccessibilityEnabled(enabled))
      .catch(() => setAccessibilityEnabled(false));
  }, []);

  const refreshTtsStatus = useCallback(() => {
    ttsEngineRef.current?.resetCloudAvailability();
    fetchTtsStatus(apiKeys.gemini)
      .then((status) => setTtsStatus(status))
      .catch(() => null);
  }, [apiKeys.gemini]);

  useEffect(() => {
    refreshTtsStatus();
  }, [refreshTtsStatus]);

  // --- Sentence-by-Sentence Multi-Provider TTS Engine (ElevenLabs -> Gemini -> Device) ---
  if (!ttsEngineRef.current) {
    ttsEngineRef.current = new StreamingTTSEngine({
      language: state.settings.voice.language,
      rate: state.settings.voice.speechRate,
      provider: state.settings.voice.ttsProvider || 'elevenlabs',
      elevenLabsVoiceId: state.settings.voice.elevenLabsVoiceId,
      geminiTtsVoice: state.settings.voice.geminiTtsVoice,
      geminiTtsModel: state.settings.voice.geminiTtsModel,
      openSourceTtsPreset: state.settings.voice.openSourceTtsPreset,
      fallbackToDevice: state.settings.voice.ttsFallbackToDevice !== false,
      geminiApiKey: apiKeys.gemini,
      onSpeakingChange: (speaking) => {
        setCoreState((prev) => {
          if (speaking) return 'speaking';
          return prev === 'speaking' ? 'idle' : prev;
        });
      },
      onStatusChange: (status) => {
        setTtsPlaybackStatus(status);
      },
    });
  }

  useEffect(() => {
    ttsEngineRef.current?.updateConfig({
      language: state.settings.voice.language,
      rate: state.settings.voice.speechRate,
      provider: state.settings.voice.ttsProvider || 'elevenlabs',
      elevenLabsVoiceId: state.settings.voice.elevenLabsVoiceId,
      geminiTtsVoice: state.settings.voice.geminiTtsVoice,
      geminiTtsModel: state.settings.voice.geminiTtsModel,
      openSourceTtsPreset: state.settings.voice.openSourceTtsPreset,
      fallbackToDevice: state.settings.voice.ttsFallbackToDevice !== false,
      geminiApiKey: apiKeys.gemini,
      availableCloudProviders: ttsStatus
        ? {
            elevenlabs: ttsStatus.elevenlabs.configured,
            gemini: ttsStatus.gemini.configured,
          }
        : undefined,
      onSpeakingChange: (speaking) => {
        setCoreState((prev) => {
          if (speaking) return 'speaking';
          return prev === 'speaking' ? 'idle' : prev;
        });
      },
      onStatusChange: (status) => {
        setTtsPlaybackStatus(status);
      },
    });
  }, [
    state.settings.voice.language,
    state.settings.voice.speechRate,
    state.settings.voice.ttsProvider,
    state.settings.voice.elevenLabsVoiceId,
    state.settings.voice.geminiTtsVoice,
    state.settings.voice.geminiTtsModel,
    state.settings.voice.openSourceTtsPreset,
    state.settings.voice.ttsFallbackToDevice,
    apiKeys.gemini,
    ttsStatus,
  ]);

  useEffect(() => {
    return () => {
      ttsEngineRef.current?.stop();
    };
  }, []);

  const speakText = useCallback((rawText: string) => {
    if (!rawText.trim()) return;
    ttsEngineRef.current?.speakNow(rawText);
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsEngineRef.current?.stop();
  }, []);

  // --- Google Workspace Auth Session Sync ---
  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user) => {
        setState((prev) => ({
          ...prev,
          creatorLife: {
            ...prev.creatorLife,
            connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
              acc.provider === 'google_calendar'
                ? {
                    ...acc,
                    status: 'connected',
                    accountEmail: user.email || undefined,
                    displayName: user.displayName || undefined,
                    grantedScopes: [...acc.requiredScopes],
                    errorMessage: undefined,
                  }
                : acc,
            ),
          },
        }));
      },
      () => {
        setState((prev) => ({
          ...prev,
          creatorLife: {
            ...prev.creatorLife,
            connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
              acc.provider === 'google_calendar' && acc.status === 'connected'
                ? { ...acc, status: 'disconnected', grantedScopes: [] }
                : acc,
            ),
          },
        }));
      },
    );
    return unsubscribe;
  }, []);

  // --- Due Reminder Polling Engine (30s interval) ---
  useEffect(() => {
    if (!hydrated) return;
    const checkReminders = () => {
      setState((prev) => {
        const res = evaluateDueReminders(prev.creatorLife.reminders, new Date());
        if (res.due.length === 0) return prev;
        for (const rem of res.due) {
          dispatchBrowserNotification('KYROS Reminder', rem.title);
          setBannerNotice({
            title: 'Reminder Due',
            body: `${rem.title} (${rem.triggerTime})`,
            tone: 'cyan',
          });
          if (prev.settings.voice.ttsEnabled) {
            ttsEngineRef.current?.speakNow(`Reminder: ${rem.title}`);
          }
        }
        return {
          ...prev,
          creatorLife: {
            ...prev.creatorLife,
            reminders: res.updated,
          },
        };
      });
    };
    checkReminders();
    const timer = setInterval(checkReminders, 30000);
    return () => clearInterval(timer);
  }, [hydrated]);

  // --- Persistent Study Timer Tick Loop (derived from timestamps, survives reload) ---
  useEffect(() => {
    if (state.study.activeTimer.status !== 'running') return;
    setTimerNowMs(Date.now());
    const id = setInterval(() => {
      setTimerNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [state.study.activeTimer.status]);

  // Keep Study Session Timer visible in Task Ribbon while running
  const visibleActiveOps = useMemo(() => {
    const ops = [...activeOps];
    if (state.study.activeTimer.status === 'running') {
      const focusedSec = Math.floor(getActiveTimerFocusedMs(state.study.activeTimer, timerNowMs) / 1000);
      const m = Math.floor(focusedSec / 60);
      const s = focusedSec % 60;
      ops.unshift({
        id: 'op-focus-timer',
        label: `Study Timer (${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')})`,
        kind: 'focus',
        startedAt: state.study.activeTimer.startedAt || Date.now(),
        cancellable: true,
      });
    }
    return ops;
  }, [activeOps, state.study.activeTimer, timerNowMs]);

  // --- Navigation Helper ---
  const navigateTo = useCallback((tab: PrimaryNavTab, sub?: StudySubTab | MoreSubView) => {
    setActiveTab(tab);
    if (tab === 'study' && sub) {
      setStudyTab(sub as StudySubTab);
    } else if (tab === 'more') {
      setMoreSubView((sub as MoreSubView) || 'hub');
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // --- Build System Instruction with Context Gating (Study & Digital Habits injected ONLY when relevant) ---
  const buildSystemInstruction = useCallback(
    (query = '', olderSummary = '') => {
      return buildJarvisSystemPrompt({
        query,
        studentName: state.study.profile.studentName || 'Student',
        memories: state.memories,
        memoryEnabled: state.settings.memoryEnabled,
        includeStudyContext,
        study: state.study,
        digitalHabits: state.digitalHabits,
        creatorLife: state.creatorLife,
        activeContext: activeContextRef.current,
        olderSummary,
        todayIso: getTodayIso(),
      });
    },
    [
      state.study,
      state.digitalHabits,
      state.memories,
      state.settings.memoryEnabled,
      includeStudyContext,
      state.creatorLife,
    ],
  );

  // --- Append a direct command + JARVIS reply to active Chat thread ---
  const appendChatExchange = useCallback(
    (userText: string, assistantMarkdown: string, spokenSummary?: string) => {
      const targetConvId = activeConversationId || state.conversations[0]?.id;
      const nowTs = Date.now();
      setLastJarvisReply(spokenSummary || assistantMarkdown);
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextTitle =
            c.messages.length <= 1 ? userText.slice(0, 38) + (userText.length > 38 ? '…' : '') : c.title;
          return {
            ...c,
            title: nextTitle,
            updatedAt: nowTs,
            messages: [
              ...c.messages,
              { id: uid('msg-u'), role: 'user', content: userText, timestamp: nowTs },
              {
                id: uid('msg-a'),
                role: 'assistant',
                content: assistantMarkdown,
                timestamp: nowTs + 1,
                provider: 'direct',
                model: 'KYROS JARVIS Core',
              },
            ],
          };
        }),
      }));
    },
    [activeConversationId, state.conversations],
  );

  // --- Instant /model Switcher Handler ---
  const handleSwitchModel = useCallback(
    (option: ModelQuickOption) => {
      setState((prev) => {
        const nextProviders = { ...prev.settings.providers };
        const nextNeedle3 = { ...prev.settings.needle3 };

        if (option.id === 'needle3') {
          nextNeedle3.enabled = true;
          nextProviders.activeProvider = 'ollama';
          nextProviders.ollamaModel = option.model;
        } else if (option.provider === 'gemini') {
          nextProviders.activeProvider = 'gemini';
          nextProviders.geminiModel = option.model;
        } else if (option.provider === 'ollama') {
          nextProviders.activeProvider = 'ollama';
          nextProviders.ollamaModel = prev.settings.providers.ollamaModel || option.model;
        } else {
          nextProviders.activeProvider = 'openai';
          nextProviders.openaiModel = option.model;
          if (option.baseUrl) nextProviders.openaiBaseUrl = option.baseUrl;
        }

        return {
          ...prev,
          settings: {
            ...prev.settings,
            providers: nextProviders,
            needle3: nextNeedle3,
          },
        };
      });

      const msg = `Active model switched to ${option.label} (${option.model}).`;
      setBannerNotice({
        title: 'Model Switched',
        body: msg,
        tone: 'cyan',
      });
      logHistory({
        category: 'system',
        title: `Switched model: ${option.model}`,
        detail: `${option.provider} · ${option.label}`,
        riskLevel: 'T0',
        status: 'success',
        durationMs: 2,
      });
      if (state.settings.voice.ttsEnabled) {
        speakText(`Model switched to ${option.label}.`);
      }
    },
    [logHistory, speakText, state.settings.voice.ttsEnabled],
  );

  // --- AI Chat Streaming Execution (Attachments, Non-Duplicating Retry, Friendly Errors, Streaming TTS) ---
  const sendChatMessage = useCallback(
    async (
      userText: string,
      options?:
        | string
        | {
            forceConversationId?: string;
            attachments?: ChatAttachment[];
            retryReplaceAssistantId?: string;
          },
    ) => {
      const normalizedOptions =
        typeof options === 'string' ? { forceConversationId: options } : options || {};
      const { forceConversationId, attachments, retryReplaceAssistantId } = normalizedOptions;
      const cleanInput = userText.trim();
      if ((!cleanInput && (!attachments || attachments.length === 0)) || isGeneratingRef.current) return;

      // Support inline /model and Artemis/in-app commands typed directly in Chat
      if (!retryReplaceAssistantId && cleanInput) {
        const quickParsed = routeCommand(cleanInput, hermesStatus.connected);
        if (quickParsed.route === 'MODEL_SWITCH') {
          const opt =
            (quickParsed.payload?.option as ModelQuickOption | undefined) ||
            resolveModelOption(quickParsed.target || '');
          if (opt) {
            handleSwitchModel(opt);
          } else {
            setBannerNotice({
              title: 'Model Switcher',
              body: 'Use /model gemini-3.5-flash-lite, /model gemini-3.8-flash, /model hydrogen, /model needle3, or /model ollama.',
              tone: 'cyan',
            });
          }
          return;
        }

        if (
          quickParsed.route === 'ARTEMIS' ||
          quickParsed.route === 'APPROVAL_REQUIRED' ||
          quickParsed.route === 'HERMES' ||
          (quickParsed.route === 'DIRECT' && quickParsed.intent !== 'system_status')
        ) {
          runCommandTextRef.current(cleanInput);
          return;
        }
      }

      const targetConvId = forceConversationId || activeConversationId || state.conversations[0]?.id;
      const existingConv = state.conversations.find((c) => c.id === targetConvId);
      const displayUserText =
        cleanInput || `Attached ${(attachments || []).map((a) => a.name).join(', ')}`;
      const followUp = resolveFollowUpInput(
        displayUserText,
        activeContextRef.current,
        existingConv?.messages || [],
      );
      if (
        !retryReplaceAssistantId &&
        followUp.resolvedText !== displayUserText &&
        followUp.usedContextHint?.startsWith('Re-using last opened app')
      ) {
        runCommandTextRef.current(followUp.resolvedText);
        return;
      }

      const attachmentContext =
        attachments && attachments.length > 0
          ? `\n\n[Attached files: ${attachments
              .map((a) =>
                a.textExcerpt
                  ? `${a.name} (${a.mimeType})\n---\n${a.textExcerpt}\n---`
                  : `${a.name} (${a.mimeType}, ${a.sizeBytes} bytes)`,
              )
              .join('\n')}]`
          : '';
      const effectivePrompt = `${followUp.resolvedText}${attachmentContext}`;

      isGeneratingRef.current = true;
      const startedAt = Date.now();
      const userMsgId = uid('msg-u');
      const assistantMsgId = retryReplaceAssistantId || uid('msg-a');
      const provider = state.settings.providers.activeProvider;
      const opId = uid('op-chat');

      const baseMessages = retryReplaceAssistantId
        ? (existingConv?.messages || []).filter((m) => m.id !== retryReplaceAssistantId)
        : existingConv?.messages || [];

      const { recentMessages: priorMessages, olderSummary } = compactConversationMessages(
        baseMessages,
        12,
      );

      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) => {
          if (c.id !== targetConvId) return c;
          if (retryReplaceAssistantId) {
            return {
              ...c,
              updatedAt: Date.now(),
              provider,
              messages: c.messages.map((m) =>
                m.id === retryReplaceAssistantId
                  ? {
                      ...m,
                      content: '',
                      error: undefined,
                      errorInfo: undefined,
                      stopped: false,
                      provider,
                      streaming: true,
                      timestamp: Date.now(),
                    }
                  : m,
              ),
            };
          }
          const nextTitle =
            c.messages.length <= 1
              ? displayUserText.slice(0, 38) + (displayUserText.length > 38 ? '…' : '')
              : c.title;
          return {
            ...c,
            title: nextTitle,
            updatedAt: Date.now(),
            provider,
            messages: [
              ...c.messages,
              {
                id: userMsgId,
                role: 'user',
                content: displayUserText,
                attachments,
                timestamp: Date.now(),
              },
              {
                id: assistantMsgId,
                role: 'assistant',
                content: '',
                timestamp: Date.now(),
                provider,
                streaming: true,
              },
            ],
          };
        }),
      }));

      const controller = new AbortController();
      chatAbortRef.current = controller;
      setCoreState('thinking');
      setActiveOps((prev) => [
        ...prev,
        { id: opId, label: `AI Chat (${provider})`, kind: 'chat', startedAt, cancellable: true },
      ]);

      const shouldStreamTts = state.settings.voice.ttsEnabled;
      if (shouldStreamTts) {
        ttsEngineRef.current?.startStream();
      }

      let finalFailed = false;
      try {
        activeContextRef.current = {
          ...activeContextRef.current,
          lastTopic: displayUserText.slice(0, 80),
          updatedAt: Date.now(),
        };
        const result = await streamAIChat({
          provider,
          settings: state.settings.providers,
          apiKeys,
          systemInstruction: buildSystemInstruction(effectivePrompt, olderSummary),
          messages: [...priorMessages, { role: 'user', content: effectivePrompt }],
          signal: controller.signal,
          onDelta: (chunk) => {
            if (shouldStreamTts) {
              ttsEngineRef.current?.pushDelta(chunk);
            }
            setState((prev) => ({
              ...prev,
              conversations: prev.conversations.map((c) => {
                if (c.id !== targetConvId) return c;
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: m.content + chunk } : m,
                  ),
                };
              }),
            }));
          },
        });

        setState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) => {
            if (c.id !== targetConvId) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: result.text || m.content, model: result.model, streaming: false }
                  : m,
              ),
            };
          }),
        }));

        if (result.text) {
          setLastJarvisReply(result.text);
        }

        if (shouldStreamTts) {
          ttsEngineRef.current?.flush();
        }

        logHistory({
          category: 'chat',
          title: `AI Chat (${provider}/${result.model})`,
          detail: displayUserText.slice(0, 90),
          riskLevel: 'T0',
          status: 'success',
          durationMs: Date.now() - startedAt,
        });
        if (!ttsEngineRef.current?.isSpeaking()) {
          setCoreState('idle');
        }
      } catch (err) {
        finalFailed = true;
        ttsEngineRef.current?.stop();
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const errorInfo = isAbort ? undefined : normalizeChatError(err);

        setState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) => {
            if (c.id !== targetConvId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      streaming: false,
                      stopped: isAbort,
                      error: isAbort ? undefined : errorInfo?.summary,
                      errorInfo,
                      content: isAbort ? m.content || '' : m.content,
                    }
                  : m,
              ),
            };
          }),
        }));

        logHistory({
          category: isAbort ? 'chat' : 'error',
          title: isAbort ? 'AI generation stopped' : `AI error (${provider})`,
          detail: isAbort ? 'Stopped by user.' : errorInfo?.summary || 'AI request failed.',
          riskLevel: 'T0',
          status: isAbort ? 'cancelled' : 'error',
          durationMs: Date.now() - startedAt,
        });
        setCoreState(isAbort ? 'idle' : 'error');
        if (!isAbort) {
          setTimeout(() => setCoreState('idle'), 3000);
        }
      } finally {
        setState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) => {
            if (c.id !== targetConvId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMsgId && m.streaming ? { ...m, streaming: false } : m,
              ),
            };
          }),
        }));
        isGeneratingRef.current = false;
        chatAbortRef.current = null;
        setActiveOps((prev) => prev.filter((o) => o.id !== opId));
        if (!finalFailed && !ttsEngineRef.current?.isSpeaking()) {
          setCoreState((prev) => (prev === 'thinking' ? 'idle' : prev));
        }
      }
    },
    [
      activeConversationId,
      apiKeys,
      hermesStatus.connected,
      state.conversations,
      state.settings.providers,
      state.settings.voice.ttsEnabled,
      buildSystemInstruction,
      handleSwitchModel,
      logHistory,
    ],
  );

  const stopGeneration = useCallback(() => {
    chatAbortRef.current?.abort();
    ttsEngineRef.current?.stop();
  }, []);

  // --- Hermes Discovery ---
  const handleDiscoverHermes = useCallback(async () => {
    const startedAt = Date.now();
    setCoreState('executing');
    setHermesStatus((prev) => ({ ...prev, status: 'checking' }));
    const res = await discoverHermesBridge(state.settings.hermes.baseUrl, state.settings.hermes.timeoutSeconds);
    setHermesStatus(res);
    setCoreState(res.connected ? 'idle' : 'idle');
    logHistory({
      category: 'hermes',
      title: res.connected ? 'Hermes bridge connected' : `Hermes check: ${res.status}`,
      detail: res.message,
      riskLevel: 'T0',
      status: res.connected ? 'success' : 'error',
      durationMs: Date.now() - startedAt,
    });
    return res;
  }, [state.settings.hermes.baseUrl, state.settings.hermes.timeoutSeconds, logHistory]);

  // --- Android Accessibility Permission & Artemis Probe ---
  const handleRequestAccessibility = useCallback(async () => {
    const res = await requestAccessibilityPermission();
    const enabledNow = await isAccessibilityEnabled();
    setAccessibilityEnabled(enabledNow);
    setBannerNotice({
      title: enabledNow ? 'Accessibility Active' : 'Android Accessibility Service',
      body: res.message,
      tone: enabledNow ? 'cyan' : 'amber',
    });
    logHistory({
      category: 'artemis',
      title: enabledNow ? 'Accessibility Service verified' : 'Accessibility permission requested',
      detail: res.message,
      riskLevel: 'T0',
      status: 'success',
      durationMs: 5,
    });
  }, [logHistory]);

  const handleTestArtemis = useCallback(async () => {
    const startedAt = Date.now();
    const res = await discoverArtemis(
      state.settings.artemis?.baseUrl || '',
      state.settings.artemis?.token || undefined,
    );
    setBannerNotice({
      title: res.connected ? 'Artemis Connected' : 'Artemis Standby',
      body: res.message,
      tone: res.connected ? 'cyan' : 'amber',
    });
    logHistory({
      category: 'artemis',
      title: res.connected ? 'Artemis bridge connected' : `Artemis check: ${res.status}`,
      detail: res.message,
      riskLevel: 'T0',
      status: res.connected ? 'success' : 'error',
      durationMs: Date.now() - startedAt,
    });
  }, [state.settings.artemis, logHistory]);

  // --- T2 / T3 Approval Queue Helper ---
  const enqueueApproval = useCallback(
    (req: Omit<ApprovalRequest, 'id' | 'createdAt' | 'status'>) => {
      const full: ApprovalRequest = {
        ...req,
        id: uid('appr'),
        createdAt: Date.now(),
        status: 'pending',
      };
      setCoreState(req.riskLevel === 'T3' ? 'error' : 'approval');
      if (req.riskLevel !== 'T3') {
        setPendingApprovals((prev) => [full, ...prev]);
      }
      setActiveApprovalModal(full);
    },
    [],
  );

  const handleApproveRequest = useCallback(
    async (id: string) => {
      const target =
        pendingApprovals.find((r) => r.id === id) ||
        (activeApprovalModal?.id === id ? activeApprovalModal : null);
      if (!target || target.riskLevel === 'T3') return;

      const startedAt = Date.now();
      setPendingApprovals((prev) => prev.filter((r) => r.id !== id));
      setActiveApprovalModal(null);
      setCoreState('idle');

      if (target.action === 'Clear Task History') {
        setState((prev) => ({ ...prev, history: [] }));
        setBannerNotice({
          title: 'Task history cleared',
          body: 'Approved T2 operation completed successfully.',
          tone: 'cyan',
        });
      } else if (target.action === 'Permanent File Deletion' && typeof target.payload?.fileId === 'string') {
        const fileId = target.payload.fileId;
        setState((prev) => ({ ...prev, files: prev.files.filter((f) => f.id !== fileId) }));
        logHistory({
          category: 'file',
          title: `Permanently deleted ${target.target}`,
          detail: 'Approved T2 file deletion executed.',
          riskLevel: 'T2',
          status: 'success',
          durationMs: Date.now() - startedAt,
        });
        setBannerNotice({
          title: 'File deleted',
          body: `${target.target} was permanently removed.`,
          tone: 'cyan',
        });
      } else if (target.action === 'Reset Local Workspace') {
        const fresh = createInitialSeedState();
        setState(fresh);
        setActiveConversationId(fresh.conversations[0].id);
        setBannerNotice({
          title: 'Workspace reset complete',
          body: 'Local study data and settings restored to initial state.',
          tone: 'cyan',
        });
      } else if (target.action === 'Artemis In-App Automation' && target.payload?.playbook) {
        const playbook = target.payload.playbook as InAppPlaybook;
        const opId = uid('op-artemis');
        setCoreState('executing');
        setActiveOps((prev) => [
          ...prev,
          { id: opId, label: `Artemis: ${playbook.title}`, kind: 'artemis', startedAt, cancellable: false },
        ]);
        try {
          const result = await executeAccessibilityPlaybook(playbook, {
            artemisBaseUrl: state.settings.artemis?.baseUrl,
            artemisToken: state.settings.artemis?.token,
          });
          setConsoleOutputs((prev) => [
            {
              id: uid('cmd'),
              command: playbook.title,
              output: result.message,
              route: `ARTEMIS · ${result.mode}`,
              timestamp: Date.now(),
            },
            ...prev.slice(0, 29),
          ]);
          setBannerNotice({
            title: result.ok ? 'Artemis Automation Ready' : 'Artemis Automation Notice',
            body: result.message,
            tone: result.ok ? 'cyan' : 'amber',
            linkUrl: result.fallbackUrl,
            linkLabel: result.fallbackLabel,
          });
          logHistory({
            category: 'artemis',
            title: playbook.title,
            detail: `${result.mode}: ${result.message}`,
            riskLevel: 'T2',
            status: result.ok ? 'success' : 'error',
            durationMs: Date.now() - startedAt,
          });
          if (state.settings.voice.ttsEnabled) {
            speakText(
              result.mode === 'native-android' && result.ok
                ? `Done. ${playbook.title} completed.`
                : result.message,
            );
          }
        } finally {
          setActiveOps((prev) => prev.filter((o) => o.id !== opId));
          if (!ttsEngineRef.current?.isSpeaking()) {
            setCoreState('idle');
          }
        }
      } else if (target.action === 'Artemis Workflow Delegation' && typeof target.payload?.prompt === 'string') {
        const prompt = target.payload.prompt;
        const opId = uid('op-artemis');
        setCoreState('executing');
        setActiveOps((prev) => [
          ...prev,
          { id: opId, label: 'Artemis Automation Agent', kind: 'artemis', startedAt, cancellable: false },
        ]);
        try {
          const resp = await delegateToArtemis({
            baseUrl: state.settings.artemis?.baseUrl,
            token: state.settings.artemis?.token,
            prompt,
          });
          const reply = resp.reply || 'Artemis completed the automation workflow.';
          setBannerNotice({
            title: 'Artemis Completed',
            body: reply.slice(0, 220),
            tone: 'cyan',
          });
          logHistory({
            category: 'artemis',
            title: 'Artemis workflow executed',
            detail: reply.slice(0, 140),
            riskLevel: 'T2',
            status: 'success',
            durationMs: Date.now() - startedAt,
          });
          if (state.settings.voice.ttsEnabled) {
            speakText(reply);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Artemis endpoint unreachable.';
          setBannerNotice({
            title: 'Artemis Offline',
            body: `${msg} Configure Artemis Endpoint in Settings > Hermes & Bridge Integration.`,
            tone: 'amber',
          });
          logHistory({
            category: 'artemis',
            title: 'Artemis delegation failed',
            detail: msg,
            riskLevel: 'T2',
            status: 'error',
            durationMs: Date.now() - startedAt,
          });
        } finally {
          setActiveOps((prev) => prev.filter((o) => o.id !== opId));
          if (!ttsEngineRef.current?.isSpeaking()) {
            setCoreState('idle');
          }
        }
      } else if (target.action === 'Create Google Calendar Event' && target.payload?.eventDraft) {
        const draft = target.payload.eventDraft as {
          title: string;
          date: string;
          startTime: string;
          endTime: string;
          description?: string;
        };
        try {
          const created = await createGoogleCalendarEvent(draft);
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              calendarEvents: addCalendarEventDeduplicated(prev.creatorLife.calendarEvents, {
                ...draft,
                source: 'google',
                googleEventId: created.id,
              }).events,
            },
          }));
          setBannerNotice({
            title: 'Google Calendar Updated',
            body: `Created "${draft.title}" on ${draft.date} (${draft.startTime}–${draft.endTime}).`,
            tone: 'cyan',
          });
        } catch (err) {
          setBannerNotice({
            title: 'Google Calendar Error',
            body: err instanceof Error ? err.message : 'Unable to create Google Calendar event.',
            tone: 'rose',
          });
        }
      } else if (target.action === 'Delete Google Calendar Event' && typeof target.payload?.googleEventId === 'string') {
        const googleEventId = target.payload.googleEventId;
        const localId = String(target.payload.localId || '');
        try {
          await deleteGoogleCalendarEvent(googleEventId);
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              calendarEvents: prev.creatorLife.calendarEvents.filter(
                (e) => e.id !== localId && e.googleEventId !== googleEventId,
              ),
            },
          }));
          setBannerNotice({
            title: 'Google Calendar Event Deleted',
            body: `Removed "${target.target}" from Google Calendar.`,
            tone: 'cyan',
          });
        } catch (err) {
          setBannerNotice({
            title: 'Google Calendar Delete Failed',
            body: err instanceof Error ? err.message : 'Unable to delete Google Calendar event.',
            tone: 'rose',
          });
        }
      } else if (target.action === 'Confirm YouTube Upload Readiness (Step 9)' && typeof target.payload?.missionId === 'string') {
        const missionId = target.payload.missionId;
        setState((prev) => ({
          ...prev,
          creatorLife: {
            ...prev.creatorLife,
            missions: prev.creatorLife.missions.map((m) =>
              m.id === missionId ? approveCreatorMissionFinalGate(m) : m,
            ),
          },
        }));
        setBannerNotice({
          title: 'Creator Mission Approved',
          body: 'Step 9 confirmed. Production package and upload checklist are marked ready for YouTube Studio.',
          tone: 'cyan',
        });
      }
    },
    [
      pendingApprovals,
      activeApprovalModal,
      state.settings.artemis,
      state.settings.voice.ttsEnabled,
      logHistory,
      speakText,
    ],
  );

  const handleDenyRequest = useCallback(
    (id: string) => {
      const target =
        pendingApprovals.find((r) => r.id === id) ||
        (activeApprovalModal?.id === id ? activeApprovalModal : null);
      setPendingApprovals((prev) => prev.filter((r) => r.id !== id));
      setActiveApprovalModal(null);
      setCoreState('idle');
      if (target) {
        logHistory({
          category: 'system',
          title: target.riskLevel === 'T3' ? `Blocked T3: ${target.title}` : `Denied T2: ${target.title}`,
          detail: target.expectedEffect,
          riskLevel: target.riskLevel,
          status: 'denied',
          durationMs: 1,
        });
      }
    },
    [pendingApprovals, activeApprovalModal, logHistory],
  );

  // --- Start Persistent Study Timer Helper ---
  const startFocusForTask = useCallback(
    (taskId?: string) => {
      const todayIso = getTodayIso();
      const targetTask = taskId
        ? state.study.tasks.find((t) => t.id === taskId)
        : getNextRecommendedTask(state.study, todayIso);
      const mins = targetTask?.estimatedMinutes
        ? Math.min(90, Math.max(15, targetTask.estimatedMinutes))
        : state.study.profile.preferredSessionMinutes || 45;
      const nowMs = Date.now();
      setTimerNowMs(nowMs);
      setState((prev) => ({
        ...prev,
        study: {
          ...prev.study,
          activeTimer: startActiveTimer(prev.study.activeTimer, nowMs, {
            mode: 'focus',
            plannedMinutes: mins,
            selectedTaskId: targetTask?.id || '',
            subjectId: targetTask?.subjectId || prev.study.activeTimer.subjectId,
            chapterId: targetTask?.chapterId || prev.study.activeTimer.chapterId,
            sessionType: targetTask?.category === 'Revision' ? 'revision' : 'learning',
          }),
        },
      }));
      setActiveTab('study');
      setStudyTab('focus');
      logHistory({
        category: 'study',
        title: `Started Study Timer${targetTask ? `: ${targetTask.title}` : ''}`,
        detail: `${mins} min planned session active.`,
        riskLevel: 'T1',
        status: 'success',
        durationMs: 5,
      });
    },
    [state.study, logHistory],
  );

  // --- Global Deterministic + Cactus Needle 3 -> Artemis Command Router Execution ---
  const executeParsedCommand = useCallback(
    async (parsed: ParsedCommand) => {
      const startedAt = Date.now();
      const appendConsole = (output: string) => {
        setConsoleOutputs((prev) => [
          {
            id: uid('cmd'),
            command: parsed.raw,
            output,
            route: `${parsed.route} · ${parsed.riskLevel}`,
            timestamp: Date.now(),
          },
          ...prev.slice(0, 29),
        ]);
      };

      const respondEverywhere = (
        chatMarkdown: string,
        spokenText = chatMarkdown,
        bannerTitle = parsed.label,
        tone: 'cyan' | 'amber' | 'rose' = 'cyan',
        linkUrl?: string,
        linkLabel?: string,
      ) => {
        appendConsole(spokenText);
        appendChatExchange(parsed.raw, chatMarkdown, spokenText);
        setBannerNotice({ title: bannerTitle, body: spokenText.slice(0, 220), tone, linkUrl, linkLabel });
        if (state.settings.voice.ttsEnabled) {
          speakText(spokenText);
        }
      };

      // Instant /model switcher
      if (parsed.route === 'MODEL_SWITCH') {
        const opt =
          (parsed.payload?.option as ModelQuickOption | undefined) ||
          resolveModelOption(parsed.target || '');
        if (opt) {
          handleSwitchModel(opt);
          const msg = `Switched active model to ${opt.label} (${opt.model}).`;
          appendConsole(msg);
          appendChatExchange(parsed.raw, msg, msg);
        } else {
          const msg = 'Available models: `/model gemini-3.5-flash-lite` | `gemini-3.8-flash` | `hydrogen` | `needle3` | `ollama`.';
          respondEverywhere(msg, 'Select a model such as gemini-3.5-flash-lite, gemini-3.8-flash, or hydrogen.', 'Model Switcher', 'cyan');
        }
        return;
      }

      // T3 / T2 Gates
      if (parsed.route === 'APPROVAL_REQUIRED') {
        if (parsed.riskLevel === 'T3') {
          const msg = 'Access denied. Privileged shell or unrestricted device commands are blocked by KYROS safety policy (T3).';
          respondEverywhere(msg, msg, 'Blocked (T3 Policy)', 'rose');
          enqueueApproval({
            title: parsed.label,
            action: 'Blocked Privileged Operation',
            target: parsed.raw,
            expectedEffect: msg,
            riskLevel: 'T3',
          });
          return;
        }
        if (parsed.intent === 'clear_history') {
          enqueueApproval({
            title: 'Clear Task History',
            action: 'Clear Task History',
            target: 'Local KYROS Task History Log',
            expectedEffect: parsed.expectedEffect || 'Permanently clears recorded history items.',
            riskLevel: 'T2',
          });
          respondEverywhere('Queued Task History clear for your explicit T2 confirmation.', undefined, 'Approval Required');
          return;
        }
      }

      // IN-APP ARTEMIS AUTOMATION (Runs directly without T2 popup when autoApproveSafeActions is ON!)
      if (parsed.route === 'ARTEMIS') {
        const autoRunSafe = state.settings.artemis?.autoApproveSafeActions !== false;

        if (parsed.intent === 'in_app_action') {
          const actionType = String(parsed.payload?.actionType || 'generic_click');
          let playbook: InAppPlaybook;
          if (actionType === 'youtube_subscribe') {
            playbook = buildYouTubeSubscribePlaybook(String(parsed.payload?.channel || parsed.target || 'YouTube'));
          } else if (actionType === 'instagram_follow') {
            playbook = buildInstagramFollowPlaybook(String(parsed.payload?.username || parsed.target || 'instagram'));
          } else if (actionType === 'whatsapp_send') {
            playbook = buildWhatsAppSendPlaybook(
              String(parsed.payload?.recipient || parsed.target || 'Contact'),
              String(parsed.payload?.message || 'Hello from KYROS'),
            );
          } else {
            playbook = buildGenericScreenPlaybook(parsed.raw, parsed.target);
          }

          if (autoRunSafe) {
            const opId = uid('op-artemis');
            setCoreState('executing');
            setActiveOps((prev) => [
              ...prev,
              { id: opId, label: `Artemis: ${playbook.title}`, kind: 'artemis', startedAt, cancellable: false },
            ]);
            try {
              const result = await executeAccessibilityPlaybook(playbook, {
                artemisBaseUrl: state.settings.artemis?.baseUrl,
                artemisToken: state.settings.artemis?.token,
              });
              const chatMsg = [
                result.message,
                ...(result.fallbackUrl ? ['', `[${result.fallbackLabel || 'Open link'}](${result.fallbackUrl})`] : []),
              ].join('\n');
              respondEverywhere(
                chatMsg,
                result.ok ? `Done. ${playbook.title}.` : result.message,
                'In-App Artemis Executed',
                result.ok ? 'cyan' : 'amber',
                result.fallbackUrl,
                result.fallbackLabel,
              );
              logHistory({
                category: 'artemis',
                title: playbook.title,
                detail: `${result.mode}: ${result.message}`,
                riskLevel: 'T1',
                status: result.ok ? 'success' : 'error',
                durationMs: Date.now() - startedAt,
              });
            } finally {
              setActiveOps((prev) => prev.filter((o) => o.id !== opId));
              if (!ttsEngineRef.current?.isSpeaking()) {
                setCoreState('idle');
              }
            }
            return;
          }

          enqueueApproval({
            title: playbook.title,
            action: 'Artemis In-App Automation',
            target: playbook.target,
            expectedEffect: playbook.expectedEffect,
            riskLevel: 'T2',
            payload: { playbook },
          });
          respondEverywhere(`Queued in-app automation "${playbook.title}" for explicit T2 approval.`, undefined, 'Approval Required');
          return;
        }

        // Explicit /artemis <goal> -> run via In-App Autonomous Micro-Task Planner directly when autoRunSafe is ON
        if (autoRunSafe) {
          parsed = {
            ...parsed,
            route: 'DIRECT',
            riskLevel: 'T1',
            intent: 'micro_task_plan',
            payload: { goal: parsed.target || parsed.raw, forceCloudPlanner: true },
          };
        } else {
          enqueueApproval({
            title: `Artemis Automation: ${(parsed.target || parsed.raw).slice(0, 48)}`,
            action: 'Artemis Workflow Delegation',
            target: state.settings.artemis?.baseUrl || 'In-App Artemis Engine',
            expectedEffect: `Executes "${parsed.target || parsed.raw}" via In-App Artemis.`,
            riskLevel: 'T2',
            payload: { prompt: parsed.target || parsed.raw },
          });
          respondEverywhere('Queued Artemis workflow for explicit T2 approval.', undefined, 'Approval Required');
          return;
        }
      }

      // HERMES Delegation
      if (parsed.route === 'HERMES') {
        if (!state.settings.hermes.baseUrl) {
          const msg = 'Hermes bridge is currently offline or unconfigured. You can add a bridge URL in Settings > Advanced / Optional Termux Bridge.';
          respondEverywhere(msg, msg, 'Hermes Offline', 'amber');
          logHistory({
            category: 'hermes',
            title: 'Hermes delegation unavailable',
            detail: msg,
            riskLevel: 'T1',
            status: 'error',
            durationMs: Date.now() - startedAt,
          });
          return;
        }

        const opId = uid('op-hermes');
        setCoreState('executing');
        setActiveOps((prev) => [
          ...prev,
          { id: opId, label: 'Hermes Agent Delegation', kind: 'hermes', startedAt, cancellable: false },
        ]);
        try {
          const resp = await delegateToHermes(
            state.settings.hermes.baseUrl,
            parsed.target || parsed.raw,
            state.settings.hermes.timeoutSeconds,
          );
          const reply = resp.reply || 'Hermes completed the request.';
          respondEverywhere(reply, reply, 'Hermes Response', 'cyan');
          logHistory({
            category: 'hermes',
            title: 'Hermes delegation succeeded',
            detail: reply.slice(0, 120),
            riskLevel: 'T1',
            status: 'success',
            durationMs: Date.now() - startedAt,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Hermes delegation failed.';
          respondEverywhere(msg, msg, 'Hermes Error', 'rose');
          logHistory({
            category: 'hermes',
            title: 'Hermes delegation failed',
            detail: msg,
            riskLevel: 'T1',
            status: 'error',
            durationMs: Date.now() - startedAt,
          });
        } finally {
          setActiveOps((prev) => prev.filter((o) => o.id !== opId));
          if (!ttsEngineRef.current?.isSpeaking()) {
            setCoreState('idle');
          }
        }
        return;
      }

      // AI Command Path
      if (parsed.route === 'AI') {
        setActiveTab('chat');
        appendConsole(`Routed to AI Assistant (${state.settings.providers.activeProvider}).`);
        await sendChatMessage(parsed.raw);
        return;
      }

      // DIRECT Deterministic Optimistic Execution (<20ms!)
      setCoreState('executing');
      const todayIso = getTodayIso();

      switch (parsed.intent) {
        case 'check_battery': {
          const telemetry = await readBrowserTelemetry();
          setBrowserTelemetry(telemetry);
          const jarvis = buildJarvisBatteryReply(
            telemetry.batteryLevelPercent,
            telemetry.batteryCharging,
          );
          appendConsole(jarvis.bannerText);
          appendChatExchange(parsed.raw, jarvis.chatMarkdown, jarvis.spokenText);
          setBannerNotice({ title: 'Battery Status', body: jarvis.bannerText, tone: 'cyan' });
          if (state.settings.voice.ttsEnabled) speakText(jarvis.spokenText);
          break;
        }
        case 'set_timer': {
          const secs = Math.max(60, Number(parsed.payload?.seconds) || Number(parsed.target) || 300);
          const mins = Math.max(1, Math.round(secs / 60));
          const minsLabel = `${mins}-minute`;
          const nowMs = Date.now();
          setTimerNowMs(nowMs);
          setState((prev) => ({
            ...prev,
            study: {
              ...prev.study,
              activeTimer: startActiveTimer(prev.study.activeTimer, nowMs, {
                mode: 'focus',
                plannedMinutes: mins,
                selectedTaskId: '',
              }),
            },
          }));
          const jarvis = buildJarvisTimerReply(minsLabel);
          appendConsole(jarvis.bannerText);
          appendChatExchange(parsed.raw, jarvis.chatMarkdown, jarvis.spokenText);
          setBannerNotice({ title: 'Timer Active', body: jarvis.bannerText, tone: 'cyan' });
          if (state.settings.voice.ttsEnabled) speakText(jarvis.spokenText);
          break;
        }
        case 'toggle_torch': {
          const wantOn = parsed.payload?.enabled !== false;
          const torchRes = await setDeviceTorch(wantOn);
          const jarvis = buildJarvisTorchReply(wantOn, torchRes.ok, torchRes.message);
          appendConsole(jarvis.bannerText);
          appendChatExchange(parsed.raw, jarvis.chatMarkdown, jarvis.spokenText);
          setBannerNotice({
            title: torchRes.ok ? `Torch ${wantOn ? 'ON' : 'OFF'}` : 'Device Torch',
            body: jarvis.bannerText,
            tone: torchRes.ok ? 'cyan' : 'amber',
          });
          if (state.settings.voice.ttsEnabled) speakText(jarvis.spokenText);
          break;
        }
        case 'micro_task_plan': {
          const goal = String(parsed.payload?.goal || parsed.target || parsed.raw);
          const offlineClauses = Array.isArray(parsed.payload?.offlineClauses)
            ? (parsed.payload?.offlineClauses as string[])
            : undefined;
          const forceCloudPlanner = Boolean(parsed.payload?.forceCloudPlanner);
          const opId = uid('op-micro');

          setActiveOps((prev) => [
            ...prev,
            { id: opId, label: `Autonomous Plan: ${goal.slice(0, 34)}`, kind: 'artemis', startedAt, cancellable: false },
          ]);

          try {
            const plan = await planMicroTasks({
              goal,
              offlineClauses,
              forceCloudPlanner,
              provider: state.settings.providers.activeProvider,
              providerSettings: state.settings.providers,
              apiKeys,
            });

            const outcomes: MicroTaskStepOutcome[] = [];

            const runOneMicroStep = async (step: MicroTaskStep): Promise<MicroTaskStepOutcome> => {
              switch (step.action) {
                case 'open_app': {
                  const appId = typeof step.args.appId === 'string' ? step.args.appId : undefined;
                  const matched = appId ? ALLOWLISTED_WEB_APPS.find((a) => a.id === appId) : undefined;
                  const url = String(step.args.url || matched?.url || '');
                  const appName = String(step.args.appName || matched?.name || 'App');
                  const pkg = typeof step.args.packageName === 'string' ? step.args.packageName : matched?.packageName;
                  const openedNative = pkg ? await openAppByPackage(pkg) : false;
                  if (!openedNative && url) {
                    await openIntentUrl(url);
                  }
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: Boolean(openedNative || url),
                    summary: openedNative ? `Launched ${appName} natively.` : `Opened ${appName}.`,
                    linkUrl: url || undefined,
                    linkLabel: `Open ${appName}`,
                  };
                }
                case 'youtube_search': {
                  const query = String(step.args.query || goal);
                  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
                  await openIntentUrl(url);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: `Searching YouTube for "${query}".`,
                    linkUrl: url,
                    linkLabel: `YouTube: ${query}`,
                  };
                }
                case 'web_search': {
                  const query = String(step.args.query || goal);
                  const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
                  await openIntentUrl(url);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: `Searching web for "${query}".`,
                    linkUrl: url,
                    linkLabel: `Search: ${query}`,
                  };
                }
                case 'set_timer': {
                  const secs = Math.max(60, Number(step.args.seconds) || 300);
                  const mins = Math.max(1, Math.round(secs / 60));
                  const minsLabel = `${mins}-minute`;
                  const nowMs = Date.now();
                  setTimerNowMs(nowMs);
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      activeTimer: startActiveTimer(prev.study.activeTimer, nowMs, {
                        mode: 'focus',
                        plannedMinutes: mins,
                        selectedTaskId: '',
                      }),
                    },
                  }));
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: `${minsLabel} study timer started.`,
                  };
                }
                case 'toggle_torch': {
                  const wantOn = step.args.enabled !== false;
                  const tRes = await setDeviceTorch(wantOn);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: tRes.ok,
                    summary: tRes.message,
                  };
                }
                case 'check_battery': {
                  const tel = await readBrowserTelemetry();
                  setBrowserTelemetry(tel);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary:
                      tel.batteryLevelPercent !== null
                        ? `Battery at ${tel.batteryLevelPercent}%${tel.batteryCharging ? ' (charging)' : ''}.`
                        : 'Battery telemetry checked (browser sandboxed).',
                  };
                }
                case 'take_screenshot': {
                  const shotOk = await performGlobalAction('TAKE_SCREENSHOT');
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: shotOk,
                    summary: shotOk
                      ? 'Screenshot captured via Android Accessibility Service.'
                      : 'System screenshot requires the standalone Android APK.',
                  };
                }
                case 'navigate': {
                  const tab = String(step.args.tab || 'home');
                  if (tab.includes(':')) {
                    const [main, sub] = tab.split(':');
                    navigateTo(main as PrimaryNavTab, sub as StudySubTab | MoreSubView);
                  } else {
                    navigateTo(tab as PrimaryNavTab);
                  }
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: `Opened ${tab}.`,
                  };
                }
                case 'start_study': {
                  startFocusForTask();
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: 'Focus Room study session started.',
                  };
                }
                case 'in_app_action': {
                  const actType = String(step.args.actionType || '');
                  const pb =
                    actType === 'youtube_subscribe'
                      ? buildYouTubeSubscribePlaybook(String(step.args.channel || step.args.target || 'YouTube'))
                      : actType === 'instagram_follow'
                        ? buildInstagramFollowPlaybook(String(step.args.username || step.args.target || 'instagram'))
                        : buildGenericScreenPlaybook(step.label, String(step.args.target || ''));
                  const res = await executeAccessibilityPlaybook(pb);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: res.ok,
                    summary: res.message,
                    linkUrl: res.fallbackUrl,
                    linkLabel: res.fallbackLabel,
                  };
                }
                case 'speak': {
                  const text = String(step.args.text || step.label);
                  return {
                    stepId: step.id,
                    label: step.label,
                    ok: true,
                    summary: text,
                  };
                }
              }
            };

            // Execute each micro-task sequentially
            for (const step of plan.steps) {
              setActiveOps((prev) =>
                prev.map((o) => (o.id === opId ? { ...o, label: `Step: ${step.label}` } : o)),
              );
              const outcome = await runOneMicroStep(step);
              outcomes.push(outcome);
            }

            const jarvis = buildJarvisMicroTaskReply(goal, outcomes);
            const firstLink = outcomes.find((o) => o.linkUrl);
            appendConsole(jarvis.bannerText);
            appendChatExchange(parsed.raw, jarvis.chatMarkdown, jarvis.spokenText);
            setBannerNotice({
              title: `Autonomous Execution (${plan.plannerSource === 'cloud-ai' ? 'Cloud Planner' : 'In-App Needle 3'})`,
              body: jarvis.bannerText,
              tone: 'cyan',
              linkUrl: firstLink?.linkUrl,
              linkLabel: firstLink?.linkLabel,
            });
            if (state.settings.voice.ttsEnabled) speakText(jarvis.spokenText);
          } finally {
            setActiveOps((prev) => prev.filter((o) => o.id !== opId));
          }
          break;
        }
        case 'take_screenshot': {
          const shotOk = await performGlobalAction('TAKE_SCREENSHOT');
          const msg = shotOk
            ? 'Screenshot captured via Android Accessibility Service.'
            : buildScreenshotPlaybook().expectedEffect +
              ' (Native Android APK required for system screenshots.)';
          respondEverywhere(
            msg,
            shotOk ? 'Screenshot captured.' : 'System screenshot requires the Android APK.',
            shotOk ? 'Screenshot Captured' : 'Screenshot (APK Required)',
            shotOk ? 'cyan' : 'amber',
          );
          break;
        }
        case 'show_tasks': {
          const summary = getTodayStudySummary(state.study, todayIso);
          navigateTo('study', 'planner');
          const msg = `Opened Study Planner. ${summary.pendingCount} pending and ${summary.completedCount} completed study tasks for today.`;
          respondEverywhere(msg, msg, 'Today’s Tasks');
          break;
        }
        case 'start_study': {
          const hint = (parsed.target || '').toLowerCase();
          const matchedTask = hint
            ? state.study.tasks.find(
                (t) =>
                  t.status !== 'completed' &&
                  (t.title.toLowerCase().includes(hint) ||
                    state.study.subjects
                      .find((s) => s.id === t.subjectId)
                      ?.name.toLowerCase()
                      .includes(hint)),
              )
            : undefined;
          startFocusForTask(matchedTask?.id);
          const msg = matchedTask
            ? `Focus session started for "${matchedTask.title}".`
            : 'Focus Room launched. Study timer is now active.';
          respondEverywhere(msg, msg, 'Study Session Active');
          break;
        }
        case 'next_study': {
          const next = getNextRecommendedTask(state.study, todayIso);
          const dueRevs = getDueRevisions(state.study.chapters, todayIso);
          const msg = next
            ? `Recommended next task: "${next.title}" (${next.category}, ${next.estimatedMinutes} min, ${next.priority} priority).`
            : dueRevs[0]
              ? `All tasks done. Next revision due: "${dueRevs[0].title}" (Confidence ${dueRevs[0].confidence}/5).`
              : 'All scheduled tasks and revisions are complete for today.';
          respondEverywhere(msg, msg, 'Next Study Recommendation');
          break;
        }
        case 'morning_briefing': {
          let weatherSummary: string | null = null;
          if (state.creatorLife.briefingSettings.includeWeather && state.creatorLife.briefingSettings.weatherCity.trim()) {
            weatherSummary = await fetchLiveWeatherSummary(state.creatorLife.briefingSettings.weatherCity);
          }
          const briefing = buildDailyBriefing({
            life: state.creatorLife,
            study: state.study,
            todayIso,
            weatherSummary,
          });
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              briefingHistory: [briefing, ...prev.creatorLife.briefingHistory].slice(0, 30),
            },
          }));
          respondEverywhere(
            [briefing.spokenScript, '', ...briefing.sections.map((s) => `**${s.title}**: ${s.items.join(' ')}`)].join('\n'),
            briefing.spokenScript,
            'KYROS Daily Briefing',
          );
          break;
        }
        case 'daily_study_summary': {
          const todaySum = getTodayStudySummary(state.study, todayIso);
          const syllabus = calculateOverallSyllabusProgress(
            state.study.chapters,
            state.study.tests,
            state.study.mistakes,
          );
          const dueRevs = getDueRevisions(state.study.chapters, todayIso);
          const nextExam = getUpcomingExams(state.study.exams, todayIso)[0];
          const msg = [
            syllabus.configured
              ? `Syllabus: ${syllabus.percentage}% (${syllabus.completedChapters}/${syllabus.totalChapters} chapters completed, ${syllabus.masteredChapters} mastered).`
              : 'Syllabus: Not configured yet.',
            `Today: ${todaySum.completedCount} completed, ${todaySum.pendingCount} pending (${todaySum.verifiedFocusedMinutesToday}m verified focused).`,
            `Revisions due: ${dueRevs.length}.`,
            nextExam ? `Next exam: ${nextExam.name} in ${nextExam.daysRemaining} days.` : 'No upcoming exams scheduled.',
          ].join(' ');
          respondEverywhere(msg, msg, 'Daily Study Summary');
          break;
        }
        case 'check_storage': {
          const telemetry = await readBrowserTelemetry();
          setBrowserTelemetry(telemetry);
          const activeFiles = state.files.filter((f) => !f.trashedAt);
          const fileBytes = activeFiles.reduce((s, f) => s + f.sizeBytes, 0);
          const msg =
            telemetry.storageUsedBytes !== null
              ? `Browser storage: ${formatBytes(telemetry.storageUsedBytes)} used of ${formatBytes(
                  telemetry.storageQuotaBytes,
                )} (${telemetry.storagePercent}%). Workspace holds ${activeFiles.length} files (${formatBytes(
                  fileBytes,
                )}).`
              : `Workspace holds ${activeFiles.length} local files (${formatBytes(fileBytes)}).`;
          respondEverywhere(msg, msg, 'Storage Report');
          break;
        }
        case 'connect_hermes': {
          const res = await handleDiscoverHermes();
          respondEverywhere(
            res.message,
            res.message,
            res.connected ? 'Hermes Connected' : 'Hermes Unreachable',
            res.connected ? 'cyan' : 'amber',
          );
          break;
        }
        case 'system_status': {
          await sampleTelemetry();
          navigateTo('more', 'monitor');
          const msg = 'Opened live System Monitor with real host OS telemetry.';
          respondEverywhere(msg, msg, 'System Monitor');
          break;
        }
        case 'open_app': {
          const matchedApp = ALLOWLISTED_WEB_APPS.find((a) => a.id === parsed.target);
          const targetUrl =
            (typeof parsed.payload?.url === 'string' && parsed.payload.url) ||
            matchedApp?.url ||
            '';
          const appName =
            (typeof parsed.payload?.appName === 'string' && parsed.payload.appName) ||
            matchedApp?.name ||
            parsed.target ||
            'Website';
          const appId =
            (typeof parsed.payload?.appId === 'string' && parsed.payload.appId) ||
            matchedApp?.id;
          const packageName =
            (typeof parsed.payload?.packageName === 'string' && parsed.payload.packageName) ||
            matchedApp?.packageName;
          const searchQuery =
            typeof parsed.payload?.searchQuery === 'string' ? parsed.payload.searchQuery : undefined;

          if (targetUrl) {
            const openedNative = !searchQuery && packageName ? await openAppByPackage(packageName) : false;
            if (!openedNative) {
              const launchedIntent = await openIntentUrl(targetUrl);
              if (!launchedIntent) {
                launchExternalUrl(targetUrl);
              }
            }

            activeContextRef.current = {
              ...activeContextRef.current,
              lastOpenedApp: { id: appId, name: appName, url: targetUrl },
              lastAction: `Opened ${appName}`,
              updatedAt: Date.now(),
            };

            const jarvis = buildJarvisAppOpenReply({
              appName,
              appId,
              url: targetUrl,
              searchQuery,
              openedNative,
              study: state.study,
            });

            appendConsole(jarvis.spokenText);
            appendChatExchange(parsed.raw, jarvis.chatMarkdown, jarvis.spokenText);
            setBannerNotice({
              title: `Opening ${appName}`,
              body: jarvis.bannerText,
              tone: 'cyan',
              linkUrl: openedNative ? undefined : targetUrl,
              linkLabel: openedNative ? undefined : `Open ${appName}`,
            });
            if (state.settings.voice.ttsEnabled) {
              speakText(jarvis.spokenText);
            }
          }
          break;
        }
        case 'navigate': {
          const tgt = parsed.target || 'home';
          if (tgt.includes(':')) {
            const [main, sub] = tgt.split(':');
            navigateTo(main as PrimaryNavTab, sub as StudySubTab | MoreSubView);
          } else {
            navigateTo(tgt as PrimaryNavTab);
          }
          const reply = buildNaturalAgentReply({ summary: `Opened ${parsed.label}.` });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, parsed.label);
          break;
        }

        // --- Creator Intelligence & Daily Life Commands ---
        case 'creator_ideas': {
          const format = (parsed.payload?.format as CreatorFormat | 'mixed') || 'mixed';
          const topicHint = typeof parsed.payload?.topicHint === 'string' ? parsed.payload.topicHint : undefined;
          const res = await generateVideoIdeas({
            profile: state.creatorLife.creatorProfile,
            recentIdeas: state.creatorLife.ideas,
            count: 4,
            format,
            topicHint,
            aiContext: {
              provider: state.settings.providers.activeProvider,
              settings: state.settings.providers,
              apiKeys,
            },
          });
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              ideas: [...res.ideas, ...prev.creatorLife.ideas],
            },
          }));
          const reply = buildNaturalAgentReply({
            summary: `Generated ${res.ideas.length} fresh YouTube video ideas in Creator Studio.`,
            details: res.ideas.map((i) => `[${i.format.toUpperCase()}] ${i.title} — Hook: ${i.hook}`),
          });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'Creator Video Ideas');
          break;
        }
        case 'creator_seo': {
          const topic = String(parsed.payload?.topic || parsed.target || state.creatorLife.creatorProfile.niche).trim();
          const format = (parsed.payload?.format as CreatorFormat) || 'long';
          const seo = await generateYouTubeSeoPackage({
            topic,
            format,
            profile: state.creatorLife.creatorProfile,
            aiContext: {
              provider: state.settings.providers.activeProvider,
              settings: state.settings.providers,
              apiKeys,
            },
          });
          const bundle = buildVideoProjectFromSeo({ topic, format, seo });
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              videoProjects: [bundle.project, ...prev.creatorLife.videoProjects],
              contentCalendar: [...bundle.calendarMilestones, ...prev.creatorLife.contentCalendar],
              dailyTasks: [...bundle.suggestedTasks, ...prev.creatorLife.dailyTasks],
            },
          }));
          const reply = buildNaturalAgentReply({
            summary: `Prepared titles, SEO description, tags, and thumbnail ideas for "${topic}".`,
            details: [
              `Recommended Title: ${seo.recommendedTitle}`,
              `Thumbnail Text Ideas: ${seo.thumbnailTexts.join(', ')}`,
              `Hashtags: ${seo.hashtags.join(' ')}`,
            ],
          });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'YouTube SEO Ready');
          break;
        }
        case 'creator_calendar_plan': {
          const created = generateWeeklyContentCalendar(
            state.creatorLife.creatorProfile,
            state.creatorLife.contentCalendar,
            todayIso,
          );
          if (created.length > 0) {
            setState((prev) => ({
              ...prev,
              creatorLife: {
                ...prev.creatorLife,
                contentCalendar: [...prev.creatorLife.contentCalendar, ...created],
              },
            }));
          }
          navigateTo('more', 'content_calendar');
          const msg =
            created.length > 0
              ? `Planned ${created.length} content milestones for next week across recording, editing, thumbnail, and upload.`
              : 'Next week’s content milestones are already on your Content Calendar.';
          respondEverywhere(msg, msg, 'Content Calendar');
          break;
        }
        case 'creator_mission_prepare': {
          const topic = String(parsed.payload?.topic || '').trim();
          const format = (parsed.payload?.format as CreatorFormat) || 'long';
          const mission = createCreatorProductionMission({
            goal: topic ? `Prepare YouTube video: ${topic}` : 'Prepare YouTube video',
            topic,
            format,
          });
          if (!topic) {
            setState((prev) => ({
              ...prev,
              creatorLife: {
                ...prev.creatorLife,
                missions: [mission, ...prev.creatorLife.missions],
              },
            }));
            navigateTo('more', 'creator_studio');
            const msg = 'MAYA Creator Mission created and paused at Step 1 because no video topic was specified. Tell me the topic or enter it in Creator Studio to continue.';
            respondEverywhere(msg, msg, 'Topic Required', 'amber');
            break;
          }
          const runRes = await runCreatorMissionSteps({
            mission,
            profile: state.creatorLife.creatorProfile,
            aiContext: {
              provider: state.settings.providers.activeProvider,
              settings: state.settings.providers,
              apiKeys,
            },
          });
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              missions: [runRes.mission, ...prev.creatorLife.missions],
              videoProjects: runRes.createdProject
                ? [runRes.createdProject, ...prev.creatorLife.videoProjects]
                : prev.creatorLife.videoProjects,
              contentCalendar: runRes.createdCalendarMilestones
                ? [...runRes.createdCalendarMilestones, ...prev.creatorLife.contentCalendar]
                : prev.creatorLife.contentCalendar,
              dailyTasks: runRes.createdTasks
                ? [...runRes.createdTasks, ...prev.creatorLife.dailyTasks]
                : prev.creatorLife.dailyTasks,
            },
          }));
          const msg = `Completed Steps 1–8 for "${topic}" and paused at Step 9 awaiting your explicit approval before any external upload.`;
          respondEverywhere(msg, msg, 'MAYA Creator Mission');
          break;
        }
        case 'creator_channel_analyze': {
          const snap = state.creatorLife.youtubeSnapshot;
          const msg = snap
            ? `Channel "${snap.title}" has ${snap.subscriberCount ?? 'hidden'} subscribers, ${snap.viewCount ?? 0} total views, and ${snap.recentVideos.length} recent videos loaded.`
            : 'YouTube Data API is not connected yet. Connect a read-only OAuth token in Creator Studio to analyze real channel metrics.';
          navigateTo('more', 'creator_studio');
          respondEverywhere(msg, msg, 'YouTube Channel Status', snap ? 'cyan' : 'amber');
          break;
        }
        case 'creator_pending_tasks': {
          const pending = state.creatorLife.creatorTasks.filter((t) => t.status === 'pending');
          const details = pending.slice(0, 6).map((t) => `${t.title} (${t.stage}, due ${t.dueDate})`);
          const msg =
            pending.length > 0
              ? `You have ${pending.length} pending creator tasks.`
              : 'No pending creator tasks right now.';
          const reply = buildNaturalAgentReply({ summary: msg, details });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'Creator Tasks');
          break;
        }
        case 'creator_next_upload': {
          const next = state.creatorLife.contentCalendar
            .filter((c) => c.status === 'pending' && c.stage === 'upload' && c.date >= todayIso)
            .sort((a, b) => a.date.localeCompare(b.date))[0];
          const msg = next
            ? `Your next planned upload is "${next.title}" on ${next.date}${next.time ? ` at ${next.time}` : ''}.`
            : 'No upcoming upload is scheduled in your Content Calendar yet.';
          respondEverywhere(msg, msg, 'Next Upload');
          break;
        }
        case 'daily_task_add': {
          const draft = parseNaturalDailyTask(String(parsed.payload?.raw || parsed.raw), todayIso);
          const dup = state.creatorLife.dailyTasks.some((t) => t.dedupeKey === draft.dedupeKey);
          if (dup) {
            const msg = `"${draft.title}" is already on your task list for ${draft.dueDate}.`;
            respondEverywhere(msg, msg, 'Duplicate Task Skipped', 'amber');
            break;
          }
          const newTask: DailyTask = {
            ...draft,
            id: uid('dtask'),
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              dailyTasks: [newTask, ...prev.creatorLife.dailyTasks],
            },
          }));
          const reply = buildNaturalAgentReply({
            summary: `Added daily task "${newTask.title}" for ${newTask.dueDate}${newTask.dueTime ? ` at ${newTask.dueTime}` : ''} (${newTask.category}).`,
          });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'Daily Task Added');
          break;
        }
        case 'daily_task_list': {
          const stats = computeDailyTaskStats(state.creatorLife.dailyTasks, todayIso);
          navigateTo('more', 'daily_tasks');
          const msg = `You have ${stats.pendingToday.length} pending and ${stats.completedToday.length} completed daily tasks today (${stats.overdue.length} overdue).`;
          const reply = buildNaturalAgentReply({
            summary: msg,
            details: stats.pendingToday.slice(0, 5).map((t) => `${t.title}${t.dueTime ? ` (${t.dueTime})` : ''}`),
          });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'Daily Tasks');
          break;
        }
        case 'daily_task_complete': {
          const hint = String(parsed.payload?.hint || '').toLowerCase();
          const match = state.creatorLife.dailyTasks.find(
            (t) => t.status !== 'completed' && (!hint || t.title.toLowerCase().includes(hint)),
          );
          if (!match) {
            const msg = 'No matching pending daily task was found to mark complete.';
            respondEverywhere(msg, msg, 'Task Not Found', 'amber');
            break;
          }
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                t.id === match.id ? { ...t, status: 'completed', completedAt: Date.now(), updatedAt: Date.now() } : t,
              ),
            },
          }));
          const msg = `Marked "${match.title}" as completed.`;
          respondEverywhere(msg, msg, 'Task Completed');
          break;
        }
        case 'daily_task_reschedule': {
          const { date, time } = parseNaturalDateTime(parsed.raw, todayIso);
          const pending = state.creatorLife.dailyTasks.find((t) => t.status !== 'completed');
          if (!pending) {
            const msg = 'No pending daily task found to reschedule.';
            respondEverywhere(msg, msg, 'Reschedule Task', 'amber');
            break;
          }
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                t.id === pending.id
                  ? { ...t, dueDate: date, dueTime: time || t.dueTime, dedupeKey: buildTaskDedupeKey(t.title, date), updatedAt: Date.now() }
                  : t,
              ),
            },
          }));
          const msg = `Rescheduled "${pending.title}" to ${date}${time ? ` at ${time}` : ''}.`;
          respondEverywhere(msg, msg, 'Task Rescheduled');
          break;
        }
        case 'calendar_schedule': {
          const { date, time } = parseNaturalDateTime(parsed.raw, todayIso);
          const startTime = time || '16:00';
          const endTime = addMinutesToTime(startTime, 60);
          const titleClean = parsed.raw
            .replace(/^(?:schedule|book|add)\s+(?:a\s+)?(?:calendar\s+)?(?:event\s+)?/i, '')
            .replace(/\b(?:at|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
            .replace(/\b(?:today|tomorrow|kal|aaj)\b/gi, '')
            .trim() || 'Scheduled Focus Block';
          const res = addCalendarEventDeduplicated(state.creatorLife.calendarEvents, {
            title: titleClean,
            date,
            startTime,
            endTime,
            source: 'local',
          });
          setState((prev) => ({
            ...prev,
            creatorLife: { ...prev.creatorLife, calendarEvents: res.events },
          }));
          const conflictNote =
            res.conflicts.length > 0
              ? ` Note: overlaps with ${res.conflicts[0].title} (${res.conflicts[0].startTime}–${res.conflicts[0].endTime}).`
              : '';
          const msg = res.duplicate
            ? `"${titleClean}" is already scheduled on ${date} at ${startTime}.`
            : `Scheduled "${titleClean}" on ${date} (${startTime}–${endTime}).${conflictNote}`;
          respondEverywhere(msg, msg, 'Calendar Updated', res.conflicts.length > 0 ? 'amber' : 'cyan');
          break;
        }
        case 'calendar_view': {
          const { date } = parseNaturalDateTime(parsed.raw, todayIso);
          const dayEvs = state.creatorLife.calendarEvents
            .filter((e) => e.date === date)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          navigateTo('more', 'calendar');
          const msg =
            dayEvs.length > 0
              ? `You have ${dayEvs.length} event${dayEvs.length > 1 ? 's' : ''} on ${date}.`
              : `Your calendar is clear on ${date}.`;
          const reply = buildNaturalAgentReply({
            summary: msg,
            details: dayEvs.map((e) => `${e.startTime}–${e.endTime}: ${e.title}`),
          });
          respondEverywhere(reply.chatMarkdown, reply.spokenText, 'Calendar Schedule');
          break;
        }
        case 'calendar_move': {
          const { date, time } = parseNaturalDateTime(parsed.raw, todayIso);
          const firstEv = state.creatorLife.calendarEvents[0];
          if (!firstEv) {
            const msg = 'No calendar events exist yet to move.';
            respondEverywhere(msg, msg, 'Calendar Move', 'amber');
            break;
          }
          const newStart = time || firstEv.startTime;
          const newEnd = addMinutesToTime(newStart, 60);
          setState((prev) => ({
            ...prev,
            creatorLife: {
              ...prev.creatorLife,
              calendarEvents: prev.creatorLife.calendarEvents.map((e) =>
                e.id === firstEv.id ? { ...e, date, startTime: newStart, endTime: newEnd, updatedAt: Date.now() } : e,
              ),
            },
          }));
          const msg = `Moved "${firstEv.title}" to ${date} (${newStart}–${newEnd}).`;
          respondEverywhere(msg, msg, 'Event Rescheduled');
          break;
        }
        case 'reminder_create': {
          const { date, time } = parseNaturalDateTime(parsed.raw, todayIso);
          const cleanTitle = String(parsed.payload?.raw || parsed.raw)
            .replace(/^(?:remind\s+me(?:\s+to)?|set\s+(?:a\s+)?reminder(?:\s+to|\s+for)?|yaad\s+dilana)\s*/i, '')
            .replace(/\b(?:at|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
            .replace(/\b(?:today|tomorrow|kal|aaj|every\s+day|daily)\b/gi, '')
            .trim() || 'KYROS Reminder';
          const recurrence = /\b(every\s+day|daily|roz)\b/i.test(parsed.raw) ? 'daily' : 'none';
          const res = createReminderDeduplicated(state.creatorLife.reminders, {
            title: cleanTitle,
            kind: recurrence === 'daily' ? 'recurring' : 'one-time',
            triggerDate: date,
            triggerTime: time || '09:00',
            recurrence,
          });
          setState((prev) => ({
            ...prev,
            creatorLife: { ...prev.creatorLife, reminders: res.reminders },
          }));
          const msg = `Reminder set: "${cleanTitle}" on ${date} at ${time || '09:00'}${recurrence === 'daily' ? ' (daily)' : ''}.`;
          respondEverywhere(msg, msg, 'Reminder Created');
          break;
        }
      }

      logHistory({
        category: 'direct',
        title: parsed.label,
        detail: parsed.raw,
        riskLevel: parsed.riskLevel,
        status: 'success',
        durationMs: Date.now() - startedAt,
      });
      setTimeout(() => {
        if (!ttsEngineRef.current?.isSpeaking()) {
          setCoreState((prev) => (prev === 'executing' ? 'idle' : prev));
        }
      }, 260);
    },
    [
      apiKeys,
      state.study,
      state.files,
      state.creatorLife,
      state.settings.hermes,
      state.settings.artemis,
      state.settings.providers,
      state.settings.voice.ttsEnabled,
      enqueueApproval,
      appendChatExchange,
      handleSwitchModel,
      logHistory,
      navigateTo,
      sendChatMessage,
      startFocusForTask,
      speakText,
      handleDiscoverHermes,
      sampleTelemetry,
    ],
  );

  // --- Route raw text through Cactus Needle 3 (800ms) -> deterministic JS fallback ---
  const runCommandText = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const parsed = await routeCommandWithNeedle3(clean, {
        hermesConnected: hermesStatus.connected,
        needle3Url: state.settings.needle3?.baseUrl,
        needle3Enabled: state.settings.needle3?.enabled,
      });
      await executeParsedCommand(parsed);
    },
    [
      hermesStatus.connected,
      state.settings.needle3?.baseUrl,
      state.settings.needle3?.enabled,
      executeParsedCommand,
    ],
  );

  useEffect(() => {
    runCommandTextRef.current = (text: string) => {
      void runCommandText(text);
    };
  }, [runCommandText]);

  // --- Unified Browser Voice Recognition + Wake-Word Controller ---
  const voice = useKyrosVoice({
    voiceSettings: state.settings.voice,
    isSpeaking: coreState === 'speaking',
    onCommandCaptured: (cmd) => {
      void runCommandText(cmd);
    },
  });

  // --- Cancel Task Ribbon Operation ---
  const handleCancelOperation = (op: ActiveOperation) => {
    if (op.kind === 'chat') {
      stopGeneration();
    } else if (op.kind === 'focus') {
      const nowMs = Date.now();
      setTimerNowMs(nowMs);
      setState((prev) => ({
        ...prev,
        study: {
          ...prev.study,
          activeTimer: pauseActiveTimer(prev.study.activeTimer, nowMs),
        },
      }));
      logHistory({
        category: 'study',
        title: 'Study timer paused from Task Ribbon',
        detail: 'Paused time is excluded from verified focus.',
        riskLevel: 'T1',
        status: 'cancelled',
        durationMs: 1,
      });
    }
  };

  // --- Persistent Study Timer Actions (Excludes paused time, prevents double-counting) ---
  const handleTimerStart = () => {
    const nowMs = Date.now();
    setTimerNowMs(nowMs);
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        activeTimer: startActiveTimer(prev.study.activeTimer, nowMs),
      },
    }));
  };

  const handleTimerPause = () => {
    const nowMs = Date.now();
    setTimerNowMs(nowMs);
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        activeTimer: pauseActiveTimer(prev.study.activeTimer, nowMs),
      },
    }));
  };

  const handleTimerResume = () => {
    const nowMs = Date.now();
    setTimerNowMs(nowMs);
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        activeTimer: resumeActiveTimer(prev.study.activeTimer, nowMs),
      },
    }));
  };

  const handleTimerFinish = () => {
    const nowMs = Date.now();
    setTimerNowMs(nowMs);
    const outcome = finishActiveTimer(state.study.activeTimer, state.study, nowMs);

    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        activeTimer: outcome.nextTimer,
        focusSessions: outcome.session
          ? [outcome.session, ...prev.study.focusSessions]
          : prev.study.focusSessions,
        tasks:
          outcome.session?.taskId
            ? prev.study.tasks.map((t) =>
                t.id === outcome.session!.taskId
                  ? { ...t, actualMinutes: t.actualMinutes + outcome.session!.durationMinutes }
                  : t,
              )
            : prev.study.tasks,
      },
    }));

    if (outcome.session) {
      logHistory({
        category: 'study',
        title: `Logged ${outcome.session.durationMinutes}m verified ${outcome.session.mode} session`,
        detail: outcome.session.taskTitle,
        riskLevel: 'T1',
        status: 'success',
        durationMs: 4,
      });
      setBannerNotice({
        title: 'Study Session Logged',
        body: `${outcome.session.durationMinutes}m verified focused time recorded (paused time excluded).`,
        tone: 'cyan',
      });
    } else if (!outcome.alreadyLogged) {
      setBannerNotice({
        title: 'Session Too Short',
        body: 'Sessions need at least 15 seconds of active focus to be recorded.',
        tone: 'amber',
      });
    }
  };

  const handleTimerCancel = () => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        activeTimer: createIdleActiveTimer(prev.study.activeTimer.plannedMinutes),
      },
    }));
  };

  // --- Digital Habits & Focus Intelligence Handlers (Legitimate Android UsageStatsManager) ---
  const handleCheckAndSyncDigitalHabits = async () => {
    const perm = await checkAndroidUsagePermission();
    if (perm.status !== 'granted') {
      setState((prev) => ({
        ...prev,
        digitalHabits: { ...prev.digitalHabits, permissionStatus: perm.status },
      }));
      setBannerNotice({
        title: 'Digital Habits Status',
        body: perm.detail,
        tone: 'amber',
      });
      return;
    }

    const syncResult = await syncAndroidUsageSummaries({
      days: state.digitalHabits.dateRangeDays,
      studyWindows: state.study.profile.availableStudyWindows,
      customCategories: state.digitalHabits.customCategories,
    });
    setState((prev) => ({
      ...prev,
      digitalHabits: {
        ...prev.digitalHabits,
        enabled: true,
        permissionStatus: syncResult.permissionStatus,
        lastSyncedAt: syncResult.syncedAt || prev.digitalHabits.lastSyncedAt,
        dailySummaries: syncResult.ok ? syncResult.summaries : prev.digitalHabits.dailySummaries,
      },
    }));
    setBannerNotice({
      title: syncResult.ok ? 'Usage Summary Synced' : 'Usage Sync',
      body: syncResult.message,
      tone: syncResult.ok ? 'cyan' : 'amber',
    });
  };

  const handleOpenAndroidUsageSettings = async () => {
    const res = await openAndroidUsageAccessSettings();
    setBannerNotice({
      title: 'Android Usage Access',
      body: res.message,
      tone: res.opened ? 'cyan' : 'amber',
    });
  };

  const handleGenerateDigitalHabitsReport = async () => {
    if (!state.digitalHabits.shareWithAi || isGeneratingHabitsReport) return;
    const promptCtx = buildDigitalHabitsAiPromptContext(state.digitalHabits);
    if (!promptCtx.allowed) {
      setBannerNotice({ title: 'AI Focus Report', body: promptCtx.summaryText, tone: 'amber' });
      return;
    }
    setIsGeneratingHabitsReport(true);
    try {
      const response = await completeOneShotAI({
        provider: state.settings.providers.activeProvider,
        settings: state.settings.providers,
        apiKeys,
        systemInstruction:
          'You are KYROS Focus Coach. Produce a concise, supportive, non-shaming focus report grounded ONLY in the measured Android UsageStatsManager summary provided. Clearly separate Measured Facts, Observations, and Unknowns (never guess video or message content). Give 3 practical actions aligned with the student study schedule.',
        prompt: promptCtx.summaryText,
      });
      const dates = state.digitalHabits.dailySummaries.map((d) => d.date).sort();
      const report = {
        id: uid('dhrep'),
        createdAt: Date.now(),
        dateRangeStart: dates[0] || getTodayIso(),
        dateRangeEnd: dates[dates.length - 1] || getTodayIso(),
        provider: state.settings.providers.activeProvider,
        model: response.model,
        markdown: response.text,
      };
      setState((prev) => ({
        ...prev,
        digitalHabits: {
          ...prev.digitalHabits,
          aiReports: [report, ...prev.digitalHabits.aiReports].slice(0, 12),
        },
      }));
    } catch (err) {
      const normalized = normalizeChatError(err);
      setBannerNotice({ title: normalized.title, body: normalized.summary, tone: 'rose' });
    } finally {
      setIsGeneratingHabitsReport(false);
    }
  };

  // --- Backup & Syllabus JSON Downloads ---
  const triggerJsonDownload = (filename: string, jsonText: string) => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rootBgClass =
    state.settings.theme === 'midnight' ? 'kyros-canvas-midnight' : 'kyros-canvas';
  const motionClass = state.settings.reducedMotion ? 'reduced-motion' : '';

  return (
    <div className={`min-h-screen ${rootBgClass} ${motionClass} text-slate-100 flex flex-col md:flex-row`}>
      {/* Desktop Full Sidebar & Tablet Compact Rail */}
      <aside
        aria-label="Primary Navigation"
        className="hidden md:flex md:flex-col md:w-20 lg:w-64 shrink-0 border-r border-cyan-500/15 bg-[#060b1c]/90 backdrop-blur-xl sticky top-0 h-screen"
      >
        <div className="px-4 lg:px-5 h-16 flex items-center justify-center lg:justify-start gap-3 border-b border-slate-800/80">
          <KyrosCoreOrb state={coreState} size="sm" onClick={() => setActiveTab('home')} ariaLabel="KYROS Home" />
          <div className="hidden lg:block min-w-0">
            <div className="font-display text-lg font-bold tracking-wider text-white">KYROS</div>
            <div className="text-[11px] text-cyan-300/80 truncate">AI Command Center</div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 lg:p-3 space-y-1 overflow-y-auto">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'more'
                ? activeTab === 'more' && moreSubView !== 'monitor' && moreSubView !== 'settings'
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id, item.id === 'more' ? 'hub' : undefined)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center lg:justify-start gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/35'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70 border border-transparent'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="hidden lg:block pt-4 mt-4 border-t border-slate-800/80 space-y-1">
            <div className="px-3 pb-1 text-[11px] text-slate-500 font-medium">System</div>
            <button
              type="button"
              onClick={() => navigateTo('more', 'monitor')}
              className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium cursor-pointer ${
                activeTab === 'more' && moreSubView === 'monitor'
                  ? 'bg-cyan-500/15 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>System Monitor</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('more', 'settings')}
              className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium cursor-pointer ${
                activeTab === 'more' && moreSubView === 'settings'
                  ? 'bg-cyan-500/15 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => setVoiceOpen(true)}
            aria-label="Launch Voice Assistant"
            className="w-full min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 border border-cyan-400/35 text-xs font-medium text-cyan-100 hover:border-cyan-400/60 flex items-center justify-center lg:justify-start gap-2.5 cursor-pointer"
          >
            <Mic className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="hidden lg:inline">Voice Assistant</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Compact Bar (keeps total mobile sticky chrome <= 14.2% of 844px) */}
        <header className="md:hidden sticky top-0 z-30 h-13 px-4 flex items-center justify-between bg-[#060b1c]/90 backdrop-blur-xl border-b border-cyan-500/15">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <span className="font-display text-lg font-bold tracking-wider text-white">KYROS</span>
          </button>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              aria-label="Open Voice Assistant"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Global Command Bar + Running Task Ribbon (hidden on Chat tab to avoid duplicate search bar) */}
        {(activeTab !== 'chat' || visibleActiveOps.length > 0 || bannerNotice) && (
          <div className="md:sticky md:top-0 z-20 px-4 sm:px-6 pt-3 pb-2 bg-[#03060c]/88 backdrop-blur-lg border-b border-slate-800/60 space-y-2">
            {activeTab !== 'chat' && (
              <GlobalCommandBar
                hermesConnected={hermesStatus.connected}
                activeModelId={
                  state.settings.providers.activeProvider === 'gemini'
                    ? state.settings.providers.geminiModel
                    : state.settings.providers.activeProvider === 'ollama'
                      ? state.settings.providers.ollamaModel
                      : state.settings.providers.openaiModel
                }
                onExecute={(parsed) => {
                  if (parsed.route === 'AI') {
                    void runCommandText(parsed.raw);
                  } else {
                    void executeParsedCommand(parsed);
                  }
                }}
                onSelectModel={handleSwitchModel}
                onOpenVoice={() => setVoiceOpen(true)}
                busy={coreState === 'thinking'}
              />
            )}

            {/* Live Task Ribbon for active operations */}
            {visibleActiveOps.length > 0 && (
              <div
                data-testid="task-ribbon"
                className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-400/25 text-xs"
              >
                <span className="text-cyan-300 font-medium">Running:</span>
                {visibleActiveOps.map((op) => (
                  <div
                    key={op.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-cyan-500/25 text-slate-100"
                  >
                    <span className="font-mono-tabular">{op.label}</span>
                    {op.cancellable && (
                      <button
                        type="button"
                        onClick={() => handleCancelOperation(op)}
                        className="text-rose-300 hover:text-rose-200 font-medium cursor-pointer"
                        aria-label={`Cancel ${op.label}`}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Contextual Command Result / Notification Banner */}
            {bannerNotice && (
              <div
                role="status"
                className={`flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
                  bannerNotice.tone === 'rose'
                    ? 'bg-rose-500/10 border-rose-400/35 text-rose-100'
                    : bannerNotice.tone === 'amber'
                      ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                      : 'bg-cyan-500/10 border-cyan-400/30 text-cyan-50'
                }`}
              >
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <div>
                    <span className="font-semibold mr-2">{bannerNotice.title}:</span>
                    <span className="text-slate-200">{bannerNotice.body}</span>
                  </div>
                  {bannerNotice.linkUrl && (
                    <a
                      href={bannerNotice.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-medium hover:bg-cyan-500/30 whitespace-nowrap"
                    >
                      {bannerNotice.linkLabel || 'Open Verified Link'}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setBannerNotice(null)}
                  aria-label="Dismiss notice"
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Content + Optional Desktop Right Activity Panel */}
        <div className="flex-1 flex min-w-0">
          <main
            className={`flex-1 min-w-0 max-w-6xl w-full mx-auto ${
              activeTab === 'chat'
                ? 'px-2.5 sm:px-6 pt-2.5 pb-20 md:py-5 md:pb-8'
                : 'px-4 sm:px-6 py-4 pb-24 md:py-5 md:pb-8'
            }`}
          >
            {activeTab === 'home' && (
              <HomeView
                coreState={coreState}
                study={state.study}
                providers={state.settings.providers}
                voiceSettings={state.settings.voice}
                voice={voice}
                accessibilityEnabled={accessibilityEnabled}
                geminiConfigured={Boolean(envStatus?.gemini.configured)}
                hermesStatus={hermesStatus}
                activeOps={visibleActiveOps}
                pendingApprovals={pendingApprovals}
                history={state.history}
                hostMetrics={hostMetrics}
                browserTelemetry={browserTelemetry}
                onNavigate={navigateTo}
                onStartFocusTask={startFocusForTask}
                onRunCommand={(txt) => void runCommandText(txt)}
                onSelectModel={handleSwitchModel}
                onToggleWakeWord={() =>
                  setState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      voice: {
                        ...prev.settings.voice,
                        wakeWordEnabled: !prev.settings.voice.wakeWordEnabled,
                        micHardDisabled: false,
                      },
                    },
                  }))
                }
                onTapToTalk={() => {
                  if (voice.listening) {
                    voice.stopListening();
                  } else if (voice.isSupported) {
                    voice.startTapToTalk();
                  } else {
                    setVoiceOpen(true);
                  }
                }}
                onStopSpeaking={stopSpeaking}
                onRequestAccessibility={() => void handleRequestAccessibility()}
                onReviewApproval={(req) => setActiveApprovalModal(req)}
              />
            )}

            {activeTab === 'chat' && (
              <ChatView
                conversations={state.conversations}
                activeConversationId={activeConversationId}
                providers={state.settings.providers}
                coreState={voice.listening ? 'listening' : coreState}
                geminiConfigured={Boolean(envStatus?.gemini.configured)}
                openaiConfigured={Boolean(envStatus?.openai.configured)}
                isGenerating={coreState === 'thinking'}
                includeStudyContext={includeStudyContext}
                voiceSupported={voice.isSupported}
                onToggleStudyContext={setIncludeStudyContext}
                onSelectConversation={setActiveConversationId}
                onCreateConversation={() => {
                  const newConv = {
                    id: uid('conv'),
                    title: 'New Conversation',
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                    provider: state.settings.providers.activeProvider,
                    messages: [
                      {
                        id: uid('msg'),
                        role: 'assistant' as const,
                        content: 'New conversation ready. Ask a question, switch models with `/model`, or check your study plan.',
                        timestamp: Date.now(),
                        provider: 'direct' as const,
                      },
                    ],
                  };
                  setState((prev) => ({
                    ...prev,
                    conversations: [newConv, ...prev.conversations],
                  }));
                  setActiveConversationId(newConv.id);
                }}
                onRenameConversation={(id, title) => {
                  setState((prev) => ({
                    ...prev,
                    conversations: prev.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
                  }));
                }}
                onDeleteConversation={(id) => {
                  setState((prev) => {
                    const remaining = prev.conversations.filter((c) => c.id !== id);
                    if (remaining.length === 0) return prev;
                    if (activeConversationId === id) {
                      setActiveConversationId(remaining[0].id);
                    }
                    return { ...prev, conversations: remaining };
                  });
                }}
                onChangeProvider={(provider: AIProviderId) =>
                  setState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      providers: { ...prev.settings.providers, activeProvider: provider },
                    },
                  }))
                }
                onSelectModel={handleSwitchModel}
                onSendMessage={(content, attachments) => void sendChatMessage(content, { attachments })}
                onStopGeneration={stopGeneration}
                onRegenerateLast={() => {
                  const conv = state.conversations.find((c) => c.id === activeConversationId);
                  if (!conv) return;
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const lastUser = [...conv.messages].reverse().find((m) => m.role === 'user');
                  if (!lastUser) return;
                  void sendChatMessage(lastUser.content, {
                    attachments: lastUser.attachments,
                    retryReplaceAssistantId: lastMsg?.role === 'assistant' ? lastMsg.id : undefined,
                  });
                }}
                onRetryLastError={() => {
                  const conv = state.conversations.find((c) => c.id === activeConversationId);
                  if (!conv) return;
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const lastUser = [...conv.messages].reverse().find((m) => m.role === 'user');
                  if (!lastUser || !lastMsg || lastMsg.role !== 'assistant') return;
                  void sendChatMessage(lastUser.content, {
                    attachments: lastUser.attachments,
                    retryReplaceAssistantId: lastMsg.id,
                  });
                }}
                onFeedbackMessage={(messageId, feedback) => {
                  setState((prev) => ({
                    ...prev,
                    conversations: prev.conversations.map((c) =>
                      c.id === activeConversationId
                        ? {
                            ...c,
                            messages: c.messages.map((m) =>
                              m.id === messageId
                                ? { ...m, feedback: m.feedback === feedback ? undefined : feedback }
                                : m,
                            ),
                          }
                        : c,
                    ),
                  }));
                }}
                onSpeakText={speakText}
                onOpenVoice={() => setVoiceOpen(true)}
              />
            )}

            {activeTab === 'study' && (
              <StudyManagerView
                study={state.study}
                digitalHabits={state.digitalHabits}
                activeTab={studyTab}
                timerNowMs={timerNowMs}
                isGeneratingHabitsReport={isGeneratingHabitsReport}
                onSelectTab={setStudyTab}
                onOpenProfileSettings={() => navigateTo('more', 'profile_goals')}
                onAddSubject={(name, color, targetHours) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      subjects: [
                        ...prev.study.subjects,
                        { id: uid('sub'), name, color, icon: 'BookOpen', targetHoursPerWeek: targetHours },
                      ],
                    },
                  }));
                  logHistory({
                    category: 'study',
                    title: `Added subject: ${name}`,
                    detail: `${targetHours} hrs/week target.`,
                    riskLevel: 'T1',
                    status: 'success',
                    durationMs: 3,
                  });
                }}
                onAddTask={(task) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, tasks: [{ ...task, id: uid('task') }, ...prev.study.tasks] },
                  }));
                  logHistory({
                    category: 'study',
                    title: `Added study task: ${task.title}`,
                    detail: `${task.category} · ${task.estimatedMinutes} min (${task.date})`,
                    riskLevel: 'T1',
                    status: 'success',
                    durationMs: 3,
                  });
                }}
                onApplyGeneratedTasks={(newTasks) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      tasks: [
                        ...newTasks.map((t) => ({ ...t, id: uid('task') })),
                        ...prev.study.tasks,
                      ],
                    },
                  }));
                }}
                onApplyMissedRecovery={(proposals: RescheduleProposal[]) => {
                  const byId = new Map(proposals.map((p) => [p.taskId, p]));
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      tasks: prev.study.tasks.map((t) => {
                        const prop = byId.get(t.id);
                        if (!prop) return t;
                        return {
                          ...t,
                          date: prop.toDate,
                          status: 'pending',
                          rescheduledFrom: t.rescheduledFrom || t.date,
                          rescheduledCount: (t.rescheduledCount || 0) + 1,
                          reason: prop.reason,
                        };
                      }),
                    },
                  }));
                  setBannerNotice({
                    title: 'Schedule Recovered',
                    body: `Rescheduled ${proposals.length} task(s) across upcoming study capacity.`,
                    tone: 'cyan',
                  });
                }}
                onToggleTask={(taskId) => {
                  const target = state.study.tasks.find((t) => t.id === taskId);
                  const nextStatus = target?.status === 'completed' ? 'pending' : 'completed';
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      tasks: prev.study.tasks.map((t) =>
                        t.id === taskId ? { ...t, status: nextStatus } : t,
                      ),
                    },
                  }));
                  if (target) {
                    logHistory({
                      category: 'study',
                      title: `${nextStatus === 'completed' ? 'Completed' : 'Reopened'}: ${target.title}`,
                      detail: `${target.estimatedMinutes} min · ${target.category}`,
                      riskLevel: 'T1',
                      status: 'success',
                      durationMs: 2,
                    });
                  }
                }}
                onRescheduleTask={(taskId, newDate) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      tasks: prev.study.tasks.map((t) =>
                        t.id === taskId
                          ? {
                              ...t,
                              date: newDate,
                              rescheduledFrom: t.rescheduledFrom || t.date,
                              rescheduledCount: (t.rescheduledCount || 0) + 1,
                            }
                          : t,
                      ),
                    },
                  }));
                }}
                onDeleteTask={(taskId) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, tasks: prev.study.tasks.filter((t) => t.id !== taskId) },
                  }));
                }}
                onUpdateProfile={(patch) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, profile: { ...prev.study.profile, ...patch } },
                  }));
                }}
                onToggleStage={(chapterId, stage) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId
                          ? { ...ch, stages: { ...ch.stages, [stage]: !ch.stages[stage] } }
                          : ch,
                      ),
                    },
                  }));
                }}
                onToggleTopic={(chapterId, topicId) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId
                          ? {
                              ...ch,
                              topics: ch.topics.map((t) =>
                                t.id === topicId ? { ...t, completed: !t.completed } : t,
                              ),
                            }
                          : ch,
                      ),
                    },
                  }));
                }}
                onAddChapterTopic={(chapterId, topicTitle) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId
                          ? {
                              ...ch,
                              topics: [
                                ...ch.topics,
                                { id: uid('top'), title: topicTitle, completed: false, status: 'not_started' },
                              ],
                            }
                          : ch,
                      ),
                    },
                  }));
                }}
                onUpdateChapterStatus={(chapterId, status: SyllabusItemStatus) => {
                  const todayIso = getTodayIso();
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId
                          ? {
                              ...ch,
                              status,
                              startedAt: ch.startedAt || (status !== 'not_started' ? todayIso : undefined),
                              completedAt: status === 'completed' ? todayIso : ch.completedAt,
                            }
                          : ch,
                      ),
                    },
                  }));
                }}
                onToggleChapterMastered={(chapterId, mastered, evidence) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId
                          ? { ...ch, mastered, masteryEvidence: mastered ? evidence : undefined }
                          : ch,
                      ),
                    },
                  }));
                }}
                onUpdateChapterMeta={(chapterId, patch) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((ch) =>
                        ch.id === chapterId ? { ...ch, ...patch } : ch,
                      ),
                    },
                  }));
                }}
                onAddChapter={(ch) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: [
                        ...prev.study.chapters,
                        {
                          id: uid('ch'),
                          subjectId: ch.subjectId,
                          title: ch.title,
                          topics: ch.topics.map((t) => ({ id: uid('top'), title: t, completed: false })),
                          stages: { C: false, N: false, Q: false, T: false, R: false },
                          status: 'not_started',
                          mastered: false,
                          difficulty: ch.difficulty,
                          confidence: 0,
                          priority: ch.priority,
                          notes: '',
                          revisionCount: 0,
                        },
                      ],
                    },
                  }));
                }}
                onDeleteChapter={(chapterId) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.filter((c) => c.id !== chapterId),
                    },
                  }));
                }}
                onExportSyllabus={() => {
                  triggerJsonDownload(
                    `kyros-syllabus-${getTodayIso()}.json`,
                    JSON.stringify(
                      {
                        profile: state.study.profile,
                        subjects: state.study.subjects,
                        chapters: state.study.chapters,
                      },
                      null,
                      2,
                    ),
                  );
                }}
                onImportSyllabus={(jsonText) => {
                  const parsed = JSON.parse(jsonText) as {
                    subjects?: PersistedAppState['study']['subjects'];
                    chapters?: PersistedAppState['study']['chapters'];
                    profile?: Partial<PersistedAppState['study']['profile']>;
                  };
                  if (!Array.isArray(parsed.chapters)) {
                    throw new Error('Syllabus JSON must include a chapters array.');
                  }
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      profile: parsed.profile ? { ...prev.study.profile, ...parsed.profile } : prev.study.profile,
                      subjects: Array.isArray(parsed.subjects) && parsed.subjects.length > 0 ? parsed.subjects : prev.study.subjects,
                      chapters: parsed.chapters!,
                    },
                  }));
                  setBannerNotice({
                    title: 'Syllabus Imported',
                    body: `${parsed.chapters.length} chapters loaded into Study Hub.`,
                    tone: 'cyan',
                  });
                }}
                onCompleteRevision={(chapterId, confidenceAfter, questionsSolved, notes) => {
                  const todayIso = getTodayIso();
                  const ch = state.study.chapters.find((c) => c.id === chapterId);
                  if (!ch) return;
                  const nextDue = computeNextRevisionDate(
                    todayIso,
                    ch.revisionCount + 1,
                    confidenceAfter,
                    state.study.profile.revisionIntervalsDays,
                  );
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      chapters: prev.study.chapters.map((c) =>
                        c.id === chapterId
                          ? {
                              ...c,
                              confidence: confidenceAfter,
                              status: c.status === 'needs_revision' ? 'completed' : c.status,
                              stages: { ...c.stages, R: true },
                              lastRevisedAt: Date.now(),
                              nextRevisionDue: nextDue,
                              revisionCount: c.revisionCount + 1,
                            }
                          : c,
                      ),
                      revisionHistory: [
                        {
                          id: uid('rev'),
                          chapterId,
                          subjectId: ch.subjectId,
                          completedAt: Date.now(),
                          confidenceAfter,
                          questionsSolved,
                          nextDueDate: nextDue,
                          notes: notes?.trim() || undefined,
                        },
                        ...prev.study.revisionHistory,
                      ],
                    },
                  }));
                  logHistory({
                    category: 'study',
                    title: `Revised: ${ch.title}`,
                    detail: `${questionsSolved} questions · Next due ${nextDue}`,
                    riskLevel: 'T1',
                    status: 'success',
                    durationMs: 4,
                  });
                }}
                onStartRevisionTimer={(chapter) => {
                  const nowMs = Date.now();
                  setTimerNowMs(nowMs);
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      activeTimer: startActiveTimer(prev.study.activeTimer, nowMs, {
                        mode: 'focus',
                        sessionType: 'revision',
                        plannedMinutes: 30,
                        subjectId: chapter.subjectId,
                        chapterId: chapter.id,
                        selectedTaskId: '',
                        notes: `Revision: ${chapter.title}`,
                      }),
                    },
                  }));
                  setStudyTab('focus');
                }}
                onUpdateRevisionIntervals={(intervals) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      profile: { ...prev.study.profile, revisionIntervalsDays: intervals },
                    },
                  }));
                }}
                onAddMistake={(entry) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      mistakes: [{ ...entry, id: uid('mis') }, ...prev.study.mistakes],
                    },
                  }));
                  logHistory({
                    category: 'study',
                    title: `Logged mistake: ${entry.questionTopic}`,
                    detail: `${entry.mistakeType} · Retry scheduled ${entry.retryDate}`,
                    riskLevel: 'T1',
                    status: 'success',
                    durationMs: 3,
                  });
                }}
                onMarkMistakeMastered={(id) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      mistakes: prev.study.mistakes.map((m) =>
                        m.id === id ? { ...m, retryStatus: 'mastered', retryCount: m.retryCount + 1 } : m,
                      ),
                    },
                  }));
                }}
                onRescheduleMistakeRetry={(id, nextDate) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      mistakes: prev.study.mistakes.map((m) =>
                        m.id === id ? { ...m, retryDate: nextDate, retryCount: m.retryCount + 1 } : m,
                      ),
                    },
                  }));
                }}
                onDeleteMistake={(id) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, mistakes: prev.study.mistakes.filter((m) => m.id !== id) },
                  }));
                }}
                onAddTest={(record) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, tests: [{ ...record, id: uid('test') }, ...prev.study.tests] },
                  }));
                  logHistory({
                    category: 'study',
                    title: `Recorded test: ${record.title}`,
                    detail: `${record.obtainedMarks}/${record.maxMarks} marks`,
                    riskLevel: 'T1',
                    status: 'success',
                    durationMs: 3,
                  });
                }}
                onDeleteTest={(id) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, tests: prev.study.tests.filter((t) => t.id !== id) },
                  }));
                }}
                onAddExam={(exam) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, exams: [...prev.study.exams, { ...exam, id: uid('exam') }] },
                  }));
                }}
                onDeleteExam={(id) => {
                  setState((prev) => ({
                    ...prev,
                    study: { ...prev.study, exams: prev.study.exams.filter((e) => e.id !== id) },
                  }));
                }}
                onStartFocusTask={startFocusForTask}
                onTimerStart={handleTimerStart}
                onTimerPause={handleTimerPause}
                onTimerResume={handleTimerResume}
                onTimerFinish={handleTimerFinish}
                onTimerCancel={handleTimerCancel}
                onUpdateTimerMeta={(patch) => {
                  setState((prev) => ({
                    ...prev,
                    study: {
                      ...prev.study,
                      activeTimer: { ...prev.study.activeTimer, ...patch },
                    },
                  }));
                }}
                onCheckAndSyncDigitalHabits={() => void handleCheckAndSyncDigitalHabits()}
                onOpenAndroidUsageSettings={() => void handleOpenAndroidUsageSettings()}
                onUpdateDigitalHabits={(patch) => {
                  setState((prev) => ({
                    ...prev,
                    digitalHabits: { ...prev.digitalHabits, ...patch },
                  }));
                }}
                onSetAppCategory={(pkg: string, category: AppUsageCategory) => {
                  setState((prev) => ({
                    ...prev,
                    digitalHabits: {
                      ...prev.digitalHabits,
                      customCategories: { ...prev.digitalHabits.customCategories, [pkg]: category },
                    },
                  }));
                }}
                onClearUsageData={() => {
                  setState((prev) => ({
                    ...prev,
                    digitalHabits: {
                      ...prev.digitalHabits,
                      dailySummaries: [],
                      aiReports: [],
                      lastSyncedAt: null,
                    },
                  }));
                }}
                onGenerateDigitalHabitsReport={() => void handleGenerateDigitalHabitsReport()}
                onLaunchCoachPrompt={(prompt) => {
                  setIncludeStudyContext(true);
                  setActiveTab('chat');
                  void sendChatMessage(prompt);
                }}
              />
            )}

            {activeTab === 'more' && (
              <>
                {moreSubView === 'hub' && (
                  <MoreHubPanel
                    onSelectSubView={setMoreSubView}
                    onOpenStudySubTab={(sub) => navigateTo('study', sub)}
                    memoryCount={state.memories.length}
                    shortcutCount={state.shortcuts.length}
                    dailyTaskCount={state.creatorLife.dailyTasks.filter((t) => t.status !== 'completed').length}
                    videoProjectCount={state.creatorLife.videoProjects.length}
                    calendarEventCount={state.creatorLife.calendarEvents.length}
                    reminderCount={state.creatorLife.reminders.filter((r) => r.status === 'active').length}
                    dueRevisionsCount={getDueRevisions(state.study.chapters, getTodayIso()).length}
                  />
                )}
                {moreSubView === 'profile_goals' && (
                  <ProfileGoalsView
                    profile={state.study.profile}
                    onUpdateProfile={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        study: { ...prev.study, profile: { ...prev.study.profile, ...patch } },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'appearance' && (
                  <AppearanceView
                    settings={state.settings}
                    onUpdateSettings={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, ...patch },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'privacy_permissions' && (
                  <PrivacyPermissionsView
                    settings={state.settings}
                    studyProfile={state.study.profile}
                    digitalHabits={state.digitalHabits}
                    accessibilityEnabled={accessibilityEnabled}
                    onUpdateSettings={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, ...patch },
                      }))
                    }
                    onUpdateProfile={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        study: { ...prev.study, profile: { ...prev.study.profile, ...patch } },
                      }))
                    }
                    onUpdateDigitalHabits={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        digitalHabits: { ...prev.digitalHabits, ...patch },
                      }))
                    }
                    onOpenAndroidUsageSettings={() => void handleOpenAndroidUsageSettings()}
                    onRequestAccessibility={() => void handleRequestAccessibility()}
                    onClearUsageData={() =>
                      setState((prev) => ({
                        ...prev,
                        digitalHabits: {
                          ...prev.digitalHabits,
                          dailySummaries: [],
                          aiReports: [],
                          lastSyncedAt: null,
                        },
                      }))
                    }
                    onOpenMemoryVault={() => setMoreSubView('memory')}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'command_center' && (
                  <CommandCenterView
                    creatorLife={state.creatorLife}
                    onNavigateSubView={setMoreSubView}
                    onRunDailyBriefing={() => void runCommandText('morning briefing')}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {(moreSubView === 'creator_studio' || moreSubView === 'creator_profile') && (
                  <CreatorStudioView
                    creatorLife={state.creatorLife}
                    initialTab={moreSubView === 'creator_profile' ? 'profile' : 'studio'}
                    onGenerateIdeas={async ({ format, topicHint, count }) => {
                      const res = await generateVideoIdeas({
                        profile: state.creatorLife.creatorProfile,
                        recentIdeas: state.creatorLife.ideas,
                        count,
                        format,
                        topicHint,
                        aiContext: {
                          provider: state.settings.providers.activeProvider,
                          settings: state.settings.providers,
                          apiKeys,
                        },
                      });
                      setState((prev) => ({
                        ...prev,
                        creatorLife: { ...prev.creatorLife, ideas: [...res.ideas, ...prev.creatorLife.ideas] },
                      }));
                    }}
                    onPromoteIdeaToMission={async (idea) => {
                      const mission = createCreatorProductionMission({
                        goal: `Prepare YouTube video: ${idea.title}`,
                        topic: idea.title,
                        format: idea.format,
                      });
                      const res = await runCreatorMissionSteps({
                        mission,
                        profile: state.creatorLife.creatorProfile,
                        aiContext: {
                          provider: state.settings.providers.activeProvider,
                          settings: state.settings.providers,
                          apiKeys,
                        },
                      });
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          ideas: prev.creatorLife.ideas.map((i) =>
                            i.id === idea.id ? { ...i, status: 'planned', updatedAt: Date.now() } : i,
                          ),
                          missions: [res.mission, ...prev.creatorLife.missions],
                          videoProjects: res.createdProject
                            ? [res.createdProject, ...prev.creatorLife.videoProjects]
                            : prev.creatorLife.videoProjects,
                          contentCalendar: res.createdCalendarMilestones
                            ? [...res.createdCalendarMilestones, ...prev.creatorLife.contentCalendar]
                            : prev.creatorLife.contentCalendar,
                          dailyTasks: res.createdTasks
                            ? [...res.createdTasks, ...prev.creatorLife.dailyTasks]
                            : prev.creatorLife.dailyTasks,
                        },
                      }));
                    }}
                    onCreateSeoAndProject={async (topic, format) => {
                      const seo = await generateYouTubeSeoPackage({
                        topic,
                        format,
                        profile: state.creatorLife.creatorProfile,
                        aiContext: {
                          provider: state.settings.providers.activeProvider,
                          settings: state.settings.providers,
                          apiKeys,
                        },
                      });
                      const bundle = buildVideoProjectFromSeo({ topic, format, seo });
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          videoProjects: [bundle.project, ...prev.creatorLife.videoProjects],
                          contentCalendar: [...bundle.calendarMilestones, ...prev.creatorLife.contentCalendar],
                          dailyTasks: [...bundle.suggestedTasks, ...prev.creatorLife.dailyTasks],
                        },
                      }));
                    }}
                    onStartCreatorMission={async (topic, format) => {
                      const mission = createCreatorProductionMission({
                        goal: topic ? `Prepare YouTube video: ${topic}` : 'Prepare YouTube video',
                        topic,
                        format,
                      });
                      const res = await runCreatorMissionSteps({
                        mission,
                        profile: state.creatorLife.creatorProfile,
                        aiContext: {
                          provider: state.settings.providers.activeProvider,
                          settings: state.settings.providers,
                          apiKeys,
                        },
                      });
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          missions: [res.mission, ...prev.creatorLife.missions],
                          videoProjects: res.createdProject
                            ? [res.createdProject, ...prev.creatorLife.videoProjects]
                            : prev.creatorLife.videoProjects,
                          contentCalendar: res.createdCalendarMilestones
                            ? [...res.createdCalendarMilestones, ...prev.creatorLife.contentCalendar]
                            : prev.creatorLife.contentCalendar,
                          dailyTasks: res.createdTasks
                            ? [...res.createdTasks, ...prev.creatorLife.dailyTasks]
                            : prev.creatorLife.dailyTasks,
                        },
                      }));
                    }}
                    onPauseMission={(missionId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          missions: prev.creatorLife.missions.map((m) =>
                            m.id === missionId ? pauseCreatorMission(m) : m,
                          ),
                        },
                      }))
                    }
                    onResumeMission={async (mission: CreatorMission) => {
                      const res = await runCreatorMissionSteps({
                        mission: { ...mission, status: 'running' },
                        profile: state.creatorLife.creatorProfile,
                        aiContext: {
                          provider: state.settings.providers.activeProvider,
                          settings: state.settings.providers,
                          apiKeys,
                        },
                      });
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          missions: prev.creatorLife.missions.map((m) =>
                            m.id === mission.id ? res.mission : m,
                          ),
                          videoProjects: res.createdProject
                            ? [res.createdProject, ...prev.creatorLife.videoProjects]
                            : prev.creatorLife.videoProjects,
                        },
                      }));
                    }}
                    onCancelMission={(missionId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          missions: prev.creatorLife.missions.map((m) =>
                            m.id === missionId ? cancelCreatorMission(m) : m,
                          ),
                        },
                      }))
                    }
                    onRequestMissionApproval={(mission) =>
                      enqueueApproval({
                        title: `Confirm Upload Readiness: ${mission.topic}`,
                        action: 'Confirm YouTube Upload Readiness (Step 9)',
                        target: mission.goal,
                        expectedEffect:
                          'Marks this MAYA Creator Mission and upload checklist ready for YouTube Studio. KYROS never publishes videos automatically.',
                        riskLevel: 'T2',
                        payload: { missionId: mission.id },
                      })
                    }
                    onToggleChecklistItem={(projectId, itemId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          videoProjects: prev.creatorLife.videoProjects.map((p) =>
                            p.id === projectId
                              ? {
                                  ...p,
                                  uploadChecklist: p.uploadChecklist.map((c) =>
                                    c.id === itemId ? { ...c, completed: !c.completed } : c,
                                  ),
                                }
                              : p,
                          ),
                        },
                      }))
                    }
                    onUpdateProjectStatus={(projectId, status) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          videoProjects: prev.creatorLife.videoProjects.map((p) =>
                            p.id === projectId ? { ...p, publishingStatus: status, updatedAt: Date.now() } : p,
                          ),
                        },
                      }))
                    }
                    onUpdateCreatorProfile={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          creatorProfile: { ...prev.creatorLife.creatorProfile, ...patch, updatedAt: Date.now() },
                        },
                      }))
                    }
                    onSyncYouTubeReadOnly={async (token) => {
                      setYouTubeSessionToken(token);
                      const snap = await fetchAuthorizedYouTubeChannel();
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          youtubeSnapshot: snap,
                          connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
                            acc.provider === 'youtube'
                              ? {
                                  ...acc,
                                  status: 'connected',
                                  displayName: snap.title,
                                  grantedScopes: [...acc.requiredScopes],
                                  lastSyncedAt: Date.now(),
                                  errorMessage: undefined,
                                }
                              : acc,
                          ),
                        },
                      }));
                    }}
                    onDisconnectYouTube={() => {
                      disconnectYouTubeSession();
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          youtubeSnapshot: undefined,
                          connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
                            acc.provider === 'youtube' ? { ...acc, status: 'disconnected', grantedScopes: [] } : acc,
                          ),
                        },
                      }));
                    }}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'content_calendar' && (
                  <ContentCalendarView
                    events={state.creatorLife.contentCalendar}
                    onGenerateNextWeek={() => {
                      const created = generateWeeklyContentCalendar(
                        state.creatorLife.creatorProfile,
                        state.creatorLife.contentCalendar,
                        getTodayIso(),
                      );
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          contentCalendar: [...prev.creatorLife.contentCalendar, ...created],
                        },
                      }));
                      setBannerNotice({
                        title: 'Content Calendar',
                        body:
                          created.length > 0
                            ? `Added ${created.length} milestones for next week.`
                            : 'Next week milestones already exist.',
                        tone: 'cyan',
                      });
                    }}
                    onSyncToMainCalendar={() => {
                      setState((prev) => {
                        const synced = syncCreatorCalendarToLocalEvents(
                          prev.creatorLife.contentCalendar,
                          prev.creatorLife.calendarEvents,
                        );
                        setBannerNotice({
                          title: 'Calendar Synced',
                          body: `Added ${synced.addedCount} creator milestones to Calendar Intelligence.`,
                          tone: 'cyan',
                        });
                        return {
                          ...prev,
                          creatorLife: { ...prev.creatorLife, calendarEvents: synced.events },
                        };
                      });
                    }}
                    onToggleStatus={(id) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          contentCalendar: prev.creatorLife.contentCalendar.map((e) =>
                            e.id === id
                              ? { ...e, status: e.status === 'completed' ? 'pending' : 'completed', updatedAt: Date.now() }
                              : e,
                          ),
                        },
                      }))
                    }
                    onRescheduleDate={(id, newDate) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          contentCalendar: prev.creatorLife.contentCalendar.map((e) =>
                            e.id === id ? { ...e, date: newDate, updatedAt: Date.now() } : e,
                          ),
                        },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'daily_tasks' && (
                  <DailyTasksView
                    tasks={state.creatorLife.dailyTasks}
                    calendarEvents={state.creatorLife.calendarEvents}
                    onAddNaturalTask={(raw) => {
                      const draft = parseNaturalDailyTask(raw, getTodayIso());
                      setState((prev) => {
                        if (prev.creatorLife.dailyTasks.some((t) => t.dedupeKey === draft.dedupeKey)) {
                          return prev;
                        }
                        const created: DailyTask = {
                          ...draft,
                          id: uid('dtask'),
                          createdAt: Date.now(),
                          updatedAt: Date.now(),
                        };
                        return {
                          ...prev,
                          creatorLife: {
                            ...prev.creatorLife,
                            dailyTasks: [created, ...prev.creatorLife.dailyTasks],
                          },
                        };
                      });
                    }}
                    onToggleTaskComplete={(taskId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                            t.id === taskId
                              ? {
                                  ...t,
                                  status: t.status === 'completed' ? 'pending' : 'completed',
                                  completedAt: t.status === 'completed' ? undefined : Date.now(),
                                  updatedAt: Date.now(),
                                }
                              : t,
                          ),
                        },
                      }))
                    }
                    onGenerateBreakdown={(taskId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                            t.id === taskId
                              ? { ...t, steps: generateTaskBreakdownSteps(t.title), updatedAt: Date.now() }
                              : t,
                          ),
                        },
                      }))
                    }
                    onToggleStepComplete={(taskId, stepId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                            t.id === taskId
                              ? {
                                  ...t,
                                  steps: t.steps.map((s) =>
                                    s.id === stepId ? { ...s, completed: !s.completed } : s,
                                  ),
                                }
                              : t,
                          ),
                        },
                      }))
                    }
                    onRescheduleTask={(taskId, newDate) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          dailyTasks: prev.creatorLife.dailyTasks.map((t) =>
                            t.id === taskId
                              ? { ...t, dueDate: newDate, dedupeKey: buildTaskDedupeKey(t.title, newDate), updatedAt: Date.now() }
                              : t,
                          ),
                        },
                      }))
                    }
                    onDeleteTask={(taskId) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          dailyTasks: prev.creatorLife.dailyTasks.filter((t) => t.id !== taskId),
                        },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'daily_briefing' && (
                  <DailyBriefingView
                    history={state.creatorLife.briefingHistory}
                    settings={state.creatorLife.briefingSettings}
                    study={state.study}
                    digitalHabits={state.digitalHabits}
                    onGenerateBriefing={async () => {
                      await runCommandText('morning briefing');
                    }}
                    onSpeakBriefing={speakText}
                    onUpdateSettings={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          briefingSettings: { ...prev.creatorLife.briefingSettings, ...patch },
                        },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'calendar' && (
                  <CalendarIntelligenceView
                    events={state.creatorLife.calendarEvents}
                    googleAccount={state.creatorLife.connectedAccounts.find((a) => a.provider === 'google_calendar')}
                    onAddLocalEvent={(draft) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          calendarEvents: addCalendarEventDeduplicated(prev.creatorLife.calendarEvents, {
                            ...draft,
                            source: 'local',
                          }).events,
                        },
                      }))
                    }
                    onRequestAddGoogleEvent={(draft) =>
                      enqueueApproval({
                        title: `Create Google Calendar Event: ${draft.title}`,
                        action: 'Create Google Calendar Event',
                        target: `${draft.date} (${draft.startTime}–${draft.endTime})`,
                        expectedEffect: `Adds "${draft.title}" to your connected Google Calendar.`,
                        riskLevel: 'T2',
                        payload: { eventDraft: draft },
                      })
                    }
                    onRequestDeleteGoogleEvent={(ev: CalendarEvent) =>
                      enqueueApproval({
                        title: `Delete Google Calendar Event`,
                        action: 'Delete Google Calendar Event',
                        target: ev.title,
                        expectedEffect: `Removes "${ev.title}" from your Google Calendar.`,
                        riskLevel: 'T2',
                        payload: { googleEventId: ev.googleEventId, localId: ev.id },
                      })
                    }
                    onDeleteLocalEvent={(id) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          calendarEvents: prev.creatorLife.calendarEvents.filter((e) => e.id !== id),
                        },
                      }))
                    }
                    onSyncGoogleCalendar={async () => {
                      const fetched = await fetchGoogleCalendarEvents(30);
                      setState((prev) => {
                        let working = prev.creatorLife.calendarEvents.filter((e) => e.source !== 'google');
                        for (const ev of fetched) {
                          working = addCalendarEventDeduplicated(working, ev).events;
                        }
                        return {
                          ...prev,
                          creatorLife: {
                            ...prev.creatorLife,
                            calendarEvents: working,
                            connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
                              acc.provider === 'google_calendar'
                                ? { ...acc, status: 'connected', lastSyncedAt: Date.now() }
                                : acc,
                            ),
                          },
                        };
                      });
                    }}
                    onOpenConnections={() => setMoreSubView('calendar_connections')}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'reminders' && (
                  <RemindersView
                    reminders={state.creatorLife.reminders}
                    onAddReminder={(draft) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          reminders: createReminderDeduplicated(prev.creatorLife.reminders, {
                            ...draft,
                            kind: draft.recurrence === 'none' ? 'one-time' : 'recurring',
                          }).reminders,
                        },
                      }))
                    }
                    onDismissReminder={(id) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          reminders: prev.creatorLife.reminders.map((r) =>
                            r.id === id ? { ...r, status: 'dismissed', updatedAt: Date.now() } : r,
                          ),
                        },
                      }))
                    }
                    onDeleteReminder={(id) =>
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          reminders: prev.creatorLife.reminders.filter((r) => r.id !== id),
                        },
                      }))
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'calendar_connections' && (
                  <CalendarConnectionsView
                    accounts={state.creatorLife.connectedAccounts}
                    onConnectGoogleCalendar={async () => {
                      const session = await signInGoogleCalendar();
                      const fetched = await fetchGoogleCalendarEvents(30);
                      setState((prev) => {
                        let working = prev.creatorLife.calendarEvents.filter((e) => e.source !== 'google');
                        for (const ev of fetched) {
                          working = addCalendarEventDeduplicated(working, ev).events;
                        }
                        return {
                          ...prev,
                          creatorLife: {
                            ...prev.creatorLife,
                            calendarEvents: working,
                            connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
                              acc.provider === 'google_calendar'
                                ? {
                                    ...acc,
                                    status: 'connected',
                                    accountEmail: session.email,
                                    displayName: session.displayName,
                                    grantedScopes: [...acc.requiredScopes],
                                    lastSyncedAt: Date.now(),
                                    errorMessage: undefined,
                                  }
                                : acc,
                            ),
                          },
                        };
                      });
                    }}
                    onSyncGoogleCalendar={async () => {
                      const fetched = await fetchGoogleCalendarEvents(30);
                      setState((prev) => {
                        let working = prev.creatorLife.calendarEvents.filter((e) => e.source !== 'google');
                        for (const ev of fetched) {
                          working = addCalendarEventDeduplicated(working, ev).events;
                        }
                        return {
                          ...prev,
                          creatorLife: { ...prev.creatorLife, calendarEvents: working },
                        };
                      });
                    }}
                    onDisconnectGoogleCalendar={async () => {
                      await disconnectGoogleCalendar();
                      setState((prev) => ({
                        ...prev,
                        creatorLife: {
                          ...prev.creatorLife,
                          connectedAccounts: prev.creatorLife.connectedAccounts.map((acc) =>
                            acc.provider === 'google_calendar'
                              ? { ...acc, status: 'disconnected', grantedScopes: [] }
                              : acc,
                          ),
                        },
                      }));
                    }}
                    onOpenCreatorStudio={() => setMoreSubView('creator_studio')}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'launcher' && (
                  <AppLauncherView
                    bridgeConnected={hermesStatus.connected}
                    onBack={() => setMoreSubView('hub')}
                    onLaunchApp={(appId) => {
                      const app = ALLOWLISTED_WEB_APPS.find((a) => a.id === appId);
                      if (app) {
                        logHistory({
                          category: 'direct',
                          title: `Opened allowlisted link: ${app.name}`,
                          detail: app.url,
                          riskLevel: 'T1',
                          status: 'success',
                          durationMs: 2,
                        });
                      }
                    }}
                    onRequestNotificationPerm={async () => {
                      if (typeof window === 'undefined' || !('Notification' in window)) {
                        setBannerNotice({
                          title: 'Notifications Unsupported',
                          body: 'This browser runtime does not support the Notifications API.',
                          tone: 'amber',
                        });
                        return;
                      }
                      const perm = await Notification.requestPermission();
                      setState((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, notificationsEnabled: perm === 'granted' },
                      }));
                      setBannerNotice({
                        title: 'Notification Permission',
                        body: `Browser permission status: ${perm}.`,
                        tone: perm === 'granted' ? 'cyan' : 'amber',
                      });
                    }}
                  />
                )}
                {moreSubView === 'skills' && (
                  <SkillsView hermesConnected={hermesStatus.connected} onBack={() => setMoreSubView('hub')} />
                )}
                {moreSubView === 'memory' && (
                  <MemoryView
                    memories={state.memories}
                    memoryEnabled={state.settings.memoryEnabled}
                    onToggleMemoryEnabled={(enabled) =>
                      setState((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, memoryEnabled: enabled },
                      }))
                    }
                    onAddMemory={(item) => {
                      const now = Date.now();
                      setState((prev) => ({
                        ...prev,
                        memories: [{ ...item, id: uid('mem'), createdAt: now, updatedAt: now }, ...prev.memories],
                      }));
                    }}
                    onUpdateMemory={(id, title, content) => {
                      setState((prev) => ({
                        ...prev,
                        memories: prev.memories.map((m) =>
                          m.id === id ? { ...m, title, content, updatedAt: Date.now() } : m,
                        ),
                      }));
                    }}
                    onDeleteMemory={(id) => {
                      setState((prev) => ({
                        ...prev,
                        memories: prev.memories.filter((m) => m.id !== id),
                      }));
                    }}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'automations' && (
                  <AutomationsView
                    shortcuts={state.shortcuts}
                    onRunShortcut={(sc) => {
                      setState((prev) => ({
                        ...prev,
                        shortcuts: prev.shortcuts.map((s) =>
                          s.id === sc.id ? { ...s, lastRunAt: Date.now() } : s,
                        ),
                      }));
                      executeParsedCommand(routeCommand(sc.command, hermesStatus.connected));
                    }}
                    onAddShortcut={(sc) => {
                      setState((prev) => ({
                        ...prev,
                        shortcuts: [{ ...sc, id: uid('sc') }, ...prev.shortcuts],
                      }));
                    }}
                    onDeleteShortcut={(id) => {
                      setState((prev) => ({
                        ...prev,
                        shortcuts: prev.shortcuts.filter((s) => s.id !== id),
                      }));
                    }}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'monitor' && (
                  <SystemMonitorView
                    hostMetrics={hostMetrics}
                    metricsHistory={metricsHistory}
                    browserTelemetry={browserTelemetry}
                    hermesStatus={hermesStatus}
                    geminiConfigured={Boolean(envStatus?.gemini.configured)}
                    activeOps={visibleActiveOps}
                    onRefresh={sampleTelemetry}
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
                {moreSubView === 'settings' && (
                  <SettingsView
                    settings={state.settings}
                    studyProfile={state.study.profile}
                    apiKeys={apiKeys}
                    envStatus={envStatus}
                    hermesStatus={hermesStatus}
                    ttsStatus={ttsStatus}
                    ttsPlaybackStatus={ttsPlaybackStatus}
                    accessibilityEnabled={accessibilityEnabled}
                    onUpdateApiKeys={handleUpdateApiKeys}
                    onReplaceApiKeys={handleReplaceApiKeys}
                    onUpdateSettings={(patch) =>
                      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
                    }
                    onUpdateProviders={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          providers: { ...prev.settings.providers, ...patch },
                        },
                      }))
                    }
                    onUpdateHermes={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          hermes: { ...prev.settings.hermes, ...patch },
                        },
                      }))
                    }
                    onUpdateNeedle3={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          needle3: { ...prev.settings.needle3, ...patch },
                        },
                      }))
                    }
                    onUpdateArtemis={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          artemis: { ...prev.settings.artemis, ...patch },
                        },
                      }))
                    }
                    onUpdateVoice={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          voice: { ...prev.settings.voice, ...patch },
                        },
                      }))
                    }
                    onUpdateStudyProfile={(patch) =>
                      setState((prev) => ({
                        ...prev,
                        study: { ...prev.study, profile: { ...prev.study.profile, ...patch } },
                      }))
                    }
                    onTestHermes={handleDiscoverHermes}
                    onTestArtemis={() => void handleTestArtemis()}
                    onTestVoice={() => {
                      ttsEngineRef.current?.resetCloudAvailability();
                      speakText('All KYROS systems are nominal. Your voice engine is online and ready.');
                    }}
                    onRefreshTtsStatus={refreshTtsStatus}
                    onRequestAccessibility={() => void handleRequestAccessibility()}
                    onExportBackup={() => {
                      triggerJsonDownload(`kyros-backup-${getTodayIso()}.json`, serializeBackup(state, apiKeys));
                    }}
                    onImportBackup={(jsonText) => {
                      const restored = parseBackupWithKeys(jsonText);
                      setState(restored.state);
                      if (restored.apiKeys) {
                        handleReplaceApiKeys(restored.apiKeys);
                      }
                      if (restored.state.conversations[0]?.id) {
                        setActiveConversationId(restored.state.conversations[0].id);
                      }
                    }}
                    onRequestResetWorkspace={() =>
                      enqueueApproval({
                        title: 'Reset Local KYROS Workspace',
                        action: 'Reset Local Workspace',
                        target: 'IndexedDB & localStorage Workspace',
                        expectedEffect:
                          'Replaces all local study tasks, syllabus progress, notes, memories, and settings with initial defaults.',
                        riskLevel: 'T2',
                      })
                    }
                    onBack={() => setMoreSubView('hub')}
                  />
                )}
              </>
            )}
          </main>

          {/* Optional Desktop Right-Side Live Activity Panel */}
          {state.settings.showRightActivityPanel && (
            <aside
              aria-label="Live Activity Sidebar"
              className="hidden xl:flex xl:flex-col w-72 shrink-0 border-l border-cyan-500/15 bg-[#060b1c]/60 p-4 space-y-5"
            >
              <div className="kyros-panel rounded-2xl p-4 flex items-center gap-3">
                <KyrosCoreOrb state={coreState} size="sm" onClick={() => setVoiceOpen(true)} />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">{getCoreStateLabel(coreState)}</div>
                  <div className="text-[11px] text-slate-400 font-mono-tabular truncate">
                    {state.settings.providers.activeProvider} · {hermesStatus.connected ? 'Hermes On' : 'Hermes Off'}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="text-slate-400 font-medium">Live Host Telemetry</div>
                <div className="kyros-panel-subtle rounded-xl p-3 space-y-1.5 font-mono-tabular">
                  <div className="flex justify-between">
                    <span className="text-slate-400">CPU</span>
                    <span className="text-cyan-300">
                      {hostMetrics ? `${hostMetrics.cpu.usagePercent}%` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">RAM</span>
                    <span className="text-violet-300">
                      {hostMetrics ? `${hostMetrics.ram.usagePercent}%` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Storage</span>
                    <span className="text-slate-200">
                      {browserTelemetry?.storageUsedBytes !== null && browserTelemetry?.storageUsedBytes !== undefined
                        ? formatBytes(browserTelemetry.storageUsedBytes)
                        : 'Local'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-slate-400 font-medium">Study Performance</span>
                  <button
                    type="button"
                    onClick={() => navigateTo('study', 'performance')}
                    className="text-[#20C8F5] hover:text-cyan-200 cursor-pointer"
                  >
                    Monitor
                  </button>
                </div>
                <ul className="space-y-2 overflow-y-auto flex-1 pr-1">
                  {state.history.slice(0, 7).map((entry) => (
                    <li key={entry.id} className="rounded-xl bg-slate-900/60 border border-slate-800/80 p-2.5 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-200 font-medium truncate">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            entry.status === 'error'
                              ? 'text-rose-400'
                              : entry.status === 'denied' || entry.status === 'cancelled'
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        />
                        <span className="truncate">{entry.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">{entry.detail}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar — Exactly 4 Primary Tabs: Home, Chat, Study, More */}
      <nav
        aria-label="Mobile Primary Navigation"
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0D1B2D]/95 backdrop-blur-xl border-t border-slate-800/90 grid grid-cols-4 items-center px-2"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id, item.id === 'more' ? 'hub' : undefined)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                active ? 'text-[#20C8F5]' : 'text-[#91A3B8]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium leading-none">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Voice Assistant Overlay */}
      <VoiceOverlay
        open={voiceOpen}
        coreState={coreState}
        voice={voice}
        voiceSettings={state.settings.voice}
        lastReply={lastJarvisReply}
        onUpdateVoiceSettings={(patch) =>
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, voice: { ...prev.settings.voice, ...patch } },
          }))
        }
        onSubmitTranscript={(text) => {
          void runCommandText(text);
        }}
        onStopSpeaking={stopSpeaking}
        onClose={() => setVoiceOpen(false)}
      />

      {/* Explicit T2/T3 Approval Gate Modal */}
      <ApprovalModal
        request={activeApprovalModal}
        onApprove={handleApproveRequest}
        onDeny={handleDenyRequest}
      />

      {/* Non-intrusive PWA Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}

// Unused type helper guard
type _UnusedRiskGuard = RiskLevel;
export type { _UnusedRiskGuard };
