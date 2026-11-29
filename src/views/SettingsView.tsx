import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shield,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import { MoreSubHeader } from './MoreHubViews';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  testProviderCompletion,
  type ProviderEnvStatus,
  type ProviderTestResult,
} from '../core/aiClient';
import { countConfiguredApiKeys, exportApiKeysJson, parseApiKeysJson } from '../core/apiKeysStore';
import { KYROS_APP_VERSION } from '../core/appVersion';
import { ELEVENLABS_VOICE_PRESETS, GEMINI_TTS_VOICE_LIST } from '../core/speechEngine';
import type {
  AIProviderId,
  ApiKeyVault,
  AppSettings,
  GeminiTtsVoiceName,
  HermesStatus,
  SttProviderId,
  StudyProfile,
  TtsPlaybackStatus,
  TtsProviderId,
  TtsStatusSnapshot,
  WhisperModelStatus,
} from '../types/kyros';

interface SettingsViewProps {
  settings: AppSettings;
  studyProfile: StudyProfile;
  apiKeys: ApiKeyVault;
  envStatus: ProviderEnvStatus | null;
  hermesStatus: HermesStatus;
  ttsStatus?: TtsStatusSnapshot | null;
  ttsPlaybackStatus?: TtsPlaybackStatus | null;
  whisperStatus?: WhisperModelStatus | null;
  accessibilityEnabled?: boolean;
  onUpdateApiKeys: (patch: Partial<ApiKeyVault>) => void;
  onReplaceApiKeys: (keys: ApiKeyVault) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateProviders: (patch: Partial<AppSettings['providers']>) => void;
  onUpdateHermes: (patch: Partial<AppSettings['hermes']>) => void;
  onUpdateNeedle3?: (patch: Partial<AppSettings['needle3']>) => void;
  onUpdateArtemis?: (patch: Partial<AppSettings['artemis']>) => void;
  onUpdateVoice: (patch: Partial<AppSettings['voice']>) => void;
  onUpdateStudyProfile: (patch: Partial<StudyProfile>) => void;
  onTestHermes: () => void;
  onTestArtemis?: () => void;
  onTestVoice?: () => void;
  onRefreshTtsStatus?: () => void;
  onPreloadWhisper?: () => void;
  onRequestAccessibility?: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onRequestResetWorkspace: () => void;
  onBack: () => void;
}

