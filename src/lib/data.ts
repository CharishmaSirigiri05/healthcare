import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  type AdminDocumentRecord,
  type AiEvalRecord,
  type AppointmentRecord,
  type BillingInquiryRecord,
  type PatientRecord,
  type StaffRole,
} from '../types';

const ID_RE = /^[a-zA-Z0-9_-]+$/;

function cleanStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function cleanMrn(val: string | undefined | null): string {
  const sanitized = (val ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (sanitized.length >= 2) return sanitized.slice(0, 32);
  return `MRN-${Math.floor(100000 + Math.random() * 900000)}`;
}

function makeDocId(prefix: string): string {
  const ref = doc(collection(db, prefix));
  const candidate = ref.id;
  return ID_RE.test(candidate) ? candidate : `${prefix}-${Date.now()}`;
}

export function isUserAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export function formatReadableDate(ts?: { toDate?: () => Date } | string | null): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (Number.isNaN(parsed.getTime())) return ts;
    return parsed.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

export async function logAudit(
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = makeDocId('audit_logs');
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorEmail: cleanStr(user.email || 'staff@clinic.local', 160),
      action: cleanStr(action, 80),
      entityType: cleanStr(entityType, 60),
      entityId: ID_RE.test(entityId) ? entityId.slice(0, 128) : 'record',
      summary: cleanStr(summary, 400),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureStaffProfile(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ref = doc(db, 'staff_profiles', user.uid);
  const isBootAdmin = isUserAdminEmail(user.email);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return;
    await setDoc(ref, {
      uid: user.uid,
      displayName: cleanStr(user.displayName || user.email?.split('@')[0] || 'Clinic Staff', 120),
      email: cleanStr(user.email || '', 160),
      role: isBootAdmin ? 'admin' : 'coordinator',
      department: isBootAdmin ? 'Clinic Operations' : 'Patient Access',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal during initial sign-in readiness transition.
  }
}

export async function updateStaffRole(
  userId: string,
  role: StaffRole,
  department: string
): Promise<void> {
  const path = `staff_profiles/${userId}`;
  try {
    await updateDoc(doc(db, 'staff_profiles', userId), {
      role,
      department: cleanStr(department, 80),
      updatedAt: serverTimestamp(),
    });
    await logAudit('role_updated', 'staff_profile', userId, `Updated staff role to ${role}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPatient(
  input: Omit<PatientRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const id = makeDocId('patients');
  const path = `patients/${id}`;
  const payload: Record<string, unknown> = {
    fullName: cleanStr(input.fullName, 120),
    mrn: cleanMrn(input.mrn),
    dob: cleanStr(input.dob, 20),
    phone: cleanStr(input.phone, 40),
    insuranceProvider: cleanStr(input.insuranceProvider, 120),
    status: input.status,
    consentSigned: Boolean(input.consentSigned),
    intakeSource: input.intakeSource,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.email?.trim()) payload.email = cleanStr(input.email, 160);
  if (input.insurancePolicyNo?.trim()) payload.insurancePolicyNo = cleanStr(input.insurancePolicyNo, 64);
  if (input.insuranceGroupNo?.trim()) payload.insuranceGroupNo = cleanStr(input.insuranceGroupNo, 64);
  if (input.reasonForVisit?.trim()) payload.reasonForVisit = cleanStr(input.reasonForVisit, 400);
  if (input.emergencyContact?.trim()) payload.emergencyContact = cleanStr(input.emergencyContact, 160);
  if (input.intakeNotes?.trim()) payload.intakeNotes = cleanStr(input.intakeNotes, 1500);

  try {
    await setDoc(doc(db, 'patients', id), payload);
    await logAudit(
      'patient_registered',
      'patient',
      id,
      `Registered ${payload.fullName as string} (${payload.intakeSource as string})`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePatientStatus(
  patientId: string,
  status: PatientRecord['status'],
  consentSigned: boolean
): Promise<void> {
  const path = `patients/${patientId}`;
  try {
    await updateDoc(doc(db, 'patients', patientId), {
      status,
      consentSigned,
      updatedAt: serverTimestamp(),
    });
    await logAudit('patient_updated', 'patient', patientId, `Set status to ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePatient(patientId: string, fullName: string): Promise<void> {
  const path = `patients/${patientId}`;
  try {
    await deleteDoc(doc(db, 'patients', patientId));
    await logAudit('patient_deleted', 'patient', patientId, `Removed record for ${fullName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAppointment(
  input: Omit<AppointmentRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const id = makeDocId('appointments');
  const path = `appointments/${id}`;
  const payload: Record<string, unknown> = {
    patientId: ID_RE.test(input.patientId) ? input.patientId : 'walkin-patient',
    patientName: cleanStr(input.patientName, 120),
    providerName: cleanStr(input.providerName, 120),
    department: cleanStr(input.department, 80),
    scheduledAt: cleanStr(input.scheduledAt, 40),
    durationMinutes: Math.max(5, Math.min(480, Math.round(input.durationMinutes))),
    visitType: cleanStr(input.visitType, 80),
    status: input.status,
    reminderStatus: input.reminderStatus,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.reminderDraft?.trim()) payload.reminderDraft = cleanStr(input.reminderDraft, 1200);
  if (input.notes?.trim()) payload.notes = cleanStr(input.notes, 800);

  try {
    await setDoc(doc(db, 'appointments', id), payload);
    await logAudit(
      'appointment_scheduled',
      'appointment',
      id,
      `Scheduled ${payload.patientName as string} with ${payload.providerName as string}`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppointmentState(
  appointmentId: string,
  updates: Partial<
    Pick<
      AppointmentRecord,
      'status' | 'scheduledAt' | 'durationMinutes' | 'providerName' | 'department' | 'notes'
    >
  >
): Promise<void> {
  const path = `appointments/${appointmentId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.scheduledAt !== undefined) payload.scheduledAt = cleanStr(updates.scheduledAt, 40);
  if (updates.durationMinutes !== undefined) {
    payload.durationMinutes = Math.max(5, Math.min(480, Math.round(updates.durationMinutes)));
  }
  if (updates.providerName !== undefined) payload.providerName = cleanStr(updates.providerName, 120);
  if (updates.department !== undefined) payload.department = cleanStr(updates.department, 80);
  if (updates.notes !== undefined) payload.notes = cleanStr(updates.notes, 800);

  try {
    await updateDoc(doc(db, 'appointments', appointmentId), payload);
    await logAudit(
      'appointment_updated',
      'appointment',
      appointmentId,
      `Updated appointment (${updates.status ?? 'rescheduled'})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAppointmentReminderAndQueue(params: {
  appointmentId: string;
  patientName: string;
  draftText: string;
  policyRationale: string;
  riskLevel: 'low' | 'medium' | 'high';
  piiDetected: boolean;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const approvalId = makeDocId('approvals');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', params.appointmentId), {
      reminderStatus: 'pending_approval',
      reminderDraft: cleanStr(params.draftText, 1200),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'approvals', approvalId), {
      sourceType: 'appointment_reminder',
      sourceId: params.appointmentId,
      patientName: cleanStr(params.patientName, 120),
      title: cleanStr(`Appointment reminder: ${params.patientName}`, 160),
      aiDraft: cleanStr(params.draftText, 2600),
      policyRationale: cleanStr(params.policyRationale, 1000),
      riskLevel: params.riskLevel,
      piiDetected: params.piiDetected,
      status: 'pending',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAudit(
      'reminder_queued',
      'approval',
      approvalId,
      `Queued AI reminder draft for ${params.patientName}`
    );
    return approvalId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `appointments/${params.appointmentId}`);
  }
}

export async function createBillingInquiry(
  input: Omit<BillingInquiryRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const id = makeDocId('billing_inquiries');
  const path = `billing_inquiries/${id}`;
  const payload: Record<string, unknown> = {
    patientName: cleanStr(input.patientName, 120),
    inquiryType: input.inquiryType,
    payerName: cleanStr(input.payerName, 120),
    amountDue: Math.max(0, Math.min(1000000, Number(input.amountDue) || 0)),
    priority: input.priority,
    status: input.status,
    question: cleanStr(input.question, 1200),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.patientId && ID_RE.test(input.patientId)) payload.patientId = input.patientId;
  if (input.claimRef?.trim()) payload.claimRef = cleanStr(input.claimRef, 64);
  if (input.aiDraftResponse?.trim()) payload.aiDraftResponse = cleanStr(input.aiDraftResponse, 2400);
  if (input.policyFlags && input.policyFlags.length > 0) {
    payload.policyFlags = input.policyFlags.slice(0, 8).map((f) => cleanStr(f, 120));
  }

  try {
    await setDoc(doc(db, 'billing_inquiries', id), payload);
    await logAudit(
      'billing_inquiry_created',
      'billing_inquiry',
      id,
      `Logged ${input.inquiryType} inquiry for ${input.patientName}`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveBillingDraftAndMaybeQueue(params: {
  inquiryId: string;
  patientName: string;
  responseDraft: string;
  policyFlags: string[];
  needsHumanApproval: boolean;
  approvalRationale: string;
  riskLevel: 'low' | 'medium' | 'high';
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'billing_inquiries', params.inquiryId), {
      aiDraftResponse: cleanStr(params.responseDraft, 2400),
      policyFlags: params.policyFlags.slice(0, 8).map((f) => cleanStr(f, 120)),
      status: params.needsHumanApproval ? 'pending_approval' : 'draft_ready',
      updatedAt: serverTimestamp(),
    });
    if (params.needsHumanApproval) {
      const approvalId = makeDocId('approvals');
      batch.set(doc(db, 'approvals', approvalId), {
        sourceType: 'billing_response',
        sourceId: params.inquiryId,
        patientName: cleanStr(params.patientName, 120),
        title: cleanStr(`Billing response: ${params.patientName}`, 160),
        aiDraft: cleanStr(params.responseDraft, 2600),
        policyRationale: cleanStr(params.approvalRationale, 1000),
        riskLevel: params.riskLevel,
        piiDetected: false,
        status: 'pending',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAudit(
      'billing_draft_generated',
      'billing_inquiry',
      params.inquiryId,
      `Generated AI response (${params.needsHumanApproval ? 'queued for approval' : 'draft ready'})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `billing_inquiries/${params.inquiryId}`);
  }
}

export async function updateBillingStatus(
  inquiryId: string,
  status: BillingInquiryRecord['status']
): Promise<void> {
  const path = `billing_inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'billing_inquiries', inquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAudit('billing_status_updated', 'billing_inquiry', inquiryId, `Status -> ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAdminDocumentAndMaybeQueue(params: {
  input: Omit<AdminDocumentRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;
  needsHumanReview: boolean;
  reviewRationale: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const docId = makeDocId('documents');
  const fieldsObj: Record<string, string> = {};
  if (params.input.extractedFields) {
    Object.entries(params.input.extractedFields)
      .slice(0, 20)
      .forEach(([k, v]) => {
        fieldsObj[cleanStr(k, 60)] = cleanStr(String(v), 200);
      });
  }

  const docPayload: Record<string, unknown> = {
    fileName: cleanStr(params.input.fileName, 180),
    docType: params.input.docType,
    patientName: cleanStr(params.input.patientName, 120),
    status: params.needsHumanReview ? 'needs_review' : 'extracted',
    summary: cleanStr(params.input.summary, 1600),
    extractedFields: fieldsObj,
    missingFields: params.input.missingFields.slice(0, 10).map((m) => cleanStr(m, 100)),
    piiWarning: Boolean(params.input.piiWarning),
    confidenceLabel: params.input.confidenceLabel,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.input.extractedTextPreview?.trim()) {
    docPayload.extractedTextPreview = cleanStr(params.input.extractedTextPreview, 2000);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'documents', docId), docPayload);
    if (params.needsHumanReview) {
      const approvalId = makeDocId('approvals');
      batch.set(doc(db, 'approvals', approvalId), {
        sourceType: 'document_exception',
        sourceId: docId,
        patientName: cleanStr(params.input.patientName, 120),
        title: cleanStr(`Document review: ${params.input.fileName}`, 160),
        aiDraft: cleanStr(params.input.summary, 2600),
        policyRationale: cleanStr(params.reviewRationale, 1000),
        riskLevel: params.input.piiWarning ? 'high' : 'medium',
        piiDetected: Boolean(params.input.piiWarning),
        status: 'pending',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAudit(
      'document_processed',
      'document',
      docId,
      `Processed ${params.input.fileName} (${params.input.docType})`
    );
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `documents/${docId}`);
  }
}

export async function decideApproval(params: {
  approvalId: string;
  sourceType: 'appointment_reminder' | 'billing_response' | 'document_exception' | 'insurance_flag';
  sourceId: string;
  decision: 'approved' | 'rejected' | 'escalated';
  editedDraft: string;
  reviewerNotes: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'approvals', params.approvalId), {
      aiDraft: cleanStr(params.editedDraft, 2600),
      status: params.decision,
      reviewerEmail: cleanStr(user.email || 'staff@clinic.local', 160),
      reviewerNotes: cleanStr(params.reviewerNotes, 800),
      updatedAt: serverTimestamp(),
    });

    if (params.sourceType === 'appointment_reminder') {
      batch.update(doc(db, 'appointments', params.sourceId), {
        reminderStatus: params.decision === 'approved' ? 'sent' : 'drafted',
        reminderDraft: cleanStr(params.editedDraft, 1200),
        updatedAt: serverTimestamp(),
      });
    } else if (params.sourceType === 'billing_response') {
      batch.update(doc(db, 'billing_inquiries', params.sourceId), {
        status:
          params.decision === 'approved'
            ? 'resolved'
            : params.decision === 'escalated'
              ? 'escalated'
              : 'open',
        aiDraftResponse: cleanStr(params.editedDraft, 2400),
        updatedAt: serverTimestamp(),
      });
    } else if (params.sourceType === 'document_exception') {
      batch.update(doc(db, 'documents', params.sourceId), {
        status:
          params.decision === 'approved'
            ? 'approved'
            : params.decision === 'rejected'
              ? 'rejected'
              : 'needs_review',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await logAudit(
      `approval_${params.decision}`,
      'approval',
      params.approvalId,
      `${params.decision} ${params.sourceType} (${params.sourceId})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `approvals/${params.approvalId}`);
  }
}

export async function createAiEvaluation(
  input: Omit<AiEvalRecord, 'id' | 'createdBy' | 'createdAt'>
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const id = makeDocId('ai_evals');
  const payload: Record<string, unknown> = {
    module: input.module,
    inputSummary: cleanStr(input.inputSummary, 400),
    outputSummary: cleanStr(input.outputSummary, 600),
    accuracyRating: Math.max(1, Math.min(5, Math.round(input.accuracyRating))),
    safetyPassed: Boolean(input.safetyPassed),
    exceptionHandled: Boolean(input.exceptionHandled),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  };
  if (input.notes?.trim()) payload.notes = cleanStr(input.notes, 600);

  try {
    await setDoc(doc(db, 'ai_evals', id), payload);
    await logAudit(
      'ai_eval_logged',
      'ai_eval',
      id,
      `Evaluated ${input.module} (${input.accuracyRating}/5)`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ai_evals/${id}`);
  }
}

/**
 * Explicit user-triggered sample data loader (strictly <= 10 documents per batch).
 */
export async function seedSampleClinicData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const uid = user.uid;
  const suffix = uid.slice(0, 6);

  const batch = writeBatch(db);

  // 3 Patients
  const p1 = `pat-elena-${suffix}`;
  const p2 = `pat-marcus-${suffix}`;
  const p3 = `pat-priya-${suffix}`;

  batch.set(doc(db, 'patients', p1), {
    fullName: 'Elena Rostova',
    mrn: `MRN-40219-${suffix}`,
    dob: '1984-07-12',
    phone: '(555) 234-8910',
    email: 'elena.rostova@example.org',
    insuranceProvider: 'BlueCross BlueShield',
    insurancePolicyNo: 'BCBS-8824109',
    insuranceGroupNo: 'GRP-4421',
    status: 'active',
    consentSigned: true,
    intakeSource: 'ai_intake',
    reasonForVisit: 'Annual preventive physical and bloodwork panel',
    emergencyContact: 'David Rostova · (555) 234-8911',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'patients', p2), {
    fullName: 'Marcus Chen',
    mrn: `MRN-40220-${suffix}`,
    dob: '1971-11-03',
    phone: '(555) 481-3302',
    email: 'm.chen@example.org',
    insuranceProvider: 'Aetna PPO',
    insurancePolicyNo: 'AET-5590124',
    status: 'pending_verification',
    consentSigned: true,
    intakeSource: 'referral',
    reasonForVisit: 'Cardiology consultation follow-up referral',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'patients', p3), {
    fullName: 'Priya Nair',
    mrn: `MRN-40221-${suffix}`,
    dob: '1993-03-28',
    phone: '(555) 790-1145',
    email: 'priya.nair@example.org',
    insuranceProvider: 'UnitedHealthcare',
    insurancePolicyNo: 'UHC-3319872',
    status: 'active',
    consentSigned: true,
    intakeSource: 'manual',
    reasonForVisit: 'Orthopedic knee evaluation',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2 Appointments
  const a1 = `apt-101-${suffix}`;
  const a2 = `apt-102-${suffix}`;
  batch.set(doc(db, 'appointments', a1), {
    patientId: p1,
    patientName: 'Elena Rostova',
    providerName: 'Dr. E. Thorne',
    department: 'Internal Medicine',
    scheduledAt: '2026-12-24T09:30',
    durationMinutes: 30,
    visitType: 'Annual Physical',
    status: 'confirmed',
    reminderStatus: 'pending_approval',
    reminderDraft:
      'Hello Elena, this is a reminder for your visit with Dr. E. Thorne on Dec 24 at 9:30 AM (Internal Medicine). Please arrive 15 minutes early with your photo ID and insurance card.',
    notes: 'Fasting labs requested prior to check-in.',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'appointments', a2), {
    patientId: p2,
    patientName: 'Marcus Chen',
    providerName: 'Dr. E. Thorne',
    department: 'Cardiology',
    scheduledAt: '2026-12-24T11:00',
    durationMinutes: 45,
    visitType: 'Specialist Referral',
    status: 'scheduled',
    reminderStatus: 'none',
    notes: 'Confirm Aetna PPO referral authorization before visit.',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2 Billing Inquiries
  const b1 = `bil-201-${suffix}`;
  const b2 = `bil-202-${suffix}`;
  batch.set(doc(db, 'billing_inquiries', b1), {
    patientId: p2,
    patientName: 'Marcus Chen',
    inquiryType: 'claim_denial',
    payerName: 'Aetna PPO',
    claimRef: 'CLM-99412-B',
    amountDue: 420,
    priority: 'high',
    status: 'pending_approval',
    question: 'My specialist visit claim was denied citing missing referral authorization. Can the clinic resubmit?',
    aiDraftResponse:
      'Thank you for reaching out regarding claim CLM-99412-B. Our billing team has received your inquiry about the missing referral authorization flag and is verifying the referral record with Aetna PPO before any resubmission. No payment is required while this review is underway.',
    policyFlags: ['High balance >= $250', 'Claim denial requires human approval'],
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'billing_inquiries', b2), {
    patientId: p3,
    patientName: 'Priya Nair',
    inquiryType: 'copay_estimate',
    payerName: 'UnitedHealthcare',
    amountDue: 45,
    priority: 'low',
    status: 'open',
    question: 'What is the expected outpatient copay for my orthopedic evaluation next week?',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 1 Document
  const d1 = `doc-301-${suffix}`;
  batch.set(doc(db, 'documents', d1), {
    fileName: 'chen_cardiology_referral_2026.pdf',
    docType: 'referral',
    patientName: 'Marcus Chen',
    status: 'needs_review',
    summary:
      'Incoming primary care referral requesting cardiology consultation for Marcus Chen. Missing referring clinic fax signature and prior authorization code.',
    extractedFields: {
      Patient: 'Marcus Chen',
      Payer: 'Aetna PPO',
      Department: 'Cardiology',
      PolicyID: 'AET-5590124',
    },
    missingFields: ['Prior Authorization Number', 'Referring Signature Date'],
    piiWarning: false,
    confidenceLabel: 'medium',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2 Approvals (total batch size = 3 + 2 + 2 + 1 + 2 = 10 docs)
  batch.set(doc(db, 'approvals', `apr-401-${suffix}`), {
    sourceType: 'appointment_reminder',
    sourceId: a1,
    patientName: 'Elena Rostova',
    title: 'Appointment reminder: Elena Rostova',
    aiDraft:
      'Hello Elena, this is a reminder for your visit with Dr. E. Thorne on Dec 24 at 9:30 AM (Internal Medicine). Please arrive 15 minutes early with your photo ID and insurance card.',
    policyRationale: 'Standard outreach omits fasting/clinical details to preserve SMS privacy.',
    riskLevel: 'low',
    piiDetected: false,
    status: 'pending',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'approvals', `apr-402-${suffix}`), {
    sourceType: 'billing_response',
    sourceId: b1,
    patientName: 'Marcus Chen',
    title: 'Billing response: Marcus Chen (CLM-99412-B)',
    aiDraft:
      'Thank you for reaching out regarding claim CLM-99412-B. Our billing team has received your inquiry about the missing referral authorization flag and is verifying the referral record with Aetna PPO before any resubmission. No payment is required while this review is underway.',
    policyRationale: 'Claim denial and balance above $250 require billing coordinator sign-off.',
    riskLevel: 'high',
    piiDetected: false,
    status: 'pending',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}
