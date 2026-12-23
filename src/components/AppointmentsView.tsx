import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Loader2, MessageSquare, Plus, X } from 'lucide-react';
import { aiApi } from '../lib/aiApi';
import {
  createAppointment,
  formatReadableDate,
  saveAppointmentReminderAndQueue,
  updateAppointmentState,
} from '../lib/data';
import {
  GENERATED_ASSETS,
  type AppointmentRecord,
  type AppointmentStatus,
  type PatientRecord,
} from '../types';
import { StatusText } from './StatusText';

interface Props {
  appointments: AppointmentRecord[];
  patients: PatientRecord[];
  loading: boolean;
}

const PROVIDERS = [
  { name: 'Dr. E. Thorne', dept: 'Internal Medicine', role: 'Attending Physician', avatar: GENERATED_ASSETS.avatarPhysician },
  { name: 'Sarah Jenkins', dept: 'Patient Access', role: 'Intake Coordinator', avatar: GENERATED_ASSETS.avatarCoordinator },
];

export function AppointmentsView({ appointments, patients, loading }: Props) {
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');
  const [showSchedule, setShowSchedule] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentRecord | null>(null);
  const [newSlot, setNewSlot] = useState('');
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Schedule form state
  const [patientId, setPatientId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [providerName, setProviderName] = useState('Dr. E. Thorne');
  const [department, setDepartment] = useState('Internal Medicine');
  const [scheduledAt, setScheduledAt] = useState('2026-12-26T10:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [visitType, setVisitType] = useState('Follow-up Visit');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return appointments
      .filter((a) => statusFilter === 'all' || a.status === statusFilter)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }, [appointments, statusFilter]);

  const hasConflict = (prov: string, slot: string, ignoreId?: string) =>
    appointments.some(
      (a) =>
        a.id !== ignoreId &&
        a.providerName === prov &&
        a.scheduledAt === slot &&
        a.status !== 'cancelled'
    );

  const handleSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const chosenPatient = patients.find((p) => p.id === patientId);
    const finalName = chosenPatient?.fullName || patientName.trim();
    if (!finalName || !scheduledAt) {
      setActionError('Select or enter a patient name and date/time.');
      return;
    }
    if (hasConflict(providerName, scheduledAt)) {
      setActionError(`${providerName} already has an appointment at that exact time slot.`);
      return;
    }
    setSaving(true);
    try {
      await createAppointment({
        patientId: chosenPatient?.id || `walkin-${Date.now().toString().slice(-6)}`,
        patientName: finalName,
        providerName,
        department,
        scheduledAt,
        durationMinutes,
        visitType,
        status: 'scheduled',
        reminderStatus: 'none',
        notes: notes.trim() || undefined,
      });
      setShowSchedule(false);
      setNotice(`Appointment scheduled for ${finalName}.`);
      setNotes('');
      setPatientName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to schedule appointment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDraftReminder = async (apt: AppointmentRecord) => {
    setDraftingId(apt.id);
    setActionError(null);
    setNotice(null);
    try {
      const draft = await aiApi.draftReminder({
        patientName: apt.patientName,
        providerName: apt.providerName,
        department: apt.department,
        scheduledAt: apt.scheduledAt,
        visitType: apt.visitType,
        notes: apt.notes,
      });
      await saveAppointmentReminderAndQueue({
        appointmentId: apt.id,
        patientName: apt.patientName,
        draftText: draft.smsMessage,
        policyRationale: draft.policyRationale,
        riskLevel: draft.riskLevel,
        piiDetected: draft.piiDetected,
      });
      setNotice(`AI reminder drafted for ${apt.patientName} and sent to Approval Queue.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not draft reminder.');
    } finally {
      setDraftingId(null);
    }
  };

  const handleReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !newSlot) return;
    if (hasConflict(rescheduleTarget.providerName, newSlot, rescheduleTarget.id)) {
      setActionError('Selected slot conflicts with another booking for this provider.');
      return;
    }
    try {
      await updateAppointmentState(rescheduleTarget.id, {
        scheduledAt: newSlot,
        status: 'rescheduled',
      });
      setRescheduleTarget(null);
      setNotice(`Rescheduled ${rescheduleTarget.patientName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not reschedule appointment.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Care Team Strip */}
      <section className="grid sm:grid-cols-2 gap-4">
        {PROVIDERS.map((prov) => {
          const count = appointments.filter(
            (a) => a.providerName === prov.name && a.status !== 'cancelled'
          ).length;
          return (
            <div
              key={prov.name}
              className="bg-white border border-slate-200 rounded-lg p-4 flex items-center gap-4"
            >
              <img
                src={prov.avatar}
                alt={prov.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-md object-cover bg-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{prov.name}</p>
                <p className="text-xs text-slate-500 truncate">
                  {prov.role} · {prov.dept}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{count}</p>
                <p className="text-xs text-slate-500">active slots</p>
              </div>
            </div>
          );
        })}
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
          {(
            [
              ['all', 'All'],
              ['scheduled', 'Scheduled'],
              ['confirmed', 'Confirmed'],
              ['rescheduled', 'Rescheduled'],
              ['completed', 'Completed'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                statusFilter === key ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setActionError(null);
            setShowSchedule(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Schedule appointment
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md px-4 py-2.5">
          {notice}
        </div>
      )}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-md px-4 py-2.5">
          {actionError}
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
            <p className="text-sm font-medium text-slate-900">No appointments in this view</p>
            <p className="text-xs text-slate-500 mt-1">
              Schedule a visit and draft HIPAA-conscious reminders for approval before sending.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Date & time</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Visit type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reminder</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((apt) => {
                  const locked = apt.status === 'completed' || apt.status === 'cancelled';
                  return (
                    <tr key={apt.id} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatReadableDate(apt.scheduledAt)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{apt.patientName}</td>
                      <td className="px-4 py-3 text-slate-600">{apt.providerName}</td>
                      <td className="px-4 py-3 text-slate-600">{apt.visitType}</td>
                      <td className="px-4 py-3">
                        <StatusText value={apt.status} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusText value={apt.reminderStatus} />
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {!locked && (
                            <>
                              <button
                                type="button"
                                disabled={draftingId === apt.id}
                                onClick={() => handleDraftReminder(apt)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                {draftingId === apt.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <MessageSquare className="w-3.5 h-3.5" />
                                )}
                                Draft reminder
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionError(null);
                                  setRescheduleTarget(apt);
                                  setNewSlot(apt.scheduledAt);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                                Reschedule
                              </button>
                              <button
                                type="button"
                                onClick={() => updateAppointmentState(apt.id, { status: 'completed' })}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Complete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Schedule Modal */}
      {showSchedule && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">Schedule appointment</h3>
              <button
                type="button"
                onClick={() => setShowSchedule(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSchedule} className="mt-4 space-y-4">
              {patients.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select registered patient
                  </label>
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="">Choose a patient or enter below</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.mrn})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {!patientId && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Patient name *
                  </label>
                  <input
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Provider</label>
                  <select
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="Dr. E. Thorne">Dr. E. Thorne</option>
                    <option value="Sarah Jenkins">Sarah Jenkins</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date & time</label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={10}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Visit type</label>
                <input
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Internal scheduling notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSchedule(false)}
                  className="px-4 py-2 text-sm text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Reschedule {rescheduleTarget.patientName}
            </h3>
            <form onSubmit={handleReschedule} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New date & time
                </label>
                <input
                  type="datetime-local"
                  value={newSlot}
                  onChange={(e) => setNewSlot(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#0D625B] cursor-pointer"
                >
                  Save new time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
