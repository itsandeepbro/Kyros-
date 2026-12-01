/**
 * KYROS Android Native TTS Capacitor Bridge
 *
 * Interfaces cleanly with KyrosNativeTtsPlugin.java when running inside the
 * Android Capacitor shell, and truthfully reports `supported: false` /
 * `offlineAvailable: false` in web browsers (never fabricates Android readiness).
 */

export interface AndroidNativeVoiceInfo {
  name: string;
  locale: string;
  quality: number;
  latency: number;
  networkRequired: boolean;
  offlineAvailable: boolean;
}

export interface AndroidNativeTtsAvailability {
  supported: boolean;
  initialized: boolean;
  offlineAvailable: boolean;
  offlineVoiceCount: number;
  totalVoiceCount: number;
  installedLanguages: string[];
  enginePackage: string;
  message: string;
}

export interface AndroidNativeTtsPlugin {
  checkAvailability(): Promise<AndroidNativeTtsAvailability>;
  getVoices(): Promise<{ voices: AndroidNativeVoiceInfo[]; initialized: boolean }>;
  speak(options: {
    text: string;
    language: string;
    voiceName?: string;
    preferOffline?: boolean;
    rate?: number;
    pitch?: number;
    volume?: number;
    utteranceId?: string;
  }): Promise<{ ok: boolean; utteranceId: string; voiceName?: string; offlineVoice?: boolean }>;
  stop(): Promise<{ ok: boolean }>;
  pause(): Promise<{ ok: boolean; nativeMidUtterancePauseSupported: boolean; pausedViaQueue: boolean }>;
  addListener?(
    eventName: 'ttsStart' | 'ttsDone' | 'ttsError',
    listenerFunc: (event: { utteranceId?: string; error?: string; interrupted?: boolean }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

let injectedPluginForTests: AndroidNativeTtsPlugin | null = null;

export function setAndroidNativeTtsPluginForTesting(plugin: AndroidNativeTtsPlugin | null): void {
  injectedPluginForTests = plugin;
}

export function getAndroidNativeTtsPlugin(): AndroidNativeTtsPlugin | null {
  if (injectedPluginForTests) return injectedPluginForTests;
  if (typeof window === 'undefined') return null;
  const cap = (
    window as Window & {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: Record<string, unknown>;
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const plugin = cap.Plugins?.KyrosNativeTts as AndroidNativeTtsPlugin | undefined;
  return plugin || null;
}

export async function checkAndroidNativeTtsAvailability(): Promise<AndroidNativeTtsAvailability> {
  const plugin = getAndroidNativeTtsPlugin();
  if (!plugin) {
    return {
      supported: false,
      initialized: false,
      offlineAvailable: false,
      offlineVoiceCount: 0,
      totalVoiceCount: 0,
      installedLanguages: [],
      enginePackage: '',
      message: 'Android Native TTS is only available inside the KYROS Android APK runtime.',
    };
  }
  try {
    const res = await plugin.checkAvailability();
    return {
      supported: Boolean(res?.supported),
      initialized: Boolean(res?.initialized),
      offlineAvailable: Boolean(res?.offlineAvailable && (res?.offlineVoiceCount ?? 0) > 0),
      offlineVoiceCount: Number(res?.offlineVoiceCount || 0),
      totalVoiceCount: Number(res?.totalVoiceCount || 0),
      installedLanguages: Array.isArray(res?.installedLanguages) ? res.installedLanguages : [],
      enginePackage: String(res?.enginePackage || ''),
      message: String(res?.message || ''),
    };
  } catch (err) {
    return {
      supported: true,
      initialized: false,
      offlineAvailable: false,
      offlineVoiceCount: 0,
      totalVoiceCount: 0,
      installedLanguages: [],
      enginePackage: '',
      message: err instanceof Error ? err.message : 'Android Native TTS availability check failed.',
    };
  }
}

export async function listAndroidNativeTtsVoices(): Promise<AndroidNativeVoiceInfo[]> {
  const plugin = getAndroidNativeTtsPlugin();
  if (!plugin) return [];
  try {
    const res = await plugin.getVoices();
    return Array.isArray(res?.voices) ? res.voices : [];
  } catch {
    return [];
  }
}
