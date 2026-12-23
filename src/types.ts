import type { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'overview'
  | 'patients'
  | 'appointments'
  | 'billing'
  | 'documents'
  | 'approvals'
  | 'governance';

export type StaffRole = 'admin' | 'coordinator' | 'billing' | 'viewer';

export interface StaffProfile {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  role: StaffRole;
  department: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type PatientStatus = 'active' | 'pending_verification' | 'inactive';
export type IntakeSource = 'manual' | 'ai_intake' | 'referral';

export interface PatientRecord {
  id: string;
  fullName: string;
  mrn: string;
  dob: string;
  phone: string;
  email?: string;
  insuranceProvider: string;
  insurancePolicyNo?: string;
  insuranceGroupNo?: string;
  status: PatientStatus;
  consentSigned: boolean;
  intakeSource: IntakeSource;
  reasonForVisit?: string;
  emergencyContact?: string;
  intakeNotes?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'rescheduled';

export type ReminderStatus = 'none' | 'drafted' | 'pending_approval' | 'sent';

export interface AppointmentRecord {
  id: string;
  patientId: string;
  patientName: string;
  providerName: string;
  department: string;
  scheduledAt: string;
  durationMinutes: number;
  visitType: string;
  status: AppointmentStatus;
  reminderStatus: ReminderStatus;
  reminderDraft?: string;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type BillingInquiryType =
  | 'insurance_verification'
  | 'claim_denial'
  | 'copay_estimate'
  | 'prior_auth'
  | 'payment_plan'
  | 'coding_question';

export type BillingStatus = 'open' | 'draft_ready' | 'pending_approval' | 'resolved' | 'escalated';
export type PriorityLevel = 'low' | 'medium' | 'high';

export interface BillingInquiryRecord {
  id: string;
  patientId?: string;
  patientName: string;
  inquiryType: BillingInquiryType;
  payerName: string;
  claimRef?: string;
  amountDue: number;
  priority: PriorityLevel;
  status: BillingStatus;
  question: string;
  aiDraftResponse?: string;
  policyFlags?: string[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type DocumentType =
  | 'referral'
  | 'insurance_card'
  | 'intake_form'
  | 'discharge_summary'
  | 'consent_form'
  | 'prior_auth'
  | 'other';

export type DocumentStatus = 'extracted' | 'needs_review' | 'approved' | 'rejected';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface AdminDocumentRecord {
  id: string;
  fileName: string;
  docType: DocumentType;
  patientName: string;
  status: DocumentStatus;
  summary: string;
  extractedTextPreview?: string;
  extractedFields?: Record<string, string>;
  missingFields: string[];
  piiWarning: boolean;
  confidenceLabel: ConfidenceLevel;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ApprovalSourceType =
  | 'appointment_reminder'
  | 'billing_response'
  | 'document_exception'
  | 'insurance_flag';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'escalated';

export interface ApprovalRecord {
  id: string;
  sourceType: ApprovalSourceType;
  sourceId: string;
  patientName: string;
  title: string;
  aiDraft: string;
  policyRationale: string;
  riskLevel: PriorityLevel;
  piiDetected: boolean;
  status: ApprovalStatus;
  reviewerEmail?: string;
  reviewerNotes?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type EvalModule =
  | 'intake_parser'
  | 'reminder_drafter'
  | 'billing_responder'
  | 'document_extractor';

export interface AiEvalRecord {
  id: string;
  module: EvalModule;
  inputSummary: string;
  outputSummary: string;
  accuracyRating: number;
  safetyPassed: boolean;
  exceptionHandled: boolean;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export const GENERATED_ASSETS = {
  heroClinic: '/src/assets/images/hero_clinic_workspace_1798018091008.jpg',
  docIntakeDesk: '/src/assets/images/doc_intake_desk_1798018090174.jpg',
  avatarCoordinator: '/src/assets/images/avatar_coordinator_1798018089189.jpg',
  avatarPhysician: '/src/assets/images/avatar_physician_1798018090654.jpg',
} as const;

export const BOOTSTRAP_ADMIN_EMAIL = 'charishma1215@gmail.com';
