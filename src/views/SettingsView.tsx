import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shield,
  Upload,
  XCircle,
} from 'lucide-react';
import { MoreSubHeader } from './MoreHubViews';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  testProviderCompletion,
  type ProviderEnvStatus,
  type ProviderTestResult,
} from '../core/aiClient';
import type {
  AIProviderId,
  AppSettings,
  HermesStatus,
  StudyProfile,
} from '../types/kyros';

interface SettingsViewProps {
  settings: AppSettings;
  studyProfile: StudyProfile;
  envStatus: ProviderEnvStatus | null;
  hermesStatus: HermesStatus;
  accessibilityEnabled?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateProviders: (patch: Partial<AppSettings['providers']>) => void;
  onUpdateHermes: (patch: Partial<AppSettings['hermes']>) => void;
  onUpdateNeedle3?: (patch: Partial<AppSettings['needle3']>) => void;
  onUpdateArtemis?: (patch: Partial<AppSettings['artemis']>) => void;
  onUpdateVoice: (patch: Partial<AppSettings['voice']>) => void;
  onUpdateStudyProfile: (patch: Partial<StudyProfile>) => void;
  onTestHermes: () => void;
  onTestArtemis?: () => void;
  onRequestAccessibility?: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onRequestResetWorkspace: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  studyProfile,
  envStatus,
  hermesStatus,
  accessibilityEnabled = false,
  onUpdateSettings,
  onUpdateProviders,
  onUpdateHermes,
  onUpdateNeedle3,
  onUpdateArtemis,
  onUpdateVoice,
  onUpdateStudyProfile,
  onTestHermes,
  onTestArtemis,
  onRequestAccessibility,
  onExportBackup,
  onImportBackup,
  onRequestResetWorkspace,
  onBack,
}) => {
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<Partial<Record<AIProviderId, ProviderTestResult>>>({});
  const [backupMessage, setBackupMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const runProviderTest = async (provider: AIProviderId) => {
    setTestingProvider(provider);
    try {
      const result = await testProviderCompletion(provider, settings.providers);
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
        title="Settings & Diagnostics"
        subtitle="AI providers, Hermes bridge, voice, appearance, security, and local backup"
        onBack={onBack}
      />

      {/* Installable Progressive Web App (PWA) */}
      <section className="kyros-panel rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-white">App Installation (PWA)</h2>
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

      {/* AI Providers (Real Chat Completion Tests; Zero Client API Keys) */}
      <section className="kyros-panel rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-white">AI Providers</h2>
            <p className="text-xs text-slate-400">
              API secrets stay strictly server-side. Connection tests verify actual chat completions, not model lists.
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
              <h3 className="text-sm font-semibold text-white">Google Gemini (Server-Side SDK)</h3>
              <p className="text-xs text-slate-400">
                {envStatus?.gemini.authSource || 'Managed via server Secrets environment'}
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

        {/* Ollama Local Models */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Ollama Local Models</h3>
              <p className="text-xs text-slate-400">
                Supports Native (/api/chat) and OpenAI-compatible (/v1/chat/completions) local endpoints.
              </p>
            </div>
            <button
              type="button"
              onClick={() => runProviderTest('ollama')}
              disabled={testingProvider === 'ollama'}
              className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {testingProvider === 'ollama' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Test Chat Completion</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-ollama-url" className="block text-[11px] text-slate-400 mb-1">
                Base URL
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

        {/* OpenAI-Compatible */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">OpenAI-Compatible Provider</h3>
              <p className="text-xs text-slate-400">
                {envStatus?.openai.authSource || 'Configure OPENAI_API_KEY in server environment Secrets'}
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

      {/* Hermes External Bridge Integration */}
      <section className="kyros-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Hermes Agent Integration</h2>
            <p className="text-xs text-slate-400">
              Optional non-destructive adapter for an existing external Hermes service. KYROS remains fully useful offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onTestHermes}
            className="min-h-[38px] px-4 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Discover Capabilities</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="set-hermes-url" className="block text-[11px] text-slate-400 mb-1">
              Hermes Bridge URL (e.g. http://127.0.0.1:8787)
            </label>
            <input
              id="set-hermes-url"
              type="url"
              value={settings.hermes.baseUrl}
              onChange={(e) => onUpdateHermes({ baseUrl: e.target.value })}
              placeholder="Leave blank if Hermes is not running locally"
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

        <div className="rounded-xl bg-slate-950/75 border border-slate-800/90 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Connection Status</span>
            <span className={`font-mono-tabular font-medium ${hermesStatus.connected ? 'text-emerald-300' : 'text-slate-300'}`}>
              {hermesStatus.status} {hermesStatus.latencyMs > 0 ? `(${hermesStatus.latencyMs}ms)` : ''}
            </span>
          </div>
          <p className="text-slate-400">{hermesStatus.message}</p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-800/80 font-mono-tabular text-[11px]">
            {Object.entries(hermesStatus.capabilities).map(([cap, ok]) => (
              <div key={cap} className={ok ? 'text-emerald-300' : 'text-slate-500'}>
                {cap}: {ok ? 'yes' : 'no'}
              </div>
            ))}
          </div>
        </div>

        {/* Compact Bridge & Android Accessibility Controls (Cactus Needle 3 <-> Artemis) */}
        <div className="pt-4 border-t border-slate-800/80 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-needle3-url" className="block text-[11px] text-slate-400 mb-1">
                Cactus Needle 3 URL
              </label>
              <input
                id="set-needle3-url"
                type="url"
                value={settings.needle3?.baseUrl || 'http://127.0.0.1:8081'}
                onChange={(e) => onUpdateNeedle3?.({ baseUrl: e.target.value })}
                placeholder="http://127.0.0.1:8081"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="set-artemis-url" className="block text-[11px] text-slate-400 mb-1">
                Artemis Endpoint
              </label>
              <input
                id="set-artemis-url"
                type="url"
                value={settings.artemis?.baseUrl || ''}
                onChange={(e) => onUpdateArtemis?.({ baseUrl: e.target.value })}
                placeholder="http://127.0.0.1:8788"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="set-artemis-token" className="block text-[11px] text-slate-400 mb-1">
                Artemis Token
              </label>
              <input
                id="set-artemis-token"
                type="password"
                value={settings.artemis?.token || ''}
                onChange={(e) => onUpdateArtemis?.({ token: e.target.value })}
                placeholder="Optional Bearer token"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.needle3?.enabled ?? true}
                  onChange={(e) => onUpdateNeedle3?.({ enabled: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>Needle 3 Local Router</span>
              </label>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                Accessibility: {accessibilityEnabled ? 'Active' : 'Permission Required'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onTestArtemis && (
                <button
                  type="button"
                  onClick={onTestArtemis}
                  className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 cursor-pointer"
                >
                  Test Artemis
                </button>
              )}
              <button
                type="button"
                data-testid="settings-enable-accessibility"
                onClick={onRequestAccessibility}
                className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              >
                {accessibilityEnabled ? 'Accessibility Service Active' : 'Enable Accessibility Service'}
              </button>
            </div>
          </div>
        </div>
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

        <div className="kyros-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">Voice Settings</h2>
          <div>
            <label htmlFor="set-voice-lang" className="block text-[11px] text-slate-400 mb-1">
              Recognition & Speech Language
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
          <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-2 border-t border-slate-800/80">
            <span>Auto-Speak Assistant Responses (TTS)</span>
            <input
              type="checkbox"
              checked={settings.voice.ttsEnabled}
              onChange={(e) => onUpdateVoice({ ttsEnabled: e.target.checked })}
              className="accent-cyan-400"
            />
          </label>
          <div className="pt-2 border-t border-slate-800/80">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Speech Rate</span>
              <span className="font-mono-tabular text-cyan-300">{settings.voice.speechRate.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.1}
              value={settings.voice.speechRate}
              onChange={(e) => onUpdateVoice({ speechRate: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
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
          Risk levels enforced: T0 Read-only · T1 Reversible · T2 Explicit approval required · T3 Privileged shell permanently blocked.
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
