import { useMemo, useState, type FormEvent } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { aiApi } from '../lib/aiApi';
import {
  createBillingInquiry,
  saveBillingDraftAndMaybeQueue,
  updateBillingStatus,
} from '../lib/data';
import type {
  BillingInquiryRecord,
  BillingInquiryType,
  BillingStatus,
  PatientRecord,
  PriorityLevel,
} from '../types';
import { StatusText } from './StatusText';

interface Props {
  inquiries: BillingInquiryRecord[];
  patients: PatientRecord[];
  loading: boolean;
}

const INQUIRY_TYPES: Array<{ value: BillingInquiryType; label: string }> = [
  { value: 'insurance_verification', label: 'Insurance verification' },
  { value: 'claim_denial', label: 'Claim denial' },
  { value: 'copay_estimate', label: 'Copay estimate' },
  { value: 'prior_auth', label: 'Prior authorization' },
  { value: 'payment_plan', label: 'Payment plan' },
  { value: 'coding_question', label: 'Coding question' },
];

export function BillingView({ inquiries, patients, loading }: Props) {
  const [filter, setFilter] = useState<'all' | BillingStatus>('all');
  const [showModal, setShowModal] = useState(false);
  const [selected, setSelected] = useState<BillingInquiryRecord | null>(null);
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form
  const [patientName, setPatientName] = useState('');
  const [inquiryType, setInquiryType] = useState<BillingInquiryType>('insurance_verification');
  const [payerName, setPayerName] = useState('');
  const [claimRef, setClaimRef] = useState('');
  const [amountDue, setAmountDue] = useState('0');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [question, setQuestion] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () => inquiries.filter((b) => filter === 'all' || b.status === filter),
    [inquiries, filter]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !payerName.trim() || question.trim().length < 5) {
      setErrorMsg('Patient name, payer, and inquiry details are required.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const matched = patients.find(
        (p) => p.fullName.toLowerCase() === patientName.trim().toLowerCase()
      );
      await createBillingInquiry({
        patientId: matched?.id,
        patientName,
        inquiryType,
        payerName,
        claimRef: claimRef || undefined,
        amountDue: Number(amountDue) || 0,
        priority,
        status: 'open',
        question,
      });
      setShowModal(false);
      setPatientName('');
      setPayerName('');
      setClaimRef('');
      setAmountDue('0');
      setQuestion('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save inquiry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDraftResponse = async (inq: BillingInquiryRecord) => {
    setDraftingId(inq.id);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await aiApi.billingResponse({
        patientName: inq.patientName,
        inquiryType: inq.inquiryType,
        payerName: inq.payerName,
        claimRef: inq.claimRef,
        amountDue: inq.amountDue,
        question: inq.question,
      });
      await saveBillingDraftAndMaybeQueue({
        inquiryId: inq.id,
        patientName: inq.patientName,
        responseDraft: res.responseDraft,
        policyFlags: res.policyFlags,
        needsHumanApproval: res.needsHumanApproval,
        approvalRationale: res.approvalRationale,
        riskLevel: res.priority,
      });
      setNotice(
        res.needsHumanApproval
          ? `Draft generated for ${inq.patientName} and routed to Approval Queue for sign-off.`
          : `Low-risk response draft saved for ${inq.patientName}.`
      );
      setSelected(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not draft billing reply.');
    } finally {
      setDraftingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
          {(
            [
              ['all', 'All'],
              ['open', 'Open'],
              ['pending_approval', 'Approval needed'],
              ['draft_ready', 'Draft ready'],
              ['resolved', 'Resolved'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                filter === k ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Log billing inquiry
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md px-4 py-2.5">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-md px-4 py-2.5">
          {errorMsg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No billing inquiries found</p>
            <p className="text-xs text-slate-500 mt-1">
              Log insurance verification, claim denial, or copay inquiries to draft policy-checked
              responses.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Payer</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => setSelected(b)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900">
                      {b.patientName}
                      {b.claimRef && (
                        <span className="ml-2 font-mono text-xs text-slate-400">{b.claimRef}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      {b.inquiryType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{b.payerName}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      ${b.amountDue.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          b.priority === 'high'
                            ? 'text-red-700'
                            : b.priority === 'medium'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {b.priority.charAt(0).toUpperCase() + b.priority.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusText value={b.status} />
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      {b.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={draftingId === b.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDraftResponse(b);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {draftingId === b.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Draft AI reply
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inquiry detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 p-6 overflow-y-auto flex flex-col">
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{selected.patientName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selected.payerName} · {selected.inquiryType.replace(/_/g, ' ')}
                  {selected.claimRef ? ` · ${selected.claimRef}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-5 space-y-5 flex-1 text-sm">
              <div className="flex items-center justify-between">
                <StatusText value={selected.status} />
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  ${selected.amountDue.toFixed(2)}
                </span>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Inquiry</p>
                <p className="text-slate-800 leading-relaxed">{selected.question}</p>
              </div>
              {selected.policyFlags && selected.policyFlags.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-medium text-amber-800 mb-1.5">Policy flags</p>
                  <ul className="space-y-1 text-xs text-amber-800 list-disc pl-4">
                    {selected.policyFlags.map((flag, i) => (
                      <li key={i}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.aiDraftResponse && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-500 mb-1">AI response draft</p>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-md p-3 text-xs">
                    {selected.aiDraftResponse}
                  </p>
                </div>
              )}
            </div>
            {selected.status !== 'resolved' && (
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={draftingId === selected.id}
                  onClick={() => handleDraftResponse(selected)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {draftingId === selected.id && <Loader2 className="w-4 h-4 animate-spin" />}
                  {selected.aiDraftResponse ? 'Regenerate draft' : 'Generate AI draft'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await updateBillingStatus(selected.id, 'resolved');
                    setSelected(null);
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  Mark resolved
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New inquiry modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">Log billing inquiry</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Patient name *
                  </label>
                  <input
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payer *</label>
                  <input
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value as BillingInquiryType)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#0F766E]"
                  >
                    {INQUIRY_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount due ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={amountDue}
                    onChange={(e) => setAmountDue(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Claim reference
                  </label>
                  <input
                    value={claimRef}
                    onChange={(e) => setClaimRef(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Patient or payer inquiry *
                </label>
                <textarea
                  required
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save inquiry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