const API_KEY_FIELDS: Array<{
  id: keyof ApiKeyVault;
  label: string;
  placeholder: string;
  hint: string;
}> = [
  {
    id: 'gemini',
    label: 'Google Gemini API Key',
    placeholder: 'AIza...',
    hint: 'Used for Gemini 3.5 Flash Lite, 3.8 Flash, 4 Hydrogen & Maya micro-task planner',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter API Key',
    placeholder: 'sk-or-v1-...',
    hint: 'Used when OpenRouter preset (openrouter.ai) is selected',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM API Key',
    placeholder: 'nvapi-...',
    hint: 'Used when NVIDIA NIM preset (integrate.api.nvidia.com) is selected',
  },
  {
    id: 'groq',
    label: 'Groq API Key',
    placeholder: 'gsk_...',
    hint: 'Used when Groq preset (api.groq.com) is selected',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  studyProfile,
  apiKeys,
  envStatus,
  hermesStatus,
  ttsStatus = null,
  ttsPlaybackStatus = null,
  whisperStatus = null,
  accessibilityEnabled = false,
  onUpdateApiKeys,
  onReplaceApiKeys,
  onUpdateSettings,
  onUpdateProviders,
  onUpdateHermes,
  onUpdateNeedle3,
  onUpdateArtemis,
  onUpdateVoice,
  onUpdateStudyProfile,
  onTestHermes,
  onTestArtemis,
  onTestVoice,
  onRefreshTtsStatus,
  onPreloadWhisper,
  onRequestAccessibility,
  onExportBackup,
  onImportBackup,
  onRequestResetWorkspace,
  onBack,
}) => {
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<Partial<Record<AIProviderId, ProviderTestResult>>>({});
  const [backupMessage, setBackupMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [keysMessage, setKeysMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Record<keyof ApiKeyVault, boolean>>({
    gemini: false,
    openrouter: false,
    nvidia: false,
    groq: false,
  });

  const importInputRef = useRef<HTMLInputElement>(null);
  const importKeysInputRef = useRef<HTMLInputElement>(null);

  const configuredKeysCount = countConfiguredApiKeys(apiKeys);

  const runProviderTest = async (provider: AIProviderId) => {
    setTestingProvider(provider);
    try {
      const result = await testProviderCompletion(provider, settings.providers, apiKeys);
      setTestResults((prev) => ({ ...prev, [provider]: result }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          provider,
          latencyMs: 0,
          error: err instanceof Error ? err.message : 'Test request failed.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
      setBackupMessage({ kind: 'ok', text: 'Backup restored successfully.' });
    } catch (err) {
      setBackupMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid backup JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExportApiKeys = () => {
    const json = exportApiKeysJson(apiKeys);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kyros-api-keys-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setKeysMessage({ kind: 'ok', text: 'Exported API keys backup JSON.' });
  };

  const handleImportApiKeys = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setKeysMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseApiKeysJson(text);
      onReplaceApiKeys(restored);
      setKeysMessage({
        kind: 'ok',
        text: `Imported ${countConfiguredApiKeys(restored)} API key(s) into local device storage.`,
      });
    } catch (err) {
      setKeysMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid API keys JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const renderTestResult = (provider: AIProviderId) => {
    const res = testResults[provider];
    if (!res) return null;
    return (
      <div
        className={`mt-2 rounded-xl px-3 py-2 text-xs border flex items-start gap-2 ${
          res.ok
            ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
            : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
        }`}
      >
        {res.ok ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          {res.ok ? (
            <>
              <div className="font-medium">
                Chat completion verified ({res.model}) · {res.latencyMs}ms
              </div>
              {res.sampleReply && <div className="text-emerald-200/80 mt-0.5 truncate">“{res.sampleReply}”</div>}
            </>
          ) : (
            <div>{res.error}</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <MoreSubHeader
        title={`Settings & Diagnostics`}
        subtitle={`KYROS v${KYROS_APP_VERSION} · Standalone API keys, AI providers, in-app engines, voice, and local backup`}
        onBack={onBack}
      />

      {/* Build Version & Installable App */}
      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">App Build &amp; Installation</h2>
          <span
            data-testid="kyros-version-badge"
            className="text-xs font-mono-tabular text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 rounded-lg px-2.5 py-1"
          >
            KYROS v{KYROS_APP_VERSION}
          </span>
        </div>
        <PWAInstallButton variant="settings" />
      </section>

      {/* Profile & Study Preferences */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4">
        <h2 className="font-display text-base font-semibold text-white">Profile & Study Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="set-student-name" className="block text-xs text-slate-400 mb-1">
              Display Name
            </label>
            <input
              id="set-student-name"
              type="text"
              value={studyProfile.studentName}
              onChange={(e) => onUpdateStudyProfile({ studentName: e.target.value })}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="set-class" className="block text-xs text-slate-400 mb-1">
              Class / Program
            </label>
            <input
              id="set-class"
              type="text"
              value={studyProfile.className}
              onChange={(e) => onUpdateStudyProfile({ className: e.target.value })}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="set-board" className="block text-xs text-slate-400 mb-1">
              Board / Curriculum
            </label>
            <input
              id="set-board"
              type="text"
              value={studyProfile.board}
              onChange={(e) => onUpdateStudyProfile({ board: e.target.value })}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="set-daily-target" className="block text-xs text-slate-400 mb-1">
              Daily Study Goal (minutes)
            </label>
            <input
              id="set-daily-target"
              type="number"
              min={30}
              max={960}
              value={studyProfile.dailyTargetMinutes}
              onChange={(e) =>
                onUpdateStudyProfile({ dailyTargetMinutes: Math.max(30, Number(e.target.value) || 180) })
              }
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>
      </section>

      {/* In-App API Keys Manager (Standalone localStorage + Capacitor Preferences) */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4" data-testid="settings-api-keys-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold text-white">API Keys (On-Device Local Storage)</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Saved locally in device storage &amp; Capacitor Preferences for 100% standalone Android APK execution.
              {configuredKeysCount > 0 ? ` ${configuredKeysCount}/4 keys saved locally.` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="export-api-keys-btn"
              onClick={handleExportApiKeys}
              className="min-h-[34px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Keys JSON</span>
            </button>
            <button
              type="button"
              data-testid="import-api-keys-btn"
              onClick={() => importKeysInputRef.current?.click()}
              className="min-h-[34px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Keys JSON</span>
            </button>
            <input
              ref={importKeysInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportApiKeys}
              className="hidden"
              aria-label="Import API keys JSON"
            />
          </div>
        </div>

        {keysMessage && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              keysMessage.kind === 'ok'
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
            }`}
          >
            {keysMessage.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {API_KEY_FIELDS.map((field) => {
            const val = apiKeys[field.id] || '';
            const isShown = revealedKeys[field.id];
            return (
              <div
                key={field.id}
                className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`set-key-${field.id}`} className="text-xs font-medium text-slate-200">
                    {field.label}
                  </label>
                  <span
                    className={`text-[10px] font-mono-tabular ${
                      val ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {val ? 'Saved locally' : 'Not set'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    id={`set-key-${field.id}`}
                    data-testid={`apikey-input-${field.id}`}
                    type={isShown ? 'text' : 'password'}
                    value={val}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => onUpdateApiKeys({ [field.id]: e.target.value })}
                    placeholder={field.placeholder}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 pl-3 pr-10 py-2 text-xs text-white font-mono-tabular"
                  />
                  <button
                    type="button"
                    data-testid={`apikey-toggle-${field.id}`}
                    onClick={() =>
                      setRevealedKeys((prev) => ({ ...prev, [field.id]: !prev[field.id] }))
                    }
                    aria-label={isShown ? `Hide ${field.label}` : `Show ${field.label}`}
                    className="absolute right-2 p-1.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {isShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">{field.hint}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* AI Providers */}
      <section className="kyros-panel rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-white">AI Providers</h2>
            <p className="text-xs text-slate-400">
              Runs standalone with your saved API keys on Android APK or seamlessly in web preview.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.providers.streaming}
                onChange={(e) => onUpdateProviders({ streaming: e.target.checked })}
                className="accent-cyan-400"
              />
              <span>Streaming</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-300">
              <span>Timeout (s)</span>
              <input
                type="number"
                min={5}
                max={180}
                value={settings.providers.timeoutSeconds}
                onChange={(e) =>
                  onUpdateProviders({ timeoutSeconds: Math.max(5, Math.min(180, Number(e.target.value) || 45)) })
                }
                className="w-16 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white font-mono-tabular"
              />
            </label>
          </div>
        </div>

        {/* Google Gemini */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Google Gemini</h3>
              <p className="text-xs text-slate-400">
                {apiKeys.gemini
                  ? 'Using saved on-device Gemini API key'
                  : envStatus?.gemini.authSource || 'Add Gemini API key above for standalone mobile use'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => runProviderTest('gemini')}
              disabled={testingProvider === 'gemini'}
              className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {testingProvider === 'gemini' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Test Chat Completion</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-gemini-model" className="block text-[11px] text-slate-400 mb-1">
                Model
              </label>
              <select
                id="set-gemini-model"
                value={settings.providers.geminiModel}
                onChange={(e) => onUpdateProviders({ geminiModel: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              >
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Default · Fastest)</option>
                <option value="gemini-3.8-flash">gemini-3.8-flash (Fast · Balanced)</option>
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Flagship · Low-Thinking)</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => onUpdateProviders({ activeProvider: 'gemini' })}
                className={`w-full min-h-[36px] rounded-xl border text-xs font-medium cursor-pointer ${
                  settings.providers.activeProvider === 'gemini'
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {settings.providers.activeProvider === 'gemini' ? 'Active Provider' : 'Set as Active'}
              </button>
            </div>
          </div>
          {renderTestResult('gemini')}
        </div>

        {/* OpenAI-Compatible (OpenRouter / Groq / NVIDIA NIM) */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">OpenRouter / Groq / NVIDIA NIM</h3>
              <p className="text-xs text-slate-400">
                Uses your matching saved API key from the API Keys vault above automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => runProviderTest('openai')}
              disabled={testingProvider === 'openai'}
              className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {testingProvider === 'openai' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Test Chat Completion</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-openai-url" className="block text-[11px] text-slate-400 mb-1">
                HTTPS Base URL
              </label>
              <input
                id="set-openai-url"
                type="url"
                value={settings.providers.openaiBaseUrl}
                onChange={(e) => onUpdateProviders({ openaiBaseUrl: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="set-openai-model" className="block text-[11px] text-slate-400 mb-1">
                Model Name
              </label>
              <input
                id="set-openai-model"
                type="text"
                value={settings.providers.openaiModel}
                onChange={(e) => onUpdateProviders({ openaiModel: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400">Presets:</span>
            {[
              { label: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
              { label: 'NVIDIA NIM', url: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.1-70b-instruct' },
              { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onUpdateProviders({
                    openaiBaseUrl: preset.url,
                    openaiModel: preset.model,
                    activeProvider: 'openai',
                  })
                }
                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
          {renderTestResult('openai')}
        </div>
      </section>

      {/* In-App Standalone Engines (Needle 3 Offline Router + In-App Artemis + Maya Micro-Tasks) */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4" data-testid="settings-in-app-engines">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold text-white">
                In-App Engines (Standalone · Zero Server)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Needle 3 Offline Router, In-App Artemis (Intents, Deep Links, Torch &amp; Accessibility), and Maya-style Autonomous Micro-Tasks run natively inside KYROS without Termux or localhost servers.
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-enable-accessibility"
            onClick={onRequestAccessibility}
            className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
          >
            {accessibilityEnabled ? 'Accessibility Service Active' : 'Enable Accessibility Service'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Needle 3 Offline Router</span>
              <span className="font-mono-tabular text-[11px] text-emerald-300">Built-In · In-App</span>
            </div>
            <p className="text-slate-400">
              Instant local matching for apps, YouTube/web search, torch, timers, battery, and multi-step commands.
            </p>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={settings.needle3?.enabled ?? true}
                onChange={(e) => onUpdateNeedle3?.({ enabled: e.target.checked })}
                className="accent-cyan-400"
              />
              <span>Enable Needle 3 In-App Offline Router</span>
            </label>
          </div>

          <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Artemis In-App Automation</span>
              <span className="font-mono-tabular text-[11px] text-cyan-300">
                Accessibility: {accessibilityEnabled ? 'Active' : 'Standby'}
              </span>
            </div>
            <p className="text-slate-400">
              Executes Android Intents, deep links, Torch, and Accessibility steps directly on-device.
            </p>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                data-testid="toggle-auto-approve-safe"
                checked={settings.artemis?.autoApproveSafeActions !== false}
                onChange={(e) => onUpdateArtemis?.({ autoApproveSafeActions: e.target.checked })}
                className="accent-cyan-400"
              />
              <span>Auto-run safe actions without T2 popup (Recommended)</span>
            </label>
          </div>
        </div>

        {/* Collapsible Advanced / Optional Termux & External Bridge Section */}
        <details
          className="rounded-xl bg-slate-950/60 border border-slate-800/80 p-3.5 group"
          data-testid="advanced-termux-bridge"
        >
          <summary className="flex items-center justify-between cursor-pointer list-none text-xs font-medium text-slate-300 hover:text-white select-none">
            <span>Advanced / Optional Termux Bridge (Hermes &amp; Ollama)</span>
            <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
          </summary>

          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-4">
            <p className="text-xs text-slate-400">
              Not required for standalone operation. Configure only if you intentionally run Hermes or Ollama on a local Termux or LAN host.
            </p>

            {/* Optional Hermes Bridge */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-white">Optional Hermes Bridge</h3>
                <button
                  type="button"
                  onClick={onTestHermes}
                  className="min-h-[34px] px-3 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Discover Capabilities</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="set-hermes-url" className="block text-[11px] text-slate-400 mb-1">
                    Hermes Bridge URL (optional)
                  </label>
                  <input
                    id="set-hermes-url"
                    type="url"
                    value={settings.hermes.baseUrl}
                    onChange={(e) => onUpdateHermes({ baseUrl: e.target.value })}
                    placeholder="Leave blank for 100% standalone mode"
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="set-hermes-timeout" className="block text-[11px] text-slate-400 mb-1">
                    Timeout (s)
                  </label>
                  <input
                    id="set-hermes-timeout"
                    type="number"
                    min={3}
                    max={60}
                    value={settings.hermes.timeoutSeconds}
                    onChange={(e) =>
                      onUpdateHermes({ timeoutSeconds: Math.max(3, Math.min(60, Number(e.target.value) || 10)) })
                    }
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Hermes Status</span>
                  <span className={`font-mono-tabular font-medium ${hermesStatus.connected ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {hermesStatus.status} {hermesStatus.latencyMs > 0 ? `(${hermesStatus.latencyMs}ms)` : ''}
                  </span>
                </div>
                <p className="text-slate-500">{hermesStatus.message}</p>
              </div>
            </div>

            {/* Optional Ollama Local Endpoint */}
            <div className="pt-3 border-t border-slate-800/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-white">Optional Local Ollama Endpoint</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateProviders({ activeProvider: 'ollama' })}
                    className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                      settings.providers.activeProvider === 'ollama'
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.providers.activeProvider === 'ollama' ? 'Active' : 'Use Ollama'}
                  </button>
                  <button
                    type="button"
                    onClick={() => runProviderTest('ollama')}
                    disabled={testingProvider === 'ollama'}
                    className="min-h-[34px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {testingProvider === 'ollama' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Test Ollama</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="set-ollama-url" className="block text-[11px] text-slate-400 mb-1">
                    Ollama Base URL
                  </label>
                  <input
                    id="set-ollama-url"
                    type="url"
                    value={settings.providers.ollamaBaseUrl}
                    onChange={(e) => onUpdateProviders({ ollamaBaseUrl: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="set-ollama-model" className="block text-[11px] text-slate-400 mb-1">
                    Model Name
                  </label>
                  <input
                    id="set-ollama-model"
                    type="text"
                    value={settings.providers.ollamaModel}
                    onChange={(e) => onUpdateProviders({ ollamaModel: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="set-ollama-mode" className="block text-[11px] text-slate-400 mb-1">
                    API Format
                  </label>
                  <select
                    id="set-ollama-mode"
                    value={settings.providers.ollamaApiMode}
                    onChange={(e) =>
                      onUpdateProviders({ ollamaApiMode: e.target.value as 'native' | 'openai-compatible' })
                    }
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                  >
                    <option value="native">Native (/api/chat)</option>
                    <option value="openai-compatible">OpenAI (/v1/chat/completions)</option>
                  </select>
                </div>
              </div>
              {renderTestResult('ollama')}
            </div>

            {onTestArtemis && (
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-400">Verify Built-In In-App Artemis Engine</span>
                <button
                  type="button"
                  onClick={onTestArtemis}
                  className="min-h-[34px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 cursor-pointer"
                >
                  Run In-App Diagnostics
                </button>
              </div>
            )}
          </div>
        </details>
      </section>

      {/* Appearance & Voice */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="kyros-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">Appearance</h2>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Surface Theme</span>
            <div className="inline-flex gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
              {(['cosmic', 'midnight'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: t })}
                  className={`px-2.5 py-1 rounded-md capitalize cursor-pointer ${
                    settings.theme === t ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-2 border-t border-slate-800/80">
            <span>Reduce Motion Animations</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
              className="accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-2 border-t border-slate-800/80">
            <span>Desktop Right Activity Panel</span>
            <input
              type="checkbox"
              checked={settings.showRightActivityPanel}
              onChange={(e) => onUpdateSettings({ showRightActivityPanel: e.target.checked })}
              className="accent-cyan-400"
            />
          </label>
        </div>

        <div className="kyros-panel rounded-2xl p-5 space-y-3" data-testid="settings-voice-section">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-white">
              Voice, Whisper STT &amp; TTS Engine
            </h2>
            <div className="flex items-center gap-2">
              {onRefreshTtsStatus && (
                <button
                  type="button"
                  onClick={onRefreshTtsStatus}
                  aria-label="Refresh TTS server status"
                  className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-cyan-400/50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Check TTS</span>
                </button>
              )}
              {onTestVoice && (
                <button
                  type="button"
                  data-testid="test-voice-btn"
                  onClick={onTestVoice}
                  className="min-h-[30px] px-3 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Test Voice</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="set-stt-provider" className="block text-[11px] text-slate-400 mb-1">
                STT Voice Recognition Engine
              </label>
              <select
                id="set-stt-provider"
                data-testid="set-stt-provider"
                value={settings.voice.sttProvider || 'whisper-base'}
                onChange={(e) => onUpdateVoice({ sttProvider: e.target.value as SttProviderId })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              >
                <option value="whisper-base">Whisper Base (On-Device · Multilingual q8)</option>
                <option value="browser">Browser Web Speech API (Legacy)</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-tts-provider" className="block text-[11px] text-slate-400 mb-1">
                TTS Voice Provider
              </label>
              <select
                id="set-tts-provider"
                data-testid="set-tts-provider"
                value={settings.voice.ttsProvider || 'elevenlabs'}
                onChange={(e) => onUpdateVoice({ ttsProvider: e.target.value as TtsProviderId })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              >
                <option value="elevenlabs">ElevenLabs (Primary · Flash v2.5)</option>
                <option value="gemini">Gemini TTS (Secondary · Flash Lite TTS)</option>
                <option value="device">Device Web Speech (Offline Fallback)</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-voice-lang" className="block text-[11px] text-slate-400 mb-1">
                Recognition &amp; Speech Language
              </label>
              <select
                id="set-voice-lang"
                value={settings.voice.language}
                onChange={(e) =>
                  onUpdateVoice({ language: e.target.value as AppSettings['voice']['language'] })
                }
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              >
                <option value="en-IN">English / Hinglish (en-IN)</option>
                <option value="en-US">English (en-US)</option>
                <option value="hi-IN">Hindi (hi-IN)</option>
              </select>
            </div>
          </div>

          {(settings.voice.sttProvider || 'whisper-base') === 'whisper-base' && (
            <div className="rounded-xl bg-slate-950/70 border border-cyan-500/20 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white flex items-center gap-2">
                    <span>Whisper Base STT Model</span>
                    <span
                      data-testid="whisper-status-badge"
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono-tabular uppercase border ${
                        whisperStatus?.state === 'ready'
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : whisperStatus?.state === 'loading' || whisperStatus?.state === 'transcribing'
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                            : whisperStatus?.state === 'error'
                              ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                              : 'bg-cyan-500/10 border-cyan-400/30 text-cyan-200'
                      }`}
                    >
                      {whisperStatus?.state || 'idle'}
                      {whisperStatus?.backend ? ` · ${whisperStatus.backend}` : ''}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono-tabular truncate mt-0.5">
                    {settings.voice.whisperModelId || 'onnx-community/whisper-base'} ·{' '}
                    {whisperStatus?.message || 'Loads quantized q8 weights on demand or preload'}
                  </div>
                </div>
                {onPreloadWhisper && (
                  <button
                    type="button"
                    data-testid="preload-whisper-btn"
                    onClick={onPreloadWhisper}
                    disabled={whisperStatus?.state === 'loading' || whisperStatus?.state === 'transcribing'}
                    className="min-h-[32px] px-3 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {whisperStatus?.state === 'loading' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {whisperStatus?.state === 'ready' ? 'Whisper Ready' : 'Preload Whisper Base'}
                    </span>
                  </button>
                )}
              </div>
              {whisperStatus?.state === 'loading' && (
                <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-200"
                    style={{ width: `${Math.max(8, whisperStatus.progress)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {(settings.voice.ttsProvider || 'elevenlabs') === 'elevenlabs' && (
            <div className="space-y-2 pt-1">
              <div>
                <label htmlFor="set-el-preset" className="block text-[11px] text-slate-400 mb-1">
                  ElevenLabs Voice Preset
                </label>
                <select
                  id="set-el-preset"
                  value={
                    ELEVENLABS_VOICE_PRESETS.some((v) => v.id === settings.voice.elevenLabsVoiceId)
                      ? settings.voice.elevenLabsVoiceId
                      : 'custom'
                  }
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      onUpdateVoice({ elevenLabsVoiceId: e.target.value });
                    }
                  }}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                >
                  {ELEVENLABS_VOICE_PRESETS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                  <option value="custom">Custom ElevenLabs Voice ID</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-el-voice-id" className="block text-[11px] text-slate-400 mb-1">
                  ElevenLabs Voice ID
                </label>
                <input
                  id="set-el-voice-id"
                  type="text"
                  value={settings.voice.elevenLabsVoiceId || 'JBFqnCBsd6RMkjVDRZzb'}
                  onChange={(e) => onUpdateVoice({ elevenLabsVoiceId: e.target.value.trim() })}
                  placeholder="JBFqnCBsd6RMkjVDRZzb"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-xs text-white font-mono-tabular"
                />
              </div>
            </div>
          )}

          {(settings.voice.ttsProvider || 'elevenlabs') === 'gemini' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <label htmlFor="set-gemini-tts-voice" className="block text-[11px] text-slate-400 mb-1">
                  Gemini Prebuilt Voice
                </label>
                <select
                  id="set-gemini-tts-voice"
                  value={settings.voice.geminiTtsVoice || 'Kore'}
                  onChange={(e) =>
                    onUpdateVoice({ geminiTtsVoice: e.target.value as GeminiTtsVoiceName })
                  }
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                >
                  {GEMINI_TTS_VOICE_LIST.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="set-gemini-tts-model" className="block text-[11px] text-slate-400 mb-1">
                  Gemini TTS Model
                </label>
                <select
                  id="set-gemini-tts-model"
                  value={settings.voice.geminiTtsModel || 'gemini-3.8-flash-lite-tts'}
                  onChange={(e) => onUpdateVoice({ geminiTtsModel: e.target.value })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
                >
                  <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts (Fast)</option>
                  <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts (Expressive)</option>
                </select>
              </div>
            </div>
          )}

          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-2 border-t border-slate-800/80">
            <span>Auto-Speak Assistant Responses (TTS)</span>
            <input
              type="checkbox"
              checked={settings.voice.ttsEnabled}
              onChange={(e) => onUpdateVoice({ ttsEnabled: e.target.checked })}
              className="accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
            <span>Auto-Fallback to Device Voice if Cloud TTS Unavailable</span>
            <input
              type="checkbox"
              checked={settings.voice.ttsFallbackToDevice !== false}
              onChange={(e) => onUpdateVoice({ ttsFallbackToDevice: e.target.checked })}
              className="accent-cyan-400"
            />
          </label>
          <div className="pt-2 border-t border-slate-800/80">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Speaking Speed</span>
              <span className="font-mono-tabular text-cyan-300">{settings.voice.speechRate.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              aria-label="Speaking Speed"
              min={0.7}
              max={1.5}
              step={0.1}
              value={settings.voice.speechRate}
              onChange={(e) => onUpdateVoice({ speechRate: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div
            data-testid="tts-connection-status"
            className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-3 text-[11px] space-y-1"
          >
            <div className="flex items-center justify-between text-slate-300">
              <span>Cloud TTS Availability</span>
              <span className="font-mono-tabular text-cyan-300">
                EL: {ttsStatus?.elevenlabs.configured ? 'Configured' : 'Server Secret Missing'} · Gemini:{' '}
                {ttsStatus?.gemini.configured || Boolean(apiKeys.gemini) ? 'Ready' : 'Key Missing'}
              </span>
            </div>
            {ttsPlaybackStatus && (
              <div
                className={
                  ttsPlaybackStatus.state === 'error'
                    ? 'text-rose-300'
                    : ttsPlaybackStatus.state === 'fallback'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }
              >
                Playback ({ttsPlaybackStatus.provider}): {ttsPlaybackStatus.message}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Security & Backup/Restore */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <Shield className="w-4 h-4 text-cyan-400" />
          <h2 className="font-display text-base font-semibold">Security, Backup & Restore</h2>
        </div>
        <p className="text-xs text-slate-400">
          All chats, memory, study data, and API keys persist locally on-device. Safe actions run smoothly without popups; destructive workspace resets require T2 approval; T3 privileged shell commands are permanently blocked.
        </p>

        {backupMessage && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              backupMessage.kind === 'ok'
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
            }`}
          >
            {backupMessage.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[40px] px-4 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Full Backup (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restore from Backup</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Restore KYROS backup JSON"
          />

          <button
            type="button"
            onClick={onRequestResetWorkspace}
            className="min-h-[40px] px-4 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs font-medium text-rose-200 hover:bg-rose-500/20 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Workspace (T2 Approval)</span>
          </button>
        </div>
      </section>
    </div>
  );
};
