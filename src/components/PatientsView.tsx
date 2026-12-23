import { useMemo, useState, type FormEvent } from 'react';
import { Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { aiApi, type ParsedIntakeResult } from '../lib/aiApi';
import { createPatient, deletePatient, updatePatientStatus } from '../lib/data';
import type { PatientRecord, PatientStatus } from '../types';
import { StatusText } from './StatusText';

interface Props {
  patients: PatientRecord[];
  loading: boolean;
}

const SAMPLE_INTAKE =
  'New patient Maria Lopez, DOB 1990-04-15, phone 555-309-8841, email maria.lopez@example.org. Insured with Cigna PPO, policy #CIG-772190, group #G-901. Visiting for persistent migraine follow-up and referral paperwork. Emergency contact: Carlos Lopez (555-309-8842). Consent form signed at kiosk.';

export function PatientsView({ patients, loading }: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PatientStatus>('all');
  const [showModal, setShowModal] = useState(false);
  const [selected, setSelected] = useState<PatientRecord | null>(null);
  const [mode, setMode] = useState<'ai' | 'manual'>('ai');

  // Intake AI parser state
  const [rawIntake, setRawIntake] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedMeta, setParsedMeta] = useState<ParsedIntakeResult | null>(null);

  // Patient form fields
  const [fullName, setFullName] = useState('');
  const [mrn, setMrn] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [insurancePolicyNo, setInsurancePolicyNo] = useState('');
  const [insuranceGroupNo, setInsuranceGroupNo] = useState('');
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [consentSigned, setConsentSigned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        p.insuranceProvider.toLowerCase().includes(q)
      );
    });
  }, [patients, search, statusFilter]);

  const resetForm = () => {
    setFullName('');
    setMrn(`MRN-${Math.floor(100000 + Math.random() * 900000)}`);
    setDob('');
    setPhone('');
    setEmail('');
    setInsuranceProvider('');
    setInsurancePolicyNo('');
    setInsuranceGroupNo('');
    setReasonForVisit('');
    setEmergencyContact('');
    setConsentSigned(false);
    setRawIntake('');
    setParsedMeta(null);
    setParseError(null);
    setFormError(null);
  };

  const openModal = () => {
    resetForm();
    setShowModal(true);
  };

  const handleParse = async () => {
    if (rawIntake.trim().length < 5) return;
    setParsing(true);
    setParseError(null);
    try {
      const res = await aiApi.parseIntake(rawIntake.trim());
      setParsedMeta(res);
      setFullName(res.fullName || '');
      setDob(res.dob || '');
      setPhone(res.phone || '');
      setEmail(res.email || '');
      setInsuranceProvider(res.insuranceProvider || '');
      setInsurancePolicyNo(res.insurancePolicyNo || '');
      setInsuranceGroupNo(res.insuranceGroupNo || '');
      setReasonForVisit(res.reasonForVisit || '');
      setEmergencyContact(res.emergencyContact || '');
      setConsentSigned(Boolean(res.consentSigned));
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse intake text.');
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !dob.trim() || !phone.trim() || !insuranceProvider.trim()) {
      setFormError('Full name, date of birth, phone, and insurance provider are required.');
      return;
    }
    setSaving(true);
    try {
      await createPatient({
        fullName,
        mrn: mrn || `MRN-${Date.now().toString().slice(-6)}`,
        dob,
        phone,
        email,
        insuranceProvider,
        insurancePolicyNo,
        insuranceGroupNo,
        reasonForVisit,
        emergencyContact,
        consentSigned,
        intakeSource: parsedMeta ? 'ai_intake' : 'manual',
        status: consentSigned && insurancePolicyNo ? 'active' : 'pending_verification',
        intakeNotes: rawIntake ? rawIntake.slice(0, 1500) : undefined,
      });
      setShowModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save patient record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, MRN, or payer"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md w-64 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            {(
              [
                ['all', 'All'],
                ['active', 'Active'],
                ['pending_verification', 'Pending'],
                ['inactive', 'Inactive'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register patient
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-9 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No patient records match</p>
            <p className="text-xs text-slate-500 mt-1">
              Register a new patient manually or parse an unstructured intake note with AI.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-4 py-3">MRN</th>
                  <th className="px-4 py-3">DOB</th>
                  <th className="px-4 py-3">Insurance Payer</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900">{p.fullName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {p.mrn}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {p.dob}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.insuranceProvider}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.consentSigned ? 'Signed' : 'Missing'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {p.intakeSource.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText value={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Patient detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-md bg-white h-full border-l border-slate-200 p-6 overflow-y-auto flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{selected.fullName}</h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                  {selected.mrn} · DOB {selected.dob}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close patient details"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-4 text-sm flex-1">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <div className="mt-1">
                    <StatusText value={selected.status} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Consent</p>
                  <p className="mt-1 text-slate-900">
                    {selected.consentSigned ? 'Signed' : 'Pending signature'}
                  </p>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <p className="text-xs text-slate-500">Contact</p>
                <p className="text-slate-900">{selected.phone}</p>
                {selected.email && <p className="text-slate-600">{selected.email}</p>}
                {selected.emergencyContact && (
                  <p className="text-xs text-slate-500">Emergency: {selected.emergencyContact}</p>
                )}
              </div>
              <div className="border-t border-slate-100 pt-4 space-y-1">
                <p className="text-xs text-slate-500">Insurance coverage</p>
                <p className="text-slate-900 font-medium">{selected.insuranceProvider}</p>
                <p className="text-xs font-mono text-slate-600 tabular-nums">
                  Policy {selected.insurancePolicyNo || 'Not provided'}
                  {selected.insuranceGroupNo ? ` · Group ${selected.insuranceGroupNo}` : ''}
                </p>
              </div>
              {selected.reasonForVisit && (
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500 mb-1">Reason for visit</p>
                  <p className="text-slate-700 leading-relaxed">{selected.reasonForVisit}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={async () => {
                  await updatePatientStatus(
                    selected.id,
                    selected.status === 'active' ? 'pending_verification' : 'active',
                    true
                  );
                  setSelected(null);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] cursor-pointer whitespace-nowrap"
              >
                {selected.status === 'active' ? 'Mark pending' : 'Verify & activate'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deletePatient(selected.id, selected.fullName);
                  setSelected(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register Patient Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">Register patient</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md mt-4 w-fit">
              <button
                type="button"
                onClick={() => setMode('ai')}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  mode === 'ai' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                AI intake parser
              </button>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  mode === 'manual' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                Manual entry
              </button>
            </div>

            {mode === 'ai' && (
              <div className="mt-4 pb-5 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Paste call note, referral summary, or intake message
                  </label>
                  <button
                    type="button"
                    onClick={() => setRawIntake(SAMPLE_INTAKE)}
                    className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                  >
                    Insert sample note
                  </button>
                </div>
                <textarea
                  value={rawIntake}
                  onChange={(e) => setRawIntake(e.target.value)}
                  rows={3}
                  placeholder="Paste unstructured patient registration details…"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleParse}
                    disabled={parsing || rawIntake.trim().length < 5}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {parsing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Extract fields with AI
                  </button>
                  {parsedMeta && (
                    <span className="text-xs text-slate-600">
                      Confidence: {parsedMeta.confidenceLabel}
                      {parsedMeta.missingFields.length > 0
                        ? ` · Missing: ${parsedMeta.missingFields.join(', ')}`
                        : ' · All key fields captured'}
                    </span>
                  )}
                </div>
                {parseError && <p className="text-xs text-red-700">{parseError}</p>}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">MRN</label>
                  <input
                    value={mrn}
                    onChange={(e) => setMrn(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date of birth *</label>
                  <input
                    required
                    type="text"
                    placeholder="YYYY-MM-DD"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Insurance provider *
                  </label>
                  <input
                    required
                    value={insuranceProvider}
                    onChange={(e) => setInsuranceProvider(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Policy number</label>
                  <input
                    value={insurancePolicyNo}
                    onChange={(e) => setInsurancePolicyNo(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Group number</label>
                  <input
                    value={insuranceGroupNo}
                    onChange={(e) => setInsuranceGroupNo(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reason for visit</label>
                <input
                  value={reasonForVisit}
                  onChange={(e) => setReasonForVisit(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Emergency contact</label>
                <input
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentSigned}
                  onChange={(e) => setConsentSigned(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                />
                Patient intake and privacy consent signed
              </label>

              {formError && <p className="text-xs text-red-700">{formError}</p>}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save patient
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
