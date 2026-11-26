import React from 'react';
import type { KyrosCoreState } from '../types/kyros';

interface KyrosCoreOrbProps {
  state: KyrosCoreState;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showMicIcon?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_MAP = {
  sm: 52,
  md: 96,
  lg: 132,
  xl: 196,
};

const STATE_PALETTE: Record<
  KyrosCoreState,
  {
    primary: string;
    secondary: string;
    glow: string;
    label: string;
    ringClass: string;
    outerClass: string;
  }
> = {
  idle: {
    primary: '#22d3ee',
    secondary: '#7c3aed',
    glow: 'rgba(34, 211, 238, 0.32)',
    label: 'Operational',
    ringClass: 'animate-kyros-breathe',
    outerClass: 'animate-kyros-spin',
  },
  listening: {
    primary: '#06b6d4',
    secondary: '#38bdf8',
    glow: 'rgba(6, 182, 212, 0.5)',
    label: 'Listening',
    ringClass: 'animate-kyros-pulse',
    outerClass: 'animate-kyros-ripple',
  },
  thinking: {
    primary: '#a78bfa',
    secondary: '#6366f1',
    glow: 'rgba(139, 92, 246, 0.48)',
    label: 'Thinking',
    ringClass: 'animate-kyros-spin-fast',
    outerClass: 'animate-kyros-spin-reverse',
  },
  executing: {
    primary: '#00e5ff',
    secondary: '#2563eb',
    glow: 'rgba(0, 229, 255, 0.52)',
    label: 'Executing',
    ringClass: 'animate-kyros-pulse',
    outerClass: 'animate-kyros-spin-fast',
  },
  approval: {
    primary: '#f59e0b',
    secondary: '#d97706',
    glow: 'rgba(245, 158, 11, 0.45)',
    label: 'Approval Required',
    ringClass: 'animate-kyros-pulse',
    outerClass: 'animate-kyros-spin',
  },
  error: {
    primary: '#ef4444',
    secondary: '#dc2626',
    glow: 'rgba(239, 68, 68, 0.45)',
    label: 'Attention Needed',
    ringClass: '',
    outerClass: '',
  },
};

export const KyrosCoreOrb: React.FC<KyrosCoreOrbProps> = ({
  state,
  size = 'md',
  showMicIcon = false,
  onClick,
  ariaLabel,
}) => {
  const px = SIZE_MAP[size];
  const palette = STATE_PALETTE[state];
  const gradId = `kyros-core-${size}-${state}`;

  const content = (
    <div
      className="relative inline-flex items-center justify-center select-none"
      style={{ width: px, height: px }}
      data-testid="kyros-core-orb"
      data-core-state={state}
    >
      {/* Controlled radial halo */}
      <div
        className={`absolute inset-1 rounded-full blur-xl transition-opacity duration-300 ${palette.ringClass}`}
        style={{ background: `radial-gradient(circle, ${palette.glow} 0%, transparent 72%)` }}
        aria-hidden="true"
      />

      {/* Audio-reactive ripple rings when listening */}
      {state === 'listening' && (
        <div
          className="absolute inset-0 rounded-full border border-cyan-400/50 animate-kyros-ripple"
          aria-hidden="true"
        />
      )}

      <svg
        width={px}
        height={px}
        viewBox="0 0 160 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="16" y1="16" x2="144" y2="144" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.primary} />
            <stop offset="100%" stopColor={palette.secondary} />
          </linearGradient>
          <radialGradient id={`${gradId}-bg`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0f1d3d" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#060b1c" stopOpacity="0.98" />
          </radialGradient>
        </defs>

        {/* Outer segmented energy ring */}
        <g className={`origin-center ${palette.outerClass}`} style={{ transformOrigin: '80px 80px' }}>
          <circle
            cx="80"
            cy="80"
            r="72"
            stroke={`url(#${gradId})`}
            strokeWidth="1.75"
            strokeDasharray="34 14 10 14"
            strokeLinecap="round"
            opacity="0.82"
          />
          <circle
            cx="80"
            cy="80"
            r="65"
            stroke={palette.secondary}
            strokeWidth="1"
            strokeDasharray="4 10"
            opacity="0.55"
          />
        </g>

        {/* Middle precision ring */}
        <g className={`origin-center ${palette.ringClass}`} style={{ transformOrigin: '80px 80px' }}>
          <circle
            cx="80"
            cy="80"
            r="54"
            fill={`url(#${gradId}-bg)`}
            stroke={`url(#${gradId})`}
            strokeWidth="2.5"
          />
          <circle
            cx="80"
            cy="80"
            r="46"
            stroke={palette.primary}
            strokeWidth="1"
            strokeOpacity="0.35"
          />
        </g>

        {/* Center geometric KYROS K emblem or Microphone glyph */}
        {showMicIcon ? (
          <g stroke={palette.primary} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="69" y="52" width="22" height="36" rx="11" fill="rgba(34,211,238,0.14)" />
            <path d="M58 78C58 90.15 67.85 100 80 100C92.15 100 102 90.15 102 78" />
            <line x1="80" y1="100" x2="80" y2="112" />
            <line x1="69" y1="112" x2="91" y2="112" />
          </g>
        ) : (
          <g>
            <path
              d="M64 54V106"
              stroke={`url(#${gradId})`}
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M97 56L71 80L99 106"
              stroke={`url(#${gradId})`}
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="98" cy="55" r="3" fill={palette.primary} />
          </g>
        )}
      </svg>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `KYROS Core — ${palette.label}`}
        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/80 transition-transform duration-150 active:scale-95 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
};

export function getCoreStateLabel(state: KyrosCoreState): string {
  return STATE_PALETTE[state].label;
}
