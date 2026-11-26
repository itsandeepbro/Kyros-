import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { routeCommand, type ParsedCommand } from '../core/commandRouter';
import type { ApprovalRequest, TaskHistoryEntry } from '../types/kyros';

interface TerminalActivityViewProps {
  history: TaskHistoryEntry[];
  pendingApprovals: ApprovalRequest[];
  hermesConnected: boolean;
  consoleOutputs: Array<{ id: string; command: string; output: string; route: string; timestamp: number }>;
  onExecuteCommand: (parsed: ParsedCommand) => void;
  onReviewApproval: (req: ApprovalRequest) => void;
  onRequestClearHistory: () => void;
}

const CATEGORIES: Array<{ id: 'all' | TaskHistoryEntry['category']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'direct', label: 'Direct' },
  { id: 'chat', label: 'AI Chat' },
  { id: 'hermes', label: 'Hermes' },
  { id: 'study', label: 'Study' },
  { id: 'file', label: 'Files' },
  { id: 'system', label: 'System' },
  { id: 'error', label: 'Errors' },
];

export const TerminalActivityView: React.FC<TerminalActivityViewProps> = ({
  history,
  pendingApprovals,
  hermesConnected,
  consoleOutputs,
  onExecuteCommand,
  onReviewApproval,
  onRequestClearHistory,
}) => {
  const [cmdInput, setCmdInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskHistoryEntry['category']>('all');

  const filteredHistory = useMemo(() => {
    if (categoryFilter === 'all') return history;
    return history.filter((item) => item.category === categoryFilter);
  }, [history, categoryFilter]);

  const handleConsoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim()) return;
    const parsed = routeCommand(cmdInput.trim(), hermesConnected);
    onExecuteCommand(parsed);
    setCmdInput('');
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Terminal & Activity</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Allowlisted command console, risk-gated approvals (T0–T3), and execution audit log
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onRequestClearHistory}
            className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 border border-amber-500/30 text-xs font-medium text-amber-200 hover:bg-amber-500/10 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History (T2 Approval)</span>
          </button>
        )}
      </header>

      {/* Pending Approvals Queue */}
      {pendingApprovals.length > 0 && (
        <section className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 space-y-3">
          <div className="flex items-center gap-2 text-amber-200 font-medium text-sm">
            <ShieldAlert className="w-4 h-4" />
            <span>Pending Approval Queue ({pendingApprovals.length})</span>
          </div>
          <div className="space-y-2">
            {pendingApprovals.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-slate-950/75 border border-amber-500/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-semibold text-white">
                    {req.title} <span className="font-mono-tabular text-amber-300">({req.riskLevel})</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{req.expectedEffect}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onReviewApproval(req)}
                  className="min-h-[36px] px-3.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 cursor-pointer shrink-0"
                >
                  Review
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Allowlisted Command Console */}
      <section className="kyros-panel rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs">
          <div className="inline-flex items-center gap-2 text-cyan-300 font-medium">
            <Terminal className="w-4 h-4" />
            <span>KYROS Command Console</span>
          </div>
          <span className="text-slate-500 font-mono-tabular">Policy: Allowlisted Catalog · T3 Blocked</span>
        </div>

        <div className="p-4 bg-[#040712]/90 max-h-60 overflow-y-auto space-y-3 font-mono-tabular text-xs">
          {consoleOutputs.length === 0 ? (
            <div className="text-slate-500">
              Ready. Try "Morning briefing", "Check my storage", "What should I study next?", or "/hermes status".
            </div>
          ) : (
            consoleOutputs.map((item) => (
              <div key={item.id} className="space-y-1 border-b border-slate-800/60 pb-2.5 last:border-b-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cyan-300">$ {item.command}</span>
                  <span className="text-[10px] text-slate-500">
                    {item.route} · {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-slate-200 whitespace-pre-wrap leading-relaxed pl-3">{item.output}</div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleConsoleSubmit} className="p-3 border-t border-slate-800/80 flex items-center gap-2">
          <label htmlFor="terminal-command-input" className="sr-only">
            Console command
          </label>
          <input
            id="terminal-command-input"
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="Enter deterministic command, AI query, or /hermes instruction..."
            className="flex-1 rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="submit"
            disabled={!cmdInput.trim()}
            className="min-h-[38px] px-4 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
          >
            Execute
          </button>
        </form>
      </section>

      {/* Task History Audit Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">
            Task History ({filteredHistory.length})
          </h2>
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                  categoryFilter === cat.id
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                    : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="kyros-panel rounded-2xl divide-y divide-slate-800/80">
          {filteredHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">No task entries match this filter.</div>
          ) : (
            filteredHistory.map((entry) => (
              <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  {entry.status === 'error' || entry.status === 'denied' ? (
                    <XCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        entry.status === 'error' ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100">{entry.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5 break-words">{entry.detail}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-slate-400 shrink-0 pl-7 sm:pl-0">
                  <span>{entry.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.riskLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.durationMs}ms</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
