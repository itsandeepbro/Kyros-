import React from 'react';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  accent?: 'cyan' | 'violet' | 'emerald' | 'amber';
}

const ACCENT_COLORS = {
  cyan: ['#22d3ee', '#38bdf8'],
  violet: ['#a78bfa', '#6366f1'],
  emerald: ['#34d399', '#10b981'],
  amber: ['#fbbf24', '#f59e0b'],
};

export const ProgressRing: React.FC<ProgressRingProps> = ({
  percent,
  size = 96,
  strokeWidth = 8,
  label,
  sublabel,
  accent = 'cyan',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const [c1, c2] = ACCENT_COLORS[accent];
  const gradId = `ring-${accent}-${size}-${clamped}`;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
        <span className="font-mono-tabular font-semibold text-white leading-none" style={{ fontSize: size * 0.22 }}>
          {label ?? `${clamped}%`}
        </span>
        {sublabel && <span className="mt-1 text-[10px] text-slate-400 leading-tight">{sublabel}</span>}
      </div>
    </div>
  );
};
