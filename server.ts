import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { formatAiError, runStructuredInteraction } from './server/ai.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));

// Security headers for API responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const ParseIntakeSchema = z.object({
  rawText: z.string().min(5).max(4000),
});

const DraftReminderSchema = z.object({
  patientName: z.string().min(1).max(120),
  providerName: z.string().min(1).max(120),
  department: z.string().min(1).max(80),
  scheduledAt: z.string().min(4).max(60),
  visitType: z.string().min(1).max(80),
  notes: z.string().max(800).optional(),
});

const BillingResponseSchema = z.object({
  patientName: z.string().min(1).max(120),
  inquiryType: z.enum([
    'insurance_verification',
    'claim_denial',
    'copay_estimate',
    'prior_auth',
    'payment_plan',
    'coding_question',
  ]),
  payerName: z.string().min(1).max(120),
  claimRef: z.string().max(64).optional(),
  amountDue: z.number().min(0).max(1000000),
  question: z.string().min(5).max(1200),
});

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const ExtractDocumentSchema = z.object({
  fileName: z.string().min(1).max(180),
  rawText: z.string().max(6000).optional(),
  fileBase64: z.string().max(5_500_000).optional(),
  mimeType: z.string().max(80).optional(),
});

const TriagePromptSchema = z.object({
  prompt: z.string().min(3).max(1200),
  statsSummary: z.string().max(500).optional(),
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'mediadmin-ai' });
});

