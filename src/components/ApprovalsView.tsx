import { useState } from 'react';
import { Check, Loader2, ShieldAlert, X } from 'lucide-react';
import { decideApproval, formatReadableDate } from '../lib/data';
import type { ApprovalRecord, ApprovalStatus } from '../types';
import { RiskText, StatusText } from './StatusText';

interface Props {
  approvals: ApprovalRecord[];
  loading: boolean;
}

export function ApprovalsView({ approvals, loading }: Props) {
  const [filter, setFilter] = useState<'all' | ApprovalStatus>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editedDraft, setEditedDraft] = useState('');
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = approvals.filter((a) => filter === 'all' || a.status === filter);
  const selected =
    filtered.find((a) => a.id === selectedId) || filtered[0] || null;

  const openItem = (item: ApprovalRecord) => {
    setSelectedId(item.id);
    setEditedDraft(item.aiDraft);
    setReviewerNotes(item.reviewerNotes || '');
    setErrorMsg(null);
  };

  const handleDecision = async (decision: 'approved' | 'rejected' | 'escalated') => {
    if (!selected) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await decideApproval({
        approvalId: selected.id,
        sourceType: selected.sourceType,
        sourceId: selected.sourceId,
        decision,
        editedDraft: editedDraft || selected.aiDraft,
        reviewerNotes,
      });
      setReviewerNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save decision.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeDraft = selectedId === selected?.id ? editedDraft : selected?.aiDraft || '';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
          {(
            [
              ['pending', 'Pending'],
              ['approved', 'Approved'],
              ['escalated', 'Escalated'],
              ['rejected', 'Rejected'],
              ['all', 'All'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setFilter(k);
                setSelectedId(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                filter === k ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          Decided items are locked for audit integrity
        </span>
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-900">No items in this approval filter</p>
          <p className="text-xs text-slate-500 mt-1">
            AI-drafted reminders, sensitive billing replies, and flagged documents route here
            before reaching patients or records.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
            {filtered.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 leading-snug">{item.title}</p>
                    <RiskText level={item.riskLevel} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.patientName} · {item.sourceType.replace(/_/g, ' ')} ·{' '}
                    <StatusText value={item.status} />
                  </p>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{selected.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {selected.patientName} · {formatReadableDate(selected.createdAt)} ·{' '}
                    <RiskText level={selected.riskLevel} />
                  </p>
                </div>
                <StatusText value={selected.status} />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Policy rationale</p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {selected.policyRationale}
                </p>
              </div>

              {selected.piiDetected && (
                <div className="bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Potential sensitive identifiers detected. Edit out unnecessary PII before approving.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  AI-generated draft {selected.status === 'pending' ? '(editable before approval)' : ''}
                </label>
                <textarea
                  rows={5}
                  disabled={selected.status !== 'pending' && selected.status !== 'escalated'}
                  value={activeDraft}
                  onChange={(e) => {
                    if (selectedId !== selected.id) setSelectedId(selected.id);
                    setEditedDraft(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 leading-relaxed disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Reviewer notes
                </label>
                <textarea
                  rows={2}
                  disabled={selected.status !== 'pending' && selected.status !== 'escalated'}
                  value={selectedId === selected.id ? reviewerNotes : selected.reviewerNotes || ''}
                  onChange={(e) => {
                    if (selectedId !== selected.id) setSelectedId(selected.id);
                    setReviewerNotes(e.target.value);
                  }}
                  placeholder="Optional audit note explaining edits or decision…"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}

              {selected.status === 'pending' || selected.status === 'escalated' ? (
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('approved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Approve & apply
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('escalated')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-amber-800 border border-amber-300 bg-amber-50 rounded-md hover:bg-amber-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    Escalate
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('rejected')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              ) : (
                <p className="pt-3 border-t border-slate-200 text-xs text-slate-500">
                  Final decision recorded by {selected.reviewerEmail || 'staff reviewer'} ·{' '}
                  {formatReadableDate(selected.updatedAt)}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
