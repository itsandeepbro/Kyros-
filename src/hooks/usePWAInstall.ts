import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export function detectStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches);
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}

export function detectIOSDevice(userAgent: string): boolean {
  return /iphone|ipad|ipod/i.test(userAgent);
}

interface PWAInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  installOutcome: 'idle' | 'accepted' | 'dismissed';
}

// Shared module-level store so beforeinstallprompt is captured immediately
// even before lazy/sub-views (like Settings) mount.
let storeState: PWAInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandaloneDisplay(),
  installOutcome: 'idle',
};

const listeners = new Set<() => void>();
let windowListenersBound = false;

function emitChange() {
  listeners.forEach((listener) => listener());
}

function bindGlobalPWAListeners() {
  if (windowListenersBound || typeof window === 'undefined') return;
  windowListenersBound = true;

  storeState = {
    ...storeState,
    isInstalled: detectStandaloneDisplay(),
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    storeState = {
      ...storeState,
      deferredPrompt: e as BeforeInstallPromptEvent,
    };
    emitChange();
  });

  window.addEventListener('appinstalled', () => {
    storeState = {
      deferredPrompt: null,
      isInstalled: true,
      installOutcome: 'accepted',
    };
    emitChange();
  });

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', (e: MediaQueryListEvent) => {
      if (e.matches) {
        storeState = {
          ...storeState,
          deferredPrompt: null,
          isInstalled: true,
        };
        emitChange();
      }
    });
  }
}

// Bind immediately in browser contexts so early browser events are never missed.
bindGlobalPWAListeners();

export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState<PWAInstallSnapshot>(() => storeState);
  const [isIOS] = useState<boolean>(() =>
    typeof window !== 'undefined' ? detectIOSDevice(window.navigator.userAgent) : false,
  );

  useEffect(() => {
    bindGlobalPWAListeners();
    const sync = () => setSnapshot({ ...storeState });
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = useCallback(async () => {
    const promptEvent = storeState.deferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    storeState = {
      ...storeState,
      installOutcome: outcome,
      isInstalled: outcome === 'accepted' ? true : storeState.isInstalled,
      deferredPrompt: outcome === 'accepted' ? null : storeState.deferredPrompt,
    };
    emitChange();
    return outcome === 'accepted';
  }, []);

  return {
    isInstallable: Boolean(snapshot.deferredPrompt),
    isInstalled: snapshot.isInstalled,
    isIOS,
    installOutcome: snapshot.installOutcome,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
