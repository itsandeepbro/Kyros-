import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Mic } from 'lucide-react';
import type { KyrosCoreState } from '../types/kyros';

const KyrosThreeFallbackOrb = lazy(() =>
  import('./KyrosThreeFallbackOrb').then((mod) => ({ default: mod.KyrosThreeFallbackOrb })),
);

interface KyrosCoreOrbProps {
  state: KyrosCoreState;
  variant?: 'hero' | 'ambient' | 'compact';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  micLevel?: number;
  showMicIcon?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_MAP = {
  sm: 46,
  md: 96,
  lg: 148,
  xl: 196,
};

const STATE_LABELS: Record<KyrosCoreState, string> = {
  idle: 'IDLE',
  listening: 'LISTENING',
  thinking: 'THINKING',
  executing: 'EXECUTING',
  speaking: 'SPEAKING',
  approval: 'APPROVAL',
  error: 'ATTENTION',
};

const ORB_GIFS = {
  idle: '/assets/orb/kyros-idle.gif',
  listening: '/assets/orb/kyros-listening.gif',
  speaking: '/assets/orb/kyros-speaking.gif',
} as const;

export const KyrosCoreOrb: React.FC<KyrosCoreOrbProps> = ({
  state,
  variant = 'compact',
  size,
  micLevel = 0,
  showMicIcon = false,
  onClick,
  ariaLabel,
}) => {
  const [failedAssets, setFailedAssets] = useState<Record<string, boolean>>({});

  const resolvedSize = size || (variant === 'hero' ? 'lg' : variant === 'ambient' ? 'xl' : 'sm');
  const px = variant === 'ambient' ? 280 : SIZE_MAP[resolvedSize];

  const handleImgError = (key: string) => {
    setFailedAssets((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  // Determine active hologram layer + graceful fallback rules:
  // - IDLE -> kyros-idle.gif
  // - LISTENING -> kyros-listening.gif (falls back to kyros-idle.gif + live cyan Web Audio glow ring)
  // - THINKING -> kyros-idle.gif + golden-amber CSS filter
  // - SPEAKING -> kyros-speaking.gif (calm emerald/mint pulse)
  // - If base idle GIF or active speaking GIF fails -> smooth Three.js fluid plasma ring fallback
  const useThreeFallback = useMemo(() => {
    if (failedAssets.idle) return true;
    if (state === 'speaking' && failedAssets.speaking) return true;
    return false;
  }, [failedAssets, state]);

  const activeLayer: 'idle' | 'listening' | 'speaking' = useMemo(() => {
    if (state === 'speaking' && !failedAssets.speaking) return 'speaking';
    if (state === 'listening' && !failedAssets.listening) return 'listening';
    return 'idle';
  }, [state, failedAssets.listening, failedAssets.speaking]);

  const isThinkingOrAmber = state === 'thinking' || state === 'approval';
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const clampedMic = Math.max(0, Math.min(1, micLevel));

  const filterClass = isThinkingOrAmber
    ? 'kyros-orb-thinking-filter'
    : isSpeaking
      ? 'kyros-orb-speaking-filter'
      : isListening
        ? 'kyros-orb-listening-filter'
        : state === 'error'
          ? 'drop-shadow(0 0 18px rgba(239,68,68,0.65)) hue-rotate(155deg) saturate(1.5)'
          : '';

  const ringGlowStyle = isListening
    ? {
        boxShadow: `0 0 ${20 + Math.round(clampedMic * 38)}px rgba(0, 240, 255, ${
          0.38 + clampedMic * 0.45
        }), inset 0 0 ${12 + Math.round(clampedMic * 20)}px rgba(0, 240, 255, 0.35)`,
        transform: `scale(${1 + clampedMic * 0.08})`,
      }
    : isThinkingOrAmber
      ? {
          boxShadow: '0 0 28px rgba(255, 183, 3, 0.32)',
        }
      : isSpeaking
        ? {
            boxShadow: '0 0 28px rgba(16, 185, 129, 0.34)',
          }
        : {
            boxShadow: '0 0 22px rgba(0, 240, 255, 0.16)',
          };

  const radialFeatherMask: React.CSSProperties = {
    maskImage: 'radial-gradient(circle, rgba(0,0,0,1) 56%, rgba(0,0,0,0) 76%)',
    WebkitMaskImage: 'radial-gradient(circle, rgba(0,0,0,1) 56%, rgba(0,0,0,0) 76%)',
  };

  const orbCore = (
    <div
      className={`relative inline-flex items-center justify-center select-none rounded-full kyros-orb-screen ${
        variant === 'ambient' ? 'pointer-events-none' : ''
      }`}
      style={{
        width: px,
        height: px,
        opacity: variant === 'ambient' ? 0.28 : 1,
      }}
      data-testid="kyros-core-orb"
      data-core-state={state}
      data-orb-variant={variant}
    >
      {/* Dynamic aura & live Web Audio cyan glow ring (omitted on ambient so zero disc outline appears) */}
      {variant !== 'ambient' && (
        <div
          className={`absolute inset-1 rounded-full transition-all duration-300 ${
            isListening ? 'border border-cyan-300/60' : ''
          }`}
          style={ringGlowStyle}
          aria-hidden="true"
        />
      )}

      {isListening && variant !== 'ambient' && (
        <div
          className="absolute inset-0 rounded-full border border-cyan-400/55 animate-kyros-ripple"
          aria-hidden="true"
        />
      )}

      {useThreeFallback ? (
        <Suspense
          fallback={
            <div
              className="rounded-full border border-cyan-400/40 bg-cyan-500/10 animate-kyros-pulse"
              style={{ width: px, height: px }}
            />
          }
        >
          <KyrosThreeFallbackOrb state={state} sizePx={px} micLevel={clampedMic} />
        </Suspense>
      ) : (
        <div className="relative w-full h-full rounded-full" style={radialFeatherMask}>
          {/* Layer 1: IDLE / THINKING / LISTENING fallback GIF */}
          <img
            src={ORB_GIFS.idle}
            alt=""
            aria-hidden="true"
            onError={() => handleImgError('idle')}
            className={`absolute inset-0 w-full h-full object-contain kyros-orb-screen ${
              activeLayer === 'idle' ? 'opacity-100' : 'opacity-0'
            } ${activeLayer === 'idle' ? filterClass : ''}`}
            draggable={false}
          />

          {/* Layer 2: LISTENING GIF */}
          {!failedAssets.listening && (
            <img
              src={ORB_GIFS.listening}
              alt=""
              aria-hidden="true"
              onError={() => handleImgError('listening')}
              className={`absolute inset-0 w-full h-full object-contain kyros-orb-screen kyros-orb-listening-filter ${
                activeLayer === 'listening' ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                transform: isListening ? `scale(${1 + clampedMic * 0.06})` : 'scale(1)',
              }}
              draggable={false}
            />
          )}

          {/* Layer 3: SPEAKING GIF (Emerald & mint calm rhythmic pulse) */}
          {!failedAssets.speaking && (
            <img
              src={ORB_GIFS.speaking}
              alt=""
              aria-hidden="true"
              onError={() => handleImgError('speaking')}
              className={`absolute inset-0 w-full h-full object-contain kyros-orb-screen kyros-orb-speaking-filter ${
                activeLayer === 'speaking' ? 'opacity-100' : 'opacity-0'
              }`}
              draggable={false}
            />
          )}
        </div>
      )}

      {/* Optional centered microphone badge for VoiceOverlay tap target */}
      {showMicIcon && variant !== 'ambient' && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <span className="w-10 h-10 rounded-full bg-[#03060c]/65 border border-cyan-400/40 flex items-center justify-center text-cyan-200">
            <Mic className="w-4 h-4" />
          </span>
        </div>
      )}
    </div>
  );

  if (onClick && variant !== 'ambient') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `KYROS Core — ${STATE_LABELS[state]}`}
        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/80 transition-transform duration-150 active:scale-95 cursor-pointer"
      >
        {orbCore}
      </button>
    );
  }

  return orbCore;
};

export function getCoreStateLabel(state: KyrosCoreState): string {
  switch (state) {
    case 'idle':
      return 'Operational';
    case 'listening':
      return 'Listening';
    case 'thinking':
      return 'Thinking';
    case 'executing':
      return 'Executing';
    case 'speaking':
      return 'Speaking';
    case 'approval':
      return 'Approval Required';
    case 'error':
      return 'Attention Needed';
  }
}

export function getCoreStateBadge(state: KyrosCoreState): string {
  return `KYROS • ${STATE_LABELS[state] || 'IDLE'}`;
}
