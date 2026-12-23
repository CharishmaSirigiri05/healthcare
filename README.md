# MediAdmin AI — Intelligent Healthcare Administrative Automation Agent

MediAdmin AI is a full-stack healthcare administrative automation web application built to help hospitals, clinics, and outpatient teams coordinate routine operations with human-in-the-loop supervision and privacy-scoped access controls.

## Live Application

- **Live Frontend (Shared App URL):** [https://ais-pre-lnq3ai4jfpkwksofq73jnn-1046323730717.asia-southeast1.run.app](https://ais-pre-lnq3ai4jfpkwksofq73jnn-1046323730717.asia-southeast1.run.app)

## Core Features

- **Overview & Triage Dashboard**: Operational workload summary across patients, appointments, billing inquiries, documents, and pending approvals, plus a workflow volume chart and an AI administrative triage assistant.
- **Patients & Intake**: Patient registration directory with search, status filtering, detail drawer, manual entry, and an AI intake parser that extracts structured registration and insurance fields from unstructured notes.
- **Appointments & Reminders**: Outpatient scheduling with provider cards, slot conflict detection, rescheduling, status updates, and HIPAA-conscious AI appointment reminder drafting routed through human approval before dispatch.
- **Billing & Insurance**: Ledger for insurance verification, claim denials, copay estimates, prior authorizations, payment plans, and coding questions with policy-flagged AI response drafting.
- **Document Processing**: Administrative document workbench supporting pasted text as well as PNG, JPEG, WebP, PDF, and TXT uploads for multimodal metadata extraction, missing-field detection, and PII warning flags. Only structured metadata is stored in Firestore.
- **Human-in-the-Loop Approval Queue**: Side-by-side review of AI-generated drafts, policy rationales, risk levels, editable response text, reviewer notes, and Approve / Escalate / Reject decisions that atomically update source records.
- **Governance & Architecture**: AI evaluation logger (accuracy ratings, privacy safety, and exception handling), immutable append-only audit log viewer, system architecture layer map, and administrator-managed staff role permissions.

## System Architecture

| Layer | Technologies | Responsibilities |
| --- | --- | --- |
| **Presentation** | React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons | Staff dashboard, intake forms, scheduling console, billing ledger, document workbench, approval queue, and governance views |
| **API & Validation** | Express, Zod | Validates payloads, enforces upload MIME/size limits, and exposes server-side AI endpoints under `/api/ai/*` |
| **AI Agent** | `@google/genai` (server-side Interactions API, `store: false`) | Structured JSON extraction, intake parsing, reminder drafting, billing classification, and multimodal document processing |
| **Auth & Persistence** | Firebase Authentication (Google Sign-In), Cloud Firestore, Firestore Security Rules | Role-based access control, ownership-scoped data isolation, field/size validation, terminal state locking, and append-only audit logging |

## Project Structure

```text
├── server.ts                  # Express server, API routes, and Vite middleware
├── server/ai.ts               # Shared server-side Gemini Interactions API client
├── firestore.rules            # Hardened Firestore security rules
├── firebase-blueprint.json    # Entity and collection schema blueprint
├── src/
│   ├── App.tsx                # Workspace shell, sidebar nav, and real-time listeners
│   ├── types.ts               # Shared TypeScript interfaces and constants
│   ├── lib/
│   │   ├── firebase.ts        # Firebase initialization and error handling
│   │   ├── data.ts            # Firestore CRUD, batch approval updates, audit logging
│   │   └── aiApi.ts           # Client helper calling /api/ai/* endpoints
│   └── components/
│       ├── SignInGate.tsx
│       ├── OverviewView.tsx
│       ├── PatientsView.tsx
│       ├── AppointmentsView.tsx
│       ├── BillingView.tsx
│       ├── DocumentsView.tsx
│       ├── ApprovalsView.tsx
│       ├── GovernanceView.tsx
│       ├── FirebaseProvider.tsx
│       ├── ErrorBoundary.tsx
│       └── StatusText.tsx
└── package.json
```

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/ai/parse-intake` | Extract structured patient registration fields from unstructured intake text |
| `POST` | `/api/ai/draft-reminder` | Draft concise, privacy-conscious SMS/email appointment reminders |
| `POST` | `/api/ai/billing-response` | Classify billing inquiries, detect policy flags, and draft responses |
| `POST` | `/api/ai/extract-document` | Extract structured administrative metadata from text, images, or PDFs |
| `POST` | `/api/ai/triage` | Recommend operational workflow steps and required guardrails |

## Environment Variables

Copy `.env.example` to `.env` and provide your own values:

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

Do not commit `.env` or any real API keys to version control.

## Local Development

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite on port 3000)
npm run dev

# Type-check TypeScript
npm run lint

# Build production frontend bundle
npm run build

# Start production server
npm start
```

## Security & Governance Notes

- All AI API calls run server-side with `store: false` so request inputs are not retained on the server.
- All Firestore reads and writes require a verified Google account (`email_verified == true`).
- Non-admin staff can only access records they created; verified administrators can oversee clinic-wide records and update staff roles.
- Completed appointments, resolved billing inquiries, approved/rejected documents, and decided approval items are locked against non-admin modification.
- `audit_logs` records are strictly append-only (`update` and `delete` denied).
- On first sign-in, click **Load sample clinic data** on **Overview** to populate 10 synthetic demonstration records (patients, appointments, billing inquiries, a referral document, and pending approvals).

> **Note:** Review and further customize `firestore.rules` and authentication policies before using this project with real patient data or deploying broadly in a clinical environment.
