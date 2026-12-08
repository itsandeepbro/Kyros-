import React from 'react';
import { AlertTriangle, ShieldBan, ShieldCheck, X } from 'lucide-react';
import type { ApprovalRequest } from '../types/kyros';

interface ApprovalModalProps {
  request: ApprovalRequest | null;
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
}

export const ApprovalModal: React.FC<ApprovalModalProps> = ({ request, onApprove, onDeny }) => {
  if (!request) return null;
  const isBlockedT3 = request.riskLevel === 'T3';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KYROS Action Approval"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-2xl kyros-panel p-6 border border-amber-400/35 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isBlockedT3 ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              {isBlockedT3 ? <ShieldBan className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {isBlockedT3 ? 'Access Denied — Privileged Action' : 'Explicit Approval Required'}
              </h2>
              <p className="text-xs text-slate-400 font-mono-tabular">
                Risk Policy {request.riskLevel} · {isBlockedT3 ? 'Blocked by KYROS Safety Layer' : 'Sensitive / Destructive Operation'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDeny(request.id)}
            aria-label="Close approval modal"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3 rounded-xl bg-slate-950/75 border border-slate-800/90 p-4 text-sm">
          <div>
            <div className="text-xs text-slate-400">Action</div>
            <div className="text-slate-100 font-medium mt-0.5">{request.action}</div>
          </div>
          <div className="border-t border-slate-800/80 pt-2.5">
            <div className="text-xs text-slate-400">Target</div>
            <div className="text-cyan-200 font-mono-tabular text-xs mt-0.5 break-all">{request.target}</div>
          </div>
          <div className="border-t border-slate-800/80 pt-2.5">
            <div className="text-xs text-slate-400">Expected Effect</div>
            <div className="text-slate-300 text-xs leading-relaxed mt-0.5">{request.expectedEffect}</div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onDeny(request.id)}
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 border border-slate-700/80 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            {isBlockedT3 ? 'Acknowledge' : 'Deny'}
          </button>
          {!isBlockedT3 && (
            <button
              type="button"
              onClick={() => onApprove(request.id)}
              className="min-h-[42px] px-4 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Approve & Execute</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
