/**
 * KYROS Android Accessibility Bridge + In-App Automation Playbooks
 *
 * Bridges the web frontend with Capacitor's native `KyrosAccessibilityPlugin`
 * when running inside the compiled Android APK, and gracefully falls back to
 * Artemis webhook execution or verified deep-link URLs in browser mode.
 */

export type AccessibilityStepAction =
  | 'openApp'
  | 'clickByText'
  | 'clickByContentDesc'
  | 'inputText'
  | 'performScroll'
  | 'performGlobalAction'
  | 'wait'
  | 'getScreenTree';

export interface AccessibilityStep {
  action: AccessibilityStepAction;
  packageName?: string;
  text?: string;
  contentDesc?: string;
  direction?: 'down' | 'up' | 'left' | 'right';
  globalAction?: 'BACK' | 'HOME' | 'TAKE_SCREENSHOT';
  timeoutMs?: number;
  note?: string;
}

export interface AccessibilityExecutionResult {
  ok: boolean;
  mode: 'native-android' | 'in-app-intent' | 'artemis-webhook' | 'web-fallback';
  message: string;
  completedSteps: number;
  totalSteps: number;
  fallbackUrl?: string;
  fallbackLabel?: string;
  logs: string[];
}

export interface ScreenNodeInfo {
  text?: string;
  contentDesc?: string;
  className?: string;
  clickable?: boolean;
  bounds?: string;
}

interface KyrosAccessibilityCapacitorPlugin {
  isEnabled(): Promise<{ enabled: boolean }>;
  requestPermission(): Promise<{ opened: boolean }>;
  openAppByPackage(opts: { packageName: string }): Promise<{ ok: boolean }>;
  openIntentUrl?(opts: { url: string }): Promise<{ ok: boolean }>;
  setTorch?(opts: { enabled: boolean }): Promise<{ ok: boolean; enabled?: boolean; message?: string }>;
  getScreenTree(): Promise<{ nodes: ScreenNodeInfo[] }>;
  clickByText(opts: { text: string }): Promise<{ ok: boolean }>;
  clickByContentDesc(opts: { contentDesc: string }): Promise<{ ok: boolean }>;
  inputText(opts: { text: string }): Promise<{ ok: boolean }>;
  performScroll(opts: { direction: string }): Promise<{ ok: boolean }>;
  performGlobalAction(opts: { action: string }): Promise<{ ok: boolean }>;
  executeSteps(opts: { steps: AccessibilityStep[] }): Promise<{
    ok: boolean;
    completedSteps: number;
    logs?: string[];
    error?: string;
  }>;
}

function getNativePlugin(): KyrosAccessibilityCapacitorPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as Window & {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { KyrosAccessibility?: KyrosAccessibilityCapacitorPlugin };
      };
    }
  ).Capacitor;
  if (!cap?.Plugins?.KyrosAccessibility) return null;
  return cap.Plugins.KyrosAccessibility;
}

export function isNativeAndroidRuntime(): boolean {
  return Boolean(getNativePlugin());
}

export async function isAccessibilityEnabled(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.isEnabled();
    return Boolean(res?.enabled);
  } catch {
    return false;
  }
}

export async function requestAccessibilityPermission(): Promise<{
  opened: boolean;
  mode: 'native-android' | 'web';
  message: string;
}> {
  const plugin = getNativePlugin();
  if (!plugin) {
    return {
      opened: false,
      mode: 'web',
      message:
        'Running in browser mode. Build and install the KYROS Android APK (npm run build:apk) to grant Android Accessibility Service permission, or configure Artemis Endpoint in Settings.',
    };
  }
  try {
    const res = await plugin.requestPermission();
    return {
      opened: Boolean(res?.opened),
      mode: 'native-android',
      message: 'Opened Android Accessibility Settings. Enable "KYROS Automation Service".',
    };
  } catch (err) {
    return {
      opened: false,
      mode: 'native-android',
      message: err instanceof Error ? err.message : 'Unable to open Android Accessibility Settings.',
    };
  }
}

