import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Command, Mic, Send, ShieldAlert, Sparkles, Terminal, Workflow } from 'lucide-react';
import { routeCommand, type ParsedCommand } from '../core/commandRouter';

interface GlobalCommandBarProps {
  hermesConnected: boolean;
  onExecute: (parsed: ParsedCommand) => void;
  onOpenVoice: () => void;
  busy?: boolean;
}

const QUICK_SUGGESTIONS = [
  "Show today's tasks",
  'What should I study next?',
  'Start Maths revision',
  'Check my storage',
  'Open YouTube',
  'Connect to Hermes',
  'Morning briefing',
];

export const GlobalCommandBar: React.FC<GlobalCommandBarProps> = ({
  hermesConnected,
  onExecute,
  onOpenVoice,
  busy = false,
}) => {
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!value.trim()) return null;
    return routeCommand(value, hermesConnected);
  }, [value, hermesConnected]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    const parsed = routeCommand(value, hermesConnected);
    onExecute(parsed);
    setValue('');
    setFocused(false);
  };

  const handleQuickPick = (cmd: string) => {
    const parsed = routeCommand(cmd, hermesConnected);
    onExecute(parsed);
    setValue('');
    setFocused(false);
  };

  const routeBadge = () => {
    if (!preview) return null;
    switch (preview.route) {
      case 'DIRECT':
        return (
          <span
            data-testid="command-route-chip"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 whitespace-nowrap shrink-0"
          >
            <Terminal className="w-3 h-3" />
            DIRECT · {preview.riskLevel}
          </span>
        );
      case 'AI':
        return (
          <span
            data-testid="command-route-chip"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-medium bg-violet-500/15 text-violet-300 border border-violet-400/30 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3 h-3" />
            AI
          </span>
        );
      case 'HERMES':
        return (
          <span
            data-testid="command-route-chip"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-400/35 whitespace-nowrap shrink-0"
          >
            <Workflow className="w-3 h-3" />
            HERMES
          </span>
        );
      case 'APPROVAL_REQUIRED':
        return (
          <span
            data-testid="command-route-chip"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-medium bg-amber-500/15 text-amber-300 border border-amber-400/35 whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3 h-3" />
            APPROVAL REQUIRED · {preview.riskLevel}
          </span>
        );
    }
  };

  return (
    <div className="relative w-full">
      <form
        onSubmit={handleSubmit}
        className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 transition-all duration-150 kyros-panel ${
          focused ? 'border-cyan-400/50 ring-1 ring-cyan-400/30' : 'border-cyan-500/15'
        }`}
      >
        <Command className="w-4 h-4 text-cyan-400/80 shrink-0" aria-hidden="true" />
        <label htmlFor="kyros-global-command" className="sr-only">
          KYROS Global Command Bar
        </label>
        <input
          ref={inputRef}
          id="kyros-global-command"
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          placeholder='Command KYROS — e.g. "Show today’s tasks", "Start Maths revision", or ask AI...'
          className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0 py-1.5"
          autoComplete="off"
        />

        {routeBadge()}

        <button
          type="button"
          onClick={onOpenVoice}
          aria-label="Open voice assistant"
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-slate-300 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors cursor-pointer shrink-0"
        >
          <Mic className="w-4 h-4" />
        </button>

        <button
          type="submit"
          disabled={!value.trim() || busy}
          aria-label="Execute command"
          className="min-h-[36px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs hover:brightness-110 disabled:opacity-40 transition-all cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Run</span>
        </button>
      </form>

      {focused && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl kyros-panel p-3 shadow-2xl shadow-black/60">
          {preview ? (
            <div className="flex items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-slate-800/80 text-xs">
              <div className="min-w-0">
                <span className="text-slate-400">Execution path: </span>
                <span className="text-slate-100 font-medium">{preview.label}</span>
              </div>
              <span className="text-slate-500 font-mono-tabular shrink-0">Enter to run</span>
            </div>
          ) : null}
          <div className="text-xs text-slate-400 mb-2">Direct deterministic commands</div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SUGGESTIONS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleQuickPick(cmd);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60 text-xs text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{cmd}</span>
                <ArrowUpRight className="w-3 h-3 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
