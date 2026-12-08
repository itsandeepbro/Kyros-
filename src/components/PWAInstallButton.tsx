import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Settings variant always displays current PWA installation status clearly
  if (variant === 'settings') {
    return (
      <div className="kyros-panel-subtle rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Smartphone className="w-4 h-4 text-cyan-300 shrink-0" />
            <span>Progressive Web App (Standalone Mode)</span>
          </div>
          <p className="text-xs text-slate-400">
            {isInstalled
              ? 'KYROS is currently running as an installed standalone application.'
              : isInstallable
                ? 'Ready to install on this device for full-screen standalone launch and offline workspace caching.'
                : isIOS
                  ? 'Add KYROS to your iPhone or iPad Home Screen via Safari Share menu.'
                  : 'Installable on Android Chrome, Edge, and desktop Chromium browsers via the browser install menu.'}
          </p>
        </div>
        <div className="shrink-0">
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Installed
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="min-h-[40px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Install KYROS
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[40px] px-4 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-medium text-slate-100 hover:border-cyan-400/40 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Share className="w-3.5 h-3.5 text-cyan-300" />
              Install on iOS
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs text-slate-300">
              PWA Ready
            </span>
          )}
        </div>

        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
      </div>
    );
  }

  // Hide header/sidebar prompt when already running in standalone installed mode
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={install}
          aria-label="Install KYROS App"
          className="min-h-[38px] px-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-cyan-300" />
          <span>Install</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install KYROS App"
        className="w-full min-h-[40px] px-3 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25 flex items-center justify-center lg:justify-start gap-2.5 transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 text-cyan-300 shrink-0" />
        <span className="hidden lg:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install KYROS on iOS"
          className={
            variant === 'compact'
              ? 'min-h-[38px] px-2.5 rounded-xl bg-slate-900/80 border border-cyan-400/30 text-xs font-medium text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer'
              : 'w-full min-h-[40px] px-3 rounded-xl bg-slate-900/70 border border-slate-700/80 text-xs font-medium text-slate-200 hover:border-cyan-400/40 flex items-center justify-center lg:justify-start gap-2.5 cursor-pointer'
          }
        >
          <Share className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className={variant === 'compact' ? '' : 'hidden lg:inline'}>Install on iOS</span>
        </button>

        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  return null;
};

const IOSInstallModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="ios-install-title"
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
  >
    <div className="kyros-panel w-full max-w-sm rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 id="ios-install-title" className="font-display text-base font-semibold text-white">
          Install KYROS on iOS
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close installation guide"
          className="text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
        <li>
          Tap the <strong className="text-cyan-200">Share</strong> icon in the Safari toolbar.
        </li>
        <li>
          Scroll down and select <strong className="text-cyan-200">Add to Home Screen</strong>.
        </li>
        <li>
          Tap <strong className="text-cyan-200">Add</strong> to launch KYROS in standalone mode.
        </li>
      </ol>
      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[40px] rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
      >
        Done
      </button>
    </div>
  </div>
);
