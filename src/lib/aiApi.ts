import type {
  BillingInquiryType,
  ConfidenceLevel,
  DocumentType,
  NavSection,
  PriorityLevel,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export interface ParsedIntakeResult {
  fullName: string;
  dob: string;
  phone: string;
  email?: string;
  insuranceProvider: string;
  insurancePolicyNo?: string;
  insuranceGroupNo?: string;
  reasonForVisit?: string;
  emergencyContact?: string;
  consentSigned: boolean;
  missingFields: string[];
  privacyFlags: string[];
  confidenceLabel: ConfidenceLevel;
}

export interface DraftReminderResult {
  subject: string;
  smsMessage: string;
  emailMessage: string;
  prepChecklist: string[];
  policyRationale: string;
  riskLevel: PriorityLevel;
  piiDetected: boolean;
}

export interface BillingResponseResult {
  priority: PriorityLevel;
  policyFlags: string[];
  responseDraft: string;
  needsHumanApproval: boolean;
  approvalRationale: string;
  nextSteps: string[];
}

export interface ExtractedDocumentResult {
  docType: DocumentType;
  patientName: string;
  summary: string;
  extractedFields: Array<{ key: string; value: string }>;
  missingFields: string[];
  piiWarning: boolean;
  confidenceLabel: ConfidenceLevel;
  needsHumanReview: boolean;
  reviewRationale: string;
}

export interface TriageResult {
  recommendedModule: NavSection;
  summary: string;
  steps: string[];
  guardrailNote: string;
  requiresHumanApproval: boolean;
}

export const aiApi = {
  parseIntake(rawText: string) {
    return postJson<ParsedIntakeResult>('/api/ai/parse-intake', { rawText });
  },
  draftReminder(payload: {
    patientName: string;
    providerName: string;
    department: string;
    scheduledAt: string;
    visitType: string;
    notes?: string;
  }) {
    return postJson<DraftReminderResult>('/api/ai/draft-reminder', payload);
  },
  billingResponse(payload: {
    patientName: string;
    inquiryType: BillingInquiryType;
    payerName: string;
    claimRef?: string;
    amountDue: number;
    question: string;
  }) {
    return postJson<BillingResponseResult>('/api/ai/billing-response', payload);
  },
  extractDocument(payload: {
    fileName: string;
    rawText?: string;
    fileBase64?: string;
    mimeType?: string;
  }) {
    return postJson<ExtractedDocumentResult>('/api/ai/extract-document', payload);
  },
  triage(payload: { prompt: string; statsSummary?: string }) {
    return postJson<TriageResult>('/api/ai/triage', payload);
  },
};
