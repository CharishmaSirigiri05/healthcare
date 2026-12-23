import { useState, type FormEvent } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, Database, Loader2, Send } from 'lucide-react';
import { aiApi, type TriageResult } from '../lib/aiApi';
import { seedSampleClinicData } from '../lib/data';
import type {
  AdminDocumentRecord,
  AppointmentRecord,
  ApprovalRecord,
  BillingInquiryRecord,
  NavSection,
  PatientRecord,
} from '../types';
import { RiskText, StatusText } from './StatusText';

interface Props {
  patients: PatientRecord[];
  appointments: AppointmentRecord[];
  billing: BillingInquiryRecord[];
  documents: AdminDocumentRecord[];
  approvals: ApprovalRecord[];
  onNavigate: (section: NavSection) => void;
  loading: boolean;
}

export function OverviewView({
  patients,
  appointments,
  billing,
  documents,
  approvals,
  onNavigate,
  loading,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const openBilling = billing.filter((b) => b.status !== 'resolved');
  const flaggedDocs = documents.filter((d) => d.status === 'needs_review');
  const totalEmpty =
    !loading &&
    patients.length === 0 &&
    appointments.length === 0 &&
    billing.length === 0 &&
    documents.length === 0 &&
    approvals.length === 0;

  const chartData = [
    { name: 'Patients', total: patients.length, review: patients.filter((p) => p.status === 'pending_verification').length },
    { name: 'Visits', total: appointments.length, review: appointments.filter((a) => a.reminderStatus === 'pending_approval').length },
    { name: 'Billing', total: billing.length, review: billing.filter((b) => b.status === 'pending_approval' || b.status === 'escalated').length },
    { name: 'Documents', total: documents.length, review: flaggedDocs.length },
    { name: 'Approvals', total: approvals.length, review: pendingApprovals.length },
  ];

  const handleSeed = async () => {
    setSeeding(true);
    setSeedError(null);
    try {
      await seedSampleClinicData();
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Unable to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleTriage = async (e: FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 3) return;
    setTriageLoading(true);
    setTriageError(null);
    try {
      const statsSummary = `Patients: ${patients.length}, Appointments: ${appointments.length}, Open billing: ${openBilling.length}, Docs needing review: ${flaggedDocs.length}, Pending approvals: ${pendingApprovals.length}`;
      const res = await aiApi.triage({ prompt: prompt.trim(), statsSummary });
      setTriageResult(res);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Unable to triage request.');
    } finally {
      setTriageLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {totalEmpty && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Your clinic workspace is ready
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Register a patient manually or with AI intake parsing, or load 10 synthetic sample
              records (patients, appointments, billing inquiries, referral document, and pending
              approvals) to explore every workflow immediately.
            </p>
            {seedError && <p className="text-xs text-red-700 mt-2">{seedError}</p>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              Load sample clinic data
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI row separated by hairline dividers */}
      <section className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {[
          { label: 'Registered patients', value: patients.length, note: `${patients.filter((p) => p.status === 'pending_verification').length} pending verification`, target: 'patients' as NavSection },
          { label: 'Appointments', value: appointments.length, note: `${appointments.filter((a) => a.reminderStatus === 'pending_approval').length} reminders waiting`, target: 'appointments' as NavSection },
          { label: 'Open billing inquiries', value: openBilling.length, note: `${billing.filter((b) => b.priority === 'high' && b.status !== 'resolved').length} high priority`, target: 'billing' as NavSection },
          { label: 'Processed documents', value: documents.length, note: `${flaggedDocs.length} need review`, target: 'documents' as NavSection },
          { label: 'Pending approvals', value: pendingApprovals.length, note: 'Human sign-off queue', target: 'approvals' as NavSection },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.target)}
            className="p-5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {loading ? '—' : kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 truncate">{kpi.note}</p>
          </button>
        ))}
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Operational volume chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Workflow volume overview</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total records vs. items awaiting staff verification or approval
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span>Total records</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0F766E] font-medium">Needs review</span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #E2E8F0',
                    boxShadow: 'none',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="total" name="Total records" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="review" name="Needs review" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* AI Administrative Coordinator */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-slate-900">Administrative triage assistant</h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Describe a front-desk, scheduling, billing, or document task to get a controlled workflow
            plan and required privacy checks.
          </p>
          <form onSubmit={handleTriage} className="mt-4 space-y-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Example: A patient called asking why their cardiology claim was denied and wants to reschedule next Tuesday's follow-up."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">Zero server retention enabled</span>
              <button
                type="submit"
                disabled={triageLoading || prompt.trim().length < 3}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {triageLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Plan workflow
              </button>
            </div>
          </form>

          {triageError && (
            <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
              {triageError}
            </p>
          )}

          {triageResult && (
            <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#0F766E]">
                  Recommended module: {triageResult.recommendedModule}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(triageResult.recommendedModule)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-900 hover:text-[#0F766E] cursor-pointer whitespace-nowrap"
                >
                  Open module
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{triageResult.summary}</p>
              <ol className="space-y-1.5 text-xs text-slate-600 list-decimal pl-4">
                {triageResult.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              <p className="text-xs text-amber-800 pt-2 border-t border-slate-100">
                Guardrail: {triageResult.guardrailNote}
                {triageResult.requiresHumanApproval ? ' · Human approval required.' : ''}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Pending Human Approval Preview Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pending human approvals</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              AI-drafted outreach, billing responses, and flagged exceptions waiting for staff review
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F766E] hover:text-[#0D625B] whitespace-nowrap cursor-pointer"
          >
            Review queue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-slate-600">No items currently waiting for approval.</p>
            <p className="text-xs text-slate-500 mt-1">
              Draft an appointment reminder, billing reply, or document scan to populate this queue.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Item</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pendingApprovals.slice(0, 6).map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onNavigate('approvals')}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900">{item.title}</td>
                    <td className="px-4 py-3 text-slate-700">{item.patientName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {item.sourceType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <RiskText level={item.riskLevel} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusText value={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
