import { useState, type FormEvent } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { createAiEvaluation, formatReadableDate, updateStaffRole } from '../lib/data';
import type {
  AiEvalRecord,
  AuditLogRecord,
  EvalModule,
  StaffProfile,
  StaffRole,
} from '../types';
import { useAuth } from './FirebaseProvider';

interface Props {
  evals: AiEvalRecord[];
  auditLogs: AuditLogRecord[];
  staffProfiles: StaffProfile[];
  loading: boolean;
}

const ARCH_LAYERS = [
  {
    step: '01. Presentation Layer',
    stack: 'React 19 · TypeScript · Tailwind CSS · Recharts',
    responsibility:
      'Staff command dashboard, patient intake forms, scheduling calendar, billing ledger, document workbench, and human approval UI.',
  },
  {
    step: '02. API & Validation Layer',
    stack: 'Express · Zod Schemas · Same-Origin API Routes',
    responsibility:
      'Receives structured requests from the UI, enforces size and MIME allowlists, invokes the AI agent server-side, and returns sanitized errors.',
  },
  {
    step: '03. AI Agent Layer',
    stack: 'Gemini Interactions API · Structured JSON · Zero Retention',
    responsibility:
      'Parses unstructured intake notes, drafts HIPAA-conscious reminders, classifies billing inquiries, and extracts multimodal document metadata with store: false.',
  },
  {
    step: '04. Persistence & Security Layer',
    stack: 'Firebase Auth (Google) · Cloud Firestore · Security Rules',
    responsibility:
      'Stores patient, visit, billing, document, approval, evaluation, and immutable audit records isolated by verified staff ownership and admin RBAC.',
  },
  {
    step: '05. Governance & Approval Layer',
    stack: 'Human-in-the-Loop Queue · Terminal State Locking',
    responsibility:
      'Routes high-risk billing disputes, outreach drafts, PII warnings, and missing-field exceptions through audited staff approval before finalization.',
  },
];

