import type { RiskLevel } from '../types/kyros';

export type CapabilityAvailability =
  | 'Available'
  | 'Permission required'
  | 'Unsupported'
  | 'Connection unavailable';

export interface DeviceCapabilityItem {
  id: string;
  name: string;
  description: string;
  availability: CapabilityAvailability;
  riskLevel: RiskLevel;
  scope: 'Browser API' | 'Android / Termux Bridge';
  detail: string;
}

export interface BrowserTelemetrySnapshot {
  online: boolean;
  storageUsedBytes: number | null;
  storageQuotaBytes: number | null;
  storagePercent: number | null;
  batteryLevelPercent: number | null;
  batteryCharging: boolean | null;
  networkEffectiveType: string | null;
  networkDownlinkMbps: number | null;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
}

export async function readBrowserTelemetry(): Promise<BrowserTelemetrySnapshot> {
  const snapshot: BrowserTelemetrySnapshot = {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    storageUsedBytes: null,
    storageQuotaBytes: null,
    storagePercent: null,
    batteryLevelPercent: null,
    batteryCharging: null,
    networkEffectiveType: null,
    networkDownlinkMbps: null,
  };

  if (typeof navigator === 'undefined') return snapshot;

  // Real browser storage quota estimate
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number' && typeof est.quota === 'number' && est.quota > 0) {
        snapshot.storageUsedBytes = est.usage;
        snapshot.storageQuotaBytes = est.quota;
        snapshot.storagePercent = Math.min(100, Math.max(0, Number(((est.usage / est.quota) * 100).toFixed(1))));
      }
    }
  } catch {
    // leave null if restricted
  }

  // Real battery status if supported by Chromium/Android WebView
  try {
    const navWithBattery = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof navWithBattery.getBattery === 'function') {
      const battery = await navWithBattery.getBattery();
      if (battery && typeof battery.level === 'number') {
        snapshot.batteryLevelPercent = Math.round(battery.level * 100);
        snapshot.batteryCharging = Boolean(battery.charging);
      }
    }
  } catch {
    // leave null if unsupported
  }

  // Real Network Information API if supported
  try {
    const navWithConn = navigator as Navigator & {
      connection?: { effectiveType?: string; downlink?: number };
    };
    if (navWithConn.connection) {
      snapshot.networkEffectiveType = navWithConn.connection.effectiveType || null;
      snapshot.networkDownlinkMbps =
        typeof navWithConn.connection.downlink === 'number' ? navWithConn.connection.downlink : null;
    }
  } catch {
    // leave null
  }

  return snapshot;
}

export function inspectDeviceCapabilities(bridgeConnected: boolean): DeviceCapabilityItem[] {
  const hasSpeechRec =
    typeof window !== 'undefined' &&
    Boolean(
      (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
        (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
    );

  const hasMicCapture =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const hasSpeechSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const hasClipboard = typeof navigator !== 'undefined' && Boolean(navigator.clipboard);
  const hasNotifications = typeof window !== 'undefined' && 'Notification' in window;
  const notifPermission = hasNotifications ? Notification.permission : 'denied';
  const hasStorageApi = typeof navigator !== 'undefined' && Boolean(navigator.storage?.estimate);

  return [
    {
      id: 'cap-web-links',
      name: 'Allowlisted App & Deep Links',
      description: 'Launch verified learning portals and web applications via safe navigation.',
      availability: 'Available',
      riskLevel: 'T1',
      scope: 'Browser API',
      detail: 'Allowlisted URLs only; arbitrary schemes blocked.',
    },
    {
      id: 'cap-storage',
      name: 'Workspace Storage Report',
      description: 'Inspect real browser IndexedDB quota and saved workspace files.',
      availability: hasStorageApi ? 'Available' : 'Unsupported',
      riskLevel: 'T0',
      scope: 'Browser API',
      detail: hasStorageApi ? 'Backed by StorageManager API.' : 'Browser does not expose StorageManager.',
    },
    {
      id: 'cap-voice-in',
      name: 'Voice Input (Web Speech)',
      description: 'Push-to-talk & optional wake-word recognition via browser Web Speech API.',
      availability: hasSpeechRec ? 'Available' : 'Unsupported',
      riskLevel: 'T1',
      scope: 'Browser API',
      detail: hasSpeechRec
        ? 'Web Speech API available (push-to-talk & wake word).'
        : hasMicCapture
          ? 'Microphone hardware detected; Web Speech API unavailable in this runtime. Text input remains available.'
          : 'Voice recognition is not exposed in this runtime. Text input remains available.',
    },
    {
      id: 'cap-tts',
      name: 'Text-to-Speech Output',
      description: 'Cloud ElevenLabs/Gemini TTS, built-in Open-Source Offline TTS (SAM), and device voice.',
      availability: 'Available',
      riskLevel: 'T0',
      scope: 'Browser API',
      detail: hasSpeechSynth
        ? 'Open-Source Offline TTS + Browser SpeechSynthesis ready.'
        : 'Open-Source Offline TTS (SAM WAV) active.',
    },
    {
      id: 'cap-clipboard',
      name: 'Clipboard Copy & Paste',
      description: 'Copy AI responses, code blocks, and study summaries safely.',
      availability: hasClipboard ? 'Available' : 'Unsupported',
      riskLevel: 'T1',
      scope: 'Browser API',
      detail: hasClipboard ? 'Async Clipboard API ready on user gesture.' : 'Clipboard API unavailable.',
    },
    {
      id: 'cap-notifications',
      name: 'Study & Focus Reminders',
      description: 'System notifications for study blocks and due revisions.',
      availability: !hasNotifications
        ? 'Unsupported'
        : notifPermission === 'granted'
          ? 'Available'
          : 'Permission required',
      riskLevel: 'T1',
      scope: 'Browser API',
      detail: !hasNotifications
        ? 'Notifications API unsupported.'
        : notifPermission === 'granted'
          ? 'Browser notification permission granted.'
          : `Current permission state: ${notifPermission}.`,
    },
    {
      id: 'cap-phone-files',
      name: 'Android Device Storage Access',
      description: 'Browse and organize native Android directories outside the browser sandbox.',
      availability: bridgeConnected ? 'Permission required' : 'Connection unavailable',
      riskLevel: 'T2',
      scope: 'Android / Termux Bridge',
      detail: 'Requires a separately installed Android native bridge or Termux service with scoped directory permissions.',
    },
    {
      id: 'cap-android-apps',
      name: 'Native Android App Intents',
      description: 'Launch installed Android packages directly via Android Intent bridge.',
      availability: bridgeConnected ? 'Permission required' : 'Connection unavailable',
      riskLevel: 'T2',
      scope: 'Android / Termux Bridge',
      detail: 'Browser/PWA cannot enumerate or launch arbitrary Android packages without a native bridge.',
    },
    {
      id: 'cap-privileged-shell',
      name: 'Privileged Shell / System Control',
      description: 'Unrestricted device shell execution or destructive OS operations.',
      availability: 'Unsupported',
      riskLevel: 'T3',
      scope: 'Android / Termux Bridge',
      detail: 'Permanently blocked under T3 safety policy. Arbitrary AI shell execution is never permitted.',
    },
  ];
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
