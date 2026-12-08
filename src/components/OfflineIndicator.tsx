import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 max-w-[calc(100vw-2rem)] z-50 flex items-center gap-2 rounded-xl bg-[#1a1407]/95 border border-amber-400/50 backdrop-blur-xl px-4 py-2 text-xs font-medium text-amber-100 shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span className="truncate">Offline Mode — Local workspace & cached data active.</span>
    </div>
  );
};