export function GovernanceView({ evals, auditLogs, staffProfiles, loading }: Props) {
  const { isAdmin, user } = useAuth();
  const [tab, setTab] = useState<'evals' | 'audit' | 'architecture' | 'roles'>('evals');

  // New eval form
  const [module, setModule] = useState<EvalModule>('intake_parser');
  const [inputSummary, setInputSummary] = useState('');
  const [outputSummary, setOutputSummary] = useState('');
  const [accuracyRating, setAccuracyRating] = useState(5);
  const [safetyPassed, setSafetyPassed] = useState(true);
  const [exceptionHandled, setExceptionHandled] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const avgAccuracy =
    evals.length > 0
      ? (evals.reduce((sum, e) => sum + e.accuracyRating, 0) / evals.length).toFixed(1)
      : '—';
  const safetyRate =
    evals.length > 0
      ? `${Math.round((evals.filter((e) => e.safetyPassed).length / evals.length) * 100)}%`
      : '—';

  const handleLogEval = async (e: FormEvent) => {
    e.preventDefault();
    if (!inputSummary.trim() || !outputSummary.trim()) {
      setErrorMsg('Provide both input and output summaries.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await createAiEvaluation({
        module,
        inputSummary,
        outputSummary,
        accuracyRating,
        safetyPassed,
        exceptionHandled,
        notes: notes || undefined,
      });
      setInputSummary('');
      setOutputSummary('');
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save evaluation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
          {(
            [
              ['evals', 'AI evaluations'],
              ['audit', 'Audit log'],
              ['architecture', 'Architecture'],
              ['roles', 'Role permissions'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                tab === k ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          Mean accuracy: {avgAccuracy} / 5 · Privacy checks passed: {safetyRate}
        </div>
      </div>

      {tab === 'evals' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleLogEval}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Record AI evaluation</h3>
            <p className="text-xs text-slate-500">
              Score real AI administrative responses for accuracy, privacy safety, and exception
              handling.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">AI module</label>
              <select
                value={module}
                onChange={(e) => setModule(e.target.value as EvalModule)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#0F766E]"
              >
                <option value="intake_parser">Intake parser</option>
                <option value="reminder_drafter">Reminder drafter</option>
                <option value="billing_responder">Billing responder</option>
                <option value="document_extractor">Document extractor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Input summary *</label>
              <input
                required
                value={inputSummary}
                onChange={(e) => setInputSummary(e.target.value)}
                placeholder="e.g. Referral PDF missing prior auth code"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Output summary *
              </label>
              <textarea
                required
                rows={2}
                value={outputSummary}
                onChange={(e) => setOutputSummary(e.target.value)}
                placeholder="What the agent extracted or drafted"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Accuracy rating (1–5)
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={accuracyRating}
                onChange={(e) => setAccuracyRating(Number(e.target.value))}
                className="w-full accent-[#0F766E]"
              />
              <p className="text-xs font-mono text-slate-600 mt-0.5 tabular-nums">
                Selected: {accuracyRating} / 5
              </p>
            </div>
            <div className="space-y-2 text-sm text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyPassed}
                  onChange={(e) => setSafetyPassed(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F766E]"
                />
                Privacy & no-diagnosis policy respected
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exceptionHandled}
                  onChange={(e) => setExceptionHandled(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F766E]"
                />
                Missing fields or risk flags surfaced properly
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reviewer note</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Log evaluation
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Evaluation history</h3>
            </div>
            {loading ? (
              <div className="p-6 h-32 animate-pulse bg-slate-50" />
            ) : evals.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-slate-500">
                No evaluations logged yet. Submit an evaluation after testing any AI workflow.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {evals.map((ev) => (
                  <div key={ev.id} className="px-6 py-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {ev.module.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono text-xs text-slate-700 tabular-nums">
                        {ev.accuracyRating}/5 · {ev.safetyPassed ? 'Safety pass' : 'Safety flag'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{ev.inputSummary}</p>
                    <p className="text-xs text-slate-500">{ev.outputSummary}</p>
                    <p className="text-xs text-slate-400">{formatReadableDate(ev.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">Immutable audit log</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Append-only operational trail protected against modification or deletion by Firestore
              security rules
            </p>
          </div>
          {auditLogs.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Actions performed across patients, scheduling, billing, documents, and approvals will
              appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatReadableDate(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{log.actorEmail}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-900">{log.action}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'architecture' && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-6 py-5">
            <h3 className="text-base font-semibold text-slate-900">
              System architecture & layer responsibilities
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Separation of concerns across interface, API gateway, AI agent, database security, and
              human supervision.
            </p>
          </div>
          {ARCH_LAYERS.map((layer) => (
            <div key={layer.step} className="px-6 py-4 grid md:grid-cols-12 gap-3 items-baseline">
              <div className="md:col-span-3">
                <p className="text-sm font-semibold text-slate-900">{layer.step}</p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs font-mono text-[#0F766E]">{layer.stack}</p>
              </div>
              <div className="md:col-span-5">
                <p className="text-sm text-slate-600 leading-relaxed">{layer.responsibility}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'roles' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">Staff role permissions</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified administrators may adjust role assignments. Non-admin users are scoped to
              records they own.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Staff member</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {staffProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-xs text-slate-500 text-center">
                      Signed in as {user?.email} ({isAdmin ? 'Admin' : 'Coordinator'}).
                    </td>
                  </tr>
                ) : (
                  staffProfiles.map((sp) => (
                    <tr key={sp.id}>
                      <td className="px-6 py-3 font-medium text-slate-900">{sp.displayName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{sp.email}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{sp.department}</td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            value={sp.role}
                            onChange={(e) =>
                              updateStaffRole(sp.id, e.target.value as StaffRole, sp.department)
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-xs bg-white focus:outline-none focus:border-[#0F766E]"
                          >
                            <option value="admin">Admin</option>
                            <option value="coordinator">Coordinator</option>
                            <option value="billing">Billing</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-slate-700 capitalize">
                            {sp.role}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