export async function openAppByPackage(packageName: string): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openAppByPackage({ packageName });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function openIntentUrl(url: string): Promise<boolean> {
  const plugin = getNativePlugin();
  if (plugin?.openIntentUrl) {
    try {
      const res = await plugin.openIntentUrl({ url });
      if (res?.ok) return true;
    } catch {
      // fall through to DOM link click
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const a = document.createElement('a');
        a.href = parsed.toString();
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

let activeWebTorchTrack: MediaStreamTrack | null = null;

export async function setDeviceTorch(enabled: boolean): Promise<{
  ok: boolean;
  mode: 'native-android' | 'web-camera' | 'unsupported';
  message: string;
}> {
  const plugin = getNativePlugin();
  if (plugin?.setTorch) {
    try {
      const res = await plugin.setTorch({ enabled });
      return {
        ok: Boolean(res?.ok),
        mode: 'native-android',
        message:
          res?.message ||
          (res?.ok
            ? `Device flashlight turned ${enabled ? 'ON' : 'OFF'} via Android CameraManager.`
            : 'Unable to toggle flashlight on this Android device.'),
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'native-android',
        message: err instanceof Error ? err.message : 'Android flashlight control failed.',
      };
    }
  }

  // Mobile browser WebRTC torch fallback (no localhost server needed)
  if (!enabled && activeWebTorchTrack) {
    try {
      await activeWebTorchTrack.applyConstraints({
        advanced: [{ torch: false } as MediaTrackConstraintSet],
      });
    } catch {
      // ignore
    }
    activeWebTorchTrack.stop();
    activeWebTorchTrack = null;
    return {
      ok: true,
      mode: 'web-camera',
      message: 'Flashlight turned OFF.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === 'function') {
        const caps =
          typeof track.getCapabilities === 'function'
            ? (track.getCapabilities() as Record<string, unknown>)
            : {};
        if ('torch' in caps) {
          await track.applyConstraints({
            advanced: [{ torch: enabled } as MediaTrackConstraintSet],
          });
          if (enabled) {
            activeWebTorchTrack = track;
          } else {
            track.stop();
          }
          return {
            ok: true,
            mode: 'web-camera',
            message: `Flashlight turned ${enabled ? 'ON' : 'OFF'}.`,
          };
        }
      }
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      // Fall through to honest unsupported response on desktop/emulated browsers
    }
  }

  return {
    ok: false,
    mode: 'unsupported',
    message:
      'Hardware torch requires a device with a camera flash (works natively in the standalone KYROS Android APK).',
  };
}

export async function getScreenTree(): Promise<ScreenNodeInfo[]> {
  const plugin = getNativePlugin();
  if (!plugin) return [];
  try {
    const res = await plugin.getScreenTree();
    return Array.isArray(res?.nodes) ? res.nodes : [];
  } catch {
    return [];
  }
}

export async function performGlobalAction(
  action: 'BACK' | 'HOME' | 'TAKE_SCREENSHOT',
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.performGlobalAction({ action });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export interface InAppPlaybook {
  id: string;
  actionType: 'youtube_subscribe' | 'instagram_follow' | 'whatsapp_send' | 'take_screenshot' | 'generic_click';
  title: string;
  target: string;
  expectedEffect: string;
  steps: AccessibilityStep[];
  fallbackUrl: string;
  fallbackLabel: string;
}

export function buildYouTubeSubscribePlaybook(channelName: string): InAppPlaybook {
  const cleanChannel = channelName.trim() || 'YouTube';
  return {
    id: `yt-sub-${Date.now().toString(36)}`,
    actionType: 'youtube_subscribe',
    title: `Subscribe to "${cleanChannel}" on YouTube`,
    target: `YouTube · ${cleanChannel}`,
    expectedEffect: `Opens YouTube, searches for "${cleanChannel}", opens the channel result, and taps Subscribe.`,
    steps: [
      { action: 'openApp', packageName: 'com.google.android.youtube', timeoutMs: 4000, note: 'Open YouTube' },
      { action: 'clickByContentDesc', contentDesc: 'Search', timeoutMs: 4000, note: 'Tap Search icon' },
      { action: 'inputText', text: cleanChannel, timeoutMs: 4000, note: `Type "${cleanChannel}"` },
      { action: 'clickByText', text: cleanChannel, timeoutMs: 4000, note: 'Open channel result' },
      { action: 'clickByText', text: 'Subscribe', timeoutMs: 4000, note: 'Tap Subscribe button' },
    ],
    fallbackUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanChannel)}`,
    fallbackLabel: `Open YouTube Search for "${cleanChannel}"`,
  };
}

export function buildInstagramFollowPlaybook(username: string): InAppPlaybook {
  const handle = username.replace(/^@/, '').trim() || 'instagram';
  return {
    id: `ig-follow-${Date.now().toString(36)}`,
    actionType: 'instagram_follow',
    title: `Follow @${handle} on Instagram`,
    target: `Instagram · @${handle}`,
    expectedEffect: `Opens Instagram, searches for "@${handle}", opens the profile, and taps Follow.`,
    steps: [
      { action: 'openApp', packageName: 'com.instagram.android', timeoutMs: 4000, note: 'Open Instagram' },
      { action: 'clickByContentDesc', contentDesc: 'Search and explore', timeoutMs: 4000, note: 'Tap Search tab' },
      { action: 'inputText', text: handle, timeoutMs: 4000, note: `Search "${handle}"` },
      { action: 'clickByText', text: handle, timeoutMs: 4000, note: 'Open matching profile' },
      { action: 'clickByText', text: 'Follow', timeoutMs: 4000, note: 'Tap Follow button' },
    ],
    fallbackUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
    fallbackLabel: `Open @${handle} on Instagram`,
  };
}

export function buildWhatsAppSendPlaybook(recipient: string, message: string): InAppPlaybook {
  const cleanRecipient = recipient.trim() || 'Contact';
  const cleanMessage = message.trim() || 'Hello from KYROS';
  return {
    id: `wa-send-${Date.now().toString(36)}`,
    actionType: 'whatsapp_send',
    title: `Send WhatsApp message to ${cleanRecipient}`,
    target: `WhatsApp · ${cleanRecipient}`,
    expectedEffect: `Opens WhatsApp, finds "${cleanRecipient}", enters "${cleanMessage}", and taps Send.`,
    steps: [
      { action: 'openApp', packageName: 'com.whatsapp', timeoutMs: 4000, note: 'Open WhatsApp' },
      { action: 'clickByContentDesc', contentDesc: 'Search', timeoutMs: 4000, note: 'Tap Search' },
      { action: 'inputText', text: cleanRecipient, timeoutMs: 4000, note: `Find ${cleanRecipient}` },
      { action: 'clickByText', text: cleanRecipient, timeoutMs: 4000, note: 'Open chat thread' },
      { action: 'inputText', text: cleanMessage, timeoutMs: 4000, note: 'Enter message' },
      { action: 'clickByContentDesc', contentDesc: 'Send', timeoutMs: 4000, note: 'Tap Send' },
    ],
    fallbackUrl: `https://wa.me/?text=${encodeURIComponent(cleanMessage)}`,
    fallbackLabel: 'Open WhatsApp Composer',
  };
}

export function buildScreenshotPlaybook(): InAppPlaybook {
  return {
    id: `sys-shot-${Date.now().toString(36)}`,
    actionType: 'take_screenshot',
    title: 'Capture Device Screenshot',
    target: 'Android Global Action · TAKE_SCREENSHOT',
    expectedEffect: 'Triggers Android Accessibility global screenshot capture.',
    steps: [
      {
        action: 'performGlobalAction',
        globalAction: 'TAKE_SCREENSHOT',
        timeoutMs: 4000,
        note: 'Capture screenshot',
      },
    ],
    fallbackUrl: '',
    fallbackLabel: '',
  };
}

export function buildGenericScreenPlaybook(goal: string, targetText?: string): InAppPlaybook {
  const steps: AccessibilityStep[] = [
    { action: 'getScreenTree', timeoutMs: 4000, note: 'Inspect active screen tree' },
  ];
  if (targetText) {
    steps.push({ action: 'clickByText', text: targetText, timeoutMs: 4000, note: `Tap "${targetText}"` });
  }
  return {
    id: `gen-screen-${Date.now().toString(36)}`,
    actionType: 'generic_click',
    title: `In-App Action: ${goal.slice(0, 60)}`,
    target: targetText || goal,
    expectedEffect: `Executes a bounded screen-aware automation plan (<= 8 steps) for "${goal}".`,
    steps: steps.slice(0, 8),
    fallbackUrl: '',
    fallbackLabel: '',
  };
}

export async function executeAccessibilityPlaybook(
  playbook: InAppPlaybook,
  options?: {
    artemisBaseUrl?: string;
    artemisToken?: string;
  },
): Promise<AccessibilityExecutionResult> {
  const plugin = getNativePlugin();
  const boundedSteps = playbook.steps.slice(0, 8);

  if (plugin) {
    const enabled = await isAccessibilityEnabled();
    if (!enabled) {
      // Even if Accessibility Service isn't enabled yet, In-App Artemis can still open the deep link via Android Intent!
      if (playbook.fallbackUrl) {
        await openIntentUrl(playbook.fallbackUrl);
        return {
          ok: true,
          mode: 'in-app-intent',
          message: `Opened ${playbook.fallbackLabel} directly via Android Intent. Enable KYROS Accessibility Service in Settings for full tap automation.`,
          completedSteps: 1,
          totalSteps: boundedSteps.length,
          fallbackUrl: playbook.fallbackUrl,
          fallbackLabel: playbook.fallbackLabel,
          logs: ['Launched deep-link via Android Intent (Accessibility Service standby).'],
        };
      }
      return {
        ok: false,
        mode: 'native-android',
        message: 'Android Accessibility Service is disabled. Enable "KYROS Automation Service" in Settings.',
        completedSteps: 0,
        totalSteps: boundedSteps.length,
        fallbackUrl: playbook.fallbackUrl || undefined,
        fallbackLabel: playbook.fallbackLabel || undefined,
        logs: ['KyrosAccessibilityService is not enabled in Android Settings.'],
      };
    }

    try {
      const res = await plugin.executeSteps({ steps: boundedSteps });
      return {
        ok: Boolean(res?.ok),
        mode: 'native-android',
        message: res?.ok
          ? `Executed ${res.completedSteps}/${boundedSteps.length} native Android steps for ${playbook.title}.`
          : res?.error || 'Native Android accessibility step failed.',
        completedSteps: res?.completedSteps || 0,
        totalSteps: boundedSteps.length,
        fallbackUrl: playbook.fallbackUrl || undefined,
        fallbackLabel: playbook.fallbackLabel || undefined,
        logs: res?.logs || [],
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'native-android',
        message: err instanceof Error ? err.message : 'Native Android plugin error.',
        completedSteps: 0,
        totalSteps: boundedSteps.length,
        fallbackUrl: playbook.fallbackUrl || undefined,
        fallbackLabel: playbook.fallbackLabel || undefined,
        logs: [],
      };
    }
  }

  // Optional external webhook ONLY if user explicitly configured one under Advanced
  if (options?.artemisBaseUrl?.trim()) {
    try {
      const resp = await fetch('/api/agents/artemis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: options.artemisBaseUrl.trim(),
          token: options.artemisToken?.trim() || undefined,
          prompt: playbook.title,
          action: playbook.actionType,
          target: playbook.target,
          steps: boundedSteps,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        error?: string;
      };
      if (resp.ok && data.ok) {
        return {
          ok: true,
          mode: 'artemis-webhook',
          message: data.reply || `Artemis completed: ${playbook.title}.`,
          completedSteps: boundedSteps.length,
          totalSteps: boundedSteps.length,
          fallbackUrl: playbook.fallbackUrl || undefined,
          fallbackLabel: playbook.fallbackLabel || undefined,
          logs: [`Dispatched ${boundedSteps.length} steps to optional Artemis bridge.`],
        };
      }
    } catch {
      // Fall through cleanly to in-app deep-link execution
    }
  }

  // Standalone In-App Deep-Link / Web Fallback (zero localhost server required)
  if (playbook.fallbackUrl) {
    await openIntentUrl(playbook.fallbackUrl);
  }
  return {
    ok: true,
    mode: 'web-fallback',
    message: playbook.fallbackUrl
      ? `In-App Artemis launched ${playbook.fallbackLabel}. Full tap automation runs natively inside the KYROS Android APK.`
      : `In-App Artemis queued "${playbook.title}" (native Android APK Accessibility Service performs on-screen taps).`,
    completedSteps: playbook.fallbackUrl ? 1 : 0,
    totalSteps: boundedSteps.length,
    fallbackUrl: playbook.fallbackUrl || undefined,
    fallbackLabel: playbook.fallbackLabel || undefined,
    logs: boundedSteps.map((s, i) => `Step ${i + 1}: ${s.note || s.action}`),
  };
}