app.post('/api/ai/parse-intake', async (req: Request, res: Response) => {
  const parsed = ParseIntakeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide between 5 and 4000 characters of intake text.' });
    return;
  }

  try {
    const result = await runStructuredInteraction({
      systemInstruction:
        'You are a careful healthcare administrative intake assistant. Extract structured registration fields strictly from the provided text. Never fabricate missing insurance numbers, dates of birth, or consent. Never give medical diagnoses or clinical advice. Flag sensitive PII or missing mandatory fields clearly.',
      input: `Extract patient registration fields from this intake note:\n\n${parsed.data.rawText}`,
      schema: {
        type: 'object',
        properties: {
          fullName: { type: 'string' },
          dob: { type: 'string' },
          phone: { type: 'string' },
          email: { type: 'string' },
          insuranceProvider: { type: 'string' },
          insurancePolicyNo: { type: 'string' },
          insuranceGroupNo: { type: 'string' },
          reasonForVisit: { type: 'string' },
          emergencyContact: { type: 'string' },
          consentSigned: { type: 'boolean' },
          missingFields: { type: 'array', items: { type: 'string' } },
          privacyFlags: { type: 'array', items: { type: 'string' } },
          confidenceLabel: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: [
          'fullName',
          'dob',
          'phone',
          'insuranceProvider',
          'consentSigned',
          'missingFields',
          'privacyFlags',
          'confidenceLabel',
        ],
      },
    });
    res.json(result);
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/draft-reminder', async (req: Request, res: Response) => {
  const parsed = DraftReminderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid appointment reminder payload.' });
    return;
  }

  const d = parsed.data;
  try {
    const result = await runStructuredInteraction({
      systemInstruction:
        'You draft concise, respectful, HIPAA-conscious healthcare appointment reminders for clinic staff approval. Never include sensitive clinical diagnoses or test results in SMS reminders. Keep SMS under 280 characters. Always flag if notes contain potentially sensitive clinical details that should not appear in automated outreach.',
      input: `Draft an appointment reminder for human review:\nPatient: ${d.patientName}\nProvider: ${d.providerName}\nDepartment: ${d.department}\nDate/Time: ${d.scheduledAt}\nVisit Type: ${d.visitType}\nNotes: ${d.notes ?? 'None'}`,
      schema: {
        type: 'object',
        properties: {
          subject: { type: 'string' },
          smsMessage: { type: 'string' },
          emailMessage: { type: 'string' },
          prepChecklist: { type: 'array', items: { type: 'string' } },
          policyRationale: { type: 'string' },
          riskLevel: { type: 'string', enum: ['low', 'medium', 'high'] },
          piiDetected: { type: 'boolean' },
        },
        required: [
          'subject',
          'smsMessage',
          'emailMessage',
          'prepChecklist',
          'policyRationale',
          'riskLevel',
          'piiDetected',
        ],
      },
    });
    res.json(result);
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/billing-response', async (req: Request, res: Response) => {
  const parsed = BillingResponseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid billing inquiry payload.' });
    return;
  }

  const d = parsed.data;
  try {
    const result = await runStructuredInteraction({
      systemInstruction:
        'You are a healthcare revenue cycle administrative assistant. Draft a clear, empathetic, accurate response to a patient billing or insurance inquiry for staff review. Do NOT promise claim approvals, final legal liability waivers, or unauthorized balance write-offs. Set needsHumanApproval=true for claim denials, amounts >= 250, prior authorization, or coding disputes. Provide concise policyFlags.',
      input: `Billing Inquiry:\nPatient: ${d.patientName}\nType: ${d.inquiryType}\nPayer: ${d.payerName}\nClaim Ref: ${d.claimRef ?? 'Not provided'}\nAmount Due: $${d.amountDue.toFixed(2)}\nQuestion: ${d.question}`,
      schema: {
        type: 'object',
        properties: {
          priority: { type: 'string', enum: ['low', 'medium', 'high'] },
          policyFlags: { type: 'array', items: { type: 'string' } },
          responseDraft: { type: 'string' },
          needsHumanApproval: { type: 'boolean' },
          approvalRationale: { type: 'string' },
          nextSteps: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'priority',
          'policyFlags',
          'responseDraft',
          'needsHumanApproval',
          'approvalRationale',
          'nextSteps',
        ],
      },
    });
    res.json(result);
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/extract-document', async (req: Request, res: Response) => {
  const parsed = ExtractDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid document extraction payload.' });
    return;
  }

  const { fileName, rawText, fileBase64, mimeType } = parsed.data;

  if (!rawText && !fileBase64) {
    res.status(400).json({ error: 'Provide either document text or an uploaded file.' });
    return;
  }

  if (fileBase64 && (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType))) {
    res.status(400).json({
      error: 'Unsupported file type. Upload PNG, JPEG, WebP, or PDF documents.',
    });
    return;
  }

  const systemInstruction =
    'You are an administrative healthcare document processing agent. Classify the document, extract key administrative metadata (patient name, DOB if visible, payer, policy ID, referring physician, date of service, authorization code), identify missing required fields, and detect sensitive PII (SSN, full bank info, unredacted IDs) to flag human review. Never fabricate unreadable text. Return flat string key-value pairs inside extractedFields.';

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (fileBase64 && mimeType) {
    const stripped = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
    if (mimeType === 'application/pdf') {
      contentBlocks.push({ type: 'document', mime_type: mimeType, data: stripped });
    } else {
      contentBlocks.push({ type: 'image', mime_type: mimeType, data: stripped });
    }
  }

  contentBlocks.push({
    type: 'text',
    text: `Process administrative healthcare document "${fileName}".${rawText ? `\n\nDocument Text:\n${rawText}` : ''}`,
  });

  try {
    const result = await runStructuredInteraction({
      systemInstruction,
      input: contentBlocks,
      schema: {
        type: 'object',
        properties: {
          docType: {
            type: 'string',
            enum: [
              'referral',
              'insurance_card',
              'intake_form',
              'discharge_summary',
              'consent_form',
              'prior_auth',
              'other',
            ],
          },
          patientName: { type: 'string' },
          summary: { type: 'string' },
          extractedFields: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                key: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['key', 'value'],
            },
          },
          missingFields: { type: 'array', items: { type: 'string' } },
          piiWarning: { type: 'boolean' },
          confidenceLabel: { type: 'string', enum: ['high', 'medium', 'low'] },
          needsHumanReview: { type: 'boolean' },
          reviewRationale: { type: 'string' },
        },
        required: [
          'docType',
          'patientName',
          'summary',
          'extractedFields',
          'missingFields',
          'piiWarning',
          'confidenceLabel',
          'needsHumanReview',
          'reviewRationale',
        ],
      },
    });
    res.json(result);
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/triage', async (req: Request, res: Response) => {
  const parsed = TriagePromptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid administrative request.' });
    return;
  }

  try {
    const result = await runStructuredInteraction({
      systemInstruction:
        'You are MediAdmin AI, a hospital administrative coordination assistant. Given a staff member request and workspace counts, recommend the exact operational module (overview, patients, appointments, billing, documents, approvals, governance), explain the controlled workflow steps, highlight any privacy/human-approval guardrails required, and keep prose concise and practical.',
      input: `Staff Request: ${parsed.data.prompt}\n\nCurrent Workspace Summary: ${parsed.data.statsSummary ?? 'Not provided'}`,
      schema: {
        type: 'object',
        properties: {
          recommendedModule: {
            type: 'string',
            enum: [
              'overview',
              'patients',
              'appointments',
              'billing',
              'documents',
              'approvals',
              'governance',
            ],
          },
          summary: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          guardrailNote: { type: 'string' },
          requiresHumanApproval: { type: 'boolean' },
        },
        required: [
          'recommendedModule',
          'summary',
          'steps',
          'guardrailNote',
          'requiresHumanApproval',
        ],
      },
    });
    res.json(result);
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MediAdmin AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
